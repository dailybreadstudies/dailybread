"""Draws the section icons of Today (fine line, viewBox 0 0 120 120) -> data/section-icons.json {name: path}.
One filled path per icon, used with fill="currentColor", so it follows the theme. Overlaps are cut out of the line work,
never covered, so nothing shows in Dark or Sepia. Needs: pip install shapely svgpathtools fonttools brotli
Run: python3 tools/section-icons/build.py   (then raise V in assets/sections.js)
"""
import math,json,os
from shapely.geometry import Polygon,Point,LineString,box
from shapely.ops import unary_union
from shapely import affinity
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from svgpathtools import parse_path
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))
def pts(d,step=1.1):
    if not isinstance(d,str): return list(d)
    o=[]
    for s in parse_path(d):
        n=max(1,int(s.length()/step)) if s.__class__.__name__!='Line' else max(1,int(s.length()/4))
        for i in range(n+(0)): 
            p=s.point(i/n); o.append((p.real,p.imag))
    p=s.point(1); o.append((p.real,p.imag)); return o
ell=lambda x,y,a,b,r=0: affinity.rotate(affinity.scale(Point(x,y).buffer(1,48),a,b),r)
def earc(x,y,a,b,t0,t1,n=30): return [(x+a*math.cos(math.radians(t0+(t1-t0)*i/n)),y+b*math.sin(math.radians(t0+(t1-t0)*i/n))) for i in range(n+1)]
W,T=1.55,1.0; GAP=1.7
def P(d): return pts(d,.5) if isinstance(d,str) else list(d)
def poly(d): return Polygon(P(d)).buffer(0)
mirp=lambda p:[(120-x,y) for x,y in P(p)]
mir=lambda g: affinity.scale(g,-1,1,origin=(60,0))
class F:
    def __init__(s): s.k=Polygon()
    def l(s,d,w=W,cap=1,join=1,clip=None):
        g=LineString(P(d)).buffer(w/2,16,cap_style=cap,join_style=join)
        if clip is not None: g=g.intersection(clip)
        s.k=s.k.union(g)
    def t(s,d,w=T,**k): s.l(d,w,**k)
    def cut(s,g,gap=0): s.k=s.k.difference((poly(g) if isinstance(g,str) else g).buffer(gap))
    def s(s,g,w=W,gap=0,join=1,solid=True):
        g=poly(g) if isinstance(g,(str,list)) else g
        if solid: s.cut(g,gap)
        for q in (g.geoms if hasattr(g,'geoms') else [g]):
            for r in [q.exterior]+list(q.interiors): s.k=s.k.union(LineString(r.coords).buffer(w/2,16,join_style=join) if join==1 else Polygon(r).buffer(w/2,join_style=2).difference(Polygon(r).buffer(-w/2,join_style=2)))
        return g
    def f(s,g): s.k=s.k.union(poly(g) if isinstance(g,(str,list)) else g)
    def path(s):
        o=[]; g=s.k.simplify(.02)
        fm=lambda v:(lambda z:'0' if z in('-0','0') else z.replace('0.','.',1) if z.startswith(('0.','-0.')) else z)(f'{round(v,2):g}')
        for q in (g.geoms if hasattr(g,'geoms') else [g]):
            if q.area<.03: continue
            for r in [q.exterior]+list(q.interiors):
                c=[(round(x,2),round(y,2)) for x,y in r.coords][:-1]
                if len(c)<3: continue
                z='';px,py=c[0]
                for x,y in c[1:]:
                    a,b=fm(x-px),fm(y-py)
                    if a=='0'==b: continue
                    z+=(a if a[0]=='-' or not z else ' '+a)+(b if b[0]=='-' else ' '+b); px,py=x,y
                o.append(f'M{fm(c[0][0])} {fm(c[0][1])}l{z}z')
        return ''.join(o)
def flame(x,y,h,w): return poly(f"M{x} {y}C{x-w} {y-h*.12} {x-w*.85} {y-h*.5} {x} {y-h}C{x+w*.85} {y-h*.5} {x+w} {y-h*.12} {x} {y}z")
N={}
# TODAY — sunrise over the Judean hills
i=F(); c=(60,55)
i.s(Point(c).buffer(20,64))
for k,a in enumerate(range(-165,-14,15)):
    q=math.radians(a); r1=32 if k%2 else 38; i.t([(60+26*math.cos(q),55+26*math.sin(q)),(60+r1*math.cos(q),55+r1*math.sin(q))],1.15)
