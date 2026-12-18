import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import '@fontsource/anton/400.css';
import '@fontsource/bangers/400.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/800.css';
import './style.css';
import { profile, projects } from './content.js';
import { renderSections } from './sections.js';
import { buildTitle } from './intro/title.js';
import { buildBoot } from './intro/boot.js';
import { buildWalk } from './intro/walk.js';

const BASE = import.meta.env.BASE_URL;
const q = new URLSearchParams(location.search);
const CAPTURE = q.has('capture');            // deterministic frame-by-frame rendering for the trailer
const FPS = +q.get('fps') || 30;              // capture frame rate (sets the motion-blur length)
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches && !CAPTURE;
const $ = s => document.querySelector(s);

renderSections();

// ---------- renderer & post ----------
const stage = $('#stage');
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 3000);

const FilmShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, grain: { value: 0.06 }, vignette: { value: 0.9 }, ca: { value: 0.0015 }, fade: { value: 0 }, lift: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float grain; uniform float vignette; uniform float ca; uniform float fade; uniform float lift; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time * 61.7) * 43758.5453); }
    void main(){
      vec2 d = (vUv - 0.5);
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + d * ca).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - d * ca).b;
      c *= 1.0 - vignette * dot(d, d) * 1.1;
      c = c * (1.0 + lift) + lift * vec3(0.05, 0.09, 0.07);
      c += (h(vUv * 1000.0) - 0.5) * grain;
      gl_FragColor = vec4(c * (1.0 - fade), 1.0);
    }`,
};

// horizontal motion blur for the reel's whip-pans: `amount` is the blur length in frame widths
const PanBlurShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;
    void main(){ vec4 c = vec4(0.0);
      for (int i = 0; i < 16; i++) { c += texture2D(tDiffuse, vUv + vec2(amount * (float(i) / 15.0 - 0.5), 0.0)); }
      gl_FragColor = c / 16.0; }`,
};

