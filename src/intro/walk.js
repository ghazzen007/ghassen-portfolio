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
  let tex, video = null, path = null, aspect = 0.5;
  try {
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
    uniforms: { map: { value: tex }, opacity: { value: 0 }, shadow: { value: s }, tint: { value: new THREE.Color('#010604') } },
    vertexShader: vert, fragmentShader: keyedFrag, transparent: true, premultipliedAlpha: true, depthWrite: false,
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
  const size = 10 * 0.62, depth = 2.4;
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
        const m = new THREE.Mesh(g, title.metal);
        const pivot = new THREE.Group(); pivot.add(m);
        pivot.position.set(x + cw / 2, -li * lineGap, 0);
        pivot.rotation.y = Math.PI / 2; pivot.visible = false;
        items.push(pivot); titleLetters.push(pivot);
      }
      x += adv;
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
    if (path.cx) { const i = Math.min(path.cx.length - 1, Math.floor(t * path.fps)); cx = path.cx[Math.max(0, i)]; }
    else { const e = 1 - Math.pow(1 - Math.min(1, t / (dur * 0.55)), 2.2); cx = THREE.MathUtils.lerp(-0.12, 0.74, e); }
    const scale = visH / personH * (path.heightFrac || 0.95);
    person.scale.setScalar(scale);
    const worldX = camera.position.x + (cx - 0.5) * visW;
    const bottomY = camera.position.y - visH / 2 - personH * scale * 0.02;
    person.position.set(worldX, bottomY + (personH * scale) / 2, zP);
    shadow.scale.copy(person.scale);
    shadow.position.set(worldX + 1.6, person.position.y + 0.4, 0.05);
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
