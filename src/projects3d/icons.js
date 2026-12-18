// Six 3D icons, one per project, built from primitives in one material family:
// dark iron, polished gold, pearl, deep emerald and a glowing emerald for "alive" parts.
// buildIcon(kind, { font }) -> { group, animate(t, act) }
//   t   = seconds (deterministic: every pose is a function of t)
//   act = 0..1, how "switched on" the icon is (glow, needle, check mark...)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

export const ICONS = ['credishield', 'jarvis', 'sentinelle', 'silentlink', 'pfedigest', 'smartspace'];

function materials() {
  return {
    iron: new THREE.MeshPhysicalMaterial({ color: '#3c4348', metalness: 0.9, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
    gold: new THREE.MeshPhysicalMaterial({ color: '#f2c372', metalness: 1, roughness: 0.2, clearcoat: 0.3 }),
    pearl: new THREE.MeshPhysicalMaterial({ color: '#eef1ee', metalness: 0, roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.18, sheen: 0.4, sheenColor: new THREE.Color('#ffffff') }),
    deep: new THREE.MeshPhysicalMaterial({ color: '#0c3a28', metalness: 0.55, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    glow: new THREE.MeshStandardMaterial({ color: '#0a4a30', emissive: '#14c97a', emissiveIntensity: 0.3, roughness: 0.4 }),
    amber: new THREE.MeshStandardMaterial({ color: '#5a3400', emissive: '#ff9f1c', emissiveIntensity: 0.3, roughness: 0.4 }),
    ink: new THREE.MeshPhysicalMaterial({ color: '#0b0e0f', metalness: 0.3, roughness: 0.35, clearcoat: 0.6 }),
    screen: new THREE.MeshStandardMaterial({ color: '#06110d', emissive: '#0b2c1f', emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#d9f2e6', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false }),
  };
}

// ---------- helpers ----------
const easeOutBack = x => { const c = 1.9; x = Math.min(1, Math.max(0, x)); return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function extrude(shape, depth, bevel = 0.02, mat) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 4, curveSegments: 40 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, mat);
}
const box = (w, h, d, mat, r = 0) => new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 4, r) : new THREE.BoxGeometry(w, h, d), mat);
function arc(radius, tube, start, len, mat) {             // a torus arc from angle start, counter-clockwise
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 16, 72, len), mat);
  m.rotation.z = start; return m;
}
function cyl(r, h, mat, seg = 40) { return new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); }
const deg = d => d * Math.PI / 180;

// ---------- 1. CrediShield AI -> NOVA: a shield with a credit-risk gauge, and NOVA's voice ----------
function shieldShape(s) {
  const p = new THREE.Shape();
  p.moveTo(0, 1.0 * s);
  p.bezierCurveTo(0.35 * s, 0.92 * s, 0.7 * s, 0.99 * s, 0.92 * s, 0.82 * s);
  p.lineTo(0.9 * s, 0.15 * s);
  p.bezierCurveTo(0.88 * s, -0.45 * s, 0.45 * s, -0.86 * s, 0, -1.12 * s);
  p.bezierCurveTo(-0.45 * s, -0.86 * s, -0.88 * s, -0.45 * s, -0.9 * s, 0.15 * s);
  p.lineTo(-0.92 * s, 0.82 * s);
  p.bezierCurveTo(-0.7 * s, 0.99 * s, -0.35 * s, 0.92 * s, 0, 1.0 * s);
  return p;
}
function credishield(M) {
  const g = new THREE.Group();
  g.add(extrude(shieldShape(1), 0.22, 0.07, M.iron));
  const face = extrude(shieldShape(0.84), 0.06, 0.015, M.deep); face.position.z = 0.15; g.add(face);
  const rimShape = shieldShape(0.92); rimShape.holes.push(new THREE.Path(shieldShape(0.85).getPoints(80)));
  const rim = extrude(rimShape, 0.05, 0.01, M.gold); rim.position.z = 0.17; g.add(rim);
  // the gauge: risky (amber) on the left, safe (emerald) on the right
  const gauge = new THREE.Group(); gauge.position.set(0, 0.12, 0.2); g.add(gauge);
  gauge.add(arc(0.46, 0.045, deg(-20), deg(78), M.glow));
  gauge.add(arc(0.46, 0.045, deg(61), deg(68), M.gold));
  gauge.add(arc(0.46, 0.045, deg(132), deg(68), M.amber));
  const needle = new THREE.Group(); gauge.add(needle);
  const nb = box(0.045, 0.4, 0.03, M.gold); nb.position.y = 0.2; needle.add(nb);
  const hub = cyl(0.075, 0.06, M.gold); hub.rotation.x = Math.PI / 2; gauge.add(hub);
  // NOVA: a row of voice bars under the gauge
  const bars = [];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.14, 6, 12), M.glow);
    b.position.set(-0.3 + i * 0.1, -0.42, 0.2); g.add(b); bars.push(b);
  }
  return {
    group: g,
    animate(t, act) {
      needle.rotation.z = deg(THREE.MathUtils.lerp(68, -42, easeOutBack(act))) + Math.sin(t * 3.1) * deg(2.5) * act;
      bars.forEach((b, i) => { b.scale.y = 0.35 + (0.9 * Math.abs(Math.sin(t * 6.3 + i * 0.9)) + 0.2) * act; });
      M.glow.emissiveIntensity = 0.25 + 0.85 * act; M.amber.emissiveIntensity = 0.25 + 0.55 * act;
    },
  };
}

