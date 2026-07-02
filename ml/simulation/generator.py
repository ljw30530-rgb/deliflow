"""
가상 배송 시나리오 생성.

실데이터가 없는 초기 단계에서 ML 학습용 데이터를 만들기 위해
현실적인 배송 시나리오(배송지 위치·시간창·냉장, 기사/차량 수)를 무작위 생성한다.
좌표는 수도권(서울+경기 일부) 범위에서 뽑는다.
"""

import random
import uuid
from dataclasses import dataclass
from datetime import time

from ml.dispatch.engine import DriverInput, VehicleInput, WaypointInput

# 수도권 대략 범위 (서울 도심 ~ 경기 근교)
_LAT_RANGE = (37.35, 37.72)
_LNG_RANGE = (126.78, 127.22)
# 일부 시나리오는 더 넓게 (원거리 배송) 퍼뜨림
_WIDE_LAT_RANGE = (37.10, 37.90)
_WIDE_LNG_RANGE = (126.55, 127.55)


@dataclass
class Scenario:
    waypoints: list[WaypointInput]
    vehicles: list[VehicleInput]
    drivers: list[DriverInput]
    start_hour: int  # 배송 시작 시각(시) — 시뮬레이션 실행에 사용


def _rand_time_window(rng: random.Random) -> tuple[time | None, time | None]:
    """납품 시간창 무작위 생성. 일부는 마감 없음(None), 일부는 촉박(오전 마감)."""
    r = rng.random()
    if r < 0.20:
        return None, None  # 마감 없음
    if r < 0.55:
        # 촉박한 오전~이른 오후 마감 (지연 유발)
        end_hour = rng.randint(10, 14)
    else:
        # 여유 있는 오후 마감
        end_hour = rng.randint(15, 19)
    end_min = rng.choice([0, 30])
    start_hour = max(8, end_hour - rng.randint(2, 5))
    return time(start_hour, 0), time(end_hour, end_min)


def make_scenario(rng: random.Random) -> Scenario:
    # 배송지 대비 차량 비율을 다양화 — 과부하 시나리오도 포함
    n_wp = rng.randint(5, 55)
    n_fleet = rng.randint(2, 6)
    wide = rng.random() < 0.25
    lat_r = _WIDE_LAT_RANGE if wide else _LAT_RANGE
    lng_r = _WIDE_LNG_RANGE if wide else _LNG_RANGE

    refrig_ratio = rng.choice([0.0, 0.0, 0.1, 0.25, 0.4])

    waypoints: list[WaypointInput] = []
    for _ in range(n_wp):
        tws, twe = _rand_time_window(rng)
        waypoints.append(WaypointInput(
            id=uuid.uuid4(),
            lat=rng.uniform(*lat_r),
            lng=rng.uniform(*lng_r),
            time_window_start=tws,
            time_window_end=twe,
            service_time_minutes=rng.randint(8, 30),
            requires_refrigeration=(rng.random() < refrig_ratio),
        ))

    # 냉장 배송지가 있으면 냉장 차량 최소 1대 보장
    need_refrig = any(w.requires_refrigeration for w in waypoints)
    vehicles: list[VehicleInput] = []
    for i in range(n_fleet):
        is_refrig = (i == 0 and need_refrig) or (rng.random() < 0.3)
        vehicles.append(VehicleInput(
            id=uuid.uuid4(),
            capacity_kg=rng.choice([1000, 1500, 2500, 5000]),
            is_refrigerated=is_refrig,
            available_from=time(rng.randint(6, 8), 0),
            available_until=time(rng.randint(18, 21), 0),
        ))

    drivers: list[DriverInput] = [
        DriverInput(
            id=uuid.uuid4(),
            work_start=time(rng.randint(6, 8), 0),
            work_end=time(rng.randint(18, 21), 0),
        )
        for _ in range(n_fleet)
    ]

    # 아침 출발 편향, 일부는 오후 출발(지연 위험 ↑)
    start_hour = rng.choice([6, 7, 7, 8, 8, 9, 9, 10, 11, 13])
    return Scenario(waypoints=waypoints, vehicles=vehicles, drivers=drivers, start_hour=start_hour)


def generate_scenarios(n: int, seed: int = 42):
    rng = random.Random(seed)
    for _ in range(n):
        yield make_scenario(rng)
