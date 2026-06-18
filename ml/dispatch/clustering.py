"""위치 기반 K-means 클러스터링. numpy 없이 순수 Python으로 구현."""

import random

from ml.dispatch.geo import haversine


def kmeans(
    coords: list[tuple[float, float]],
    k: int,
    max_iter: int = 50,
    seed: int = 42,
) -> list[int]:
    """
    좌표 리스트를 k개 클러스터로 분류.
    반환값: 각 포인트의 클러스터 인덱스 리스트 (coords와 동일 길이).
    """
    n = len(coords)
    if k <= 0:
        raise ValueError("k는 1 이상이어야 합니다")
    if k >= n:
        return list(range(n))

    centroids = _kmeans_plus_plus_init(coords, k, seed)
    labels = [0] * n

    for _ in range(max_iter):
        new_labels = [_nearest(c, centroids) for c in coords]
        if new_labels == labels:
            break
        labels = new_labels
        centroids = _update_centroids(coords, labels, k, centroids)

    return labels


def rebalance(
    labels: list[int],
    k: int,
    target_size: int | None = None,
) -> list[int]:
    """
    클러스터 크기를 최대한 균등하게 재조정.
    workload_equal 전략에서 사용.
    가장 큰 클러스터와 가장 작은 클러스터의 차이가 1 이하가 될 때까지 반복.
    """
    new_labels = list(labels)
    n = len(new_labels)

    for _ in range(n):
        counts = [new_labels.count(i) for i in range(k)]
        max_cl = max(range(k), key=lambda j: counts[j])
        min_cl = min(range(k), key=lambda j: counts[j])

        if counts[max_cl] - counts[min_cl] <= 1:
            break

        # max 클러스터에서 하나를 min 클러스터로 이동
        for i in range(n):
            if new_labels[i] == max_cl:
                new_labels[i] = min_cl
                break

    return new_labels


# ── 내부 헬퍼 ─────────────────────────────────────────────────────────────

def _kmeans_plus_plus_init(
    coords: list[tuple[float, float]],
    k: int,
    seed: int,
) -> list[tuple[float, float]]:
    """K-means++ 초기 centroid 선택. 분산이 잘 되도록 거리 비례 확률로 선택."""
    rng = random.Random(seed)
    centroids = [coords[rng.randrange(len(coords))]]

    for _ in range(k - 1):
        dists = [
            min(haversine(c[0], c[1], ct[0], ct[1]) for ct in centroids)
            for c in coords
        ]
        total = sum(dists)
        if total == 0:
            centroids.append(coords[rng.randrange(len(coords))])
            continue
        r = rng.random() * total
        cumsum = 0.0
        chosen = coords[-1]
        for coord, d in zip(coords, dists):
            cumsum += d
            if cumsum >= r:
                chosen = coord
                break
        centroids.append(chosen)

    return centroids


def _nearest(coord: tuple[float, float], centroids: list[tuple[float, float]]) -> int:
    return min(range(len(centroids)), key=lambda j: haversine(coord[0], coord[1], centroids[j][0], centroids[j][1]))


def _update_centroids(
    coords: list[tuple[float, float]],
    labels: list[int],
    k: int,
    prev: list[tuple[float, float]],
) -> list[tuple[float, float]]:
    centroids = list(prev)
    for j in range(k):
        members = [coords[i] for i, l in enumerate(labels) if l == j]
        if members:
            centroids[j] = (
                sum(m[0] for m in members) / len(members),
                sum(m[1] for m in members) / len(members),
            )
    return centroids