// ---------- 2. J.A.R.V.I.S.: a phone with a living AI orb ----------
function jarvis(M) {
  const g = new THREE.Group();
  const phone = new THREE.Group(); g.add(phone);
  phone.add(box(1.0, 1.95, 0.11, M.iron, 0.12));
  const scr = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(0.9, 1.84, 0.1), 24), M.screen); scr.position.z = 0.058; phone.add(scr);
  const bubble = (w, x, y, mat) => { const b = extrude(roundedRect(w, 0.15, 0.07), 0.012, 0.006, mat); b.position.set(x, y, 0.07); phone.add(b); return b; };
  const b1 = bubble(0.5, -0.15, -0.3, M.pearl), b2 = bubble(0.42, 0.18, -0.52, M.glow), b3 = bubble(0.34, -0.2, -0.74, M.pearl);
  phone.rotation.set(0.06, -0.32, 0.04);
  // the orb floats in front of the screen
  const orb = new THREE.Group(); orb.position.set(0.08, 0.32, 0.62); g.add(orb);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 48, 32), M.glow); orb.add(core);
  orb.add(new THREE.Mesh(new THREE.SphereGeometry(0.29, 48, 32), M.glass));
  const rings = [0.44, 0.51, 0.58].map((r, i) => {
    const holder = new THREE.Group(); holder.rotation.set(deg([70, 20, -35][i]), deg([10, 60, -20][i]), 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 12, 120), M.gold); holder.add(ring);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), M.pearl); bead.position.x = r; ring.add(bead);
    orb.add(holder); return ring;
  });
  return {
    group: g,
    animate(t, act) {
      rings.forEach((r, i) => { r.rotation.z = t * (0.9 + i * 0.45) * (i % 2 ? -1 : 1) + i; });
      const pulse = 1 + 0.06 * Math.sin(t * 5.2) * act; core.scale.setScalar(pulse);
      M.glow.emissiveIntensity = 0.3 + 0.95 * act;
      [b1, b2, b3].forEach((b, i) => { const k = THREE.MathUtils.clamp(act * 3 - i * 0.8, 0, 1); b.scale.setScalar(0.001 + 0.999 * easeOutBack(k)); });
      orb.position.y = 0.32 + Math.sin(t * 1.6) * 0.03;
    },
  };
}

