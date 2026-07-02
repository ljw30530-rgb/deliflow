import uuid
from datetime import date, datetime

from pydantic import BaseModel


class GeneratePlansRequest(BaseModel):
    dispatch_date: date
    waypoint_ids: list[uuid.UUID] | None = None  # None이면 회사 전체 활성 배송지 사용
    vehicle_ids: list[uuid.UUID] | None = None   # None이면 전체 활성 차량
    driver_ids: list[uuid.UUID] | None = None    # None이면 전체 활성 기사


class RouteWaypointSummary(BaseModel):
    waypoint_id: uuid.UUID
    sequence: int
    waypoint_name: str
    address: str
    estimated_arrival: datetime | None
    lat: float | None = None
    lng: float | None = None

    model_config = {"from_attributes": True}


class RouteSummary(BaseModel):
    id: uuid.UUID
    driver_id: uuid.UUID
    driver_name: str
    vehicle_id: uuid.UUID
    vehicle_name: str
    estimated_distance_km: float | None
    waypoints: list[RouteWaypointSummary]

    model_config = {"from_attributes": True}


class DispatchPlanResponse(BaseModel):
    id: uuid.UUID
    dispatch_date: date
    name: str
    strategy: str
    status: str
    total_distance_km: float | None
    estimated_completion_minutes: int | None
    routes: list[RouteSummary]
    created_at: datetime
    delay_risk_score: float | None = None
    delay_risk_label: str | None = None

    model_config = {"from_attributes": True}


class SendResultResponse(BaseModel):
    driver_id: uuid.UUID
    driver_name: str
    phone: str
    success: bool
    channel: str | None = None   # "kakao" | "sms" | "dry-run"
    error: str | None = None


class SendSummaryResponse(BaseModel):
    total: int
    sent: int
    failed: int
    results: list[SendResultResponse]


class DispatchPlanListItem(BaseModel):
    id: uuid.UUID
    dispatch_date: date
    name: str
    strategy: str
    status: str
    total_distance_km: float | None
    estimated_completion_minutes: int | None
    created_at: datetime

    model_config = {"from_attributes": True}
