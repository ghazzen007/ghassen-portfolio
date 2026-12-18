"""Cuts Ghassen out of the green-screen walk clip and prepares it for the page.

  python3 scripts/key-walk.py walk.mp4 public/video

1. raises the clip to 60 fps (motion-interpolated) so the walk is smooth,
2. keys out the green with a soft edge and removes the green spill from hair and suit edges,
3. finds where he is in every frame and holds him still inside a cropped window,
4. writes one video with colour on the left half and the matte on the right half (walk-keyed.mp4),
   plus walk.json with the smoothed path the page moves the window along, so he never judders.
"""
import json
import os
import subprocess
import sys
import tempfile

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d

src, out_dir = sys.argv[1], sys.argv[2]
os.makedirs(out_dir, exist_ok=True)
tmp = tempfile.mkdtemp()
smooth_clip = os.path.join(tmp, 'walk60.mp4')

# 1. 60 fps with motion interpolation
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-vf',
                "minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,scale=1920:-2",
                '-an', '-c:v', 'libx264', '-crf', '12', '-preset', 'medium', smooth_clip], check=True)

cap = cv2.VideoCapture(smooth_clip)
fps = cap.get(cv2.CAP_PROP_FPS) or 60
frames = []
while True:
    ok, f = cap.read()
    if not ok:
        break
    frames.append(f)
cap.release()
H, W = frames[0].shape[:2]

# sample the backdrop colour from the left/right borders of the last frame (he stands right, so use the left)
bg = np.median(frames[-1][:, : W // 6].reshape(-1, 3), axis=0)
bg_hsv = cv2.cvtColor(np.uint8([[bg]]), cv2.COLOR_BGR2HSV)[0, 0].astype(np.float32)


def key(f):
    hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV).astype(np.float32)
    dh = np.abs(hsv[..., 0] - bg_hsv[0])
    dh = np.minimum(dh, 180 - dh)
    b, g, r = [f[..., i].astype(np.float32) for i in range(3)]
    greenness = g - np.maximum(r, b)                      # how much greener than the other channels
    ref = max(1.0, float(bg[1] - max(bg[0], bg[2])))
    a = 1 - np.clip((greenness / ref - 0.25) / 0.55, 0, 1)
    a = np.where(dh > 28, 1.0, a)                          # far from the backdrop hue: keep
    a = np.where(hsv[..., 1] < 50, np.maximum(a, 0.9), a)  # greys and whites (shirt) are never backdrop
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    a = cv2.GaussianBlur(a, (0, 0), 1.1)
    a = np.clip((a - 0.08) / 0.84, 0, 1)
    # despill: never let green exceed the mean of red and blue near the edges
    lim = (r + b) / 2
    g2 = np.where(g > lim, lim + (g - lim) * 0.15, g)
    col = np.stack([b, g2, r], -1)
    return np.clip(col, 0, 255).astype(np.uint8), a


cols, alphas, centres = [], [], []
for f in frames:
    c, a = key(f)
    cols.append(c); alphas.append(a)
    torso = a[int(H * 0.15): int(H * 0.6)]               # the torso is steadier than the swinging arms
    mass = torso.sum(0)
    centres.append(float((mass * np.arange(W)).sum() / mass.sum()) if mass.sum() > 50 else np.nan)

cx = np.array(centres)
ok = ~np.isnan(cx)
cx = np.interp(np.arange(len(cx)), np.flatnonzero(ok), cx[ok])
smooth = gaussian_filter1d(cx, sigma=fps * 0.12, mode='nearest')

# window wide enough for the widest pose
widths = []
for a in alphas:
    cols_on = np.flatnonzero(a.max(0) > 0.3)
    if len(cols_on):
        widths.append(cols_on[-1] - cols_on[0])
win = int(min(W, max(widths) * 1.25 + 40)) // 2 * 2
pad = win

writer_path = os.path.join(tmp, 'sbs.mp4')
proc = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{win * 2}x{H}',
                         '-r', str(fps), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow',
                         '-movflags', '+faststart', os.path.join(out_dir, 'walk-keyed.mp4')], stdin=subprocess.PIPE)
for c, a, x in zip(cols, alphas, cx):
    cp = cv2.copyMakeBorder(c, 0, 0, pad, pad, cv2.BORDER_CONSTANT, value=0)
    ap = cv2.copyMakeBorder(a, 0, 0, pad, pad, cv2.BORDER_CONSTANT, value=0)
    x0 = int(round(x)) + pad - win // 2
    cc = cp[:, x0: x0 + win] * ap[:, x0: x0 + win, None]   # premultiply so edges stay clean
    aa = (ap[:, x0: x0 + win] * 255).astype(np.uint8)
    frame = np.concatenate([cc.astype(np.uint8), cv2.cvtColor(aa, cv2.COLOR_GRAY2BGR)], 1)
    proc.stdin.write(frame.tobytes())
proc.stdin.close(); proc.wait()

meta = {'duration': len(frames) / fps, 'fps': fps, 'window': [win, H], 'frame': [W, H],
        'cx': [round(v / W, 5) for v in smooth], 'heightFrac': 1.0}
json.dump(meta, open(os.path.join(out_dir, 'walk.json'), 'w'))
cv2.imwrite(os.path.join(tmp, 'check.png'), np.concatenate([cols[-1], cv2.cvtColor((alphas[-1] * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR)], 1))
print('frames', len(frames), 'fps', fps, 'window', win, 'x', H, '-> ', out_dir, ' check:', os.path.join(tmp, 'check.png'))
