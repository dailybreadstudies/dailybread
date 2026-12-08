#!/usr/bin/env python3
"""Words in each section of the Bible commentaries, for the "Bible Commentaries" shelf on Progress (assets/tracks.js).

    python3 tools/build_comm_sizes.py

Reads data/comm/henry/<BOOK>.json (Matthew Henry, every book) and data/comm/ryle/<BOOK>.json (J. C. Ryle, the Gospels),
writes data/comm/sizes.json: { "henry": { "GEN": { "1.1": 412, ... } }, "ryle": { "MAT": { ... } } }.
A section's key is "<chapter>.<first verse>", the same as the "Studied" marks (henry:GEN.1.1). Run after build_commentaries.py.
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def words(paras):
    return sum(len(re.sub(r'<[^>]+>', ' ', p).split()) for p in paras)


out = {'henry': {}, 'ryle': {}}
for f in sorted(glob.glob(os.path.join(ROOT, 'data/comm/henry/*.json'))):
    d = json.load(open(f, encoding='utf-8'))
    book = os.path.basename(f)[:-5]
    out['henry'][book] = {'%s.%s' % (c, s['v'][0]): words(s['p']) for c, ch in d['chapters'].items() for s in ch['s']}
for f in sorted(glob.glob(os.path.join(ROOT, 'data/comm/ryle/*.json'))):
    d = json.load(open(f, encoding='utf-8'))
    book = os.path.basename(f)[:-5]
    out['ryle'][book] = {'%s.%s' % (s['c'], s['v'][0]): words(s['p']) for s in d['sections']}
with open(os.path.join(ROOT, 'data/comm/sizes.json'), 'w', encoding='utf-8') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('henry %d books, ryle %d books' % (len(out['henry']), len(out['ryle'])))
