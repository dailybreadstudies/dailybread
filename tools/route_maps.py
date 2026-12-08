#!/usr/bin/env python3
"""Redraw the travel lines of hand-drawn maps along roads, as smooth curves.

    python3 tools/route_maps.py [map-id ...] && python3 tools/check_maps.py

A route is given as stops (places or points). Between two stops the line follows the road network:
the ancient roads drawn on the maps (data/maps/base/ancient.json) plus the local tracks below, which are
not drawn but give the routes a way along the valleys. The path is found as the shortest way along that
network; "via" points steer it (for example north of Jerusalem rather than through it). The result is
thinned and drawn as a smooth curve, and can be shifted sideways so that two lines on the same road
(going and coming back) sit side by side.

Only the "coords" of the moves listed in ROUTES change; everything else in the map file stays as it is.
"""
import heapq
import json
import math
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MAPS = os.path.join(ROOT, 'data', 'maps')

# Local tracks: valley routes the routes may use, not drawn as roads. Approximate courses.
TRACKS = {
    # down the Valley of Aijalon from the foot of the Beth-horon descent, by Zorah and Eshtaol to Beth-shemesh,
    # then down the Elah valley past Azekah
    'Aijalon to Azekah': [[35.0, 31.88], [34.99, 31.855], [34.984, 31.83], [34.985, 31.805], [34.99, 31.778], [34.978, 31.751],
                          [34.962, 31.728], [34.946, 31.71], [34.936, 31.7]],
    # the Shephelah road south from Azekah to Lachish, and on to Eglon
    'Azekah to Lachish': [[34.936, 31.7], [34.925, 31.672], [34.905, 31.64], [34.88, 31.607], [34.862, 31.584], [34.849, 31.565]],
    'Lachish to Eglon': [[34.849, 31.565], [34.872, 31.54], [34.9, 31.515], [34.928, 31.492]],
    'Jarmuth to Beth-shemesh': [[34.975, 31.708], [34.979, 31.73], [34.978, 31.751]],
    # up the Sorek valley to Kiriath-jearim, then by Chephirah to Gibeon: the road of the Gibeonite cities
    'Sorek to Gibeon': [[34.978, 31.751], [35.0, 31.758], [35.03, 31.77], [35.06, 31.785], [35.085, 31.797], [35.105, 31.806],
                        [35.112, 31.825], [35.135, 31.838], [35.16, 31.845], [35.183, 31.847]],
    # from Gibeon north-east over the plateau to the ridge road near Ramah, without going round by Jerusalem's road
    'Gibeon to the ridge': [[35.183, 31.847], [35.196, 31.856], [35.208, 31.866], [35.217, 31.877]],
    # the Way of Michmash: up from Jericho by Michmash, Geba and Ramah to Gibeon (the direct ascent; Joshua's night march)
    'Way of Michmash': [[35.445, 31.872], [35.41, 31.866], [35.37, 31.862], [35.33, 31.867], [35.297, 31.872], [35.275, 31.868],
                        [35.255, 31.859], [35.235, 31.853], [35.21, 31.85], [35.183, 31.847]],
    # the Valley of Elah east past Socoh, up to the Valley of Rephaim and Jerusalem
    'Elah to Jerusalem': [[34.936, 31.7], [34.96, 31.69], [34.985, 31.685], [35.02, 31.693], [35.06, 31.705], [35.1, 31.72],
                          [35.14, 31.735], [35.18, 31.746], [35.219, 31.749]],
    'Jarmuth to Elah': [[34.975, 31.708], [34.978, 31.695], [34.985, 31.685]],
    'Eglon to Hebron': [[34.928, 31.492], [34.97, 31.499], [35.01, 31.507], [35.05, 31.515], [35.08, 31.521], [35.102, 31.525]],
    'Jericho to Gilgal': [[35.445, 31.872], [35.452, 31.877], [35.46, 31.882]],
    # Makkedah (10:10, 16): south down the Shephelah from Azekah
    'Azekah to Makkedah': [[34.936, 31.7], [34.95, 31.665], [34.96, 31.625], [34.966, 31.58], [34.967, 31.535]],
}

