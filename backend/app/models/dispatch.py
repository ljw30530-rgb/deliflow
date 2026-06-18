import secrets
import uuid
from datetime import date, datetime
from enum import Enum

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class DispatchStrategy(str, Enum):
    DELAY_MIN = "delay_min"          # 지연 최소형
    DISTANCE_MIN = "distance_min"    # 이동거리 최소형
    WORKLOAD_EQUAL = "workload_equal"  # 업무량 균등형


class PlanStatus(str, Enum):
    DRAFT = "draft"          # 생성됨, 미선택
    SELECTED = "selected"    # 담당자가 선택
    SENT = "sent"            # 기사에게 발송됨
    COMPLETED = "completed"  # 배송 완료


class RouteWaypointStatus(str, Enum):
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"


class NotificationChannel(str, Enum):
    KAKAO = "kakao"
    SMS = "sms"


class DispatchPlan(Base):
    """하루치 배차안. 후보를 여러 개 생성하고 담당자가 하나를 선택."""

    __tablename__ = "dispatch_plans"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False)

    dispatch_date: Mapped[date] = mapped_column(Date, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    strategy: Mapped[str] = mapped_column(String(30), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=PlanStatus.DRAFT)

    total_distance_km: Mapped[float | None] = mapped_column(nullable=True)
    # ML 예측 보조 지표 (2단계에서 채움)
    estimated_completion_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    delay_risk_score: Mapped[float | None] = mapped_column(nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    company: Mapped["Company"] = relationship(back_populates="dispatch_plans")
    routes: Mapped[list["Route"]] = relationship(back_populates="dispatch_plan", cascade="all, delete-orphan")


class Route(Base):
    """기사 한 명의 당일 배송 순서 리스트."""

    __tablename__ = "routes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dispatch_plan_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("dispatch_plans.id", ondelete="CASCADE"), nullable=False)
    driver_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("drivers.id"), nullable=False)
    vehicle_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("vehicles.id"), nullable=False)

    # 예상 총 이동거리 (km)
    estimated_distance_km: Mapped[float | None] = mapped_column(nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    dispatch_plan: Mapped["DispatchPlan"] = relationship(back_populates="routes")
    driver: Mapped["Driver"] = relationship(back_populates="routes")
    vehicle: Mapped["Vehicle"] = relationship(back_populates="routes")
    route_waypoints: Mapped[list["RouteWaypoint"]] = relationship(back_populates="route", order_by="RouteWaypoint.sequence", cascade="all, delete-orphan")
    driver_link: Mapped["DriverLink"] = relationship(back_populates="route", uselist=False, cascade="all, delete-orphan")


class RouteWaypoint(Base):
    """Route 내 개별 배송지 — 배송 순서, 완료 상태, 사진 포함."""

    __tablename__ = "route_waypoints"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    route_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("routes.id", ondelete="CASCADE"), nullable=False)
    waypoint_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("waypoints.id"), nullable=False)

    sequence: Mapped[int] = mapped_column(Integer, nullable=False)

    estimated_arrival: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    actual_arrival: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    status: Mapped[str] = mapped_column(String(20), nullable=False, default=RouteWaypointStatus.PENDING)
    completion_photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    driver_memo: Mapped[str | None] = mapped_column(Text, nullable=True)

    route: Mapped["Route"] = relationship(back_populates="route_waypoints")
    waypoint: Mapped["Waypoint"] = relationship(back_populates="route_waypoints")


class DriverLink(Base):
    """기사에게 전달하는 토큰 기반 URL. 당일 만료 랜덤 토큰."""

    __tablename__ = "driver_links"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    route_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("routes.id", ondelete="CASCADE"), nullable=False, unique=True)
    driver_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("drivers.id"), nullable=False)

    token: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, default=lambda: secrets.token_urlsafe(48))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sent_via: Mapped[str | None] = mapped_column(String(10), nullable=True)

    route: Mapped["Route"] = relationship(back_populates="driver_link")
    driver: Mapped["Driver"] = relationship(back_populates="driver_links")
