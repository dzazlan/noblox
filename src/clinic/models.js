// Pawprint Clinic models: plain low-poly animals (dot eyes only, no extra face details), furniture.
import * as THREE from 'three';
import { textTexture } from '../engine/textures.js';

const flat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true, ...extra });
const lam = c => new THREE.MeshLambertMaterial({ color: c });
const ico = (r, mat, d = 1) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, d), mat); m.castShadow = true; return m; };
const box = (w, h, d, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = true; m.receiveShadow = true; return m; };

/** A simple, friendly animal. look = species/sneak entry. tell = pretender accessory shown in person. */
export function makeAnimal(look, tell = null, disguiseOf = null) {
  const g = new THREE.Group();
  const base = new THREE.Color(look.color);
  const fur = flat(base, { emissive: base.clone().multiplyScalar(0.12) });
  const darker = flat(base.clone().multiplyScalar(0.75));
  const inner = flat('#f2a7b0');
  const s = look.size || 1;
  // body (sitting egg) + head
  const body = ico(0.8, fur); body.scale.set(1, 1.05, 1.1); body.position.set(0, 0.85, -0.05); g.add(body);
  if (look.fluffy) for (let i = 0; i < 7; i++) { const p = ico(0.38, fur, 0); const a = i / 7 * Math.PI * 2; p.position.set(Math.cos(a) * 0.62, 0.95 + (i % 2) * 0.3, Math.sin(a) * 0.62); g.add(p); }
  if (look.shell) { const sh = ico(0.85, flat(look.shell)); sh.scale.set(1.05, 0.75, 1.15); sh.position.set(0, 1.05, -0.2); g.add(sh); }
  const head = new THREE.Group(); head.position.set(0, 1.95, 0.25); g.add(head);
  const hd = ico(0.6, fur); hd.scale.set(1, 0.92, 0.95); head.add(hd);
  // dot eyes, small nose or beak
  for (const sx of [-1, 1]) { const e = ico(0.075, flat('#151515', { roughness: 0.3 })); e.position.set(sx * 0.22, 0.08, 0.53); head.add(e); }
  if (look.beak) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 6), flat(look.beak)); b.rotation.x = Math.PI / 2; b.position.set(0, -0.08, 0.68); head.add(b); }
  else { const n = ico(0.09, flat('#3a2a2a')); n.position.set(0, -0.08, 0.6); head.add(n); }
  // ears
  const earKind = look.ears;
  const addEar = (kind, sx, mat) => {
    let e;
    if (kind === 'flop') { e = ico(0.25, mat); e.scale.set(0.6, 1.3, 0.4); e.position.set(sx * 0.5, -0.05, 0); e.rotation.z = sx * 0.35; }
    else if (kind === 'point') { e = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4), mat); e.position.set(sx * 0.32, 0.56, 0); e.rotation.z = -sx * 0.25; }
    else if (kind === 'long') { e = ico(0.2, mat); e.scale.set(0.6, 2.4, 0.4); e.position.set(sx * 0.22, 0.85, -0.05); e.rotation.z = -sx * 0.12; }
    else if (kind === 'small') { e = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 4), mat); e.position.set(sx * 0.34, 0.5, 0.05); e.rotation.z = -sx * 0.5; }
    else if (kind === 'round') { e = ico(0.18, mat); e.scale.set(1, 1, 0.45); e.position.set(sx * 0.4, 0.45, 0); }
    if (e) { e.castShadow = true; head.add(e); }
    return e;
  };
  if (tell === 'mismatch') {
    // one ear from a different animal, in a different colour
    const other = earKind === 'long' ? 'point' : earKind === 'point' ? 'long' : earKind === 'flop' ? 'long' : 'point';
    addEar(earKind === 'none' ? 'round' : earKind, -1, fur);
    addEar(other, 1, flat('#7a7a86'));
  } else if (earKind !== 'none') { addEar(earKind, -1, fur); addEar(earKind, 1, fur); }
  // feet / paws
  for (const [x, z] of [[-0.42, 0.55], [0.42, 0.55], [-0.45, -0.45], [0.45, -0.45]]) { const f = ico(0.2, darker, 0); f.scale.set(1, 0.6, 1.3); f.position.set(x, 0.12, z); g.add(f); }
  // tail
  const tk = look.tail;
  if (tk === 'wag' || tk === 'long') { const t = ico(0.14, fur); t.scale.set(1, 1, tk === 'long' ? 5 : 3); t.position.set(0, 0.8, -0.95); t.rotation.x = -0.7; g.add(t); g.userData.tail = t; }
  else if (tk === 'puff') { const t = ico(0.22, fur); t.position.set(0, 0.55, -0.9); g.add(t); }
  else if (tk === 'curl') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 6, 12, Math.PI * 1.6), fur); t.position.set(0, 0.8, -0.95); g.add(t); }
  else if (tk === 'stripe' || tk === 'bushy') {
    const tg = new THREE.Group(); tg.position.set(0, 0.7, -0.9); tg.rotation.x = -0.9; g.add(tg); g.userData.tail = tg;
    for (let i = 0; i < 4; i++) { const seg = ico(0.24 - i * 0.02, i % 2 && look.stripe ? flat(look.stripe) : (i === 3 && look.tip ? flat(look.tip) : fur)); seg.scale.set(1, 1, 1.3); seg.position.z = -i * 0.32; tg.add(seg); }
  }
  // pretender accessories (visible in person)
  if (tell === 'zipper') {
    const zip = box(0.08, 1.1, 0.04, flat('#e8c040', { metalness: 0.5, roughness: 0.3 })); zip.position.set(0, 1.0, 0.86); g.add(zip);
    const tab = box(0.16, 0.2, 0.05, flat('#e8c040', { metalness: 0.5, roughness: 0.3 })); tab.position.set(0.05, 1.5, 0.9); g.add(tab);
    const tag = box(0.4, 0.14, 0.03, lam('#ffffff')); tag.position.set(0, 1.62, -0.85); g.add(tag);
  }
  if (tell === 'shoes') for (const x of [-0.42, 0.42]) {
    const sh = box(0.34, 0.2, 0.58, flat('#e83a3a')); sh.position.set(x, 0.12, 0.58); g.add(sh);
    const sole = box(0.36, 0.06, 0.6, lam('#ffffff')); sole.position.set(x, 0.03, 0.58); g.add(sole);
  }
  g.scale.setScalar(s);
  g.userData.head = head; g.userData.body = body; g.userData.anim = Math.random() * 10;
  return g;
}

