// Garden Grove models – simple low-poly shapes built from primitives.
import * as THREE from 'three';
import { textTexture } from '../engine/textures.js';
import { VARIANTS, MUTATIONS } from './data.js';

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o });
const mesh = (geo, m, cast = true) => { const x = new THREE.Mesh(geo, m); x.castShadow = cast; x.receiveShadow = true; return x; };
const ball = (r, c, detail = 1) => mesh(new THREE.IcosahedronGeometry(r, detail), mat(c));
const cyl = (r1, r2, h, c, seg = 7) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat(c));
const cone = (r, h, c, seg = 6) => mesh(new THREE.ConeGeometry(r, h, seg), mat(c));
const box = (w, h, d, c) => mesh(new THREE.BoxGeometry(w, h, d), mat(c));

/** One fruit mesh for a crop. */
export function makeFruit(c) {
  let m;
  switch (c.id) {
    case 'corn': m = cyl(0.16, 0.16, 0.6, c.color, 8); m.rotation.z = 0.4; break;
    case 'pepper': m = cone(0.14, 0.45, c.color, 8); m.rotation.x = Math.PI; break;
    case 'beanstalk': m = cyl(0.1, 0.1, 0.7, '#7cc04a', 6); m.rotation.z = 0.5; break;
    case 'grape': {
      m = new THREE.Group();
      for (let i = 0; i < 7; i++) { const b = ball(0.12, c.color, 0); b.position.set((i % 3 - 1) * 0.15, -Math.floor(i / 3) * 0.17, (i % 2) * 0.1); m.add(b); }
      break;
    }
    case 'mango': m = ball(0.28, c.color); m.scale.set(1, 1.35, 1); break;
    case 'coconut': m = ball(0.32, c.color); break;
    case 'apple': m = ball(0.26, c.color); break;
    case 'dragonfruit': m = ball(0.3, c.color, 0); m.scale.set(1, 1.3, 1); break;
    case 'cactus': m = ball(0.18, c.color, 0); break;
    case 'tomato': m = ball(0.2, c.color); break;
    case 'blueberry': m = ball(0.11, c.color); break;
    default: m = ball(0.14, c.color); m.scale.set(1, 1.2, 1);
  }
  m.userData.baseColor = c.color;
  return m;
}

/** Paint a fruit (or a whole single-harvest plant's crop part) with its variant / mutations. */
export function paintFruit(m, f, t = 0) {
  const top = f.variant || (f.muts && f.muts.length ? f.muts[f.muts.length - 1] : null);
  m.traverse(o => {
    if (!o.isMesh) return;
    if (!o.userData.own) { o.material = o.material.clone(); o.userData.own = true; }
    const base = o.userData.baseColor || m.userData.baseColor || '#ffffff';
    if (f.variant === 'rainbow') { o.material.color.setHSL((t * 0.3) % 1, 0.9, 0.55); o.material.emissive = new THREE.Color().setHSL((t * 0.3) % 1, 0.9, 0.2); }
    else if (f.variant === 'gold') { o.material.color.set(VARIANTS.gold.color); o.material.emissive = new THREE.Color('#6a4a00'); }
    else { o.material.color.set(base); o.material.emissive = new THREE.Color('#000'); }
    if (f.muts?.includes('frozen')) { o.material.color.lerp(new THREE.Color('#bfeaff'), 0.6); }
    else if (f.muts?.includes('wet')) { o.material.color.lerp(new THREE.Color('#5ab4ff'), 0.25); }
    else if (f.muts?.includes('chilled')) { o.material.color.lerp(new THREE.Color('#e8f8ff'), 0.4); }
    if (f.muts?.includes('shocked')) o.material.emissive = new THREE.Color('#5a5400');
    if (f.muts?.includes('moonlit')) o.material.emissive = new THREE.Color('#2a1a5a');
  });
  m.userData.top = top;
}

