import uuid
from datetime import date, datetime, time

from pydantic import BaseModel


class NavLinks(BaseModel):
    tmap: str | None = None
    kakao: str | None = None
    naver: str | None = None


class StopConstraint(BaseModel):
    requires_refrigeration: bool
    requires_inspection: bool
    requires_return_pickup: bool
    unloading_location: str | None
    special_notes: str | None


class StopResponse(BaseModel):
    """기사가 보는 개별 배송지 정보."""
    route_waypoint_id: uuid.UUID
    sequence: int
    name: str
    address: str
    time_window_start: time | None
    time_window_end: time | None
    service_time_minutes: int
    notes: str | None
    constraint: StopConstraint | None
    status: str                          # pending | completed | failed
    actual_arrival: datetime | None
    completion_photo_url: str | None
    driver_memo: str | None
    nav_links: NavLinks                  # 지도앱 딥링크


class DriverRouteResponse(BaseModel):
    """기사 링크 조회 전체 응답."""
    driver_name: str
    dispatch_date: date
    total_stops: int
    completed_stops: int
    stops: list[StopResponse]


class CompleteStopRequest(BaseModel):
    driver_memo: str | None = None


class UpdateStopResponse(BaseModel):
    route_waypoint_id: uuid.UUID
    status: str
    actual_arrival: datetime | None
    driver_memo: str | None
    completion_photo_url: str | None


class PhotoUploadResponse(BaseModel):
    route_waypoint_id: uuid.UUID
    photo_url: str
