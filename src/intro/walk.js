// The walk: the real Ghassen, cut out of a green-screen clip, crosses in front of the title.
// The clip is prepared offline (scripts/key-walk.py) into one video with colour on the left half and
// the matte on the right half, plus a JSON path that moves the cropped window smoothly so he never judders.
// Without the clip yet, a dark placeholder figure walks the same path.
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

const keyedFrag = /* glsl */`
  uniform sampler2D map; uniform float opacity; uniform float shadow; uniform vec3 tint;
  varying vec2 vUv;
  void main(){
    vec3 col = texture2D(map, vec2(vUv.x * 0.5, vUv.y)).rgb;
    float a = texture2D(map, vec2(0.5 + vUv.x * 0.5, vUv.y)).r;
    if (shadow > 0.5) { gl_FragColor = vec4(tint * a * opacity, a * opacity); return; }
    gl_FragColor = vec4(col * opacity, a * opacity);   // the clip is premultiplied
    #include <colorspace_fragment>
  }`;
// the still: Ghassen cut out of a real photo (straight alpha). He rises out of the floor behind a burning
// gold line, rim-lit in gold from the right and emerald from the left, and the hem of the cape breathes.
const stillFrag = /* glsl */`
  uniform sampler2D map; uniform float opacity; uniform float shadow; uniform vec3 tint;
  uniform float time; uniform float reveal; uniform vec3 gold; uniform vec3 emerald;
  varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  void main(){
    vec2 uv = vUv;
    float low = smoothstep(0.62, 0.02, uv.y) * smoothstep(0.06, 0.26, abs(uv.x - 0.42));
    uv.x += sin(uv.y * 11.0 - time * 1.7 + uv.x * 3.0) * 0.005 * low;
    vec4 t = texture2D(map, uv);
    float a = t.a;
    // soft rim: how much of the light side is empty, sampled at two distances
    float rimG = a * (1.0 - 0.5 * (texture2D(map, uv + vec2(0.003, 0.0015)).a + texture2D(map, uv + vec2(0.0065, 0.003)).a));
    float rimE = a * (1.0 - 0.5 * (texture2D(map, uv + vec2(-0.003, 0.001)).a + texture2D(map, uv + vec2(-0.0065, 0.002)).a));
    float h = uv.y + (noise(uv * vec2(4.0, 7.0) + time * 0.3) - 0.5) * 0.04;
    float front = reveal * 1.55 - 0.3;
    float vis = smoothstep(front + 0.22, front - 0.04, h);
    float edge = exp(-pow((h - front - 0.06) / 0.09, 2.0)) * (1.0 - smoothstep(0.8, 1.0, reveal)) * vis;
    float A = a * opacity * vis;
    if (shadow > 0.5) { gl_FragColor = vec4(tint * a * opacity * vis, a * opacity * vis); return; }
    vec3 col = pow(t.rgb, vec3(0.92)) * 1.1;
    col += gold * rimG * 0.9 + emerald * rimE * 0.45;
    col += gold * 0.45 * edge + gold * rimG * 0.8 * (1.0 - smoothstep(0.6, 1.0, reveal));
    gl_FragColor = vec4(col * A, A);
    #include <colorspace_fragment>
  }`;
const vert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

