// The opening, about 10.9 s, before the flight through the title:
//   K  0.0-1.7   macro on the keyboard in the dark; he starts typing "jarvis --analyze ghassen"
//   A  1.7-4.15  Ghassen at his desk (one still photo, a slow rigid push: nothing warps); the command types
//                itself in a HUD console
//   E  4.15      cut on the action to the Enter key: ENTER at 4.4. The camera cranes up to the monitor
//   I  6.6-9.0   the monitor runs an identity analysis: his photo prints line by line and stays still,
//                his details decode, 99.8 % match, IDENTITY CONFIRMED
//   D  9.0-10.9  the screen opens onto the corridor, already flying, and the camera dives in. At 10.9 the
//                screen fills the frame exactly and the film cuts to the corridor camera: no jump
// The typing schedule and every beat are exported so the score lands on them.
import * as THREE from 'three';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import { buildDesk, SCREEN } from './desk.js';

export const BOOT = {
  k: 0, a: 1.7, e: 4.15, enter: 4.4, id: 6.6, dive: 9.0, live: 9.4, total: 10.9,
  // the identity analysis on the monitor
  panels: 4.6, print0: 5.9, print1: 7.5, fields: 6.4, match0: 6.7, match1: 8.0, ok: 8.05, hello: 8.25, launch: 8.75, launch1: 9.35,
};
// the corridor is already flying on the monitor when the screen opens: title time 0 = BOOT.live
BOOT.lead = BOOT.total - BOOT.live;
const CMD = 'jarvis --analyze ghassen';

// a human typing rhythm: deterministic jitter, a breath before the name
function schedule() {
  const out = []; let t = 0.32; let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const ch of CMD) {
    out.push({ t: +t.toFixed(3), ch });
    t += ch === ' ' ? 0.2 : 0.085 + rnd() * 0.075;
    if (ch === 'e' && out.length > 15 && out.length < 18) t += 0.28;
  }
  out.push({ t: BOOT.enter, ch: '\n' });
  return out;
}
export const TYPING = schedule();

const EM = '#29f0a4', GOLD = '#ffc861';
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => 1 - Math.pow(1 - clamp01(x), 3);
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=<>/';
// text that resolves from random glyphs, left to right
function decode(text, p, salt = 0) {
  const n = text.length, shown = Math.floor(p * n);
  let s = text.slice(0, shown);
  for (let i = shown; i < Math.min(n, shown + 4); i++) s += text[i] === ' ' ? ' ' : GLYPHS[Math.floor(hash(i * 13.1 + salt + Math.floor(p * 40)) * GLYPHS.length)];
  return p <= 0 ? '' : s;
}

