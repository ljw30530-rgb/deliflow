import uuid
from datetime import datetime, time

from pydantic import BaseModel


class VehicleCreate(BaseModel):
    name: str
    license_plate: str
    capacity_kg: float
    is_refrigerated: bool = False
    available_from: time
    available_until: time


class VehicleUpdate(BaseModel):
    name: str | None = None
    license_plate: str | None = None
    capacity_kg: float | None = None
    is_refrigerated: bool | None = None
    available_from: time | None = None
    available_until: time | None = None
    is_active: bool | None = None


class VehicleResponse(BaseModel):
    id: uuid.UUID
    company_id: uuid.UUID
    name: str
    license_plate: str
    capacity_kg: float
    is_refrigerated: bool
    available_from: time
    available_until: time
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
