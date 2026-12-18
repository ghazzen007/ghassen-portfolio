// Records the intro frame by frame (deterministic, no dropped frames), adds the closing card,
// synthesises the score on the page's own timeline (reel hits, end card), masters it (two-pass loudnorm to -14 LUFS, true peak <= -1 dBTP)
// and muxes everything into one MP4.
//   npm run dev   (in another terminal)
//   node scripts/capture-trailer.cjs out.mp4 [fps=30] [w=1920] [h=1080] [scale=2] [workers=2]
//   scale 2 = 4K: the layout stays 1080p and the pixels double. Frames are kept in <out>-frames/ so a crash resumes.
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const [,, outArg = 'trailer.mp4', fps = '30', w = '1920', h = '1080', scale = '2', workers = '2'] = process.argv;
  const out = path.resolve(outArg), base = out.replace(/\.mp4$/, '');
  const frames = `${base}-frames`; fs.mkdirSync(frames, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async () => {
    const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale });
    p.on('pageerror', e => console.log('pageerror:', e.message));
    await p.goto(`http://localhost:5173/?capture=1&w=${w}&h=${h}&pr=${scale}&fps=${fps}`);
    await p.waitForFunction('window.__ready === true', null, { timeout: 180000 });
    await p.evaluate(() => document.fonts.ready);
    return p;
  };
  const first = await open();
  const T = await first.evaluate('window.__T');
  const total = T.card + 4.2, n = Math.ceil(total * +fps);
  const t0 = Date.now(); let done = 0;
  async function run(p, k) {
    for (let i = k; i < n; i += +workers) {
      const file = path.join(frames, `f${String(i).padStart(5, '0')}.png`);
      if (fs.existsSync(file) && fs.statSync(file).size > 0) { done++; continue; }
      await p.evaluate(t => window.__frame(t), i / +fps);
      let buf;
      for (let tries = 0; !buf; tries++) {     // a heavy frame can take a while on a software GPU: wait, retry
        try { buf = await p.screenshot({ type: 'png', timeout: 0 }); }
        catch (e) { if (tries >= 3) throw e; console.log('retrying frame', i, e.message); }
      }
      fs.writeFileSync(file + '.tmp', buf); fs.renameSync(file + '.tmp', file);
      if (++done % 30 === 0) console.log(`frame ${done}/${n}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  }
  const pages = [first]; for (let k = 1; k < +workers; k++) pages.push(await open());
  await Promise.all(pages.map(run));
  await b.close();

  // sound: synthesise, then master in two passes
  const raw = `${base}-score.wav`, master = `${base}-score-master.wav`;
  const tl = { reel: T.reel, marks: T.marks, card: T.card, total };
  const sc = spawnSync('python3', [path.resolve(__dirname, 'make-score.py'), raw, JSON.stringify(tl)], { stdio: 'inherit' });
  if (sc.status !== 0) process.exit(sc.status);
  const p1 = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'loudnorm=I=-14:TP=-2:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = JSON.parse(p1.stderr.slice(p1.stderr.lastIndexOf('{')));
  const ln = `loudnorm=I=-14:TP=-2:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', raw, '-af', `${ln},alimiter=limit=0.8:level=false`, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', master], { stdio: 'inherit' });

  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', fps, '-i', path.join(frames, 'f%05d.png'), '-i', master,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-tune', 'film', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-t', total.toFixed(3), '-movflags', '+faststart', out], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status);
  console.log('wrote', out, `${total.toFixed(1)}s, ${n} frames`);

  // the same cut with effects only (no drones, choir, drums), quieter, to lay under a music track in an editor
  const fxRaw = `${base}-sfx.wav`, fxMaster = `${base}-sfx-master.wav`, fxOut = `${base}-sfx.mp4`;
  const fx = spawnSync('python3', [path.resolve(__dirname, 'make-score.py'), fxRaw, JSON.stringify(tl)], { stdio: 'inherit', env: { ...process.env, SCORE_STEM: 'sfx' } });
  if (fx.status !== 0) process.exit(fx.status);
  spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', fxRaw, '-af', 'loudnorm=I=-18:TP=-2:LRA=11,alimiter=limit=0.8:level=false',
    '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', fxMaster], { stdio: 'inherit' });
  const r2 = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', out, '-i', fxMaster, '-map', '0:v', '-map', '1:a',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-t', total.toFixed(3), '-movflags', '+faststart', fxOut], { stdio: 'inherit' });
  if (r2.status !== 0) process.exit(r2.status);
  console.log('wrote', fxOut, '(effects only) and', fxMaster);
})();
