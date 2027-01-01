#!/usr/bin/env python3
"""Flat (projected) maps, for views MapLibre cannot draw: the Viking world, with a conic Europe and an Atlantic inset.

    git clone --depth 1 --filter=blob:none --sparse https://github.com/nvkelso/natural-earth-vector /tmp/ne/nev
    git -C /tmp/ne/nev sparse-checkout set --no-cone /geojson/ne_10m_land.geojson /geojson/ne_10m_lakes.geojson \\
        /geojson/ne_10m_lakes_europe.geojson /geojson/ne_10m_lakes_historic.geojson \\
        /geojson/ne_10m_admin_0_boundary_lines_land.geojson /geojson/ne_10m_rivers_lake_centerlines.geojson \\
        /geojson/ne_10m_admin_0_countries.geojson
    git clone --depth 1 --filter=blob:none --no-checkout https://github.com/nvkelso/natural-earth-raster /tmp/ne/r
    git -C /tmp/ne/r checkout HEAD -- 10m_rasters/GRAY_HR_SR/GRAY_HR_SR.tif
    pip install shapely pyproj numpy pillow segno
    python3 tools/build_flat_maps.py [--relief]          (--relief also redraws the hill shading, which needs the raster)

Everything is projected here, into one canvas of SIZE units, and written ready to draw: data/maps/<id>.json
("draft": true, "flat": true; never in index.json) and data/maps/base/<id>-relief.webp. map-draft.html?m=<id> hands
a "flat" map to assets/flatmap.js, which draws it as SVG. No map tiles, so no Modern or Satellite view.

Frames: each has its own projection and its own part of the canvas.
Natural Earth is public domain. Modern reservoirs are left out: the Volga and the Dnieper had none.
"""
import hashlib
import json
import math
import os
import sys

import numpy as np
import segno
from pyproj import Proj
from shapely import make_valid, transform
from shapely.geometry import Point, Polygon, box, shape
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MAPS = os.path.join(ROOT, 'data', 'maps')
NE = '/tmp/ne/nev/geojson/'
RELIEF = '/tmp/ne/r/10m_rasters/GRAY_HR_SR/GRAY_HR_SR.tif'
R = 6371.0                              # km

ID = 'viking-draft'
SIZE = (2440, 1450)                     # the canvas; the framing of John's example, "Vikingarnas värld"
INSET = [(0, 0), (777, 0), (777, 403), (460, 661), (0, 661)]


class Frame:
    def __init__(self, proj, px_per_rad, x0, y0, clip_ll, area, rot=0, hide=()):
        self.p, self.k, self.x0, self.y0 = Proj(proj + ' +R=%f' % R), px_per_rad / R, x0, y0
        self.clip_ll, self.area = box(*clip_ll), area
        for h in hide:                       # land that belongs to the other frame (Greenland, Iceland): drawn once only
            self.clip_ll = self.clip_ll.difference(box(*h))
        self.c, self.s = math.cos(math.radians(rot)), math.sin(math.radians(rot))

    def xy(self, lon, lat):
        x, y = self.p(np.asarray(lon, float), np.asarray(lat, float))
        x, y = np.asarray(x) * self.k, np.asarray(y) * self.k
        return self.x0 + self.c * x + self.s * y, self.y0 - self.c * y + self.s * x

    def ll(self, X, Y):
        u, v = X - self.x0, -(Y - self.y0)
        x, y = self.c * u - self.s * v, self.s * u + self.c * v
        return self.p(x / self.k, y / self.k, inverse=True)

    def geom(self, g):
        g = g.intersection(self.clip_ll)
        if g.is_empty:
            return g
        g = make_valid(transform(g.segmentize(0.5), lambda c: np.column_stack(self.xy(c[:, 0], c[:, 1]))))
        return g.intersection(self.area)


canvas = box(0, 0, *SIZE)
inset = Polygon(INSET).union(box(-4, -4, 777, 0)).union(box(-4, -4, 0, 661))      # a little over the outer edges, so no coast line runs along them
# Albers equal-area conic for Europe and the Mediterranean, and one of its own for the north-west Atlantic,
# both fitted to the towns and coasts on the example
FRAMES = {
    'main': Frame('+proj=aea +lat_1=33 +lat_2=55 +lat_0=50 +lon_0=18', 1804, 1411, 803, (-60, 8, 120, 86), canvas.buffer(4).difference(inset), hide=[(-75, 59, -25, 86), (-75, 67.6, -11, 86)]),
    'inset': Frame('+proj=aea +lat_1=50 +lat_2=70 +lat_0=55 +lon_0=-64', 1197, 376, 338, (-125, 25, -8, 85), inset, rot=18.1, hide=[(-25, 62, -8, 68)]),
}
PX_KM = 1804 / R                        # px per km on the main map (near enough everywhere on it)