// ---------- 3. SENTINELLE: a balance sheet under a magnifier, one row flagged ----------
function sentinelle(M) {
  const g = new THREE.Group();
  const doc = new THREE.Group(); doc.rotation.set(-0.05, 0.22, -0.04); g.add(doc);
  doc.add(box(1.25, 1.65, 0.05, M.pearl, 0.025));
  const head = box(1.02, 0.12, 0.012, M.deep); head.position.set(0, 0.64, 0.03); doc.add(head);
  [0.44, 0.3, 0.16, 0.02, -0.12].forEach((y, i) => {
    const w = [0.9, 0.74, 0.84, 0.66, 0.8][i];
    const l = box(w, 0.045, 0.012, M.ink); l.position.set(-0.5 + w / 2, y, 0.03); doc.add(l);
  });
  const flag = extrude(roundedRect(1.08, 0.13, 0.04), 0.008, 0, M.amber); flag.position.set(0, 0.16, 0.03); doc.add(flag);
  const chart = [0.18, 0.3, 0.22, 0.42, 0.34];
  chart.forEach((h, i) => { const b = box(0.12, h, 0.03, i === 3 ? M.gold : M.glow); b.position.set(-0.36 + i * 0.18, -0.68 + h / 2, 0.035); doc.add(b); });
  // the magnifier over the flagged row
  const mag = new THREE.Group(); mag.position.set(0.26, 0.12, 0.42); g.add(mag);
  mag.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 20, 96), M.gold));
  const lens = cyl(0.33, 0.02, M.glass, 64); lens.rotation.x = Math.PI / 2; mag.add(lens);
  const handle = new THREE.Group(); handle.rotation.z = deg(-45); mag.add(handle);
  const collar = cyl(0.07, 0.12, M.gold); collar.position.y = -0.44; handle.add(collar);
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.48, 8, 20), M.iron); grip.position.y = -0.78; handle.add(grip);
  // the alert badge
  const tri = new THREE.Shape(); tri.moveTo(0, 0.2); tri.lineTo(0.2, -0.15); tri.lineTo(-0.2, -0.15); tri.lineTo(0, 0.2);
  const alert = new THREE.Group(); alert.position.set(0.62, 0.78, 0.3); g.add(alert);
  alert.add(extrude(tri, 0.06, 0.03, M.amber));
  const bang = box(0.035, 0.11, 0.02, M.ink); bang.position.set(0, 0.03, 0.06); alert.add(bang);
  const dot = box(0.035, 0.035, 0.02, M.ink); dot.position.set(0, -0.08, 0.06); alert.add(dot);
  return {
    group: g,
    animate(t, act) {
      mag.position.x = 0.26 + Math.sin(t * 1.3) * 0.06; mag.position.y = 0.12 + Math.cos(t * 1.7) * 0.03;
      alert.scale.setScalar(0.001 + 0.999 * easeOutBack(THREE.MathUtils.clamp(act * 1.6 - 0.4, 0, 1)));
      alert.rotation.z = Math.sin(t * 9) * 0.05 * act;
      M.amber.emissiveIntensity = 0.25 + (0.75 + 0.25 * Math.sin(t * 8)) * act; M.glow.emissiveIntensity = 0.25 + 0.7 * act;
    },
  };
}

// ---------- 4. SilentLink: a signing hand linked to a speaking bubble ----------
function silentlink(M) {
  const g = new THREE.Group();
  const hand = new THREE.Group(); hand.position.set(-0.42, -0.3, 0); hand.rotation.y = 0.28; g.add(hand);
  hand.add(box(0.8, 0.74, 0.26, M.pearl, 0.12));
  const fingers = [[-0.27, 0.6, 0.15], [-0.09, 0.72, 0.05], [0.09, 0.68, -0.05], [0.27, 0.52, -0.17]];
  for (const [x, len, rz] of fingers) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, len - 0.18, 8, 20), M.pearl);
    const dir = new THREE.Vector2(-Math.sin(rz), Math.cos(rz));
    f.position.set(x + dir.x * len / 2, 0.3 + dir.y * len / 2, 0); f.rotation.z = rz; hand.add(f);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.3, 8, 20), M.pearl);
  { const rz = 0.62, len = 0.5, bx = -0.3, by = -0.04; thumb.position.set(bx - Math.sin(rz) * len / 2, by + Math.cos(rz) * len / 2, 0.06); thumb.rotation.z = rz; }
  hand.add(thumb);
  const cuff = box(0.86, 0.24, 0.34, M.deep, 0.08); cuff.position.y = -0.47; hand.add(cuff);
  const trim = box(0.88, 0.035, 0.36, M.gold, 0.015); trim.position.y = -0.36; hand.add(trim);
  // the bubble, with a sound wave in gold
  const bs = roundedRect(1.0, 0.66, 0.2);
  const tail = new THREE.Shape(); tail.moveTo(-0.32, -0.3); tail.lineTo(-0.44, -0.52); tail.lineTo(-0.12, -0.3);
  const bubble = new THREE.Group(); bubble.position.set(0.72, 0.62, 0.05); bubble.rotation.y = -0.22; g.add(bubble);
  bubble.add(extrude(bs, 0.12, 0.03, M.deep)); bubble.add(extrude(tail, 0.12, 0.03, M.deep));
  const waves = [];
  for (let i = 0; i < 7; i++) {
    const w = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.1, 6, 12), i % 2 ? M.gold : M.glow);
    w.position.set(-0.3 + i * 0.1, 0, 0.1); bubble.add(w); waves.push(w);
  }
  // the link between them
  const link = new THREE.Group(); link.position.set(0.12, 0.18, 0.28); link.rotation.z = deg(40); g.add(link);
  const a = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.034, 16, 48), M.gold); a.scale.set(1.35, 1, 1); a.position.x = -0.12; link.add(a);
  const b = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.034, 16, 48), M.gold); b.scale.set(1.35, 1, 1); b.position.x = 0.12; b.rotation.x = Math.PI / 2; link.add(b);
  return {
    group: g,
    animate(t, act) {
      hand.rotation.z = Math.sin(t * 2.4) * 0.09;
      waves.forEach((w, i) => { w.scale.y = 0.5 + (1.6 * Math.abs(Math.sin(t * 5.5 + i * 0.75))) * act; });
      link.rotation.x = t * 0.8;
      M.glow.emissiveIntensity = 0.25 + 0.85 * act;
    },
  };
}

