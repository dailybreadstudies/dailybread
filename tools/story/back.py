"""Story picture, step 2: python3 back.py <id> [seed]  -> <id>-back.json {path, inset} for data/story/index.json. Try seeds until the shape looks right (Esther 5 uses 9)."""
"""A second, slightly larger and different blot behind a picture: python3 back.py
Reads the picture's own outline (est-5-blot-path.txt is its smoothed version; the traced points are rebuilt from blot.py's c),
makes the back shape by pushing the outline outwards by a changing amount, then writes its path in the coordinates of its own bounding box
and where that box sits around the picture (percent of the picture's width and height), so the page needs only CSS."""
import numpy as np, re, json, sys
ID=sys.argv[1]; W,H=map(int,open(ID+'-size.txt').read().split()); seed=int(sys.argv[2]) if len(sys.argv)>2 else 9
d=open(ID+'-blot-path.txt').read()
nums=np.array(re.findall(r'-?\d+\.\d+',d),float)
pts=nums.reshape(-1,2); anchors=np.r_[pts[0:1],pts[3::3]][:-1]  # M point then every 3rd (curve end points)
a=anchors*[W,H]
# resample evenly along the outline
seg=np.hypot(*np.diff(np.r_[a,a[:1]],axis=0).T); s=np.r_[0,np.cumsum(seg)]; N=400
t=np.linspace(0,s[-1],N,endpoint=False)
P=np.c_[np.interp(t,s,np.r_[a[:,0],a[0,0]]),np.interp(t,s,np.r_[a[:,1],a[0,1]])]
# outward normal (outline runs clockwise in image coordinates: check by area sign)
T=np.gradient(P,axis=0); T/=np.hypot(*T.T)[:,None]; Nrm=np.c_[T[:,1],-T[:,0]]
area=0.5*np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1])
if area<0: Nrm=-Nrm
cen=P.mean(0)
if np.mean(np.sum((P-cen)*Nrm,axis=1))<0: Nrm=-Nrm
r=np.random.default_rng(seed); th=np.linspace(0,2*np.pi,N,endpoint=False)
g=np.ones(N)
for h,amp in ((2,.55),(3,.5),(4,.4),(5,.3),(6,.2)): g+=amp*r.uniform(.5,1.1)*np.cos(h*th+r.uniform(0,6.28))
g=np.clip(g,.35,2.6)*52               # about 52 px of 3005 (1.7 %) on average, between 18 and 135 px
Q=P+Nrm*g[:,None]+np.array([-10,22])   # sits a touch lower and to the left, like a shadow of paint
# smooth it so there are no kinks
z=np.fft.fft(Q[:,0]+1j*Q[:,1]); f=np.fft.fftfreq(N,1/N); z*=np.exp(-(f/14)**2); q=np.fft.ifft(z); Q=np.c_[q.real,q.imag]
mn,mx=Q.min(0),Q.max(0)
box=(mn,mx); bw,bh=mx-mn
# where the box sits relative to the picture (percent of picture width/height); negative = outside
ins=dict(l=round(-mn[0]/W*100,3),t=round(-mn[1]/H*100,3),r=round((mx[0]-W)/W*100,3),b=round((mx[1]-H)/H*100,3))
n=Q-mn; n/=[bw,bh]; sub=n[::8]; m=len(sub)
def seg_(i):
    A,B,C,E=sub[i-1],sub[i],sub[(i+1)%m],sub[(i+2)%m]; return B+(C-A)/6,C-(E-B)/6,C
p='M%.4f %.4f'%tuple(sub[0])
for i in range(m):
    c1,c2,c3=seg_(i); p+='C%.4f %.4f %.4f %.4f %.4f %.4f'%(*c1,*c2,*c3)
p+='Z'
# does the back shape contain the picture's outline everywhere? (only a few px short is fine: it should mostly lie outside)
import cv2
def fill(path_pts,scale=1/4):
    m_=np.zeros((int(H*scale)+400,int(W*scale)+400),np.uint8); cv2.fillPoly(m_,[np.round((path_pts*scale+200)*16).astype(np.int32)],255,cv2.LINE_AA,4); return m_
mf=fill(P); mb=fill(Q)
print('seed',seed,'| inset % of picture:',ins,'| path',len(p),'bytes | front outside back: %.2f%% of front area'%(100*((mf>128)&(mb<128)).sum()/(mf>128).sum()))
json.dump(dict(path=p,inset=ins),open(ID+'-back.json','w'))
