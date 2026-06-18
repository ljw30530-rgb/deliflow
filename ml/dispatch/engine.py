"""
배차 엔진 (MVP 1단계 — 규칙 기반).

3가지 후보안 생성:
  - delay_min    : 납품 마감시간 기준 우선 배송 (지연 최소형)
  - distance_min : 이동거리 최소화 (Nearest Neighbor TSP)
  - workload_equal: 기사별 배송지 수 균등화

좌표(lat/lng)가 없는 배송지는 라운드로빈으로 배정하고 거리 계산에서 제외.
"""

import uuid
from dataclasses import dataclass, field
from datetime import date, datetime, time, timezone

from ml.dispatch import clustering, geo, route


# ── 입력 데이터 타입 ──────────────────────────────────────────────────────

@dataclass
class WaypointInput:
    id: uuid.UUID
    lat: float | None
    lng: float | None
    time_window_start: time | None
    time_window_end: time | None
    service_time_minutes: int
    requires_refrigeration: bool


@dataclass
class VehicleInput:
    id: uuid.UUID
    capacity_kg: float
    is_refrigerated: bool
    available_from: time
    available_until: time


@dataclass
class DriverInput:
    id: uuid.UUID
    work_start: time
    work_end: time


# ── 출력 데이터 타입 ──────────────────────────────────────────────────────

@dataclass
class RouteOutput:
    driver_id: uuid.UUID
    vehicle_id: uuid.UUID
    waypoint_ids_ordered: list[uuid.UUID]
    estimated_distance_km: float
    estimated_duration_minutes: int


@dataclass
class PlanOutput:
    strategy: str
    routes: list[RouteOutput]
    total_distance_km: float
    estimated_completion_minutes: int


@dataclass
class _Pair:
    driver: DriverInput
    vehicle: VehicleInput


# ── 메인 진입점 ──────────────────────────────────────────────────────────

def generate_plans(
    waypoints: list[WaypointInput],
    vehicles: list[VehicleInput],
    drivers: list[DriverInput],
) -> list[PlanOutput]:
    """
    배차안 3개 생성. 최소 요건:
      - waypoints 1개 이상
      - vehicles, drivers 각 1개 이상
      - 냉장 배송지 있으면 냉장 차량 1개 이상 필요
    """
    _validate(waypoints, vehicles, drivers)

    pairs = _pair_drivers_vehicles(drivers, vehicles)
    return [
        _build_plan("delay_min", waypoints, pairs),
        _build_plan("distance_min", waypoints, pairs),
        _build_plan("workload_equal", waypoints, pairs),
    ]


# ── 검증 ─────────────────────────────────────────────────────────────────

def _validate(
    waypoints: list[WaypointInput],
    vehicles: list[VehicleInput],
    drivers: list[DriverInput],
) -> None:
    if not waypoints:
        raise ValueError("배송지가 없습니다")
    if not vehicles:
        raise ValueError("등록된 차량이 없습니다")
    if not drivers:
        raise ValueError("등록된 기사가 없습니다")

    refrig_needed = any(w.requires_refrigeration for w in waypoints)
    refrig_available = any(v.is_refrigerated for v in vehicles)
    if refrig_needed and not refrig_available:
        raise ValueError("냉장 배송지가 있지만 냉장 차량이 없습니다")


# ── 기사-차량 매칭 ────────────────────────────────────────────────────────

def _pair_drivers_vehicles(
    drivers: list[DriverInput],
    vehicles: list[VehicleInput],
) -> list[_Pair]:
    """
    1:1 매칭.
    - 냉장 차량은 냉장 배송지를 담당해야 하므로 앞쪽에 배치
    - 남는 쪽(드라이버 > 차량 or 반대)은 잘라냄
    """
    sorted_vehicles = sorted(vehicles, key=lambda v: (not v.is_refrigerated, v.available_from))
    sorted_drivers = sorted(drivers, key=lambda d: d.work_start)
    count = min(len(sorted_drivers), len(sorted_vehicles))
    return [_Pair(driver=sorted_drivers[i], vehicle=sorted_vehicles[i]) for i in range(count)]


# ── 전략별 배차안 생성 ────────────────────────────────────────────────────

def _build_plan(
    strategy: str,
    waypoints: list[WaypointInput],
    pairs: list[_Pair],
) -> PlanOutput:
    # 배송지를 pairs에 배정 (클러스터링)
    assignments: list[list[WaypointInput]] = _assign_waypoints(waypoints, pairs, strategy)

    # 전체 좌표가 있는 배송지들로 거리 행렬 구성
    all_coords, coord_idx_map = _build_coord_map(waypoints)
    dist_matrix = geo.build_distance_matrix(all_coords) if all_coords else []

    routes: list[RouteOutput] = []
    for pair, assigned in zip(pairs, assignments):
        if not assigned:
            continue
        ordered = _order_route(assigned, strategy, dist_matrix, coord_idx_map)
        distance = _calc_distance(ordered, dist_matrix, coord_idx_map)
        duration = _estimate_duration(ordered, distance)
        routes.append(RouteOutput(
            driver_id=pair.driver.id,
            vehicle_id=pair.vehicle.id,
            waypoint_ids_ordered=[w.id for w in ordered],
            estimated_distance_km=round(distance, 2),
            estimated_duration_minutes=round(duration),
        ))

    total_dist = round(sum(r.estimated_distance_km for r in routes), 2)
    total_mins = max((r.estimated_duration_minutes for r in routes), default=0)

    return PlanOutput(
        strategy=strategy,
        routes=routes,
        total_distance_km=total_dist,
        estimated_completion_minutes=total_mins,
    )