export function animateAnimal(a, moving, dt) {
  const u = a.userData; u.anim += dt * (moving ? 10 : 2);
  a.children.forEach(() => {});
  if (u.body) u.body.position.y = 0.85 + (moving ? Math.abs(Math.sin(u.anim)) * 0.12 : Math.sin(u.anim) * 0.02);
  if (u.head) u.head.position.y = 1.95 + (moving ? Math.abs(Math.sin(u.anim)) * 0.12 : Math.sin(u.anim) * 0.02);
  if (u.tail) u.tail.rotation.y = Math.sin(u.anim * (moving ? 1 : 2)) * 0.5;
}

/** Floating icon above heads (emoji). */
export function bubble(text, bg = '#ffffff') {
  const tex = textTexture([text], { w: 256, h: 256, bg: 'rgba(0,0,0,0)', fg: '#222', font: 'bold 150px sans-serif' });
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.arc(128, 118, 104, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.moveTo(108, 210); x.lineTo(148, 210); x.lineTo(128, 248); x.fill();
  x.font = '130px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 124);
  tex.image = c; tex.needsUpdate = true;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.scale.set(1.3, 1.3, 1); s.renderOrder = 10;
  return s;
}
export function setBubble(s, text, bg = '#ffffff') {
  const c = s.material.map.image; const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 256);
  x.fillStyle = bg; x.beginPath(); x.arc(128, 118, 104, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.moveTo(108, 210); x.lineTo(148, 210); x.lineTo(128, 248); x.fill();
  x.font = '130px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#222'; x.fillText(text, 128, 124);
  s.material.map.needsUpdate = true;
}

export function makeBed(color = '#7ec8ff') {
  const g = new THREE.Group();
  const frame = box(3.2, 0.6, 5, lam('#dfe6ee')); frame.position.y = 0.5; g.add(frame);
  const mat = box(3, 0.35, 4.8, lam('#ffffff')); mat.position.y = 0.95; g.add(mat);
  const blanket = box(3.05, 0.2, 2.4, lam(color)); blanket.position.set(0, 1.1, -1.1); g.add(blanket);
  const pillow = box(1.8, 0.3, 0.9, lam('#fffaf0')); pillow.position.set(0, 1.25, 1.8); g.add(pillow);
  for (const [x, z] of [[-1.4, -2.3], [1.4, -2.3], [-1.4, 2.3], [1.4, 2.3]]) { const l = box(0.15, 0.3, 0.15, lam('#9aa6b2')); l.position.set(x, 0.15, z); g.add(l); }
  return g;
}

export function makeShelf(item) {
  const g = new THREE.Group();
  const back = box(2.6, 3, 0.3, lam('#e8d8c0')); back.position.set(0, 1.5, -0.6); g.add(back);
  for (const y of [0.6, 1.5, 2.4]) { const sh = box(2.6, 0.12, 1.2, lam('#c8a878')); sh.position.set(0, y, 0); g.add(sh); }
  const c = new THREE.Color(item.color);
  for (const y of [0.6, 1.5, 2.4]) for (const x of [-0.8, 0, 0.8]) { const b = box(0.5, 0.5, 0.5, flat(c)); b.position.set(x, y + 0.31, 0.1); g.add(b); }
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture([item.icon], { w: 256, h: 256, bg: '#ffffff', fg: '#000', font: '170px sans-serif' }) }));
  sign.scale.set(1.3, 1.3, 1); sign.position.set(0, 3.9, 0); g.add(sign);
  const glow = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.8, 32), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.85 }));
  glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.05, 1.4); glow.visible = false; g.add(glow);
  g.userData.glow = glow;
  return g;
}