// ---------- 5. PFE Digest: a paper plane delivering the daily top 10 ----------
function paperPlane(mat) {
  const nose = [0, 0, 1.0], L = [-0.78, 0.14, -0.56], R = [0.78, 0.14, -0.56], C = [0, 0, -0.46], K = [0, -0.3, -0.56];
  const tris = [nose, L, C, nose, C, R, nose, C, K].flat();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3)); geo.computeVertexNormals();
  const m = mat.clone(); m.side = THREE.DoubleSide; m.flatShading = true;
  return new THREE.Mesh(geo, m);
}
function pfedigest(M, font) {
  const g = new THREE.Group();
  const card = new THREE.Group(); card.position.set(-0.42, -0.18, -0.25); card.rotation.set(0.02, 0.32, 0.03); g.add(card);
  card.add(box(1.02, 1.3, 0.06, M.iron, 0.05));
  const rows = [];
  for (let i = 0; i < 5; i++) {
    const row = new THREE.Group(); row.position.set(0, 0.3 - i * 0.2, 0.04); card.add(row);
    if (i === 0) { const hl = box(0.88, 0.15, 0.01, M.glow); hl.position.z = -0.002; row.add(hl); }
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), M.gold); d.position.x = -0.35; row.add(d);
    const l = box([0.56, 0.48, 0.52, 0.4, 0.46][i], 0.045, 0.012, M.pearl); l.position.x = -0.27 + l.geometry.parameters.width / 2; row.add(l);
    rows.push(row);
  }
  if (font) {
    const tg = new TextGeometry('TOP 10', { font, size: 0.15, depth: 0.03, curveSegments: 8 });
    tg.computeBoundingBox(); tg.translate(-(tg.boundingBox.max.x - tg.boundingBox.min.x) / 2, 0, 0);
    const tm = new THREE.Mesh(tg, M.amber); tm.position.set(0, 0.46, 0.035); card.add(tm);
  }
  const plane = paperPlane(M.pearl); plane.scale.setScalar(0.75);
  const flyer = new THREE.Group(); flyer.position.set(0.5, 0.42, 0.45); flyer.add(plane); g.add(flyer);
  plane.rotation.set(-0.42, -0.95, 0.12);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.9, -0.75, 0.3), new THREE.Vector3(-0.35, -0.2, 0.55), new THREE.Vector3(0.1, 0.25, 0.5), new THREE.Vector3(0.38, 0.36, 0.46)]);
  const trail = [];
  for (let i = 0; i < 16; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), M.glow); g.add(s); trail.push(s); }
  return {
    group: g,
    animate(t, act) {
      flyer.position.y = 0.42 + Math.sin(t * 2.1) * 0.05; plane.rotation.z = 0.12 + Math.sin(t * 1.7) * 0.08;
      trail.forEach((s, i) => {
        const u = ((i / trail.length) + t * 0.35) % 1;
        s.position.copy(curve.getPoint(u)); s.position.y += (flyer.position.y - 0.42) * u;
        s.scale.setScalar((0.35 + 0.65 * u) * (0.3 + 0.7 * act));
      });
      rows.forEach((r, i) => { const k = THREE.MathUtils.clamp(act * 2.4 - i * 0.28, 0, 1); r.scale.x = 0.001 + 0.999 * easeOutBack(k); });
      M.glow.emissiveIntensity = 0.25 + 0.85 * act; M.amber.emissiveIntensity = 0.3 + 0.6 * act;
    },
  };
}

