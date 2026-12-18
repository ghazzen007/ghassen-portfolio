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

// ---------- the picture-wall shader for the letter corridors ----------
function wallMaterial(atlas, cols, rows, count) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uGrid: { value: new THREE.Vector2(cols, rows) },
      uCount: { value: count },
      uTime: { value: 0 },
      uRise: { value: 0 },          // 0 = deep in the corridor, 1 = title fully revealed
      uCam: { value: new THREE.Vector3() },
      uGold: { value: PALETTE.gold },
      uEmerald: { value: PALETTE.emeraldHot },
      uDepth: { value: DEPTH },
      uSweep: { value: -100 },
      uGlow: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */`
      varying vec3 vPos; varying vec3 vNormal;
      void main(){
        vec4 wp = modelMatrix * vec4(position,1.0);
        vPos = wp.xyz; vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uAtlas; uniform vec2 uGrid; uniform float uCount; uniform float uTime;
      uniform float uRise; uniform vec3 uCam; uniform vec3 uGold; uniform vec3 uEmerald; uniform float uDepth; uniform float uSweep; uniform vec3 uGlow;
      varying vec3 vPos; varying vec3 vNormal;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      vec3 pic(float idx, vec2 uv, float lod){
        idx = mod(floor(idx), uCount);
        vec2 cell = vec2(mod(idx, uGrid.x), floor(idx / uGrid.x));
        uv = clamp(uv, 0.02, 0.98);
        vec2 a = (cell + uv) / uGrid;
        a.y = 1.0 - a.y;
        return textureLod(uAtlas, a, lod).rgb;
      }
      void main(){
        vec3 n = normalize(vNormal);
        vec2 t = normalize(vec2(-n.y, n.x));
        float u = dot(vPos.xy, t);
        float tileW = uDepth * 1.62;
        float cellX = floor(u / tileW);
        vec2 uv = vec2(fract(u / tileW), 1.0 - vPos.z / uDepth);   // picture tops toward the front face (screen-up in the corridor)
        float facing = step(0.0, n.x) + 2.0 * step(0.0, n.y);
        vec2 cellId = vec2(cellX, facing);

        // every picture drifts slowly, and changes on its own rhythm:
        // the old one goes soft and turns into coloured light, the new one shows through, then sharpens.
        float period = 4.2;
        float ph = hash(cellId) * period;
        float cyc = floor((uTime + ph) / period);
        float k = fract((uTime + ph) / period) * period;      // seconds into this cycle
        float tr = smoothstep(period - 1.5, period, k);       // 1.5 s transition at the end of a cycle
        vec2 drift = vec2(sin(uTime * 0.21 + ph) , cos(uTime * 0.17 + ph)) * 0.025;
        vec2 puv = (uv - 0.5) * 0.92 + 0.5 + drift;
        // neighbours never repeat: odd steps alternate faces and project cards along a wall and across the corridor
        float a = cellX * 5.0 + facing * 3.0 + cyc * 7.0;
        float b = a + 7.0;
        float blurA = smoothstep(0.0, 0.55, tr) * 7.0;
        float blurB = (1.0 - smoothstep(0.45, 1.0, tr)) * 7.0;
        vec3 ca = pic(a, puv, blurA);
        vec3 cb = pic(b, puv, blurB);
        vec3 picture = mix(ca, cb, smoothstep(0.35, 0.75, tr));
        picture += vec3(1.0, 0.75, 0.4) * sin(tr * 3.14159) * 0.35; // the coloured-light moment

        // thin iron frame between the pictures
        float edge = min(min(uv.x, 1.0 - uv.x) * tileW, min(uv.y, 1.0 - uv.y) * uDepth);
        float frame = 1.0 - smoothstep(0.05, 0.12, edge);

        // light: the side walls sit in shadow until we rise; only the far wall glows gold
        vec3 toCam = uCam - vPos; float dist = length(toCam);
        float endWall = 1.0 - smoothstep(0.6, 3.2, length(vPos.xy - uGlow.xy));
        float far = endWall * smoothstep(2.5, 9.0, dist) * (1.0 - smoothstep(0.0, 0.5, uRise));
        float lit = mix(0.38, 1.0, uRise) + 0.25 * pow(1.0 - abs(dot(normalize(toCam), n)), 2.0);
        lit *= mix(0.55, 1.0, uv.y);  // a little darker near the floor
        vec3 col = picture * lit;
        col = mix(col, vec3(0.06, 0.07, 0.07), frame);
        col = mix(col, uGold * 1.5, far);                      // the bright far wall, dimming as we approach
        float sweep = exp(-pow((vPos.x - uSweep) * 0.18, 2.0)) * uRise;
        col += uGold * sweep * 0.18;
        col += uEmerald * 0.05 * (1.0 - uv.y) * uRise;         // floor bounce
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

function placeholderAtlas(labels) {
  const cols = 4, rows = Math.ceil(labels.length / cols), cw = 512, ch = 316;
  const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch;
  const g = c.getContext('2d');
  labels.forEach((l, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    const hue = [150, 40, 160, 20, 140, 45][i % 6];
    const grd = g.createLinearGradient(x, y, x + cw, y + ch);
    grd.addColorStop(0, `hsl(${hue} 60% 22%)`); grd.addColorStop(1, `hsl(${hue + 20} 70% 8%)`);
    g.fillStyle = grd; g.fillRect(x, y, cw, ch);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 44px Anton, Impact, sans-serif';
    g.fillText(l, x + 28, y + ch - 40);
  });
  return { canvas: c, cols, rows };
}

export async function buildTitle({ renderer, atlasImage, atlasGrid, atlasCount, jobLines = ['FULL-STACK', 'AI ENGINEER'] }) {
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

  // picture atlas
  let atlasTex, grid;
  if (atlasImage) {
    atlasTex = new THREE.Texture(atlasImage); grid = atlasGrid;
  } else {
    const ph = placeholderAtlas(['CREDISHIELD AI', 'NOVA', 'SENTINELLE', 'JARVIS', 'SMARTSPACE', 'SILENTLINK', 'PFE DIGEST', 'SWEVEN', 'MEDIAI', 'CAMPUSLINK', 'N8N FLOWS', 'BLENDER ERP']);
    atlasTex = new THREE.CanvasTexture(ph.canvas); grid = { cols: ph.cols, rows: ph.rows, count: 12 };
  }
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.generateMipmaps = true; atlasTex.minFilter = THREE.LinearMipmapLinearFilter; atlasTex.needsUpdate = true;
  const walls = wallMaterial(atlasTex, grid.cols, grid.rows, atlasCount || grid.count);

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

    state.rise = smooth(0.42, 0.95, p);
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
    key.intensity = 1.1 * state.rise;
    rim.intensity = 260 * state.bg;
    scene.environmentIntensity = 0.12 + 0.55 * state.rise;
    scene.background.copy(PALETTE.void).lerp(PALETTE.emerald, state.bg * 0.25);
  }

  return {
    scene, update, nameGroup, DEPTH, jobLines, wordGroup, wordLetters, metal, font, capH, total,
    layout: { px0, px1, py0, py1, nameW, wordW, gap, pad, cursorEnd: cursor },
    durations: { fly: T_FLY, hold: T_HOLD },
    dispose() { pmrem.dispose(); },
  };
}
