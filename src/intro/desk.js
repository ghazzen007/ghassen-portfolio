// The desk at night: a 65% mechanical keyboard with shine-through emerald legends, keys that press
// on a typing schedule (the score clicks on the same schedule), and the monitor whose screen shows
// the assistant's analysis and then becomes a live window onto the corridor for the dive.
// Units: 1 = one key pitch (19.05 mm).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

const ROWS = [
  [['Esc', 1, 'acc'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['0'], ['-'], ['='], ['⌫', 2], ['Del']],
  [['Tab', 1.5], ['Q'], ['W'], ['E'], ['R'], ['T'], ['Y'], ['U'], ['I'], ['O'], ['P'], ['['], [']'], ['\\', 1.5], ['PgUp']],
  [['Caps', 1.75], ['A'], ['S'], ['D'], ['F'], ['G'], ['H'], ['J'], ['K'], ['L'], [';'], ["'"], ['Enter', 2.25, 'acc'], ['PgDn']],
  [['Shift', 2.25], ['Z'], ['X'], ['C'], ['V'], ['B'], ['N'], ['M'], [','], ['.'], ['/'], ['Shift', 1.75], ['↑'], ['End']],
  [['Ctrl', 1.25], ['Fn', 1.25], ['Alt', 1.25], ['', 6.25, 'space'], ['Alt'], ['Ctrl'], ['◆', 1, 'gold'], ['←'], ['↓'], ['→']],
];

// the screen is 16:9 so that, when it fills the frame, it lines up 1:1 with the corridor render
export const SCREEN = { w: 32, h: 18, center: new THREE.Vector3(0, 15.2, -27) };

export function buildDesk({ renderer, typing, uiScale = 1 }) {
  RectAreaLightUniformsLib.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#020403');
  scene.fog = new THREE.Fog('#020403', 40, 95);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;

  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);

  // ---------- keyboard ----------
  const kb = new THREE.Group(); kb.rotation.x = 0.09; kb.position.set(0, 0.55, 0); scene.add(kb);
  const width = 16, depth = 5;
  const caseMat = new THREE.MeshPhysicalMaterial({ color: '#16191b', metalness: 0.85, roughness: 0.32, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const kcase = new THREE.Mesh(new RoundedBoxGeometry(width + 0.7, 0.9, depth + 0.7, 4, 0.22), caseMat);
  kcase.position.set(0, -0.25, 0); kb.add(kcase);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 1, roughness: 0.25 }));
  trim.position.set(0, 0.02, depth / 2 + 0.36); kb.add(trim);
  // the plate under the caps: an emerald glow that shows between the keys
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#0fd38a').multiplyScalar(0.55) });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), glowMat);
  plate.rotation.x = -Math.PI / 2; plate.position.y = 0.21; kb.add(plate);

  // legends atlas
  const labels = [...new Set(ROWS.flat().map(k => k[0]).filter(Boolean))];
  const cell = 128, per = 8, rowsA = Math.ceil(labels.length / per);
  const atlas = document.createElement('canvas'); atlas.width = cell * per; atlas.height = cell * rowsA;
  const ag = atlas.getContext('2d');
  ag.fillStyle = '#fff'; ag.textAlign = 'center'; ag.textBaseline = 'middle';
  labels.forEach((l, i) => {
    const x = (i % per) * cell + cell / 2, y = Math.floor(i / per) * cell + cell / 2;
    ag.font = `600 ${l.length > 2 ? 30 : 54}px "JetBrains Mono", monospace`;
    ag.fillText(l, x, y + 2);
  });
  const atlasTex = new THREE.CanvasTexture(atlas); atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 8;

  const capMats = {
    base: new THREE.MeshPhysicalMaterial({ color: '#1c2024', roughness: 0.55, metalness: 0.0, clearcoat: 0.15, clearcoatRoughness: 0.6, sheen: 0.3, sheenColor: new THREE.Color('#2a3a34') }),
    acc: new THREE.MeshPhysicalMaterial({ color: '#0b6b47', roughness: 0.45, clearcoat: 0.3 }),
    gold: new THREE.MeshPhysicalMaterial({ color: '#b8902e', metalness: 0.9, roughness: 0.3 }),
    space: new THREE.MeshPhysicalMaterial({ color: '#23282c', roughness: 0.5, clearcoat: 0.2 }),
  };
  const geoCache = {};
  const capGeo = w => {
    if (geoCache[w]) return geoCache[w];
    const g = new RoundedBoxGeometry(w - 0.1, 0.46, 0.9, 3, 0.09);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {                       // taper the cap towards the top
      const y = p.getY(i); if (y <= 0) continue;
      const k = THREE.MathUtils.lerp(1, 0.86, y / 0.23);
      p.setX(i, p.getX(i) * (w > 1.5 ? THREE.MathUtils.lerp(1, (w - 0.24) / w, y / 0.23) : k));
      p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return (geoCache[w] = g);
  };
  const keys = [];
  const legendGeo = new THREE.PlaneGeometry(0.56, 0.56);
  ROWS.forEach((row, r) => {
    let x = -width / 2;
    row.forEach(([label, w = 1, kind = label.length > 1 && !'←↓→↑⌫◆'.includes(label) ? 'base' : 'base']) => {
      const cap = new THREE.Mesh(capGeo(w), capMats[kind] || capMats.base);
      const cx = x + w / 2, cz = -depth / 2 + 0.5 + r;
      cap.position.set(cx, 0.48, cz);
      kb.add(cap);
      let legend = null;
      if (label) {
        const i = labels.indexOf(label);
        const g = legendGeo.clone();
        const u0 = (i % per) / per, v0 = 1 - (Math.floor(i / per) + 1) / rowsA, du = 1 / per, dv = 1 / rowsA;
        const uv = g.attributes.uv;
        for (let j = 0; j < uv.count; j++) uv.setXY(j, u0 + uv.getX(j) * du, v0 + uv.getY(j) * dv);
        const m = new THREE.MeshBasicMaterial({ map: atlasTex, transparent: true, depthWrite: false, color: new THREE.Color('#29f0a4'), toneMapped: false });
        legend = new THREE.Mesh(g, m);
        legend.rotation.x = -Math.PI / 2;
        legend.position.set(w > 1.5 ? -w / 2 + 0.5 : 0, 0.232, -0.05);
        cap.add(legend);
      }
      keys.push({ label, cap, legend, x: cx, z: cz, w, row: r });
      x += w;
    });
  });
  const keyByChar = ch => {
    const c = ch.toUpperCase();
    if (c === ' ') return keys.find(k => k.w > 6);
    if (c === '\n') return keys.find(k => k.label === 'Enter');
    if (c === '-') return keys.find(k => k.label === '-');
    return keys.find(k => k.label === c) || null;
  };

  // ---------- desk, mat, monitor ----------
  const deskMat = new THREE.MeshStandardMaterial({ color: '#0e0b09', roughness: 0.62, metalness: 0.0 });
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(220, 120), deskMat);
  desk.rotation.x = -Math.PI / 2; desk.position.set(0, -0.2, -20); scene.add(desk);
  const mat = new THREE.Mesh(new RoundedBoxGeometry(44, 0.12, 20, 2, 0.05), new THREE.MeshStandardMaterial({ color: '#0c0f0e', roughness: 0.95 }));
  mat.position.set(2, -0.14, 1); scene.add(mat);
  const matEdge = new THREE.Mesh(new THREE.BoxGeometry(44.1, 0.04, 0.12), new THREE.MeshStandardMaterial({ color: '#b08a35', metalness: 0.6, roughness: 0.4 }));
  matEdge.position.set(2, -0.06, 11); scene.add(matEdge);

  const mon = new THREE.Group(); mon.position.copy(SCREEN.center); scene.add(mon);
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(SCREEN.w + 0.9, SCREEN.h + 0.9, 1.0, 3, 0.25), new THREE.MeshStandardMaterial({ color: '#0a0b0c', metalness: 0.6, roughness: 0.4 }));
  bezel.position.z = -0.52; mon.add(bezel);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 12, 0.9), new THREE.MeshStandardMaterial({ color: '#2a2d30', metalness: 0.9, roughness: 0.3 }));
  neck.position.set(0, -SCREEN.h / 2 - 4.5, -1.6); mon.add(neck);
  const foot = new THREE.Mesh(new RoundedBoxGeometry(11, 0.5, 7, 2, 0.2), neck.material);
  foot.position.set(0, -SCREEN.center.y - 0.0, -0.5); mon.add(foot);

  // screen: the assistant's analysis (a canvas) or the live corridor
  // drawn in a 1920x1080 design space; the trailer draws it at 2x so the text stays sharp in 4K
  const ui = document.createElement('canvas'); ui.width = 1920 * uiScale; ui.height = 1080 * uiScale;
  const uiTex = new THREE.CanvasTexture(ui); uiTex.colorSpace = THREE.SRGBColorSpace; uiTex.anisotropy = 8;
  const screenUniforms = { tUI: { value: uiTex }, tLive: { value: null }, live: { value: 0 }, gain: { value: 0.92 }, time: { value: 0 } };
  const screenMat = new THREE.ShaderMaterial({
    uniforms: screenUniforms, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D tUI; uniform sampler2D tLive; uniform float live; uniform float gain; uniform float time; varying vec2 vUv;
      void main(){
        vec3 u = texture2D(tUI, vUv).rgb * gain;
        // very faint scanlines on the UI only (never on the live window), and the glass catching the room
        u *= 0.985 + 0.015 * sin(vUv.y * 540.0 * 3.14159);
        float glass = smoothstep(0.0, 0.5, vUv.x + vUv.y * 0.55 - 0.42) * (1.0 - smoothstep(0.5, 1.0, vUv.x + vUv.y * 0.55 - 0.42));
        u += vec3(0.55, 0.75, 0.7) * glass * 0.035;
        vec3 l = live > 0.0 ? texture2D(tLive, vUv).rgb : vec3(0.0);
        // the analysis opens from the centre onto the live corridor, behind a thin emerald ring
        float r = length((vUv - 0.5) * vec2(1.7778, 1.0));
        float R = live * 1.25;
        float m = live >= 1.0 ? 1.0 : 1.0 - smoothstep(R - 0.07, R, r);
        float ring = live > 0.0 ? exp(-pow((r - R + 0.02) / 0.018, 2.0)) * (1.0 - smoothstep(0.8, 1.0, live)) : 0.0;
        gl_FragColor = vec4(mix(u, l, m) + vec3(0.25, 1.0, 0.72) * ring * 1.4, 1.0);
      }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), screenMat);
  mon.add(screen);

  // the screen lights the desk and keys
  const screenLight = new THREE.RectAreaLight('#bfffe6', 4.2, SCREEN.w, SCREEN.h);
  screenLight.position.copy(SCREEN.center).add(new THREE.Vector3(0, 0, 0.2));
  screenLight.lookAt(0, 0, 6); scene.add(screenLight);
  const rim = new THREE.SpotLight('#ffb44a', 260, 70, 0.5, 0.7, 1.6);
  rim.position.set(-26, 18, 10); rim.target.position.set(0, 0, 0); scene.add(rim, rim.target);
  const fill = new THREE.PointLight('#11d88f', 30, 26, 1.8); fill.position.set(6, 2.5, 7); scene.add(fill);
  // a soft cool top light so the key tops read in the macro
  const top = new THREE.SpotLight('#cfe9ff', 90, 40, 0.6, 0.9, 1.5); top.position.set(-2, 16, 9); top.target.position.set(-1, 0, 0); scene.add(top, top.target);
  // emerald LED wash on the wall behind the monitor
  const wallTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(256, 200, 10, 256, 200, 260);
    gr.addColorStop(0, 'rgba(20,210,140,0.55)'); gr.addColorStop(0.5, 'rgba(10,120,80,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(110, 55), new THREE.MeshBasicMaterial({ map: wallTex, transparent: true, depthWrite: false }));
  wall.position.set(0, 12, -44); scene.add(wall);

  // ---------- typing ----------
  // typing = [{ t, ch }]: each press goes down in 35 ms and comes back in 90 ms
  const presses = typing.map(p => ({ ...p, key: keyByChar(p.ch) })).filter(p => p.key);
  function keyState(t) {
    for (const k of keys) { k.down = 0; k.heat = 0; }
    for (const p of presses) {
      const d = t - p.t; if (d < -0.04 || d > 1.2) continue;
      const down = d < 0 ? 0 : d < 0.035 ? d / 0.035 : Math.max(0, 1 - (d - 0.035) / 0.09);
      p.key.down = Math.max(p.key.down, down);
      p.key.heat = Math.max(p.key.heat, d < 0 ? 0 : Math.exp(-d * 2.6));
    }
    for (const k of keys) {
      k.cap.position.y = 0.48 - 0.17 * k.down;
      if (k.legend) k.legend.material.color.setRGB(0.22 + 1.9 * k.heat, 1.25 + 2.4 * k.heat, 0.85 + 1.6 * k.heat);
    }
  }

  const look = new THREE.Vector3();
  // camera rigs: pos/target pairs interpolated by the caller
  function aim(pos, target, fov = 30) {
    camera.position.copy(pos); look.copy(target); camera.lookAt(look);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    return camera.position.distanceTo(look);
  }
  // world position of a key (for focus pulls)
  const keyWorld = (label, out = new THREE.Vector3()) => { const k = keys.find(k => k.label === label); kb.updateMatrixWorld(); return out.copy(k.cap.position).applyMatrix4(kb.matrixWorld); };

  return { scene, camera, keys, keyState, aim, keyWorld, ui, uiTex, screenUniforms, screen, screenLight, glowMat, fill };
}
