// The 3D title: GHASSEN cut as holes through a brushed-iron plate, PORTFOLIO in solid iron beside it.
// The camera starts low inside one letter (a corridor of pictures with a shiny floor), flies forward,
// then rises and tilts back until the whole name reads. Everything is driven by an explicit time value
// so the intro can be scrubbed and recorded frame by frame.
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const PALETTE = {
  void: new THREE.Color('#000000'),
  emerald: new THREE.Color('#0a4a31'),
  emeraldHot: new THREE.Color('#13a866'),
  gold: new THREE.Color('#ffc46b'),
};

const NAME = 'GHASSEN';
const WORD = 'PORTFOLIO';
const SIZE = 10;          // glyph size (three units)
const DEPTH = 4.2;        // plate thickness = corridor wall height

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- procedural brushed-metal maps ----------
function brushedTextures() {
  const w = 1024, h = 512;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) rows[y] = rnd();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // long horizontal streaks + fine grain
      const streak = rows[y] * 0.6 + rows[(y + 1) % h] * 0.25 + rnd() * 0.15;
      const v = 150 + streak * 90;
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------- the letter walls: machined gunmetal panels with light lines ----------
// Procedural, so they stay sharp however close the camera flies: brushed panels, seams, an emerald light
// line along the floor and a gold one along the top edge (they stream past and sell the speed), and small
// status lights in every panel.
function wallMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRise: { value: 0 },          // 0 = deep in the corridor, 1 = title fully revealed
      uCam: { value: new THREE.Vector3() },
      uGold: { value: PALETTE.gold },
      uEmerald: { value: PALETTE.emeraldHot },
      uDepth: { value: DEPTH },
      uSweep: { value: -100 },
      uGlow: { value: new THREE.Vector3() },
      uBurn: { value: -1e4 },       // the exit: a burning line that eats the plate from left to right (world x)
    },
    vertexShader: /* glsl */`
      varying vec3 vPos; varying vec3 vNormal;
      void main(){
        vec4 wp = modelMatrix * vec4(position,1.0);
        vPos = wp.xyz; vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uRise; uniform vec3 uCam; uniform vec3 uGold; uniform vec3 uEmerald;
      uniform float uDepth; uniform float uSweep; uniform vec3 uGlow; uniform float uBurn;
      varying vec3 vPos; varying vec3 vNormal;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float line(float x, float c, float w){ float d = abs(x - c); float aa = fwidth(x) * 1.2; return 1.0 - smoothstep(w, w + aa, d); }
      void main(){
        vec3 n = normalize(vNormal);
        vec2 tg = normalize(vec2(-n.y, n.x));
        float u = dot(vPos.xy, tg);                       // along the wall, world units
        float h = clamp(vPos.z / uDepth, 0.0, 1.0);       // 0 floor .. 1 top edge
        float pw = uDepth * 0.95;                          // panel width
        float cell = floor(u / pw), fu = fract(u / pw);
        // brushed gunmetal, each panel a slightly different tone
        float brush = vnoise(vec2(u * 3.0, h * 260.0)) * 0.55 + vnoise(vec2(u * 0.7, h * 40.0)) * 0.45;
        vec3 base = vec3(0.085, 0.092, 0.098) * (0.8 + 0.4 * brush) * (0.9 + 0.2 * hash(vec2(cell, 3.0)));
        // seams: a dark groove with a lit lip
        float fuw = fu * pw;
        float seamV = line(fuw, 0.0, 0.035) + line(fuw, pw, 0.035);
        float lipV = line(fuw, 0.07, 0.012);
        float seamH = line(h, 0.56, 0.006);
        vec3 col = base;
        col = mix(col, vec3(0.01), max(seamV, seamH));
        col += vec3(0.08) * lipV;
        // light, from the scene's state: dim in the corridor, full once we rise
        vec3 toCam = uCam - vPos; float dist = length(toCam);
        float fres = pow(1.0 - abs(dot(normalize(toCam), n)), 2.0);
        float lit = mix(0.55, 1.15, uRise) + 0.5 * fres;
        col *= lit;
        col += uGold * 0.05 * fres * (0.3 + 0.7 * uRise);
        // the light lines (emissive): emerald along the floor, gold along the top
        float em = line(h, 0.075, 0.006);
        float gd = line(h, 0.935, 0.004);
        float emGlow = exp(-abs(h - 0.075) * 40.0) * 0.25;
        col += uEmerald * (em * 2.6 + emGlow);
        col += uGold * (gd * 2.0 + exp(-abs(h - 0.935) * 60.0) * 0.12);
        // status lights in each panel: a short row, a few on, slowly changing
        float row = line(h, 0.3, 0.012);
        float slot = floor(fuw / 0.16); float inSlot = step(0.35, fuw) * step(fuw, 0.35 + 0.16 * 6.0);
        float on = step(0.55, hash(vec2(cell * 7.0 + slot, floor(uTime * 1.3 + hash(vec2(cell, slot)) * 4.0))));
        float pip = row * inSlot * (1.0 - line(fract(fuw / 0.16) * 0.16, 0.0, 0.025));
        col += mix(vec3(0.02), uEmerald * 1.6, on) * pip;
        // the far end of the stem glows gold, dimming as we approach and rise
        float endWall = 1.0 - smoothstep(0.6, 3.2, length(vPos.xy - uGlow.xy));
        float far = endWall * smoothstep(2.5, 9.0, dist) * (1.0 - smoothstep(0.0, 0.5, uRise));
        col = mix(col, uGold * 1.5, far);
        float sweep = exp(-pow((vPos.x - uSweep) * 0.18, 2.0)) * uRise;
        col += uGold * sweep * 0.16;
        // the burn on exit: same edge as the metal (see burnChunk)
        float be = vPos.x - uBurn + (vnoise(vPos.xy * 0.55) - 0.5) * 3.0 + (vnoise(vPos.xy * 2.3) - 0.5) * 0.8;
        if (be < 0.0) discard;
        col += vec3(1.0, 0.72, 0.36) * 3.2 * (1.0 - smoothstep(0.0, 0.55, be)) + vec3(1.0, 0.42, 0.08) * 2.6 * (1.0 - smoothstep(0.0, 0.16, be));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// ---------- shiny floor that becomes the emerald backdrop ----------
function floorShader() {
  return {
    name: 'FloorShader',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uBg: { value: 0 },
      uEmerald: { value: PALETTE.emerald },
      uHot: { value: PALETTE.emeraldHot },
      uCenter: { value: new THREE.Vector2() },
      uSweep: { value: -100 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vPos;
      void main(){ vUv = textureMatrix * vec4(position,1.0); vPos = (modelMatrix*vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float uBg; uniform vec3 uEmerald; uniform vec3 uHot; uniform vec2 uCenter;
      uniform float uSweep; uniform float uTime;
      varying vec4 vUv; varying vec3 vPos;
      void main(){
        vec3 refl = texture2DProj(tDiffuse, vUv).rgb;
        float r = length((vPos.xy - uCenter) * vec2(0.6, 1.0));
        vec3 bg = mix(uHot * 0.95, uEmerald * 0.55, smoothstep(0.0, 34.0, r));
        bg = mix(bg, vec3(0.006, 0.02, 0.014), smoothstep(30.0, 95.0, r));
        float grain = fract(sin(dot(vPos.xy, vec2(12.9898,78.233))) * 43758.5453);
        bg *= 0.94 + grain * 0.06;
        float sweep = exp(-pow((vPos.x - uSweep) * 0.08, 2.0));
        bg += uHot * sweep * 0.25;
        vec3 dark = vec3(0.002, 0.003, 0.003);
        vec3 col = mix(dark, bg, uBg) + refl * mix(0.5, 0.1, uBg);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  };
}

export async function buildTitle({ renderer, jobLines = ['FULL-STACK', 'AI ENGINEER'] }) {
  const scene = new THREE.Scene();
  scene.background = PALETTE.void.clone();

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.0;

  const font = await new FontLoader().loadAsync(`${import.meta.env.BASE_URL}fonts/anton.typeface.json`);

  // --- layout: measure the name and the word ---
  const nameShapes = font.generateShapes(NAME, SIZE);
  const nameGeoProbe = new THREE.ShapeGeometry(nameShapes); nameGeoProbe.computeBoundingBox();
  const nb = nameGeoProbe.boundingBox; nameGeoProbe.dispose();
  const wordProbe = new THREE.ShapeGeometry(font.generateShapes(WORD, SIZE)); wordProbe.computeBoundingBox();
  const wb = wordProbe.boundingBox; wordProbe.dispose();
  const capH = nb.max.y - nb.min.y;
  const pad = capH * 0.16, gap = capH * 0.55;
  const nameW = nb.max.x - nb.min.x, wordW = wb.max.x - wb.min.x;
  const total = nameW + pad * 2 + gap + wordW;
  const x0 = -total / 2;                    // left edge of plate
  const nameOffset = new THREE.Vector2(x0 + pad - nb.min.x, -capH / 2 - nb.min.y);

  // --- the plate with the name cut through it ---
  const plate = new THREE.Shape();
  const px0 = x0, px1 = x0 + nameW + pad * 2, py0 = -capH / 2 - pad, py1 = capH / 2 + pad;
  plate.moveTo(px0, py0); plate.lineTo(px1, py0); plate.lineTo(px1, py1); plate.lineTo(px0, py1); plate.lineTo(px0, py0);
  const islands = [];
  for (const s of nameShapes) {
    const pts = s.getPoints(12).map(p => new THREE.Vector2(p.x + nameOffset.x, p.y + nameOffset.y));
    plate.holes.push(new THREE.Path(pts));
    for (const h of s.holes) {
      const hp = h.getPoints(12).map(p => new THREE.Vector2(p.x + nameOffset.x, p.y + nameOffset.y));
      islands.push(new THREE.Shape(hp));
    }
  }
  const extrude = { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 2, curveSegments: 12 };
  const plateGeo = new THREE.ExtrudeGeometry(plate, extrude);
  const islandGeo = islands.length ? new THREE.ExtrudeGeometry(islands, extrude) : null;

  const brushed = brushedTextures();
  brushed.repeat.set(0.03, 0.12);
  const metal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b9bfc0'), metalness: 1, roughness: 0.34, roughnessMap: brushed,
    anisotropy: 0.85, anisotropyRotation: 0, clearcoat: 0.25, clearcoatRoughness: 0.4,
  });

  const walls = wallMaterial();
  // the exit burn, shared by the iron and the letter walls: everything left of the (noisy) front is gone,
  // and the front itself glows white-gold to orange
  const burnU = walls.uniforms.uBurn;
  metal.onBeforeCompile = sh => {
    sh.uniforms.uBurn = burnU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldB;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldB = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorldB; uniform float uBurn;
        float bHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float bNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(bHash(i), bHash(i+vec2(1,0)), f.x), mix(bHash(i+vec2(0,1)), bHash(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float be = vWorldB.x - uBurn + (bNoise(vWorldB.xy * 0.55) - 0.5) * 3.0 + (bNoise(vWorldB.xy * 2.3) - 0.5) * 0.8;
        if (be < 0.0) discard;
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.36) * 3.2 * (1.0 - smoothstep(0.0, 0.55, be)) + vec3(1.0, 0.42, 0.08) * 2.6 * (1.0 - smoothstep(0.0, 0.16, be));
        diffuseColor.rgb *= smoothstep(0.0, 1.6, be);                // charred just behind the front`);
  };
  metal.customProgramCacheKey = () => 'iron-burn';

  const plateMesh = new THREE.Mesh(plateGeo, [metal, walls]);
  const nameGroup = new THREE.Group();
  nameGroup.add(plateMesh);
  if (islandGeo) nameGroup.add(new THREE.Mesh(islandGeo, [metal, walls]));
  scene.add(nameGroup);

  // --- PORTFOLIO in solid iron, letter by letter so they can swing shut ---
  const wordGroup = new THREE.Group();
  const wordLetters = [];
  let cursor = px1 + gap;
  for (const ch of WORD) {
    const g = new TextGeometry(ch, { font, size: SIZE, depth: DEPTH, curveSegments: 12, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 2 });
    g.computeBoundingBox();
    const b = g.boundingBox;
    // pivot each letter on its bottom edge so it can fall back flat
    g.translate(-b.min.x, -b.min.y, 0);
    const m = new THREE.Mesh(g, metal);
    const pivot = new THREE.Group();
    pivot.position.set(cursor, -capH / 2, 0);
    pivot.add(m);
    wordGroup.add(pivot);
    wordLetters.push(pivot);
    cursor += (font.data.glyphs[ch].ha / font.data.resolution) * SIZE;
  }
  scene.add(wordGroup);

  // --- floor / backdrop ---
  const floor = new Reflector(new THREE.PlaneGeometry(600, 400), {
    textureWidth: 1024, textureHeight: 1024, clipBias: 0.003, shader: floorShader(),
  });
  floor.position.z = -0.01;
  scene.add(floor);

  // --- lights ---
  const key = new THREE.DirectionalLight('#fff3df', 0.0); key.position.set(-30, 40, 60); scene.add(key);
  const sweepLight = new THREE.PointLight('#ffd9a0', 0, 120, 1.4); scene.add(sweepLight);
  const rim = new THREE.PointLight('#3dffb0', 0, 90, 1.5); rim.position.set(0, -30, 25); scene.add(rim);

  // --- camera path: one smooth spline for position and one for the look target ---
  // corridor: the first stem of the H (the second letter)
  const hShape = nameShapes[1];
  const hPts = hShape.getPoints(4).map(p => new THREE.Vector2(p.x + nameOffset.x, p.y + nameOffset.y));
  const hMinX = Math.min(...hPts.map(p => p.x));
  // find the left stem: points near the minimum x
  const stemPts = hPts.filter(p => p.x < hMinX + capH * 0.4);
  const stemInner = Math.max(...stemPts.filter(p => p.x < hMinX + capH * 0.3).map(p => p.x));
  const stemX = (hMinX + stemInner) / 2;
  const yBot = -capH / 2, yTop = capH / 2;
  const camZ = 1.15;
  const finalDist = (total * 0.5) / Math.tan(THREE.MathUtils.degToRad(50 / 2)) / (16 / 9) * 1.13;

  const posCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(stemX, yBot + 0.6, 1.0),
    new THREE.Vector3(stemX, yBot + 5.0, 1.1),
    new THREE.Vector3(stemX + 0.1, yTop - 2.6, 1.7),
    new THREE.Vector3(stemX + 1.2, yTop + 1.2, DEPTH + 4.5),
    new THREE.Vector3(stemX * 0.45, 3.2, DEPTH + finalDist * 0.55),
    new THREE.Vector3(0, 0.6, DEPTH + finalDist),
  ], false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(stemX, yTop + 4, 1.1),
    new THREE.Vector3(stemX, yTop + 6, 1.2),
    new THREE.Vector3(stemX + 0.3, yTop + 9, 0.5),
    new THREE.Vector3(stemX * 0.7, 5, -3),
    new THREE.Vector3(stemX * 0.12, 1, 0),
    new THREE.Vector3(0, 0.6, 0),
  ], false, 'centripetal');
  walls.uniforms.uGlow.value.set(stemX, yTop + 0.2, DEPTH / 2);

  const tmpUp = new THREE.Vector3();
  const upCorr = new THREE.Vector3(0, 0, 1), upTitle = new THREE.Vector3(0, 1, 0);

  // timings (seconds, local to the title section)
  const T_FLY = 6.2;       // corridor + rise
  const T_HOLD = 1.2;

  // speed profile along the one spline: a steady glide down the corridor, a smooth surge as we rise,
  // then a long soft stop. Speed is continuous everywhere, so the move never jumps or stalls.
  const L = posCurve.getLength();
  const uCorr = (() => { const n = 400; let best = 0, bd = 1e9; for (let i = 0; i <= n; i++) { const pt = posCurve.getPointAt(i / n); const d = pt.distanceTo(posCurve.points[2]); if (d < bd) { bd = d; best = i / n; } } return best; })();
  const T_CORR = 2.5;
  const v0 = (uCorr * L) / T_CORR;
  const sm = (a, b, x) => smooth(a, b, x);
  const shape = t => sm(T_CORR - 0.7, T_CORR + 1.1, t) * (1 - sm(T_CORR + 1.3, T_FLY, t)) ** 1.6;
  const base = t => (t < T_CORR ? v0 : v0 * (1 - sm(T_CORR, T_FLY, t)));
  const N = 2000, dt = T_FLY / N;
  let iBase = 0, iShape = 0; for (let i = 0; i < N; i++) { const t = (i + 0.5) * dt; iBase += base(t) * dt; iShape += shape(t) * dt; }
  const K = (L - iBase) / iShape;
  const table = new Float32Array(N + 1); { let acc = 0; table[0] = 0; for (let i = 0; i < N; i++) { const t = (i + 0.5) * dt; acc += (base(t) + K * shape(t)) * dt; table[i + 1] = acc / L; } }
  const ease = t => { if (t <= 0) return Math.max(-0.2, (t * v0) / L); if (t >= T_FLY) return 1; const f = t / dt, i = Math.floor(f); return table[i] + (table[i + 1] - table[i]) * (f - i); };

  const state = { rise: 0, bg: 0 };

  function update(camera, t, mouse) {
    // t: seconds since title start (may be negative while the monitor shot is still showing it)
    const pRaw = ease(t);
    const p = Math.max(0, pRaw);
    const pos = posCurve.getPointAt(p);
    const look = lookCurve.getPointAt(p);
    const after = Math.max(0, t - T_FLY);
    if (after > 0) {
      const k = after * after / (after + 1.2);                     // eases in from rest, then a constant slow push
      pos.z -= 0.75 * k; look.z -= 0.75 * k; pos.x += 0.16 * k; look.x += 0.16 * k;
    }
    if (pRaw < 0) { pos.y += pRaw * L; look.y += pRaw * L; }
    const r = smooth(0.38, 0.92, p);
    // up follows the view direction: +Z while we look down the corridor, +Y once we face the plate
    const dir = look.clone().sub(pos).normalize();
    const w = smooth(-0.35, 0.55, -dir.z);
    tmpUp.copy(upCorr).lerp(upTitle, Math.max(w, r)).normalize();
    camera.up.copy(tmpUp);
    camera.position.copy(pos);
    camera.lookAt(look);
    const fov = THREE.MathUtils.lerp(66, 50, r);
    if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }

    state.rise = smooth(uCorr * 0.92, 0.9, p);
    state.bg = smooth(T_FLY - 0.9, T_FLY + 0.9, t);
    walls.uniforms.uTime.value = t + 20;
    walls.uniforms.uRise.value = state.rise;
    walls.uniforms.uCam.value.copy(camera.position);

    // the light sweep across the metal once the title lands, then the light follows the mouse
    const sweepT = smooth(T_FLY - 0.4, T_FLY + 1.8, t);
    let sx = THREE.MathUtils.lerp(-total * 0.7, total * 0.7, sweepT);
    let sy = 6;
    if (mouse && mouse.active) { sx = mouse.x * total * 0.55; sy = mouse.y * capH * 1.2; }
    sweepLight.position.set(sx, sy, DEPTH + 9);
    sweepLight.intensity = 260 * state.rise;
    walls.uniforms.uSweep.value = sx;
    floor.material.uniforms.uSweep.value = sx;
    floor.material.uniforms.uBg.value = state.bg;
    floor.material.uniforms.uTime.value = t;
    key.intensity = 0.25 + 0.9 * state.rise;
    rim.intensity = 260 * state.bg;
    scene.environmentIntensity = 0.24 + 0.45 * state.rise;
    scene.background.copy(PALETTE.void).lerp(PALETTE.emerald, state.bg * 0.25);
  }

  return {
    scene, update, nameGroup, DEPTH, setBurn: x => { burnU.value = x; }, lights: { sweep: sweepLight }, jobLines, wordGroup, wordLetters, metal, font, capH, total,
    layout: { px0, px1, py0, py1, nameW, wordW, gap, pad, cursorEnd: cursor },
    durations: { fly: T_FLY, hold: T_HOLD },
    dispose() { pmrem.dispose(); },
  };
}
