"""
배차안 지연 위험도 예측.

학습된 모델(ml/models/delay_risk.pkl)이 있고 sklearn 이 설치돼 있으면 모델로 예측,
없으면 규칙 기반 휴리스틱으로 자동 폴백한다. → 배포 환경에 sklearn 이 없어도 안전.

모델 학습:  python -m ml.train.train --scenarios 6000
"""

import logging
from dataclasses import dataclass
from pathlib import Path

from ml.predict.features import PlanFeatureInput, build_features, risk_label

log = logging.getLogger(__name__)

_MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "delay_risk.pkl"

# 하위 호환: 기존 규칙 기반 인터페이스
PlanFeatures = PlanFeatureInput


@dataclass
class PredictionResult:
    delay_risk_score: float   # 0.0 (낮음) ~ 1.0 (높음)
    delay_risk_label: str     # "낮음" | "중간" | "높음"
    source: str               # "model" | "rule"


# ── 모델 로딩 (지연 초기화, 1회) ────────────────────────────────────────────

_model_bundle = None
_model_loaded = False


def _load_model():
    global _model_bundle, _model_loaded
    if _model_loaded:
        return _model_bundle
    _model_loaded = True
    try:
        import joblib  # noqa: PLC0415
        if _MODEL_PATH.exists():
            _model_bundle = joblib.load(_MODEL_PATH)
            log.info("지연 위험도 모델 로드됨: %s", _MODEL_PATH.name)
        else:
            log.info("모델 파일 없음 → 규칙 기반 폴백 사용")
    except Exception as e:  # sklearn/joblib 미설치 등
        log.warning("모델 로드 실패(%s) → 규칙 기반 폴백 사용", e)
        _model_bundle = None
    return _model_bundle


# ── 규칙 기반 폴백 ──────────────────────────────────────────────────────────

_BASE_RISK: dict[str, float] = {
    "delay_min": 0.15,
    "distance_min": 0.32,
    "workload_equal": 0.48,
}


def _rule_based(features: list[float], inp: PlanFeatureInput) -> float:
    base = _BASE_RISK.get(inp.strategy, 0.35)
    total_distance = sum(inp.route_distances_km)
    dist_penalty = min(max(total_distance - 50, 0) / 200 * 0.15, 0.15)

    stops = inp.stops_per_route or [0]
    if len(stops) > 1:
        avg = sum(stops) / len(stops)
        std = (sum((s - avg) ** 2 for s in stops) / len(stops)) ** 0.5
        variance_penalty = min((std / avg) * 0.10, 0.10) if avg > 0 else 0.0
    else:
        variance_penalty = 0.0

    refrig_penalty = 0.05 if any(inp.refrigerated_flags) else 0.0
    return min(base + dist_penalty + variance_penalty + refrig_penalty, 1.0)


# ── 공개 API ────────────────────────────────────────────────────────────────

def predict(inp: PlanFeatureInput) -> PredictionResult:
    features = build_features(inp)
    bundle = _load_model()

    if bundle is not None:
        try:
            import numpy as np  # noqa: PLC0415
            score = float(np.clip(bundle["model"].predict(np.array([features]))[0], 0.0, 1.0))
            return PredictionResult(round(score, 3), risk_label(score), "model")
        except Exception as e:
            log.warning("모델 예측 실패(%s) → 규칙 기반 폴백", e)

    score = round(_rule_based(features, inp), 3)
    return PredictionResult(score, risk_label(score), "rule")
