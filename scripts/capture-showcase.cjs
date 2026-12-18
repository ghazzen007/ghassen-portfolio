// Records the vertical laptop showcase from the trailer's frames, then adds the trailer's mastered score.
//   node scripts/capture-showcase.cjs <trailer-base> out.mp4 [w=1080] [h=1920] [scale=2] [workers=2]
//   <trailer-base> is what capture-trailer.cjs wrote: <base>-frames/ and <base>-score-master.wav
//   Stills only:  STILLS=1.0,12.5,25 node scripts/capture-showcase.cjs <trailer-base> /tmp/x
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path');

(async () => {
  const [,, baseArg, outArg, w = '1080', h = '1920', scale = '2', workers = '2'] = process.argv;
  const base = path.resolve(baseArg), out = path.resolve(outArg), FPS = 30;
  const framesDir = `${base}-frames`;
  const N = fs.readdirSync(framesDir).filter(f => /^f\d+\.png$/.test(f)).length;
  const root = path.resolve(__dirname, '..');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const p = u.startsWith('/frames/') ? path.join(framesDir, u.slice(8)) : path.join(root, u);
    if (!(p.startsWith(root) || p.startsWith(framesDir)) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}/showcase/index.html?n=${N}&fps=${FPS}&pr=${scale}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async () => {
    const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale });
    p.on('pageerror', e => console.log('pageerror:', e.message));
    p.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()); });
    await p.goto(url);
    await p.waitForFunction('window.READY === true', null, { timeout: 120000 });
    return p;
  };
  const first = await open();
  const dur = await first.evaluate('window.DURATION');

  if (process.env.STILLS) {                       // key frames to look at before rendering everything
    fs.mkdirSync(out, { recursive: true });
    for (const t of process.env.STILLS.split(',')) {
      await first.evaluate(t => window.renderAt(t), +t);
      await first.screenshot({ path: path.join(out, `still-${t}.png`), timeout: 0 });
    }
    await b.close(); srv.close(); return;
  }

  const n = Math.round(dur * FPS), frames = `${out.replace(/\.mp4$/, '')}-frames`;
  fs.mkdirSync(frames, { recursive: true });
  const t0 = Date.now(); let done = 0;
  async function run(p, k) {
    for (let i = k; i < n; i += +workers) {
      const file = path.join(frames, `f${String(i).padStart(5, '0')}.png`);
      if (fs.existsSync(file) && fs.statSync(file).size > 0) { done++; continue; }
      await p.evaluate(t => window.renderAt(t), i / FPS);
      const buf = await p.screenshot({ type: 'png', timeout: 0 });
      fs.writeFileSync(file + '.tmp', buf); fs.renameSync(file + '.tmp', file);
      if (++done % 30 === 0) console.log(`frame ${done}/${n}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  }
  const pages = [first]; for (let k = 1; k < +workers; k++) pages.push(await open());
  await Promise.all(pages.map(run));
  await b.close(); srv.close();
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%05d.png'),
    '-i', `${base}-score-master.wav`, '-af', `afade=t=out:st=${(dur - 1.0).toFixed(2)}:d=1.0`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-tune', 'film', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-t', dur.toFixed(3), '-movflags', '+faststart', out], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status);
  console.log('wrote', out, `${dur.toFixed(1)}s, ${n} frames`);
})();
