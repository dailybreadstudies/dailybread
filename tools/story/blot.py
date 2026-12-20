"""Story picture, step 1: python3 blot.py <painting.png> <id>  (e.g. est-5-banquet)
Writes <id>-blot-path.txt (front ink-blot outline, SVG path in 0-1 units), <id>-{1400,2000,3000}.webp, <id>-size.txt.
Then run back.py <id> <seed> for the paler back blob, and add an entry to data/story/index.json."""
import cv2, numpy as np, json, sys
ID=sys.argv[2]
im=cv2.imread(sys.argv[1]); H,W=im.shape[:2]
P=110
bg=np.median(np.concatenate([im[:60].reshape(-1,3),im[-40:].reshape(-1,3)]),0)
pad=cv2.copyMakeBorder(im,P,P,P,P,cv2.BORDER_CONSTANT,value=[float(x) for x in bg])
diff=np.abs(pad.astype(np.int16)-bg).max(2)
m=(diff>22).astype(np.uint8)
# dense paint = local coverage; keep the body of the painting, drop loose specks outside it
cov=cv2.GaussianBlur(m.astype(np.float32),(0,0),9)
dense=(cov>.42).astype(np.uint8)
n,l,s,_=cv2.connectedComponentsWithStats(dense)
keep=np.zeros_like(dense)
for i in range(1,n):
    if s[i,4]>6000: keep[l==i]=1
near=cv2.dilate(keep,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15)))
a=cv2.GaussianBlur(near.astype(np.float32),(0,0),3)[...,None]
clean=(pad*a+bg*(1-a)).astype(np.uint8)
# frame: close over the painting, grow a little, round off -> one soft blot
sc=8; small=cv2.resize(keep,(pad.shape[1]//sc,pad.shape[0]//sc),interpolation=cv2.INTER_AREA)
small=cv2.copyMakeBorder(small,40,40,40,40,cv2.BORDER_CONSTANT,value=0)
k=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
b=cv2.morphologyEx(small,cv2.MORPH_CLOSE,k(34)); b=cv2.dilate(b,k(4))
b=(cv2.GaussianBlur(b.astype(np.float32),(0,0),8)>.42).astype(np.uint8)
b=cv2.dilate(b,k(1))
c=max(cv2.findContours(b,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=cv2.contourArea)[:,0,:].astype(float)
c=(c-40+.5)*sc
# resample + periodic smoothing
d=np.r_[0,np.cumsum(np.hypot(*np.diff(np.r_[c,c[:1]],axis=0).T))]; t=np.linspace(0,d[-1],600,endpoint=False)
c=np.c_[np.interp(t,d,np.r_[c[:,0],c[0,0]]),np.interp(t,d,np.r_[c[:,1],c[0,1]])]
F=np.fft.fft(c[:,0]+1j*c[:,1]); f=np.fft.fftfreq(600,1/600); F*=np.exp(-(f/16)**2); z=np.fft.ifft(F); c=np.c_[z.real,z.imag]
print(c.min(0),c.max(0),pad.shape)
x0,y0=np.maximum(c.min(0),0).astype(int); x1,y1=np.minimum(np.ceil(c.max(0)),[pad.shape[1],pad.shape[0]]).astype(int)
from PIL import Image
x0,y0=np.maximum(c.min(0),0).astype(int); x1,y1=np.minimum(np.ceil(c.max(0)),[pad.shape[1],pad.shape[0]]).astype(int)
rect=clean[y0:y1,x0:x1]; h,w=rect.shape[:2]
pts=(c-[x0,y0])/[w,h]; sub=pts[::10]; n=len(sub)
def seg(i):
    a,b,cc,e=sub[i-1],sub[i],sub[(i+1)%n],sub[(i+2)%n]
    return b+(cc-a)/6, cc-(e-b)/6, cc
d='M%.4f %.4f'%tuple(sub[0])
for i in range(n):
    p1,p2,p3=seg(i); d+='C%.4f %.4f %.4f %.4f %.4f %.4f'%(*p1,*p2,*p3)
d+='Z'; open(ID+'-blot-path.txt','w').write(d)
# check the curve: does it cut off any painting, and how far is it from the traced outline?
poly=[]
for i in range(n):
    p0=sub[i]; p1,p2,p3=seg(i); t=np.linspace(0,1,24,endpoint=False)[:,None]
    poly.append((1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t**2*p2+t**3*p3)
poly=np.vstack(poly)*[w,h]
m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[np.round(poly*16).astype(np.int32)],255,cv2.LINE_AA,4)
kp=keep[y0:y1,x0:x1]; print('painting outside curve: %.3f%%'%(100*((kp>0)&(m<128)).sum()/kp.sum()),'| path %d bytes | rect %dx%d'%(len(d),w,h))
img=Image.fromarray(cv2.cvtColor(rect,cv2.COLOR_BGR2RGB))
img.save(ID+'-3000.webp',quality=86,method=6)
for W,q in ((2000,84),(1400,82)): img.resize((W,round(W*h/w)),Image.LANCZOS).save(ID+'-%d.webp'%W,quality=q,method=6)
open(ID+'-size.txt','w').write('%d %d'%(w,h))
