"""Comic panels for the corridor walls, from one photo of Ghassen: cut out with rembg, upscaled 4x with scripts/upscale.py.
Every panel is a crop of the real photo, inked and coloured like a comic, on a burst background.
Crop boxes are in the ORIGINAL photo's pixels; BOX is where the upscaled cutout sits in it.
    python3 scripts/make-panels.py src-art/doom-cut-x4.png src-art/panels
"""
import sys, math, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
W, H = 3840, 2160
os.makedirs(OUT, exist_ok=True)
rgba = np.array(Image.open(SRC).convert('RGBA')).astype(np.float32) / 255.0
BOX, UP = (265, 138), 4
EMERALD = np.array([10, 74, 49]) / 255.0
HOT = np.array([19, 168, 102]) / 255.0
GOLD = np.array([255, 196, 107]) / 255.0

def smooth(e0, e1, x): t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def background(cx, cy, seed, rays=46):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx, dy = (xx - cx * W) / W, (yy - cy * H) / W
    r = np.sqrt(dx * dx + dy * dy); ang = np.arctan2(dy, dx)
    rng = np.random.default_rng(seed); jit = rng.uniform(0.6, 1.4, rays)
    k = ((ang + math.pi) / (2 * math.pi) * rays)
    band = (np.floor(k).astype(int) % 2 == 0) * jit[np.floor(k).astype(int) % rays].reshape(k.shape) if False else (np.floor(k).astype(int) % 2 == 0)
    glow = np.exp(-r * 2.6)
    col = EMERALD[None, None] * (0.25 + 1.1 * glow[..., None]) + HOT[None, None] * (0.55 * glow[..., None] ** 2)
    col = col * (1 + 0.22 * band[..., None] * smooth(0.05, 0.25, r)[..., None])
    # halftone dots darken toward the edges
    s = 22; gx, gy = (xx + yy) / math.sqrt(2), (xx - yy) / math.sqrt(2)
    fx, fy = (gx % s) / s - 0.5, (gy % s) / s - 0.5
    dot = np.sqrt(fx * fx + fy * fy)
    dark = smooth(0.15, 0.75, r)
    col *= 1 - 0.75 * (dot < 0.5 * np.sqrt(dark))[..., None] * dark[..., None]
    return np.clip(col, 0, 1)

