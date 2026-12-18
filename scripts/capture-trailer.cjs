// Records the intro frame by frame (deterministic, no dropped frames) and muxes it with the score.
//   npm run dev   (in another terminal)
//   node scripts/capture-trailer.cjs out.mp4 [fps=30] [w=1920] [h=1080] [scale=2]   (scale 2 = 4K: the layout stays 1080p, pixels double)
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const path = require('path');
(async () => {
  const [,, out = 'trailer.mp4', fps = '30', w = '1920', h = '1080', scale = '2'] = process.argv;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale });
  p.on('pageerror', e => console.log('pageerror:', e.message));
  await p.goto(`http://localhost:5173/?capture=1&w=${w}&h=${h}&pr=${scale}`);
  await p.waitForFunction('window.__ready === true', null, { timeout: 180000 });
  const T = await p.evaluate('window.__T');
  const total = T.card + 4.2;
  const n = Math.ceil(total * +fps);
  const video = path.resolve(out.replace(/\.mp4$/, '') + '-silent.mp4');
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', fps, '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-tune', 'film', '-profile:v', 'high', '-level', '5.1', video]);
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    await p.evaluate(t => window.__frame(t), i / +fps);
    let buf;
    for (let tries = 0; !buf; tries++) {                 // a heavy frame can take a while on a software GPU: wait, retry
      try { buf = await p.screenshot({ type: 'png', timeout: 0 }); }
      catch (e) { if (tries >= 3) throw e; console.log('retrying frame', i, e.message); }
    }
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 30 === 0) console.log(`frame ${i}/${n}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await b.close();
  const score = path.resolve(out.replace(/\.mp4$/, '') + '-score.wav');
  execFileSync('python3', [path.resolve(__dirname, 'make-score.py'), score, String(total - T.end + 1)]);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', video, '-i', score, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '320k', '-shortest', '-movflags', '+faststart', path.resolve(out)]);
  console.log('wrote', out, `${total.toFixed(1)}s`);
})();
