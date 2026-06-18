import uuid
from datetime import datetime, time

from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text, Time, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Waypoint(Base):
    """배송지 (거래처 단위). 납품 조건 포함."""

    __tablename__ = "waypoints"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False)

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    address: Mapped[str] = mapped_column(String(255), nullable=False)
    lat: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    lng: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)

    # 납품 시간 창
    time_window_start: Mapped[time | None] = mapped_column(Time, nullable=True)
    time_window_end: Mapped[time | None] = mapped_column(Time, nullable=True)

    # 하역 예상 시간 (분)
    service_time_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)

    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    is_active: Mapped[bool] = mapped_column(nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    company: Mapped["Company"] = relationship(back_populates="waypoints")
    constraint: Mapped["DeliveryConstraint"] = relationship(back_populates="waypoint", uselist=False, cascade="all, delete-orphan")
    route_waypoints: Mapped[list["RouteWaypoint"]] = relationship(back_populates="waypoint")


class DeliveryConstraint(Base):
    """배송 조건 — Waypoint에 딸린 제약 조건."""

    __tablename__ = "delivery_constraints"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    waypoint_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("waypoints.id", ondelete="CASCADE"), nullable=False, unique=True)

    requires_refrigeration: Mapped[bool] = mapped_column(nullable=False, default=False)
    requires_inspection: Mapped[bool] = mapped_column(nullable=False, default=False)
    requires_return_pickup: Mapped[bool] = mapped_column(nullable=False, default=False)
    unloading_location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    special_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    waypoint: Mapped["Waypoint"] = relationship(back_populates="constraint")
