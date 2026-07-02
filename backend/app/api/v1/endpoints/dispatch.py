import sys
import uuid
from datetime import date
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

_ROOT = Path(__file__).resolve().parents[5]
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from app.core.deps import CurrentUser, DBDep
from app.models.dispatch import DispatchPlan, PlanStatus, Route, RouteWaypoint
from app.schemas.base import ApiResponse, ok
from app.schemas.dispatch import (
    DispatchPlanListItem,
    DispatchPlanResponse,
    GeneratePlansRequest,
    RouteSummary,
    RouteWaypointSummary,
    SendResultResponse,
    SendSummaryResponse,
)
from app.services import dispatch_runner
from app.services.notification import sender as notification_sender
from ml.predict.features import PlanFeatureInput
from ml.predict.scorer import predict as predict_delay_risk

router = APIRouter(prefix="/dispatch", tags=["dispatch"])


@router.post("/generate", response_model=ApiResponse[list[DispatchPlanListItem]], status_code=status.HTTP_201_CREATED)
async def generate_plans(body: GeneratePlansRequest, current_user: CurrentUser, db: DBDep):
    """배차안 3개 자동 생성 (지연최소 / 거리최소 / 균등)."""
    try:
        plans = await dispatch_runner.generate_and_save(
            db=db,
            company_id=current_user.company_id,
            dispatch_date=body.dispatch_date,
            waypoint_ids=body.waypoint_ids,
            vehicle_ids=body.vehicle_ids,
            driver_ids=body.driver_ids,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    return ok([DispatchPlanListItem.model_validate(p) for p in plans])


@router.get("", response_model=ApiResponse[list[DispatchPlanListItem]])
async def list_plans(
    current_user: CurrentUser,
    db: DBDep,
    dispatch_date: date | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
):
    """배차안 목록 조회. dispatch_date 또는 status로 필터 가능."""
    stmt = select(DispatchPlan).where(DispatchPlan.company_id == current_user.company_id)
    if dispatch_date:
        stmt = stmt.where(DispatchPlan.dispatch_date == dispatch_date)
    if status_filter:
        stmt = stmt.where(DispatchPlan.status == status_filter)
    stmt = stmt.order_by(DispatchPlan.dispatch_date.desc(), DispatchPlan.created_at.desc())

    result = await db.execute(stmt)
    plans = result.scalars().all()
    return ok([DispatchPlanListItem.model_validate(p) for p in plans])


@router.get("/{plan_id}", response_model=ApiResponse[DispatchPlanResponse])
async def get_plan(plan_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    """배차안 상세 (경로 + 배송 순서 포함)."""
    plan = await dispatch_runner.load_plan_with_routes(db, plan_id, current_user.company_id)
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="배차안을 찾을 수 없습니다")
    return ok(_serialize_plan(plan))


@router.post("/{plan_id}/select", response_model=ApiResponse[DispatchPlanListItem])
async def select_plan(plan_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    """배차안 선택. 같은 날짜의 다른 배차안은 draft로 되돌림."""
    plan = await _get_plan_or_404(db, plan_id, current_user.company_id)

    if plan.status not in (PlanStatus.DRAFT, PlanStatus.SELECTED):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"이미 '{plan.status}' 상태인 배차안은 선택할 수 없습니다",
        )

    # 같은 날짜 다른 선택 배차안 → draft로 되돌림
    other_result = await db.execute(
        select(DispatchPlan).where(
            DispatchPlan.company_id == current_user.company_id,
            DispatchPlan.dispatch_date == plan.dispatch_date,
            DispatchPlan.id != plan_id,
            DispatchPlan.status == PlanStatus.SELECTED,
        )
    )
    for other in other_result.scalars().all():
        other.status = PlanStatus.DRAFT

    plan.status = PlanStatus.SELECTED
    await db.commit()
    await db.refresh(plan)
    return ok(DispatchPlanListItem.model_validate(plan))


@router.post("/{plan_id}/send", response_model=ApiResponse[SendSummaryResponse])
async def send_driver_links(plan_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    """선택된 배차안의 모든 기사에게 배송 링크 발송 (카카오 알림톡 → SMS 폴백)."""
    plan = await _get_plan_or_404(db, plan_id, current_user.company_id)

    if plan.status == PlanStatus.DRAFT:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="먼저 배차안을 선택(select)해야 발송할 수 있습니다",
        )
    if plan.status == PlanStatus.COMPLETED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="이미 완료된 배차안입니다",
        )

    summary = await notification_sender.send_driver_links(db, plan)

    return ok(SendSummaryResponse(
        total=summary.total,
        sent=summary.sent,
        failed=summary.failed,
        results=[
            SendResultResponse(
                driver_id=r.driver_id,
                driver_name=r.driver_name,
                phone=r.phone,
                success=r.success,
                channel=r.channel,
                error=r.error,
            )
            for r in summary.results
        ],
    ))


