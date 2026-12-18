// The trailer's projects reel: six 3D icons on pedestals. The camera holds on each one while its label
// is read, then whip-pans to the next (main.js blurs the frame by the camera's speed). Pure function of time.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { buildIcon, iconLights, ICONS } from './icons.js';

export const REEL = {
  spacing: 6.5,      // world units between pedestals: the next one stays out of frame during a hold
  beat: 1.45,        // seconds per project
  lead: 0.65,        // flash -> the PROJECTS word's mark
  tail: 1.05,        // after the last project's mark
  move: [0.5, 0.86], // the whip, as a fraction of the beat after a mark
};
REEL.duration = REEL.lead + REEL.beat * ICONS.length + REEL.tail;
// time (from the flash) of item k's mark: k = -1 is the PROJECTS word, 0..5 the projects.
// The camera lands 0.14 beat before the mark and leaves 0.5 beat after it.
export const reelMark = k => REEL.lead + REEL.beat * (k + 1);

const ICON_Y = 1.5, FRAME_OFF = 1.5, CAM_Z = 6.9, FOV = 33;

function floorShader() {
  return {
    name: 'ReelFloor',
    uniforms: {
      color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
      uPools: { value: Array.from({ length: 7 }, () => new THREE.Vector3()) },
      uEm: { value: new THREE.Color('#13a866') }, uGold: { value: new THREE.Color('#ffc46b') },
    },
    vertexShader: /* glsl */`
      uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vPos;
      void main(){ vUv = textureMatrix * vec4(position,1.0); vPos = (modelMatrix*vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform vec3 uPools[7]; uniform vec3 uEm; uniform vec3 uGold;
      varying vec4 vUv; varying vec3 vPos;
      void main(){
        // a soft, slightly blurred reflection
        vec2 px = vec2(0.003) * vUv.w;
        vec3 refl = (texture2DProj(tDiffuse, vUv).rgb * 2.0
          + texture2DProj(tDiffuse, vUv + vec4(px.x, 0.0, 0.0, 0.0)).rgb + texture2DProj(tDiffuse, vUv - vec4(px.x, 0.0, 0.0, 0.0)).rgb
          + texture2DProj(tDiffuse, vUv + vec4(0.0, px.y, 0.0, 0.0)).rgb + texture2DProj(tDiffuse, vUv - vec4(0.0, px.y, 0.0, 0.0)).rgb) / 6.0;
        vec3 col = vec3(0.004, 0.006, 0.005);
        float pool = 0.0;
        for (int i = 0; i < 7; i++) {
          vec2 d = vPos.xz - uPools[i].xy;
          pool += uPools[i].z * exp(-dot(d, d) * 0.45);
        }
        col += uEm * pool * 0.09;
        float dist = length(vPos - cameraPosition);
        col *= exp(-dist * 0.05);
        // Fresnel: a glossy floor reflects more at grazing angles, so the backdrop glow flows into its reflection
        vec3 V = normalize(cameraPosition - vPos);
        float F = 0.04 + 0.96 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
        col += refl * (0.16 + pool * 0.1 + F * 0.6);
        float grain = fract(sin(dot(floor(vPos.xz * 220.0), vec2(12.9898,78.233))) * 43758.5453);
        col *= 0.97 + grain * 0.03;
        // no horizon: the floor dissolves into the backdrop behind the pedestals
        gl_FragColor = vec4(col, 1.0 - smoothstep(8.5, 17.0, dist));
        #include <colorspace_fragment>
      }`,
  };
}

