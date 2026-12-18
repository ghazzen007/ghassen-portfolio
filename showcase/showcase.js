// A laptop in a dark room playing the trailer. Every frame is a pure function of t (window.renderAt).
// Query: ?n=<trailer frame count>&fps=30&pr=<pixel ratio>
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const q = new URLSearchParams(location.search);
const N = +q.get('n') || 1, FPS = +q.get('fps') || 30, PR = +q.get('pr') || 1;
const W = innerWidth, H = innerHeight;

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(PR); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
scene.background = new THREE.Color('#020303');
const camera = new THREE.PerspectiveCamera(46, W / H, 0.5, 400);

// ---------- the laptop (cm) ----------
const alu = new THREE.MeshStandardMaterial({ color: '#2a2d30', metalness: 0.85, roughness: 0.38 });
const keyMat = new THREE.MeshStandardMaterial({ color: '#0d0e0f', metalness: 0.1, roughness: 0.55 });
const wellMat = new THREE.MeshStandardMaterial({ color: '#08090a', metalness: 0.3, roughness: 0.7 });
const padMat = new THREE.MeshStandardMaterial({ color: '#33373a', metalness: 0.7, roughness: 0.3 });
const BW = 31.2, BD = 21.8, BH = 1.3;
const base = new THREE.Mesh(new RoundedBoxGeometry(BW, BH, BD, 4, 0.55), alu);
base.position.y = BH / 2; scene.add(base);
const well = new THREE.Mesh(new THREE.BoxGeometry(27.6, 0.05, 11.2), wellMat);
well.position.set(0, BH + 0.001, -4.0); scene.add(well);
// keys: 6 rows, last row with a space bar
const keyGeo = new THREE.BoxGeometry(1.62, 0.22, 1.48);
const keys = new THREE.InstancedMesh(keyGeo, keyMat, 14 * 5);
let ki = 0; const m4 = new THREE.Matrix4();
for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) {
  m4.makeTranslation(-12.05 + c * 1.855, BH + 0.12, -8.6 + r * 1.78); keys.setMatrixAt(ki++, m4);
}
scene.add(keys);
const space = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.22, 1.48), keyMat);
space.position.set(0, BH + 0.12, -8.6 + 5 * 1.78); scene.add(space);
for (const x of [-9.3, -6.4, 6.4, 9.3]) { const k = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 1.48), keyMat); k.position.set(x, BH + 0.12, -8.6 + 5 * 1.78); scene.add(k); }
const pad = new THREE.Mesh(new RoundedBoxGeometry(12.4, 0.06, 7.4, 2, 0.4), padMat);
pad.position.set(0, BH + 0.01, 6.0); scene.add(pad);

// lid on its hinge, tilted back ~16 degrees past upright
const hinge = new THREE.Group(); hinge.position.set(0, BH + 0.25, -BD / 2 + 0.4); scene.add(hinge);
hinge.rotation.x = -0.28;
const LW = 31.2, LH = 20.2, LT = 0.55;
const lid = new THREE.Mesh(new RoundedBoxGeometry(LW, LH, LT, 4, 0.27), alu);
lid.position.set(0, LH / 2, -LT / 2); hinge.add(lid);
const bezel = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.5, LH - 0.5), new THREE.MeshStandardMaterial({ color: '#040505', roughness: 0.2, metalness: 0.4 }));
bezel.position.set(0, LH / 2, 0.005); hinge.add(bezel);
const SW = 28.6, SH = SW * 9 / 16;              // the film is 16:9
const screenTex = new THREE.Texture(); screenTex.colorSpace = THREE.SRGBColorSpace;
screenTex.minFilter = THREE.LinearMipmapLinearFilter; screenTex.anisotropy = 8;
const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), screenMat);
screen.position.set(0, LH / 2 + 0.35, 0.01); hinge.add(screen);
// a faint glass sheen across the screen
const sheen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'varying vec2 v; void main(){ float s = smoothstep(0.0, 0.5, v.x + v.y * 0.6 - 0.35) * (1.0 - smoothstep(0.5, 1.2, v.x + v.y * 0.6)); gl_FragColor = vec4(vec3(1.0), 0.045 * s); }',
}));
sheen.position.copy(screen.position); sheen.position.z += 0.01; hinge.add(sheen);

// the screen lights the keys and the desk with whatever it shows
const glow = new THREE.RectAreaLight('#ffffff', 0, SW, SH);
glow.position.set(0, LH / 2 + 0.35, 0.3); glow.lookAt(0, LH / 2 + 0.35, 10); hinge.add(glow);
const fill = new THREE.DirectionalLight('#9fb6c4', 0.2); fill.position.set(-30, 40, 30); scene.add(fill);
const rim = new THREE.DirectionalLight('#ffd9a0', 0.45); rim.position.set(40, 20, -40); scene.add(rim);

