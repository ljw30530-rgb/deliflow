"""
DB에서 데이터를 읽어 ml.dispatch.engine을 호출하고,
결과를 DispatchPlan / Route / RouteWaypoint 레코드로 저장.
"""

import sys
from pathlib import Path

# ml/ 패키지를 임포트하기 위해 Deliflow 루트를 경로에 추가
_ROOT = Path(__file__).resolve().parents[3]  # .../Deliflow
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

import uuid
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.dispatch import DispatchPlan, DriverLink, Route, RouteWaypoint
from app.models.driver import Driver
from app.models.vehicle import Vehicle
from app.models.waypoint import Waypoint
from ml.dispatch import engine as dispatch_engine
from ml.dispatch.engine import (
    DriverInput,
    PlanOutput,
    VehicleInput,
    WaypointInput,
)

_STRATEGY_NAMES = {
    "delay_min": "지연 최소형",
    "distance_min": "이동거리 최소형",
    "workload_equal": "업무량 균등형",
}


async def generate_and_save(
    db: AsyncSession,
    company_id: uuid.UUID,
    dispatch_date: date,
    waypoint_ids: list[uuid.UUID] | None = None,
    vehicle_ids: list[uuid.UUID] | None = None,
    driver_ids: list[uuid.UUID] | None = None,
) -> list[DispatchPlan]:
    """배차안 3개 생성 후 DB 저장. 저장된 DispatchPlan 리스트 반환."""

    waypoints = await _load_waypoints(db, company_id, waypoint_ids)
    vehicles = await _load_vehicles(db, company_id, vehicle_ids)
    drivers = await _load_drivers(db, company_id, driver_ids)

    wp_inputs = [
        WaypointInput(
            id=w.id,
            lat=float(w.lat) if w.lat is not None else None,
            lng=float(w.lng) if w.lng is not None else None,
            time_window_start=w.time_window_start,
            time_window_end=w.time_window_end,
            service_time_minutes=w.service_time_minutes,
            requires_refrigeration=w.constraint.requires_refrigeration if w.constraint else False,
        )
        for w in waypoints
    ]
    v_inputs = [
        VehicleInput(
            id=v.id,
            capacity_kg=float(v.capacity_kg),
            is_refrigerated=v.is_refrigerated,
            available_from=v.available_from,
            available_until=v.available_until,
        )
        for v in vehicles
    ]
    d_inputs = [
        DriverInput(id=d.id, work_start=d.work_start, work_end=d.work_end)
        for d in drivers
    ]

    plan_outputs = dispatch_engine.generate_plans(wp_inputs, v_inputs, d_inputs)

    # waypoint id → Waypoint 모델 맵
    wp_map = {w.id: w for w in waypoints}

    saved_plans: list[DispatchPlan] = []
    for plan_out in plan_outputs:
        plan = await _save_plan(db, company_id, dispatch_date, plan_out, wp_map)
        saved_plans.append(plan)

    await db.commit()
    return saved_plans


# ── DB 조회 ──────────────────────────────────────────────────────────────

async def _load_waypoints(
    db: AsyncSession,
    company_id: uuid.UUID,
    ids: list[uuid.UUID] | None,
) -> list[Waypoint]:
    stmt = (
        select(Waypoint)
        .where(Waypoint.company_id == company_id, Waypoint.is_active.is_(True))
        .options(selectinload(Waypoint.constraint))
    )
    if ids:
        stmt = stmt.where(Waypoint.id.in_(ids))
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def _load_vehicles(
    db: AsyncSession,
    company_id: uuid.UUID,
    ids: list[uuid.UUID] | None,
) -> list[Vehicle]:
    stmt = select(Vehicle).where(Vehicle.company_id == company_id, Vehicle.is_active.is_(True))
    if ids:
        stmt = stmt.where(Vehicle.id.in_(ids))
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def _load_drivers(
    db: AsyncSession,
    company_id: uuid.UUID,
    ids: list[uuid.UUID] | None,
) -> list[Driver]:
    stmt = select(Driver).where(Driver.company_id == company_id, Driver.is_active.is_(True))
    if ids:
        stmt = stmt.where(Driver.id.in_(ids))
    result = await db.execute(stmt)
    return list(result.scalars().all())


# ── DB 저장 ──────────────────────────────────────────────────────────────

async def _save_plan(
    db: AsyncSession,
    company_id: uuid.UUID,
    dispatch_date: date,
    plan_out: PlanOutput,
    wp_map: dict[uuid.UUID, Waypoint],
) -> DispatchPlan:
    plan = DispatchPlan(
        company_id=company_id,
        dispatch_date=dispatch_date,
        name=_STRATEGY_NAMES[plan_out.strategy],
        strategy=plan_out.strategy,
        total_distance_km=plan_out.total_distance_km,
        estimated_completion_minutes=plan_out.estimated_completion_minutes,
    )
    db.add(plan)
    await db.flush()

    for route_out in plan_out.routes:
        route = Route(
            dispatch_plan_id=plan.id,
            driver_id=route_out.driver_id,
            vehicle_id=route_out.vehicle_id,
            estimated_distance_km=route_out.estimated_distance_km,
        )
        db.add(route)
        await db.flush()

        # 기사 링크 (당일 만료)
        expires = datetime.combine(dispatch_date, time(23, 59, 59), tzinfo=timezone.utc)
        link = DriverLink(route_id=route.id, driver_id=route_out.driver_id, expires_at=expires)
        db.add(link)

        # 배송 순서
        for seq, wp_id in enumerate(route_out.waypoint_ids_ordered, start=1):
            db.add(RouteWaypoint(
                route_id=route.id,
                waypoint_id=wp_id,
                sequence=seq,
            ))

    return plan


async def load_plan_with_routes(
    db: AsyncSession,
    plan_id: uuid.UUID,
    company_id: uuid.UUID,
) -> DispatchPlan | None:
    result = await db.execute(
        select(DispatchPlan)
        .where(DispatchPlan.id == plan_id, DispatchPlan.company_id == company_id)
        .options(
            selectinload(DispatchPlan.routes).selectinload(Route.route_waypoints).selectinload(RouteWaypoint.waypoint).selectinload(Waypoint.constraint),
            selectinload(DispatchPlan.routes).selectinload(Route.driver),
            selectinload(DispatchPlan.routes).selectinload(Route.vehicle),
        )
    )
    return result.scalar_one_or_none()
