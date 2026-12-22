"""Find the Svenska 1917 spellings of the family-tree names, by aligning each person's verses with the 1917 text."""
# Source: the public-domain Svenska 1917 text from github.com/nehemiaharchives/bbl (resources/bbltexts/sven); set SV below to its folder.
# Writes a review list; the checked forms go into "textForms" in data/trees/i18n/sv.json (wrong matches dropped by hand).
import json, glob, re, sys, difflib, unicodedata, collections
SV = '/home/claude/nehemiaharchives/bbl/resources/bbltexts/sven'
BOOKNO = {'GEN':1,'EXO':2,'RUT':8,'1SA':9,'1CH':13,'MAT':40,'LUK':42}
TR = 'data/trees'
sv = json.load(open(TR + '/i18n/sv.json'))
def chap(b, c):
    out = {}
    try:
        for line in open(f'{SV}/sven.{BOOKNO[b]}.{c}.txt', encoding='utf-8'):
            m = re.match(r'(\d+) (.*)', line.strip())
            if m:
                t = re.sub(r'(\d )?(\d )?[1-5]? ?[A-ZÅÄÖ][a-zåäö]+\. \d+,\d+.*$', '', m.group(2))  # cross references at the end
                out[int(m.group(1))] = t
    except FileNotFoundError: pass
    return out
def norm(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    for a, b in [('sch','s'),('sh','s'),('ch','k'),('ph','f'),('th','t'),('kh','k'),('tz','s'),('z','s'),('c','k'),('q','k'),('y','j'),('w','v'),('x','ks'),("'",''),('-','')]:
        s = s.replace(a, b)
    s = re.sub(r'(?<=[^aeiou])h', '', s)
    s = re.sub(r'(.)\1', r'\1', s)
    return s
def sim(a, b): return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()
TOK = re.compile(r"[A-ZÅÄÖ][a-zåäöéü]+(?:-[A-ZÅÄÖa-zåäö][a-zåäöéü]+)*'?")
STOP = set('Och Men Ty Så Han Hon Den Det De Dessa Detta Alla Hans Hennes Deras Hos Av Till Från Med Om Se Ock Ja Nej Då När Efter Sedan Vid Under Var Voro Var Mitt Min Er Hur Hela Ty Och Jag Du Vi I Herren Herrens HERREN Gud Guds Israels Israel Konung'.split())
def toks(text):
    out = []
    for m in TOK.finditer(text):
        w = m.group(0).rstrip("'")
        start = m.start()
        sent = start == 0 or re.search(r'[.:;!?]\s*$', text[:start]) is not None
        if w in STOP: continue
        out.append(w)
    return out
res = {}
report = []
for f in sorted(glob.glob(TR + '/*.json')):
    if f.endswith('index.json'): continue
    t = json.load(open(f))
    book, c0 = t['anchor']['book'], t['anchor']['c']
    cache = {}
    def verse(b, c, v):
        if (b, c) not in cache: cache[(b, c)] = chap(b, c)
        return cache[(b, c)].get(v, '')
    taken = set()
    for q in t['people']:
        taken.add(re.sub(r'\s*\(.*?\)','',sv['names'].get(q['n'], q['n']))); taken.add(re.sub(r'\s*\(.*?\)','',q['n']))
    for p in t['people']:
        names = [x for x in [p['n'], sv['names'].get(p['n']), p.get('tr'), p.get('gr')] + (p.get('forms') or []) if x]
        names = [re.sub(r'\s*\(.*?\)', '', x) for x in names]
        cand = collections.Counter()
        for v in p.get('v') or []:
            v = str(v) if not isinstance(v, int) else f'{c0}:{v}'
            b = book
            if ' ' in v: b, v = v.split(' ')
            if b not in BOOKNO: continue
            c, vn = map(int, v.split(':'))
            near = [(c, vn)] + [(c, vn + d) for d in (-1, 1, -2, 2)]
            if b == '1CH' and c == 6: near += [(6, vn - 15 + d) for d in (0, -1, 1)] + [(5, vn + 26 + d) for d in (0, -1, 1)]
            if b == '1CH' and c == 5: pass
            best = None
            for (cc, vv) in near:
                for w in toks(verse(b, cc, vv)):
                    base = w[:-1] if w.endswith('s') and len(w) > 3 else w
                    for form in {w, base}:
                        s = max(sim(n, form) for n in names)
                        if best is None or s > best[0]: best = (s, form, (cc, vv))
            if best and best[0] >= 0.6: cand[best[1]] += 1
        known = {sv['names'].get(p['n'], p['n'])}
        for form, k in cand.most_common():
            if form in known or form in taken: continue
            res.setdefault(p['n'], collections.Counter())[form] += k
            report.append((t['id'], p['id'], p['n'], sv['names'].get(p['n'], p['n']), form, k))
for r in report: print(*r, sep='\t')
json.dump({k: [f for f, _ in v.most_common()] for k, v in sorted(res.items())}, open('/home/claude/work/forms1917.json', 'w'), ensure_ascii=False, indent=1)