back="M9 70C20 61 30 60 41 66C52 72 60 70 72 62C85 54 99 57 111 69"
i.cut(poly(back+"V120H9z"),0); i.l(back)
mid="M9 80C26 71 42 74 56 82C72 91 92 88 111 78"
i.t("M84 59.500C80 66 74 71 66 74.500",1);i.t("M95 60C93 68 88 75 80 80",1)
i.cut(poly(mid+"V120H9z"),0); i.l(mid)
fr="M18 92C34 85 48 88 60 94C74 101 88 100 101 93"
i.l(fr); i.t("M34 101.500C46 99 54 103 64 106C71 108 79 107.500 85 105.500")
for x,y,h in ((24,75.600,23),(32.500,74.800,16)):
    t=poly(f"M{x} {y}C{x-3.800} {y-2} {x-2.800} {y-h*.6} {x} {y-h}C{x+2.800} {y-h*.6} {x+3.800} {y-2} {x} {y}z"); i.s(t,1.3,gap=1.5); i.t([(x,y),(x,y+3.500)],1.2)
N['today']=i
# SPARE — the Temple front (was Today in History until 19 Dec 2026; kept in spare.json)
i=F(); J=dict(join=2)
for k,(a,y) in enumerate([(14,99),(19,94.500),(24,90)]): i.s(box(a,y,120-a,y+4.500),1.3,**J)
i.s(box(30,36,90,90),**J)
for x in (36,45.500,74.500,84): 
    i.t([(x-2,45),(x-2,86)]);i.t([(x+2,45),(x+2,86)]); i.t([(x-3.300,44.500),(x+3.300,44.500)],1.2,cap=3); i.t([(x-3.300,86.500),(x+3.300,86.500)],1.2,cap=3)
i.s(box(52,54,68,90),1.3,**J); i.s(box(55,57.500,65,90),1,**J); i.t([(60,57.500),(60,90)]); i.t([(50,50),(70,50)],1.3,cap=3)
i.s(box(26,31,94,37),**J); i.t([(30,40),(90,40)])
i.s(box(30,25,90,31),1.3,**J)
for k in range(7):
    x=30.6+k*8.6; i.l([(x,25),(x,21.5),(x+1.8,21.5),(x+1.8,18),(x+5.4,18),(x+5.4,21.5),(x+7.2,21.5),(x+7.2,25)],1.15,join=2)
for k in range(0):
    x=30+k*6.750; pass
N['temple']=i
# TODAY IN HISTORY — Jerusalem: the city wall with its gate, flat-roofed and domed houses climbing the hill behind it.
# No minarets, and only small house domes of even size (nothing like the Dome of the Rock).
i=F(); G=1.3
def win(x,y,w=2.6,h=4.6): i.s(poly(f"M{x-w/2} {y+h}V{y+w/2}a{w/2} {w/2} 0 0 1 {w} 0V{y+h}z"),.9)
def flat(x0,x1,y,eave=1.6):
    i.s(box(x0,y,x1,90),1.35,join=2); i.s(box(x0-eave,y-3.2,x1+eave,y),1.25,join=2)
def dome(x0,x1,y,h=.46):
    r=(x1-x0)/2-1.6; i.s(poly([((x0+x1)/2+r*math.cos(math.radians(a)),y-r*2*h*math.sin(math.radians(a))) for a in range(0,181,4)]),1.35)
    i.s(box(x0,y,x1,90),1.35,join=2)
def cyp(x,y,h,w=3.9): i.s(poly(f"M{x} {y}C{x-w*1.1} {y-2} {x-w*.8} {y-h*.6} {x} {y-h}C{x+w*.8} {y-h*.6} {x+w*1.1} {y-2} {x} {y}z"),1.25,gap=1)
# a little wider than the others: x from -12 to 132 (WIDE in assets/sections.js), the gate at x = 60
cyp(.5,84,23); cyp(8.5,84,16.5,3.2); cyp(112.5,84,17,3.2); cyp(120.5,84,23)
flat(50,72,37,1.5); win(56.5,43); win(65.5,43)
dome(72,87,47); win(80.5,52)
flat(34,50,49,1.5); win(40,54.5)
flat(14,28,69,1.5); win(21,73,2.6,3.6)
flat(41,57,66,1.5); win(49,70.5,2.6,4)
dome(57,75,58); win(66,63.500)
flat(75,92,63,1.5); win(80.5,68,2.6,4.2); win(86.8,68,2.6,4.2)
dome(28,41,65.500); win(34.500,69.8,2.6,4.2)
dome(92,106,68.500); win(99,72.5,2.6,3.8)
st=132/31; P0=[(-6,101)]
for k in range(31):
    y=78.5 if k%2==0 else 81; P0+=[(-6+k*st,y),(-6+(k+1)*st,y)]
