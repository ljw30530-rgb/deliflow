"""
지연 위험도 모델 학습.

가상 시뮬레이션 데이터로 HistGradientBoostingRegressor 를 학습해
ml/models/delay_risk.pkl 로 저장한다.

실행:
  python -m ml.train.train --scenarios 6000

추후 파일럿 실데이터가 쌓이면 동일 피처로 이 스크립트만 다시 돌려 교체.
"""

import argparse
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split

from ml.predict.features import CATEGORICAL_INDICES, FEATURE_NAMES, risk_label
from ml.simulation.simulate import build_dataset

_MODEL_DIR = Path(__file__).resolve().parents[1] / "models"
_MODEL_PATH = _MODEL_DIR / "delay_risk.pkl"


def _label_accuracy(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """낮음/중간/높음 3구간 분류 일치율."""
    t = [risk_label(v) for v in y_true]
    p = [risk_label(v) for v in np.clip(y_pred, 0.0, 1.0)]
    return sum(a == b for a, b in zip(t, p)) / len(t)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scenarios", type=int, default=6000)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    print(f"[1/4] 시뮬레이션 데이터 생성 (시나리오 {args.scenarios}개)...")
    t0 = time.time()
    X_list, y_list = build_dataset(args.scenarios, seed=args.seed)
    X = np.array(X_list, dtype=float)
    y = np.array(y_list, dtype=float)
    print(f"      학습 행 {len(y):,}개 생성 ({time.time() - t0:.1f}s)")
    print(f"      레이블 분포: 낮음 {sum(1 for v in y if v < 0.30):,} / "
          f"중간 {sum(1 for v in y if 0.30 <= v < 0.55):,} / "
          f"높음 {sum(1 for v in y if v >= 0.55):,}")

    print("[2/4] train/test 분할...")
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=args.seed)

    print("[3/4] HistGradientBoostingRegressor 학습...")
    categorical_mask = [i in CATEGORICAL_INDICES for i in range(len(FEATURE_NAMES))]
    model = HistGradientBoostingRegressor(
        max_iter=400,
        learning_rate=0.05,
        max_depth=6,
        l2_regularization=1.0,
        categorical_features=categorical_mask,
        random_state=args.seed,
    )
    model.fit(X_tr, y_tr)

    print("[4/4] 평가...")
    pred = np.clip(model.predict(X_te), 0.0, 1.0)
    mae = mean_absolute_error(y_te, pred)
    r2 = r2_score(y_te, pred)
    acc = _label_accuracy(y_te, pred)
    print(f"      MAE={mae:.4f}  R²={r2:.4f}  구간정확도={acc:.3f}")

    import joblib
    _MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump({
        "model": model,
        "feature_names": FEATURE_NAMES,
        "categorical_indices": CATEGORICAL_INDICES,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "n_rows": int(len(y)),
        "n_scenarios": args.scenarios,
        "metrics": {"mae": float(mae), "r2": float(r2), "label_accuracy": float(acc)},
        "data_source": "synthetic_simulation",
    }, _MODEL_PATH)
    print(f"\n저장 완료: {_MODEL_PATH}")


if __name__ == "__main__":
    main()
