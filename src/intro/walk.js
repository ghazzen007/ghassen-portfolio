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
    float h = uv.y + (noise(uv * vec2(16.0, 34.0) + time * 0.5) - 0.5) * 0.08;
    float front = reveal * 1.2 - 0.08;
    float vis = smoothstep(front + 0.012, front - 0.012, h);
    float edge = smoothstep(0.035, 0.0, abs(h - front)) * (1.0 - smoothstep(0.95, 1.0, reveal));
    float A = a * opacity * max(vis, edge);
    if (shadow > 0.5) { gl_FragColor = vec4(tint * a * opacity * vis, a * opacity * vis); return; }
    vec3 col = pow(t.rgb, vec3(0.92)) * 1.1;
    col += gold * rimG * 0.9 + emerald * rimE * 0.45;
    col = mix(col, gold * 2.5, edge);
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

export async function buildWalk({ base, title, capture }) {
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
  jobMetal.color.set('#f1f3f3'); jobMetal.roughness = 0.24; jobMetal.emissive = new THREE.Color('#ffffff'); jobMetal.emissiveIntensity = 0.1;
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
    for (const m of mats) { m.uniforms.time.value = t; m.uniforms.reveal.value = still ? THREE.MathUtils.smoothstep(t, 0.05, 1.6) : 1; }
    mats[0].uniforms.opacity.value = t > 0 ? 1 : 0;
    mats[1].uniforms.opacity.value = t > 0 ? 0.45 : 0;
    if (video && playing && video.paused && t > 0 && t < dur) video.play().catch(() => {});

    // as he passes the plate: the name plate lifts off and flies to the logo corner
    const lift = THREE.MathUtils.smoothstep(t, 0.9, 2.3);
    const corner = new THREE.Vector3(-0.83, 0.84, 0.5).unproject(camera);
    const plateCenter = new THREE.Vector3((layout.px0 + layout.px1) / 2, 0, title.DEPTH / 2);
    const target = corner.clone().sub(camera.position).normalize().multiplyScalar(18).add(camera.position);
    const pos = plateCenter.clone().lerp(target, lift);
    pos.z += Math.sin(lift * Math.PI) * 6;
    const sc = THREE.MathUtils.lerp(1, 0.14, lift);
    title.nameGroup.scale.setScalar(sc);
    // keep it scaling around its own centre
    title.nameGroup.position.copy(pos).sub(plateCenter.clone().multiplyScalar(sc));
    title.nameGroup.visible = lift < 0.999;
    const logoOn = lift > 0.97;

    // PORTFOLIO letters swing shut one by one, then the job title swings open
    title.wordLetters.forEach((p, i) => {
      const s = THREE.MathUtils.smoothstep(t, 1.4 + i * 0.09, 2.0 + i * 0.09);
      p.rotation.y = s * Math.PI / 2;
      p.visible = s < 0.999;
    });
    titleLetters.forEach((p, i) => {
      const s = THREE.MathUtils.smoothstep(t, 2.4 + i * 0.05, 3.1 + i * 0.05);
      const over = Math.sin(s * Math.PI) * 0.18;
      p.rotation.y = (1 - s) * -Math.PI / 2 - over * (1 - s);
      p.visible = s > 0.001;
    });

    v.set(titleGroup.position.x, titleGroup.position.y - lineGap * (lines.length - 1) - size * 0.35, 0).project(camera);
    screen.titleBottomLeft.set((v.x + 1) / 2, (1 - v.y) / 2);
    v.set(titleGroup.position.x, titleGroup.position.y + size, 0).project(camera);
    screen.titleTopLeft.set((v.x + 1) / 2, (1 - v.y) / 2);
    const textOn = THREE.MathUtils.smoothstep(t, 3.6, 4.6);
    return { logoOn, textOn, screen };
  }

  function reset() { if (video) { video.pause(); video.currentTime = 0; } }
  return { update, seek, reset, duration: dur, hasVideo: !!video };
}
