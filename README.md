# Ghassen Jdidi · cinematic portfolio

A developer portfolio that opens like a film: six comic drawings melt into each other through golden light, the camera glides over Ghassen's shoulder into his monitor, flies down a corridor of pictures inside the letters of his name, rises to reveal **GHASSEN** cut through brushed iron on emerald, then the real Ghassen walks in, the name becomes the logo and his job title swings open. Below it, a scrollable portfolio built from his CV.

Built with Vite, plain JavaScript and Three.js. The score and sound effects are synthesised in code (`scripts/make-score.py`), so they are original.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

Press **R** to replay the intro, **Esc** or "Skip intro" to skip. People with reduced motion turned on go straight to the finished page.

## Assets

Put these in `public/img/` (16:9 JPGs). Until they exist the film uses placeholders:

`eyes.jpg` `tie.jpg` `hands.jpg` `coffee.jpg` `cables.jpg` `lastkey.jpg` `monitor.jpg`, plus project covers `proj-*.jpg`.

The walk: `python3 scripts/key-walk.py walk.mp4 public/video` makes `walk-keyed.mp4` (colour | matte side by side, 60 fps) and `walk.json` (the smoothed path).

Text lives in `src/content.js`.
