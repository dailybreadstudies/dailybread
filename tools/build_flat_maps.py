#!/usr/bin/env python3
"""Flat (projected) maps, for views MapLibre cannot draw: the Viking world, with a conic Europe and an Atlantic inset.

    git clone --depth 1 --filter=blob:none --sparse https://github.com/nvkelso/natural-earth-vector /tmp/ne/nev
    git -C /tmp/ne/nev sparse-checkout set --no-cone /geojson/ne_10m_land.geojson /geojson/ne_10m_lakes.geojson \\
        /geojson/ne_10m_lakes_europe.geojson /geojson/ne_10m_lakes_historic.geojson \\
        /geojson/ne_10m_admin_0_boundary_lines_land.geojson /geojson/ne_10m_rivers_lake_centerlines.geojson
    git clone --depth 1 --filter=blob:none --no-checkout https://github.com/nvkelso/natural-earth-raster /tmp/ne/r
    git -C /tmp/ne/r checkout HEAD -- 10m_rasters/GRAY_HR_SR/GRAY_HR_SR.tif
    pip install shapely pyproj numpy pillow
    python3 tools/build_flat_maps.py [--relief]          (--relief also redraws the hill shading, which needs the raster)

Everything is projected here, into one canvas of SIZE units, and written ready to draw: data/maps/<id>.json
("draft": true, "flat": true; never in index.json) and data/maps/base/<id>-relief.webp. map-draft.html?m=<id> hands
a "flat" map to assets/flatmap.js, which draws it as SVG. No map tiles, so no Modern or Satellite view.

Frames: each has its own projection and its own part of the canvas. A route is a list of waypoints
(frame, lon, lat), smoothed on the canvas, so one line can run from the main map into the inset.
Legs are 'sea' (must stay on water) or 'river' (must keep near a river or lake, except between PORTAGES).
Natural Earth is public domain. Modern reservoirs are left out: the Volga and the Dnieper had none.
"""
import json
import math
import os
import sys

import numpy as np
from pyproj import Proj
from shapely import make_valid, transform
from shapely.geometry import LineString, Point, Polygon, box, shape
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

# name: (frame, lon, lat, source)
GN = 'GeoNames'
PLACES = {
    'Bergen': ('main', 5.324, 60.393, GN),
    'Birka': ('main', 17.545, 59.336, 'site, Björkö'),
    'Ribe': ('main', 8.770, 55.331, GN),
    'Lindisfarne': ('main', -1.801, 55.680, 'site'),
    'Kirkwall (Orkney)': ('main', -2.959, 58.985, GN),
    'Dublin': ('main', -6.249, 53.333, GN),
    'Noirmoutier': ('main', -2.25, 47.01, 'site'),
    'La Coruña': ('main', -8.396, 43.371, GN),
    'Lisbon': ('main', -9.150, 38.725, GN),
    'Seville': ('main', -5.973, 37.383, GN),
    'Arles': ('main', 4.630, 43.677, GN),
    'Pisa': ('main', 10.404, 43.709, GN),
    'Lerwick (Shetland)': ('main', -1.144, 60.153, GN),
    'Tórshavn (Faroes)': ('main', -6.772, 62.010, GN),
    'Reykjavík': ('main', -21.895, 64.135, GN),
    'Eastern Settlement (Brattahlíð)': ('inset', -45.515, 61.152, 'site, Qassiarsuk'),
    'Western Settlement (Sandnes)': ('inset', -50.17, 64.24, 'site, Kilaarsarfik'),
    "L'Anse aux Meadows": ('inset', -55.533, 51.596, 'site'),
    'Staraya Ladoga': ('main', 32.294, 59.999, GN),
    'Novgorod': ('main', 31.271, 58.521, GN),
    'Gnezdovo': ('main', 31.88, 54.78, 'site, west of Smolensk'),
    'Kiev': ('main', 30.524, 50.455, GN),
    'Constantinople': ('main', 28.950, 41.014, GN),
    'Bulgar': ('main', 49.031, 54.974, GN),
    'Itil': ('main', 47.9, 46.05, 'approximate: Volga delta, site not certain'),
    'Abaskun': ('main', 54.0, 36.95, 'approximate: south-east Caspian shore'),
    'Jerusalem': ('main', 35.216, 31.769, GN),
}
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
    ('Nantes', '', ['militar'], 'main', -1.553, 47.217, 'r', None),
    ('Noirmoutier', '', ['militar'], 'main', -2.25, 47.01, 'l', (-3, 3)),
    ('', '', ['militar'], 'main', 7.3, 53.45, 'r', None),                       # Frisian coast
    ('', '', ['militar'], 'main', 3.6, 51.52, 'r', None),                       # Walcheren
    ('', '', ['militar'], 'main', 1.10, 49.44, 'r', None),                      # Rouen
    ('', '', ['militar'], 'main', -5.973, 37.383, 'r', (-9, 11)),               # below Seville
    ('', '', ['militar'], 'main', 4.630, 43.677, 'r', (0, 13)),                 # the Camargue, below Arles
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
    ('Itil', '', ['stad'], 'main', 47.9, 46.05, 'r', None),
    ('Abasgun', '', ['stad'], 'main', 54.0, 36.95, 'r', None),
    ('Ardebil', '', ['stad'], 'main', 48.30, 38.25, 'l', None),
    ('Konstantinopel', '(Miklagård)', ['stad'], 'main', 28.950, 41.014, 'r', None),
    ('Tripoli', '', ['stad'], 'main', 35.83, 34.44, 'r', None),
    ('Jerusalem (Jorsala)', '', ['huvudstad'], 'main', 35.216, 31.769, 'r', None),    # always a square
    ('Bagdad', '', ['stad'], 'main', 44.40, 33.34, 'r', None),
    ('Kufa', '', ['stad'], 'main', 44.40, 32.03, 'r', None),
    ('Västerbygden', '', ['bosattning'], 'inset', -50.17, 64.24, 'r', None),
    ('Österbygden', '', ['bosattning'], 'inset', -45.515, 61.152, 'r', None),
    ("L'Anse aux Meadows", '(Leifsbodarna)', ['bosattning'], 'inset', -55.533, 51.596, 'r', None),
    ('Shetland (Hjaltland)', '', ['bosattning'], 'main', -1.25, 60.3, 't', None),
    ('Man', '', ['bosattning'], 'main', -4.55, 54.22, 'b', None),
    ('', '', ['bosattning'], 'main', -6.3, 57.3, 'r', None),                    # Skye
    ('', '', ['bosattning'], 'main', -0.35, 49.15, 'r', None),                   # Normandy
]
WEST, RAID, EAST = '#1b4f9c', '#c8102e', '#0f6a43'      # one colour per kind of journey

