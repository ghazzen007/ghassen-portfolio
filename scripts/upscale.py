"""4x upscale of the person with EDSR (OpenCV 4 dnn_superres), tiled; carries the rembg matte along.
   /root/.venv-sr/bin/python scripts/upscale.py src-art/doom-suit.png src-art/doom-cut.png src-art/doom-cut-x4.png"""
import sys, cv2, numpy as np
from PIL import Image
src_p, cut_p, out_p = sys.argv[1:4]
sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel('/root/.models/EDSR_x4.pb'); sr.setModel('edsr', 4)
src = cv2.imread(src_p); a = np.array(Image.open(cut_p))[..., 3]
ys, xs = np.where(a > 8); m = 24
x0, y0, x1, y1 = max(0, xs.min() - m), max(0, ys.min() - m), min(src.shape[1], xs.max() + m), min(src.shape[0], ys.max() + m)
crop = src[y0:y1, x0:x1]; T, P = 200, 12
out = np.zeros((crop.shape[0] * 4, crop.shape[1] * 4, 3), np.uint8)
for ty in range(0, crop.shape[0], T):
    for tx in range(0, crop.shape[1], T):
        a0, b0 = max(0, ty - P), max(0, tx - P); a1, b1 = min(crop.shape[0], ty + T + P), min(crop.shape[1], tx + T + P)
        up = sr.upsample(crop[a0:a1, b0:b1])
        oy, ox = (ty - a0) * 4, (tx - b0) * 4; h = min(T, crop.shape[0] - ty) * 4; w = min(T, crop.shape[1] - tx) * 4
        out[ty * 4:ty * 4 + h, tx * 4:tx * 4 + w] = up[oy:oy + h, ox:ox + w]
        print('tile', ty, tx, flush=True)
A = cv2.resize(a[y0:y1, x0:x1], (out.shape[1], out.shape[0]), interpolation=cv2.INTER_CUBIC)
Image.fromarray(np.dstack([cv2.cvtColor(out, cv2.COLOR_BGR2RGB), A])).save(out_p)
print('box', x0, y0, x1, y1, 'size', out.shape)