/** Fruit anchor points on a plant (local coords) for multi-harvest crops. */
function anchors(shape, n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + 0.4;
    if (shape === 'tree') pts.push(new THREE.Vector3(Math.cos(a) * 1.0, 2.6 + (i % 2) * 0.5, Math.sin(a) * 1.0));
    else if (shape === 'palm') pts.push(new THREE.Vector3(Math.cos(a) * 0.35, 3.1, Math.sin(a) * 0.35));
    else if (shape === 'stalk') pts.push(new THREE.Vector3(Math.cos(a) * 0.22, 0.9 + i * 0.35, Math.sin(a) * 0.22));
    else if (shape === 'vine') pts.push(new THREE.Vector3(Math.cos(a) * 0.4, 0.5 + (i % 3) * 0.35, Math.sin(a) * 0.4));
    else if (shape === 'cactus') pts.push(new THREE.Vector3(Math.cos(a) * 0.3, 1.5 + (i % 2) * 0.2, Math.sin(a) * 0.3));
    else if (shape === 'beanstalk') pts.push(new THREE.Vector3(Math.cos(a) * 0.55, 1.2 + i * 0.6, Math.sin(a) * 0.55));
    else pts.push(new THREE.Vector3(Math.cos(a) * 0.45, 0.45 + (i % 2) * 0.2, Math.sin(a) * 0.45)); // bush
  }
  return pts;
}

