"""The ID portrait on the monitor: his real selfie, still, cut out on the dark emerald room, plus its face landmarks.
   python3 scripts/make-id.py   (reads src-art/face/, written by make-face.py; writes public/img/id-portrait.jpg and id-mesh.json)"""
import json, numpy as np
from PIL import Image, ImageFilter
SRC, R = 'src-art/face/', 'public/img/'
img = Image.open(SRC + 'face-ecu.jpg').convert('RGB')
mat = Image.open(SRC + 'face-ecu-matte.jpg').convert('L')
W, H = img.size
# 4:5 crop, full height, centred on the face
fx0, fx1 = 0.18959 * W, 0.53709 * W
OW, OH = 1120, 1400
TOP = 0                                      # the selfie's top edge cuts his forehead: frame it as a tight biometric close-up
sc = (OH - TOP) / H                          # source px -> portrait px
cw = int(round(OW / sc)); cx = (fx0 + fx1) / 2
x0 = int(round(cx - cw / 2)); box = (x0, 0, x0 + cw, H)
ch = H
im0 = img.crop(box).resize((OW, OH - TOP), Image.LANCZOS)
m0 = mat.crop(box).resize((OW, OH - TOP), Image.LANCZOS)
im = Image.new('RGB', (OW, OH)); im.paste(im0, (0, TOP))
m = Image.new('L', (OW, OH), 0); m.paste(m0, (0, TOP))
m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.6))   # pull the edge in a touch: no halo
a = np.asarray(im).astype(np.float32) / 255
al = (np.asarray(m).astype(np.float32) / 255)[..., None]
ys = np.arange(OH, dtype=np.float32)[:, None, None]

# grade: gentle desaturation, cool shadows, a soft S-curve, warm highlights kept
l = (a * [0.299, 0.587, 0.114]).sum(-1, keepdims=True)
g = a * 0.78 + l * 0.22
g = np.clip(g, 0, 1)
g = g * g * (3 - 2 * g) * 0.35 + g * 0.65
g = g * [0.97, 1.0, 1.02] + (1 - l) * [-0.012, 0.004, 0.006]
# key light from the monitor side (his right = image left), a little fall-off on the far side
xs = np.linspace(0, 1, OW)[None, :, None]
g *= 1.04 - 0.16 * np.clip((xs - 0.55) / 0.45, 0, 1)
# background: the dark room with an emerald glow behind the head
yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float32)
r = np.sqrt(((xx - OW * 0.5) / OW) ** 2 + ((yy - OH * 0.38) / OH * 0.9) ** 2)
bg = np.array([0.012, 0.035, 0.028]) + np.array([0.03, 0.16, 0.11])[None, None, :] * np.exp(-(r / 0.42) ** 2)[..., None]
out = bg * (1 - al) + g * al
# vignette
out *= (1 - 0.35 * np.clip(r * 1.3 - 0.25, 0, 1) ** 1.5)[..., None]
Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(R + 'id-portrait.jpg', quality=92)
# the landmarks, moved into the crop (normalised 0..1 of the portrait)
mesh = json.load(open(SRC + 'face-mesh.json'))
pts = [[round((p[0] * W - box[0]) * sc / OW, 5), round((p[1] * H * sc + TOP) / OH, 5)] for p in mesh['pts']]
json.dump({'pts': pts, 'edges': mesh['edges'], 'groups': mesh['groups']}, open(R + 'id-mesh.json', 'w'), separators=(',', ':'))
print('crop', box, 'pts x', min(p[0] for p in pts), max(p[0] for p in pts), 'y', min(p[1] for p in pts), max(p[1] for p in pts))
