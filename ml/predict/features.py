"""
배차안 지연 위험도 예측용 피처 정의 (학습·추론 공용).

학습(ml.simulation)과 추론(backend _serialize_plan)이 반드시 같은 순서·정의로
피처를 만들어야 train/serve skew가 없다. 그래서 여기 한 곳에서만 정의한다.

추론 시점(저장된 DispatchPlan)에서 신뢰성 있게 얻을 수 있는 값만 사용:
estimated_arrival 은 저장되지 않으므로 피처에서 제외한다.
"""

from dataclasses import dataclass

STRATEGY_CODE: dict[str, int] = {
    "delay_min": 0,
    "distance_min": 1,
    "workload_equal": 2,
}

FEATURE_NAMES: list[str] = [
    "strategy_code",         # 전략 (0/1/2) — 범주형
    "num_waypoints",         # 총 배송지 수
    "num_routes",            # 기사(경로) 수
    "total_distance_km",     # 총 이동거리
    "avg_stops_per_route",   # 경로당 평균 배송지 수
    "std_stops_per_route",   # 경로별 배송지 수 표준편차 (업무 불균형)
    "max_route_distance_km", # 가장 긴 경로 거리
    "avg_service_minutes",   # 평균 하역 시간
    "refrigerated_ratio",    # 냉장 배송지 비율
    "deadline_ratio",        # 납품 마감시간이 있는 배송지 비율
    "tight_window_ratio",    # 마감이 촉박한(오후 이른 시간) 배송지 비율
]

# HistGradientBoosting 에 넘길 범주형 피처 인덱스
CATEGORICAL_INDICES: list[int] = [FEATURE_NAMES.index("strategy_code")]


@dataclass
class PlanFeatureInput:
    strategy: str
    stops_per_route: list[int]          # 경로별 배송지 수
    route_distances_km: list[float]     # 경로별 이동거리
    service_minutes: list[int]          # 배송지별 하역 시간
    refrigerated_flags: list[bool]      # 배송지별 냉장 여부
    deadline_minutes: list[int | None]  # 배송지별 마감시각(자정 기준 분), 없으면 None


def _std(xs: list[float]) -> float:
    if len(xs) <= 1:
        return 0.0
    avg = sum(xs) / len(xs)
    return (sum((x - avg) ** 2 for x in xs) / len(xs)) ** 0.5


def build_features(inp: PlanFeatureInput) -> list[float]:
    """PlanFeatureInput → FEATURE_NAMES 순서의 피처 벡터."""
    num_waypoints = len(inp.service_minutes)
    num_routes = max(len(inp.stops_per_route), 1)
    stops = inp.stops_per_route or [0]

    total_distance = sum(inp.route_distances_km)
    max_route_dist = max(inp.route_distances_km, default=0.0)
    avg_service = sum(inp.service_minutes) / num_waypoints if num_waypoints else 0.0
    refrig_ratio = (sum(inp.refrigerated_flags) / num_waypoints) if num_waypoints else 0.0

    with_deadline = [d for d in inp.deadline_minutes if d is not None]
    deadline_ratio = (len(with_deadline) / num_waypoints) if num_waypoints else 0.0
    # 촉박: 마감이 14:00(840분) 이전
    tight = sum(1 for d in with_deadline if d <= 840)
    tight_ratio = (tight / num_waypoints) if num_waypoints else 0.0

    return [
        float(STRATEGY_CODE.get(inp.strategy, 1)),
        float(num_waypoints),
        float(num_routes),
        float(round(total_distance, 3)),
        float(round(sum(stops) / len(stops), 3)),
        float(round(_std([float(s) for s in stops]), 3)),
        float(round(max_route_dist, 3)),
        float(round(avg_service, 3)),
        float(round(refrig_ratio, 4)),
        float(round(deadline_ratio, 4)),
        float(round(tight_ratio, 4)),
    ]


def risk_label(score: float) -> str:
    if score < 0.30:
        return "낮음"
    if score < 0.55:
        return "중간"
    return "높음"