i.s(Polygon(P0+[(126,101)]),1.35,join=2)
for a,b,y in ((0,8,87),(16,24,91.5),(4,11,95.5),(30,37,87),(84,91,87),(97,105,91.5),(112,120,87),(108,115,95.5)): i.t([(a,y),(b,y)],.9)
i.s(poly("M53 101V92.500a7 7 0 0 1 14 0V101z"),1.4); i.t("M50.300 92.500a9.700 9.700 0 0 1 19.400 0",.9)
i.l([(-10,101),(130,101)],1.5)
i.t("M20 107H100",1.1); i.k=affinity.translate(i.k,0,-7)
N['history']=i
# BLESSINGS — menorah, semicircular branches on a three-footed base
i=F(); cy=38
for R in (42,28,14):
    ring=Point(60,cy).buffer(R+1.700,96).difference(Point(60,cy).buffer(R-1.700,96)).intersection(box(0,cy,120,120)); i.s(ring,1.25)
i.s(box(58.300,cy,61.700,94),1.25)
for y in (cy+14,cy+28,cy+42): i.s(Point(60,y).buffer(3.600,24),1.25)
for s in (-1,1):
    for R in (42,28,14):
        a=math.radians(45); i.s(Point(60+s*R*math.cos(a),cy+R*math.sin(a)).buffer(2.700,24),1.15)
i.s(box(13,cy-3.500,107,cy),1.25,join=2)
for k in range(-3,4):
    x=60+14*k; i.s(flame(x,cy-5.500,15 if k else 18,4),1.25,solid=False)
leg=lambda s:poly([(60+s*(x-60),y) for x,y in P("M60 92C66 93 70 97 72.500 103C73.500 105.500 76 106.500 79 106.500V109.500H73C70.500 109.500 69 107 68 104.500C66 100 63.500 97.500 60 97.500z")])
g=unary_union([leg(1),leg(-1),box(58.300,94,61.700,109.500)]); i.s(g,1.25)
N['blessings']=i
# TORAH
i=F()
sheet=poly("M30 33C45 39 75 39 90 33V87C75 93 45 93 30 87z"); i.s(sheet)
cv=lambda x,y:y+1.900-((x-60)/30)**2*3.300
fnt=TTFont(os.path.join(ROOT,'assets/fonts/shofar/ShofarDemi-Bold.woff')); gs=fnt.getGlyphSet(); sp=SVGPathPen(gs); gs[fnt.getBestCmap()[0x5d1]].draw(sp)
from svgpathtools import parse_path
rings=[]
for sub in parse_path(sp.getCommands()).continuous_subpaths():
    rings.append([(sub.point(t/160).real,-sub.point(t/160).imag) for t in range(160)])
bet=Polygon(rings[0]).buffer(0)
for r in rings[1:]: bet=bet.symmetric_difference(Polygon(r).buffer(0))
x0,y0,x1,y1=bet.bounds; sc=11.500/(y1-y0); bet=affinity.translate(affinity.scale(bet,sc,sc,origin=(x0,y0)),82.200-(x1-x0)*sc-x0,44-y0)
i.f(bet); bw=(x1-x0)*sc
for a,b in ((38,55.500),(64.500,82.200)):
    for k in range(7):
        y=46+k*6; e=b; st=a
        if a>60 and k<2: e=82.200-bw-2.500
        if a<60 and k==6: st=a+8
        i.t([(x,cv(x,y)) for x in [st+(e-st)*u/8 for u in range(9)]],1.1)
