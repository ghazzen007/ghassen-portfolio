// The comic opening and the monitor shot, drawn as one full-screen shader.
// Each drawing starts close on a detail and pulls back to the full frame; drawings melt into each
// other through golden light (no hard cuts). The last drawing is the monitor shot: the camera lifts
// and glides into the screen, which is a live window onto the 3D corridor that is already moving.
import * as THREE from 'three';

const vert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const frag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tScreen;
  uniform vec2 aspA; uniform vec2 aspB;        // (image aspect, 0)
  uniform vec4 camA; uniform vec4 camB;        // (focus x, focus y, zoom, unused) in image uv
  uniform float mixT; uniform float view;      // view = viewport aspect
  uniform vec4 screenRect;                     // monitor screen in image uv (x0, y0, x1, y1); x0 < 0 = none
  uniform float screenIsA;                     // 1 if the monitor drawing is A, 0 if B
  uniform float time; uniform vec3 gold; uniform vec3 tint;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }

  // map the viewport uv to image uv with "cover" fit, around a focus point and zoom
  vec2 imgUv(vec2 uv, float imgAsp, vec4 cam){
    vec2 p = uv - 0.5;
    if (view > imgAsp) p.y *= imgAsp / view; else p.x *= view / imgAsp;
    p /= cam.z;
    vec2 halfSpan = vec2(0.5) / cam.z;
    if (view > imgAsp) halfSpan.y *= imgAsp / view; else halfSpan.x *= view / imgAsp;
    vec2 c = clamp(cam.xy, halfSpan, 1.0 - halfSpan);   // never show outside the drawing
    return c + p;
  }

  vec3 sampleImg(sampler2D t, vec2 iuv, bool isScreen){
    vec3 c = texture2D(t, iuv).rgb;
    if (isScreen && screenRect.x >= 0.0) {
      vec2 s = (iuv - screenRect.xy) / (screenRect.zw - screenRect.xy);
      if (all(greaterThanEqual(s, vec2(0.0))) && all(lessThanEqual(s, vec2(1.0)))) {
        // the screen is a window: map it with cover fit onto the live corridor render
        float sAsp = (screenRect.z - screenRect.x) * aspA.x / (screenRect.w - screenRect.y);
        if (screenIsA < 0.5) sAsp = (screenRect.z - screenRect.x) * aspB.x / (screenRect.w - screenRect.y);
        vec2 q = s - 0.5;
        if (view > sAsp) q.y *= sAsp / view; else q.x *= view / sAsp;
        vec3 live = texture2D(tScreen, q + 0.5).rgb;
        float edge = min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y));
        // only the lit glass becomes a window: anything dark drawn over the screen (his head) stays in front
        float lit = smoothstep(0.62, 0.84, dot(c, vec3(0.299, 0.587, 0.114)));
        float glass = smoothstep(0.0, 0.02, edge) * lit;
        c = mix(c, live + gold * 0.08 * (1.0 - glass), glass);
      }
    }
    return c;
  }

  void main(){
    vec2 uv = vUv;
    // the melt: a soft warp that peaks mid-transition
    float m = smoothstep(0.0, 1.0, mixT);
    float bump = sin(m * 3.14159);
    vec2 warp = (vec2(noise(uv * 6.0 + time * 0.7), noise(uv * 6.0 - time * 0.6)) - 0.5) * 0.035 * bump;
    vec3 a = sampleImg(tA, imgUv(uv + warp, aspA.x, camA), screenIsA > 0.5);
    vec3 b = sampleImg(tB, imgUv(uv - warp, aspB.x, camB), screenIsA < 0.5);
    // brights of the new drawing come through first
    float lb = dot(b, vec3(0.299, 0.587, 0.114));
    float n = noise(uv * 9.0 + time * 0.3);
    float reveal = smoothstep(0.0, 0.35, m * 1.4 - (1.0 - lb) * 0.6 + n * 0.15 - 0.2);
    vec3 col = mix(a, b, clamp(reveal, 0.0, 1.0));
    // golden light flooding the frame during the melt
    float la = dot(a, vec3(0.299, 0.587, 0.114));
    col += gold * bump * (0.35 + 0.65 * max(la, lb)) * 0.9;
    col = mix(col, col * tint, 0.25);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

// placeholder drawings until the real ones are dropped into /public/img
function placeholder(label, hue) {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 900;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(1000, 420, 40, 800, 450, 1000);
  grd.addColorStop(0, `hsl(${hue} 70% 45%)`); grd.addColorStop(1, `hsl(${hue} 70% 6%)`);
  g.fillStyle = grd; g.fillRect(0, 0, 1600, 900);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.35})`; const r = Math.random() * 6; g.beginPath(); g.arc(Math.random() * 1600, Math.random() * 900, r, 0, 7); g.fill(); }
  g.strokeStyle = '#000'; g.lineWidth = 18; g.strokeRect(9, 9, 1582, 882);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.font = 'bold 120px Anton, Impact, sans-serif'; g.textAlign = 'center';
  g.fillText(label, 800, 500);
  if (label === 'MONITOR') { g.fillStyle = '#fff6dc'; g.fillRect(330, 150, 940, 520); g.fillStyle = '#050505'; g.beginPath(); g.ellipse(800, 860, 220, 260, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function loadTex(url) {
  return new Promise(res => {
    new THREE.TextureLoader().load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; res(t); }, undefined, () => res(null));
  });
}

// find the bright monitor screen in a drawing: bounding box of the brightest pixels near the centre
function detectScreen(img) {
  const w = 320, h = Math.round(320 * img.height / img.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const xs = [], ys = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    if (l > 0.86) { xs.push(x); ys.push(y); }
  }
  if (xs.length < 200) return null;
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const q = (arr, p) => arr[Math.floor(arr.length * p)];
  // image uv has y up (flipY textures), so flip
  return [q(xs, 0.02) / w, 1 - q(ys, 0.98) / h, q(xs, 0.98) / w, 1 - q(ys, 0.02) / h];
}

export const PANELS = [
  // every drawing is a crop of the real photo (scripts/make-panels.py); from = [focus x, focus y (up), zoom]
  { file: 'p1-face.jpg', label: 'FACE', hue: 150, from: [0.58, 0.56, 1.5], sfx: null },
  { file: 'p2-chain.jpg', label: 'CHAIN', hue: 45, from: [0.5, 0.36, 1.6], sfx: { text: 'CLINK!', x: 0.76, y: 0.24, r: 7 } },
  { file: 'p3-watch.jpg', label: 'WATCH', hue: 140, from: [0.76, 0.42, 1.65], sfx: { text: 'TICK.', x: 0.26, y: 0.3, r: -8 } },
  { file: 'p4-torso.jpg', label: 'TORSO', hue: 150, from: [0.6, 0.72, 1.55], sfx: { text: 'FWOOSH!', x: 0.24, y: 0.72, r: -6 } },
  { file: 'p5-step.jpg', label: 'STEP', hue: 150, from: [0.45, 0.26, 1.6], sfx: { text: 'STEP.', x: 0.76, y: 0.28, r: 7 } },
  { file: 'p6-stand.jpg', label: 'STAND', hue: 150, from: [0.5, 0.6, 1.45], sfx: { text: 'DEPLOY!', x: 0.74, y: 0.72, r: 6 } },
  { file: 'p7-monitor.jpg', label: 'MONITOR', hue: 150, from: [0.5, 0.45, 1.0], monitor: true },
];

export const COMIC = { panel: 1.55, melt: 0.55, monitor: 2.6 };

export async function buildComic({ base }) {
  const textures = await Promise.all(PANELS.map(async p => (await loadTex(`${base}img/${p.file}`)) || placeholder(p.label, p.hue)));
  const monitorTex = textures[textures.length - 1];
  let rect = monitorTex.image && monitorTex.image.width ? detectScreen(monitorTex.image) : null;
  if (!rect) rect = [330 / 1600, 1 - 670 / 900, 1270 / 1600, 1 - 150 / 900];

  const uniforms = {
    tA: { value: textures[0] }, tB: { value: textures[1] }, tScreen: { value: null },
    aspA: { value: new THREE.Vector2(16 / 9, 0) }, aspB: { value: new THREE.Vector2(16 / 9, 0) },
    camA: { value: new THREE.Vector4(0.5, 0.5, 1, 0) }, camB: { value: new THREE.Vector4(0.5, 0.5, 1, 0) },
    mixT: { value: 0 }, view: { value: 16 / 9 }, screenRect: { value: new THREE.Vector4(...rect) }, screenIsA: { value: 0 },
    time: { value: 0 }, gold: { value: new THREE.Color('#ffb84d') }, tint: { value: new THREE.Color(1, 1, 1) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const asp = t => (t.image && t.image.width ? t.image.width / t.image.height : 16 / 9);
  const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

  // where the camera is on drawing i, s seconds after that drawing started
  function camFor(i, s, out) {
    const p = PANELS[i];
    if (p.monitor) {
      // settle behind him, lift a little, then glide into the screen
      const k = Math.min(1, Math.max(0, s / COMIC.monitor));
      const kk = k * k * k * (k * (6 * k - 15) + 10);
      const sx = (rect[0] + rect[2]) / 2, sy = (rect[1] + rect[3]) / 2;
      const sw = rect[2] - rect[0], sh = rect[3] - rect[1];
      const a = asp(textures[i]);
      // zoom that makes the screen cover the viewport
      const zCover = Math.max(1 / sw * Math.min(1, uniforms.view.value / a), 1 / sh * Math.min(1, a / uniforms.view.value));
      const z = Math.exp(THREE.MathUtils.lerp(Math.log(1.04), Math.log(zCover * 1.002), Math.pow(kk, 1.6)));
      const lift = Math.sin(k * Math.PI) * 0.03;
      out.set(THREE.MathUtils.lerp(0.5, sx, kk), THREE.MathUtils.lerp(0.42, sy, kk) + lift, z, 0);
      return out;
    }
    const dur = COMIC.panel + COMIC.melt;
    const k = ease(s / dur);
    out.set(THREE.MathUtils.lerp(p.from[0], 0.5, k), THREE.MathUtils.lerp(p.from[1], 0.5, k), THREE.MathUtils.lerp(p.from[2], 1.0, k), 0);
    return out;
  }

  const totalComic = (PANELS.length - 1) * COMIC.panel; // start of the monitor drawing
  const total = totalComic + COMIC.monitor;

  // t: seconds since the intro started. Returns which sound word to show.
  function update(t, viewAspect) {
    uniforms.view.value = viewAspect;
    uniforms.time.value = t;
    const step = COMIC.panel;
    let i = Math.min(PANELS.length - 1, Math.floor(t / step));
    const s = t - i * step;
    const into = i < PANELS.length - 1 ? s - (step - COMIC.melt) : -1; // seconds into the melt to the next drawing
    uniforms.tA.value = textures[i];
    uniforms.aspA.value.set(asp(textures[i]), 0);
    camFor(i, s, uniforms.camA.value);
    if (into > 0) {
      uniforms.tB.value = textures[i + 1];
      uniforms.aspB.value.set(asp(textures[i + 1]), 0);
      camFor(i + 1, into - COMIC.melt, uniforms.camB.value);
      uniforms.mixT.value = into / COMIC.melt;
    } else {
      uniforms.tB.value = textures[i];
      uniforms.camB.value.copy(uniforms.camA.value);
      uniforms.mixT.value = 0;
    }
    uniforms.screenIsA.value = PANELS[i].monitor ? 1 : 0;
    // colour journey: dark red-emerald to gold
    const warm = THREE.MathUtils.smoothstep(t, 2, 8);
    uniforms.tint.value.setRGB(1, 1 - 0.0 * warm, 1 - 0.25 * warm);
    const p = PANELS[i];
    return p.sfx && s > 0.12 && s < step - 0.1 ? { ...p.sfx, age: s - 0.12, idx: i } : null;
  }

  return { scene, camera, uniforms, update, total, monitorStart: totalComic, textures, rect };
}
