# Ghassen Jdidi · cinematic portfolio

A developer portfolio that opens like a film. 02:14 a.m. in Ariana: a macro on a glowing keyboard as Ghassen types `jarvis --analyze ghassen`, then Ghassen at his desk with his code and his assistant live on the monitors, a face scan that locks onto him and decodes his profile, Enter, the analysis report, and a dive through the screen into a corridor of his projects that rises to reveal **GHASSEN** cut through brushed iron on emerald. The real Ghassen walks in, the name becomes the logo and his job title swings open. His projects show as 3D icons, on the cards and in the trailer. Below it, a scrollable portfolio built from his CV.

Built with Vite, plain JavaScript and Three.js. The score and sound effects are synthesised in code (`scripts/make-score.py`), so they are original.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

Press **R** to replay the intro, **Esc** or "Skip intro" to skip. People with reduced motion turned on go straight to the finished page.

## Assets

The intro (`src/intro/boot.js`, `src/intro/desk.js`) mixes a 3D desk built in code with two photos of Ghassen:

```bash
python3 scripts/make-face.py               # his selfie -> public/img/face-ecu.jpg, its matte and the face mesh for the scan
python3 scripts/make-hero.py               # src-art/hero/hero-desk-v2.jpg -> public/img/hero-desk.jpg and its matte
                                           # (face position and monitor corners live in public/img/hero-desk.json)
python3 scripts/upscale.py                 # the doom-suit photo: cut out + EDSR x4 -> src-art/doom-cut-x4.png
node scripts/render-icons.cjs              # (dev server running) the six 3D project icons -> src-art/icons/
python3 scripts/make-atlas.py src-art/panels public/img/corridor-atlas.jpg   # corridor walls, covers, icon-*.webp
npm run score                              # the site's score -> public/audio/score.mp3
```

The 3D project icons are built in code (`src/projects3d/icons.js`); preview them at `/dev/icons.html`.

## The trailer (4K, with sound)

```bash
npm run dev                                                   # in another terminal
node scripts/capture-trailer.cjs trailer-4k.mp4 30 1920 1080 2 2
node scripts/capture-showcase.cjs trailer-4k showcase-4k.mp4  # the vertical laptop cut for phones
```

The recorder steps the page frame by frame (`?capture=1`), so nothing drops or stutters. The trailer adds a projects reel
(`src/projects3d/reel.js`) and a closing card. Its score is synthesised on the page's own timeline and mastered to -14 LUFS. It also writes `<name>-sfx.mp4` and
`<name>-sfx-master.wav`: the same cut with effects only (keys, scans, whooshes, impacts; no drones, choir or drums),
at -18 LUFS, to lay a music track under in an editor. `SCORE_STEM=sfx python3 scripts/make-score.py out.wav` gives that stem alone.

Text lives in `src/content.js`.
