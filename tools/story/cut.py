"""Story pictures, both steps for any painting: python3 cut.py <painting.png> <id> [--mode trace|frame] [--seed N] [--out DIR]
(blot.py + back.py made the first picture, Esther 5:5; this does the same for paintings of any size, and for those painted to the edge.)

  blob   THE DEFAULT (John, 20 Dec 2026: no custom cutting): the whole sheet in one simple ink blot, roughly round for a square sheet
  trace  the outline follows the painting (paint floating on a plain ground). Where the paint runs off the sheet, the sheet's own hand-made edge is used.
  frame  the whole sheet, cut to a large uneven ink blot (full scenes, and portraits on a coloured ground)

  --round   (with trace) one full, rounded shape round the whole painting, for something thin sticking out of it, such as a tall pole

Writes <id>-1400.webp, -2000.webp, -full.webp (only the sizes the painting has) and <id>.json: width, height, src, blot, back, inset
(the fields of an entry in data/story/index.json). Prints how much paint the outline cuts off."""
import argparse, json, os
import cv2, numpy as np
from PIL import Image

ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('id'); ap.add_argument('--mode', default='blob'); ap.add_argument('--round', action='store_true')
ap.add_argument('--seed', type=int, default=9); ap.add_argument('--out', default='data/story'); A = ap.parse_args()
im = cv2.imread(A.src); H, W = im.shape[:2]; U = max(W, H) / 3104          # U: size against the first painting
rng = np.random.default_rng(A.seed)
k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * max(1, round(r)) + 1,) * 2)

def smooth(c, n=600, cut=16):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[c, c[:1]], axis=0).T))]; t = np.linspace(0, d[-1], n, endpoint=False)
    z = np.interp(t, d, np.r_[c[:, 0], c[0, 0]]) + 1j * np.interp(t, d, np.r_[c[:, 1], c[0, 1]])
    z = np.fft.ifft(np.fft.fft(z) * np.exp(-(np.fft.fftfreq(n, 1 / n) / cut) ** 2)); return np.c_[z.real, z.imag]

def sheet():      # a large uneven blot that fills the sheet: a rounded rectangle whose edge wanders inwards
    th = np.linspace(0, 2 * np.pi, 900, endpoint=False); p = 2.4 if A.mode == 'blob' and max(W, H) / min(W, H) < 1.3 else 5.0
    r = (np.abs(np.cos(th)) ** p + np.abs(np.sin(th)) ** p) ** (-1 / p)
    w = sum(a * rng.uniform(.6, 1.1) * np.cos(h * th + rng.uniform(0, 6.28)) for h, a in ((2, .3), (3, .5), (5, .6), (7, .45), (9, .3), (12, .16)))
    w = (w - w.min()) / (w.max() - w.min()); r = r * (1 - (.03 if p < 3 else .052) * w)
    c = np.c_[W / 2 + r * np.cos(th) * W / 2, H / 2 + r * np.sin(th) * H / 2]
    lo, hi = c.min(0), c.max(0); m = 3 * U
    return (c - lo) / (hi - lo) * [W - 2 * m, H - 2 * m] + m

P = round(110 * U); S = sheet() + P
pad = cv2.copyMakeBorder(im, P, P, P, P, cv2.BORDER_REPLICATE); PH, PW = pad.shape[:2]
sm = np.zeros((PH, PW), np.uint8); cv2.fillPoly(sm, [np.round(S).astype(np.int32)], 1)
keep = None
if A.mode in ('frame', 'blob'):
    c = S; clean = pad; keep = sm.copy()
