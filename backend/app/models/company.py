import uuid
from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class PlanTier(str, Enum):
    BASIC = "basic"
    PRO = "pro"
    BUSINESS = "business"


class Company(Base):
    __tablename__ = "companies"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    business_number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    plan: Mapped[str] = mapped_column(String(20), nullable=False, default=PlanTier.BASIC)
    is_active: Mapped[bool] = mapped_column(nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    vehicles: Mapped[list["Vehicle"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    drivers: Mapped[list["Driver"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    waypoints: Mapped[list["Waypoint"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    dispatch_plans: Mapped[list["DispatchPlan"]] = relationship(back_populates="company", cascade="all, delete-orphan")
