import uuid
from datetime import datetime, time

from pydantic import BaseModel


class DeliveryConstraintCreate(BaseModel):
    requires_refrigeration: bool = False
    requires_inspection: bool = False
    requires_return_pickup: bool = False
    unloading_location: str | None = None
    special_notes: str | None = None


class DeliveryConstraintResponse(BaseModel):
    requires_refrigeration: bool
    requires_inspection: bool
    requires_return_pickup: bool
    unloading_location: str | None
    special_notes: str | None

    model_config = {"from_attributes": True}


class WaypointCreate(BaseModel):
    name: str
    address: str
    lat: float | None = None
    lng: float | None = None
    time_window_start: time | None = None
    time_window_end: time | None = None
    service_time_minutes: int = 15
    notes: str | None = None
    constraint: DeliveryConstraintCreate | None = None


class WaypointUpdate(BaseModel):
    name: str | None = None
    address: str | None = None
    lat: float | None = None
    lng: float | None = None
    time_window_start: time | None = None
    time_window_end: time | None = None
    service_time_minutes: int | None = None
    notes: str | None = None
    is_active: bool | None = None
    constraint: DeliveryConstraintCreate | None = None


class WaypointResponse(BaseModel):
    id: uuid.UUID
    company_id: uuid.UUID
    name: str
    address: str
    lat: float | None
    lng: float | None
    time_window_start: time | None
    time_window_end: time | None
    service_time_minutes: int
    notes: str | None
    is_active: bool
    constraint: DeliveryConstraintResponse | None
    created_at: datetime

    model_config = {"from_attributes": True}