else:
    edge = np.concatenate([im[:max(4, round(60 * U))].reshape(-1, 3), im[-max(4, round(40 * U)):].reshape(-1, 3)]); bg = np.median(edge, 0)
    # the paper: the commonest colour along the border
    q = (edge // 6).astype(np.int32); key = q[:, 0] * 4096 + q[:, 1] * 64 + q[:, 2]; v, n = np.unique(key, return_counts=True); bg = np.median(edge[key == v[n.argmax()]], 0)
    full = np.full_like(pad, 0); full[:] = np.round(bg); full[P:P + H, P:P + W] = im
    m = (np.abs(full.astype(np.int16) - np.round(bg).astype(np.int16)).max(2) > 22).astype(np.uint8)
    cov = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 9 * U)
    n, l, s, _ = cv2.connectedComponentsWithStats((cov > .42).astype(np.uint8))
    big = np.r_[False, s[1:, 4] > 6000 * U * U]; keep = big[l].astype(np.uint8)
    a = cv2.GaussianBlur(cv2.dilate(keep, k(7 * U)).astype(np.float32), (0, 0), 3 * U)[..., None]
    clean = (full * a + bg * (1 - a)).astype(np.uint8)
    sc = 8 * U; sz = (round(PW / sc), round(PH / sc))
    small = cv2.copyMakeBorder(cv2.resize(keep, sz, interpolation=cv2.INTER_AREA), 60, 60, 60, 60, cv2.BORDER_CONSTANT, value=0)
    b = cv2.dilate(cv2.morphologyEx(small, cv2.MORPH_CLOSE, k(46)), k(4))
    if A.round:      # one full shape round everything, for paintings with something thin sticking out (a pole)
        pts = cv2.findNonZero(cv2.dilate(small, k(9))); b = np.zeros_like(b); cv2.fillPoly(b, [cv2.convexHull(pts)], 1)
    b = cv2.dilate((cv2.GaussianBlur(b.astype(np.float32), (0, 0), 8) > .42).astype(np.uint8), k(1))
    c = max(cv2.findContours(b, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)[:, 0, :].astype(float)
    c = (c - 60 + .5) * sc
    touch = [m[P:P + H, P:P + 4].mean(), m[P:P + H, P + W - 4:P + W].mean(), m[P:P + 4, P:P + W].mean(), m[P + H - 4:P + H, P:P + W].mean()]
    if max(touch) > .04:         # paint runs off the sheet somewhere: keep inside the sheet's own edge
        t = np.zeros((PH, PW), np.uint8); cv2.fillPoly(t, [np.round(c).astype(np.int32)], 1); t &= sm
        t = cv2.morphologyEx(t, cv2.MORPH_OPEN, k(40 * U)) if U < .6 else cv2.resize(cv2.morphologyEx(cv2.resize(t, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), cv2.MORPH_OPEN, k(10 * U)), (PW, PH), interpolation=cv2.INTER_NEAREST)
        c = max(cv2.findContours(t, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)[:, 0, :].astype(float)
c = smooth(c, cut=16 if A.mode == 'trace' else 40)
lo, hi = (0, 0), (PW, PH)
if A.mode in ('frame', 'blob') or (A.mode == 'trace' and max(touch) > .04): lo, hi = (P, P), (P + W, P + H)
x0, y0 = np.maximum(np.floor(c.min(0)), lo).astype(int); x1, y1 = np.minimum(np.ceil(c.max(0)), hi).astype(int)
c = np.clip(c, [x0, y0], [x1, y1]); rect = clean[y0:y1, x0:x1]; h, w = rect.shape[:2]

def path(p):
    n = len(p); d = 'M%.4f %.4f' % tuple(p[0])
    for i in range(n):
        a, b, cc, e = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]
        d += 'C%.4f %.4f %.4f %.4f %.4f %.4f' % (*(b + (cc - a) / 6), *(cc - (e - b) / 6), *cc)
    return d + 'Z'
front = c - [x0, y0]; mk = np.zeros((h, w), np.uint8); cv2.fillPoly(mk, [np.round(front).astype(np.int32)], 1)
kp = keep[y0:y1, x0:x1]; lost = 100 * ((kp > 0) & (mk == 0)).sum() / max(1, keep[P:P + H, P:P + W].sum())

# the paler blot behind: the outline pushed outwards by a changing amount, a touch lower and to the left
N = 400; Q = smooth(front, N, 30); T = np.gradient(Q, axis=0); T /= np.hypot(*T.T)[:, None]; nm = np.c_[T[:, 1], -T[:, 0]]
if np.mean(np.sum((Q - Q.mean(0)) * nm, axis=1)) < 0: nm = -nm
V = max(w, h) / 3005; th = np.linspace(0, 2 * np.pi, N, endpoint=False); g = np.ones(N)
for f, amp in ((2, .55), (3, .5), (4, .4), (5, .3), (6, .2)): g += amp * rng.uniform(.5, 1.1) * np.cos(f * th + rng.uniform(0, 6.28))
B = smooth(Q + nm * (np.clip(g, .35, 2.6) * 52 * V)[:, None] + np.array([-10, 22]) * V, N, 14); mn, mx = B.min(0), B.max(0)
ins = dict(l=-mn[0] / w * 100, t=-mn[1] / h * 100, r=(mx[0] - w) / w * 100, b=(mx[1] - h) / h * 100)

os.makedirs(A.out, exist_ok=True); img = Image.fromarray(cv2.cvtColor(rect, cv2.COLOR_BGR2RGB)); src = {}
for X, q in ((1400, 82), (2000, 84)):
    if w > X * 1.08: img.resize((X, round(X * h / w)), Image.LANCZOS).save('%s/%s-%d.webp' % (A.out, A.id, X), quality=q, method=5); src[str(X)] = 'data/story/%s-%d.webp' % (A.id, X)
img.save('%s/%s-full.webp' % (A.out, A.id), quality=86, method=5); src[str(w)] = 'data/story/%s-full.webp' % A.id
json.dump(dict(width=w, height=h, src=src, blot=path(front[::10] / [w, h]), back=path((B[::8] - mn) / (mx - mn)), inset={a: round(v, 3) for a, v in ins.items()}), open('%s/%s.json' % (A.out, A.id), 'w'))
print('%-18s %s %dx%d ratio %.2f  paint cut off %.1f%%  inset %s' % (A.id, A.mode, w, h, w / h, lost, {a: round(v, 1) for a, v in ins.items()}))