# The places on the example's key (John, 30 Dec 2026), under its Swedish names. Kinds: centrum (Fornnordiskt centrum), handel
# (handelscentrum), militar (militärt centrum), kunglig (Kungligt centrum), stad (Stadscentrum), bosattning (Fornnordisk bosättning).
# (name or '' where the example prints none, second line, kinds, frame, lon, lat, label side, offset in px or None). Two kinds: drawn side by side.
KEY_PLACES = [
    ('Kaupang', '', ['centrum', 'kunglig'], 'main', 10.10, 59.01, 'l', None),
    ('Birka', '', ['centrum'], 'main', 17.545, 59.336, 'br', None),
    ('Ribe', '', ['centrum'], 'main', 8.770, 55.331, 'l', None),
    ('Hedeby', '', ['centrum'], 'main', 9.565, 54.491, 'l', None),
    ('Dublin', '', ['centrum', 'kunglig'], 'main', -6.249, 53.333, 'l', None),
    ('York', '', ['centrum', 'kunglig'], 'main', -1.083, 53.958, 'r', None),
    ('Novgorod', '(Holmgård)', ['centrum', 'kunglig'], 'main', 31.271, 58.521, 'r', None),
    ('Kiev (Könugård)', '', ['centrum', 'kunglig'], 'main', 30.524, 50.455, 'r', None),
    ('Nunguvik', '', ['handel'], 'inset', -72.81, 64.17, 't', None),           # where the example has it; the site itself (73.0 N, 80.6 W) is off the top of the inset
    ('Thingvellir', '', ['handel'], 'main', -21.13, 64.26, 'r', None),
    ('Borg', '', ['handel'], 'main', 13.79, 68.25, 'r', None),
    ('Lade', '', ['handel', 'kunglig'], 'main', 10.44, 63.447, 'r', None),
    ('Orkneyöarna', '', ['handel', 'kunglig'], 'main', -2.959, 58.985, 'l', None),
    ('Gotland', '', ['handel'], 'main', 18.75, 57.62, 'r', None),
    ('Seeburg', '', ['handel'], 'main', 21.16, 56.535, 'r', None),
    ('Truso', '', ['handel'], 'main', 19.45, 54.07, 'r', None),
    ('Staraja Ladoga (Aldeigjuborg)', '', ['handel'], 'main', 32.294, 59.999, 'tr', None),
    ('Rostov', '', ['handel'], 'main', 39.41, 57.19, 'br', None),
    ('Bulgar', '', ['handel'], 'main', 49.031, 54.974, 'r', None),
    ('Waterford', '', ['militar'], 'main', -7.11, 52.26, 'bl', None),
    ('Jomsborg', '', ['militar'], 'main', 14.61, 53.84, 't', None),
    ('Gnezdovo', '', ['militar'], 'main', 31.88, 54.78, 'r', None),
    ('Nantes', '', ['militar'], 'main', -1.553, 47.217, 'r', (5, -2)),
    ('Noirmoutier', '', ['militar'], 'main', -2.25, 47.01, 'l', (-7, 6)),
    ('', '', ['militar'], 'main', 7.3, 53.45, 'r', None),                       # Frisian coast
    ('', '', ['militar'], 'main', 3.6, 51.52, 'r', None),                       # Walcheren
    ('', '', ['militar'], 'main', 1.10, 49.44, 'r', (6, -1)),                      # Rouen
    ('', '', ['militar'], 'main', -5.973, 37.383, 'r', (-12, 13)),               # below Seville
    ('', '', ['militar'], 'main', 4.630, 43.677, 'r', (0, 16)),                 # the Camargue, below Arles
    ('Uppsala', '', ['kunglig'], 'main', 17.63, 59.90, 't', None),
    ('Jelling', '', ['kunglig'], 'main', 9.42, 55.756, 't', (3, -1)),
    ('Roskilde', '', ['kunglig'], 'main', 12.08, 55.64, 'r', None),
    ('', '', ['kunglig'], 'main', 5.28, 59.35, 'r', None),                      # Avaldsnes
    ('', '', ['kunglig'], 'main', 13.44, 58.39, 'r', None),                     # Västergötland (Skara)
    ('', '', ['kunglig'], 'main', 16.0, 58.45, 'r', None),                      # Östergötland
    ('London', '', ['stad'], 'main', -0.126, 51.509, 'l', None),
    ('Dorestad', '', ['stad'], 'main', 5.342, 51.974, 'br', None),
    ('Hamburg', '', ['stad'], 'main', 10.0, 53.55, 'b', None),
    ('Paris', '', ['stad'], 'main', 2.349, 48.853, 'r', None),
    ('La Coruña', '', ['stad'], 'main', -8.396, 43.371, 'r', None),
    ('Pamplona', '', ['stad'], 'main', -1.64, 42.81, 'b', None),
    ('Lissabon', '', ['stad'], 'main', -9.150, 38.725, 'r', None),
    ('Sevilla', '', ['stad'], 'main', -5.973, 37.383, 'r', None),
    ('Asilah', '', ['stad'], 'main', -6.03, 35.47, 'l', None),
    ('Mazimma', '', ['stad'], 'main', -3.88, 35.22, 'b', None),
    ('Arles', '', ['stad'], 'main', 4.630, 43.677, 'l', None),
    ('Pisa', '', ['stad'], 'main', 10.404, 43.709, 'r', None),
    ('Rom', '', ['stad'], 'main', 12.49, 41.89, 'r', None),
    ('Kherson', '', ['stad'], 'main', 33.49, 44.61, 'r', None),
    ('Sarkel', '', ['stad'], 'main', 42.25, 47.75, 'l', None),
    ('Itil', '', ['fast'], 'main', 47.9, 46.05, 'r', None),
    ('Abasgun', '', ['stad'], 'main', 54.0, 36.95, 'r', None),
    ('Ardebil', '', ['stad'], 'main', 48.30, 38.25, 'l', None),
    ('Konstantinopel', '(Miklagård)', ['fast'], 'main', 28.950, 41.014, 'r', None),
    ('Tripoli', '', ['fast'], 'main', 35.83, 34.44, 'r', None),
    ('JERUSALEM (JORSALA)', '', ['huvudstad'], 'main', 35.216, 31.769, 'r', None),    # always a square
    ('Bagdad', '', ['stad'], 'main', 44.40, 33.34, 'r', None),
    ('Kufa', '', ['stad'], 'main', 44.40, 32.03, 'r', None),
    ('Västerbygden', '', ['bosattning'], 'inset', -50.17, 64.24, 'r', None),
    ('Österbygden', '', ['bosattning'], 'inset', -45.515, 61.152, 'r', None),
    ("L'Anse aux Meadows", '(Leifsbodarna)', ['bosattning'], 'inset', -55.533, 51.596, 'r', None),
    ('Shetland (Hjaltland)', '', ['bosattning'], 'main', -1.25, 60.3, 't', None),
    ('Färöarna', '', [], 'main', -6.95, 62.05, 'l', None),                       # a name alone, as on the example
    ('Aleppo', '', ['fast'], 'main', 37.16, 36.20, 'r', None),                    # from the second example, EVENTS
    ('Kanarieöarna', '', [], 'main', -15.7, 27.75, 'b', None),
    ('New York', '', ['ort'], 'inset', -74.01, 40.71, 'l', None),                 # a modern town, for orientation, as on the example
    ('Man', '', ['bosattning'], 'main', -4.55, 54.22, 'b', None),
    ('', '', ['bosattning'], 'main', -6.3, 57.3, 'r', None),                    # Skye
    ('', '', ['bosattning'], 'main', -0.35, 49.15, 'r', (-5, 1)),                   # Normandy
]
# Battles and towns in the east, from John's second example (Illustrert historie, "Vikingarna i öster", 1 Jan 2027). They come in the closer views.
EAST_TOWNS = [('Dorostolon', 'fast', 27.26, 44.12, 't'), ('Preslav', 'stad', 26.81, 43.16, 'l'), ('Filippopolis', 'fast', 24.75, 42.15, 'b'), ('Adrianopolis', 'fast', 26.56, 41.68, 'b'),
              ('Tmutorakan', 'stad', 36.71, 45.22, 'r'), ('Kutaisi', 'stad', 42.70, 42.27, 'l'), ('Tbilisi', 'fast', 44.80, 41.69, 'b'), ('Barda', 'stad', 47.13, 40.37, 'l'),
              ('Derbent', 'stad', 48.29, 42.06, 'r'), ('Tjernigov', 'fast', 31.29, 51.49, 'r')]
