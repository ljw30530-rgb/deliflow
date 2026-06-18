import uuid
from datetime import datetime

from pydantic import BaseModel


class CompanyUpdate(BaseModel):
    name: str | None = None


class CompanyResponse(BaseModel):
    id: uuid.UUID
    name: str
    business_number: str
    plan: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
