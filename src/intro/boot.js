// The opening, about 10.6 s, before the flight through the title:
//   K  0.0-1.7  macro on the keyboard in the dark; he starts typing "jarvis --analyze ghassen"
//   A  1.7-4.5  Ghassen at his desk (one generated photo, his face); the command types itself in a HUD console
//   C  4.5-7.0  his real face, extreme close-up: the assistant scans it and confirms who he is
//   D  7.0-10.6 back to the keyboard: ENTER. The camera rises to the monitor, the analysis runs,
//              the screen becomes the corridor and we dive in.
// The typing schedule is exported so the score clicks on every key.
import * as THREE from 'three';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import { buildDesk, SCREEN } from './desk.js';

export const BOOT = { k: 0, a: 1.7, c: 4.5, d: 7.0, enter: 7.95, live: 9.25, total: 10.6 };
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

const photoFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tImg; uniform sampler2D tMatte; uniform float hasMatte;
  uniform float imgAsp; uniform float view; uniform vec3 cam; uniform vec2 par;
  uniform float mode; uniform float scan; uniform float time; uniform float flick; uniform float zoomBlur; uniform float expo;
  uniform vec3 em;
  uniform mat3 scrH1; uniform mat3 scrH2; uniform sampler2D tScr1; uniform sampler2D tScr2; uniform float hasScr;
  // a monitor in the photo shows live content: image uv -> screen uv through a homography
  vec3 screenOver(vec3 c, vec2 iuv, mat3 Hm, sampler2D t){
    vec3 h = Hm * vec3(iuv, 1.0); vec2 st = h.xy / h.z;
    if (st.x < 0.0 || st.x > 1.0 || st.y < 0.0 || st.y > 1.0) return c;
    float e = smoothstep(0.0, 0.006, min(min(st.x, 1.0 - st.x), min(st.y, 1.0 - st.y)));
    vec3 u = texture2D(t, st).rgb * 1.12 + c * 0.04;       // the panel glows; a trace of the room's reflection stays
    return mix(c, u, e);
  }
  vec2 imgUv(vec2 uv){
    vec2 p = uv - 0.5;
    if (view > imgAsp) p.y *= imgAsp / view; else p.x *= view / imgAsp;
    p /= cam.z;
    vec2 hs = vec2(0.5) / cam.z;
    if (view > imgAsp) hs.y *= imgAsp / view; else hs.x *= view / imgAsp;
    return clamp(cam.xy, hs, 1.0 - hs) + p;
  }
  vec3 shade(vec2 uv){
    vec2 iuv = imgUv(uv);
    float depth = hasMatte > 0.5 ? texture2D(tMatte, iuv, 5.0).r : 0.0;   // blurred matte as depth: no holes, no halos
    iuv += par * depth;
    vec3 c = texture2D(tImg, iuv).rgb;
    float m = hasMatte > 0.5 ? texture2D(tMatte, iuv).r : 1.0;
    if (mode < 0.5) {
      if (hasScr > 0.5) { c = screenOver(c, iuv, scrH1, tScr1); c = screenOver(c, iuv, scrH2, tScr2); }
      c *= expo * (1.0 + flick * m);
      return c;
    }
    // the face: graded for monitor light, background replaced by the dark room
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 g = mix(c, vec3(l) * vec3(0.86, 1.0, 1.03), 0.42);
    g = pow(max(g, 0.0), vec3(1.18));
    float key = mix(0.2, 1.22, smoothstep(0.08, 0.6, uv.x + 0.12 * (0.5 - uv.y)));
    g *= key * expo;
    g += em * 0.03 * (1.0 - key) * m;                    // emerald fill on the shadow side
    float yd = 1.0 - uv.y;                                   // top-down, like the HUD
    float band = exp(-pow((yd - scan) / 0.010, 2.0));
    float lit = (1.0 - smoothstep(scan - 0.25, scan + 0.02, yd)) * step(0.0, scan);   // above the line: already read
    g += em * m * (band * 0.85 + lit * 0.05) * (0.4 + l);
    g *= 1.0 + flick * 0.6;
    vec2 q = (uv - vec2(0.76, 0.52)) * vec2(1.3, 1.7);
    vec3 bg = vec3(0.002, 0.006, 0.005) + em * 0.03 * exp(-dot(q, q) * 4.0);
    // out-of-focus room lights: small, soft, dim, drifting
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      vec2 b = vec2(0.62 + 0.36 * fract(fi * 0.381) + 0.012 * time, 0.2 + 0.62 * fract(fi * 0.618 + 0.13));
      float r = 0.016 + 0.022 * fract(fi * 0.71);
      float d = length((uv - b) * vec2(view, 1.0));
      float disk = smoothstep(r, r * 0.35, d);
      bg += mix(em, vec3(1.0, 0.7, 0.32), step(4.5, fi)) * 0.022 * disk;
    }
    return mix(bg, g, m);
  }
  void main(){
    vec3 col = shade(vUv);
    if (zoomBlur > 0.0) {                                 // a push that tears into the next shot
      vec3 acc = col; vec2 ctr = vec2(0.5);
      for (int i = 1; i < 12; i++) { acc += shade(ctr + (vUv - ctr) * (1.0 - zoomBlur * float(i) / 11.0)); }
      col = acc / 12.0;
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

function loadTex(url) {
  return new Promise(res => new THREE.TextureLoader().load(url, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; res(t);
  }, undefined, () => res(null)));
}
const loadJson = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);