# (kind, where, year, name, offset in px, only with "Fler slag i Kievriket"). kind: seger, nederlag (victory, defeat), inbordes (Rus against Rus), anfall (raid),
# belagring (siege). where: a town of the map, a spot of tools/viking-east.json (read off the photo, good to some 50 km), or lon, lat.
# Khrysopolis is black, a defeat, on the example, but the Varangians won there with Basil II; Aleppo (995, relieved by him) has a raid there and keeps John's swords.
EVENTS = [
    ('belagring', 'Kiev (Könugård)', '', '', None, 0), ('belagring', 'Dorostolon', '971', '', None, 0), ('belagring', 'Tripoli', '999', '', None, 0),
    ('nederlag', 'Dorostolon', '', '', (-18, 1), 0), ('seger', 's968', '968', '', None, 0), ('anfall', 'b1', '969', '', None, 0), ('anfall', 'b2', 'ca 985', '', None, 0),
    ('anfall', 'Preslav', '969', '', (0, -11), 0), ('anfall', 'Filippopolis', '970', '', (0, -16), 0), ('anfall', 'Kherson', '988', '', (0, -11), 0),
    ('nederlag', 's1043', '1043', '', None, 0), ('nederlag', 's941', '941', '', None, 0), ('seger', (29.55, 40.75), '989', 'Khrysopolis', None, 0), ('nederlag', (25.13, 35.34), '902, 949', '', None, 0),
    ('seger', 'Aleppo', '995', '', (-18, 1), 0), ('anfall', (36.0, 35.5), '', '', None, 0), ('anfall', (36.0, 34.95), '', '', None, 0),
    ('anfall', 'f1000', '1000', '', None, 0), ('anfall', 'farm', '', '', None, 0), ('nederlag', (44.13, 41.99), '1041', 'Sasireti', None, 0), ('seger', 's1040', '1040', '', None, 0),
    ('anfall', 'Barda', '943\u201344', '', (0, -11), 0), ('nederlag', 'Barda', '', '', (15, 3), 0), ('anfall', 'fshirvan', '', '', None, 0), ('anfall', (49.85, 40.37), '', 'Baku', None, 0),
    ('anfall', 'ftab', '', '', None, 0), ('seger', 's912c', '912', '', None, 0),
    ('seger', 'Sarkel', '965', '', (15, 2), 0), ('anfall', 'fport', '', '', None, 0), ('anfall', 'Itil', '965', '', (0, -15), 0), ('seger', 'Itil', '', '', (0, 17), 0), ('nederlag', 'Itil', '912', '', (21, -14), 0),
    ('anfall', 'Bulgar', '965', '', (0, -14), 0), ('anfall', (39.9, 54.38), '', 'Rjazan', None, 0), ('seger', 's965v', '965', '', None, 0), ('seger', 's920', 'ca 920', '', None, 0),
    ('anfall', 'Novgorod', '977', '', (0, -15), 1), ('anfall', (28.77, 55.49), '978', 'Polotsk', None, 1), ('inbordes', (30.65, 51.85), '1016', 'Ljubetj', None, 1), ('inbordes', (32.3, 51.95), '1024', 'Listven', None, 1),
    ('inbordes', 's1020', '1020', '', None, 1), ('seger', (31.9, 49.95), '992', 'Perejaslav', None, 1), ('seger', 's1031', '1031', '', None, 1), ('anfall', 'f995', 'ca 995', '', None, 1), ('anfall', 'f992', '992', '', None, 1),
]
# The red lines of the example (Kända leder och farleder: solid; Troliga färdvägar: dashed), with their arrows. Traced from John's
# photo and carried onto this projection through some 80 known points, then eased off the coast: tools/viking-routes.json, in canvas
# units. stops = where the line passes one of the key's places (it breaks around the symbol); arrow = a head at the end.
ROUTE_COLOR = '#c8102e'
# Viking ships on the routes: (route, how far along it, 0 to 1), facing the way the route runs
SHIPS = [('n-south', 0.42), ('i-980', 0.5), ('s-844', 0.66), ('s-riviera', 0.45), ('s-jorsala', 0.86), ('k-860', 0.55)]

# the map's own colours, in place of the site's: water, land, line (coast and rivers), inset (its border)
# Parchment land and a pure white sea (John, 30 Dec 2026). Before that: white land, sea '#c4d8dd', line and inset '#7f9fa9', border '#b4bdbf',
# homeland '#dc6a61', settled '#8f1d27', and the raided land striped: 'color' '#ffffff' with 'stripe' '#efaea6' (an area with a 'stripe' is drawn striped).
COLORS = {'water': '#ffffff', 'land': '#ecdfc4', 'line': '#8c9a9c', 'inset': '#8c9a9c', 'border': '#c9b793'}
RED = {'raid': '#eeaa9d', 'home': '#d6544c', 'settled': '#86161f'}       # light: plunder and taxes; medium: the homeland; dark: settled land


def smooth(pts, steps=14):
    """Centripetal Catmull-Rom curve (as in build_acts_maps.py, whose import would run that build), on the canvas."""
    p = [np.array(q, float) for q in pts]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for a in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[a - 1:a + 3]
        t0 = 0.0
        t1 = t0 + max(np.linalg.norm(p1 - p0) ** 0.5, 1e-6)
        t2 = t1 + max(np.linalg.norm(p2 - p1) ** 0.5, 1e-6)
        t3 = t2 + max(np.linalg.norm(p3 - p2) ** 0.5, 1e-6)
        for t in np.linspace(t1, t2, steps, endpoint=False):
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    out.append(p[-2])
    return [[round(float(x), 1), round(float(y), 1)] for x, y in out]


def feats(name):
    return json.load(open(NE + name, encoding='utf-8'))['features']


def parts(g, kind):
    if g.is_empty:
        return []
    if g.geom_type == kind:
        return [g]
    return [q for s in getattr(g, 'geoms', []) for q in parts(s, kind)]


def path(coords, close):
    """SVG path in relative tenths of a unit: small and quick to parse."""
    q = [(round(x * 10), round(y * 10)) for x, y in coords]
    s, last = ['M%d %d' % q[0]], q[0]
    for c in q[1:-1] if close else q[1:]:
        if c != last:
            s.append('l%d %d' % (c[0] - last[0], c[1] - last[1]))
            last = c
    return ''.join(s) + ('z' if close else '')


def poly_path(polys):
    return ''.join(path(r.coords, True) for p in polys for r in [p.exterior, *p.interiors])


def build(modern=False):
    land, lakes, rivers = [], [], []
    src_land = [make_valid(shape(f['geometry'])) for f in feats('ne_10m_land.geojson')]
    src_lakes = [(shape(f['geometry']), f['properties']) for n in ('ne_10m_lakes.geojson', 'ne_10m_lakes_europe.geojson') for f in feats(n)]
    src_riv = [(shape(f['geometry']), f['properties']) for f in feats('ne_10m_rivers_lake_centerlines.geojson') if f['geometry']]
    if not modern:
        # the Aral Sea as it was before the 1960s, not its modern remains
        src_lakes = [(g, pr) for g, pr in src_lakes if not box(58, 43.3, 62, 47).contains(g)]
        src_lakes += [(shape(f['geometry']), f['properties']) for f in feats('ne_10m_lakes_historic.geojson') if f['properties']['name'] == 'Aral Sea']
    for name, fr in FRAMES.items():
        for g in src_land:
            for p in parts(fr.geom(g), 'Polygon'):
                p = p.simplify(0.12)
                land += [q for q in parts(make_valid(p), 'Polygon') if q.area > 0.25]
        for g, pr in src_lakes:
            if pr['featurecla'] == 'Reservoir' or 'eservoir' in str(pr.get('name')):
                continue
            lakes += [q for p in parts(fr.geom(make_valid(g)), 'Polygon') for q in parts(make_valid(p.simplify(0.12)), 'Polygon') if q.area > 5]
        for g, pr in src_riv:
            if pr['scalerank'] <= (5 if name == 'inset' else 6) or pr['name'] in ('Volkhov', 'Lovat', 'Guadalquivir'):
                rivers += [q.simplify(0.2) for q in parts(fr.geom(g), 'LineString') if q.length > 3]
    return land, lakes, rivers


# Modern borders. John's choice (30 Dec 2026): no lines for Judea, Samaria or Gaza, and the Golan inside Israel (Natural Earth's
# Israel-Syria line is already the one east of it). The other disputed lines, Crimea, Western Sahara
# and the line across Cyprus, are dotted. The British bases on Cyprus are left out.
BORDER_KEEP = [{'Israel', 'Syria'}, {'Israel', 'Lebanon'}, {'Syria', 'Lebanon'}, {'Morocco', 'Algeria'}, {'Portugal', 'Spain'},
               {'Croatia', 'Slovenia'}, {'Republic of Serbia', 'Croatia'}, {'Egypt', 'Sudan'}]
BORDER_DOTTED = [{'Russia', 'Ukraine'}, {'Western Sahara', 'Morocco'}, {'Cyprus No Mans Area', 'Northern Cyprus'}]
BORDER_DROP = ('Akrotiri', 'Dhekelia')