// the desk photo: a rigid crop that pushes in (no depth warp), with the two monitors in it showing live content
const photoFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tImg; uniform sampler2D tMatte; uniform float hasMatte;
  uniform float imgAsp; uniform float view; uniform vec3 cam; uniform float flick; uniform float expo;
  uniform mat3 scrH1; uniform mat3 scrH2; uniform sampler2D tScr1; uniform sampler2D tScr2; uniform float hasScr;
  // a monitor in the photo shows live content: image uv -> screen uv through a homography
  vec3 screenOver(vec3 c, vec2 iuv, mat3 Hm, sampler2D t){
    vec3 h = Hm * vec3(iuv, 1.0); vec2 st = h.xy / h.z;
    if (st.x < 0.0 || st.x > 1.0 || st.y < 0.0 || st.y > 1.0) return c;
    float e = smoothstep(0.0, 0.006, min(min(st.x, 1.0 - st.x), min(st.y, 1.0 - st.y)));
    vec3 u = texture2D(t, st).rgb * 1.12 + c * 0.04;       // the panel glows; a trace of the room's reflection stays
    return mix(c, u, e);
  }
  void main(){
    vec2 p = vUv - 0.5;
    if (view > imgAsp) p.y *= imgAsp / view; else p.x *= view / imgAsp;
    vec2 iuv = cam.xy + p / cam.z;
    iuv.y = min(iuv.y, 0.9995);
    vec3 c = texture2D(tImg, iuv).rgb;
    float m = hasMatte > 0.5 ? texture2D(tMatte, iuv).r : 1.0;
    if (hasScr > 0.5) { c = screenOver(c, iuv, scrH1, tScr1); c = screenOver(c, iuv, scrH2, tScr2); }
    c *= expo * (1.0 + flick * m);
    gl_FragColor = vec4(c, 1.0);
  }`;

function loadTex(url) {
  return new Promise(res => new THREE.TextureLoader().load(url, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; res(t);
  }, undefined, () => res(null)));
}
const loadJson = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
const loadImg = url => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });

export async function buildBoot({ base, renderer, hud, uiScale = 1, barsOn = () => true }) {
  await Promise.all(['500 20px "JetBrains Mono"', '700 20px "JetBrains Mono"', '800 20px Inter', '600 20px Inter', '400 20px Anton'].map(f => document.fonts.load(f)));
  const [heroTex, heroMatte, heroInfo, portrait, idMesh] = await Promise.all([
    loadTex(`${base}img/hero-desk.jpg`), loadTex(`${base}img/hero-desk-matte.jpg`), loadJson(`${base}img/hero-desk.json`),
    loadImg(`${base}img/id-portrait.jpg`), loadJson(`${base}img/id-mesh.json`),
  ]);
  if (heroMatte) heroMatte.colorSpace = THREE.NoColorSpace;

  const desk = buildDesk({ renderer, typing: TYPING, uiScale });

  // ---------- the photo shot ----------
  const blank = new THREE.DataTexture(new Uint8Array([2, 4, 4, 255]), 1, 1); blank.needsUpdate = true;
  const pu = {
    tImg: { value: heroTex || blank }, tMatte: { value: heroMatte || blank }, hasMatte: { value: heroMatte ? 1 : 0 },
    imgAsp: { value: heroTex && heroTex.image ? heroTex.image.width / heroTex.image.height : 16 / 9 }, view: { value: 16 / 9 },
    cam: { value: new THREE.Vector3(0.5, 0.5, 1) }, flick: { value: 0 }, expo: { value: 1 },
    scrH1: { value: new THREE.Matrix3() }, scrH2: { value: new THREE.Matrix3() }, tScr1: { value: blank }, tScr2: { value: blank }, hasScr: { value: 0 },
  };
  const photoScene = new THREE.Scene();
  photoScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: pu, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`, fragmentShader: photoFrag,
  })));
  const photoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // where his face is in the hero photo (from the face landmarker), for the HUD reticle
  const heroFace = heroInfo && heroInfo.face ? heroInfo.face : { cx: 0.36, cy: 0.36, w: 0.08 };

  // the monitors in the photo: the right one is the assistant's terminal (the same canvas as the desk monitor),
  // the left one a code editor that scrolls. Corners come from hero-desk.json (TL TR BR BL, normalised, y down).
  function homography(src, dst) {
    const A = [], bb = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); bb.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); bb.push(v);
    }
    for (let c = 0; c < 8; c++) {                       // Gauss-Jordan with partial pivoting
      let piv = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]]; [bb[c], bb[piv]] = [bb[piv], bb[c]];
      for (let r = 0; r < 8; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
        bb[r] -= f * bb[c];
      }
    }
    const h = bb.map((v, i) => v / A[i][i]);
    return new THREE.Matrix3().set(h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1);
  }
  const code = document.createElement('canvas'); code.width = 1280; code.height = 720;
  const codeTex = new THREE.CanvasTexture(code); codeTex.colorSpace = THREE.SRGBColorSpace; codeTex.anisotropy = 8;
  const CODE = [
    ['c', '// jarvis/src/assistant.ts'], ['n', ''],
    ['k', "import"], ['p', " { route } "], ['k', "from"], ['s', " './router'"], ['n', ''],
    ['k', "import"], ['p', " { speak, listen } "], ['k', "from"], ['s', " './voice'"], ['n', ''],
    ['n', ''],
    ['k', 'export async function'], ['f', ' assistant'], ['p', '(input: '], ['t', 'string'], ['p', ') {'], ['n', ''],
    ['p', '  const intent = '], ['k', 'await'], ['f', ' route'], ['p', '(input);'], ['c', '   // tasks · mail · research'], ['n', ''],
    ['k', '  switch'], ['p', ' (intent.kind) {'], ['n', ''],
    ['k', '    case'], ['s', " 'task'"], ['p', ':     '], ['k', 'return'], ['p', ' tasks.'], ['f', 'add'], ['p', '(intent);'], ['n', ''],
    ['k', '    case'], ['s', " 'email'"], ['p', ':    '], ['k', 'return'], ['p', ' gmail.'], ['f', 'draft'], ['p', '(intent);'], ['n', ''],
    ['k', '    case'], ['s', " 'research'"], ['p', ': '], ['k', 'return'], ['f', ' research'], ['p', '(intent.query, { sources: '], ['k', 'true'], ['p', ' });'], ['n', ''],
    ['k', '    case'], ['s', " 'clients'"], ['p', ':  '], ['k', 'return'], ['f', ' clientHunter'], ['p', '(intent.city);'], ['n', ''],
    ['k', '    default'], ['p', ':        '], ['k', 'return'], ['p', ' llm.'], ['f', 'chat'], ['p', '(input, { model: '], ['f', 'pick'], ['p', '(intent) });'], ['n', ''],
    ['p', '  }'], ['n', ''], ['p', '}'], ['n', ''], ['n', ''],
    ['k', 'export function'], ['f', ' pick'], ['p', '(intent: '], ['t', 'Intent'], ['p', ') {'], ['n', ''],
    ['c', '  // Claude for reasoning, Groq when speed matters, Gemini for long context'], ['n', ''],
    ['k', '  if'], ['p', ' (intent.realtime) '], ['k', 'return'], ['s', " 'groq'"], ['p', ';'], ['n', ''],
    ['k', '  return'], ['p', ' intent.tokens > 200_000 ? '], ['s', "'gemini'"], ['p', ' : '], ['s', "'claude'"], ['p', ';'], ['n', ''],
    ['p', '}'], ['n', ''], ['n', ''],
    ['k', 'export async function'], ['f', ' onVoice'], ['p', '() {'], ['n', ''],
    ['p', '  const heard = '], ['k', 'await'], ['f', ' listen'], ['p', '({ lang: '], ['s', "'auto'"], ['p', ' });'], ['n', ''],
    ['p', '  const reply = '], ['k', 'await'], ['f', ' assistant'], ['p', '(heard.text);'], ['n', ''],
    ['k', '  await'], ['f', ' speak'], ['p', '(reply, { voice: '], ['s', "'nova'"], ['p', ' });'], ['n', ''],
    ['p', '}'], ['n', ''],
  ];
  const COL = { c: '#6b8f80', k: '#ff7ab2', p: '#e6f1ec', s: '#ffc861', f: '#29f0a4', t: '#7fd3ff' };
  const codeLines = (() => { const L = [[]]; for (const [k, v] of CODE) { if (k === 'n') L.push([]); else L[L.length - 1].push([k, v]); } return L; })();
  let lastCode = -1;
  function drawCode(t) {
    const f = Math.round(t * 30); if (f === lastCode) return; lastCode = f;
    const c = code.getContext('2d');
    c.fillStyle = '#0a1110'; c.fillRect(0, 0, 1280, 720);
    c.fillStyle = '#0e1917'; c.fillRect(0, 0, 230, 720);
    c.fillStyle = '#132420'; c.fillRect(0, 0, 1280, 44);
    c.font = '500 20px "JetBrains Mono"'; c.fillStyle = '#9fb8ae'; c.fillText('assistant.ts', 250, 29); c.fillText('EXPLORER', 20, 29);
    ['src', '  assistant.ts', '  router.ts', '  voice.ts', '  tools', '    gmail.ts', '    calendar.ts', '    research.ts', '  clientHunter.ts'].forEach((n, i) => {
      c.fillStyle = i === 1 ? '#29f0a4' : '#7d958b'; c.fillText(n, 16, 80 + i * 30);
    });
    const lh = 33, scroll = Math.max(0, t - BOOT.a) * 9;
    c.save(); c.beginPath(); c.rect(230, 44, 1050, 676); c.clip();
    c.font = '500 22px "JetBrains Mono"';
    codeLines.forEach((line, i) => {
      const y = 84 + i * lh - scroll;
      if (y < 30 || y > 760) return;
      c.fillStyle = '#3f5a50'; c.textAlign = 'right'; c.fillText(String(i + 1), 290, y); c.textAlign = 'left';
      let x = 312;
      for (const [k, v] of line) { c.fillStyle = COL[k]; c.fillText(v, x, y); x += c.measureText(v).width; }
    });
    c.restore();
    codeTex.needsUpdate = true;
  }
  const screens = (heroInfo && heroInfo.screens) || [];
  const DST = [[0, 1], [1, 1], [1, 0], [0, 0]];
  const toUv = q => q.map(([x, y]) => [x, 1 - y]);
  const grow = (q, k) => { const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4; return q.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); };
  for (const sc of screens) {
    const H = homography(grow(toUv(sc.quad), 1.012), DST);
    if (sc.src === 'ui') { pu.scrH1.value.copy(H); pu.tScr1.value = desk.uiTex; }
    else { pu.scrH2.value.copy(H); pu.tScr2.value = codeTex; }
  }
  pu.hasScr.value = screens.length ? 1 : 0;

  // ---------- one camera move from the Enter key to inside the screen ----------
  // A single spline (so the direction never kinks), travelled with a speed profile that is continuous
  // everywhere: a creep on the key, a crane up to the monitor, a slow push while the analysis runs,
  // then the dive, which comes to rest exactly where the screen fills the frame.
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const fillZ = SCREEN.center.z + (SCREEN.h / 2) / Math.tan(THREE.MathUtils.degToRad(15));   // the screen fills a 30-degree frame
  const kPath = { from: [V(-10.5, 4.6, 8.8), V(-3.2, 0.45, -0.4)], to: [V(-5.6, 4.1, 8.2), V(1.2, 0.45, -0.4)] };
  const enterPos = desk.keyWorld('Enter');
  const C = SCREEN.center;
  const camPath = new THREE.CatmullRomCurve3([
    V(12.6, 3.4, 6.2), V(12.1, 4.3, 7.9), V(9.4, 6.9, 13.1), V(4.6, 11.4, 18.0),
    V(-1.3, C.y + 0.5, 18.6), V(0.5, C.y + 0.1, 11.8), V(0, C.y, fillZ),
  ], false, 'centripetal');
  const lookPath = new THREE.CatmullRomCurve3([
    enterPos.clone().add(V(-0.6, 0, -0.3)), enterPos.clone().add(V(-1.5, 0.35, -1.1)), V(0.6, 14.6, -25), V(-0.8, 15.4, -27),
    C.clone().add(V(-1.7, 0.15, 0)), C.clone().add(V(1.1, 0.02, 0)), C.clone(),
  ], false, 'centripetal');
  // arc length at each spline parameter, to move at a chosen speed and to find the keyframes' distances
  const NS = 4000, arc = new Float32Array(NS + 1);
  { const a = new THREE.Vector3(), b = new THREE.Vector3(); camPath.getPoint(0, a); for (let i = 1; i <= NS; i++) { camPath.getPoint(i / NS, b); arc[i] = arc[i - 1] + a.distanceTo(b); a.copy(b); } }
  const sAt = u => arc[Math.round(u * NS)];
  const uAt = s => { let lo = 0, hi = NS; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arc[m] < s) lo = m; else hi = m; } const f = (s - arc[lo]) / Math.max(1e-6, arc[hi] - arc[lo]); return (lo + clamp01(f)) / NS; };
  const S4 = sAt(4 / 6), S5 = sAt(5 / 6), S6 = arc[NS];
  // one leg: covers `len` in `dur` seconds, from speed v0 to speed v1, with a smooth bump in between
  function leg(dur, len, v0, v1) {
    const K = 2 * (len - dur * (v0 + v1) / 2) / dur;
    const n = 600, tab = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / n, S = x * x * (3 - 2 * x);
      tab[i + 1] = tab[i] + (v0 * (1 - S) + v1 * S + K * Math.sin(Math.PI * x) ** 2) * dur / n;
    }
    const k = len / tab[n];
    return t => { const f = clamp01(t / dur) * n, i = Math.min(n - 1, Math.floor(f)); return (tab[i] + (tab[i + 1] - tab[i]) * (f - i)) * k; };
  }
  const vCreep = 1.1, vPush = (S5 - S4) / (BOOT.dive - BOOT.id);
  const legRise = leg(BOOT.id - BOOT.e, S4, vCreep, vPush);
  const legDive = leg(BOOT.total - BOOT.dive, S6 - S5, vPush, 0);
  function camS(t) {
    if (t < BOOT.id) return legRise(t - BOOT.e);
    if (t < BOOT.dive) return S4 + vPush * (t - BOOT.id);
    return S5 + legDive(t - BOOT.dive);
  }
  const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();

  // ---------- HUD (2D canvas over the photo shot, crisp at any pixel ratio) ----------
  const g = hud.getContext('2d');
  let HW = 1920, HH = 1080, PR = 1;
  function sizeHud(w, h, pr) {
    HW = w; HH = h; PR = pr;
    hud.width = Math.round(w * pr); hud.height = Math.round(h * pr);
    hud.style.height = `${h}px`;
  }
  const S = () => HW / 1920;            // design space is 1920x1080
  function txt(s, x, y, size, color, weight = 500, font = '"JetBrains Mono", monospace', align = 'left', alpha = 1, ctx = g) {
    if (!s || alpha <= 0) return;
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.font = `${weight} ${size}px ${font}`; ctx.fillText(s, x, y); ctx.globalAlpha = 1;
  }
  function bracket(x, y, w, h, len, color, alpha, lw = 2, ctx = g) {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
      ctx.moveTo(cx + dx * len, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * len);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  function panel(x, y, w, h, p, title) {
    const a = sm(0, 0.25, p);
    if (a <= 0) return;
    const ww = w * ease(p / 0.35);
    g.globalAlpha = 0.55 * a; g.fillStyle = 'rgba(3,18,13,0.72)'; g.fillRect(x, y, ww, h); g.globalAlpha = 1;
    g.globalAlpha = a; g.strokeStyle = EM; g.lineWidth = 1.5; g.strokeRect(x + 0.5, y + 0.5, ww, h);
    g.fillStyle = EM; g.fillRect(x, y, ww, 3); g.globalAlpha = 1;
    if (title) txt(decode(title, sm(0.1, 0.5, p), x), x + 16, y + 30, 17, EM, 700, undefined, 'left', a);
  }
  const typedAt = t => TYPING.filter(k => k.ch !== '\n' && k.t <= t).map(k => k.ch).join('');

  function drawSlate(t) {
    const a = sm(0.2, 0.6, t) * (1 - sm(BOOT.a - 0.15, BOOT.a, t));
    const s = '02:14 AM  ·  ARIANA, TUNISIA';
    txt(s.slice(0, Math.floor(sm(0.25, 1.1, t) * s.length)), 64, 1048, 22, 'rgba(255,255,255,.82)', 500, undefined, 'left', a);
    txt('THE NIGHT BEFORE THE INTERNSHIP SEASON', 1856, 1048, 18, GOLD, 500, undefined, 'right', a * sm(0.7, 1.2, t));
  }

  function drawHeroHud(t) {
    const p = t - BOOT.a, out = 1 - sm(BOOT.e - 0.2, BOOT.e - 0.02, t);
    // the console mirrors what he types, key for key
    const cx = 1290, cy = 690;
    panel(cx, cy, 560, 170, p * 1.6, 'JARVIS  //  SESSION 0x2A');
    const typed = typedAt(t);
    txt('ghassen@esprit:~$', cx + 18, cy + 78, 20, 'rgba(255,255,255,.55)', 500, undefined, 'left', sm(0.15, 0.3, p) * out);
    const caret = Math.floor(t * 2.4) % 2 ? '' : '▍';
    txt(typed + caret, cx + 18, cy + 112, 26, '#e9fff5', 700, undefined, 'left', sm(0.15, 0.3, p) * out);
    txt(typed.length >= CMD.length ? 'waiting for ENTER' : 'listening…', cx + 18, cy + 148, 17, GOLD, 500, undefined, 'left', sm(0.3, 0.5, p) * out);
    // reticle on his face
    const c = pu.cam.value, zz = c.z, cx0 = c.x, cy0 = c.y;
    const fx = (0.5 + (heroFace.cx - cx0) * zz) * 1920, fy = (0.5 - ((1 - heroFace.cy) - cy0) * zz) * 1080, fw = heroFace.w * 1920 * 1.5 * zz;
    const lock = ease((p - 0.6) / 0.5);
    const r = fw * (1.9 - 0.9 * lock);
    bracket(fx - r / 2, fy - r / 2, r, r, 22, EM, sm(0.5, 0.7, p) * out, 2);
    txt(lock > 0.98 ? 'SUBJECT LOCKED' : 'TRACKING', fx - r / 2, fy + r / 2 + 24, 15, EM, 700, undefined, 'left', sm(0.6, 0.8, p) * out);
    // system strip, on the dark wall
    const sx = 60, sy = 150;
    panel(sx, sy, 300, 150, (p - 0.45) * 1.6, 'SYSTEM');
    const rows = [['CPU', 0.18 + 0.05 * Math.sin(t * 9)], ['MEM', 0.42], ['NET', 0.73 + 0.03 * Math.sin(t * 5)]];
    rows.forEach(([k, v], i) => {
      const a = sm(0.7 + i * 0.12, 0.9 + i * 0.12, p) * out;
      txt(k, sx + 18, sy + 66 + i * 28, 16, 'rgba(255,255,255,.7)', 500, undefined, 'left', a);
      g.globalAlpha = a; g.fillStyle = 'rgba(41,240,164,.18)'; g.fillRect(sx + 70, sy + 56 + i * 28, 200, 10);
      g.fillStyle = EM; g.fillRect(sx + 70, sy + 56 + i * 28, 200 * v * ease((p - 0.8) / 0.6), 10); g.globalAlpha = 1;
    });
    txt('FULL-STACK  ·  AI AUTOMATION', 1840, 1048, 18, 'rgba(255,255,255,.75)', 500, undefined, 'right', sm(0.4, 0.8, p) * out);
  }

  // ---------- the monitor: terminal, then the identity analysis ----------
  const ug = desk.ui.getContext('2d');
  const US = desk.ui.width / 1920;
  // the portrait frame and the data column, in the 1920x1080 design space
  const FX = 110, FY = 184, FW = 560, FH = 700, RX = 770, RW = 1040;
  // a coarse emerald "raw read" of the portrait, shown in the band the scanner is still resolving
  const pix = document.createElement('canvas'); pix.width = FW * US; pix.height = FH * US;
  if (portrait) {
    const small = document.createElement('canvas'); small.width = 56; small.height = 70;
    small.getContext('2d').drawImage(portrait, 0, 0, 56, 70);
    const pg = pix.getContext('2d'); pg.imageSmoothingEnabled = false;
    pg.fillStyle = '#0a5a3c'; pg.fillRect(0, 0, pix.width, pix.height);
    pg.globalCompositeOperation = 'luminosity'; pg.drawImage(small, 0, 0, pix.width, pix.height);
    pg.globalCompositeOperation = 'source-over';
    pg.fillStyle = 'rgba(0,0,0,.35)';
    const cell = pix.width / 56;
    for (let i = 1; i < 56; i++) pg.fillRect(Math.round(i * cell), 0, Math.max(1, US), pix.height);
    for (let i = 1; i < 70; i++) pg.fillRect(0, Math.round(i * cell), pix.width, Math.max(1, US));
  }
  const pts = idMesh ? idMesh.pts.map(([x, y]) => [FX + x * FW, FY + y * FH]) : [];
  const meanOf = grp => { const ids = idMesh && idMesh.groups[grp]; if (!ids || !ids.length) return null; return [ids.reduce((s, j) => s + pts[j][0], 0) / ids.length, ids.reduce((s, j) => s + pts[j][1], 0) / ids.length]; };
  const eyes = [meanOf('FACE_LANDMARKS_LEFT_IRIS'), meanOf('FACE_LANDMARKS_RIGHT_IRIS')].filter(Boolean);
  const KEYPTS = [33, 133, 362, 263, 1, 61, 291, 152, 10, 234, 454, 168, 4, 0, 17].filter(i => pts[i]);
  const faceBox = (() => {
    if (!pts.length) return null;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { x0: Math.min(...xs) - 18, x1: Math.max(...xs) + 18, y0: Math.min(...ys) - 40, y1: Math.max(...ys) + 14 };
  })();
  const FIELDS = [
    ['SUBJECT', 'GHASSEN JDIDI'], ['ROLE', 'FULL-STACK · AI AUTOMATION'], ['BASE', 'ARIANA, TUNISIA'],
    ['SCHOOL', 'ESPRIT SCHOOL OF BUSINESS'], ['STATUS', 'OPEN TO AN INTERNSHIP'], ['FROM', 'FEBRUARY 2027'],
  ];
  const B = BOOT;

  function drawTerminal(c, t, a) {
    if (a <= 0) return;
    c.globalAlpha = a;
    c.font = '500 40px "JetBrains Mono"';
    c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText('~$', 70, 150);
    c.fillStyle = '#e9fff5'; c.fillText(typedAt(t) + (t < B.enter && Math.floor(t * 2.4) % 2 ? '▍' : ''), 140, 150);
    const done = typedAt(t).length >= CMD.length;
    c.font = '500 30px "JetBrains Mono"'; c.fillStyle = 'rgba(255,255,255,.4)';
    ['identity module    ready', 'biometric capture  ready', 'profile store      ready'].forEach((s, i) => c.fillText(s, 70, 240 + i * 50));
    c.font = '700 38px "JetBrains Mono"'; c.fillStyle = done ? GOLD : 'rgba(255,255,255,.5)';
    c.fillText(done ? 'press ENTER to run the analysis' : 'listening…', 70, 970);
    c.globalAlpha = 1;
  }

  function drawIdentity(c, t, a) {
    if (a <= 0) return;
    c.globalAlpha = a;
    // the command, now a header line
    c.font = '500 26px "JetBrains Mono"';
    c.fillStyle = 'rgba(255,255,255,.45)'; c.fillText('~$', 70, 112);
    c.fillStyle = '#cfeee2'; c.fillText(CMD, 116, 112);
    const cw = c.measureText(CMD).width;
    c.fillStyle = t < B.ok ? EM : GOLD;
    c.fillText(t < B.ok ? `●  running  ${(Math.max(0, t - B.enter)).toFixed(2)}s` : '✓  done', 116 + cw + 28, 112);

    // --- the portrait frame ---
    const fin = ease((t - B.panels) / 0.6);
    c.fillStyle = '#050d0b'; c.fillRect(FX, FY, FW, FH);
    // empty capture grid
    c.strokeStyle = `rgba(41,240,164,${0.07 * fin})`; c.lineWidth = 1;
    c.beginPath();
    for (let x = FX; x <= FX + FW; x += 40) { c.moveTo(x, FY); c.lineTo(x, FY + FH * fin); }
    for (let y = FY; y <= FY + FH * fin; y += 40) { c.moveTo(FX, y); c.lineTo(FX + FW, y); }
    c.stroke();
    const q = clamp01((t - B.print0) / (B.print1 - B.print0));
    const qe = q < 1 ? q * q * (3 - 2 * q) * 0.25 + q * 0.75 : 1;           // near-constant scan speed, soft ends
    const yb = FY + FH * qe;
    c.save(); c.beginPath(); c.rect(FX, FY, FW, FH); c.clip();
    // ahead of the scanner: his landmarks as a faint wire mesh
    const meshA = sm(B.panels + 0.4, B.panels + 0.9, t) * (1 - sm(B.print1 - 0.1, B.print1 + 0.2, t));
    if (idMesh && meshA > 0) {
      c.globalAlpha = a * 0.3 * meshA; c.strokeStyle = EM; c.lineWidth = 1; c.beginPath();
      for (const [i, j] of idMesh.edges) {
        const A = pts[i], Bp = pts[j];
        if (Math.min(A[1], Bp[1]) < yb) continue;
        c.moveTo(A[0], A[1]); c.lineTo(Bp[0], Bp[1]);
      }
      c.stroke(); c.globalAlpha = a;
    }
    if (portrait && q > 0) {
      const band = 64;
      const yc = Math.max(FY, yb - band);
      const ph = portrait.height;
      if (yc > FY) c.drawImage(portrait, 0, 0, portrait.width, (yc - FY) / FH * ph, FX, FY, FW, yc - FY);
      if (yb > yc) c.drawImage(pix, 0, (yc - FY) / FH * pix.height, pix.width, (yb - yc) / FH * pix.height, FX, yc, FW, yb - yc);
      if (q < 1) {
        // the freshly printed rows are still a little emerald, then settle
        const gr = c.createLinearGradient(0, yc - 150, 0, yc);
        gr.addColorStop(0, 'rgba(41,240,164,0)'); gr.addColorStop(1, 'rgba(41,240,164,0.22)');
        c.fillStyle = gr; c.fillRect(FX, yc - 150, FW, 150);
        const gl = c.createLinearGradient(0, yb - 46, 0, yb);
        gl.addColorStop(0, 'rgba(120,255,200,0)'); gl.addColorStop(1, 'rgba(120,255,200,0.45)');
        c.fillStyle = gl; c.fillRect(FX, yb - 46, FW, 46);
        c.fillStyle = '#d8fff0'; c.fillRect(FX, yb - 1.5, FW, 3);
      }
    }
    // once printed: the face box, the eyes lock, a few landmarks flash and fade
    if (q >= 1 && faceBox) {
      const k = ease((t - B.print1) / 0.35);
      const grow = 1 + 0.12 * (1 - k);
      const cx = (faceBox.x0 + faceBox.x1) / 2, cy = (faceBox.y0 + faceBox.y1) / 2, w = (faceBox.x1 - faceBox.x0) * grow, h = (faceBox.y1 - faceBox.y0) * grow;
      bracket(cx - w / 2, cy - h / 2, w, h, 34, EM, a * k * (1 - 0.6 * sm(B.ok + 0.3, B.ok + 0.8, t)), 2.5, c);
      const dotsA = sm(B.print1, B.print1 + 0.15, t) * (1 - sm(B.ok - 0.2, B.ok + 0.3, t));
      if (dotsA > 0) {
        c.globalAlpha = a * dotsA; c.fillStyle = '#c8ffe8';
        KEYPTS.forEach((i, n) => { const r = 3.5 * sm(B.print1 + n * 0.02, B.print1 + n * 0.02 + 0.12, t); if (r > 0) { c.beginPath(); c.arc(pts[i][0], pts[i][1], r, 0, 7); c.fill(); } });
        c.globalAlpha = a;
      }
      eyes.forEach(([x, y], i) => {
        const lk = ease((t - B.print1 - 0.1 - i * 0.08) / 0.3);
        const r = 64 - 34 * lk;
        bracket(x - r, y - r * 0.75, r * 2, r * 1.5, 10, GOLD, a * sm(B.print1 + 0.05, B.print1 + 0.2, t) * (1 - 0.5 * sm(B.ok + 0.3, B.ok + 0.8, t)), 2, c);
      });
    }
    c.restore();
    // frame border + labels
    bracket(FX - 10, FY - 10, FW + 20, FH + 20, 40 * fin, EM, a * fin, 3, c);
    c.font = '700 20px "JetBrains Mono"'; c.fillStyle = EM;
    c.fillText(decode('CAPTURE 01  ·  FRONTAL', sm(B.panels + 0.1, B.panels + 0.6, t), 3), FX, FY - 26);
    c.fillStyle = 'rgba(255,255,255,.45)'; c.textAlign = 'right';
    c.fillText(q > 0 && q < 1 ? `READING  ${Math.round(q * 100)}%` : q >= 1 ? 'READ  100%' : '', FX + FW, FY - 26);
    c.textAlign = 'left';
    if (t >= B.ok) {
      const k = ease((t - B.ok) / 0.25);
      c.globalAlpha = a * k;
      c.fillStyle = 'rgba(8,20,16,.82)'; c.fillRect(FX + 18, FY + FH - 70, 250, 50);
      c.strokeStyle = GOLD; c.lineWidth = 2; c.strokeRect(FX + 18, FY + FH - 70, 250, 50);
      c.font = '700 26px "JetBrains Mono"'; c.fillStyle = GOLD; c.fillText('✓ VERIFIED', FX + 38, FY + FH - 36);
      c.globalAlpha = a;
    }

    // --- the data column ---
    const hin = ease((t - B.panels - 0.15) / 0.5);
    c.font = '700 22px "JetBrains Mono"'; c.fillStyle = EM;
    c.fillText(decode('JARVIS  ·  BIOMETRIC IDENTITY', sm(B.panels + 0.1, B.panels + 0.5, t), 9), RX, 190);
    c.globalAlpha = a * hin;
    c.font = '800 76px Inter'; c.fillStyle = '#ffffff'; c.fillText('IDENTITY ANALYSIS', RX + (1 - hin) * 30, 268);
    c.globalAlpha = a;
    c.fillStyle = 'rgba(41,240,164,.5)'; c.fillRect(RX, 296, RW * ease((t - B.panels - 0.25) / 0.7), 2);
    FIELDS.forEach(([k, v], i) => {
      const y = 370 + i * 74;
      const q0 = B.fields + i * 0.2;
      const lab = sm(q0 - 0.15, q0, t), p = clamp01((t - q0) / 0.45);
      c.globalAlpha = a * lab;
      c.font = '500 24px "JetBrains Mono"'; c.fillStyle = 'rgba(255,255,255,.5)'; c.fillText(k, RX, y);
      c.fillStyle = 'rgba(41,240,164,.12)'; c.fillRect(RX, y + 24, RW, 1.5);
      c.globalAlpha = a;
      c.font = i === 0 ? '700 50px "JetBrains Mono"' : '700 40px "JetBrains Mono"';
      c.fillStyle = i === 0 ? '#ffffff' : i === 4 ? EM : i === 5 ? GOLD : '#dffcef';
      c.fillText(decode(v, p, i * 7), RX + 190, y + (i === 0 ? 6 : 2));
    });
    // match
    const mq = clamp01((t - B.match0) / (B.match1 - B.match0));
    const m = 99.8 * (1 - Math.pow(1 - mq, 2.6));
    const ma = sm(B.match0 - 0.2, B.match0, t);
    c.globalAlpha = a * ma;
    c.font = '500 24px "JetBrains Mono"'; c.fillStyle = 'rgba(255,255,255,.5)'; c.fillText('BIOMETRIC MATCH', RX, 820);
    c.fillStyle = 'rgba(41,240,164,.14)'; c.fillRect(RX, 838, 700, 14);
    c.fillStyle = mq >= 1 ? GOLD : EM; c.fillRect(RX, 838, 700 * m / 100, 14);
    c.font = '700 84px "JetBrains Mono"'; c.fillStyle = mq >= 1 ? GOLD : '#ffffff'; c.textAlign = 'right';
    c.fillText(`${m.toFixed(1)}%`, RX + RW, 866); c.textAlign = 'left';
    c.globalAlpha = a;
    // confirmed: a stamp, then the welcome
    if (t >= B.ok) {
      const k = ease((t - B.ok) / 0.2), flash = Math.exp(-(t - B.ok) * 6);
      const sc = 1.18 - 0.18 * k;
      c.save(); c.translate(RX + 250, 940); c.scale(sc, sc);
      c.globalAlpha = a * k;
      c.fillStyle = `rgba(255,200,97,${0.1 + 0.35 * flash})`; c.fillRect(-250, -36, 500, 68);
      c.strokeStyle = GOLD; c.lineWidth = 3; c.strokeRect(-250, -36, 500, 68);
      c.font = '700 36px "JetBrains Mono"'; c.fillStyle = GOLD; c.textAlign = 'center'; c.fillText('IDENTITY CONFIRMED', 0, 12);
      c.restore(); c.globalAlpha = a; c.textAlign = 'left';
    }
    if (t >= B.hello) {
      const s = 'Welcome back, Ghassen.';
      const n = Math.ceil(clamp01((t - B.hello) / 0.45) * s.length);
      c.font = '600 40px Inter'; c.fillStyle = '#ffffff'; c.fillText(s.slice(0, n), RX + 530, 954);
    }
    // launch strip along the bottom
    if (t >= B.launch) {
      const lq = clamp01((t - B.launch) / (B.launch1 - B.launch));
      const la = sm(B.launch, B.launch + 0.15, t);
      c.globalAlpha = a * la;
      c.font = '700 26px "JetBrains Mono"'; c.fillStyle = GOLD; c.fillText('ACCESS GRANTED', FX, 1026);
      c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText('opening the portfolio', FX + 270, 1026);
      c.textAlign = 'right'; c.fillStyle = '#ffffff'; c.fillText(`${Math.round(lq * 100)}%`, RX + RW, 1026); c.textAlign = 'left';
      c.fillStyle = 'rgba(41,240,164,.14)'; c.fillRect(FX, 1042, RX + RW - FX, 6);
      c.fillStyle = EM; c.fillRect(FX, 1042, (RX + RW - FX) * ease(lq), 6);
      c.globalAlpha = a;
    }
    c.globalAlpha = 1;
  }

  let lastUi = -1;
  function drawScreen(t) {
    const f = Math.round(t * 30); if (f === lastUi) return; lastUi = f;
    const c = ug; c.setTransform(US, 0, 0, US, 0, 0);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.globalAlpha = 1;
    c.fillStyle = '#040807'; c.fillRect(0, 0, 1920, 1080);
    c.strokeStyle = 'rgba(41,240,164,.045)'; c.lineWidth = 1; c.beginPath();
    for (let x = 0; x < 1920; x += 48) { c.moveTo(x, 64); c.lineTo(x, 1080); }
    for (let y = 64; y < 1080; y += 48) { c.moveTo(0, y); c.lineTo(1920, y); }
    c.stroke();
    // title bar
    c.fillStyle = '#0b1512'; c.fillRect(0, 0, 1920, 64);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(40 + i * 30, 32, 9, 0, 7); c.fill(); });
    c.font = '500 26px "JetBrains Mono"'; c.fillStyle = 'rgba(255,255,255,.6)'; c.textAlign = 'center';
    c.fillText(t < B.enter + 0.2 ? 'jarvis — ghassen@esprit' : 'jarvis — identity analysis', 960, 41);
    c.textAlign = 'right'; c.fillStyle = 'rgba(255,255,255,.4)';
    c.fillText(`02:14:${String(Math.floor(7 + t)).padStart(2, '0')} AM`, 1880, 41); c.textAlign = 'left';
    const sw = sm(B.enter + 0.05, B.enter + 0.3, t);
    drawTerminal(c, t, 1 - sw);
    drawIdentity(c, t, sw);
    desk.uiTex.needsUpdate = true;
  }

  // ---------- the clock ----------
  // returns what to render: { scene, camera, dof: {focus, aperture} | null, bloom, live }
  function update(t, view, out = {}) {
    pu.view.value = view; desk.camera.aspect = view; desk.camera.updateProjectionMatrix();
    desk.screenUniforms.time.value = t;
    g.setTransform(PR * S(), 0, 0, PR * S(), 0, 0);
    g.clearRect(0, 0, 1920, 1080);
    out.live = 0; out.dof = null;

    if (t < B.a) {
      // K: macro, sliding along the home row
      desk.keyState(t);
      const k = ease(t / B.a * 0.85 + 0.1);
      tmpP.lerpVectors(kPath.from[0], kPath.to[0], k); tmpL.lerpVectors(kPath.from[1], kPath.to[1], k);
      const d = desk.aim(tmpP, tmpL, 32);
      desk.glowMat.color.set('#0fd38a').multiplyScalar(0.35 + 0.25 * sm(0, 1.2, t));
      drawScreen(t);
      out.scene = desk.scene; out.camera = desk.camera; out.dof = { focus: d, aperture: 0.0042, maxblur: 0.012 };
      out.bloom = [0.42, 0.62, 0.86];
      drawSlate(t);
      out.fade = 1 - sm(0, 0.45, t);              // fade up from black
      return out;
    }
    if (t < B.e) {
      // A: the photo. One slow, rigid push towards his hands, a touch faster at the end: we cut on the action
      const p = (t - B.a) / (B.e - B.a);
      const push = p * p * (3 - 2 * p) * 0.85 + p * 0.15;
      const z = 1.04 + 0.15 * push + 0.06 * Math.pow(p, 4);
      // the letterbox hides 11% top and bottom: frame his whole head under the top bar and his hands on the keys
      const vis = barsOn() ? 0.78 : 1, hs = 0.5 / z, hv = hs * vis;
      const cy = Math.min(1 - hv, THREE.MathUtils.lerp(0.612, 0.668, push));
      pu.cam.value.set(Math.min(1 - hs, Math.max(hs, THREE.MathUtils.lerp(0.5, 0.56, push))), Math.max(hv, cy), z);
      pu.flick.value = 0.03 * Math.sin(t * 37) * Math.sin(t * 11.3) + 0.015 * Math.sin(t * 5);
      pu.expo.value = 1.0;
      if (screens.length) { drawScreen(t); drawCode(t); }
      out.scene = photoScene; out.camera = photoCam; out.bloom = [0.22, 0.5, 0.9];
      drawHeroHud(t);
      out.fade = 0;
      return out;
    }
    // E, I, D: the Enter key, the crane up to the monitor, the analysis, the dive
    desk.keyState(t);
    drawScreen(t);
    const s = Math.min(S6, camS(t));
    const u = uAt(s);
    camPath.getPoint(u, tmpP); lookPath.getPoint(u, tmpL);
    if (t >= B.total - 1e-3) { tmpP.set(0, C.y, fillZ); tmpL.copy(C); }
    const d = desk.aim(tmpP, tmpL, 30);
    const flare = t >= B.enter ? Math.exp(-(t - B.enter) * 3) : 0;
    desk.glowMat.color.set('#0fd38a').multiplyScalar(0.55 + 1.6 * flare);
    desk.fill.intensity = 30 + 120 * flare;
    out.live = sm(B.live, B.live + 0.55, t);
    desk.screenUniforms.live.value = out.live;
    const dofAmt = 1 - sm(B.enter + 0.3, B.enter + 1.1, t);
    out.dof = dofAmt > 0.01 ? { focus: d, aperture: 0.0045 * dofAmt, maxblur: 0.012 * dofAmt } : null;
    out.scene = desk.scene; out.camera = desk.camera;
    // bloom eases to the corridor's own settings, so the cut matches
    const calm = sm(B.enter + 0.5, B.id, t), bl = sm(B.dive, B.total - 0.3, t);
    out.bloom = [THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.42, 0.3, calm), 0.32, bl), 0.6, THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.86, 0.9, calm), 0.92, bl)];
    out.fade = 0;
    return out;
  }

  return {
    update, sizeHud, desk, total: B.total, lead: B.lead, monitorStart: B.live - 0.05, typing: TYPING, marks: B,
    clearHud: () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, hud.width, hud.height); },
  };
}
