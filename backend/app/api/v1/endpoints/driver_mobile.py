"""
기사 모바일 웹 API.
JWT 없이 DriverLink 토큰으로만 인증 — 앱 설치 불필요.
"""

import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import DBDep
from app.database import get_db
from app.models.dispatch import DispatchPlan, DriverLink, Route, RouteWaypoint, RouteWaypointStatus
from app.models.waypoint import Waypoint
from app.schemas.base import ApiResponse, ok
from app.schemas.driver_mobile import (
    CompleteStopRequest,
    DriverRouteResponse,
    NavLinks,
    PhotoUploadResponse,
    StopConstraint,
    StopResponse,
    UpdateStopResponse,
)

router = APIRouter(prefix="/driver", tags=["driver-mobile"])

_UPLOADS_DIR = Path(__file__).resolve().parents[4] / "uploads"
_UPLOADS_DIR.mkdir(exist_ok=True)

_MAX_PHOTO_SIZE = 10 * 1024 * 1024  # 10 MB
_ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic"}


# ── 토큰 인증 Dependency ─────────────────────────────────────────────────

async def _get_valid_link(token: str, db: Annotated[AsyncSession, Depends(get_db)]) -> DriverLink:
    result = await db.execute(
        select(DriverLink)
        .where(DriverLink.token == token)
        .options(
            selectinload(DriverLink.route)
            .selectinload(Route.route_waypoints)
            .selectinload(RouteWaypoint.waypoint)
            .selectinload(Waypoint.constraint),
            selectinload(DriverLink.route).selectinload(Route.dispatch_plan),
            selectinload(DriverLink.driver),
        )
    )
    link = result.scalar_one_or_none()
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="유효하지 않은 링크입니다")
    if link.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="만료된 링크입니다. 배차 담당자에게 문의하세요")
    return link


ValidLink = Annotated[DriverLink, Depends(_get_valid_link)]


# ── 배송 정보 조회 ────────────────────────────────────────────────────────

@router.get("/{token}", response_model=ApiResponse[DriverRouteResponse])
async def get_my_route(link: ValidLink):
    """토큰으로 당일 배송 순서 전체 조회."""
    route = link.route
    plan: DispatchPlan = route.dispatch_plan
    stops_sorted = sorted(route.route_waypoints, key=lambda rw: rw.sequence)

    completed = sum(1 for rw in stops_sorted if rw.status == RouteWaypointStatus.COMPLETED)

    stops = [_build_stop_response(rw) for rw in stops_sorted]

    return ok(DriverRouteResponse(
        driver_name=link.driver.name,
        dispatch_date=plan.dispatch_date,
        total_stops=len(stops),
        completed_stops=completed,
        stops=stops,
    ))


# ── 배송 완료 체크 ────────────────────────────────────────────────────────

@router.post("/{token}/stops/{rw_id}/complete", response_model=ApiResponse[UpdateStopResponse])
async def complete_stop(
    rw_id: uuid.UUID,
    body: CompleteStopRequest,
    link: ValidLink,
    db: DBDep,
):
    """배송 완료 체크."""
    rw = await _get_stop_or_403(db, rw_id, link.route_id)
    rw.status = RouteWaypointStatus.COMPLETED
    rw.actual_arrival = datetime.now(timezone.utc)
    if body.driver_memo is not None:
        rw.driver_memo = body.driver_memo
    await db.commit()
    await db.refresh(rw)
    return ok(_build_update_response(rw))


@router.delete("/{token}/stops/{rw_id}/complete", response_model=ApiResponse[UpdateStopResponse])
async def uncomplete_stop(rw_id: uuid.UUID, link: ValidLink, db: DBDep):
    """완료 체크 취소 (실수로 눌렀을 때)."""
    rw = await _get_stop_or_403(db, rw_id, link.route_id)
    rw.status = RouteWaypointStatus.PENDING
    rw.actual_arrival = None
    await db.commit()
    await db.refresh(rw)
    return ok(_build_update_response(rw))


@router.patch("/{token}/stops/{rw_id}/memo", response_model=ApiResponse[UpdateStopResponse])
async def update_memo(rw_id: uuid.UUID, body: CompleteStopRequest, link: ValidLink, db: DBDep):
    """배송지 메모만 업데이트."""
    rw = await _get_stop_or_403(db, rw_id, link.route_id)
    rw.driver_memo = body.driver_memo
    await db.commit()
    await db.refresh(rw)
    return ok(_build_update_response(rw))