def borders():
    out, dotted = [], []
    for f in feats('ne_10m_admin_0_boundary_lines_land.geojson'):
        pr = f['properties']
        pair = {pr['ADM0_LEFT'], pr['ADM0_RIGHT']}
        if any(k in str(n) for n in pair for k in BORDER_DROP):
            continue
        solid = pr['FEATURECLA'].startswith('International') or pair in BORDER_KEEP
        if pair == {'Israel', 'Palestine'} or not (solid or pair in BORDER_DOTTED):
            continue
        if 'Palestine' in pair:                  # its outer edges are Israel's borders with Jordan and Egypt here
            print('border kept as Israel\'s: %s' % sorted(pair))
        for fr in FRAMES.values():
            (out if solid else dotted).extend(q.simplify(0.12) for q in parts(fr.geom(shape(f['geometry'])), 'LineString'))
    return out, dotted


# The Viking homeland, traced from John's example: Denmark down to Hedeby, Norway's coast up to Lofoten, and Sweden to just
# past Umeå, with Bornholm, Öland, Gotland and Åland. EDGE is the inland limit (smoothed); SEA closes the shape over open water.
HOMELAND_EDGE = [(21.6, 64.25), (20.2, 64.05), (18.7, 63.75), (17.5, 63.45), (16.2, 63.2), (14.6, 63.15), (13.4, 63.45), (12.95, 64.0),
                 (13.1, 64.8), (13.5, 65.7), (14.4, 66.6), (15.5, 67.4), (16.35, 68.1), (16.2, 68.45), (15.3, 68.8), (14.2, 69.2)]
HOMELAND_SEA = [(9.5, 68.8), (7.0, 65.0), (3.0, 62.5), (3.5, 57.5), (7.0, 55.5), (7.5, 54.3), (9.0, 54.3), (10.2, 54.38), (10.9, 54.58), (12.6, 54.52),
                (13.2, 54.85), (15.6, 54.85), (17.5, 56.0), (19.9, 57.2), (20.0, 59.0), (20.7, 59.8), (20.75, 60.5), (19.5, 61.5), (20.3, 63.2), (21.1, 63.6)]


# Omfattande kolonisering (yellow), traced from the same example: closed rings of (lon, lat), cut to the coast by the build.
COLONY = {
    'main': [
        [(-25.5, 62.8), (-12.5, 62.8), (-12.5, 67.4), (-25.5, 67.4)],                                                    # Iceland
        [(-8.0, 61.2), (-6.0, 61.2), (-6.0, 62.6), (-8.0, 62.6)],                                                        # Faroes
        [(-3.7, 58.71), (-2.2, 58.71), (-0.4, 59.7), (-0.4, 61.0), (-2.4, 61.0), (-3.7, 59.6)],                           # Orkney, Shetland
        [(-9.0, 56.6), (-7.0, 55.45), (-5.85, 55.24), (-4.95, 55.35), (-4.95, 55.8), (-5.2, 56.2), (-5.35, 56.6), (-5.35, 57.1), (-5.75, 57.35),
         (-5.85, 57.9), (-5.9, 58.7), (-9.0, 58.3)],                                                                     # Hebrides, Skye, Argyll
        [(-5.4, 55.15), (-4.6, 55.15), (-3.7, 55.05), (-3.1, 54.98), (-3.35, 54.85), (-4.0, 54.6), (-5.4, 54.5)],         # Galloway
        [(-4.95, 54.0), (-4.2, 54.0), (-4.2, 54.45), (-4.95, 54.45)],                                                    # Man
        [(-1.6, 55.76), (-1.95, 55.45), (-2.2, 55.05), (-3.0, 54.99), (-3.4, 54.87), (-3.9, 54.4), (-3.4, 53.6), (-3.1, 53.36), (-2.7, 53.33), (-2.3, 53.0),
         (-1.8, 52.65), (-1.2, 52.3), (-0.6, 51.95), (-0.12, 51.8), (0.05, 51.48), (1.2, 51.48), (2.3, 51.9), (2.3, 53.1), (0.7, 53.5), (0.4, 54.2), (-1.0, 55.3)],  # the Danelaw
        [(-5.9, 53.42), (-6.4, 53.42), (-6.4, 53.0), (-6.65, 52.6), (-7.0, 52.35), (-7.15, 52.05), (-6.4, 51.9), (-5.7, 52.4)],                                   # Dublin to Waterford
        [(-1.98, 49.9), (-1.98, 49.2), (-1.7, 48.6), (-1.4, 48.5), (0.0, 48.5), (0.9, 48.6), (1.4, 49.0), (1.45, 49.6), (1.4, 50.1), (0.3, 50.0), (-1.0, 49.9)],  # Normandy
        [(20.95, 61.1), (21.7, 60.95), (22.4, 60.5), (23.3, 60.28), (24.5, 60.28), (24.9, 60.1), (24.9, 59.7), (22.5, 59.6), (21.1, 59.9)],                       # south-west Finland
        [(21.5, 57.85), (22.3, 57.85), (23.0, 58.25), (23.45, 58.55), (23.25, 58.8), (23.15, 59.2), (21.8, 59.2)],                                              # Ösel, Dagö
    ],
    'inset': [
        [(-53.0, 64.9), (-51.0, 64.9), (-49.9, 64.6), (-49.8, 64.0), (-50.3, 63.5), (-52.5, 63.4)],                       # Västerbygden
        [(-50.6, 62.2), (-49.3, 62.2), (-48.5, 61.9), (-48.2, 61.4), (-49.6, 61.2)],                                     # Mellanbygden
        [(-48.4, 61.0), (-46.6, 61.3), (-45.2, 61.3), (-44.9, 60.8), (-44.6, 60.3), (-45.3, 59.8), (-47.6, 60.3)],        # Österbygden
    ],
}
# Regelbunden plundring och beskattning (grey-green): the inland limits were carried over from the example by a warp through 48 known
# points, then closed over open water. Whatever is homeland or colony is cut out.
RAID = {
    'main': [
        [(-11.0, 51.2), (-5.3, 51.2), (-5.3, 55.6), (-11.0, 55.6)],                                                      # Ireland
        [(-6.8, 49.8), (-3.0, 49.9), (0.5, 50.55), (1.6, 51.0), (2.5, 51.5), (2.3, 53.5), (-0.8, 56.0), (-1.4, 58.2), (-2.6, 58.71), (-6.0, 58.9), (-8.8, 58.2),
         (-7.5, 55.7), (-5.4, 55.2), (-5.35, 53.5), (-6.0, 52.0)],                                                       # Great Britain
        [(-1.32, 43.78), (-0.05, 43.69), (1.13, 43.97), (2.34, 44.28), (3.46, 44.31), (4.37, 44.18), (4.83, 44.55), (5.03, 44.99), (5.84, 45.55), (6.61, 46.51),
         (6.87, 48.01), (7.35, 49.26), (7.99, 50.16), (9.2, 51.34), (9.58, 52.42), (10.13, 53.16), (12.7, 53.5), (14.6, 53.45), (16.5, 53.85), (18.0, 54.15), (19.0, 54.0), (19.35, 54.2),
         (19.35, 54.6), (18.5, 55.0), (14.0, 54.9), (11.0, 54.6), (10.2, 54.6), (8.0, 54.9), (5.0, 53.9), (3.0, 52.0), (1.7, 51.02), (0.0, 50.2), (-3.0, 49.6), (-6.0, 48.8), (-4.5, 46.5), (-2.5, 45.0)],  # the Franks, Frisians, Saxons, Baltic shore
        [(31.15, 59.86), (32.39, 60.14), (33.32, 60.54), (35.17, 60.34), (37.19, 59.93), (38.24, 59.33), (39.15, 58.17), (40.37, 57.6), (43.13, 57.03), (45.66, 56.41),
         (48.22, 55.93), (49.46, 55.37), (49.56, 54.47), (48.54, 53.5), (47.49, 53.28), (46.12, 53.85), (44.72, 54.65), (43.01, 55.63), (41.05, 56.21), (38.91, 56.2),
         (35.98, 55.76), (33.14, 55.03), (31.89, 54.18), (31.62, 52.78), (32.3, 51.6), (32.38, 50.27), (32.23, 49.19), (32.73, 48.23), (32.97, 47.42), (32.5, 46.7),
         (31.88, 46.23), (31.2, 46.4), (31.49, 46.83), (32.05, 47.66), (31.71, 48.42), (29.71, 49.15), (28.61, 50.02), (28.5, 50.69), (29.25, 51.5), (29.21, 52.82),
         (29.53, 54.45), (29.6, 55.57), (29.15, 56.64), (28.12, 57.46), (27.04, 57.78), (25.88, 57.55), (25.19, 57.01), (23.88, 56.36), (22.16, 56.24), (21.66, 55.26),
         (21.1, 55.0), (20.4, 55.6), (20.6, 57.2), (21.6, 57.82), (22.8, 57.85), (23.2, 58.4), (23.2, 59.2), (24.5, 59.8), (27.0, 59.85), (29.0, 59.98), (30.2, 59.9)],   # Virland, Gårdarike, the Dnieper, the upper Volga
        [(32.2, 45.2), (33.3, 45.15), (34.0, 45.6), (33.8, 46.1), (32.9, 46.2), (32.2, 46.0)],                            # by Perekop
        [(30.07, 60.03), (27.7, 60.6), (25.56, 60.75), (23.9, 61.0), (23.3, 61.7), (23.2, 62.4), (24.17, 62.81), (24.68, 63.32), (26.11, 64.06), (26.99, 64.64), (27.08, 65.36), (26.72, 66.0),
         (25.11, 66.28), (23.1, 66.2), (21.78, 65.71), (20.82, 65.04), (19.55, 64.47), (18.08, 64.16), (16.76, 64.18), (16.08, 64.51), (15.89, 65.29), (16.36, 66.29),
         (17.58, 67.08), (18.38, 67.71), (19.88, 68.52), (21.22, 69.24), (23.46, 69.81), (25.77, 70.01), (28.14, 69.86), (29.94, 69.75), (31.99, 69.5), (33.91, 69.34),
         (35.78, 69.01), (37.46, 68.34), (38.58, 67.61), (38.82, 66.9), (38.47, 66.0), (42.0, 66.2), (42.5, 68.0), (37.0, 69.8), (32.0, 70.8), (26.0, 71.6), (20.0, 70.8),
         (14.0, 69.4), (13.0, 67.0), (11.0, 64.5), (11.5, 63.0), (15.5, 62.5), (18.5, 62.9), (20.6, 63.2), (20.4, 62.4), (20.9, 61.2), (21.0, 60.3), (22.5, 59.6), (25.0, 59.95), (27.5, 60.1), (28.8, 60.1)],   # Finland, the Sami, the Kola coast
    ],
}


