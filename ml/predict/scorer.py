"""
배차안 지연 위험도 예측.

현재: 규칙 기반 휴리스틱 (실데이터 부족으로 ML 학습 불가)
추후: 실배송 완료 데이터 축적 후 LightGBM 모델로 교체.
      predict() 인터페이스는 동일하게 유지.
"""

from dataclasses import dataclass


@dataclass
class PlanFeatures:
    strategy: str             # delay_min / distance_min / workload_equal
    total_distance_km: float  # 총 이동거리
    stops_per_route: list[int]  # 기사별 배송지 수
    has_refrigerated: bool    # 냉장 배송지 포함 여부


@dataclass
class PredictionResult:
    delay_risk_score: float   # 0.0 (낮음) ~ 1.0 (높음)
    delay_risk_label: str     # "낮음" | "중간" | "높음"


_BASE_RISK: dict[str, float] = {
    "delay_min": 0.15,      # 마감시간 우선 → 지연 위험 가장 낮음
    "distance_min": 0.32,   # 거리 최적화 위주 → 중간
    "workload_equal": 0.48, # 균등 분배 (마감 무시 가능) → 높음
}


def predict(features: PlanFeatures) -> PredictionResult:
    base = _BASE_RISK.get(features.strategy, 0.35)

    # 이동거리 보정: 50km 초과분에 비례해 최대 +0.15
    dist_penalty = min(max(features.total_distance_km - 50, 0) / 200 * 0.15, 0.15)

    # 편차 보정: 기사별 배송지 수 불균형 클수록 위험 ↑ (최대 +0.10)
    stops = features.stops_per_route
    if len(stops) > 1:
        avg = sum(stops) / len(stops)
        std = (sum((s - avg) ** 2 for s in stops) / len(stops)) ** 0.5
        variance_penalty = min((std / avg) * 0.10, 0.10) if avg > 0 else 0.0
    else:
        variance_penalty = 0.0

    # 냉장 보정: 냉장 배송지 있으면 소폭 위험 ↑ (+0.05)
    refrig_penalty = 0.05 if features.has_refrigerated else 0.0

    score = min(base + dist_penalty + variance_penalty + refrig_penalty, 1.0)

    if score < 0.30:
        label = "낮음"
    elif score < 0.55:
        label = "중간"
    else:
        label = "높음"

    return PredictionResult(delay_risk_score=round(score, 3), delay_risk_label=label)
