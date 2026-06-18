"""좌표 기반 거리 계산. 카카오 지도 API 연동 전 직선거리(Haversine) × 도로계수로 근사."""

import math

_EARTH_R = 6371.0
_ROAD_FACTOR = 1.3  # 직선거리 → 도로거리 근사 계수 (한국 도심 기준)
_AVG_SPEED_KMH = 30.0  # 도심 배송 평균 속도


def haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """두 좌표 간 직선거리 (km)."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * _EARTH_R * math.asin(math.sqrt(a))


def road_distance(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """도로거리 근사 (km)."""
    return haversine(lat1, lng1, lat2, lng2) * _ROAD_FACTOR


def travel_minutes(distance_km: float) -> float:
    """거리(km) → 예상 이동시간(분)."""
    return (distance_km / _AVG_SPEED_KMH) * 60


def build_distance_matrix(coords: list[tuple[float, float]]) -> list[list[float]]:
    """좌표 리스트 → N×N 도로거리 행렬 (km)."""
    n = len(coords)
    matrix = [[0.0] * n for _ in range(n)]
    for i in range(n):
        for j in range(i + 1, n):
            d = road_distance(coords[i][0], coords[i][1], coords[j][0], coords[j][1])
            matrix[i][j] = d
            matrix[j][i] = d
    return matrix
