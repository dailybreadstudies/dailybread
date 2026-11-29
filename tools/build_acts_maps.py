#!/usr/bin/env python3
"""Hand-drawn maps for Acts (data/maps/<id>.json + index.json), one per BSB section.

    python3 tools/build_acts_maps.py && python3 tools/check_maps.py

Same format as tools/build_story_maps.py. Acts maps are wide maps ("world": true) on the detailed
Mediterranean coast in data/maps/base/sea-med.json ("sea": "sea-med", built by tools/build_detail_sea.py).
Routes are given as a few waypoints and drawn through them as smooth curves (smooth() below), so sailing
lines bend like a ship's course instead of turning at sharp corners. The script checks that every sea leg
stays on water and every land leg on land, and stops if one does not.
Coordinates are OpenBible.info's where it has the site (data/maps/places/ACT.json), otherwise standard
identifications (noted in the place note). Edit here and run again.
"""
import json
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MAPS = os.path.join(ROOT, 'data', 'maps')


def named(name, ll, label, site, note, ob=None):
    d = {'name': name, 'll': ll, 'label': label, 'site': site, 'note': note}
    if ob:
        d['ob'] = ob
    return d


def smooth(pts, steps=10):
    """Centripetal Catmull-Rom curve through the waypoints: no sharp corners, and no loops on uneven spacing."""
    ext = [[2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]]] + pts + [[2 * pts[-1][0] - pts[-2][0], 2 * pts[-1][1] - pts[-2][1]]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]

        def tj(ti, a, b):
            return ti + max(((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.25, 1e-9)
        t0 = 0.0
        t1 = tj(t0, p0, p1)
        t2 = tj(t1, p1, p2)
        t3 = tj(t2, p2, p3)
        for k in range(steps):
            t = t1 + (t2 - t1) * k / steps
            pt = []
            for j in (0, 1):
                a1 = (t1 - t) / (t1 - t0) * p0[j] + (t - t0) / (t1 - t0) * p1[j]
                a2 = (t2 - t) / (t2 - t1) * p1[j] + (t - t1) / (t2 - t1) * p2[j]
                a3 = (t3 - t) / (t3 - t2) * p2[j] + (t - t2) / (t3 - t2) * p3[j]
                b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
                b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
                pt.append(round((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2, 4))
            out.append(pt)
    out.append(pts[-1])
    return out


def mv(n, side, vv, text, way, at=0.5, dash=None, w=None, sea=False):
    d = {'n': n, 'side': side, 'vv': vv, 'at': at, 'text': text, 'coords': smooth(way)}
    if dash:
        d['dash'] = dash
    if w:
        d['w'] = w
    d['_sea'] = sea                     # for the water/land check only; removed before writing
    d['_way'] = way
    return d


BOAT = [1.4, 1.1]          # dashed: by ship (as in the other maps)
P = {  # OpenBible.info sites (data/maps/places/ACT.json)
    'Corinth': [22.87874, 37.90579], 'Cenchreae': [22.99682, 37.88434], 'Athens': [23.72674, 37.97185],
    'Ephesus': [27.3407, 37.93912], 'Caesarea': [34.89167, 32.5], 'Jerusalem': [35.23417, 31.77667],
    'Antioch': [36.17174, 36.22669], 'Antipatris': [34.9305, 32.1055],
    'Berea': [22.2, 40.51833], 'Thessalonica': [22.94577, 40.63777], 'Amphipolis': [23.84721, 40.82016],
    'Philippi': [24.28458, 41.01207], 'Neapolis': [24.415, 40.935], 'Troas': [26.15861, 39.75194],
    'Assos': [26.33667, 39.49056], 'Mitylene': [26.54705, 39.11048], 'Miletus': [27.27556, 37.53111],
    'Rhodes': [28.2109, 36.4402], 'Patara': [29.31417, 36.26028], 'Tyre': [35.19611, 33.27083],
    'Ptolemais': [35.0692, 32.9214],
    # not in OpenBible's Acts layer (islands): the harbour towns, standard identifications
    'Chios': [26.137, 38.371], 'Samos': [26.94, 37.69], 'Cos': [27.288, 36.893],
}
SOURCES = ('Scripture: Berean Standard Bible (public domain). Places: OpenBible.info Bible Geocoding Data (CC BY 4.0) and standard '
           'identifications, as noted for each place. Coastline: Natural Earth 1:10m; rivers: Natural Earth (public domain); '
           'Sea of Galilee shoreline © OpenStreetMap contributors; ancient Dead Sea outline from OpenBible.info (CC BY 4.0). '
           'Terrain: Terrain Tiles on AWS Open Data (Mapzen). Street map © OpenStreetMap contributors. Imagery © Esri. '
           'Routes are approximate: sea routes follow the usual coasting course between harbours. Map engine: MapLibre GL.')
# Roman provinces and lands of Paul's journeys (labels; tappable where the text names them)
REGIONS = [
    {'n': 'Achaia', 'll': [22.15, 37.4], 'r': 1, 'note': 'The Roman province of southern Greece, governed from Corinth by a proconsul: Gallio in Paul\'s time (18:12).'},
    {'n': 'Macedonia', 'll': [22.6, 40.4], 'r': 1, 'note': 'The Roman province of northern Greece, with Philippi, Thessalonica and Berea (16:9–17:14).'},
    {'n': 'Asia', 'll': [28.6, 38.75], 'r': 1, 'note': 'The Roman province of western Asia Minor, governed from Ephesus: the land of the seven assemblies of Revelation 2–3.'},
    {'n': 'Galatia', 'll': [32.4, 39.3], 'r': 1, 'note': 'The large Roman province of central Asia Minor. After Antioch, Paul goes "throughout the region of Galatia and Phrygia" (18:23).'},
    {'n': 'Phrygia', 'll': [30.4, 38.3], 'r': 2, 'note': 'An old region of inland Asia Minor, divided between the provinces of Asia and Galatia.'},
    {'n': 'Lycia', 'll': [29.7, 36.65], 'r': 2, 'note': 'The mountainous south-west coast of Asia Minor, with the harbours of Patara and Myra (21:1; 27:5).'},
    {'n': 'Pamphylia', 'll': [31.0, 37.05], 'r': 2, 'note': 'The coastal plain around Perga and Attalia (13:13; 14:24–25).'},
    {'n': 'Cilicia', 'll': [34.6, 37.25], 'r': 1, 'note': 'The south-east corner of Asia Minor, Paul\'s home region: Tarsus was its chief city (21:39).'},
    {'n': 'Syria', 'll': [36.65, 34.15], 'r': 1, 'note': 'The great Roman province of the eastern Mediterranean, governed from Antioch. "He sailed for Syria" (18:18): his goal was the land of Israel and then Antioch, his sending base.'},
    {'n': 'Cyprus', 'll': [33.2, 35.08], 'r': 2, 'note': 'Barnabas\'s home island, where Paul and Barnabas began their first journey (13:4–12).'},
    {'n': 'Judea', 'll': [34.95, 31.05], 'r': 1, 'note': 'The land around Jerusalem, then under Roman procurators (Felix from about AD 52).'},
    {'n': 'Egypt', 'll': [30.8, 30.2], 'r': 2},
]
WATER = [{'n': 'The Great Sea', 's': '(Mediterranean)', 'll': [28.4, 34.2]}, {'n': 'Aegean Sea', 's': '', 'll': [25.0, 38.75]}]

MAPS_OUT = []

# ─────────────────────────── Acts 18:18–22, Paul returns to Antioch ───────────────────────────
MAPS_OUT.append({
    'id': 'act-18-return', 'title': 'Paul Returns to Jerusalem and Antioch', 'ref': 'Acts 18:18–22',
    'anchor': {'book': 'ACT', 'c': 18, 'v': 18}, 'range': [18, 22],
    'world': True, 'sea': 'sea-med', 'siteLabel': 'Site', 'placesName': 'Acts',
    'bounds': [[21.7, 31.1], [37.3, 38.5]], 'regionZoom': 5.6,
    'regions': REGIONS, 'waterNames': WATER,
    'links': ['Corinth', 'Cenchrea', 'Syria', 'Ephesus', 'Caesarea', 'Jerusalem', 'Antioch'],
    'named': [
        named('Corinth', P['Corinth'], 'above', 'Ancient Corinth, below Acrocorinth',
              'Capital of the province of Achaia, on the isthmus between two seas. Paul stayed here "a year and a half" (18:11). An inscription from Delphi naming Gallio as proconsul dates his year to about AD 51–52, one of the firmest dates in Paul\'s life.', 'a6f437a/corinth'),
        named('Cenchrea', P['Cenchreae'], 'below', 'Kechries, on the Saronic Gulf',
              'Corinth\'s eastern harbour, facing Asia; its sunken harbour works can still be seen. Here Paul had his head shaved "to keep a vow he had made" (18:18), a Jewish vow like the Nazirite vow of Numbers 6, and later he paid for others\' vows in the Temple (21:23–26). Phoebe served the assembly at Cenchrea (Romans 16:1).', 'aa31dd3/cenchreae'),
        named('Ephesus', P['Ephesus'], 'right', 'Ruins near Selçuk, Turkey',
              'Capital of the province of Asia and one of the great cities of the empire, with the temple of Artemis. Paul leaves Priscilla and Aquila here, reasons in the synagogue, and promises to return "if God is willing" (18:21), which he does (19:1). The harbour has since silted up: the ruins now lie several kilometres from the sea.', 'a5feb15/ephesus'),
        named('Caesarea', P['Caesarea'], 'left', 'Caesarea Maritima, Israel',
              'Herod the Great\'s port city, with an artificial harbour built out into the open sea, and the seat of the Roman governors of Judea. Paul lands here (18:22); later he is held here for two years (23:33–26:32).', 'a58735e/caesarea'),
        named('Jerusalem', P['Jerusalem'], 'below', 'Jerusalem',
              '"He went up and greeted the church": one goes "up" to Jerusalem, and the BSB supplies "at Jerusalem," as most commentators read it. Many manuscripts add to 18:21 Paul\'s words "I must by all means keep this coming feast in Jerusalem" (as in the KJV).', 'a15257a/jerusalem'),
        named('Antioch', P['Antioch'], 'left', 'Antakya, Turkey',
              'Antioch on the Orontes, capital of Syria, where the disciples were first called Christians (11:26). The assembly here sent Paul out (13:1–3), and he returns here at the end of each journey (14:26; 18:22).', 'ae41ab4/antioch-1'),
    ],
    'moves': [
        mv(1, 'israel', '18:18', 'From Corinth to its port of Cenchrea, where Paul has his head shaved for a vow',
           [P['Corinth'], [22.94, 37.894], P['Cenchreae']], at=0.5),
        mv(2, 'israel', '18:18–19', 'He sails for Syria with Priscilla and Aquila, and lands at Ephesus',
           [P['Cenchreae'], [23.10, 37.88], [23.32, 37.81], [23.62, 37.77], [23.90, 37.64], [24.12, 37.54], [24.40, 37.51], [24.65, 37.47], [25.05, 37.25], [25.45, 37.30],
            [25.80, 37.48], [26.05, 37.76], [26.45, 37.86], [26.80, 37.91], [27.12, 37.92], P['Ephesus']], at=0.5, dash=BOAT, sea=True),
        mv(3, 'israel', '18:21–22', 'He sets sail from Ephesus and lands at Caesarea',
           [P['Ephesus'], [27.15, 37.90], [27.12, 37.80], [27.10, 37.725], [27.05, 37.699], [26.99, 37.692], [26.96, 37.66],
            [27.00, 37.55], [27.07, 37.42], [27.14, 37.32], [27.16, 37.16], [27.18, 37.00], [27.28, 36.94], [27.40, 36.90], [27.40, 36.80],
            [27.32, 36.70], [27.42, 36.62], [27.75, 36.53], [28.05, 36.52], [28.35, 36.50], [28.65, 36.33], [29.80, 35.75],
            [31.40, 35.00], [32.80, 34.35], [33.60, 34.05], [34.40, 33.20], P['Caesarea']], at=0.55, dash=BOAT, sea=True),
        mv(4, 'israel', '18:22', 'He goes up to Jerusalem and greets the assembly',
           [P['Caesarea'], [34.95, 32.30], P['Antipatris'], [35.00, 31.95], [35.13, 31.88], P['Jerusalem']], at=0.5),
        mv(5, 'other', '18:22', 'Then he goes down to Antioch',
           [P['Jerusalem'], [35.27, 32.20], [35.40, 32.95], [35.40, 33.45], [35.70, 33.95], [36.05, 34.55], [36.02, 35.10],
            [36.05, 35.70], P['Antioch']], at=0.6, dash=[2, 1.4]),
    ],
    'symbols': [],
    'notes': [
        {'h': 'The end of the second journey', 'p': [
            'After a year and a half in Corinth, Paul heads home by sea: across the Aegean to Ephesus, then the long voyage east past Rhodes and south of Cyprus to Caesarea, about 1,450 km in all. '
            'Ships kept close to the islands and headlands where they could, and sailed mainly between spring and early autumn.']},
        {'h': 'Up to Jerusalem', 'p': [
            'Luke tells the visit in a few words, but "went up" is the language of pilgrimage. Paul the Jew keeps a vow, hurries (in many manuscripts) to a feast, and greets the mother assembly in Jerusalem before going down to Antioch.']},
    ],
    'sources': SOURCES,
})

# ─────────────────────────── Acts 20:1–21:17, Paul's journey to Jerusalem ───────────────────────────
R20 = [dict(r) for r in REGIONS] + [
    {'n': 'Phoenicia', 'll': [35.62, 33.62], 'r': 2, 'note': 'The coastland of Tyre and Sidon, north of Israel, then part of the province of Syria. At Patara Paul finds "a ship crossing over to Phoenicia" (21:2).'},
]
for r in R20:
    if r['n'] == 'Achaia':
        r['note'] = 'The Roman province of southern Greece, governed from Corinth. Luke calls it simply "Greece" (20:2), the only time the name appears in the New Testament.'
MAPS_OUT.append({
    'id': 'act-20-jerusalem', 'title': 'Paul’s Journey to Jerusalem', 'ref': 'Acts 20:1–21:17',
    'anchor': {'book': 'ACT', 'c': 20, 'v': 1}, 'range': [1, 38],
    'also': [{'c': 21, 'v': 1, 'range': [1, 17],
              'links': ['Cos', 'Rhodes', 'Patara', 'Phoenicia', 'Cyprus', 'Syria', 'Tyre', 'Ptolemais', 'Caesarea', 'Judea', 'Jerusalem', 'Asia', 'Cilicia']}],
    'world': True, 'sea': 'sea-med', 'siteLabel': 'Site', 'placesName': 'Acts',
    'bounds': [[21.6, 31.4], [36.4, 41.3]], 'regionZoom': 5.6,
    'regions': R20, 'waterNames': WATER,
    'links': ['Macedonia', 'Greece', 'Syria', 'Berea', 'Thessalonica', 'Asia', 'Troas', 'Philippi', 'Assos', 'Mitylene',
              'Chios', 'Samos', 'Miletus', 'Ephesus', 'Jerusalem'],
    'aliases': {'Greece': 'Achaia'},
    'named': [
        named('Corinth', P['Corinth'], 'left', 'Ancient Corinth, below Acrocorinth',
              'Paul spends "three months" in Greece (20:3), most likely the winter of AD 56–57 in Corinth, where he writes his letter to the Romans (Romans 15:25–26; 16:1, 23). As he is about to sail for Syria, a plot against him is uncovered, so he goes the long way round, overland through Macedonia.', 'a6f437a/corinth'),
        named('Berea', P['Berea'], 'left', 'Veria, Greece',
              'Home of Sopater son of Pyrrhus (20:4), one of the Bereans who "examined the Scriptures every day" (17:11).', 'a62fe31/berea'),
        named('Thessalonica', P['Thessalonica'], 'above', 'Thessaloniki, Greece',
              'Capital of Macedonia, on the Via Egnatia. Aristarchus and Secundus come from here (20:4); Aristarchus stays with Paul all the way to Rome (27:2).', 'afa9d8e/thessalonica'),
        named('Philippi', P['Philippi'], 'above', 'Ruins near Krinides, Greece',
              'A Roman colony on the Via Egnatia, and the first assembly Paul founded in Europe (16:12–40). Here Luke rejoins him ("we", 20:5–6), and they keep the Feast of Unleavened Bread before sailing.', 'a49e1d0/philippi'),
        named('Neapolis', P['Neapolis'], 'right', 'Kavala, Greece',
              'Philippi’s harbour, about 15 km away, where Paul first set foot in Europe (16:11). "We sailed from Philippi" (20:6) means from here.', 'a6a7150/neapolis'),
        named('Troas', P['Troas'], 'right', 'Alexandria Troas, Turkey',
              'A Roman colony and port near ancient Troy. The crossing takes five days this time, against the two of 16:11. On the first day of the week the believers gather to break bread, and Eutychus, who falls from a third-storey window during Paul’s long talk, is raised (20:7–12).', 'a91c509/troas'),
        named('Assos', P['Assos'], 'right', 'Behramkale, Turkey',
              'A harbour town below a hill crowned by a temple of Athena. Paul walks the 30 km or so from Troas while the ship sails round Cape Lectum, and comes aboard here (20:13–14).', 'a0a2ca7/assos'),
        named('Mitylene', P['Mitylene'], 'right', 'Mytilene, Lesbos',
              'The chief city of the island of Lesbos, with a good harbour, where the ship puts in for the night (20:14).', 'a33910d/mitylene'),
        named('Chios', P['Chios'], 'left', 'Chios town, on the island of Chios',
              'A large island off the coast of Asia. The ship lies "opposite Chios" for the night (20:15), probably in the strait between the island and the mainland.'),
        named('Samos', P['Samos'], 'left', 'Pythagoreio, Samos',
              'An island just off the coast of Asia. Many manuscripts add to 20:15 that the ship "stayed at Trogyllium" (as in the KJV), the cape on the mainland across the narrow strait.'),
        named('Ephesus', P['Ephesus'], 'right', 'Ruins near Selçuk, Turkey',
              'Paul has spent about three years here (20:31). He sails past it to avoid delay (20:16), and sends for the elders of the assembly to come to him at Miletus (20:17).', 'a5feb15/ephesus'),
        named('Miletus', P['Miletus'], 'right', 'Ruins near Balıköy, Turkey',
              'An old Greek city about 50 km south of Ephesus, with a great theatre facing its harbour. Here Paul gives the Ephesian elders his farewell charge, the one speech in Acts that Paul gives to believers (20:18–35), and they kneel and pray on the shore. The Maeander river has since filled in the bay: the ruins now stand inland.', 'a55027d/miletus'),
        named('Cos', P['Cos'], 'left', 'Kos town, on the island of Kos',
              'An island known for its medical school, the home of Hippocrates, and for its Jewish community. The ship sails "directly" here from Miletus in a day (21:1).'),
        named('Rhodes', P['Rhodes'], 'above', 'Rhodes town, on the island of Rhodes',
              'A great harbour city at the northern tip of its island. Its bronze Colossus had stood at the harbour until an earthquake threw it down in about 226 BC (21:1).', 'a4218ee/rhodes-1'),
        named('Patara', P['Patara'], 'below', 'Ruins near Gélemiş, Turkey',
              'A harbour of Lycia, where the coasting ship ends its run. Paul’s party finds a larger ship "crossing over to Phoenicia" (21:2), and takes the open-sea route, about 650 km, straight across past Cyprus.', 'ade301b/patara'),
        named('Tyre', P['Tyre'], 'right', 'Tyre (Sour), Lebanon',
              'The old Phoenician port, where the ship unloads its cargo. Paul stays a week with the disciples; through the Spirit they urge him not to go up to Jerusalem, and whole families kneel to pray with him on the beach (21:3–6).', 'a160272/tyre'),
        named('Ptolemais', P['Ptolemais'], 'left', 'Akko (Acre), Israel',
              'Old Akko, renamed after the Ptolemies of Egypt. The sea voyage ends here, and Paul spends a day with the brothers (21:7).', 'abc2af0/ptolemais'),
        named('Caesarea', P['Caesarea'], 'left', 'Caesarea Maritima, Israel',
              'Paul stays at the home of Philip the evangelist, one of the Seven (6:5; 8:40), whose four daughters prophesy. Agabus comes down from Judea, binds his own hands and feet with Paul’s belt, and warns him what awaits him in Jerusalem (21:8–14).', 'a58735e/caesarea'),
        named('Jerusalem', P['Jerusalem'], 'below', 'Jerusalem',
              'The brothers welcome Paul joyfully. He meets James and the elders, and to show that he himself lives "in obedience to the law" he purifies himself with four men under a vow and pays their expenses in the Temple (21:17–26).', 'a15257a/jerusalem'),
    ],
    'moves': [
        mv(1, 'israel', '20:3', 'A plot is uncovered as Paul is about to sail for Syria, so he goes back overland through Macedonia',
           [P['Corinth'], [22.98, 37.925], [23.10, 37.94], [23.20, 37.99], [23.36, 38.08], [23.32, 38.32], [22.95, 38.55],
            [22.60, 38.72], [22.30, 38.88], [22.38, 39.15], [22.42, 39.45], [22.40, 39.75], [22.30, 40.15], P['Berea'],
            [22.60, 40.72], P['Thessalonica'], [23.30, 40.68], P['Amphipolis'], [24.05, 40.95], P['Philippi'], P['Neapolis']], at=0.35),
        mv(2, 'israel', '20:6', 'After the Feast of Unleavened Bread they sail from Philippi, and reach Troas five days later',
           [P['Neapolis'], [24.47, 40.86], [24.70, 40.84], [24.98, 40.78], [25.30, 40.60], [25.50, 40.30],
            [25.62, 40.05], [25.85, 39.88], [25.98, 39.78], [26.10, 39.74], P['Troas']], at=0.45, dash=BOAT, sea=True),
        mv(3, 'israel', '20:13', 'Paul goes on foot to Assos',
           [P['Troas'], [26.24, 39.66], [26.30, 39.57], P['Assos']], at=0.5),
        mv(4, 'israel', '20:13', 'The others sail round Cape Lectum to Assos',
           [P['Troas'], [26.10, 39.68], [26.04, 39.56], [26.04, 39.47], [26.15, 39.45], [26.25, 39.46], P['Assos']], at=0.55, dash=BOAT, sea=True),
        mv(5, 'israel', '20:14–15', 'From Assos to Mitylene, then past Chios and Samos to Miletus',
           [P['Assos'], [26.42, 39.42], [26.58, 39.26], [26.62, 39.13], P['Mitylene'], [26.65, 39.00], [26.50, 38.85], [26.31, 38.67], [26.335, 38.55],
            [26.30, 38.42], [26.24, 38.31], [26.24, 38.20], [26.38, 38.00], [26.48, 37.80], [26.55, 37.62], [26.75, 37.59], [26.87, 37.615], P['Samos'],
            [27.05, 37.58], [27.17, 37.50], P['Miletus']], at=0.5, dash=BOAT, sea=True),
        mv(6, 'other', '20:17', 'Paul sends to Ephesus, and the elders come to him at Miletus',
           [P['Ephesus'], [27.36, 37.80], [27.38, 37.65], P['Miletus']], at=0.5, dash=[2, 1.4]),
        mv(7, 'israel', '21:1', 'They sail to Cos, the next day to Rhodes, and on to Patara',
           [P['Miletus'], [27.17, 37.49], [27.10, 37.43], [27.14, 37.32], [27.16, 37.16], [27.18, 37.00], P['Cos'], [27.40, 36.90],
            [27.40, 36.80], [27.32, 36.70], [27.42, 36.62], [27.75, 36.53], [28.05, 36.50], P['Rhodes'], [28.40, 36.47],
            [28.80, 36.42], [29.12, 36.30], P['Patara']], at=0.45, dash=BOAT, sea=True),
        mv(8, 'israel', '21:2–3', 'A ship crossing to Phoenicia takes them south of Cyprus to Tyre',
           [P['Patara'], [29.40, 36.10], [30.40, 35.45], [31.80, 34.75], [33.10, 34.25], [34.20, 33.70], [34.85, 33.40], [35.12, 33.29], P['Tyre']], at=0.5, dash=BOAT, sea=True),
        mv(9, 'israel', '21:7', 'From Tyre they finish the voyage at Ptolemais',
           [P['Tyre'], [35.14, 33.20], [35.05, 33.05], [35.03, 32.96], P['Ptolemais']], at=0.5, dash=BOAT, sea=True),
        mv(10, 'israel', '21:8', 'They go on to Caesarea, to the home of Philip the evangelist',
           [P['Ptolemais'], [35.12, 32.86], [35.10, 32.79], [35.00, 32.70], [34.96, 32.62], P['Caesarea']], at=0.5),
        mv(11, 'israel', '21:15–17', 'They go up to Jerusalem, where the brothers welcome them',
           [P['Caesarea'], [34.95, 32.30], P['Antipatris'], [35.00, 31.95], [35.13, 31.88], P['Jerusalem']], at=0.5),
    ],
    'symbols': [],
    'notes': [
        {'h': 'Corinth to Jerusalem', 'p': [
            'Paul ends his third journey with a long road home: overland through Macedonia to Philippi, across to Troas, then down the coast of Asia from island to island, '
            'and from Patara straight across the open sea to Tyre. By land and sea it is some 2,400 km.',
            'The men with him (20:4) come from the assemblies of Macedonia, Galatia and Asia. They are most likely carrying the gift Paul had gathered among the Gentile assemblies '
            '"for the poor among the saints in Jerusalem" (Romans 15:25–27; 1 Corinthians 16:1–4).']},
        {'h': 'From Passover to Shavuot', 'p': [
            'Luke times the journey by the feasts: Paul keeps Unleavened Bread at Philippi (20:6), then hurries to reach Jerusalem "by the day of Pentecost" (20:16), Shavuot, fifty days later. '
            'The days Luke counts (five to Troas, seven there, four to Miletus, and on) bring him to Jerusalem with time to spare.']},
        {'h': 'Bound in the Spirit', 'p': [
            'At every stop the warnings grow: "in town after town" (20:23), at Tyre (21:4), and in Agabus’s acted prophecy at Caesarea (21:11). '
            'Paul goes on anyway: "I am ready not only to be bound, but also to die in Jerusalem for the name of the Lord Jesus" (21:13).']},
    ],
    'sources': SOURCES,
})


# ─────────────────────────── Drafts (unlisted) ───────────────────────────
# Private working copies, opened full screen at map-draft.html?m=<id>. They are written to data/maps/ but never
# listed in index.json, so the reader never shows them and the public map is untouched. Start a draft as a copy
# of a public map, then edit the copy here (title, waypoints, places, notes) without changing the original.
import copy
DRAFTS = []
_d = copy.deepcopy(MAPS_OUT[0])
_d['id'] = 'act-18-draft'
_d['base'] = True          # bare base map for tracing: no labels or key, cities as dots, thin red routes
_d['baseDash'] = [0.01, 2.4]                                      # dotted red line
_d['moves'] = [m for m in _d['moves'] if m['n'] != 5]                 # no leg on to Antioch
DRAFTS.append(_d)
_d = copy.deepcopy(next(m for m in MAPS_OUT if m['id'] == 'act-20-jerusalem'))
_d['id'] = 'act-20-draft'
_d['base'] = True
_d['baseDash'] = [0.01, 2.4]                                      # dotted red line
_d.pop('also', None)
_d['moves'] = [m for m in _d['moves'] if m['n'] != 6]                 # no Ephesus elders leg: Paul's own journey only
_d['named'] = [p for p in _d['named'] if p['name'] != 'Ephesus']      # dots only for cities on the journey
DRAFTS.append(_d)


def check_routes(maps):
    """Every sea leg must stay on water (except where it reaches its harbour) and every land leg on land."""
    from matplotlib.path import Path
    sea = json.load(open(os.path.join(MAPS, 'base', 'sea-med.json'), encoding='utf-8'))['sea']['geometry']['coordinates']
    paths = [[Path(r) for r in poly] for poly in sea]

    def wet(p):
        return any(rs[0].contains_point(p) and not any(h.contains_point(p) for h in rs[1:]) for rs in paths)
    bad = []
    for m in maps:
        for mo in m['moves']:
            pts = mo['coords']
            ends = (pts[0], pts[-1])               # harbours sit on the shore, and Ephesus's has silted up: skip ~9 km at each end
            ends += tuple(w for w in mo['_way'][1:-1] if w in P.values())   # and around towns on the way (Mitylene, Cos, Thessalonica)
            silted = [P['Ephesus'], P['Miletus']]  # their bays have filled in: the ruins now stand inland
            inner = [p for p in pts if min(abs(p[0] - e[0]) + abs(p[1] - e[1]) for e in ends) > (0.09 if mo['_sea'] else 0.04)
                     and not (mo['_sea'] and any(abs(p[0] - e[0]) + abs(p[1] - e[1]) < 0.14 for e in silted if e in (mo['_way'][0], mo['_way'][-1])))]
            for p in inner:
                if wet(p) != mo['_sea']:
                    bad.append('%s move %d: %s at %s' % (m['id'], mo['n'], 'land' if mo['_sea'] else 'water', p))
    return bad


def main():
    if os.environ.get('ACTS_DUMP'):
        json.dump([{'coords': mo['coords'], 'way': mo['_way']} for m in MAPS_OUT for mo in m['moves']], open(os.environ['ACTS_DUMP'], 'w'))
    bad = check_routes(MAPS_OUT + DRAFTS)
    if bad and '--force' not in sys.argv:
        print('\n'.join(bad))
        sys.exit('Routes cross the coast; move the waypoints (or run with --force).')
    idx_path = os.path.join(MAPS, 'index.json')
    idx = json.load(open(idx_path, encoding='utf-8'))
    ours = {m['id'] for m in MAPS_OUT}
    idx['maps'] = [e for e in idx['maps'] if e['id'] not in ours]
    for m in MAPS_OUT:
        for mo in m['moves']:
            mo.pop('_sea', None)
            mo.pop('_way', None)
        with open(os.path.join(MAPS, m['id'] + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(m, fh, ensure_ascii=False, indent=1)
        e = {'id': m['id'], 'title': m['title'], 'ref': m['ref'], 'book': m['anchor']['book'], 'c': m['anchor']['c'], 'v': m['anchor']['v'],
             'links': m['links'], 'range': m['range']}
        for k in ('also', 'aliases', 'except'):
            if m.get(k):
                e[k] = m[k]
        idx['maps'].append(e)
    order = ['GEN', 'EXO', 'JOS', 'JDG', 'MAT', 'MRK', 'LUK', 'JHN', 'ACT']
    for m in DRAFTS:                                  # unlisted: written, never put in index.json
        for mo in m['moves']:
            mo.pop('_sea', None)
            mo.pop('_way', None)
        m['draft'] = True
        with open(os.path.join(MAPS, m['id'] + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(m, fh, ensure_ascii=False, indent=1)
    idx['maps'] = [e for e in idx['maps'] if e['id'] not in {m['id'] for m in DRAFTS}]
    idx['maps'].sort(key=lambda e: (order.index(e['book']) if e['book'] in order else 99, e['c'], e['v']))
    json.dump(idx, open(idx_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('%d maps written, %d unlisted drafts' % (len(MAPS_OUT), len(DRAFTS)))


main()