def stylize(rgb, scale):
    """rgb float 0..1 already resized to output size; scale = how much it was enlarged"""
    u8 = (rgb * 255).astype(np.uint8)
    sm = cv2.edgePreservingFilter(u8, flags=1, sigma_s=20 + 6 * scale, sigma_r=0.22)
    sm = cv2.bilateralFilter(sm, 7, 30, 7)
    lab = cv2.cvtColor(sm, cv2.COLOR_RGB2LAB).astype(np.float32)
    L = lab[..., 0] / 255.0
    levels = 8
    q = np.floor(L * levels) / levels; f = (L * levels) % 1
    Lq = q + smooth(0.75, 1.0, f) / levels            # soft-edged posterize
    lab[..., 0] = np.clip(Lq * 1.08 * 255, 0, 255)
    lab[..., 1:] = 128 + (lab[..., 1:] - 128) * 1.15   # punchier colour
    col = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32) / 255.0
    g = cv2.cvtColor(sm, cv2.COLOR_RGB2GRAY)
    g = cv2.medianBlur(g, 7)
    blk = int(max(9, (scale * 6) // 2 * 2 + 1))
    ink = cv2.adaptiveThreshold(g, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, blk, 9).astype(np.float32) / 255.0
    ink = cv2.GaussianBlur(ink, (0, 0), max(1.0, scale * 0.35))
    ink = smooth(0.35, 0.75, ink)
    # halftone in the shadows
    yy, xx = np.mgrid[0:col.shape[0], 0:col.shape[1]].astype(np.float32)
    s = 14; gx, gy = (xx + yy) / math.sqrt(2), (xx - yy) / math.sqrt(2)
    dot = np.sqrt(((gx % s) / s - 0.5) ** 2 + ((gy % s) / s - 0.5) ** 2)
    shade = smooth(0.42, 0.08, L)
    ht = 1 - 0.45 * (dot < 0.55 * np.sqrt(shade)) * shade
    return np.clip(col * ink[..., None] * ht[..., None], 0, 1)

def place(crop_box, box, bg, exposure=1.0, rim_dir=(1, -1)):
    """crop_box in original photo px (x0,y0,x1,y1); box = (cx, cy, height) in output fractions"""
    x0, y0, x1, y1 = [max(0, (v - BOX[i % 2]) * UP) for i, v in enumerate(crop_box)]
    sub = rgba[y0:y1, x0:x1].copy()
    sub[..., :3] = sub[..., :3] ** (1 / exposure)
    hpx = int(box[2] * H); k = hpx / sub.shape[0]; scale = k * UP; wpx = int(sub.shape[1] * k)
    big = cv2.resize(sub, (wpx, hpx), interpolation=cv2.INTER_LANCZOS4)
    big = np.clip(big, 0, 1)
    a = cv2.GaussianBlur(big[..., 3], (0, 0), max(0.8, scale * 0.25))
    col = stylize(big[..., :3], scale)
    # black ink outline and a gold rim on the side facing the light
    a8 = (a > 0.5).astype(np.uint8)
    t = int(max(6, scale * 2.2))
    outline = cv2.dilate(a8, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * t + 1, 2 * t + 1))).astype(np.float32)
    outline = cv2.GaussianBlur(outline, (0, 0), 1.5)
    shifted = np.roll(np.roll(a, int(rim_dir[1] * t * 1.5), 0), int(-rim_dir[0] * t * 1.5), 1)
    rim = np.clip(a - shifted, 0, 1)
    rim = cv2.GaussianBlur(rim, (0, 0), t * 0.6)
    col = col + GOLD[None, None] * rim[..., None] * 0.9
    ox = int(box[0] * W - wpx / 2); oy = int(box[1] * H - hpx / 2)
    # paste with clipping
    X0, Y0 = max(0, ox), max(0, oy); X1, Y1 = min(W, ox + wpx), min(H, oy + hpx)
    sx0, sy0 = X0 - ox, Y0 - oy
    reg = bg[Y0:Y1, X0:X1]
    o = outline[sy0:sy0 + (Y1 - Y0), sx0:sx0 + (X1 - X0)][..., None]
    aa = a[sy0:sy0 + (Y1 - Y0), sx0:sx0 + (X1 - X0)][..., None]
    cc = col[sy0:sy0 + (Y1 - Y0), sx0:sx0 + (X1 - X0)]
    reg = reg * (1 - o)                      # ink outline
    reg = reg * (1 - aa) + cc * aa
    bg[Y0:Y1, X0:X1] = reg
    return bg

def frame(img):
    img = img.copy(); b = 26
    img[:b] = img[-b:] = 0; img[:, :b] = img[:, -b:] = 0
    return img

def save(img, name):
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    im = im.filter(ImageFilter.UnsharpMask(2, 60, 2))
    im.save(f'{OUT}/{name}', quality=90, optimize=True, progressive=True)
    print('wrote', name)

PANELS = [
    # name, original-photo crop, (cx, cy, height), background centre, exposure
    ('p1-face.jpg',   (300, 140, 640, 420), (0.6, 0.6, 1.45), (0.6, 0.42), 1.1),
    ('p2-chain.jpg',  (350, 330, 600, 480), (0.5, 0.52, 1.25), (0.5, 0.45), 1.15),
    ('p3-watch.jpg',  (440, 540, 700, 780), (0.55, 0.5, 1.4), (0.62, 0.5), 1.45),
    ('p4-torso.jpg',  (265, 140, 806, 820), (0.6, 0.66, 1.35), (0.62, 0.35), 1.3),
    ('p5-step.jpg',   (265, 1050, 806, 1412), (0.5, 0.45, 1.2), (0.5, 0.75), 1.4),
    ('p6-stand.jpg',  (265, 140, 806, 1412), (0.5, 0.52, 0.92), (0.5, 0.38), 1.3),
]
only = sys.argv[3:] or None
for i, (name, crop, box, c, ex) in enumerate(PANELS):
    if only and name not in only: continue
    bg = background(*c, seed=i)
    save(frame(place(crop, box, bg, ex)), name)