const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const smoother = x => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const easeOutCubic = x => 1 - Math.pow(1 - clamp01(x), 3);

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export async function buildReel({ renderer, font }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#020403');
  scene.fog = new THREE.FogExp2('#020403', 0.035);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  const lights = iconLights(scene);
  lights.key.intensity = 2.0; lights.key.position.set(5, 8, 10);
  lights.rim.position.set(-8, 4, -6); lights.back.position.set(8, 1, -8);

  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 200);
  const S = REEL.spacing;

  // floor
  const floor = new Reflector(new THREE.PlaneGeometry(220, 60), { textureWidth: 1536, textureHeight: 1536, clipBias: 0.003, shader: floorShader() });
  floor.rotation.x = -Math.PI / 2; floor.position.set(S * 2.5, 0, -5);
  floor.material.transparent = true; floor.renderOrder = -1;
  scene.add(floor);
  const pools = floor.material.uniforms.uPools.value;

  const pedMat = new THREE.MeshPhysicalMaterial({ color: '#0d1112', metalness: 0.7, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const ringMat = new THREE.MeshStandardMaterial({ color: '#5a3d10', emissive: '#ffb347', emissiveIntensity: 0.15, metalness: 0.6, roughness: 0.3 });
  const glowTex = glowTexture();

  // the PROJECTS word
  const word = new THREE.Group(); scene.add(word);
  {
    const g = new TextGeometry('PROJECTS', { font, size: 0.92, depth: 0.26, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 3 });
    g.computeBoundingBox(); const bb = g.boundingBox;
    g.translate(-(bb.max.x + bb.min.x) / 2, 0, -0.13);
    const metal = new THREE.MeshPhysicalMaterial({ color: '#c9cfd0', metalness: 1, roughness: 0.3, clearcoat: 0.3 });
    word.add(new THREE.Mesh(g, metal));
    word.position.set(-S + FRAME_OFF, 0.0, 0);
  }

  const items = ICONS.map((kind, i) => {
    const x = i * S;
    const ped = new THREE.Group(); ped.position.set(x, 0, 0); scene.add(ped);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.94, 0.12, 64), pedMat); disc.position.y = 0.06; ped.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.87, 0.016, 12, 96), ringMat.clone()); ring.rotation.x = Math.PI / 2; ring.position.y = 0.123; ped.add(ring);
    const icon = buildIcon(kind, { font, size: 2.0 });
    icon.group.position.set(x, ICON_Y, 0); scene.add(icon.group);
    const glow = new THREE.PointLight('#22e08f', 0, 4, 2); glow.position.set(x, 0.3, 0.9); scene.add(glow);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#0f8a55', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    halo.position.set(x, ICON_Y + 0.2, -7); halo.scale.set(12, 9, 1); halo.renderOrder = -2; scene.add(halo);
    return { kind, x, icon, ring, glow, halo };
  });

  // camera progress in items: s = -1 at the PROJECTS word, 0..5 at the projects.
  const progress = t => (t - REEL.lead) / REEL.beat - 1;
  const [m0, m1] = REEL.move;
  const travel = s => { const k = Math.floor(s), u = s - k; return 0.1 * s + 0.9 * (k + smoother((u - m0) / (m1 - m0))); };
  const camX = t => travel(progress(t)) * S + FRAME_OFF;
  const viewW = aspect => 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * aspect;

  const v = new THREE.Vector3();
  const project = (x, y, z) => { v.set(x, y, z).project(camera); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }; };

  function update(t, aspect) {
    camera.aspect = aspect; camera.fov = FOV; camera.updateProjectionMatrix();
    const cx = camX(t);
    camera.position.set(cx, 1.78 + 0.06 * Math.sin(t * 0.6), CAM_Z);
    camera.lookAt(cx, 1.22, 0);
    camera.updateMatrixWorld();
    // the camera's speed across the screen, in frame widths per second (for the pan blur)
    const speed = (camX(t + 0.004) - camX(t - 0.004)) / 0.008 / viewW(aspect);

    const labels = [];
    items.forEach((it, i) => {
      const dt = t - reelMark(i);
      const act = ease((dt + 0.3) / 0.4) * (1 - 0.6 * ease((dt - 0.7) / 0.4));
      const arrive = easeOutCubic((dt + 0.62) / 0.8);
      const g = it.icon.group;
      const face = Math.atan2(camera.position.x - it.x, CAM_Z) * 0.5;
      g.rotation.y = face - 1.4 * (1 - arrive) + Math.sin(t * 0.9 + i) * 0.07;
      g.rotation.x = Math.sin(t * 0.7 + i * 2) * 0.035;
      g.position.y = ICON_Y + Math.sin(t * 1.3 + i * 1.7) * 0.04 + (1 - arrive) * 0.18;
      it.icon.animate(t + i * 0.37, act);
      it.ring.material.emissiveIntensity = 0.12 + 1.6 * act;
      it.glow.intensity = 1.6 * act;
      it.halo.material.opacity = 0.32 * act;
      pools[i].set(it.x, 0, act);
      const sp = project(it.x, ICON_Y, 0);
      labels.push({ i, x: sp.x, y: sp.y, o: ease((dt + 0.18) / 0.2) * (1 - ease((dt - 0.56) / 0.18)), dt });
    });
    const wdt = t - reelMark(-1);
    pools[6].set(word.position.x, 0, 0.5 * ease((wdt + 0.3) / 0.3));
    const ws = project(word.position.x, 1.36, 0);
    const intro = { x: ws.x, y: ws.y, o: ease((wdt + 0.1) / 0.2) * (1 - ease((wdt - 0.56) / 0.18)) };
    return { labels, intro, speed };
  }

  // compile everything once so the reel does not stall on its first frame
  update(reelMark(0), 16 / 9); renderer.compile(scene, camera);
  return { scene, camera, update, duration: REEL.duration };
}