# map id → move number → route
#   stops: points to go through, in order (the path between them follows the network)
#   shift: sideways offset in degrees (+ = to the right of the direction of travel)
ROUTES = {
    'josh-10-gibeon': {
        # 1. the five kings gather to Adoni-zedek at Jerusalem and march north to Gibeon (one line each)
        1: [
            {'stops': [[35.23417, 31.77667], [35.18335, 31.84745]]},                                            # Jerusalem
            {'stops': [[35.10222, 31.52509], [35.23417, 31.77667], [35.18335, 31.84745]], 'shift': 0.0045},     # Hebron, up the ridge
            {'stops': [[34.975, 31.7083], [35.23417, 31.77667], [35.18335, 31.84745]], 'shift': -0.0045},      # Jarmuth, up the Elah valley
            {'stops': [[34.84917, 31.56528], [34.936, 31.7], [35.23417, 31.77667], [35.18335, 31.84745]], 'shift': -0.009},   # Lachish
            {'stops': [[34.92806, 31.49181], [35.10222, 31.52509], [35.23417, 31.77667], [35.18335, 31.84745]], 'shift': 0.009},  # Eglon, by Hebron
        ],
        # the three Gilgal lines side by side: Joshua's march up on the north, the return in the middle, the messengers on the south
        # 2. Gibeon's messengers to Gilgal by the Way of Michmash
        2: {'stops': [[35.18335, 31.84745], [35.46, 31.882]], 'shift': 0.005},
        # 3. Joshua's night march up the same ascent
        3: {'stops': [[35.46, 31.882], [35.18335, 31.84745]], 'shift': 0.004},
        # 4. the Amorites flee down the Beth-horon road and the Aijalon valley toward Azekah
        4: {'stops': [[35.18335, 31.84745], [35.0, 31.88], [34.95, 31.718]], 'shift': -0.004},
        # 5. Israel in pursuit, "as far as Azekah and Makkedah" (v. 10)
        5: {'stops': [[35.18335, 31.84745], [35.0, 31.88], [34.936, 31.7], [34.96656, 31.53472]], 'shift': 0.004},
        # 6. back to Gilgal (v. 15)
        6: {'stops': [[35.18335, 31.84745], [35.46, 31.882]], 'shift': 0.0005},
    },
}


def d(a, b):
    return math.hypot((a[0] - b[0]) * math.cos(math.radians(31.7)), a[1] - b[1])