/** Build a plant. Returns group with userData.setGrowth(0..1) and userData.anchors / crop part. */
export function makePlant(c) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  let cropPart = null; // the harvestable part of single-harvest plants
  const leaf = c.leaf;
  switch (c.shape) {
    case 'root': {
      for (let i = 0; i < 4; i++) { const l = cone(0.08, 0.6, leaf, 4); l.position.set(Math.cos(i * 1.6) * 0.1, 0.45, Math.sin(i * 1.6) * 0.1); l.rotation.z = Math.cos(i * 1.6) * 0.4; l.rotation.x = Math.sin(i * 1.6) * 0.4; body.add(l); }
      cropPart = cone(0.16, 0.5, c.color, 7); cropPart.rotation.x = Math.PI; cropPart.position.y = 0.05; body.add(cropPart);
      break;
    }
    case 'flower': {
      const stem = cyl(0.04, 0.04, 0.9, leaf, 5); stem.position.y = 0.45; body.add(stem);
      for (const s of [-1, 1]) { const l = cone(0.1, 0.5, leaf, 4); l.position.set(s * 0.12, 0.3, 0); l.rotation.z = -s * 0.6; body.add(l); }
      cropPart = new THREE.Group(); cropPart.position.y = 0.95; body.add(cropPart);
      if (c.id === 'daffodil') { const p = cyl(0.3, 0.3, 0.05, c.color, 6); cropPart.add(p); const t = cyl(0.1, 0.14, 0.2, '#ff9a1f', 8); t.position.y = 0.1; cropPart.add(t); }
      else { const cup = cyl(0.2, 0.12, 0.35, c.color, 6); cropPart.add(cup); }
      break;
    }
    case 'bush': { const b = ball(0.55, leaf); b.scale.set(1, 0.75, 1); b.position.y = 0.4; body.add(b); break; }
    case 'vine': {
      const stake = cyl(0.04, 0.04, 1.6, '#8a5a32', 4); stake.position.y = 0.8; body.add(stake);
      for (let i = 0; i < 4; i++) { const l = ball(0.3, leaf, 0); l.position.set(Math.cos(i * 2) * 0.25, 0.4 + i * 0.32, Math.sin(i * 2) * 0.25); body.add(l); }
      break;
    }
    case 'stalk': {
      const s = cyl(0.07, 0.1, 2.2, leaf, 6); s.position.y = 1.1; body.add(s);
      for (let i = 0; i < 4; i++) { const l = box(0.08, 0.9, 0.2, leaf); l.position.set(Math.cos(i * 1.7) * 0.2, 0.7 + i * 0.35, Math.sin(i * 1.7) * 0.2); l.rotation.z = Math.cos(i * 1.7) * 0.8; l.rotation.x = Math.sin(i * 1.7) * 0.8; body.add(l); }
      break;
    }
    case 'melon': {
      for (let i = 0; i < 4; i++) { const l = ball(0.28, leaf, 0); l.scale.y = 0.4; l.position.set(Math.cos(i * 1.6) * 0.55, 0.1, Math.sin(i * 1.6) * 0.55); body.add(l); }
      cropPart = ball(0.55, c.color); cropPart.scale.set(c.id === 'watermelon' ? 1.3 : 1.1, 0.85, 1); cropPart.position.y = 0.45; body.add(cropPart);
      break;
    }
    case 'tree': {
      const t = cyl(0.18, 0.26, 2.2, '#7a5230', 6); t.position.y = 1.1; body.add(t);
      const can = ball(1.2, leaf); can.position.y = 2.8; can.scale.set(1, 0.85, 1); body.add(can);
      break;
    }
    case 'palm': {
      const t = cyl(0.14, 0.22, 3.2, '#8a6a42', 6); t.position.y = 1.6; t.rotation.z = 0.08; body.add(t);
      for (let i = 0; i < 6; i++) { const f = box(0.12, 0.05, 1.6, leaf); const a = i / 6 * Math.PI * 2; f.position.set(Math.sin(a) * 0.6, 3.25, Math.cos(a) * 0.6); f.rotation.y = a; f.rotation.x = 0.35; body.add(f); }
      break;
    }
    case 'cactus': {
      const t = cyl(0.25, 0.3, 1.5, leaf, 8); t.position.y = 0.75; body.add(t);
      for (const s of [-1, 1]) { const a = cyl(0.13, 0.13, 0.5, leaf, 6); a.position.set(s * 0.38, 0.9, 0); body.add(a); const j = cyl(0.13, 0.13, 0.3, leaf, 6); j.rotation.z = Math.PI / 2; j.position.set(s * 0.26, 0.7, 0); body.add(j); }
      break;
    }
    case 'bamboo': {
      cropPart = new THREE.Group(); body.add(cropPart);
      for (let i = 0; i < 3; i++) { const b = cyl(0.12, 0.12, 2.6 - i * 0.4, c.color, 6); b.position.set((i - 1) * 0.28, (2.6 - i * 0.4) / 2, (i % 2) * 0.2); cropPart.add(b); for (let k = 1; k < 4; k++) { const r = cyl(0.14, 0.14, 0.05, '#5d8a2e', 6); r.position.set(b.position.x, k * 0.6, b.position.z); cropPart.add(r); } }
      break;
    }
    case 'shroom': {
      const st = cyl(0.25, 0.32, 0.9, '#f4efe0', 8); st.position.y = 0.45; body.add(st);
      cropPart = new THREE.Group(); body.add(cropPart);
      const cap = ball(0.8, c.color); cap.scale.set(1, 0.55, 1); cap.position.y = 1.0; cropPart.add(cap);
      for (let i = 0; i < 5; i++) { const d = ball(0.12, '#ffffff', 0); const a = i * 1.25; d.position.set(Math.cos(a) * 0.5, 1.28, Math.sin(a) * 0.5); cropPart.add(d); }
      cropPart.traverse(o => { if (o.isMesh) o.userData.baseColor = '#' + o.material.color.getHexString(); });
      break;
    }
    case 'beanstalk': {
      for (let i = 0; i < 8; i++) { const s = cyl(0.12, 0.14, 0.7, leaf, 6); const a = i * 0.8; s.position.set(Math.cos(a) * 0.15, 0.35 + i * 0.6, Math.sin(a) * 0.15); s.rotation.z = Math.cos(a) * 0.2; body.add(s); const l = ball(0.28, '#66bb6a', 0); l.scale.y = 0.4; l.position.set(Math.cos(a) * 0.5, 0.5 + i * 0.6, Math.sin(a) * 0.5); body.add(l); }
      break;
    }
  }
  if (cropPart && !cropPart.isGroup) cropPart.userData.baseColor = c.color;
  if (cropPart && cropPart.isGroup) cropPart.traverse(o => { if (o.isMesh && !o.userData.baseColor) o.userData.baseColor = '#' + o.material.color.getHexString(); });
  g.userData.body = body;
  g.userData.cropPart = cropPart;
  g.userData.anchors = c.multi ? anchors(c.shape, c.fruits) : [];
  g.userData.setGrowth = t => { const s = 0.15 + 0.85 * Math.min(1, t); body.scale.setScalar(s); };
  return g;
}

export function makeSeedling() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) { const l = ball(0.1, '#6ccf5a', 0); l.scale.set(1, 0.4, 0.6); l.position.set(s * 0.09, 0.15, 0); g.add(l); }
  const st = cyl(0.02, 0.02, 0.15, '#4caf50', 4); st.position.y = 0.07; g.add(st);
  return g;
}

