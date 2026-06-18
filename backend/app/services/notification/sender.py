"""
배차안 → 기사별 알림 발송 오케스트레이터.
DriverLink 토큰으로 기사 모바일 웹 URL을 생성하고 Solapi로 발송.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import settings
from app.models.dispatch import DispatchPlan, DriverLink, PlanStatus, Route
from app.models.driver import Driver
from app.services.notification.solapi import SolapiMessage, SendResult, send_messages


@dataclass
class DriverSendResult:
    driver_id: uuid.UUID
    driver_name: str
    phone: str
    success: bool
    channel: str | None = None
    error: str | None = None


@dataclass
class SendSummary:
    total: int
    sent: int
    failed: int
    results: list[DriverSendResult]


async def send_driver_links(
    db: AsyncSession,
    plan: DispatchPlan,
) -> SendSummary:
    """
    선택된 배차안의 모든 기사에게 링크 발송.
    - plan.status 가 selected 가 아니어도 재발송 허용 (담당자 재발송 시나리오)
    - 발송 성공 시 DriverLink.sent_at, sent_via 업데이트
    - plan.status → sent (1건 이상 성공 시)
    """
    routes = await _load_routes_with_links(db, plan.id)

    if not routes:
        return SendSummary(total=0, sent=0, failed=0, results=[])

    messages: list[SolapiMessage] = []
    route_meta: list[tuple[Route, DriverLink, Driver]] = []

    for route in routes:
        link = route.driver_link
        driver = route.driver
        if not link or not driver:
            continue

        driver_url = f"{settings.DRIVER_LINK_BASE_URL}/{link.token}"
        waypoint_count = len(route.route_waypoints)

        messages.append(SolapiMessage(
            to=driver.phone,
            driver_name=driver.name,
            dispatch_date=str(plan.dispatch_date),
            waypoint_count=waypoint_count,
            driver_link=driver_url,
        ))
        route_meta.append((route, link, driver))

    send_results: list[SendResult] = await send_messages(messages)

    # DB 업데이트 + 결과 정리
    now = datetime.now(timezone.utc)
    driver_results: list[DriverSendResult] = []
    sent_count = 0

    for (route, link, driver), result in zip(route_meta, send_results):
        if result.success:
            link.sent_at = now
            link.sent_via = result.channel or "sms"
            sent_count += 1

        driver_results.append(DriverSendResult(
            driver_id=driver.id,
            driver_name=driver.name,
            phone=driver.phone,
            success=result.success,
            channel=result.channel,
            error=result.error,
        ))

    if sent_count > 0 and plan.status == PlanStatus.SELECTED:
        plan.status = PlanStatus.SENT

    await db.commit()

    return SendSummary(
        total=len(driver_results),
        sent=sent_count,
        failed=len(driver_results) - sent_count,
        results=driver_results,
    )


async def _load_routes_with_links(
    db: AsyncSession,
    plan_id: uuid.UUID,
) -> list[Route]:
    result = await db.execute(
        select(Route)
        .where(Route.dispatch_plan_id == plan_id)
        .options(
            selectinload(Route.driver),
            selectinload(Route.driver_link),
            selectinload(Route.route_waypoints),
        )
    )
    return list(result.scalars().all())