# the monitor: a dark desk, one bright screen (the camera flies into it)
if not only or 'p7-monitor.jpg' in only:
    bg = background(0.5, 0.42, 7) * 0.55
    im = Image.fromarray((bg * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    sx0, sy0, sx1, sy1 = 830, 330, 3010, 1560
    d.rounded_rectangle((sx0 - 60, sy0 - 60, sx1 + 60, sy1 + 80), 40, fill=(8, 10, 9), outline=(0, 0, 0), width=22)
    d.rectangle((1820, sy1 + 80, 2020, 1880), fill=(10, 12, 11), outline=(0, 0, 0), width=16)
    d.rounded_rectangle((1460, 1860, 2380, 1950), 30, fill=(12, 14, 13), outline=(0, 0, 0), width=16)
    d.rounded_rectangle((300, 1990, 3540, 2160), 24, fill=(14, 16, 15), outline=(0, 0, 0), width=16)   # keyboard edge
    for k in range(26): d.rectangle((360 + k * 122, 2030, 460 + k * 122, 2110), fill=(24, 28, 26), outline=(0, 0, 0), width=6)
    d.rectangle((sx0, sy0, sx1, sy1), fill=(255, 246, 222))
    arr = np.array(im).astype(np.float32) / 255.0
    yy, xx = np.mgrid[0:H, 0:W]
    glow = np.exp(-(((xx - 1920) / 1700.0) ** 2 + ((yy - 950) / 1000.0) ** 2))
    arr += (np.array([1.0, 0.85, 0.55]) * 0.35 * glow[..., None]) * (1 - ((xx >= sx0) & (xx <= sx1) & (yy >= sy0) & (yy <= sy1))[..., None])
    # Ghassen from behind: his silhouette (the cut-out's matte, black) in front of the screen, rim-lit by it
    m = rgba[..., 3]
    y0, y1 = max(0, (130 - BOX[1]) * UP), (600 - BOX[1]) * UP
    sil = m[y0:y1]
    hpx = int(0.6 * H); k = hpx / sil.shape[0]; wpx = int(sil.shape[1] * k)
    sil = cv2.resize(sil, (wpx, hpx), interpolation=cv2.INTER_AREA)
    sil = cv2.GaussianBlur(sil, (0, 0), 1.2)
    ox, oy = W // 2 - wpx // 2, int(0.6 * H)        # head top at 60 %: the camera flies over him into the screen
    X0, X1, Y0, Y1 = max(0, ox), min(W, ox + wpx), max(0, oy), min(H, oy + hpx)
    a = sil[Y0 - oy:Y1 - oy, X0 - ox:X1 - ox]
    rim = np.clip(a - np.roll(a, 14, 0), 0, 1)                    # top edges catch the screen light
    rim = cv2.GaussianBlur(rim, (0, 0), 5)
    reg = arr[Y0:Y1, X0:X1]
    screen = (reg.mean(-1) > 0.84)[..., None]                       # leave the glass itself untouched
    reg = reg * (1 - a[..., None]) + np.array([0.012, 0.016, 0.014]) * a[..., None]
    reg = np.where(screen & (a[..., None] < 0.5), reg, reg + np.array([1.0, 0.8, 0.45]) * 0.5 * rim[..., None])
    arr[Y0:Y1, X0:X1] = np.clip(reg, 0, 1)
    save(frame(arr), 'p7-monitor.jpg')