# the map's own colours, in place of the site's: water, land, line (coast and rivers), inset (its border)
COLORS = {}        # the site's own (white water and '#e6dac5' land were tried on 30 Dec 2026)


def m(*lls):
    return [('main',) + p for p in lls]


def i(*lls):
    return [('inset',) + p for p in lls]


def xy(*ps):
    return [('canvas',) + p for p in ps]


# (id, what, colour, kind of leg, waypoints: a place name or (frame, lon, lat); xy() gives points on the canvas itself)
ROUTES = [
    ('west-1', 'Norway to the Faroes by Shetland', WEST, 'sea',
     ['Bergen', *m((3.6, 60.75), (1.2, 60.55)), 'Lerwick (Shetland)', *m((-1.1, 59.75), (-2.6, 59.75), (-4.8, 61.2)), 'Tórshavn (Faroes)']),
    ('west-2', 'The Faroes to Iceland (c. 870)', WEST, 'sea',
     ['Tórshavn (Faroes)', *m((-6.1, 61.6), (-7.6, 61.2), (-10.5, 62.0), (-14.5, 63.2), (-19.0, 63.0), (-22.8, 63.3), (-23.5, 63.9), (-22.9, 64.25)), 'Reykjavík']),
    ('west-3', 'Iceland to Greenland (c. 980)', WEST, 'sea',
     ['Reykjavík', *m((-23.4, 64.35)), *xy((776, 252), (705, 312), (640, 322)), *i((-46.4, 59.9), (-46.75, 60.55)), 'Eastern Settlement (Brattahlíð)']),
    ('west-4', 'Up the coast to the Western Settlement', WEST, 'sea',
     ['Eastern Settlement (Brattahlíð)', *i((-46.9, 60.55), (-49.6, 60.9), (-52.2, 62.6), (-52.6, 63.8), (-51.6, 64.05)), 'Western Settlement (Sandnes)']),
    ('west-5', "Greenland to L'Anse aux Meadows (c. 1000)", WEST, 'sea',
     ['Western Settlement (Sandnes)', *i((-52.4, 64.25), (-56.5, 64.2), (-60.0, 62.3), (-60.0, 58.5), (-57.5, 55.6), (-54.4, 53.2), (-54.9, 51.9)), "L'Anse aux Meadows"]),
    ('raid-1', 'Norway to Lindisfarne (793)', RAID, 'sea',
     ['Bergen', *m((4.3, 59.8), (2.6, 58.0), (0.4, 56.4)), 'Lindisfarne']),
    ('raid-2', 'Norway by Orkney and the Hebrides to Dublin', RAID, 'sea',
     ['Bergen', *m((4.0, 60.0), (0.5, 59.35), (-1.9, 59.05)), 'Kirkwall (Orkney)', *m((-3.6, 58.95), (-4.7, 58.95), (-7.0, 58.7), (-8.1, 57.5), (-7.4, 56.3), (-6.6, 55.6), (-5.55, 55.05), (-5.3, 54.3), (-5.6, 53.5)), 'Dublin']),
    ('raid-3', 'Denmark through the Channel to the Loire', RAID, 'sea',
     ['Ribe', *m((7.7, 55.1), (5.2, 53.9), (3.4, 52.4), (1.55, 51.05), (0.0, 50.35), (-3.5, 49.4), (-5.6, 48.7), (-5.2, 47.6)), 'Noirmoutier']),
    ('raid-4', 'Around Spain to Seville (844)', RAID, 'sea',
     ['Noirmoutier', *m((-3.0, 46.2), (-4.6, 44.9), (-7.8, 44.15)), 'La Coruña', *m((-8.75, 43.75), (-9.9, 42.9), (-9.6, 40.6), (-9.85, 38.9)), 'Lisbon', *m((-9.7, 38.45), (-9.4, 37.2), (-7.9, 36.6), (-6.7, 36.75)), 'Seville']),
    ('raid-5', 'Into the Mediterranean (859–861)', RAID, 'sea',
     ['Seville', *m((-6.65, 36.6), (-5.95, 35.97), (-5.3, 36.0), (-3.0, 36.2), (-0.3, 37.3), (1.0, 39.3), (3.0, 41.2), (4.55, 43.0)), 'Arles', *m((4.95, 43.0), (6.5, 42.75), (8.8, 43.6)), 'Pisa']),
    ('east-1', 'Birka to Staraya Ladoga, up the Neva', EAST, 'river',
     ['Birka', *m((18.9, 59.15), (20.3, 59.45), (22.8, 59.5), (26.0, 59.95), (28.6, 60.05), (29.8, 60.03), (30.3, 59.94), (31.1, 59.98), (31.7, 60.35)), 'Staraya Ladoga']),
    ('east-2', 'Up the Volkhov and the Lovat, over the portages to the Dnieper', EAST, 'river',
     ['Staraya Ladoga', *m((31.9, 59.3)), 'Novgorod', *m((31.3, 57.9), (31.0, 56.9), (31.2, 55.8)), 'Gnezdovo']),
    ('east-3', 'Down the Dnieper and across the Black Sea to Miklagård', EAST, 'river',
     ['Gnezdovo', *m((30.45, 54.45), (30.3, 53.6), (30.2, 52.8), (30.75, 51.7)), 'Kiev', *m((31.6, 49.75), (33.3, 49.05), (35.0, 48.5), (35.15, 47.85), (34.2, 47.4), (32.7, 46.65), (31.7, 46.48), (30.9, 46.1), (30.6, 44.8), (29.8, 43.0), (29.2, 41.4)), 'Constantinople']),
    ('east-4', 'Over the portages to the Volga, and down to Bulgar', EAST, 'river',
     ['Staraya Ladoga', *m((33.6, 59.7), (36.2, 58.75), (38.8, 58.1), (41.0, 57.7), (43.2, 56.75), (45.5, 56.1), (48.3, 55.95)), 'Bulgar']),
    ('east-5', 'Down the Volga and over the Caspian', EAST, 'river',
     ['Bulgar', *m((48.5, 54.2), (49.4, 53.3), (48.0, 52.7), (46.1, 51.5), (45.2, 50.0), (44.8, 48.7), (46.3, 47.9)), 'Itil', *m((48.6, 45.2), (49.4, 43.5), (50.6, 41.0), (51.5, 38.8), (53.0, 37.35)), 'Abaskun']),
]
# where boats were dragged or carried overland: (route, first waypoint, last waypoint), skipped by the river check
PORTAGES = [('east-2', 3, 6), ('east-4', 0, 3)]
INLAND = {'Seville', 'Arles', 'Pisa', 'Bergen', 'Birka', 'Staraya Ladoga', 'Eastern Settlement (Brattahlíð)',
          'Western Settlement (Sandnes)', 'Lisbon', 'Dublin'}       # up a river or fjord: the last miles are not checked as open sea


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


