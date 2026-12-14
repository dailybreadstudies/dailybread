#!/usr/bin/env python3
"""Unlisted map drafts that are not Bible maps: bases for John's other work (Mideast Lens).

    python3 tools/build_draft_bases.py && python3 tools/check_maps.py && python3 tools/stamp_assets.py

Each draft is written to data/maps/<id>.json with "draft": true and is never put in data/maps/index.json, so the
reader never shows it. Open it at map-draft.html?m=<id>.

oct7-base — the Hamas invasion of the western Negev, 7 October 2023, after the Israel Police History & Heritage
Branch map. Bare base for tracing: places as dots (black = community attacked, hollow = other community, square =
site attacked, olive diamond = IDF base attacked, small olive = police battleground) and the attack routes as red
lines in three weights (bw 3 = hundreds, 2 = dozens, 1.2 = a few). Positions approximate; lon, lat.
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MAPS = os.path.join(ROOT, 'data', 'maps')

# [name, lon, lat, attacked (1/0)]
PLACES = [
    ["Zikim", 34.518, 31.607, 1],
    ["Yad Mordechai", 34.556, 31.589, 1],
    ["Netiv HaAsara", 34.538, 31.569, 1],
    ["Erez", 34.57, 31.558, 1],
    ["Sderot", 34.598, 31.524, 1],
    ["Nir Am", 34.58, 31.515, 1],
    ["Gevim", 34.607, 31.503, 1],
    ["Mefalsim", 34.565, 31.499, 1],
    ["Kfar Aza", 34.533, 31.484, 1],
    ["Yakhini", 34.617, 31.481, 1],
    ["Nahal Oz", 34.497, 31.473, 1],
    ["Alumim", 34.512, 31.45, 1],
    ["Be’eri", 34.493, 31.424, 1],
    ["Re’im", 34.459, 31.388, 1],
    ["Kissufim", 34.399, 31.374, 1],
    ["Ein HaShlosha", 34.396, 31.354, 1],
    ["Nirim", 34.395, 31.338, 1],
    ["Nir Oz", 34.401, 31.31, 1],
    ["Magen", 34.43, 31.298, 1],
    ["Ein HaBesor", 34.441, 31.28, 1],
    ["Mivtachim", 34.403, 31.259, 1],
    ["Nir Yitzhak", 34.362, 31.236, 1],
    ["Sufa", 34.342, 31.236, 1],
    ["Holit", 34.322, 31.224, 1],
    ["Kerem Shalom", 34.297, 31.23, 1],
    ["Pri Gan", 34.35, 31.214, 1],
    ["Yated", 34.327, 31.199, 1],
    ["Ofakim", 34.619, 31.313, 1],
    ["Shuva", 34.571, 31.462, 0],
    ["Tkuma", 34.582, 31.448, 0],
    ["Netivot", 34.59, 31.421, 0],
    ["Yoshivia", 34.612, 31.432, 0],
    ["Sharsheret", 34.605, 31.395, 0],
    ["Melilot", 34.578, 31.385, 0],
    ["Urim", 34.526, 31.31, 0],
    ["Patish", 34.56, 31.325, 0],
    ["Gilat", 34.665, 31.33, 0],
    ["Amioz", 34.417, 31.247, 0],
    ["Ohad", 34.44, 31.238, 0],
    ["Sde Nitzan", 34.42, 31.225, 0],
    ["Gvulot", 34.466, 31.214, 0],
    ["Tze’elim", 34.532, 31.205, 0],
    ["Sde Avraham", 34.34, 31.191, 0],
    ["Avshalom", 34.312, 31.186, 0],
    ["Talmei Yosef", 34.352, 31.18, 0],
    ["Yevul", 34.296, 31.176, 0],
]
SITES = [
    ["Zikim Beach", 34.503, 31.602],
    ["Erez Crossing", 34.546, 31.556],
    ["Black Arrow", 34.553, 31.506],
    ["Nova Festival", 34.471, 31.398],
    ["Psyduck Festival", 34.412, 31.344],
    ["Sha’ar HaNegev Jct.", 34.592, 31.509],
]
BASES = [[34.512, 31.598], [34.553, 31.546], [34.49, 31.467], [34.452, 31.383], [34.392, 31.381], [34.389, 31.333], [34.338, 31.243], [34.285, 31.223], [34.519, 31.296], [34.43, 31.29]]
POLICE = [[34.6, 31.522], [34.594, 31.531], [34.587, 31.519], [34.578, 31.51], [34.592, 31.506], [34.606, 31.499], [34.616, 31.477], [34.589, 31.432], [34.529, 31.489], [34.494, 31.477], [34.541, 31.465], [34.51, 31.446], [34.567, 31.457], [34.489, 31.428], [34.466, 31.402], [34.475, 31.4], [34.468, 31.393], [34.457, 31.386], [34.502, 31.356], [34.398, 31.357], [34.396, 31.34], [34.433, 31.302], [34.436, 31.285], [34.519, 31.305], [34.55, 31.305], [34.623, 31.316], [34.4, 31.262], [34.417, 31.25], [34.362, 31.239], [34.343, 31.239], [34.321, 31.227], [34.298, 31.233], [34.351, 31.216], [34.327, 31.202], [34.569, 31.561], [34.557, 31.591]]
# [weight 3 = hundreds, 2 = dozens, 1 = a few, [lon, lat], …] — each from inside Gaza to its target
ROUTES = [
    [2, [34.47, 31.6], [34.488, 31.603], [34.5, 31.604]],
    [1, [34.499, 31.596], [34.508, 31.601], [34.514, 31.606]],
    [1, [34.516, 31.57], [34.528, 31.571], [34.535, 31.569]],
    [1, [34.528, 31.563], [34.542, 31.575], [34.552, 31.586]],
    [2, [34.533, 31.548], [34.544, 31.553], [34.552, 31.549]],
    [1, [34.552, 31.549], [34.562, 31.556], [34.567, 31.558]],
    [2, [34.545, 31.533], [34.562, 31.533], [34.578, 31.531], [34.592, 31.527]],
    [2, [34.548, 31.522], [34.563, 31.522], [34.577, 31.517]],
    [1, [34.596, 31.52], [34.598, 31.51], [34.604, 31.503]],
    [3, [34.528, 31.512], [34.54, 31.511], [34.551, 31.507]],
    [2, [34.551, 31.507], [34.558, 31.503], [34.563, 31.5]],
    [3, [34.505, 31.5], [34.517, 31.495], [34.53, 31.487]],
    [3, [34.5, 31.491], [34.516, 31.488], [34.528, 31.484]],
    [3, [34.468, 31.484], [34.48, 31.479], [34.493, 31.475]],
    [2, [34.462, 31.474], [34.474, 31.469], [34.489, 31.468]],
    [2, [34.475, 31.462], [34.495, 31.462], [34.509, 31.454]],
    [2, [34.512, 31.452], [34.522, 31.462], [34.535, 31.469]],
    [1, [34.546, 31.466], [34.556, 31.463], [34.566, 31.459]],
    [3, [34.43, 31.446], [34.452, 31.44], [34.472, 31.431], [34.489, 31.426]],
    [3, [34.425, 31.428], [34.448, 31.424], [34.47, 31.424], [34.488, 31.421]],
    [3, [34.405, 31.418], [34.428, 31.41], [34.45, 31.403], [34.466, 31.4]],
    [3, [34.395, 31.402], [34.42, 31.397], [34.443, 31.392], [34.455, 31.388]],
    [2, [34.468, 31.397], [34.478, 31.41], [34.486, 31.42]],
    [1, [34.462, 31.39], [34.478, 31.37], [34.5, 31.355], [34.514, 31.325], [34.519, 31.302]],
    [2, [34.366, 31.386], [34.38, 31.38], [34.394, 31.375]],
    [2, [34.362, 31.357], [34.377, 31.356], [34.392, 31.355]],
    [2, [34.362, 31.34], [34.377, 31.339], [34.391, 31.338]],
    [3, [34.358, 31.318], [34.375, 31.314], [34.396, 31.311]],
    [3, [34.356, 31.303], [34.38, 31.302], [34.404, 31.3], [34.426, 31.298]],
    [1, [34.43, 31.296], [34.437, 31.29], [34.44, 31.283]],
    [1, [34.433, 31.3], [34.47, 31.3], [34.519, 31.3], [34.56, 31.305], [34.6, 31.31], [34.614, 31.313]],
    [2, [34.35, 31.282], [34.372, 31.272], [34.392, 31.263]],
    [2, [34.336, 31.262], [34.35, 31.25], [34.36, 31.239]],
    [2, [34.318, 31.254], [34.332, 31.245], [34.34, 31.239]],
    [2, [34.3, 31.246], [34.312, 31.235], [34.32, 31.227]],
    [2, [34.272, 31.236], [34.284, 31.233], [34.294, 31.231]],
    [1, [34.322, 31.224], [34.336, 31.218], [34.347, 31.215]],
    [1, [34.32, 31.222], [34.324, 31.21], [34.326, 31.202]],
    [1, [34.607, 31.5], [34.618, 31.492], [34.617, 31.481], [34.605, 31.455], [34.592, 31.435]],
]

BW = {3: 3.0, 2: 2.0, 1: 1.2}


def smooth(pts, n=8):
    """Centripetal-ish Catmull-Rom through the waypoints, as in the Acts maps."""
    if len(pts) < 3:
        return pts
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2 = pts[i - 1] if i else pts[i], pts[i], pts[i + 1]
        p3 = pts[i + 2] if i + 2 < len(pts) else p2
        for k in range(n):
            t = k / n
            out.append([round(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                                     + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3), 5) for j in (0, 1)])
    out.append(pts[-1])
    return out


def oct7():
    named = [{'name': n, 'll': [lo, la], 'label': 'right', **({} if a else {'dot': 'other'})} for n, lo, la, a in PLACES]
    named += [{'name': n, 'll': [lo, la], 'label': 'right', 'dot': 'site'} for n, lo, la in SITES]
    named += [{'name': 'IDF base', 'll': ll, 'label': 'right', 'dot': 'base'} for ll in BASES]
    named += [{'name': 'Police battleground', 'll': ll, 'label': 'right', 'dot': 'police'} for ll in POLICE]
    moves = [{'n': i + 1, 'side': 'enemy', 'bw': BW[r[0]], 'vv': [1], 'text': '', 'coords': smooth(r[1:])} for i, r in enumerate(ROUTES)]
    return {
        'id': 'oct7-base', 'title': 'The Invasion, 7 October 2023', 'ref': 'Genesis 1:1',
        'anchor': {'book': 'GEN', 'c': 1, 'v': 1}, 'range': [1, 1],
        'bounds': [[34.228, 31.163], [34.705, 31.693]],
        'links': [], 'named': named, 'moves': moves, 'symbols': [], 'notes': [],
        'sources': 'After “Israel Police on October 7th, 2023,” Israel Police History & Heritage Branch. Positions approximate.',
        'base': True, 'draft': True,
    }


DRAFTS = [oct7()]

for m in DRAFTS:
    with open(os.path.join(MAPS, m['id'] + '.json'), 'w', encoding='utf-8') as fh:
        json.dump(m, fh, ensure_ascii=False, indent=1)
print('%d unlisted drafts written' % len(DRAFTS))
