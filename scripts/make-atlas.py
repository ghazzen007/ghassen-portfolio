"""The pictures on the corridor walls: the comic panels (src-art/panels) plus a title card per project, as one 4x3 atlas.
Also writes the site's project covers (proj-*.jpg) and the 3D icons cut out for the cards (icon-*.webp),
from the renders of scripts/render-icons.cjs in src-art/icons/.
    python3 scripts/make-atlas.py src-art/panels public/img/corridor-atlas.jpg"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
IMG, OUT = sys.argv[1], sys.argv[2]
CW, CH, COLS, ROWS = 1024, 632, 4, 3
anton = lambda s: ImageFont.truetype('fonts-src/Anton-Regular.ttf', s)
panels = ['p1-face.jpg', 'p4-torso.jpg', 'p2-chain.jpg', 'p6-stand.jpg', 'p3-watch.jpg', 'p5-step.jpg']
projects = [('CREDISHIELD', 'Credit-risk SaaS', 'credishield'), ('J.A.R.V.I.S.', 'AI assistant · PWA', 'jarvis'),
            ('SENTINELLE', 'National hackathon', 'sentinelle'), ('SILENTLINK', 'Accessibility AI', 'silentlink'),
            ('PFE DIGEST', 'Automation', 'pfedigest'), ('SMARTSPACE', 'REST API · team of 5', 'smartspace')]
SLUGS = ['credishield', 'jarvis', 'sentinelle', 'silentlink', 'pfedigest', 'smartspace']
def icon(slug):
    im = Image.open(f'src-art/icons/{slug}.png').convert('RGBA')
    x0, y0, x1, y1 = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    m = 24
    return im.crop((max(0, x0 - m), max(0, y0 - m), min(im.width, x1 + m), min(im.height, y1 + m)))
ICON = {s: icon(s) for s in SLUGS}
for s_, im in ICON.items():
    k = min(1, 760 / max(im.size)); out = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out.save(f'{IMG}/icon-{s_}.webp', quality=90, method=6)
print('icons', {k: v.size for k, v in ICON.items()})

def place_icon(im, slug, cx, cy, h, glow=True):
    """paste the 3D icon centred at (cx, cy), h pixels tall, with a soft emerald pool under it"""
    ic = ICON[slug]; k = h / ic.height
    if ic.width * k > h * 1.25: k = h * 1.25 / ic.width
    ic = ic.resize((round(ic.width * k), round(ic.height * k)), Image.LANCZOS)
    base = im.convert('RGBA')
    if glow:
        g = Image.new('L', base.size); gd = ImageDraw.Draw(g)
        w2, hh = ic.width * 0.62, ic.height * 0.09
        gd.ellipse((cx - w2, cy + ic.height * 0.43 - hh, cx + w2, cy + ic.height * 0.43 + hh), fill=150)
        g = g.filter(ImageFilter.GaussianBlur(ic.height * 0.06))
        base.paste((40, 230, 150), (0, 0), g)
    shadow = Image.new('RGBA', base.size, (0, 0, 0, 0)); a = ic.getchannel('A').filter(ImageFilter.GaussianBlur(14))
    shadow.paste((0, 0, 0, 120), (round(cx - ic.width / 2), round(cy - ic.height / 2 + 18)), a)
    base.alpha_composite(shadow)
    base.alpha_composite(ic, (round(cx - ic.width / 2), round(cy - ic.height / 2)))
    return base.convert('RGB')

def card(title, sub, k, slug):
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float32)
    r = np.sqrt(((xx - CW * 0.3) / CW) ** 2 + ((yy - CH * 0.35) / CW) ** 2)
    base = np.array([10, 74, 49]) * (0.35 + 1.2 * np.exp(-r * 3.2))[..., None] + np.array([19, 168, 102]) * (0.5 * np.exp(-r * 5))[..., None]
    s = 18; gx, gy = (xx + yy) / 1.414, (xx - yy) / 1.414
    dot = np.sqrt(((gx % s) / s - .5) ** 2 + ((gy % s) / s - .5) ** 2)
    base *= 1 - 0.5 * (dot < 0.35 * np.clip(r * 2, 0, 1))[..., None]
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    im = place_icon(im, slug, CW * 0.74, CH * 0.39, CH * 0.6)
    d = ImageDraw.Draw(im)
    f = anton(112 if len(title) < 11 else 96)
    tb = d.textbbox((0, 0), title, font=f)
    ty = CH - 110 - tb[3]                                    # title sits 110px above the bottom
    d.text((60, ty - 84), f'0{k + 1}', font=anton(60), fill=(255, 196, 107))
    d.text((60, ty), title, font=f, fill=(236, 240, 238), stroke_width=2, stroke_fill=(4, 20, 13))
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
tiles += [card(t, s, i, slug) for i, (t, s, slug) in enumerate(projects)]
order = [0, 6, 1, 7, 2, 8, 3, 9, 4, 10, 5, 11]          # alternate faces and projects down the corridor
atlas = Image.new('RGB', (CW * COLS, CH * ROWS))
for slot, i in enumerate(order):
    atlas.paste(tiles[i], ((slot % COLS) * CW, (slot // COLS) * CH))
atlas.save(OUT, quality=88, optimize=True, progressive=True)
print('atlas', atlas.size)

# project covers for the site's work cards (the card's own name label sits bottom-left over them)
covers = [('credishield', 'Credit-risk SaaS'), ('jarvis', 'AI assistant · PWA'), ('sentinelle', 'National hackathon'),
          ('silentlink', 'Accessibility AI'), ('pfedigest', 'Automation'), ('smartspace', 'REST API · team of 5')]
for k, (slug, tag) in enumerate(covers):
    Wc, Hc = 1600, 900
    yy, xx = np.mgrid[0:Hc, 0:Wc].astype(np.float32)
    r = np.sqrt(((xx - Wc * 0.72) / Wc) ** 2 + ((yy - Hc * 0.46) / Wc) ** 2)
    base = np.array([10, 74, 49]) * (0.3 + 1.25 * np.exp(-r * 2.8))[..., None] + np.array([19, 168, 102]) * (0.55 * np.exp(-r * 4.5))[..., None]
    s = 20; gx, gy = (xx + yy) / 1.414, (xx - yy) / 1.414
    dot = np.sqrt(((gx % s) / s - .5) ** 2 + ((gy % s) / s - .5) ** 2)
    base *= 1 - 0.5 * (dot < 0.38 * np.clip(r * 1.8, 0, 1))[..., None]
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    # the soft pool of light the floating icon (an <img> layered by the site) hovers over
    g = Image.new('L', (Wc, Hc)); ImageDraw.Draw(g).ellipse((Wc * 0.72 - 300, Hc * 0.86 - 40, Wc * 0.72 + 300, Hc * 0.86 + 40), fill=140)
    im.paste((40, 230, 150), (0, 0), g.filter(ImageFilter.GaussianBlur(46)))
    d = ImageDraw.Draw(im)
    d.text((44, 36), f'0{k + 1}', font=anton(56), fill=(255, 196, 107))
    d.line((124, 72, 200, 72), fill=(255, 196, 107), width=3)
    d.text((220, 44), tag.upper(), font=anton(40), fill=(214, 228, 220))
    im.save(f'{IMG}/proj-{slug}.jpg', quality=86, optimize=True, progressive=True)
print('covers', len(covers))