def areas(land):
    """The three coloured areas, cut to the coast. Homeland goes over colony, and colony over raided land."""
    def union(rings):
        out = []
        for f, rs in rings.items():
            for ring in rs:
                q = [tuple(map(float, FRAMES[f].xy(*p))) for p in ring]
                if len(ring) > 20:                # the long hand-traced limits: soft curves, no corners
                    q = smooth(q[-2:] + q + q[:2], 8)[16:-8]
                out.append(make_valid(Polygon(q)))
        return unary_union(out)
    fr = FRAMES['main']
    edge = smooth([tuple(map(float, fr.xy(*p))) for p in HOMELAND_EDGE])
    home = make_valid(Polygon(edge + [tuple(map(float, fr.xy(*p))) for p in HOMELAND_SEA]))
    colony = union(COLONY).difference(home)
    # round the corners of the raided area where it ends inland
    raid = union(RAID).buffer(6).buffer(-12).buffer(6).difference(home).difference(colony)

    def cut(g):
        return poly_path([q for p in land for q in parts(p.intersection(g), 'Polygon') if q.area > 0.25])
    areas.home = home
    # stage 3 of the story shows the raided land before any of it was settled: with the colonies in it, but not the islands that
    # were settled empty (Iceland, the Faroes) or Greenland
    empty = unary_union([Polygon(np.column_stack(FRAMES['main'].xy(*zip(*ring)))) for ring in COLONY['main'][:2]]).union(inset)
    west = inset.union(box(777, 100, 1000, 300))
    before = raid.union(colony.difference(empty)).buffer(0.6)
    return [{'id': 'before', 'color': RED['raid'], 'd': cut(before.difference(home))},
            {'id': 'raid', 'name': 'Raided', 'color': RED['raid'], 'd': cut(raid)},
            {'id': 'colony', 'name': 'Settled', 'color': RED['settled'], 'd': cut(colony.difference(west))},
            {'id': 'colonywest', 'color': RED['settled'], 'd': cut(colony.intersection(west))},      # Iceland and Greenland: a stage of their own
            {'id': 'homeland', 'name': 'Homeland', 'color': RED['home'], 'd': cut(home)}]


# where to look for room for each sea's name: (name, second line, also in the whole view, slants to try, area). An area is
# (frame, west, south, east, north), or (None, x0, y0, x1, y1) on the canvas itself. A sea may have several names, one for each view.
SEAS = [
    ('Atlanten', '', 1, (0,), (None, 60, 730, 760, 1290)), ('Atlanten', '', 0, (0,), (None, 560, 380, 1010, 725)), ('Atlanten', '', 0, (0,), (None, 800, 470, 985, 840)),
    ('Medelhavet', '', 1, (0,), ('main', 14, 30.5, 34, 37.5)), ('Medelhavet', '', 0, (0,), ('main', -1, 36, 9.7, 43.5)),
    ('Nordsjön', '', 0, (0,), ('main', -2, 53.5, 8, 61)), ('Östersjön', '', 0, (0, -55, -65, -75), ('main', 13.5, 54.3, 22, 59.3)), ('Östersjön', '', 0, (-60, -70, 0), ('main', 17, 60.3, 23, 65.7)),
    ('Svarta havet', '', 0, (0,), ('main', 28, 41, 41.5, 46)), ('Kaspiska', 'havet', 0, (0,), ('main', 47, 36.8, 54, 47)),
    ('Barents hav', '', 0, (0,), (None, 1300, 40, 1800, 200)), ('Aralsjön', '', 0, (0,), ('main', 58, 43.3, 62, 47)),
]