# ── 배송지 배정 (클러스터링) ───────────────────────────────────────────────

def _assign_waypoints(
    waypoints: list[WaypointInput],
    pairs: list[_Pair],
    strategy: str,
) -> list[list[WaypointInput]]:
    k = len(pairs)
    refrig_pairs_idx = [i for i, p in enumerate(pairs) if p.vehicle.is_refrigerated]
    normal_pairs_idx = [i for i, p in enumerate(pairs) if not p.vehicle.is_refrigerated]

    refrig_wps = [w for w in waypoints if w.requires_refrigeration]
    normal_wps = [w for w in waypoints if not w.requires_refrigeration]

    buckets: list[list[WaypointInput]] = [[] for _ in range(k)]

    # 냉장 배송지 → 냉장 차량에만 배정
    if refrig_wps and refrig_pairs_idx:
        _fill_buckets(refrig_wps, [buckets[i] for i in refrig_pairs_idx], strategy)

    # 일반 배송지 → 전체 차량에 배정
    if normal_wps:
        _fill_buckets(normal_wps, buckets, strategy)

    return buckets


def _fill_buckets(
    wps: list[WaypointInput],
    buckets: list[list[WaypointInput]],
    strategy: str,
) -> None:
    """wps를 buckets에 클러스터링으로 분배."""
    k = len(buckets)
    if k == 1:
        buckets[0].extend(wps)
        return

    # 좌표 있는 것과 없는 것 분리
    with_coord = [w for w in wps if w.lat is not None and w.lng is not None]
    without_coord = [w for w in wps if w.lat is None or w.lng is None]

    # 좌표 있는 것: K-means 클러스터링
    if with_coord:
        coords = [(w.lat, w.lng) for w in with_coord]
        labels = clustering.kmeans(coords, min(k, len(with_coord)))

        if strategy == "workload_equal":
            labels = clustering.rebalance(labels, min(k, len(with_coord)))

        for wp, label in zip(with_coord, labels):
            buckets[label % k].append(wp)

    # 좌표 없는 것: 라운드로빈
    for i, wp in enumerate(without_coord):
        # 현재 가장 적게 담긴 버킷에 배정
        min_bucket = min(range(k), key=lambda j: len(buckets[j]))
        buckets[min_bucket].append(wp)


# ── 경로 순서 결정 ────────────────────────────────────────────────────────

def _order_route(
    assigned: list[WaypointInput],
    strategy: str,
    dist_matrix: list[list[float]],
    coord_idx_map: dict[uuid.UUID, int],
) -> list[WaypointInput]:
    if len(assigned) <= 1:
        return list(assigned)

    indices = list(range(len(assigned)))

    if strategy == "delay_min":
        deadlines = [w.time_window_end for w in assigned]
        ordered_idx = route.sort_by_deadline(indices, deadlines)
    else:
        # distance_min / workload_equal: Nearest Neighbor TSP
        # 글로벌 dist_matrix 인덱스로 변환
        global_indices = [coord_idx_map[w.id] for w in assigned if w.id in coord_idx_map]

        if len(global_indices) == len(assigned) and dist_matrix:
            ordered_global = route.nearest_neighbor_tsp(global_indices, dist_matrix)
            # global index → local index
            global_to_local = {coord_idx_map[w.id]: i for i, w in enumerate(assigned) if w.id in coord_idx_map}
            ordered_idx = [global_to_local[g] for g in ordered_global]
        else:
            # 좌표 없는 배송지는 deadline 정렬로 fallback
            deadlines = [w.time_window_end for w in assigned]
            ordered_idx = route.sort_by_deadline(indices, deadlines)

    return [assigned[i] for i in ordered_idx]


# ── 거리 / 시간 계산 ──────────────────────────────────────────────────────

def _build_coord_map(
    waypoints: list[WaypointInput],
) -> tuple[list[tuple[float, float]], dict[uuid.UUID, int]]:
    """좌표 있는 배송지만 추출 → (coords 리스트, id→인덱스 맵)."""
    coords: list[tuple[float, float]] = []
    idx_map: dict[uuid.UUID, int] = {}
    for wp in waypoints:
        if wp.lat is not None and wp.lng is not None:
            idx_map[wp.id] = len(coords)
            coords.append((wp.lat, wp.lng))
    return coords, idx_map


def _calc_distance(
    ordered: list[WaypointInput],
    dist_matrix: list[list[float]],
    coord_idx_map: dict[uuid.UUID, int],
) -> float:
    if len(ordered) < 2 or not dist_matrix:
        return 0.0
    total = 0.0
    for i in range(len(ordered) - 1):
        a, b = ordered[i], ordered[i + 1]
        if a.id in coord_idx_map and b.id in coord_idx_map:
            total += dist_matrix[coord_idx_map[a.id]][coord_idx_map[b.id]]
    return total


def _estimate_duration(ordered: list[WaypointInput], distance_km: float) -> int:
    """예상 소요시간(분) = 이동시간 + 하역시간 합계."""
    travel = geo.travel_minutes(distance_km)
    service = sum(w.service_time_minutes for w in ordered)
    return int(travel + service)