def build():
    land, lakes, rivers = [], [], []
    src_land = [make_valid(shape(f['geometry'])) for f in feats('ne_10m_land.geojson')]
    src_lakes = [(shape(f['geometry']), f['properties']) for n in ('ne_10m_lakes.geojson', 'ne_10m_lakes_europe.geojson') for f in feats(n)]
    src_riv = [(shape(f['geometry']), f['properties']) for f in feats('ne_10m_rivers_lake_centerlines.geojson') if f['geometry']]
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
    return [{'id': 'raid', 'name': 'Raided', 'color': '#a9ae93', 'd': cut(raid)},
            {'id': 'colony', 'name': 'Settled', 'color': '#ecd02c', 'd': cut(colony)},
            {'id': 'homeland', 'name': 'Homeland', 'color': '#f28a2e', 'd': cut(home)}]


def points():
    return {n: tuple(round(float(v), 1) for v in FRAMES[f].xy(lon, lat)) for n, (f, lon, lat, _) in PLACES.items()}


def route_lines(pt):
    out = []
    for rid, what, color, kind, way in ROUTES:
        w = [pt[q] if isinstance(q, str) else q[1:] if q[0] == 'canvas' else tuple(float(v) for v in FRAMES[q[0]].xy(q[1], q[2])) for q in way]
        out.append((rid, what, color, kind, way, w, smooth(w)))
    return out