# ── 사진 업로드 ───────────────────────────────────────────────────────────

@router.post("/{token}/stops/{rw_id}/photo", response_model=ApiResponse[PhotoUploadResponse])
async def upload_photo(rw_id: uuid.UUID, file: UploadFile, link: ValidLink, db: DBDep):
    """배송 완료 사진 업로드 (최대 10MB, jpg/png/webp/heic)."""
    content_type = file.content_type or ""
    if content_type not in _ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"지원하지 않는 파일 형식입니다: {content_type}",
        )

    content = await file.read()
    if len(content) > _MAX_PHOTO_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="사진 크기는 10MB 이하여야 합니다",
        )

    rw = await _get_stop_or_403(db, rw_id, link.route_id)

    ext = (file.filename or "photo.jpg").rsplit(".", 1)[-1].lower()
    filename = f"{rw_id}_{int(datetime.now().timestamp())}.{ext}"
    file_path = _UPLOADS_DIR / filename
    file_path.write_bytes(content)

    # 기존 사진 파일 삭제 (덮어쓰기)
    if rw.completion_photo_url:
        old_filename = rw.completion_photo_url.split("/")[-1]
        old_path = _UPLOADS_DIR / old_filename
        if old_path.exists():
            old_path.unlink()

    rw.completion_photo_url = f"/uploads/{filename}"
    await db.commit()
    await db.refresh(rw)

    return ok(PhotoUploadResponse(
        route_waypoint_id=rw_id,
        photo_url=rw.completion_photo_url,
    ))


# ── 내부 헬퍼 ─────────────────────────────────────────────────────────────

async def _get_stop_or_403(
    db: DBDep,
    rw_id: uuid.UUID,
    route_id: uuid.UUID,
) -> RouteWaypoint:
    """route_id 검증으로 다른 기사의 배송지 접근 차단."""
    result = await db.execute(
        select(RouteWaypoint).where(
            RouteWaypoint.id == rw_id,
            RouteWaypoint.route_id == route_id,
        )
    )
    rw = result.scalar_one_or_none()
    if not rw:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="접근 권한이 없습니다")
    return rw


def _build_stop_response(rw: RouteWaypoint) -> StopResponse:
    wp = rw.waypoint
    constraint = None
    if wp.constraint:
        constraint = StopConstraint(
            requires_refrigeration=wp.constraint.requires_refrigeration,
            requires_inspection=wp.constraint.requires_inspection,
            requires_return_pickup=wp.constraint.requires_return_pickup,
            unloading_location=wp.constraint.unloading_location,
            special_notes=wp.constraint.special_notes,
        )

    return StopResponse(
        route_waypoint_id=rw.id,
        sequence=rw.sequence,
        name=wp.name,
        address=wp.address,
        time_window_start=wp.time_window_start,
        time_window_end=wp.time_window_end,
        service_time_minutes=wp.service_time_minutes,
        notes=wp.notes,
        constraint=constraint,
        status=rw.status,
        actual_arrival=rw.actual_arrival,
        completion_photo_url=rw.completion_photo_url,
        driver_memo=rw.driver_memo,
        nav_links=_build_nav_links(wp.lat, wp.lng, wp.name),
    )


def _build_update_response(rw: RouteWaypoint) -> UpdateStopResponse:
    return UpdateStopResponse(
        route_waypoint_id=rw.id,
        status=rw.status,
        actual_arrival=rw.actual_arrival,
        driver_memo=rw.driver_memo,
        completion_photo_url=rw.completion_photo_url,
    )


def _build_nav_links(lat: float | None, lng: float | None, name: str) -> NavLinks:
    """티맵·카카오맵·네이버지도 딥링크 생성. 좌표 없으면 None."""
    if lat is None or lng is None:
        return NavLinks()

    import urllib.parse
    enc = urllib.parse.quote(name)

    return NavLinks(
        tmap=f"tmap://route?goalx={lng}&goaly={lat}&goalname={enc}",
        kakao=f"kakaomap://route?ep={lat},{lng}&by=CAR",
        naver=f"nmap://route/car?dlat={lat}&dlng={lng}&dname={enc}&appname=com.deliflow.app",
    )