for s in (-1,1):
    x=60+s*36
    for q in (1,-1):
        Y=lambda v:60+q*v; b=lambda a,c,d:box(x-a,min(Y(c),Y(d)),x+a,max(Y(c),Y(d)))
        i.s(b(1.700,36,43),1.25); i.s(ell(x,Y(47),2.600,4.200),1.25); i.s(b(3.200,40.500,42.500),1.15); i.s(b(8.500,33,36).buffer(.6,8),1.35)
    i.s(box(x-6,27,x+6,93)); i.t([(x+2.800,30),(x+2.800,90)],.95)
N['scroll-upright']=i
# TORAH — the scroll lying open at an angle (John, 19 Dec 2026; the upright one is kept in spare.json)
i=F(); TH=math.radians(20); dx,dy=math.cos(TH),math.sin(TH); nx,ny=-dy,dx; LEN=60
at=lambda o,a,b=0:(o[0]+dx*a+nx*b,o[1]+dy*a+ny*b)            # a along the roller, b across it
el=lambda o,a,r,k=.42: ell(*at(o,a),r*k,r,math.degrees(TH))
back,front=(42,26),(14,61); rb=7.6; RD=11
# the open parchment, from under the back roller over to the front one, sagging a little
def edge(a,sag=0):
    p,q=at(back,a,2),at(front,a,-2); m=((p[0]+q[0])/2+dx*sag+3,(p[1]+q[1])/2+6.5)
    return [((1-t)**2*p[0]+2*t*(1-t)*m[0]+t*t*q[0],(1-t)**2*p[1]+2*t*(1-t)*m[1]+t*t*q[1]) for t in [k/60 for k in range(61)]]
i.s(Polygon(edge(2.5)+edge(LEN-2.5)[::-1]),1.35)
for k,g in enumerate((27,33,24,31,36,26,32,28,60)):      # g: a gap between words
    e=edge(8.5+k*5.4); z=44 if k<8 else 32
    i.t(e[16:min(g,z)],1.05)
    if g<z: i.t(e[g+3:z+1],1.05)
# the text runs from roller to roller, as in a Torah scroll
def roll(o,ph):         # the rolled parchment, not quite straight
    f=lambda a,sg:at(o,a,sg*rb+.95*math.sin(a/LEN*2*math.pi+ph)*(1-.25*sg))
    side=[f(LEN*k/40,-1) for k in range(41)]; low=[f(LEN*k/40,1) for k in range(41)]
    return unary_union([Polygon(side+low[::-1]).buffer(0),el(o,0,rb),el(o,LEN,rb)])
for o,ph in ((back,0),(front,.5)):
    shaft=lambda a,b,r:Polygon([at(o,a,-r),at(o,b,-r),at(o,b,r),at(o,a,r)])
    i.s(shaft(-11,0,1.1),1.1); i.s(ell(*at(o,-11.5),3,1.9,math.degrees(TH)),1.2)          # far handle
    i.s(unary_union([el(o,0,RD),el(o,-1.8,RD)]).convex_hull,1.3)                           # far disc
    i.s(roll(o,ph),1.5)
    i.t([at(o,a,rb*.35+.95*math.sin(a/LEN*2*math.pi+ph)) for a in [12+k for k in range(34)]],.95)
    i.s(unary_union([el(o,LEN,RD),el(o,LEN+1.8,RD)]).convex_hull,1.3); i.s(el(o,LEN+1.8,RD),1.3)     # near disc and its face
    i.s(el(o,LEN+1.8,RD*.6),.95)
    h=unary_union([shaft(LEN+2.2,LEN+11,1.25),ell(*at(o,LEN+12.5),3.4,2.1,math.degrees(TH)),el(o,LEN+2.2,1.25)]).buffer(.6).buffer(-.6)
    i.s(h,1.2)
i.k=affinity.rotate(i.k,13,origin=(60,60))      # 13 degrees further clockwise (John)
x0,y0,x1,y1=i.k.bounds; f=min(108/max(x1-x0,y1-y0),1.12); i.k=affinity.translate(affinity.scale(i.k,f,f,origin=((x0+x1)/2,(y0+y1)/2)),60-(x0+x1)/2,60-(y0+y1)/2)
N['torah']=i
# PROPHETS — shofar
i=F()
cen=P("M20 80C40 84 62 84 78 71C90 61 95 48 94 30"); L=LineString(cen); n=160; cen=[L.interpolate(k/n,normalized=True).coords[0] for k in range(n+1)]
hw=lambda t:2.500+11*t**1.35
nor=[]
for k in range(n+1):
    a,b=cen[max(0,k-2)],cen[min(n,k+2)]; l=math.hypot(b[0]-a[0],b[1]-a[1]); nor.append((-(b[1]-a[1])/l,(b[0]-a[0])/l))