export async function buildBoot({ base, renderer, hud }) {
  await Promise.all(['500 20px "JetBrains Mono"', '700 20px "JetBrains Mono"', '800 20px Inter', '400 20px Anton'].map(f => document.fonts.load(f)));
  const [heroTex, heroMatte, faceTex, faceMatte, mesh, heroInfo] = await Promise.all([
    loadTex(`${base}img/hero-desk.jpg`), loadTex(`${base}img/hero-desk-matte.jpg`),
    loadTex(`${base}img/face-ecu.jpg`), loadTex(`${base}img/face-ecu-matte.jpg`),
    loadJson(`${base}img/face-mesh.json`), loadJson(`${base}img/hero-desk.json`),
  ]);
  for (const m of [heroMatte, faceMatte]) if (m) m.colorSpace = THREE.NoColorSpace;

  const desk = buildDesk({ renderer, typing: TYPING });

  // ---------- photo shots ----------
  const blank = new THREE.DataTexture(new Uint8Array([2, 4, 4, 255]), 1, 1); blank.needsUpdate = true;
  const pu = {
    tImg: { value: blank }, tMatte: { value: blank }, hasMatte: { value: 0 }, imgAsp: { value: 16 / 9 }, view: { value: 16 / 9 },
    cam: { value: new THREE.Vector3(0.5, 0.5, 1) }, par: { value: new THREE.Vector2() }, mode: { value: 0 }, scan: { value: -1 },
    time: { value: 0 }, flick: { value: 0 }, zoomBlur: { value: 0 }, expo: { value: 1 }, em: { value: new THREE.Color(EM) },
    scrH1: { value: new THREE.Matrix3() }, scrH2: { value: new THREE.Matrix3() }, tScr1: { value: blank }, tScr2: { value: blank }, hasScr: { value: 0 },
  };
  const photoScene = new THREE.Scene();
  photoScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: pu, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`, fragmentShader: photoFrag,
  })));
  const photoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const asp = t => (t && t.image && t.image.width ? t.image.width / t.image.height : 16 / 9);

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

  // ---------- camera paths on the desk ----------
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const fillZ = SCREEN.center.z + (SCREEN.h / 2) / Math.tan(THREE.MathUtils.degToRad(15));   // the screen fills a 30-degree frame
  const kPath = { from: [V(-10.5, 4.6, 8.8), V(-3.2, 0.45, -0.4)], to: [V(-5.6, 4.1, 8.2), V(1.2, 0.45, -0.4)] };
  const enterPos = desk.keyWorld('Enter');
  const dCurve = new THREE.CatmullRomCurve3([V(12.6, 3.4, 6.2), V(11.0, 3.9, 7.6), V(6.5, 6.8, 16.5), V(2.2, 10.2, 18.5), V(0, SCREEN.center.y, fillZ)], false, 'centripetal', 0.5);
  const dLook = new THREE.CatmullRomCurve3([enterPos.clone().add(V(-0.6, 0, -0.3)), enterPos.clone().add(V(-2.2, 0.5, -1.6)), V(0, 8.5, -21), V(0, 13.2, -27), SCREEN.center.clone()], false, 'centripetal', 0.5);
  const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();

  // ---------- HUD (2D canvas, crisp at any pixel ratio) ----------
  const g = hud.getContext('2d');
  let HW = 1920, HH = 1080, PR = 1;
  function sizeHud(w, h, pr) {
    HW = w; HH = h; PR = pr;
    hud.width = Math.round(w * pr); hud.height = Math.round(h * pr);
    hud.style.height = `${h}px`;
  }
  const S = () => HW / 1920;            // design space is 1920x1080
  function txt(s, x, y, size, color, weight = 500, font = '"JetBrains Mono", monospace', align = 'left', alpha = 1) {
    if (!s || alpha <= 0) return;
    g.globalAlpha = alpha; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic';
    g.font = `${weight} ${size}px ${font}`; g.fillText(s, x, y); g.globalAlpha = 1;
  }
  function bracket(x, y, w, h, len, color, alpha, lw = 2) {
    if (alpha <= 0) return;
    g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = lw; g.beginPath();
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
      g.moveTo(cx + dx * len, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy * len);
    }
    g.stroke(); g.globalAlpha = 1;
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
    const p = t - BOOT.a, out = 1 - sm(BOOT.c - 0.12, BOOT.c, t);
    // the console mirrors what he types, key for key
    const cx = 1290, cy = 690;
    panel(cx, cy, 560, 170, p * 1.6, 'JARVIS  //  SESSION 0x2A');
    const typed = typedAt(t);
    txt('ghassen@esprit:~$', cx + 18, cy + 78, 20, 'rgba(255,255,255,.55)', 500, undefined, 'left', sm(0.15, 0.3, p) * out);
    const caret = Math.floor(t * 2.4) % 2 ? '' : '▍';
    txt(typed + caret, cx + 18, cy + 112, 26, '#e9fff5', 700, undefined, 'left', sm(0.15, 0.3, p) * out);
    txt(typed.length >= CMD.length ? 'waiting for ENTER' : 'listening…', cx + 18, cy + 148, 17, GOLD, 500, undefined, 'left', sm(0.3, 0.5, p) * out);
    // reticle on his face
    const c = pu.cam.value, zz = c.z, hs = 0.5 / zz;
    const cx0 = Math.min(1 - hs, Math.max(hs, c.x)), cy0 = Math.min(1 - hs, Math.max(hs, c.y));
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

  function drawFaceHud(t) {
    const p = t - BOOT.c, out = 1 - sm(BOOT.d - 0.1, BOOT.d, t);
    if (!mesh) return;
    const scanY = scanLine(t);
    const pts = mesh.pts;
    // mesh: edges appear once the scan line has passed them
    g.lineWidth = 1.1; g.strokeStyle = EM;
    const z = pu.cam.value.z;
    const revealY = 540 + (scanY * 1080 - 540) / z;
    g.globalAlpha = 0.34 * out; g.beginPath();
    for (const [a, b] of mesh.edges) {
      const A = pts[a], B = pts[b];
      if (Math.min(A[1], B[1]) * 1080 > revealY) continue;
      g.moveTo(A[0] * 1920, A[1] * 1080); g.lineTo(B[0] * 1920, B[1] * 1080);
    }
    g.stroke();
    // landmark dots on the features
    const feat = [...mesh.groups.FACE_LANDMARKS_LEFT_EYE, ...mesh.groups.FACE_LANDMARKS_RIGHT_EYE, ...mesh.groups.FACE_LANDMARKS_LIPS, ...mesh.groups.FACE_LANDMARKS_LEFT_EYEBROW, ...mesh.groups.FACE_LANDMARKS_RIGHT_EYEBROW];
    g.fillStyle = '#c8ffe8'; g.globalAlpha = 0.85 * out;
    for (const i of feat) { const P = pts[i]; if (P[1] * 1080 > revealY) continue; g.fillRect(P[0] * 1920 - 1.6, P[1] * 1080 - 1.6, 3.2, 3.2); }
    g.globalAlpha = 1;
    // eye reticles snap on
    for (const [k, i] of [['FACE_LANDMARKS_LEFT_IRIS', 0], ['FACE_LANDMARKS_RIGHT_IRIS', 1]]) {
      const ir = mesh.groups[k]; if (!ir || !ir.length) continue;
      const x = ir.reduce((s, j) => s + pts[j][0], 0) / ir.length * 1920, y = ir.reduce((s, j) => s + pts[j][1], 0) / ir.length * 1080;
      const lk = ease((p - 0.55 - i * 0.1) / 0.3);
      const r = 70 - 34 * lk;
      bracket(x - r, y - r, r * 2, r * 2, 12, GOLD, sm(0.5, 0.6, p) * out, 2);
    }
    // identity block
    const bx = 1180, by = 250;
    panel(bx, by, 640, 360, (p - 0.35) * 1.5, 'IDENTITY  //  FACE MATCH');
    const lines = [['SUBJECT', 'GHASSEN JDIDI'], ['ROLE', 'FULL-STACK · AI AUTOMATION'], ['BASE', 'ARIANA, TUNISIA'], ['STATUS', 'OPEN TO AN INTERNSHIP'], ['FROM', 'FEBRUARY 2027']];
    lines.forEach(([k, v], i) => {
      const q = sm(0.65 + i * 0.16, 1.05 + i * 0.16, p);
      txt(k, bx + 22, by + 86 + i * 46, 17, 'rgba(255,255,255,.55)', 500, undefined, 'left', out * sm(0, 0.2, q));
      txt(decode(v, q, i * 7), bx + 170, by + 86 + i * 46, i === 0 ? 30 : 24, i === 0 ? '#ffffff' : i === 4 ? GOLD : '#dffcef', i === 0 ? 700 : 500, undefined, 'left', out);
    });
    const match = Math.min(99.8, 99.8 * ease((p - 0.6) / 1.3));
    txt(`${match.toFixed(1)}%`, bx + 618, by + 340, 44, EM, 700, undefined, 'right', out * sm(0.6, 0.8, p));
    txt('MATCH', bx + 22, by + 332, 17, 'rgba(255,255,255,.55)', 500, undefined, 'left', out * sm(0.6, 0.8, p));
    const ok = sm(2.0, 2.15, p);
    txt('Welcome back, Ghassen.', bx, by + 430, 34, '#ffffff', 800, 'Inter, sans-serif', 'left', ok * out);
  }
  const scanLine = t => { const p = (t - BOOT.c - 0.1) / 1.3; return p < 0 ? -1 : p > 1.15 ? 2 : 0.04 + p * 0.9; };

  // ---------- the monitor: the assistant's analysis ----------
  const ug = desk.ui.getContext('2d');
  const REPORT = [
    ['profile', 'Ghassen Jdidi · Esprit School of Business'],
    ['stack', 'React · Next.js · Node.js · Spring Boot · Android'],
    ['ai', 'LLM agents · RAG · n8n · voice'],
    ['projects', '6 shipped · 3 wins'],
    ['languages', 'Arabic · English C1 · French B2 · Spanish A2'],
    ['status', 'ready for a February 2027 internship'],
  ];
  let lastUi = -1;
  function drawScreen(t) {
    const f = Math.round(t * 30); if (f === lastUi) return; lastUi = f;
    const c = ug; c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#040807'; c.fillRect(0, 0, 1920, 1080);
    c.strokeStyle = 'rgba(41,240,164,.05)'; c.lineWidth = 1;
    for (let x = 0; x < 1920; x += 48) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 1080); c.stroke(); }
    for (let y = 0; y < 1080; y += 48) { c.beginPath(); c.moveTo(0, y); c.lineTo(1920, y); c.stroke(); }
    c.fillStyle = '#0b1512'; c.fillRect(0, 0, 1920, 64);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(40 + i * 30, 32, 9, 0, 7); c.fill(); });
    c.font = '500 26px "JetBrains Mono"'; c.fillStyle = 'rgba(255,255,255,.6)'; c.textAlign = 'center'; c.fillText('jarvis — ghassen@esprit', 960, 41); c.textAlign = 'left';
    const after = t - BOOT.enter;
    c.font = '500 40px "JetBrains Mono"';
    c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText('~$', 70, 150);
    c.fillStyle = '#e9fff5'; c.fillText(typedAt(t) + (after < 0 && Math.floor(t * 2.4) % 2 ? '▍' : ''), 140, 150);
    REPORT.forEach(([k, v], i) => {
      const q = clamp01((after - 0.08 - i * 0.13) / 0.12);
      if (q <= 0) return;
      const y = 230 + i * 64;
      c.font = '500 34px "JetBrains Mono"';
      c.fillStyle = EM; c.fillText('✓', 70, y);
      c.fillStyle = 'rgba(255,255,255,.62)'; c.fillText(k, 120, y);
      c.fillStyle = i === 5 ? GOLD : '#dffcef'; c.fillText(v.slice(0, Math.ceil(q * v.length)), 380, y);
    });
    // match gauge
    const gq = ease((after - 0.2) / 0.9);
    const gx = 1560, gy = 330, gr = 190;
    c.lineWidth = 22; c.strokeStyle = 'rgba(41,240,164,.14)'; c.beginPath(); c.arc(gx, gy, gr, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
    c.strokeStyle = EM; c.beginPath(); c.arc(gx, gy, gr, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * 0.98 * gq); c.stroke();
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 110px "JetBrains Mono"'; c.fillText(`${Math.round(98 * gq)}`, gx, gy + 36);
    c.font = '500 28px "JetBrains Mono"'; c.fillStyle = 'rgba(255,255,255,.6)'; c.fillText('PROFILE MATCH  %', gx, gy + 110); c.textAlign = 'left';
    // build bar
    const bq = clamp01((after - 0.35) / 0.85);
    c.fillStyle = 'rgba(41,240,164,.14)'; c.fillRect(70, 880, 1780, 26);
    c.fillStyle = EM; c.fillRect(70, 880, 1780 * ease(bq), 26);
    c.font = '700 38px "JetBrains Mono"'; c.fillStyle = bq >= 1 ? GOLD : '#e9fff5';
    c.fillText(after < 0 ? 'press ENTER to launch' : bq < 1 ? `building ghassen.dev  ${Math.round(bq * 100)}%` : 'LAUNCHING ghassen.dev', 70, 970);
    desk.uiTex.needsUpdate = true;
  }

  // ---------- the clock ----------
  // returns what to render: { scene, camera, dof: {focus, aperture} | null, bloom, live }
  function update(t, view, out = {}) {
    pu.view.value = view; pu.time.value = t; desk.camera.aspect = view; desk.camera.updateProjectionMatrix();
    desk.screenUniforms.time.value = t;
    g.setTransform(PR * S(), 0, 0, PR * S(), 0, 0);
    g.clearRect(0, 0, 1920, 1080);
    out.live = 0; out.dof = null; out.zoomBlur = 0;

    if (t < BOOT.a) {
      // K: macro, sliding along the home row
      desk.keyState(t);
      const k = ease(t / BOOT.a * 0.85 + 0.1);
      tmpP.lerpVectors(kPath.from[0], kPath.to[0], k); tmpL.lerpVectors(kPath.from[1], kPath.to[1], k);
      const d = desk.aim(tmpP, tmpL, 32);
      desk.glowMat.color.set('#0fd38a').multiplyScalar(0.35 + 0.25 * sm(0, 1.2, t));
      drawScreen(t);
      out.scene = desk.scene; out.camera = desk.camera; out.dof = { focus: d, aperture: 0.0042, maxblur: 0.012 };
      out.bloom = [0.42, 0.62, 0.86];
      drawSlate(t);
      // fade up from black
      out.fade = 1 - sm(0, 0.45, t);
      return out;
    }
    if (t < BOOT.c) {
      // A: the photo; a slow push with parallax, then a hard push into his face
      const p = (t - BOOT.a) / (BOOT.c - BOOT.a);
      pu.mode.value = 0; pu.tImg.value = heroTex || blank; pu.imgAsp.value = asp(heroTex);
      pu.tMatte.value = heroMatte || blank; pu.hasMatte.value = heroMatte ? 1 : 0;
      const tear = sm(0.86, 1.0, p);
      const z = 1.04 + 0.08 * p + 0.9 * tear * tear;
      pu.cam.value.set(THREE.MathUtils.lerp(0.52, heroFace.cx, 0.25 + 0.75 * tear), THREE.MathUtils.lerp(0.52, 1 - heroFace.cy, 0.2 + 0.8 * tear), z);
      pu.par.value.set(-0.012 * p, 0.004 * p);
      pu.flick.value = 0.035 * Math.sin(t * 37) * Math.sin(t * 11.3) + 0.02 * Math.sin(t * 5);
      pu.expo.value = 1.0 + 0.25 * tear;
      out.zoomBlur = 0.12 * tear;
      pu.zoomBlur.value = out.zoomBlur;
      if (screens.length) { drawScreen(t); drawCode(t); }
      out.scene = photoScene; out.camera = photoCam; out.bloom = [0.22, 0.5, 0.9];
      if (tear < 0.6) drawHeroHud(t);
      out.fade = 0;
      return out;
    }
    if (t < BOOT.d) {
      // C: the face scan, starting slightly over-pushed (it lands from the tear) and settling
      const p = (t - BOOT.c) / (BOOT.d - BOOT.c);
      pu.mode.value = 1; pu.tImg.value = faceTex || blank; pu.imgAsp.value = asp(faceTex);
      pu.tMatte.value = faceMatte || blank; pu.hasMatte.value = faceMatte ? 1 : 0;
      const land = ease((t - BOOT.c) / 0.45);
      pu.cam.value.set(0.5, 0.5, 1.0 + 0.16 * (1 - land) + 0.05 * p);
      pu.par.value.set(0, 0);
      pu.scan.value = scanLine(t);
      pu.flick.value = 0.03 * Math.sin(t * 23) * Math.sin(t * 7.1);
      pu.expo.value = 1.0;
      pu.zoomBlur.value = 0.08 * (1 - land);
      out.scene = photoScene; out.camera = photoCam; out.bloom = [0.3, 0.5, 0.88];
      // the mesh lives in plate space: keep the HUD on the same push
      const z = pu.cam.value.z;
      g.save(); g.translate(960, 540); g.scale(z, z); g.translate(-960, -540);
      drawFaceHud(t, z);
      g.restore();
      out.fade = 0;
      return out;
    }
    // D: ENTER, then rise to the monitor and dive into the corridor
    desk.keyState(t);
    drawScreen(t);
    const p = clamp01((t - BOOT.d) / (BOOT.total - BOOT.d));
    // linger on the key, then a long smooth rise, then the dive
    const u = p < 0.3 ? 0.12 * ease(p / 0.3) : 0.12 + 0.88 * (1 - Math.pow(1 - (p - 0.3) / 0.7, 2.2));
    const uu = Math.min(1, u);
    dCurve.getPoint(uu, tmpP); dLook.getPoint(Math.min(1, uu * 1.08), tmpL);
    if (uu >= 0.999) { tmpP.set(0, SCREEN.center.y, fillZ * 0.998 + SCREEN.center.z * 0.002); tmpL.copy(SCREEN.center); }
    const d = desk.aim(tmpP, tmpL, 30);
    const flare = Math.exp(-Math.max(0, t - BOOT.enter) * 3) * (t >= BOOT.enter ? 1 : 0);
    desk.glowMat.color.set('#0fd38a').multiplyScalar(0.55 + 1.6 * flare);
    desk.fill.intensity = 30 + 120 * flare;
    out.live = sm(BOOT.live, BOOT.live + 0.5, t);
    desk.screenUniforms.live.value = out.live;
    const dofAmt = 1 - sm(0.28, 0.55, p);
    out.dof = dofAmt > 0.01 ? { focus: d, aperture: 0.0045 * dofAmt, maxblur: 0.012 * dofAmt } : null;
    out.scene = desk.scene; out.camera = desk.camera;
    out.bloom = [THREE.MathUtils.lerp(0.42, 0.2, sm(0.7, 1, p)), 0.6, THREE.MathUtils.lerp(0.86, 0.93, sm(0.7, 1, p))];
    out.fade = 0;
    return out;
  }

  return {
    update, sizeHud, desk, total: BOOT.total, monitorStart: BOOT.live - 0.6, typing: TYPING, marks: BOOT,
    clearHud: () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, hud.width, hud.height); },
  };
}
