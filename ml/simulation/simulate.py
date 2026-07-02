"""
시나리오에 실제 배차 엔진을 돌리고, 현실적인 실행(교통 지연·하역 편차)을
시뮬레이션해 '지연 발생 비율' 레이블을 만든다.

배차안 1개당 학습 행 1개:
  X = 플랜 레벨 피처 (ml.predict.features)
  y = 지연 배송지 비율 (0.0 ~ 1.0)
"""

import random

from ml.dispatch import engine as dispatch_engine
from ml.dispatch.engine import WaypointInput
from ml.dispatch.geo import road_distance, travel_minutes
from ml.predict.features import PlanFeatureInput, build_features
from ml.simulation.generator import Scenario, generate_scenarios


def _traffic_multiplier(hour: int) -> float:
    """시간대별 교통 혼잡 계수."""
    if 7 <= hour <= 9:
        return 1.5   # 아침 러시
    if 17 <= hour <= 19:
        return 1.6   # 저녁 러시
    if 11 <= hour <= 14:
        return 1.15  # 점심 혼잡
    if hour >= 22 or hour <= 5:
        return 0.9   # 심야 원활
    return 1.0


def _minutes_of_day(t) -> int:
    return t.hour * 60 + t.minute


def _simulate_route_delays(
    ordered: list[WaypointInput],
    start_hour: int,
    rng: random.Random,
) -> tuple[int, int]:
    """한 경로 실행 시뮬레이션 → (지연 건수, 총 건수)."""
    delayed = 0
    total = 0
    current = start_hour * 60.0
    prev: WaypointInput | None = None

    for wp in ordered:
        if prev is not None and None not in (prev.lat, prev.lng, wp.lat, wp.lng):
            leg = road_distance(prev.lat, prev.lng, wp.lat, wp.lng)
            base = travel_minutes(leg)
            hour = int(current // 60) % 24
            mult = _traffic_multiplier(hour) * rng.uniform(0.85, 1.30)
            current += base * mult

        arrival_tod = current % (24 * 60)
        if wp.time_window_end is not None:
            if arrival_tod > _minutes_of_day(wp.time_window_end):
                delayed += 1
        total += 1

        current += wp.service_time_minutes * rng.uniform(0.8, 1.4)
        prev = wp

    return delayed, total


def _plan_rows(scenario: Scenario, rng: random.Random) -> list[tuple[list[float], float]]:
    """시나리오 → 배차안 3개 각각의 (피처, 레이블)."""
    try:
        plans = dispatch_engine.generate_plans(
            scenario.waypoints, scenario.vehicles, scenario.drivers
        )
    except ValueError:
        return []  # 유효하지 않은 조합(예: 냉장 차량 없음)은 스킵

    wp_map = {w.id: w for w in scenario.waypoints}
    rows: list[tuple[list[float], float]] = []

    for plan in plans:
        if not plan.routes:
            continue

        stops_per_route: list[int] = []
        route_distances: list[float] = []
        service_minutes: list[int] = []
        refrig_flags: list[bool] = []
        deadlines: list[int | None] = []

        total_delayed = 0
        total_stops = 0

        for r in plan.routes:
            ordered = [wp_map[wid] for wid in r.waypoint_ids_ordered]
            stops_per_route.append(len(ordered))
            route_distances.append(r.estimated_distance_km)
            for wp in ordered:
                service_minutes.append(wp.service_time_minutes)
                refrig_flags.append(wp.requires_refrigeration)
                deadlines.append(
                    _minutes_of_day(wp.time_window_end) if wp.time_window_end else None
                )
            d, t = _simulate_route_delays(ordered, scenario.start_hour, rng)
            total_delayed += d
            total_stops += t

        if total_stops == 0:
            continue

        features = build_features(PlanFeatureInput(
            strategy=plan.strategy,
            stops_per_route=stops_per_route,
            route_distances_km=route_distances,
            service_minutes=service_minutes,
            refrigerated_flags=refrig_flags,
            deadline_minutes=deadlines,
        ))
        label = total_delayed / total_stops
        rows.append((features, label))

    return rows


def build_dataset(n_scenarios: int, seed: int = 42) -> tuple[list[list[float]], list[float]]:
    """N개 시나리오 → (X, y)."""
    sim_rng = random.Random(seed + 1000)
    X: list[list[float]] = []
    y: list[float] = []
    for scenario in generate_scenarios(n_scenarios, seed=seed):
        for features, label in _plan_rows(scenario, sim_rng):
            X.append(features)
            y.append(label)
    return X, y
