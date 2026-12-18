"""The hero photo of the intro (Ghassen at his desk, generated once from his face photo):
   cover-fit to 3840x2160, a rembg matte for the 2.5D parallax, and where his face is (for the HUD reticle).
   /root/.venv-sr/bin/python scripts/make-hero.py generated.png face_landmarker.task public/img
   The landmarker misses faces in strong profile: then set "face" in hero-desk.json by hand. The monitor
   screens ("screens": four corners each, TL TR BR BL, normalised, y down) are also set by hand: the intro
   replaces them with live content (the assistant's terminal, a code editor)."""
import sys, json, numpy as np
from PIL import Image, ImageOps
from rembg import remove, new_session
src_p, model_p, out_dir = sys.argv[1:4]
W, H = 3840, 2160
im = ImageOps.exif_transpose(Image.open(src_p)).convert('RGB')
s = max(W / im.width, H / im.height)
im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
x0, y0 = (im.width - W) // 2, (im.height - H) // 2
im = im.crop((x0, y0, x0 + W, y0 + H))
im.save(f'{out_dir}/hero-desk.jpg', quality=92)
matte = remove(im, session=new_session('birefnet-portrait'), only_mask=True)
matte.save(f'{out_dir}/hero-desk-matte.jpg', quality=90)
face = {'cx': 0.36, 'cy': 0.36, 'w': 0.08}
try:
    import mediapipe as mp
    from mediapipe.tasks import python as mpp
    from mediapipe.tasks.python import vision
    det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpp.BaseOptions(model_asset_path=model_p), num_faces=1))
    r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(im)))
    if r.face_landmarks:
        P = np.array([[p.x, p.y] for p in r.face_landmarks[0]])
        face = {'cx': round(float(P[:, 0].mean()), 4), 'cy': round(float(P[:, 1].mean()), 4), 'w': round(float(P[:, 0].max() - P[:, 0].min()), 4)}
    else:
        print('no face found: using the default reticle position')
except Exception as e:
    print('face landmarker unavailable:', e)
json.dump({'face': face, 'screens': []}, open(f'{out_dir}/hero-desk.json', 'w'))
print('hero', im.size, 'face', face)