function placeholderFigure() {
  // side-by-side colour | matte so it goes through the same shader as the real clip
  const w = 512, h = 1024;
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h;
  const g = c.getContext('2d');
  const draw = (ctx, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.ellipse(w / 2, 150, 70, 88, 0, 0, 7); ctx.fill();               // head
    ctx.beginPath(); ctx.moveTo(w / 2 - 150, 300); ctx.quadraticCurveTo(w / 2, 240, w / 2 + 150, 300);
    ctx.lineTo(w / 2 + 130, 760); ctx.lineTo(w / 2 - 130, 760); ctx.closePath(); ctx.fill(); // body
    ctx.fillRect(w / 2 - 120, 740, 105, 284); ctx.fillRect(w / 2 + 15, 740, 105, 284);       // legs
  };
  g.fillStyle = '#000'; g.fillRect(0, 0, w * 2, h);
  g.save(); draw(g, '#121614'); g.restore();
  g.save(); g.translate(w, 0); draw(g, '#fff'); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// sparks off the burning title: each one is born where the burn front passes and drifts up and towards us
const emberVert = /* glsl */`
  attribute vec4 seed; attribute float born;
  uniform float uT; uniform float uScale;
  varying float vLife; varying float vHeat;
  void main(){
    float age = uT - born; float life = 0.9 + seed.w * 1.1;
    vLife = age / life; vHeat = seed.z;
    vec3 p = position;
    p.x += (seed.x - 0.5) * 3.0 * age + 0.5 * sin(age * 3.0 + seed.y * 6.28);
    p.y += (3.0 + seed.y * 7.0) * (1.0 - exp(-age * 1.4)) / 1.4;
    p.z += (2.0 + seed.z * 6.0) * (1.0 - exp(-age * 1.8)) / 1.8;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float alive = step(0.0, age) * step(vLife, 1.0);
    gl_PointSize = alive * (0.18 + 0.42 * seed.x * seed.y) * uScale / -mv.z;
  }`;
const emberFrag = /* glsl */`
  varying float vLife; varying float vHeat;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    vec3 hot = vec3(1.0, 0.92, 0.7), warm = vec3(1.0, 0.55, 0.15), cool = vec3(0.6, 0.12, 0.02);
    vec3 c = mix(hot, warm, smoothstep(0.0, 0.35, vLife)); c = mix(c, cool, smoothstep(0.45, 1.0, vLife));
    float f = smoothstep(0.0, 0.06, vLife) * (1.0 - smoothstep(0.6, 1.0, vLife));
    gl_FragColor = vec4(c * a * f * (1.4 + vHeat), 1.0);
  }`;
// dust in the light, slowly drifting: depth and life in the hero shot
const dustVert = /* glsl */`
  attribute vec4 seed;
  uniform float uT; uniform float uScale; uniform float uOn;
  varying float vA;
  void main(){
    vec3 p = position;
    p.x += sin(uT * (0.15 + seed.x * 0.2) + seed.y * 6.28) * 1.2 + uT * 0.25;
    p.y += sin(uT * (0.11 + seed.y * 0.17) + seed.z * 6.28) * 0.9 + uT * (0.08 + 0.12 * seed.w);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vA = uOn * (0.35 + 0.65 * (0.5 + 0.5 * sin(uT * (0.6 + seed.w) + seed.x * 6.28)));
    gl_PointSize = (0.05 + 0.13 * seed.z) * uScale / -mv.z;
  }`;
const dustFrag = /* glsl */`
  varying float vA;
  void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a * vA * 0.55, 1.0); }`;

export async function buildWalk({ base, title, capture, renderer }) {
  const { scene, font, capH, layout } = title;
  let tex, video = null, path = null, aspect = 0.5, still = false;
  const stillTex = await new Promise(res => new THREE.TextureLoader().load(`${base}img/hero-cut.webp`, res, undefined, () => res(null)));
  if (stillTex) {
    still = true; tex = stillTex; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    aspect = stillTex.image.width / stillTex.image.height;
    path = { duration: 6, fps: 30, cx: null, heightFrac: 0.9 };
  } else try {
    const meta = await (await fetch(`${base}video/walk.json`)).json();
    video = document.createElement('video');
    Object.assign(video, { src: `${base}video/walk-keyed.mp4`, muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' });
    await new Promise((res, rej) => { video.onloadeddata = res; video.onerror = rej; video.load(); });
    tex = new THREE.VideoTexture(video); tex.colorSpace = THREE.SRGBColorSpace;
    path = meta; aspect = meta.window[0] / meta.window[1];
  } catch {
    tex = placeholderFigure(); video = null;
    path = { duration: 6, fps: 30, window: [512, 1024], frame: [1920, 1080], cx: null, bottom: 1.0 };
  }

  const dur = path.duration;
  const mats = [0, 1].map(s => new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, opacity: { value: 0 }, shadow: { value: s }, tint: { value: new THREE.Color('#010604') },
      time: { value: 0 }, reveal: { value: 0 }, gold: { value: new THREE.Color('#ffc46b') }, emerald: { value: new THREE.Color('#13a866') } },
    vertexShader: vert, fragmentShader: still ? stillFrag : keyedFrag, transparent: true, premultipliedAlpha: true, depthWrite: false,
  }));
  // person height: from just above the hair to mid-thigh fills ~92% of the frame in the source clip
  const personH = capH * 2.05;
  const personW = personH * aspect;
  const person = new THREE.Mesh(new THREE.PlaneGeometry(personW, personH), mats[0]);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(personW, personH), mats[1]);
  person.renderOrder = 10; shadow.renderOrder = 9;
  scene.add(shadow, person);

  // --- the job title in iron, two lines, letters on vertical hinges so they can swing open ---
  const lines = title.jobLines;
  const size = 10 * 0.8, depth = 1.3, track = 10 * 0.8 * 0.045;   // shallow letters + a little tracking keep it crisp
  // the job title reads first: brighter, whiter metal than the name plate
  const jobMetal = title.metal.clone();
  jobMetal.color.set('#eef1f1'); jobMetal.roughness = 0.3; jobMetal.emissive = new THREE.Color('#ffffff'); jobMetal.emissiveIntensity = 0.08;
  const titleGroup = new THREE.Group();
  const titleLetters = [];
  const lineGap = size * 1.32;
  let maxW = 0;
  const built = lines.map((line, li) => {
    let x = 0; const items = [];
    for (const ch of line) {
      const adv = ((font.data.glyphs[ch] || font.data.glyphs[' ']).ha / font.data.resolution) * size;
      if (ch !== ' ') {
        const g = new TextGeometry(ch, { font, size, depth, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 2 });
        g.computeBoundingBox(); const b = g.boundingBox; const cw = b.max.x - b.min.x;
        g.translate(-b.min.x - cw / 2, 0, 0);
        const m = new THREE.Mesh(g, jobMetal);
        const pivot = new THREE.Group(); pivot.add(m);
        pivot.position.set(x + cw / 2, -li * lineGap, 0);
        pivot.rotation.y = Math.PI / 2; pivot.visible = false;
        items.push(pivot); titleLetters.push(pivot);
      }
      x += adv + track;
    }
    maxW = Math.max(maxW, x);
    return { items, width: x };
  });
  built.forEach(l => { const g = new THREE.Group(); l.items.forEach(p => g.add(p)); titleGroup.add(g); });
  scene.add(titleGroup);
  // place the title block in the left half, vertically centred on the old name plate
  titleGroup.position.set(layout.px0 + 0.5, capH * 0.18, 0);

  // ---------- the exit burn: the front's path, the sparks it throws, the dust that stays ----------
  const xA = layout.px0 - 3.5, xB = layout.cursorEnd + 3.5;
  const B0 = 0.1, B1 = 1.5;                                   // seconds into the walk
  const burnX = t => { const k = Math.min(1, Math.max(0, (t - B0) / (B1 - B0))); return xA + (xB - xA) * (k * k * (3 - 2 * k) * 0.6 + k * 0.4); };
  const burnT = x => { let lo = B0, hi = B1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (burnX(m) < x) lo = m; else hi = m; } return lo; };
  let rs = 11; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  const NE = 1400;
  const ePos = new Float32Array(NE * 3), eSeed = new Float32Array(NE * 4), eBorn = new Float32Array(NE);
  const spanName = layout.px1 - layout.px0, spanWord = layout.cursorEnd - (layout.px1 + layout.gap);
  for (let i = 0; i < NE; i++) {
    const onName = rnd() < spanName / (spanName + spanWord);
    const x = onName ? layout.px0 + rnd() * spanName : layout.px1 + layout.gap + rnd() * spanWord;
    ePos[i * 3] = x; ePos[i * 3 + 1] = (rnd() - 0.5) * (layout.py1 - layout.py0); ePos[i * 3 + 2] = title.DEPTH * (0.3 + 0.8 * rnd());
    eSeed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    eBorn[i] = burnT(x) + (rnd() - 0.3) * 0.12;
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  eGeo.setAttribute('seed', new THREE.BufferAttribute(eSeed, 4));
  eGeo.setAttribute('born', new THREE.BufferAttribute(eBorn, 1));
  const eMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: -10 }, uScale: { value: 800 } }, vertexShader: emberVert, fragmentShader: emberFrag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const embers = new THREE.Points(eGeo, eMat); embers.frustumCulled = false; embers.renderOrder = 12; scene.add(embers);
  const ND = 320;
  const dPos = new Float32Array(ND * 3), dSeed = new Float32Array(ND * 4);
  for (let i = 0; i < ND; i++) {
    dPos.set([(rnd() - 0.5) * title.total * 1.3, (rnd() - 0.5) * capH * 4.5, title.DEPTH + 3 + rnd() * 40], i * 3);
    dSeed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('seed', new THREE.BufferAttribute(dSeed, 4));
  const dMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uScale: { value: 800 }, uOn: { value: 0 } }, vertexShader: dustVert, fragmentShader: dustFrag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(dGeo, dMat); dust.frustumCulled = false; dust.renderOrder = 8; scene.add(dust);
  const dbSize = new THREE.Vector2();

  // where things are on screen (for DOM text), filled in update()
  const screen = { titleBottomLeft: new THREE.Vector2(), titleTopLeft: new THREE.Vector2() };
  const v = new THREE.Vector3();

  async function seek(t) {
    if (!video) return;
    const target = Math.min(dur - 0.001, Math.max(0, t));
    if (Math.abs(video.currentTime - target) < 0.5 / path.fps) return;
    video.currentTime = target;
    await new Promise(r => { video.onseeked = r; });
  }

  // t: seconds since the walk began
  function update(t, camera, playing) {
    const k = Math.min(1, Math.max(0, t / dur));
    // the person stands on a plane in front of the title; x follows the saved, smoothed path
    const zP = title.DEPTH + 7;
    const distToCam = camera.position.z - zP;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distToCam;
    const visW = visH * camera.aspect;
    let cx;
    if (still) { cx = 0.73 - 0.015 * THREE.MathUtils.smoothstep(t, 0, dur); }
    else if (path.cx) { const i = Math.min(path.cx.length - 1, Math.floor(t * path.fps)); cx = path.cx[Math.max(0, i)]; }
    else { const e = 1 - Math.pow(1 - Math.min(1, t / (dur * 0.55)), 2.2); cx = THREE.MathUtils.lerp(-0.12, 0.74, e); }
    const scale = visH / personH * (path.heightFrac || 0.95) * (still ? 1 + 0.025 * THREE.MathUtils.smoothstep(t, 0, dur) : 1);
    person.scale.setScalar(scale);
    const worldX = camera.position.x + (cx - 0.5) * visW;
    const bottomY = camera.position.y - visH / 2 + (still ? visH * 0.03 : -personH * scale * 0.02);
    person.position.set(worldX, bottomY + (personH * scale) / 2, zP);
    shadow.scale.copy(person.scale);
    shadow.position.set(worldX + 1.6, person.position.y + 0.4, 0.05);
    for (const m of mats) { m.uniforms.time.value = t; m.uniforms.reveal.value = still ? THREE.MathUtils.smoothstep(t, 0.75, 2.2) : 1; }
    mats[0].uniforms.opacity.value = t > 0 ? 1 : 0;
    mats[1].uniforms.opacity.value = 0;                     // no cast shadow: the plate he stood against has burned away
    shadow.visible = false;
    if (video && playing && video.paused && t > 0 && t < dur) video.play().catch(() => {});

    // the exit: GHASSEN and PORTFOLIO burn away left to right, throwing sparks; the logo takes over in the corner
    title.setBurn(t < 0 ? -1e4 : burnX(t));
    const gone = t > B1 + 0.1;
    title.nameGroup.visible = !gone; title.wordLetters.forEach(p => { p.visible = !gone; });
    renderer.getDrawingBufferSize(dbSize);
    const ppu = dbSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    eMat.uniforms.uT.value = t; eMat.uniforms.uScale.value = ppu;
    embers.visible = t > 0 && t < B1 + 2.2;
    dMat.uniforms.uT.value = t + 8; dMat.uniforms.uScale.value = ppu; dMat.uniforms.uOn.value = THREE.MathUtils.smoothstep(t, 0.4, 2.0);
    dust.visible = t > 0.3;
    const logo = THREE.MathUtils.smoothstep(t, 1.35, 1.9);
    // calm the travelling key light once the job title is up, so the iron never blows out
    if (title.lights) title.lights.sweep.intensity *= 1 - 0.55 * THREE.MathUtils.smoothstep(t, 1.0, 2.4);
    const logoOn = logo > 0.5;

    // the job title swings open, letter by letter, where the name was
    titleLetters.forEach((p, i) => {
      const s = THREE.MathUtils.smoothstep(t, 1.25 + i * 0.045, 1.95 + i * 0.045);
      const over = Math.sin(s * Math.PI) * 0.18;
      p.rotation.y = (1 - s) * -Math.PI / 2 - over * (1 - s);
      p.visible = s > 0.001;
    });

    v.set(titleGroup.position.x, titleGroup.position.y - lineGap * (lines.length - 1) - size * 0.35, 0).project(camera);
    screen.titleBottomLeft.set((v.x + 1) / 2, (1 - v.y) / 2);
    v.set(titleGroup.position.x, titleGroup.position.y + size, 0).project(camera);
    screen.titleTopLeft.set((v.x + 1) / 2, (1 - v.y) / 2);
    const textOn = THREE.MathUtils.smoothstep(t, 2.6, 3.4);
    return { logoOn, logo, textOn, screen };
  }

  function reset() { if (video) { video.pause(); video.currentTime = 0; } }
  return { update, seek, reset, duration: dur, hasVideo: !!video };
}