def seas(land, routes, places):
    """Each sea's name in the most open water there is: clear of coasts, routes and symbols. 'c' = up to three spots
    [x, y, slant, the widest name that fits there]; flatmap.js shows a name only where it fits at the zoom of the moment."""
    from shapely import affinity
    from shapely.geometry import LineString
    block = unary_union([p for p in land if p.area > 5] + [LineString(m['line']).buffer(2.5) for m in routes] + [Point(p['at']).buffer(9) for p in places]
                        + [LineString(INSET[1:4]).buffer(2)])
    out = []
    for n, n2, full, slants, (f, a, b, c, d) in SEAS:
        area = box(a, b, c, d) if f is None else Polygon(np.column_stack(FRAMES[f].xy([a, c, c, a], [b, b, d, d])))
        near = prep(block.intersection(area.buffer(260)))
        tall = (2.5 if n2 else 1.35) * 1.28 / max(len(n), len(n2))
        spots = []
        x0, y0, x1, y1 = area.bounds
        step = 7 if x1 - x0 > 150 else 3
        for x in np.arange(x0, x1, step):
            for y in np.arange(y0, y1, step):
                if not area.contains(Point(x, y)) or near.contains(Point(x, y)):
                    continue
                for s in slants:
                    lo, hi = 0.0, 420.0
                    while hi - lo > 4:
                        w = (lo + hi) / 2
                        ok = near.disjoint(affinity.rotate(box(x - w / 2, y - w * tall / 2, x + w / 2, y + w * tall / 2), s, origin=(x, y)))
                        lo, hi = (w, hi) if ok else (lo, w)
                    spots.append((min(lo, 280) * (1.0 if s == 0 else 0.85) - 0.3 * math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2), lo, round(float(x), 1), round(float(y), 1), s))
        spots.sort(reverse=True)
        pick = []
        for q in spots:
            if len(pick) < 3 and q[1] > (12 if not pick else 30) and all(math.hypot(q[2] - o[2], q[3] - o[3]) > 45 for o in pick):
                pick.append(q)
        out.append({'k': 'sea', 'n': n, **({'n2': n2} if n2 else {}), **({'full': 1} if full else {}), 'at': [pick[0][2], pick[0][3]], 'c': [[q[2], q[3], q[4], round(q[1])] for q in pick]})
        print('  %s: %s' % (n, out[-1]['c']))
    return out


def spread(routes, places):
    """For the stages: when each route starts and each place is reached, as distance (canvas units) from the homeland along the
    routes. A route starts where another one passes its first point; a gap between two lines counts three times its width."""
    home = areas.home
    lines = [np.array(m['line'], float) for m in routes]
    along = [np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))] for c in lines]
    todo, start = {}, {}
    for n, c in enumerate(lines):
        d = home.distance(Point(c[0]))
        todo[n] = 0.0 if d < 32 else 3 * d
    while todo:                                                       # nearest first
        n = min(todo, key=todo.get)
        start[n] = t = todo.pop(n)
        for m_ in todo:
            gap = np.hypot(*(lines[n] - lines[m_][0]).T)
            todo[m_] = min(todo[m_], float((t + along[n] + 3 * gap).min()))
    for n, m_ in enumerate(routes):
        m_['t'] = round(start[n], 1)
    for p in places:
        p['home'] = int(home.contains(Point(p['at'])))
        p['t'] = round(min(float((start[n] + along[n] + 2 * np.hypot(*(c - p['at']).T)).min()) for n, c in enumerate(lines)), 1)
    return round(max(start[n] + along[n][-1] for n in start), 1)


