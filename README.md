# Ghassen Jdidi · cinematic portfolio

A developer portfolio that opens like a film: six comic drawings melt into each other through golden light, the camera glides over Ghassen's shoulder into his monitor, flies down a corridor of pictures inside the letters of his name, rises to reveal **GHASSEN** cut through brushed iron on emerald, then the real Ghassen walks in, the name becomes the logo and his job title swings open. His projects show as 3D icons, on the cards and in the trailer. Below it, a scrollable portfolio built from his CV.

Built with Vite, plain JavaScript and Three.js. The score and sound effects are synthesised in code (`scripts/make-score.py`), so they are original.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

Press **R** to replay the intro, **Esc** or "Skip intro" to skip. People with reduced motion turned on go straight to the finished page.

## Assets

Everything in the film is drawn from one photo of Ghassen (`src-art/doom-suit.png`), so his face is his own:

```bash
python3 scripts/upscale.py                 # cut out + EDSR x4 -> src-art/doom-cut-x4.png
python3 scripts/make-panels.py             # the seven comic drawings -> public/img/p1..p7
node scripts/render-icons.cjs              # (dev server running) the six 3D project icons -> src-art/icons/
python3 scripts/make-atlas.py public/img public/img/corridor-atlas.jpg   # corridor walls, covers, icon-*.webp
```

The 3D project icons are built in code (`src/projects3d/icons.js`); preview them at `/dev/icons.html`.

## The trailer (4K, with sound)

```bash
npm run dev                                                   # in another terminal
node scripts/capture-trailer.cjs trailer-4k.mp4 30 1920 1080 2 2
node scripts/capture-showcase.cjs trailer-4k showcase-4k.mp4  # the vertical laptop cut for phones
```

The recorder steps the page frame by frame (`?capture=1`), so nothing drops or stutters. The trailer adds a projects reel
(`src/projects3d/reel.js`) and a closing card. Its score is synthesised on the page's own timeline and mastered to -14 LUFS.

Text lives in `src/content.js`.
