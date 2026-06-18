"""배송 순서 최적화. 지연 최소형(마감시간 정렬) / 이동거리 최소형(Nearest Neighbor TSP)."""

from datetime import time


_LATE_SENTINEL = time(23, 59, 59)


def sort_by_deadline(
    indices: list[int],
    deadlines: list[time | None],
) -> list[int]:
    """
    납품 마감시간 오름차순 정렬 — 지연 최소형 전략.
    마감시간 없는 배송지는 뒤로.
    """
    return sorted(indices, key=lambda i: deadlines[i] or _LATE_SENTINEL)


def nearest_neighbor_tsp(
    indices: list[int],
    dist_matrix: list[list[float]],
) -> list[int]:
    """
    Greedy Nearest Neighbor TSP — 이동거리 최소형 / 업무량 균등형 전략.
    완전 최적은 아니지만 MVP 수준에서 충분한 품질.
    """
    if not indices:
        return []
    if len(indices) == 1:
        return list(indices)

    unvisited = set(indices)
    # 출발점: 마감시간이 가장 이른 배송지 (없으면 첫 번째)
    current = indices[0]
    route = [current]
    unvisited.remove(current)

    while unvisited:
        nearest = min(unvisited, key=lambda j: dist_matrix[current][j])
        route.append(nearest)
        unvisited.remove(nearest)
        current = nearest

    return route


def calc_route_distance(
    ordered_indices: list[int],
    dist_matrix: list[list[float]],
) -> float:
    """순서대로 이동했을 때 총 거리 (km)."""
    if len(ordered_indices) < 2:
        return 0.0
    return sum(
        dist_matrix[ordered_indices[i]][ordered_indices[i + 1]]
        for i in range(len(ordered_indices) - 1)
    )