def relief(scale=1.4):
    """Hill shading: Natural Earth's grey relief, reprojected and turned into light and dark on a clear ground."""
    from PIL import Image
    from scipy.ndimage import map_coordinates
    Image.MAX_IMAGE_PIXELS = None
    src = np.asarray(Image.open(RELIEF))
    W, H = int(SIZE[0] * scale), int(SIZE[1] * scale)
    X, Y = np.meshgrid((np.arange(W) + .5) / scale, (np.arange(H) + .5) / scale)
    from matplotlib.path import Path
    ins = Path(INSET).contains_points(np.c_[X.ravel(), Y.ravel()]).reshape(X.shape)
    out = np.zeros(X.shape)
    for name, mask in (('main', ~ins), ('inset', ins)):
        lon, lat = FRAMES[name].ll(X[mask], Y[mask])
        out[mask] = map_coordinates(src, [(90 - np.asarray(lat)) * 60 - .5, (np.asarray(lon) + 180) * 60 - .5], order=1, mode='nearest', output=float)
    flat = float(np.median(out[(out > 0) & (out < 254)]))
    print('relief: flat ground is grey %d' % flat)
    d = out - flat
    rgba = np.zeros(X.shape + (4,), np.uint8)
    dark = d < 0
    rgba[..., :3] = np.where(dark[..., None], (0x46, 0x4e, 0x52), (0xff, 0xff, 0xff))
    rgba[..., 3] = np.clip(np.where(dark, -d * 1.4, d * 1.8), 0, 215)
    p = os.path.join(MAPS, 'base', ID + '-relief.webp')
    Image.fromarray(rgba).save(p, quality=60, alpha_quality=55, method=6)
    print('wrote %s (%d KB)' % (p, os.path.getsize(p) // 1024))


def qr(mid, more=''):
    """A click on the title shows this link as a QR code (segno; low redundancy, so the squares are large)."""
    link = 'https://dailybread.study/map-draft.html?m=' + mid + more
    grid = [list(row) for row in segno.make(link, error='m', micro=False).matrix]
    return {'link': link, 'n': len(grid), 'd': ''.join('M%d %dh1v1h-1z' % (x, y) for y, row in enumerate(grid) for x, on in enumerate(row) if on)}


# The second flat map (John, 30 Dec 2026): "De röda strömmarna", after Gunnar Brudeli's vision of November 2006. Four stages: the Nordic
# countries turn red (Svalbard only as the stream passes it); four streams go out from them to Israel, and what the first one brushes past turns red with it; the streams broaden;
# all the land is filled. tools/red-streams.json holds the red areas and the streams, read off John's own illustrations (a Robinson map,
# matched to Natural Earth's coast): areas as rings of lon, lat that run on over the sea, streams in canvas units. The west one was
# moved to touch Svalbard, and north to the coast at Libya, where this map ends. Its red is midway between the Viking homeland and the settled land.
RED_ID = 'red-streams'
STREAM = '#ae3536'
NORDEN = ('Norway', 'Sweden', 'Finland', 'Aland', 'Denmark')
# what turns red in stage 2: whole, or as much of it as the illustration has (True). lon, lat boxes
TOUCH = [((-25.5, 62.8, -12.5, 67.4), False), ((-8.0, 61.2, -6.0, 62.6), False), ((-3.7, 58.71, -0.4, 61.0), False), ((23.3, 34.7, 26.5, 35.8), False),    # Iceland, Faroes, Orkney and Shetland, Crete
         ((-8.0, 57.6, -1.5, 58.71), True), ((-62.0, 59.0, -40.0, 72.0), True)]                                                                 # the north of Scotland, Greenland's west coast
LASTS = (5, 12.5, 6.5, 7)                 # seconds for each stage
# when each stream sets out and arrives, in seconds of stage 2: the long way round starts first, and all arrive together
TIMES = {'west': (0.2, 11.6), 'middle': (4.4, 11.6), 'balkan': (4.4, 11.6), 'east': (4.4, 11.6)}


# the countries' names, in Swedish (Natural Earth's NAME_SV): these are left out, as no states of their own or disputed
NO_NAME = ('Palestine', 'Western Sahara', 'Northern Cyprus', 'Cyprus No Mans Area', 'Greenland', 'Faroe Islands', 'Aland', 'Gibraltar', 'Baykonur Cosmodrome', 'Isle of Man', 'Jersey', 'Guernsey',
           'Saint Pierre and Miquelon', 'Bermuda', 'Dhekelia Sovereign Base Area', 'Akrotiri Sovereign Base Area')

ENGLISH = {'United States of America': 'USA', 'Czechia': 'Czechia', 'Republic of Serbia': 'Serbia'}


def nations(world):
    """Each country's name where it has most room: up to three spots [x, y, 0, the widest name that may stand there]."""
    out = []
    for admin, name, english, g in world:
        if admin in NO_NAME:
            continue
        english = ENGLISH.get(admin, english)
        en = english.split(' and ')
        en = [en[0], 'and ' + en[1]] if len(en) > 1 else [english]
        for fr in FRAMES.values():
            q = fr.geom(g)
            big = max(parts(q, 'Polygon'), key=lambda p: p.area, default=None) if not q.is_empty else None
            if big is None:
                continue
            big = big.intersection(box(8, 8, SIZE[0] - 8, SIZE[1] - 8)).simplify(0.6)
            big = max(parts(make_valid(big), 'Polygon'), key=lambda p: p.area, default=None)
            if big is None or big.area < 12 or (big.area < 400 and (big.bounds[0] < 12 or big.bounds[2] > SIZE[0] - 12 or big.bounds[3] > SIZE[1] - 12)):
                continue
            words = name.split(' och ')
            lines = [words[0], 'och ' + words[1]] if len(words) > 1 else [name]
            tall = 1.7 * len(lines) / max(map(len, lines + en)) * 1.1
            inside, (x0, y0, x1, y1) = prep(big), big.bounds
            step = max(math.sqrt(big.area) / 22, 0.7)
            spots = []
            for x in np.arange(x0, x1, step):
                for y in np.arange(y0, y1, step):
                    if not inside.contains(Point(x, y)):
                        continue
                    lo, hi = 0.0, 500.0
                    while hi - lo > 1:
                        w = (lo + hi) / 2
                        lo, hi = (w, hi) if inside.contains(box(x - w / 2, y - w * tall / 2, x + w / 2, y + w * tall / 2)) else (lo, w)
                    spots.append((lo - 0.15 * math.hypot(x - big.centroid.x, y - big.centroid.y), lo, round(float(x), 1), round(float(y), 1)))
            spots.sort(reverse=True)
            pick, slack = [], 1.15 if big.area > 4500 else 1.9 if big.area > 250 else 2.6      # a small country's name may run over its borders
            for s in spots:
                if len(pick) < 3 and s[1] > 1 and all(math.hypot(s[2] - o[2], s[3] - o[3]) > 0.3 * math.sqrt(big.area) for o in pick):
                    pick.append(s)
            out.append({'k': 'nation', 'en': en, 'n': lines[0], **({'n2': lines[1]} if len(lines) > 1 else {}), 'at': [pick[0][2], pick[0][3]], 'c': [[s[2], s[3], 0, round(s[1] * slack, 1)] for s in pick]})
    return out


def red_streams(base):
    """The Viking map's own land, sea and borders, with nothing on it but Jerusalem and the red."""
    land, lakes, rivers = build(modern=True)
    src = json.load(open(os.path.join(ROOT, 'tools', 'red-streams.json'), encoding='utf-8'))
    states = [(f['properties']['ADMIN'], f['properties']['NAME_SV'], f['properties']['NAME_EN'], make_valid(shape(f['geometry']))) for f in feats('ne_10m_admin_0_countries.geojson')]
    world = [(n, g) for n, _, _, g in states]
    assert not set(NORDEN) - {n for n, _ in world}
    out = {k: base[k] for k in ('draft', 'base', 'flat', 'size', 'baseWidth', 'colors', 'inset', 'kmPerUnit', 'relief', 'borders', 'bordersDotted', 'credit')}
    out.update(id=RED_ID, title='The Red Streams', named=[], moves=[], land=poly_path(land), lakes=poly_path(lakes),
               rivers=''.join(path(q.coords, False) for q in rivers), areas=[], fills=[], stages={'reach': 1},
               bigTitle=['De röda', 'strömmarna'], serif=True,
               credits=[[{'t': 'Illustration: Johannes Enarson'}], [{'t': 'Baserat på '}, {'t': 'ett profetord till Gunnar Brudeli i 2006', 'href': 'https://www.norden714.com/4profetord'}]], qr=qr(RED_ID),
               places=[{'n': 'JERUSALEM', 'strong': 1, 'kinds': ['huvudstad'], 'color': '#17130f', 'at': [round(float(v), 1) for v in FRAMES['main'].xy(35.216, 31.769)], 'side': 'r'}])

    def rings(name):
        return unary_union([make_valid(Polygon(r[0], r[1:])) for r in src[name]])

    def flat(g):
        return unary_union([q for q in (fr.geom(g) for fr in FRAMES.values()) if not q.is_empty])
    out['labels'] = nations(states)
    out['en'] = {'bigTitle': ['The Red', 'Streams'], 'names': ['The whole map', 'The Nordic countries', 'The four streams', 'The streams broaden', 'All the countries'], 'qr': qr(RED_ID, '&lang=en'),
                 'credits': [[{'t': 'Illustration: John Enarson'}], [{'t': 'Based on '}, {'t': 'a prophetic word to Gunnar Brudeli in 2006', 'href': 'https://www.norden714.com/4profetord'}]]}

    def country(names, cut):                         # out to the drawn coast, but never over a neighbour's border
        shp = []
        for fr in FRAMES.values():
            inn = unary_union([fr.geom(g.intersection(cut)) for n, g in world if n in names])
            if not inn.is_empty:
                near = inn.buffer(3)
                other = unary_union([q for q in (fr.geom(g) for n, g in world if n not in names) if not q.is_empty and q.intersects(near)])
                shp.append(inn.buffer(0.8).difference(other))
        return unary_union(shp)
    norden = country(NORDEN, box(-30, 50, 45, 73))   # Svalbard waits for the stream that touches it
    seen = rings('touch')
    touch = [country(('Estonia',), box(15, 55, 35, 62)), country(('Norway',), box(5, 73.5, 40, 82))] + [flat(box(*b).intersection(seen) if part else box(*b)) for b, part in TOUCH]
    touch[-1] = touch[-1].buffer(-9).buffer(9)       # without the thin line across the ice
    broad = unary_union([flat(rings('broad')), norden] + touch)
    full = unary_union([flat(rings('all')), broad])
    x, y = FRAMES['main'].xy(15.0, 60.5)
    for fid, name, g, more in (('norden', 'Norden', norden, {'o': [round(float(x), 1), round(float(y), 1)]}), ('touch', 'De fyra strömmarna', unary_union(touch), {'how': 'touch'}),
                               ('broad', 'Strömmarna breddas', broad, {'how': 'widen'}), ('all', 'Alla länder', full, {'how': 'spread'})):
        out['areas'].append({'id': fid, 'color': STREAM, 'd': poly_path([q for p in land for q in parts(p.intersection(g), 'Polygon') if q.area > 0.25])})
        if fid in ('broad', 'all'):
            more['m'] = poly_path([q for q in parts(g.simplify(0.8), 'Polygon') if q.area > 4])        # the shape before the coast cuts it: what the red spreads through
        out['fills'].append(dict({'id': fid, 'n': name, 's': LASTS[len(out['fills'])]}, **more))
    for rid, pts in src['routes'].items():
        out['moves'].append({'id': rid, 'line': smooth(pts, 10), 'stops': [], 'arrow': True, 'color': STREAM, 'bw': 5.8, 'head': 1.55, 'at': TIMES[rid]})
    p = os.path.join(MAPS, RED_ID + '.json')
    json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote %s (%d KB)' % (p, os.path.getsize(p) // 1024))


def main():
    land, lakes, rivers = build()
    routes = json.load(open(os.path.join(ROOT, 'tools', 'viking-routes.json'), encoding='utf-8'))
    if '--relief' in sys.argv:
        relief()
    solid, dotted = borders()
    out = {
        'id': ID, 'title': 'The Viking world', 'draft': True, 'base': True, 'flat': True, 'size': SIZE,
        'baseWidth': 2.9,
        'colors': COLORS,
        'inset': INSET, 'kmPerUnit': round(1 / PX_KM, 4),
        'relief': 'data/maps/base/%s-relief.webp?v=%s' % (ID, hashlib.md5(open(os.path.join(MAPS, 'base', ID + '-relief.webp'), 'rb').read()).hexdigest()[:8]),
        'named': [],                          # no plain dots: the key's places have their own symbols
        'moves': [dict(m, color=ROUTE_COLOR) for m in routes],
        'land': poly_path(land), 'lakes': poly_path(lakes), 'rivers': ''.join(path(q.coords, False) for q in rivers),
        'areas': areas(land),
        'places': [dict({'n': n, 'kinds': k, 'at': [round(float(v), 1) for v in FRAMES[f].xy(lon, lat)], 'side': side},
                        **({'n2': n2} if n2 else {}), **({'off': off} if off else {})) for n, n2, k, f, lon, lat, side, off in KEY_PLACES],
        'borders': ''.join(path(q.coords, False) for q in solid), 'bordersDotted': ''.join(path(q.coords, False) for q in dotted),
        'credit': 'Coastline, lakes, rivers and relief: Natural Earth (public domain).',
    }
    for rid, f in SHIPS:
        c = np.array(next(r_['line'] for r_ in routes if r_['id'] == rid), float)
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
        x, y = (np.interp([f * d[-1], min(f + 0.05, 1) * d[-1]], d, c[:, k]) for k in (0, 1))
        out['places'].append({'n': '', 'kinds': ['skepp'], 'at': [round(float(x[0]), 1), round(float(y[0]), 1)], 'side': 'r', 'g': 2, **({'flip': 1} if x[1] < x[0] else {})})
    # churches and monasteries (off until asked for in the key): the example's crosses. (name of the town it stands by, offset in px)
    for n, off in (('York', (-29, 0)), ('Ribe', (0, -17)), ('Lade', (-29, 0)), ('Hamburg', (0, 14)), ('Nantes', (5, -19)), ('Kiev (Könugård)', (-29, 0)), ('La Coruña', (-13, 0))):
        out['places'].append({'n': '', 'kinds': ['kyrka'], 'at': next(p for p in out['places'] if p['n'] == n)['at'], 'side': 'r', 'off': off, 'g': 2})
    for n, lon, lat in (('Iona', -6.40, 56.33), ('Lindisfarne', -1.80, 55.68)):
        out['places'].append({'n': n, 'kinds': ['kyrka'], 'at': [round(float(v), 1) for v in FRAMES['main'].xy(lon, lat)], 'side': 'r', 'g': 2})
    # names of regions, peoples and seas, years, and trade routes, read off the example: tools/viking-names.json, in canvas units
    more = json.load(open(os.path.join(ROOT, 'tools', 'viking-names.json'), encoding='utf-8'))
    out['labels'] = [dict(q, **({'home': 1} if areas.home.contains(Point(q['at'])) else {})) for q in more['names'] if q['k'] != 'sea'] + seas([p.difference(unary_union([q for q in lakes if q.area > 400]).buffer(0)) for p in land], out['moves'], out['places'])
    out['years'] = list(more['years'])
    out['trade'] = ''.join('M' + 'L'.join('%s %s' % tuple(q) for q in line) for line in more['trade'])
    east = json.load(open(os.path.join(ROOT, 'tools', 'viking-east.json'), encoding='utf-8'))
    town = lambda name: next((p for p in out['places'] if p['n'] == name), None)
    under, over = [], []
    for n, kind, lon, lat, side in EAST_TOWNS:
        out['places'].append({'n': n, 'kinds': [kind], 'at': [round(float(v), 1) for v in FRAMES['main'].xy(lon, lat)], 'side': side, 'g': 2, 'ev': 1})
    for i, (kind, where, year, name, off, extra) in enumerate(EVENTS):
        t = town(where) if isinstance(where, str) else None
        at = t['at'] if t else east['spots'][where] if isinstance(where, str) else [round(float(v), 1) for v in FRAMES['main'].xy(*where)]
        e = {'n': name, 'id': 'e%d' % i, 'kinds': [kind], 'at': at, 'side': 'r', 'g': 2, 'ev': 0 if where == 'Aleppo' else 1, **({'of': t['n']} if t else {}), **({'off': off} if off else {}), **({'x': 1} if extra else {})}
        (under if kind == 'belagring' else over).append(e)
        if kind == 'belagring':
            t['siege'] = 1
        if year:
            out['years'].append({'n': year, 'p': e['id']})
    out['places'] = under + out['places'] + over
    for y in out['years']:
        if y.get('p') in ('Konstantinopel', 'Kiev (Könugård)'):
            y['n'] += {'Konstantinopel': ', 907', 'Kiev (Könugård)': ', 978, 1024'}[y['p']]
    # the emperor's Bulgarian wars, with Varangians: along the route from Konstantinopel that the first example already has
    bulg = min((m for m in out['moves'] if m.get('arrow')), key=lambda m: math.hypot(m['line'][-1][0] - 1567, m['line'][-1][1] - 1040))['line']
    spots = []
    for f in (0.8, 0.7, 0.9, 0.6):
        i = max(1, min(len(bulg) - 2, int(f * len(bulg))))
        dx, dy = bulg[i + 1][0] - bulg[i - 1][0], bulg[i + 1][1] - bulg[i - 1][1]
        spots += [[bulg[i][0], bulg[i][1], round(q * dy / math.hypot(dx, dy), 2), round(-q * dx / math.hypot(dx, dy), 2)] for q in (-1, 1)]
    out['years'].append({'n': '991, 994', 'c': spots})
    for p in out['places']:
        if p['n'] in ('Kanarieöarna', 'New York', 'Aleppo'):
            p['g'] = 2                                   # comes with the routes
    x, y = FRAMES['main'].xy(12.0, 61.95)
    out['bigTitle'] = ['Vikingarnas', 'vägar']
    out['credits'] = [[{'t': t}] for t in ('Illustration av Johannes Enarson,', 'baserad på forskning av Illustrert historie, Kim Hjardar', 'och World History Encyclopedia.')]
    next(p for p in out['places'] if p['kinds'] == ['huvudstad'])['bold'] = 'JERUSALEM'
    # the closer views that are stages 6 to 8: name, the middle of the view, and the width and height it must hold (canvas units)
    out['views'] = [{'n': n, 'at': at, 'w': w, 'h': h} for n, at, w, h in (
        ('Västra Medelhavet', (781, 1095), 1090, 620), ('Östra Medelhavet och Mellanöstern', (1757, 1180), 860, 484), ('Österled (Ryssland)', (1730, 680), 760, 600))]
    out['qr'] = qr(ID)
    out['homeTitle'] = {'lines': ['VIKINGARNAS', 'HEMLAND'], 'at': [round(float(x), 1), round(float(y), 1)], 'size': 19}
    out['stages'] = {'reach': spread(out['moves'], out['places'])}     # flatmap.js: homeland, then the routes growing out of it
    p = os.path.join(MAPS, ID + '.json')
    json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote %s (%d KB): %d land pieces, %d lakes, %d rivers, %d routes' % (p, os.path.getsize(p) // 1024, len(land), len(lakes), len(rivers), len(routes)))

    red_streams(out)


if __name__ == '__main__':
    main()