// ---------- 6. SmartSpace: a building whose rooms get booked, and a calendar check ----------
function smartspace(M) {
  const g = new THREE.Group();
  const bld = new THREE.Group(); bld.position.set(-0.32, -0.12, -0.25); bld.rotation.y = 0.5; g.add(bld);
  const windows = [];
  for (let f = 0; f < 3; f++) {
    const fl = box(1.0, 0.42, 0.8, M.iron, 0.03); fl.position.y = -0.48 + f * 0.46; bld.add(fl);
    const slab = box(1.05, 0.035, 0.85, M.gold); slab.position.y = -0.48 + f * 0.46 + 0.23; bld.add(slab);
    for (let w = 0; w < 4; w++) {
      if (f === 0 && (w === 1 || w === 2)) continue;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.22), M.screen.clone());
      win.position.set(-0.33 + w * 0.22, -0.48 + f * 0.46, 0.402); bld.add(win); windows.push(win);
    }
  }
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.3), M.amber); door.position.set(0, -0.54, 0.403); bld.add(door);
  const roof = box(0.5, 0.1, 0.4, M.iron, 0.02); roof.position.y = 0.22 + 0.06; bld.add(roof);
  const mast = cyl(0.015, 0.3, M.gold, 12); mast.position.set(0.15, 0.45, 0); bld.add(mast);
  // the calendar with the check
  const cal = new THREE.Group(); cal.position.set(0.55, -0.32, 0.45); cal.rotation.set(-0.06, -0.3, 0.02); g.add(cal);
  cal.add(box(0.82, 0.82, 0.12, M.pearl, 0.08));
  const band = box(0.82, 0.2, 0.13, M.deep, 0.06); band.position.y = 0.31; cal.add(band);
  for (const x of [-0.2, 0.2]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 10, 32), M.gold); r.position.set(x, 0.42, 0.02); cal.add(r); }
  // the check: two rounded strokes meeting at the bottom
  const check = new THREE.Group(); check.position.set(0, -0.06, 0.09); cal.add(check);
  const stroke = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, len, 8, 20), M.glow);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); m.rotation.z = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2; check.add(m);
  };
  stroke(-0.22, 0.02, -0.07, -0.13); stroke(-0.07, -0.13, 0.22, 0.17);
  return {
    group: g,
    animate(t, act) {
      windows.forEach((w, i) => {
        const on = THREE.MathUtils.clamp(act * 2.2 - ((i * 7) % 10) * 0.11, 0, 1);
        w.material.emissive.set(on > 0.5 ? '#14c97a' : '#0b2c1f'); w.material.emissiveIntensity = 0.6 + 0.5 * on;
      });
      check.scale.setScalar(0.001 + 0.999 * easeOutBack(THREE.MathUtils.clamp(act * 1.6 - 0.5, 0, 1)));
      M.glow.emissiveIntensity = 0.3 + 0.9 * act; M.amber.emissiveIntensity = 0.35 + 0.55 * act;
      cal.position.y = -0.32 + Math.sin(t * 1.5) * 0.025;
    },
  };
}

const BUILDERS = { credishield, jarvis, sentinelle, silentlink, pfedigest, smartspace };
export function buildIcon(kind, { font, size = 2.3 } = {}) {
  const M = materials();
  const icon = BUILDERS[kind](M, font);
  // centre the icon on its pivot and give all six the same footprint
  icon.animate(0, 1);
  const bb = new THREE.Box3().setFromObject(icon.group), c = bb.getCenter(new THREE.Vector3()), d = bb.getSize(new THREE.Vector3());
  icon.group.position.sub(c);
  const outer = new THREE.Group(); outer.add(icon.group);
  outer.scale.setScalar(size / Math.max(d.x, d.y));
  icon.animate(0, 0);
  return { group: outer, animate: icon.animate, materials: M };
}

// studio lighting shared by the reel and the still renders
export function iconLights(scene, renderer) {
  const key = new THREE.DirectionalLight('#fff1dc', 2.2); key.position.set(3, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight('#33e39a', 2.6); rim.position.set(-5, 2, -4); scene.add(rim);
  const back = new THREE.DirectionalLight('#ffc46b', 1.4); back.position.set(4, -1, -5); scene.add(back);
  const fill = new THREE.HemisphereLight('#a9c2b6', '#050807', 0.35); scene.add(fill);
  return { key, rim, back, fill };
}
