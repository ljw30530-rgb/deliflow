import uuid
from datetime import datetime, time

from pydantic import BaseModel


class DriverCreate(BaseModel):
    name: str
    phone: str
    work_start: time
    work_end: time


class DriverUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    work_start: time | None = None
    work_end: time | None = None
    is_active: bool | None = None


class DriverResponse(BaseModel):
    id: uuid.UUID
    company_id: uuid.UUID
    name: str
    phone: str
    work_start: time
    work_end: time
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
