import uuid

from fastapi import APIRouter, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.deps import CurrentUser, DBDep
from app.models.waypoint import DeliveryConstraint, Waypoint
from app.schemas.base import ApiResponse, ok
from app.schemas.waypoint import WaypointCreate, WaypointResponse, WaypointUpdate
from app.services import geocoding, waypoint_upload

router = APIRouter(prefix="/waypoints", tags=["waypoints"])

_ALLOWED_TYPES = {
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "text/csv",
    "application/octet-stream",  # 일부 브라우저가 xlsx를 이 타입으로 보냄
}
_MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


# ── 업로드 (/upload 경로는 /{waypoint_id} 보다 반드시 앞에 선언) ──────────

@router.get("/upload/template")
async def download_template(current_user: CurrentUser):
    """배송지 업로드용 엑셀 템플릿 다운로드"""
    content = waypoint_upload.build_template()
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=deliflow_waypoints_template.xlsx"},
    )


@router.post("/upload", response_model=ApiResponse[dict])
async def upload_waypoints(
    file: UploadFile,
    current_user: CurrentUser,
    db: DBDep,
    overwrite_existing: bool = Query(False, description="같은 주소 배송지 덮어쓰기"),
):
    """엑셀/CSV 파일로 배송지 일괄 등록"""
    if file.size and file.size > _MAX_FILE_SIZE:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="파일 크기는 5MB 이하여야 합니다")

    content = await file.read()
    if len(content) > _MAX_FILE_SIZE:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="파일 크기는 5MB 이하여야 합니다")

    try:
        result = waypoint_upload.parse_file(file.filename or "", content)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    if not result.parsed and result.errors:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"message": "파싱 가능한 행이 없습니다", "errors": result.errors},
        )

    created_count = 0
    skipped_count = 0

    for wp in result.parsed:
        if overwrite_existing:
            existing_result = await db.execute(
                select(Waypoint).where(
                    Waypoint.company_id == current_user.company_id,
                    Waypoint.address == wp.address,
                    Waypoint.is_active.is_(True),
                )
            )
            existing = existing_result.scalar_one_or_none()
            if existing:
                existing.name = wp.name
                existing.time_window_start = wp.time_window_start
                existing.time_window_end = wp.time_window_end
                existing.service_time_minutes = wp.service_time_minutes
                existing.notes = wp.notes
                _upsert_constraint(existing, wp)
                skipped_count += 1
                continue

        # 좌표 자동 변환
        coords = await geocoding.geocode(wp.address)
        lat, lng = coords if coords else (None, None)

        waypoint = Waypoint(
            company_id=current_user.company_id,
            name=wp.name,
            address=wp.address,
            lat=lat,
            lng=lng,
            time_window_start=wp.time_window_start,
            time_window_end=wp.time_window_end,
            service_time_minutes=wp.service_time_minutes,
            notes=wp.notes,
        )
        db.add(waypoint)
        await db.flush()

        if _has_constraint(wp):
            db.add(DeliveryConstraint(
                waypoint_id=waypoint.id,
                requires_refrigeration=wp.requires_refrigeration,
                requires_inspection=wp.requires_inspection,
                requires_return_pickup=wp.requires_return_pickup,
                unloading_location=wp.unloading_location,
                special_notes=wp.special_notes,
            ))

        created_count += 1

    await db.commit()

    return ok({
        "created": created_count,
        "updated": skipped_count if overwrite_existing else 0,
        "errors": result.errors,
        "error_count": len(result.errors),
    })


# ── 단건 CRUD ──────────────────────────────────────────────────────────────

@router.get("", response_model=ApiResponse[list[WaypointResponse]])
async def list_waypoints(
    current_user: CurrentUser,
    db: DBDep,
    active_only: bool = Query(True),
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
):
    stmt = (
        select(Waypoint)
        .where(Waypoint.company_id == current_user.company_id)
        .options(selectinload(Waypoint.constraint))
    )
    if active_only:
        stmt = stmt.where(Waypoint.is_active.is_(True))
    stmt = stmt.offset(offset).limit(limit)

    result = await db.execute(stmt)
    waypoints = result.scalars().all()
    return ok([WaypointResponse.model_validate(w) for w in waypoints], meta={"count": len(waypoints)})


