"""Clean a transparent picture for the Pastel section drawings: python3 tools/pastel-art/prepare.py in.png assets/img/pastel/torah.webp
Drops stray specks and faint haze, closes pinholes inside the drawing, crops, saves at most 480 px (or a third argument: the wide Jerusalem, history.webp, is 800)."""
import sys
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as N
src, out = sys.argv[1:3]
mx = int(sys.argv[3]) if len(sys.argv) > 3 else 480                     # optional: largest side
a = np.array(Image.open(src).convert('RGBA'))
al = a[..., 3].astype(float)
al = np.clip((al - 16) / (255 - 16), 0, 1) * 255                       # haze out
lab, k = N.label(al > 20, np.ones((3, 3)))
size = N.sum(al > 20, lab, range(1, k + 1))
big = np.isin(lab, 1 + np.flatnonzero(size >= 400))                    # the drawing (the menorah's flames are parts of their own)
al[~N.binary_dilation(big, iterations=5)] = 0
hole, h = N.label(al < 200)
hs = N.sum(al < 200, hole, range(1, h + 1))
pin = np.isin(hole, 1 + np.flatnonzero(hs < 90))
solid = N.uniform_filter((al > 200).astype(float), 25) > 0.72          # only well inside (not a loose cloud or an edge)
pin &= solid
rgb = cv2.inpaint(a[..., :3].copy(), N.binary_dilation(pin).astype('uint8'), 3, cv2.INPAINT_TELEA)
al[pin] = 255
im = Image.fromarray(np.dstack([rgb, al.astype('uint8')]))
im = im.crop(Image.fromarray(((al > 12) * 255).astype('uint8')).getbbox())
im.thumbnail((mx, mx), Image.LANCZOS)
im.save(out, quality=86, method=6)
print(out, im.size)
