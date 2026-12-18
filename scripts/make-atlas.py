"""The pictures on the corridor walls: the comic panels plus a title card per project, as one 4x3 atlas.
    python3 scripts/make-atlas.py public/img public/img/corridor-atlas.jpg"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
IMG, OUT = sys.argv[1], sys.argv[2]
CW, CH, COLS, ROWS = 1024, 632, 4, 3
anton = lambda s: ImageFont.truetype('fonts-src/Anton-Regular.ttf', s)
panels = ['p1-face.jpg', 'p4-torso.jpg', 'p2-chain.jpg', 'p6-stand.jpg', 'p3-watch.jpg', 'p5-step.jpg']
projects = [('CREDISHIELD', 'SaaS · Voice AI'), ('J.A.R.V.I.S.', 'AI assistant · PWA'), ('SENTINELLE', 'National hackathon'),
            ('SILENTLINK', 'Accessibility AI'), ('SMARTSPACE', 'REST API · team of 5'), ('PFE DIGEST', 'Automation')]
def card(title, sub, k):
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float32)
    r = np.sqrt(((xx - CW * 0.3) / CW) ** 2 + ((yy - CH * 0.35) / CW) ** 2)
    base = np.array([10, 74, 49]) * (0.35 + 1.2 * np.exp(-r * 3.2))[..., None] + np.array([19, 168, 102]) * (0.5 * np.exp(-r * 5))[..., None]
    s = 18; gx, gy = (xx + yy) / 1.414, (xx - yy) / 1.414
    dot = np.sqrt(((gx % s) / s - .5) ** 2 + ((gy % s) / s - .5) ** 2)
    base *= 1 - 0.5 * (dot < 0.35 * np.clip(r * 2, 0, 1))[..., None]
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    f = anton(132 if len(title) < 11 else 112)
    tb = d.textbbox((0, 0), title, font=f)
    ty = CH - 110 - tb[3]                                    # title sits 110px above the bottom
    d.text((60, ty - 90), f'0{k + 1}', font=anton(64), fill=(255, 196, 107))
    d.text((60, ty), title, font=f, fill=(236, 240, 238))
    d.line((60, CH - 62, 300, CH - 62), fill=(255, 196, 107), width=4)
    d.text((320, CH - 84), sub.upper(), font=anton(34), fill=(200, 214, 206))
    return im
tiles = []
for p in panels:
    im = Image.open(f'{IMG}/{p}').convert('RGB')
    s = max(CW / im.width, CH / im.height) * 1.15        # crop in a little past the comic border
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - CW) // 2, (im.height - CH) // 2
    tiles.append(im.crop((x, y, x + CW, y + CH)))
tiles += [card(t, s, i) for i, (t, s) in enumerate(projects)]
order = [0, 6, 1, 7, 2, 8, 3, 9, 4, 10, 5, 11]          # alternate faces and projects down the corridor
atlas = Image.new('RGB', (CW * COLS, CH * ROWS))
for slot, i in enumerate(order):
    atlas.paste(tiles[i], ((slot % COLS) * CW, (slot // COLS) * CH))
atlas.save(OUT, quality=88, optimize=True, progressive=True)
print('atlas', atlas.size)

# project covers for the site's work cards (the card's own name label sits bottom-left over them)
covers = [('credishield', 'SaaS · Voice AI'), ('jarvis', 'AI assistant · PWA'), ('sentinelle', 'National hackathon'),
          ('silentlink', 'Accessibility AI'), ('pfedigest', 'Automation'), ('smartspace', 'REST API · team of 5')]
for k, (slug, tag) in enumerate(covers):
    Wc, Hc = 1600, 900
    yy, xx = np.mgrid[0:Hc, 0:Wc].astype(np.float32)
    r = np.sqrt(((xx - Wc * 0.72) / Wc) ** 2 + ((yy - Hc * 0.3) / Wc) ** 2)
    base = np.array([10, 74, 49]) * (0.3 + 1.25 * np.exp(-r * 2.8))[..., None] + np.array([19, 168, 102]) * (0.55 * np.exp(-r * 4.5))[..., None]
    s = 20; gx, gy = (xx + yy) / 1.414, (xx - yy) / 1.414
    dot = np.sqrt(((gx % s) / s - .5) ** 2 + ((gy % s) / s - .5) ** 2)
    base *= 1 - 0.5 * (dot < 0.38 * np.clip(r * 1.8, 0, 1))[..., None]
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    big = anton(760)
    outer = Image.new('L', (Wc, Hc)); ImageDraw.Draw(outer).text((Wc - 60, Hc + 120), f'0{k + 1}', font=big, anchor='rs', fill=255, stroke_width=4, stroke_fill=255)
    inner = Image.new('L', (Wc, Hc)); ImageDraw.Draw(inner).text((Wc - 60, Hc + 120), f'0{k + 1}', font=big, anchor='rs', fill=255)
    ring = Image.fromarray(np.clip(np.array(outer).astype(int) - np.array(inner), 0, 255).astype(np.uint8))
    im.paste((255, 196, 107), (0, 0), ring)                     # hollow gold numeral
    d.text((44, 40), tag.upper(), font=anton(44), fill=(255, 196, 107))
    d.line((44, 122, 260, 122), fill=(255, 196, 107), width=4)
    im.save(f'{IMG}/proj-{slug}.jpg', quality=86, optimize=True, progressive=True)
print('covers', len(covers))