const desk = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#0a0b0c', roughness: 0.42, metalness: 0.35 }));
desk.rotation.x = -Math.PI / 2; scene.add(desk);

// ---------- post ----------
const composer = new EffectComposer(renderer);
composer.setPixelRatio(PR); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.32, 0.55, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
const film = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 } },
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t; varying vec2 v;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t * 17.0) * 43758.5453); }
    void main(){ vec3 c = texture2D(tDiffuse, v).rgb;
      float vig = smoothstep(1.05, 0.35, length((v - 0.5) * vec2(0.85, 1.0)));
      c *= mix(0.55, 1.0, vig); c += (h(v * 1000.0) - 0.5) * 0.028; gl_FragColor = vec4(c, 1.0); }`,
});
composer.addPass(film);

// ---------- camera path: a slow, slightly handheld push toward the screen ----------
const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
function shot(t, dur) {
  const k = ease(Math.min(1, t / dur));
  // nearly square-on to the screen (centre ~ (0, 11.6, -13.4)), never close enough to crop it in a 9:16 frame
  const pos = new THREE.Vector3().lerpVectors(new THREE.Vector3(3.5, 31, 54.5), new THREE.Vector3(1.2, 29, 49), k);
  const look = new THREE.Vector3().lerpVectors(new THREE.Vector3(0.25, 7.4, -11.0), new THREE.Vector3(0.1, 7.9, -11.6), k);
  // handheld: a few slow, incommensurate sines
  const hx = Math.sin(t * 0.71) * 0.18 + Math.sin(t * 1.93 + 1.3) * 0.06;
  const hy = Math.sin(t * 0.53 + 0.4) * 0.14 + Math.sin(t * 2.31) * 0.04;
  pos.x += hx; pos.y += hy; look.x += hx * 0.4; look.y += hy * 0.4;
  camera.position.copy(pos); camera.lookAt(look);
  camera.rotation.z += Math.sin(t * 0.37) * 0.004;
}

// ---------- frames ----------
const avg = document.createElement('canvas'); avg.width = 8; avg.height = 5;
const actx = avg.getContext('2d', { willReadFrequently: true });
let shown = -1;
async function showFrame(i) {
  if (i === shown) return;
  const img = new Image(); img.decoding = 'sync';
  img.src = `/frames/f${String(i).padStart(5, '0')}.png`;
  await img.decode();
  screenTex.image = img; screenTex.needsUpdate = true; shown = i;
  actx.drawImage(img, 0, 0, 8, 5);
  const d = actx.getImageData(0, 0, 8, 5).data; let r = 0, g = 0, b = 0;
  for (let k = 0; k < d.length; k += 4) { r += d[k]; g += d[k + 1]; b += d[k + 2]; }
  const n = d.length / 4;
  glow.color.setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
  // a dark frame keeps its hue but never drops below a soft floor, so the laptop never vanishes into the room
  const l = 0.299 * glow.color.r + 0.587 * glow.color.g + 0.114 * glow.color.b, FLOOR = 0.045;
  if (l < FLOOR) {
    const m = Math.max(glow.color.r, glow.color.g, glow.color.b);
    if (m > 1e-4) glow.color.multiplyScalar(Math.min(FLOOR / Math.max(l, 1e-4), 1 / m));
    glow.color.lerp(new THREE.Color(0.03, 0.065, 0.05), 0.35);
  }
}

const DUR = N / FPS + 1.2;                      // the film, then a short fade to black
const cap = document.getElementById('cap'), sig = document.getElementById('sig'), fade = document.getElementById('fade');
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
window.renderAt = async t => {
  await showFrame(Math.min(N - 1, Math.floor(t * FPS + 1e-6)));
  const lum = 0.299 * glow.color.r + 0.587 * glow.color.g + 0.114 * glow.color.b;
  glow.intensity = 5.5 + 10 * (0.35 - Math.min(0.35, lum));     // dark frames still read; bright ones don't blow out
  shot(t, DUR);
  film.uniforms.t.value = t;
  cap.style.opacity = 1 - sm(N / FPS - 5.5, N / FPS - 4.8, t);  // the caption steps aside for the end card
  sig.style.opacity = sm(N / FPS - 4.5, N / FPS - 3.6, t);
  fade.style.opacity = sm(N / FPS + 0.2, DUR, t);
  composer.render();
};
window.DURATION = DUR;
await document.fonts.ready;
window.READY = true;
