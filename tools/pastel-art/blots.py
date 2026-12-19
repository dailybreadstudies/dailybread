"""The pale ink-blot shapes behind the Pastel section pictures: python3 tools/pastel-art/blots.py
One per section; another seed gives another shape. Their colour comes from pastel.css (--p-blot)."""
import numpy as np, os
def closed(p):
    n=len(p); d='M%.1f %.1f'%tuple(p[0])
    for i in range(n):
        a,b,c,e=p[i-1],p[i],p[(i+1)%n],p[(i+2)%n]
        d+='C%.1f %.1f %.1f %.1f %.1f %.1f'%(*(b+(c-a)/6),*(c-(e-b)/6),*c)
    return d+'Z'
def blot(seed,rx=104,ry=72):
    r=np.random.default_rng(seed); t=np.linspace(0,2*np.pi,48,endpoint=False); k=np.ones(48)
    for h,amp in ((2,.05),(3,.06),(4,.045),(5,.035),(7,.022),(9,.014)): k+=amp*r.uniform(.6,1.2)*np.cos(h*t+r.uniform(0,6.28))
    d=closed(np.c_[130+rx*k*np.cos(t),95+ry*k*np.sin(t)])
    for _ in range(3):
        u=r.uniform(0,6.28); q=r.uniform(1.17,1.24); s=r.uniform(2,5.5); v=np.linspace(0,6.283,8,endpoint=False); w=s*(1+r.uniform(-.15,.15,8))
        d+=closed(np.c_[130+rx*q*np.cos(u)+w*np.cos(v)*1.15,95+ry*q*np.sin(u)+w*np.sin(v)])
    return d
SEEDS = dict(today=5, blessings=12, torah=3, prophets=10, writings=11, apostles=7, commentary=8, journal=2)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'img', 'pastel')
# Jerusalem is a wide, low picture, so its blot is long and flat
with open(os.path.join(OUT, 'blot-history.svg'), 'w') as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-45 8 350 175"><path d="%s"/></svg>' % blot(14, 130, 56))
for name, seed in SEEDS.items():
    with open(os.path.join(OUT, 'blot-%s.svg' % name), 'w') as f:
        f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 280 210"><path d="%s"/></svg>' % blot(seed))