// ------------------------------------------------------------------ world props
export function makeStall(color, title) {
  const g = new THREE.Group();
  const wood = mat('#a8743f');
  const counter = box(5, 1.2, 1.4, '#b88450'); counter.position.y = 0.6; g.add(counter);
  for (const x of [-2.3, 2.3]) for (const z of [-0.5, 1.8]) { const p = box(0.2, 3.6, 0.2, '#8a5a32'); p.position.set(x, 1.8, z - 0.5); g.add(p); }
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 3.6, 1.2, 4, 1), mat(color)); roof.rotation.y = Math.PI / 4; roof.scale.set(1.0, 1, 0.55); roof.position.set(0, 4.1, 0.15); roof.castShadow = true; g.add(roof);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: textTexture([title], { w: 512, h: 128, bg: '#fff8e8', fg: '#3a2a10', font: 'bold 64px sans-serif' }) }));
  sign.position.set(0, 3.2, 1.2); g.add(sign);
  void wood;
  return g;
}

export function makeFence(len) {
  const g = new THREE.Group();
  const m = mat('#d9b27a');
  const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.15, 0.12), m); rail.position.y = 0.7; g.add(rail);
  const rail2 = rail.clone(); rail2.position.y = 0.35; g.add(rail2);
  for (let x = -len / 2; x <= len / 2 + 0.01; x += 1.5) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), m); p.position.set(x, 0.5, 0); g.add(p); }
  return g;
}

export function makeTree() {
  const g = new THREE.Group();
  const t = cyl(0.35, 0.5, 3, '#7a5230', 6); t.position.y = 1.5; g.add(t);
  const c = ball(2, '#3f8f3f'); c.position.y = 4; g.add(c);
  return g;
}

export function makeSprinkler(golden) {
  const g = new THREE.Group();
  const b = cyl(0.25, 0.3, 0.3, golden ? '#ffd23f' : '#7a8088', 8); b.position.y = 0.15; g.add(b);
  const p = cyl(0.05, 0.05, 0.6, '#aaa', 6); p.position.y = 0.55; g.add(p);
  const h = cyl(0.18, 0.18, 0.1, golden ? '#ffd23f' : '#4aa3ff', 8); h.position.y = 0.85; g.add(h);
  g.userData.head = h;
  return g;
}

export function makeEgg() {
  const e = ball(0.45, '#f4efe0'); e.scale.set(1, 1.3, 1);
  for (let i = 0; i < 4; i++) { const s = ball(0.08, '#7ad1ff', 0); const a = i * 1.6; s.position.set(Math.cos(a) * 0.4, (i % 2) * 0.3, Math.sin(a) * 0.4); e.add(s); }
  return e;
}

/** Plain pets: body + head shapes only. */
export function makePet(id, color) {
  const g = new THREE.Group();
  if (id === 'bee') {
    const b = ball(0.35, color); b.scale.set(1, 0.9, 1.3); g.add(b);
    const s = cyl(0.36, 0.36, 0.15, '#222', 10); s.rotation.x = Math.PI / 2; g.add(s);
    for (const x of [-1, 1]) { const w = ball(0.25, '#e8f6ff', 0); w.scale.set(1, 0.2, 0.7); w.position.set(x * 0.35, 0.35, 0); g.add(w); }
    g.userData.fly = true;
  } else {
    const body = ball(0.45, color); body.scale.set(0.9, 0.8, 1.2); body.position.y = 0.45; g.add(body);
    const head = ball(0.3, color); head.position.set(0, 0.8, 0.45); g.add(head);
    if (id === 'bunny') for (const x of [-1, 1]) { const e = cyl(0.07, 0.07, 0.55, color, 5); e.position.set(x * 0.12, 1.2, 0.4); g.add(e); }
    else for (const x of [-1, 1]) { const e = ball(0.12, '#8a5a32', 0); e.scale.set(0.6, 1.2, 0.6); e.position.set(x * 0.25, 0.85, 0.4); g.add(e); }
    const tail = ball(0.12, color, 0); tail.position.set(0, 0.5, -0.55); g.add(tail);
  }
  return g;
}
