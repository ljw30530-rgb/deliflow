"""
카카오 Local API — 주소 → 위경도 변환.

- REST API 키 미설정 시 조용히 None 반환 (기능 전체가 선택적)
- 도로명 주소 우선, 없으면 지번 주소 사용
- 일일 무료 300,000 회 / 10 QPS 제한 → 배치 시 호출 간격 준수

Kakao API docs: https://developers.kakao.com/docs/latest/ko/local/dev-guide#address-coord
"""

import asyncio
import logging

import httpx

from app.config import settings

log = logging.getLogger(__name__)

_URL = "https://dapi.kakao.com/v2/local/search/address.json"
_TIMEOUT = 5.0
_BATCH_INTERVAL = 0.12  # 초 — 10 QPS 안전 마진


async def geocode(address: str) -> tuple[float, float] | None:
    """
    주소 문자열 → (위도, 경도).
    API 키 미설정이거나 주소를 찾지 못하면 None.
    """
    if not settings.KAKAO_REST_API_KEY:
        return None

    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        try:
            resp = await client.get(
                _URL,
                params={"query": address},
                headers={"Authorization": f"KakaoAK {settings.KAKAO_REST_API_KEY}"},
            )
            resp.raise_for_status()
        except httpx.HTTPStatusError as e:
            log.warning("카카오 API HTTP 오류 %s: %s", e.response.status_code, address)
            return None
        except httpx.RequestError as e:
            log.warning("카카오 API 네트워크 오류: %s", e)
            return None

    docs = resp.json().get("documents", [])
    if not docs:
        log.debug("주소 미검색: %s", address)
        return None

    # road_address(도로명) 우선, 없으면 address(지번)
    coord = docs[0].get("road_address") or docs[0].get("address")
    if not coord:
        return None

    try:
        # Kakao: x = 경도(lng), y = 위도(lat)
        return float(coord["y"]), float(coord["x"])
    except (KeyError, ValueError):
        return None


async def batch_geocode_waypoints(waypoints: list) -> dict:
    """
    좌표 없는 Waypoint 리스트를 순차 지오코딩.
    DB 세션은 호출자가 관리 (flush/commit 은 호출자 책임).

    반환값: { "total": int, "success": int, "failed": int, "skipped": int }
    """
    if not settings.KAKAO_REST_API_KEY:
        return {"total": len(waypoints), "success": 0, "failed": 0,
                "skipped": len(waypoints), "reason": "KAKAO_REST_API_KEY 미설정"}

    total = success = failed = skipped = 0

    for wp in waypoints:
        # 이미 좌표 있으면 스킵
        if wp.lat is not None and wp.lng is not None:
            skipped += 1
            continue

        total += 1
        result = await geocode(wp.address)
        if result:
            wp.lat, wp.lng = result
            success += 1
        else:
            failed += 1

        # QPS 제한 준수
        await asyncio.sleep(_BATCH_INTERVAL)

    return {"total": total, "success": success, "failed": failed, "skipped": skipped}
