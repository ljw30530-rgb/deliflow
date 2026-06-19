import uuid

from fastapi import APIRouter, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select

from app.core.deps import CurrentUser, DBDep
from app.models.vehicle import Vehicle
from app.schemas.base import ApiResponse, ok
from app.schemas.vehicle import VehicleCreate, VehicleResponse, VehicleUpdate
from app.services import vehicle_upload

router = APIRouter(prefix="/vehicles", tags=["vehicles"])


@router.get("/upload/template")
async def download_template():
    content = vehicle_upload.build_template()
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=deliflow_vehicles_template.xlsx"},
    )


@router.post("/upload", response_model=ApiResponse[dict])
async def upload_vehicles(file: UploadFile, current_user: CurrentUser, db: DBDep):
    content = await file.read()
    try:
        result = vehicle_upload.parse_file(file.filename or "", content)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    if not result.parsed and result.errors:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"message": "파싱 가능한 행이 없습니다", "errors": result.errors},
        )

    created = 0
    for v in result.parsed:
        db.add(Vehicle(
            company_id=current_user.company_id,
            name=v.name,
            license_plate=v.license_plate,
            capacity_kg=v.capacity_kg,
            is_refrigerated=v.is_refrigerated,
            available_from=v.available_from,
            available_until=v.available_until,
        ))
        created += 1

    await db.commit()
    return ok({"created": created, "errors": result.errors, "error_count": len(result.errors)})


@router.get("", response_model=ApiResponse[list[VehicleResponse]])
async def list_vehicles(
    current_user: CurrentUser,
    db: DBDep,
    active_only: bool = Query(True),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
):
    stmt = select(Vehicle).where(Vehicle.company_id == current_user.company_id)
    if active_only:
        stmt = stmt.where(Vehicle.is_active.is_(True))
    stmt = stmt.offset(offset).limit(limit)

    result = await db.execute(stmt)
    vehicles = result.scalars().all()
    return ok([VehicleResponse.model_validate(v) for v in vehicles], meta={"count": len(vehicles)})


@router.post("", response_model=ApiResponse[VehicleResponse], status_code=status.HTTP_201_CREATED)
async def create_vehicle(body: VehicleCreate, current_user: CurrentUser, db: DBDep):
    vehicle = Vehicle(company_id=current_user.company_id, **body.model_dump())
    db.add(vehicle)
    await db.commit()
    await db.refresh(vehicle)
    return ok(VehicleResponse.model_validate(vehicle))


@router.get("/{vehicle_id}", response_model=ApiResponse[VehicleResponse])
async def get_vehicle(vehicle_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    vehicle = await _get_or_404(db, vehicle_id, current_user.company_id)
    return ok(VehicleResponse.model_validate(vehicle))


@router.patch("/{vehicle_id}", response_model=ApiResponse[VehicleResponse])
async def update_vehicle(vehicle_id: uuid.UUID, body: VehicleUpdate, current_user: CurrentUser, db: DBDep):
    vehicle = await _get_or_404(db, vehicle_id, current_user.company_id)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(vehicle, field, value)
    await db.commit()
    await db.refresh(vehicle)
    return ok(VehicleResponse.model_validate(vehicle))


@router.delete("/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_vehicle(vehicle_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    vehicle = await _get_or_404(db, vehicle_id, current_user.company_id)
    vehicle.is_active = False  # soft delete
    await db.commit()


async def _get_or_404(db: DBDep, vehicle_id: uuid.UUID, company_id: uuid.UUID) -> Vehicle:
    result = await db.execute(
        select(Vehicle).where(Vehicle.id == vehicle_id, Vehicle.company_id == company_id)
    )
    vehicle = result.scalar_one_or_none()
    if not vehicle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found")
    return vehicle