export function makeDesk() {
  // low counter so even small animals are easy to see over it
  const g = new THREE.Group();
  const top = box(12, 0.2, 2, lam('#a8784a')); top.position.y = 1.2; g.add(top);
  const front = box(12, 1.1, 0.3, lam('#ffffff')); front.position.set(0, 0.55, 0.85); g.add(front);
  const stripe = box(12.02, 0.25, 0.32, lam('#2bb5a8')); stripe.position.set(0, 0.8, 0.86); g.add(stripe);
  const mon = box(1.6, 1.0, 0.12, lam('#222')); mon.position.set(-5, 1.85, -0.4); mon.rotation.y = 0.5; g.add(mon);
  const scr = box(1.4, 0.8, 0.02, new THREE.MeshBasicMaterial({ color: '#5ad0ff' })); scr.position.set(-4.97, 1.85, -0.33); scr.rotation.y = 0.5; g.add(scr);
  const cam = box(0.6, 0.45, 0.45, lam('#333')); cam.position.set(5, 1.55, 0); g.add(cam);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 12), lam('#111')); lens.rotation.x = Math.PI / 2; lens.position.set(5, 1.55, 0.28); g.add(lens);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), flat('#ffd23f', { metalness: 0.6, roughness: 0.3 })); bell.position.set(2.5, 1.31, 0.3); g.add(bell);
  return g;
}

export function makeGate(width = 8) {
  // the "Not today!" gate that slides down over the lobby window (friendly striped shutter)
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) { const slat = box(width, 0.42, 0.12, lam(i % 2 ? '#ffd23f' : '#ff9a3c')); slat.position.y = i * 0.44; g.add(slat); }
  return g;
}

export function makeCocoaMachine() {
  const g = new THREE.Group();
  const b = box(1.6, 2.6, 1.2, lam('#c0503a')); b.position.y = 1.3; g.add(b);
  const w = box(1.2, 0.9, 0.05, new THREE.MeshBasicMaterial({ color: '#ffe8c0' })); w.position.set(0, 1.8, 0.62); g.add(w);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.35, 12), lam('#ffffff')); cup.position.set(0, 0.85, 0.5); g.add(cup);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(['☕'], { w: 256, h: 256, bg: '#fff3e0', fg: '#000', font: '170px sans-serif' }) }));
  sign.scale.set(1.2, 1.2, 1); sign.position.set(0, 3.4, 0); g.add(sign);
  return g;
}