at=lambda u,k:(cen[k][0]+nor[k][0]*hw(k/n)*u,cen[k][1]+nor[k][1]*hw(k/n)*u)
i.s([at(1,k) for k in range(n+1)]+[at(-1,k) for k in range(n,-1,-1)])
i.t([at(.42,k) for k in range(34,n-3)]); i.t([at(-.2,k) for k in range(78,n-3)])
for k in (112,122,132): i.t([at(-1,k),at(-.8,k+2),at(-.6,k+3),at(-.42,k+3)] if 0 else P('M{} {}Q{} {} {} {}'.format(*at(-1,k),*at(-.7,k+4),*at(-.4,k+4))))
e=ell(*cen[-1],13.500,4.600,math.degrees(math.atan2(nor[n][1],nor[n][0]))+180); i.s(e); i.s(affinity.scale(e,.74,.62),1)
ang=math.degrees(math.atan2(nor[0][1],nor[0][0])); i.s(ell(*cen[0],4,1.900,ang),1.3)
i.k=affinity.scale(affinity.translate(i.k,-3.500,4),1.06,1.06,origin=(60,60))
N['shofar-plain']=i
# PROPHETS — the classical ram's horn, shaped as John showed it (19 Dec 2026; the plainer first one is kept in spare.json):
# a blunt rounded tip (no mouthpiece), a deep uneven belly, a sharp turn up into a wide slanted bell, a crease along the top
i=F()
top="C22.500 44.200 33 57 50 58.500C65 59.800 74.500 51 77 35.500"       # tip -> the bell's near corner
under="C105 52 84 85 56 85C35 85 24 66 9.800 51.500"                 # the bell's far corner -> tip
i.s(poly("M14 43"+top+"L110.500 29"+under+"C5.800 47.300 8 42.200 14 43z"),1.5)
i.s(poly("M77 35.500C80 27.500 95 20.500 106 21.800C111.500 22.500 113 26 110.500 29C105 35.800 87 42.500 77 35.500z"),1.5)      # the bell
i.t("M83.500 33.200C88 28.500 98 25.200 105.500 26",1)                  # the far wall inside it
i.t("M81.500 39.200C79 54 68 66 51 65.300C40 64.800 32 58 24.500 52",1.1)     # the crease
out=LineString(P("M110.500 29"+under)); inn=LineString(P("M81.500 39.200C79 54 68 66 51 65.300C40 64.800 32 58 24.500 52"))
for u,v,f in ((.095,.07,.46),(.18,.16,.54),(.27,.27,.5),(.365,.385,.6),(.465,.51,.52),(.57,.645,.6)):     # growth rings on the belly
    a=out.interpolate(u,normalized=True).coords[0]; b=inn.interpolate(v,normalized=True).coords[0]
    b=(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f); m=((a[0]+b[0])/2,(a[1]+b[1])/2); dx_,dy_=b[0]-a[0],b[1]-a[1]
    i.t(P(f"M{a[0]} {a[1]}Q{m[0]+dy_*.16} {m[1]-dx_*.16} {b[0]} {b[1]}"),.95)