@router.post("/geocode-all", response_model=ApiResponse[dict])
async def geocode_all_waypoints(current_user: CurrentUser, db: DBDep):
    """좌표 없는 배송지 전체 일괄 지오코딩 (카카오 API 필요)."""
    from sqlalchemy import select as sa_select
    result = await db.execute(
        sa_select(Waypoint).where(
            Waypoint.company_id == current_user.company_id,
            Waypoint.is_active.is_(True),
        )
    )
    waypoints = list(result.scalars().all())
    summary = await geocoding.batch_geocode_waypoints(waypoints)
    await db.commit()
    return ok(summary)


@router.post("", response_model=ApiResponse[WaypointResponse], status_code=status.HTTP_201_CREATED)
async def create_waypoint(body: WaypointCreate, current_user: CurrentUser, db: DBDep):
    constraint_data = body.constraint
    waypoint_data = body.model_dump(exclude={"constraint"})

    waypoint = Waypoint(company_id=current_user.company_id, **waypoint_data)
    db.add(waypoint)
    await db.flush()

    # 좌표 없으면 자동 지오코딩
    if waypoint.lat is None or waypoint.lng is None:
        coords = await geocoding.geocode(waypoint.address)
        if coords:
            waypoint.lat, waypoint.lng = coords

    if constraint_data:
        constraint = DeliveryConstraint(waypoint_id=waypoint.id, **constraint_data.model_dump())
        db.add(constraint)

    await db.commit()

    result = await db.execute(
        select(Waypoint).where(Waypoint.id == waypoint.id).options(selectinload(Waypoint.constraint))
    )
    waypoint = result.scalar_one()
    return ok(WaypointResponse.model_validate(waypoint))


@router.get("/{waypoint_id}", response_model=ApiResponse[WaypointResponse])
async def get_waypoint(waypoint_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    waypoint = await _get_or_404(db, waypoint_id, current_user.company_id)
    return ok(WaypointResponse.model_validate(waypoint))


@router.patch("/{waypoint_id}", response_model=ApiResponse[WaypointResponse])
async def update_waypoint(waypoint_id: uuid.UUID, body: WaypointUpdate, current_user: CurrentUser, db: DBDep):
    waypoint = await _get_or_404(db, waypoint_id, current_user.company_id)

    constraint_data = body.constraint
    address_changed = body.address is not None and body.address != waypoint.address
    lat_explicitly_set = body.lat is not None
    for field, value in body.model_dump(exclude_none=True, exclude={"constraint"}).items():
        setattr(waypoint, field, value)

    # 주소가 바뀌고 좌표를 직접 지정하지 않았으면 재지오코딩
    if address_changed and not lat_explicitly_set:
        coords = await geocoding.geocode(waypoint.address)
        if coords:
            waypoint.lat, waypoint.lng = coords

    if constraint_data:
        if waypoint.constraint:
            for field, value in constraint_data.model_dump(exclude_none=True).items():
                setattr(waypoint.constraint, field, value)
        else:
            db.add(DeliveryConstraint(waypoint_id=waypoint.id, **constraint_data.model_dump()))

    await db.commit()
    await db.refresh(waypoint)
    return ok(WaypointResponse.model_validate(waypoint))


@router.delete("/{waypoint_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_waypoint(waypoint_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    waypoint = await _get_or_404(db, waypoint_id, current_user.company_id)
    waypoint.is_active = False
    await db.commit()


# ── 내부 헬퍼 ─────────────────────────────────────────────────────────────

async def _get_or_404(db: DBDep, waypoint_id: uuid.UUID, company_id: uuid.UUID) -> Waypoint:
    result = await db.execute(
        select(Waypoint)
        .where(Waypoint.id == waypoint_id, Waypoint.company_id == company_id)
        .options(selectinload(Waypoint.constraint))
    )
    waypoint = result.scalar_one_or_none()
    if not waypoint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Waypoint not found")
    return waypoint


def _has_constraint(wp: waypoint_upload.ParsedWaypoint) -> bool:
    return any([
        wp.requires_refrigeration,
        wp.requires_inspection,
        wp.requires_return_pickup,
        wp.unloading_location,
        wp.special_notes,
    ])


def _upsert_constraint(waypoint: Waypoint, wp: waypoint_upload.ParsedWaypoint) -> None:
    if waypoint.constraint:
        waypoint.constraint.requires_refrigeration = wp.requires_refrigeration
        waypoint.constraint.requires_inspection = wp.requires_inspection
        waypoint.constraint.requires_return_pickup = wp.requires_return_pickup
        waypoint.constraint.unloading_location = wp.unloading_location
        waypoint.constraint.special_notes = wp.special_notes