export function makeChart() {
  // symptom → item learning chart (wall poster)
  const c = document.createElement('canvas'); c.width = 512; c.height = 640; const x = c.getContext('2d');
  x.fillStyle = '#fffdf5'; x.fillRect(0, 0, 512, 640);
  x.fillStyle = '#2bb5a8'; x.fillRect(0, 0, 512, 90);
  x.fillStyle = '#fff'; x.font = 'bold 48px sans-serif'; x.textAlign = 'center'; x.fillText('What helps?', 256, 62);
  const rows = [['🤧', '🍯'], ['🐾', '🩹'], ['🥵', '🧊'], ['😣', '🧴'], ['🤢', '🍵'], ['😟', '🧸']];
  x.font = '64px sans-serif';
  rows.forEach(([a, b], i) => { const y = 160 + i * 82; x.fillText(a, 150, y); x.fillStyle = '#999'; x.fillText('→', 256, y); x.fillStyle = '#000'; x.fillText(b, 362, y); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4), new THREE.MeshBasicMaterial({ map: t }));
  return m;
}

export function makeSign(text, bg = '#2bb5a8', w = 4) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: textTexture([text], { w: 512, h: 128, bg, fg: '#ffffff', font: 'bold 64px sans-serif' }) }));
  return m;
}

export function makePlant() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.38, 0.8, 10), lam('#d0704a')); pot.position.y = 0.4; g.add(pot);
  for (let i = 0; i < 5; i++) { const l = ico(0.45, flat('#4caf50'), 0); l.position.set(Math.cos(i * 1.3) * 0.3, 1.2 + i * 0.15, Math.sin(i * 1.3) * 0.3); g.add(l); }
  return g;
}

export function makeChair(color = '#4aa3ff') {
  const g = new THREE.Group();
  const seat = box(1.3, 0.25, 1.2, lam(color)); seat.position.y = 0.9; g.add(seat);
  const back = box(1.3, 1.2, 0.2, lam(color)); back.position.set(0, 1.5, -0.5); g.add(back);
  for (const [x, z] of [[-0.55, -0.5], [0.55, -0.5], [-0.55, 0.5], [0.55, 0.5]]) { const l = box(0.1, 0.9, 0.1, lam('#888')); l.position.set(x, 0.45, z); g.add(l); }
  return g;
}

export function makePuddle() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1.4, 20), new THREE.MeshBasicMaterial({ color: '#8fd8ff', transparent: true, opacity: 0.7 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.scale.set(1.2, 0.8, 1);
  return m;
}

export function makeAmbulance() {
  const g = new THREE.Group();
  const b = box(4, 3, 7.5, lam('#ffffff')); b.position.y = 1.9; g.add(b);
  const cab = box(4, 2.2, 2, lam('#ffffff')); cab.position.set(0, 1.5, 4.6); g.add(cab);
  const win = box(3.6, 1, 0.05, lam('#8fd8ff')); win.position.set(0, 2.1, 5.62); g.add(win);
  const stripe = box(4.02, 0.5, 7.52, lam('#ff5a5a')); stripe.position.y = 1.5; g.add(stripe);
  const crossA = box(0.3, 1, 0.05, lam('#ff5a5a')), crossB = box(1, 0.3, 0.05, lam('#ff5a5a'));
  for (const c of [crossA, crossB]) { c.position.set(2.03, 2.6, 0); c.rotation.y = Math.PI / 2; g.add(c); }
  const light = box(1.2, 0.3, 0.5, new THREE.MeshBasicMaterial({ color: '#4aa3ff' })); light.position.set(0, 3.55, 3); g.add(light); g.userData.light = light;
  for (const [x, z] of [[-2, -2.5], [2, -2.5], [-2, 3.5], [2, 3.5]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.4, 14), lam('#222')); w.rotation.z = Math.PI / 2; w.position.set(x, 0.6, z); g.add(w); }
  return g;
}