x0,y0,x1,y1=i.k.bounds; f=min(106/(x1-x0),1.08); i.k=affinity.translate(affinity.scale(i.k,f,f,origin=((x0+x1)/2,(y0+y1)/2)),60-(x0+x1)/2,60-(y0+y1)/2)
N['prophets']=i
# WRITINGS — kinnor
i=F()
for k in range(7): i.t([(45+k*5,24),(60+(k-3)*3.300,84)],.95)
arm=poly("M28 82C18 62 35 46 31 27C30 20 23 17.500 19.500 21.500C17.500 24 19 27.500 22 27.500C21 25 22.500 23 24.500 23.500C27 24 27 27 27 30C28 45 12 60 21.500 84z")
i.s(arm,gap=.6);i.s(mir(arm),gap=.6)
bowl=poly("M20.500 78C32 73 42 80 60 80S88 73 99.500 78C100 96 83 108 60 108S20 96 20.500 78z"); i.s(bowl)
i.t("M22.500 82C34 77.500 43 83.500 60 83.500S86 77.500 97.500 82")
i.s(Point(60,95.800).buffer(6,64),1.1)     # plain sound hole
bar=box(26,20.500,94,25).buffer(.8,8); i.s(bar)
for k in range(7): i.l([(45+k*5,18),(45+k*5,27.500)],1.5)
N['writings']=i
# SPARE — the first boat (Apostles until 30 Dec 2026; kept in spare.json)
i=F()
i.l([(60,24),(60,78)],1.6)
sail=poly("M30 24H88C99 37 99 51 91 63C74 58.500 48 58.500 33 63C42 51 41 37 30 24z"); i.s(sail)
i.t("M49 24C58.500 36 58.500 48 52 59.800"); i.t("M69 24C79 36 79 48 72 60")
i.l([(25,24),(93,24)],1.9)
hull=poly("M10 62C9 57 13 54 17 56C21 58 20 64 25 69C34 75 84 75 95 68C101 63 102 57 110 56C108 75 92 92 60 92S14 80 10 62z"); i.s(hull,gap=1.200)
i.t("M14.500 70C30 80.500 88 81 106 68"); i.t("M22 80C38 88 82 88 98 79.500")
i.t([(60,92),(60,92.100)])
i.cut(poly("M0 90H8C18 87.500 24 92 34 90S50 87.500 60 90 76 92 86 90 102 88 112 90.500V120H0z"))
i.l("M8 90C18 87.500 24 92 34 90S50 87.500 60 90 76 92 86 90 102 88 112 90.500",1.5)
i.t("M22 97C32 94.800 40 99 50 97S68 95 78 97 92 98.500 98 97");i.t("M42 103.500C50 102 56 105 64 103.500S76 102.500 82 103.500")
N['boat-first']=i
# APOSTLES — a Galilee fishing boat from the side, after the picture John showed (30 Dec 2026): a long low hull, a flared
# bow, a square sail swept by the wind. Never seen from above, and the mast stops at the yard, so that it is not a cross.
i=F()
bez=lambda p,n=60:[tuple(sum(c*q[j] for c,q in zip(((1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3),p)) for j in (0,1)) for t in [k/n for k in range(n+1)]]
i.s(box(56.7,20,59.3,80),1.1)                                                        # mast
SL,SR=[(27,20),(33,38),(32,55),(23,70)],[(85,20),(97,38),(94,56),(72,69)]          # the sail's two edges
def seam(u): return [(x,y-24*u*(1-u)*(j/60)**2) for j,(x,y) in enumerate(bez([(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u) for a,b in zip(SL,SR)]))]
i.s(Polygon(seam(0)+[seam(k/40)[-1] for k in range(41)]+seam(1)[::-1]),1.5,gap=1)
for u in (.25,.5,.75): i.t(seam(u),1)
i.l([(22,20),(90,20)],2.1)                                                           # yard
rim=bez([(11,65),(33,78),(78,80),(104,68)])
hull=Polygon(rim+P("M104 68L105.200 63.800L108.600 64.300C107.500 75 109.500 83 115.500 92L112 100")+P("M11 65L11.800 60.500L7.600 59.500C8 74 15 88 28 100")[::-1])
i.s(hull.buffer(-.5).buffer(1).buffer(-.5),1.6,gap=1)                                # corners just softened
i.t([(x,y+.42*(12+5*math.sin(math.pi*k/60))) for k,(x,y) in enumerate(rim) if 3<=k<=57],1)
sea="M2 90C12 87.500 18 92 28 90S44 87.500 54 90 70 92 80 90 96 89.500 119 90.500"
i.cut(poly(sea+"H140V130H-20V90z")); i.l(sea,1.5)
i.t("M22 97C32 94.800 40 99 50 97S68 95 78 97 92 98.500 98 97");i.t("M42 103.500C50 102 56 105 64 103.500S76 102.500 82 103.500")
x0,y0,x1,y1=i.k.bounds; f=108/(x1-x0); i.k=affinity.translate(affinity.scale(i.k,f,f,origin=((x0+x1)/2,(y0+y1)/2)),60-(x0+x1)/2,60-(y0+y1)/2)
N['apostles']=i
# COMMENTARY — oil lamp
i=F()
i.s(Point(15.500,66).buffer(9,48).difference(Point(15.500,66).buffer(5,48)))
body=poly("M13 73C15 62 29 57 46 57C60 57 70 63.500 79 61C84 59.500 87 56.500 88.500 53.500H104C105.500 63 98 71 85 75C79 85 64 91 47 91C28 91 13 85 13 73z"); i.s(body,gap=1.200)
i.s(ell(46,59.500,17,4.200)); i.s(ell(46,59.500,7.500,1.800),1)
i.t("M18.500 74.500C32 82 60 82.500 78 72C84 68.500 92 67 98 62.500")
i.l([(32,95.500),(62,95.500)]); i.t("M20 100.500H76")
fl=flame(96.500,53,27,8); i.s(fl,gap=1.800); i.s(flame(96.500,51.500,13,3.600),1,solid=False)
for k,a in enumerate((-165,-140,-115,-90,-65,-40,-15)):
    q=math.radians(a); x,y=96.500,41
    r0,r1=15.500,(21 if k%2 else 19); i.t([(x+r0*math.cos(q)*.82,y+r0*math.sin(q)*1.12),(x+r1*math.cos(q)*.85,y+r1*math.sin(q)*1.12)],1.1)
i.k=affinity.translate(affinity.scale(i.k,.96,.96,origin=(60,60)),-1,-2)
N['commentary']=i
# JOURNAL — the Daily Bread journal from above: small hardcover, ribbon, click pen
i=F(); cx=60
i.s(box(20.500,18,99.500,79.500).buffer(1.2,8),1.6)                       # cover boards
i.t([(57.200,17),(57.200,20.500)],1);i.t([(62.800,17),(62.800,20.500)],1)  # spine hinge

half="M60 23.200C56 21.200 50 20.800 23.300 20.800V76.700C50 76.700 56 76.400 60 74.600z"
for f in (P,mirp):
    i.s(Polygon(f(half)),1.25)
    for x in (25.500,): i.t(f([(x,20.800),(x,76.700)]),.75,cap=2)     # page block
    i.l(f([(32,28.300),(42,28.300)]),1.7)                              # the date, at the outer corner
    for k in range(6): i.t(f([(31.500,36.500+k*6.300),(54.500,36.500+k*6.300)]),.95)
# ribbon
rb=poly("M58.900 74.800L61.100 74.800C61.400 82 60.600 86.500 58.200 91C56.800 93.600 55 95.600 52.800 97.400L51.800 94.200C53.600 92.800 55 91.200 56 89.300C58.200 85.200 59 81 58.900 74.800z")
i.cut(rb,.9); i.f(rb)
R=lambda g:affinity.rotate(g,-9,origin=(60,58)); i.k=R(i.k)
# pen, lying beside it
pen=F(); y=0
pen.s(box(9,-3,38,3),1.4,join=2); pen.s(poly("M38 -3H41.500L49 -.9V.9L41.500 3H38z"),1.3); pen.l([(49,0),(51.500,0)],1.2)
pen.s(poly("M9 -3H4.500a1.500 1.500 0 0 0-1.500 1.500V1.500a1.500 1.500 0 0 0 1.500 1.500H9z"),1.4); pen.l([(.6,0),(3,0)],2)
pen.s(box(6,-5.400,21,-3).buffer(.2),1.1); pen.t([(27.500,-3),(27.500,3)])
g=affinity.translate(affinity.rotate(pen.k,-9,origin=(0,0)),63,101.500); i.cut(g.convex_hull,1); i.f(g)
i.k=affinity.scale(affinity.translate(i.k,-3.500,1),1.08,1.08,origin=(60,60))
N['journal']=i
# the sheet the site uses: Commentary has the menorah, Blessings the lamp (John, 19 Dec 2026)
N['blessings'],N['commentary']=N['commentary'],N['blessings']
if __name__=='__main__':
    D={k:v.path() for k,v in N.items()}
    json.dump({k:D.pop(k) for k in ('temple','scroll-upright','shofar-plain','boat-first')},open(os.path.join(os.path.dirname(__file__),'spare.json'),'w'))   # not used on the site
    json.dump(D,open(os.path.join(ROOT,'data/section-icons.json'),'w'),separators=(',',':'))
    print({k:len(v) for k,v in D.items()})