@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_plan(plan_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    """draft 상태 배차안 삭제."""
    plan = await _get_plan_or_404(db, plan_id, current_user.company_id)
    if plan.status != PlanStatus.DRAFT:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="draft 상태 배차안만 삭제할 수 있습니다",
        )
    await db.delete(plan)
    await db.commit()


# ── 내부 헬퍼 ─────────────────────────────────────────────────────────────

async def _get_plan_or_404(db: DBDep, plan_id: uuid.UUID, company_id: uuid.UUID) -> DispatchPlan:
    result = await db.execute(
        select(DispatchPlan).where(DispatchPlan.id == plan_id, DispatchPlan.company_id == company_id)
    )
    plan = result.scalar_one_or_none()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="배차안을 찾을 수 없습니다")
    return plan


def _serialize_plan(plan: DispatchPlan) -> DispatchPlanResponse:
    routes = []
    for r in plan.routes:
        waypoints = [
            RouteWaypointSummary(
                waypoint_id=rw.waypoint_id,
                sequence=rw.sequence,
                waypoint_name=rw.waypoint.name,
                address=rw.waypoint.address,
                estimated_arrival=rw.estimated_arrival,
                lat=float(rw.waypoint.lat) if rw.waypoint.lat is not None else None,
                lng=float(rw.waypoint.lng) if rw.waypoint.lng is not None else None,
            )
            for rw in sorted(r.route_waypoints, key=lambda rw: rw.sequence)
        ]
        routes.append(RouteSummary(
            id=r.id,
            driver_id=r.driver_id,
            driver_name=r.driver.name,
            vehicle_id=r.vehicle_id,
            vehicle_name=r.vehicle.name,
            estimated_distance_km=r.estimated_distance_km,
            waypoints=waypoints,
        ))

    total_dist = sum(r.estimated_distance_km or 0 for r in plan.routes)
    stops_per_route = [len(r.route_waypoints) for r in plan.routes]
    route_distances = [r.estimated_distance_km or 0.0 for r in plan.routes]
    service_minutes: list[int] = []
    refrigerated_flags: list[bool] = []
    deadline_minutes: list[int | None] = []
    for r in plan.routes:
        for rw in r.route_waypoints:
            wp = rw.waypoint
            service_minutes.append(wp.service_time_minutes)
            refrigerated_flags.append(
                bool(wp.constraint and wp.constraint.requires_refrigeration)
            )
            deadline_minutes.append(
                wp.time_window_end.hour * 60 + wp.time_window_end.minute
                if wp.time_window_end else None
            )

    prediction = predict_delay_risk(PlanFeatureInput(
        strategy=plan.strategy,
        stops_per_route=stops_per_route,
        route_distances_km=route_distances,
        service_minutes=service_minutes,
        refrigerated_flags=refrigerated_flags,
        deadline_minutes=deadline_minutes,
    ))

    return DispatchPlanResponse(
        id=plan.id,
        dispatch_date=plan.dispatch_date,
        name=plan.name,
        strategy=plan.strategy,
        status=plan.status,
        total_distance_km=total_dist or None,
        estimated_completion_minutes=plan.estimated_completion_minutes,
        routes=routes,
        created_at=plan.created_at,
        delay_risk_score=prediction.delay_risk_score,
        delay_risk_label=prediction.delay_risk_label,
    )
