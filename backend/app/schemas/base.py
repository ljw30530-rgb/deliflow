from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    data: T | None = None
    error: str | None = None
    meta: dict | None = None


def ok(data: T, meta: dict | None = None) -> ApiResponse[T]:
    return ApiResponse(data=data, meta=meta)


def err(message: str) -> ApiResponse[None]:
    return ApiResponse(error=message)