def network():
    """Nodes are road vertices; edges join consecutive vertices and vertices of different roads that touch."""
    lines = []
    anc = json.load(open(os.path.join(MAPS, 'base', 'ancient.json'), encoding='utf-8'))
    for f in anc['roads']['features']:
        g = f['geometry']
        lines += [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
    lines += list(TRACKS.values())
    nodes, adj = [], {}

    def node(p):
        nodes.append((p[0], p[1]))
        adj[len(nodes) - 1] = []
        return len(nodes) - 1
    for ln in lines:
        prev = None
        for p in ln:
            i = node(p)
            if prev is not None:
                w = d(nodes[prev], nodes[i])
                adj[prev].append((i, w)); adj[i].append((prev, w))
            prev = i
    # join roads where they meet (vertices closer than ~300 m)
    grid = {}
    for i, p in enumerate(nodes):
        grid.setdefault((round(p[0] / 0.01), round(p[1] / 0.01)), []).append(i)
    for i, p in enumerate(nodes):
        gx, gy = round(p[0] / 0.01), round(p[1] / 0.01)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in grid.get((gx + dx, gy + dy), []):
                    if j > i:
                        w = d(p, nodes[j])
                        if w < 0.003:
                            adj[i].append((j, w)); adj[j].append((i, w))
    return nodes, adj


def nearest(nodes, p):
    return min(range(len(nodes)), key=lambda i: d(nodes[i], p))


def shortest(nodes, adj, a, b):
    dist, prev, q = {a: 0}, {}, [(0, a)]
    while q:
        w, i = heapq.heappop(q)
        if i == b:
            break
        if w > dist.get(i, 1e9):
            continue
        for j, wj in adj[i]:
            nw = w + wj
            if nw < dist.get(j, 1e9):
                dist[j], prev[j] = nw, i
                heapq.heappush(q, (nw, j))
    path, i = [b], b
    while i != a:
        i = prev[i]
        path.append(i)
    return [list(nodes[k]) for k in reversed(path)]


def thin(pts, tol=0.0025):
    """Douglas–Peucker: keep the shape, drop the jitter of the road vertices."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    best, k = -1, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        L = d(a, b) or 1e-12
        dist = abs((b[0] - a[0]) * math.cos(math.radians(31.7)) * (a[1] - p[1]) - (a[0] - p[0]) * math.cos(math.radians(31.7)) * (b[1] - a[1])) / L
        if dist > best:
            best, k = dist, i
    if best <= tol:
        return [a, b]
    return thin(pts[:k + 1], tol)[:-1] + thin(pts[k:], tol)


def spaced(pts, gap=0.006):
    """Waypoints at least `gap` apart (keeps the curve from kinking at crowded vertices)."""
    out = [pts[0]]
    for p in pts[1:-1]:
        if d(out[-1], p) >= gap:
            out.append(p)
    if d(out[-1], pts[-1]) < gap * 0.6 and len(out) > 1:
        out.pop()
    out.append(pts[-1])
    return out


def smooth(pts, steps=8):
    """Centripetal Catmull–Rom curve through the waypoints (as on the Acts maps)."""
    if len(pts) < 3:
        return [[round(x, 5) for x in p] for p in pts]
    ext = [[2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]]] + pts + [[2 * pts[-1][0] - pts[-2][0], 2 * pts[-1][1] - pts[-2][1]]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]

        def tj(ti, a, b):
            return ti + max(((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.25, 1e-9)
        t0 = 0.0
        t1 = tj(t0, p0, p1); t2 = tj(t1, p1, p2); t3 = tj(t2, p2, p3)
        for k in range(steps):
            t = t1 + (t2 - t1) * k / steps
            pt = []
            for j in (0, 1):
                a1 = (t1 - t) / (t1 - t0) * p0[j] + (t - t0) / (t1 - t0) * p1[j]
                a2 = (t2 - t) / (t2 - t1) * p1[j] + (t - t1) / (t2 - t1) * p2[j]
                a3 = (t3 - t) / (t3 - t2) * p2[j] + (t - t2) / (t3 - t2) * p3[j]
                b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
                b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
                pt.append(round((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2, 5))
            out.append(pt)
    out.append([round(x, 5) for x in pts[-1]])
    return out


def offset(pts, s):
    """Shift a line sideways by s degrees (right of travel for s > 0), tapering in and out at the ends."""
    if not s:
        return pts
    out, n = [], len(pts)
    k = math.cos(math.radians(31.7))
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        dx, dy = (b[0] - a[0]) * k, b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        nx, ny = dy / L, -dx / L                     # right-hand normal
        taper = min(1.0, i / 4, (n - 1 - i) / 4)
        out.append([round(p[0] + nx * s * taper / k, 5), round(p[1] + ny * s * taper, 5)])
    return out


def build_route(nodes, adj, spec):
    stops = spec['stops']
    path = [list(stops[0])]
    for a, b in zip(stops, stops[1:]):
        ia, ib = nearest(nodes, a), nearest(nodes, b)
        seg = shortest(nodes, adj, ia, ib)
        path += seg
    path.append(list(stops[-1]))
    clean = [path[0]]
    for p in path[1:]:
        if d(clean[-1], p) > 1e-6:
            clean.append(p)
    line = smooth(spaced(thin(clean)))
    return offset(line, spec.get('shift', 0))


def main():
    ids = sys.argv[1:] or list(ROUTES)
    nodes, adj = network()
    for mid in ids:
        p = os.path.join(MAPS, mid + '.json')
        m = json.load(open(p, encoding='utf-8'))
        for mv in m['moves']:
            spec = ROUTES[mid].get(mv['n'])
            if not spec:
                continue
            if isinstance(spec, list):
                mv['coords'] = [build_route(nodes, adj, s) for s in spec]
            else:
                mv['coords'] = build_route(nodes, adj, spec)
        json.dump(m, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(mid, 'routes redrawn')


if __name__ == '__main__':
    main()