// radial blur from the centre: the moment we punch through the monitor into the corridor
const ZoomBlurShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;
    void main(){ vec2 d = vUv - 0.5; vec4 c = vec4(0.0);
      for (int i = 0; i < 20; i++) { c += texture2D(tDiffuse, 0.5 + d * (1.0 - amount * float(i) / 19.0)); }
      gl_FragColor = c / 20.0; }`,
};

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(new THREE.Scene(), camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.6, 0.82);
const film = new ShaderPass(FilmShader);
if (CAPTURE) { film.uniforms.grain.value = 0.032; film.uniforms.ca.value = 0.0008; }   // the recording stays crisp through LinkedIn's re-encode
const panBlur = new ShaderPass(PanBlurShader); panBlur.enabled = false;
const zoomBlur = new ShaderPass(ZoomBlurShader); zoomBlur.enabled = false;
const bokeh = new BokehPass(new THREE.Scene(), camera, { focus: 10, aperture: 0.004, maxblur: 0.01 }); bokeh.enabled = false;
composer.addPass(renderPass); composer.addPass(bokeh); composer.addPass(panBlur); composer.addPass(zoomBlur); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(film);
const screenRT = new THREE.WebGLRenderTarget(16, 16, { samples: 4, type: THREE.HalfFloatType });

let W = 1, H = 1, hudSizer = null;
function resize() {
  const vw = innerWidth, vh = innerHeight;
  // phones in portrait get a letterboxed 16:9 film frame; wide screens are full bleed
  const wide = vw / vh > 1.35;
  W = vw; H = wide ? vh : Math.round(vw * 9 / 16);
  if (CAPTURE) { W = +q.get('w') || 1920; H = +q.get('h') || 1080; }
  stage.style.setProperty('--fh', `${H}px`);
  stage.classList.toggle('boxed', !wide && !CAPTURE);
  const pr = CAPTURE ? (+q.get('pr') || 1) : Math.min(devicePixelRatio, W > 1600 ? 1.25 : 1.6);
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
  composer.setPixelRatio(pr); composer.setSize(W, H);
  screenRT.setSize(Math.round(W * pr), Math.round(H * pr));
  camera.aspect = W / H; camera.updateProjectionMatrix();
  if (hudSizer) hudSizer(W, H, pr);
}
resize(); addEventListener('resize', resize);

// ---------- build the film ----------
const loadBar = $('#load i');
const progress = p => { if (loadBar) loadBar.style.width = `${Math.round(p * 100)}%`; };
progress(0.1);
const title = await buildTitle({ renderer, jobLines: profile.metalTitle });
progress(0.45);
const boot = await buildBoot({ base: BASE, renderer, hud: $('#hud'), uiScale: CAPTURE ? 2 : 1, barsOn: () => !stage.classList.contains('boxed') });
hudSizer = boot.sizeHud; resize();
progress(0.75);
const walk = await buildWalk({ base: BASE, title, capture: CAPTURE, renderer });
progress(0.9);
// the projects reel exists only in the trailer recording
const reelMod = CAPTURE ? await import('./projects3d/reel.js') : null;
const reel = reelMod ? await reelMod.buildReel({ renderer, font: title.font }) : null;
progress(0.95);

const T = {
  comicEnd: boot.total,                       // the dive ends: the screen fills the frame and we cut to the corridor
  titleStart: boot.total - boot.lead,         // the corridor is already flying on the monitor before the cut
  boot: boot.marks, typing: boot.typing,
  titleFly: title.durations.fly,
};
T.walkStart = T.titleStart + title.durations.fly + title.durations.hold;
T.walkEnd = T.walkStart + walk.duration;
T.end = T.walkStart + Math.max(walk.duration, 5.2);
if (reel) {
  T.reel = T.end + 0.5;                        // gold flash from the hero into the projects
  T.marks = [-1, 0, 1, 2, 3, 4, 5].map(k => +(T.reel + reelMod.reelMark(k)).toFixed(3));
  T.card = T.reel + reel.duration - 0.25;
}

// pre-render every part once so nothing compiles in the middle of the film
const bo = {};
for (const t of [0.8, 3, 4.5, 7.5, 9.8]) { const o = boot.update(t, W / H, bo); renderPass.scene = o.scene; renderPass.camera = o.camera; bokeh.enabled = !!o.dof; if (o.dof) { bokeh.scene = o.scene; bokeh.camera = o.camera; } composer.render(); }
bokeh.enabled = false; boot.clearHud();
title.update(camera, T.titleFly); renderer.render(title.scene, camera);
renderer.compile(title.scene, camera);
progress(1);

// ---------- overlays ----------
const sfxEl = $('#sfx');
const bars = $('#bars');
const logo = $('#logo');
const hero = $('#hero-text');
const mouse = { x: 0, y: 0, active: false };
addEventListener('pointermove', e => {
  if (state.t < T.walkEnd) return;
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.y = -(((e.clientY - r.top) / r.height) * 2 - 1); mouse.active = true;
});

function showSfx(s) {
  if (!s) { sfxEl.style.opacity = 0; return; }
  if (sfxEl.textContent !== s.text) sfxEl.textContent = s.text;
  const pop = Math.min(1, s.age / 0.14);
  const scale = s.age < 0.14 ? 0.3 + pop * 1.0 : 1.3 - Math.min(0.3, (s.age - 0.14) * 0.6);
  sfxEl.style.opacity = 1;
  sfxEl.style.left = `${s.x * 100}%`; sfxEl.style.top = `${s.y * 100}%`;
  sfxEl.style.transform = `translate(-50%,-50%) rotate(${s.r}deg) scale(${scale})`;
}

// ---------- the clock ----------
const state = { t: 0, playing: false, done: false };
let hudOn = false;
const audio = $('#score');

function frame(t) {
  state.t = t;
  film.uniforms.time.value = t;
  panBlur.enabled = false; zoomBlur.enabled = false; film.uniforms.lift.value = 0;
  if (reel && t >= T.reel) { if (hudOn) { boot.clearHud(); hudOn = false; } bokeh.enabled = false; film.uniforms.fade.value = 0; bloom.radius = 0.6; reelFrame(t - T.reel); composer.render(); return; }
  if (t < T.comicEnd) {
    // the opening at the desk. From the monitor shot on, the screen shows the corridor, already moving.
    showSfx(null);
    const o = boot.update(t, W / H, bo);
    if (t > boot.monitorStart) {
      // the corridor, already flying, seen through the monitor
      title.update(camera, t - T.titleStart);
      renderer.setRenderTarget(screenRT); renderer.render(title.scene, camera); renderer.setRenderTarget(null);
      boot.desk.screenUniforms.tLive.value = screenRT.texture;
    }
    renderPass.scene = o.scene; renderPass.camera = o.camera;
    bokeh.enabled = !!o.dof;
    if (o.dof) {
      bokeh.scene = o.scene; bokeh.camera = o.camera;
      bokeh.uniforms.focus.value = o.dof.focus; bokeh.uniforms.aperture.value = o.dof.aperture; bokeh.uniforms.maxblur.value = o.dof.maxblur;
      bokeh.uniforms.aspect.value = W / H;
    }
    [bloom.strength, bloom.radius, bloom.threshold] = o.bloom;
    film.uniforms.fade.value = o.fade || 0;
    punch(t);
    hudOn = true;
    bars.style.setProperty('--b', 1); bars.style.visibility = 'visible';
  } else {
    showSfx(null);
    if (hudOn) { boot.clearHud(); hudOn = false; }
    bokeh.enabled = false; film.uniforms.fade.value = 0; bloom.radius = 0.6;
    const tt = t - T.titleStart;
    title.update(camera, Math.min(tt, (reel ? T.reel : T.walkEnd) - T.titleStart), mouse);
    const w = walk.update(t - T.walkStart, camera, state.playing);
    renderPass.scene = title.scene; renderPass.camera = camera;
    bloom.strength = 0.32; bloom.threshold = 0.92;
    punch(t);
    // the black widescreen bars slide away when the title lands
    const b = 1 - THREE.MathUtils.smoothstep(tt, T.titleFly - 0.6, T.titleFly + 0.8);
    bars.style.setProperty('--b', b);
    bars.style.visibility = b < 0.01 ? 'hidden' : 'visible';
    logo.classList.toggle('on', w.logoOn);
    logo.style.opacity = w.logo.toFixed(3);
    hero.style.opacity = w.textOn;
    hero.style.pointerEvents = w.textOn > 0.5 ? 'auto' : 'none';
    hero.style.setProperty('--x', `${w.screen.titleBottomLeft.x * 100}%`);
    hero.style.setProperty('--y', `${w.screen.titleBottomLeft.y * 100}%`);
  }
  composer.render();
}

// the punch through the monitor: a short radial blur and a lift of light, centred on the cut
function punch(t) {
  const x = (t - T.comicEnd) / 0.11;
  const k = Math.abs(x) < 3 ? Math.exp(-x * x) : 0;
  zoomBlur.enabled = k > 0.01; zoomBlur.uniforms.amount.value = 0.07 * k;
  film.uniforms.lift.value = 0.22 * k;
}

// ---------- the projects reel (trailer only) ----------
const reelEl = $('#reel');
const reelCards = reel ? projects.map((p, i) => {
  const el = document.createElement('div'); el.className = 'card';
  el.innerHTML = `<div class="rk"><b>${String(i + 1).padStart(2, '0')}</b><i></i><span>${p.tag}</span></div><h3>${p.reelName || p.name}</h3><p>${p.reel}</p>`;
  reelEl.appendChild(el); return el;
}) : [];
const reelIntro = reel ? Object.assign(document.createElement('div'), { className: 'intro', textContent: 'Six things I built' }) : null;
if (reelIntro) reelEl.appendChild(reelIntro);
function reelFrame(rt) {
  const r = reel.update(rt, W / H);
  renderPass.scene = reel.scene; renderPass.camera = reel.camera;
  bloom.strength = 0.28; bloom.threshold = 0.9;
  const blur = Math.abs(r.speed) / FPS * 0.3;           // a 108-degree shutter: crisp, with just enough smear
  panBlur.enabled = blur > 0.0004; panBlur.uniforms.amount.value = blur;
  bars.style.visibility = 'hidden';
  logo.classList.remove('on'); logo.style.opacity = 0; hero.style.opacity = 0;
  r.labels.forEach(l => {
    const el = reelCards[l.i];
    el.style.opacity = l.o.toFixed(3);
    el.style.transform = `translate(${(l.x + 0.172) * W + (1 - l.o) * 24}px, ${l.y * H}px) translateY(-50%)`;
  });
  reelIntro.style.opacity = r.intro.o.toFixed(3);
  reelIntro.style.left = `${r.intro.x * 100}%`; reelIntro.style.top = `${r.intro.y * 100 - 2.5}%`;
}

let raf = 0, t0 = 0;
function loop(now) {
  const t = (now - t0) / 1000;
  frame(Math.min(t, T.end));
  if (t >= T.end && !state.done) finish();
  raf = requestAnimationFrame(loop);
}

function play() {
  document.body.classList.add('playing');
  document.body.classList.remove('finished');
  state.playing = true; state.done = false;
  walk.reset();
  cancelAnimationFrame(raf);
  t0 = performance.now();
  if (audio) { audio.currentTime = 0; audio.play().catch(() => {}); }
  raf = requestAnimationFrame(loop);
}
function finish() {
  state.done = true;
  document.body.classList.add('finished');
}
function skip() {
  if (audio) audio.pause();
  t0 = performance.now() - T.end * 1000;
  frame(T.end); finish();
}

$('#enter').addEventListener('click', () => { $('#gate').classList.add('gone'); play(); });
$('#gate-skip').addEventListener('click', () => { $('#gate').classList.add('gone'); state.playing = true; cancelAnimationFrame(raf); t0 = performance.now() - T.end * 1000; raf = requestAnimationFrame(loop); skip(); });
$('#skip').addEventListener('click', skip);
$('#replay').addEventListener('click', () => { scrollTo({ top: 0, behavior: 'instant' }); play(); });
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea')) return;
  if (e.key === 'r' || e.key === 'R') { scrollTo({ top: 0, behavior: 'instant' }); $('#gate').classList.add('gone'); play(); }
  if (e.key === 'Escape' && state.playing && !state.done) skip();
});

document.body.classList.add('ready');

if (CAPTURE) {
  $('#gate').classList.add('gone');
  document.body.classList.add('playing', 'capture');
  state.playing = false;
  window.__T = T;
  const card = $('#endcard'), flash = $('#flash');
  window.__frame = async t => {
    await walk.seek(Math.min(t, T.end) - T.walkStart);
    frame(t < T.reel ? t : Math.min(t, T.card + 1.2));
    // into the reel: an anamorphic streak draws across the frame, opens into a flash, and clears on the projects
    const ss = THREE.MathUtils.smoothstep;
    const sx = ss(t, T.reel - 0.32, T.reel - 0.04) * 1.6 + ss(t, T.reel, T.reel + 0.5) * 0.4;
    const sy = 0.035 + ss(t, T.reel - 0.06, T.reel + 0.08) * 2.4 + ss(t, T.reel + 0.08, T.reel + 0.6) * 1.5;
    const fo = ss(t, T.reel - 0.32, T.reel - 0.22) * (1 - ss(t, T.reel + 0.1, T.reel + 0.55));
    flash.style.opacity = fo.toFixed(3);
    flash.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    if (t < T.reel) film.uniforms.lift.value = Math.max(film.uniforms.lift.value, 0.35 * ss(t, T.reel - 0.3, T.reel));
    // the end card builds line by line
    const c = ss(t, T.card, T.card + 0.45);
    card.style.opacity = c;
    const step = (el, t0, dy = 26) => { const k = ss(t, T.card + t0, T.card + t0 + 0.55); el.style.opacity = k.toFixed(3); el.style.transform = `translateY(${((1 - k) * dy).toFixed(2)}px)`; };
    step(card.querySelector('p'), 0.15);
    const h2 = card.querySelector('h2');
    const hk = ss(t, T.card + 0.3, T.card + 0.9);
    h2.style.opacity = hk.toFixed(3);
    h2.style.transform = `scale(${(1.1 - 0.1 * ss(t, T.card + 0.3, T.card + 3.6)).toFixed(4)})`;
    h2.style.backgroundPosition = `${(-40 + 180 * ss(t, T.card + 0.7, T.card + 2.3)).toFixed(1)}% 0, 0 0`;
    step(card.querySelector('span'), 0.85);
    step(card.querySelector('.cta-link'), 1.25, 18);
    return true;
  };
  window.__ready = true;
} else if (REDUCED) {
  $('#gate').classList.add('gone');
  state.playing = true; t0 = performance.now() - T.end * 1000; raf = requestAnimationFrame(loop); skip();
}
