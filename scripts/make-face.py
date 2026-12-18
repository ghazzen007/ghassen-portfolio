"""Face close-up plate for the intro's identity scan, from Ghassen's real selfie (no AI on the face).
   rembg matte + EDSR x4 (tiled) -> 3840x2160 plate with the face left of centre, plus the face mesh in plate coords.
   /root/.venv-sr/bin/python scripts/make-face.py selfie.jpg face-full.json src-art/face
   face-full.json comes from the MediaPipe face landmarker (478 points, tesselation edges)."""
import sys, json, cv2, numpy as np
from PIL import Image, ImageOps
from rembg import remove, new_session
src_p, mesh_p, out_dir = sys.argv[1:4]
W, H = 3840, 2160
im = ImageOps.exif_transpose(Image.open(src_p)).convert('RGB')
mesh = json.load(open(mesh_p)); P = np.array(mesh['pts'])
g = mesh['groups']
eyes = P[g['FACE_LANDMARKS_LEFT_EYE'] + g['FACE_LANDMARKS_RIGHT_EYE']]
ey, fx = eyes[:, 1].mean(), P[:, 0].mean()
oval = P[g['FACE_LANDMARKS_FACE_OVAL']]
fh = oval[:, 1].max() - oval[:, 1].min()
s = 0.80 * H / fh                                  # face oval = 80% of the frame height
ox, oy = 0.36 * W - fx * s, 0.40 * H - ey * s       # eyes at 40% height, face at 36% width
print('scale', s, 'offset', ox, oy)
# source rectangle that the plate shows
sx0, sy0 = max(0, int(-ox / s) - 8), max(0, int(-oy / s) - 8)
sx1, sy1 = min(im.width, int((W - ox) / s) + 8), min(im.height, int((H - oy) / s) + 8)
src = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2BGR)[sy0:sy1, sx0:sx1]
sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel('/root/.models/EDSR_x4.pb'); sr.setModel('edsr', 4)
T, Pd = 200, 12
up = np.zeros((src.shape[0] * 4, src.shape[1] * 4, 3), np.uint8)
for ty in range(0, src.shape[0], T):
    for tx in range(0, src.shape[1], T):
        a0, b0 = max(0, ty - Pd), max(0, tx - Pd); a1, b1 = min(src.shape[0], ty + T + Pd), min(src.shape[1], tx + T + Pd)
        u = sr.upsample(src[a0:a1, b0:b1])
        oy4, ox4 = (ty - a0) * 4, (tx - b0) * 4; h = min(T, src.shape[0] - ty) * 4; w = min(T, src.shape[1] - tx) * 4
        up[ty * 4:ty * 4 + h, tx * 4:tx * 4 + w] = u[oy4:oy4 + h, ox4:ox4 + w]
    print('row', ty, '/', src.shape[0], flush=True)
matte = np.asarray(remove(im, session=new_session('birefnet-portrait'), only_mask=True))
# place into the plate: source (x, y) -> plate (x*s + ox, y*s + oy)
k = s / 4
M = np.float32([[k, 0, sx0 * s + ox], [0, k, sy0 * s + oy]])
plate = cv2.warpAffine(up, M, (W, H), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
Mm = np.float32([[s, 0, ox], [0, s, oy]])
mat = cv2.warpAffine(matte, Mm, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
cv2.imwrite(f'{out_dir}/face-ecu.jpg', plate, [cv2.IMWRITE_JPEG_QUALITY, 92])
cv2.imwrite(f'{out_dir}/face-ecu-matte.jpg', mat, [cv2.IMWRITE_JPEG_QUALITY, 90])
pts = [[round((x * s + ox) / W, 5), round((y * s + oy) / H, 5), round(z * s / W, 5)] for x, y, z in P]
json.dump({'pts': pts, 'edges': mesh['edges'], 'groups': g}, open(f'{out_dir}/face-mesh.json', 'w'), separators=(',', ':'))
print('done', plate.shape)