def check(lines, pt, land, lakes, rivers):
    bad = []
    lake_u = unary_union(lakes)
    dry = prep(unary_union(land).difference(lake_u))
    near = unary_union(rivers + [lake_u])
    for rid, what, color, kind, way, w, c in lines:
        towns = [(pt[q], 26 if q in INLAND else 9) for q in way if isinstance(q, str)]
        skip = [(a * 14, b * 14) for r, a, b in PORTAGES if r == rid]
        for k, q in enumerate(c):
            if any(math.dist(q, t) < d for t, d in towns) or any(a <= k <= b for a, b in skip):
                continue
            if kind == 'sea' and dry.contains(Point(q)):
                bad.append('%s: land at %s (waypoint %.1f)' % (rid, q, k / 14))
            if kind == 'river' and dry.contains(Point(q)) and near.distance(Point(q)) > 15:
                bad.append('%s: %d km from any river at %s (waypoint %.1f)' % (rid, near.distance(Point(q)) / PX_KM, q, k / 14))
    return bad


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
    rgba[..., :3] = np.where(dark[..., None], (0x5b, 0x47, 0x33), (0xff, 0xfb, 0xf2))
    rgba[..., 3] = np.clip(np.where(dark, -d * 1.7, d * 2.2), 0, 215)
    p = os.path.join(MAPS, 'base', ID + '-relief.webp')
    Image.fromarray(rgba).save(p, quality=60, alpha_quality=55, method=6)
    print('wrote %s (%d KB)' % (p, os.path.getsize(p) // 1024))


def main():
    land, lakes, rivers = build()
    pt = points()
    lines = route_lines(pt)
    bad = check(lines, pt, land, lakes, rivers)
    if bad:
        print('\n'.join(bad))
        if '--force' not in sys.argv:
            sys.exit('Routes leave the water; move the waypoints (or run with --force).')
    if '--relief' in sys.argv:
        relief()
    solid, dotted = borders()
    out = {
        'id': ID, 'title': 'The Viking world', 'draft': True, 'base': True, 'flat': True, 'size': SIZE,
        'baseWidth': 2.6,
        'colors': COLORS,
        'inset': INSET, 'kmPerUnit': round(1 / PX_KM, 4),
        'relief': 'data/maps/base/%s-relief.webp' % ID,
        'named': [{'name': n, 'at': pt[n], 'll': list(PLACES[n][1:3]), 'source': PLACES[n][3], **({'dot': 'capital'} if n == 'Jerusalem' else {})} for n in PLACES],
        'moves': [{'id': r[0], 'text': r[1], 'color': r[2], 'line': r[6],
                   'stops': [14 * k for k, q in enumerate(r[4]) if isinstance(q, str)]} for r in lines],
        'land': poly_path(land), 'lakes': poly_path(lakes), 'rivers': ''.join(path(q.coords, False) for q in rivers),
        'areas': areas(land),
        'places': [dict({'n': n, 'kinds': k, 'at': [round(float(v), 1) for v in FRAMES[f].xy(lon, lat)], 'side': side},
                        **({'n2': n2} if n2 else {}), **({'off': off} if off else {})) for n, n2, k, f, lon, lat, side, off in KEY_PLACES],
        'borders': ''.join(path(q.coords, False) for q in solid), 'bordersDotted': ''.join(path(q.coords, False) for q in dotted),
        'credit': 'Coastline, lakes, rivers and relief: Natural Earth (public domain).',
    }
    p = os.path.join(MAPS, ID + '.json')
    json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote %s (%d KB): %d land pieces, %d lakes, %d rivers, %d routes' % (p, os.path.getsize(p) // 1024, len(land), len(lakes), len(rivers), len(lines)))


if __name__ == '__main__':
    main()
