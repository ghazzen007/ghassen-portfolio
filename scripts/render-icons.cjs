// Renders the six 3D project icons (src/projects3d/icons.js) to transparent PNGs in src-art/icons/,
// then scripts/make-atlas.py crops them into public/img/icon-*.webp, the corridor cards and the covers.
//   npm run dev   (in another terminal)
//   node scripts/render-icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ICONS = ['credishield', 'jarvis', 'sentinelle', 'silentlink', 'pfedigest', 'smartspace'];
(async () => {
  const out = path.resolve(__dirname, '../src-art/icons'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const k of ICONS) {
    const p = await b.newPage({ viewport: { width: 560, height: 560 }, deviceScaleFactor: 2 });
    p.on('pageerror', e => console.log('pageerror:', e.message));
    await p.goto(`http://localhost:5173/dev/icons.html?k=${k}&alpha=1&t=1.2&act=1&ry=-0.5`);
    await p.waitForFunction('window.__ready === true', null, { timeout: 120000 });
    await p.screenshot({ path: path.join(out, `${k}.png`), omitBackground: true });
    await p.close(); console.log('icon', k);
  }
  await b.close();
})();
