// Original low-poly models built from primitives.
import * as THREE from 'three';
import { faceTexture } from './textures.js';

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...extra });
const box = (w, h, d, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = true; m.receiveShadow = true; return m; };

// ------------------------------------------------------------------ avatar
export function makeAvatar(look = {}) {
  const L = { skin: '#f5c99b', shirt: '#2b2f3a', pants: '#1c1f26', hair: 'swoop', hairColor: '#7a4a22', shoes: '#f2f2f2', crown: false, ...look };
  const g = new THREE.Group();
  const skin = std(L.skin), shirt = std(L.shirt), pants = std(L.pants), shoes = std(L.shoes);
  const parts = {};
  const limb = (w, h, d, mat, x, y) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const m = box(w, h, d, mat); m.position.y = -h / 2; pivot.add(m); g.add(pivot); return pivot;
  };
  parts.legL = limb(0.48, 1.0, 0.5, pants, -0.25, 1.0);
  parts.legR = limb(0.48, 1.0, 0.5, pants, 0.25, 1.0);
  for (const leg of [parts.legL, parts.legR]) { const s = box(0.5, 0.18, 0.56, shoes); s.position.set(0, -0.92, 0.03); leg.add(s); }
  const torso = box(1.0, 1.0, 0.5, shirt); torso.position.y = 1.5; g.add(torso);
  const tie = box(0.18, 0.5, 0.02, std('#2a7de0')); tie.position.set(0, 1.65, 0.26); g.add(tie);
  parts.armL = limb(0.46, 1.0, 0.48, shirt, -0.74, 2.0);
  parts.armR = limb(0.46, 1.0, 0.48, shirt, 0.74, 2.0);
  for (const a of [parts.armL, parts.armR]) { const h = box(0.44, 0.3, 0.46, skin); h.position.y = -0.86; a.add(h); }
  const headMats = [skin, skin, skin, skin, new THREE.MeshStandardMaterial({ map: faceTexture(L.skin), roughness: 0.7 }), skin];
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), headMats); head.castShadow = true;
  head.position.y = 2.33; g.add(head); parts.head = head;
  const hairMat = std(L.hairColor);
  if (L.hair === 'swoop') {
    const top = box(0.7, 0.22, 0.7, hairMat); top.position.y = 0.36; head.add(top);
    const back = box(0.7, 0.5, 0.14, hairMat); back.position.set(0, 0.08, -0.32); head.add(back);
    const fr = box(0.5, 0.16, 0.12, hairMat); fr.position.set(0.12, 0.22, 0.33); fr.rotation.z = -0.25; head.add(fr);
  } else if (L.hair === 'spiky') {
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), hairMat); s.position.set(-0.24 + i * 0.12, 0.38, (i % 2) * 0.1 - 0.05); head.add(s); }
    const cap = box(0.66, 0.12, 0.66, hairMat); cap.position.y = 0.32; head.add(cap);
  } else if (L.hair === 'bun') {
    const cap = box(0.68, 0.18, 0.68, hairMat); cap.position.y = 0.34; head.add(cap);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), hairMat); bun.position.set(0, 0.5, -0.15); head.add(bun);
  } else if (L.hair === 'cap') {
    const cap = box(0.68, 0.2, 0.68, std('#d23a3a')); cap.position.y = 0.36; head.add(cap);
    const brim = box(0.6, 0.05, 0.34, std('#d23a3a')); brim.position.set(0, 0.28, 0.46); head.add(brim);
  }
  if (L.crown) {
    const gold = std('#ffd23f', { metalness: 0.7, roughness: 0.3, emissive: '#5a4000' });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 8, 1, true), gold); ring.position.y = 0.56; head.add(ring);
    for (let i = 0; i < 8; i += 2) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 4), gold); const a = i / 8 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.3, 0.74, Math.sin(a) * 0.3); head.add(sp); }
  }
  g.userData.parts = parts;
  g.userData.anim = 0;
  return g;
}

export function animateAvatar(g, speed01, grounded, dt) {
  const p = g.userData.parts;
  g.userData.anim += dt * (4 + speed01 * 8);
  const t = g.userData.anim;
  const sw = grounded ? Math.sin(t) * 0.9 * speed01 : 0.5;
  p.legL.rotation.x = sw; p.legR.rotation.x = grounded ? -sw : -0.3;
  p.armL.rotation.x = grounded ? -sw : -2.6; p.armR.rotation.x = grounded ? sw : -2.6;
  if (grounded && speed01 < 0.05) { p.armL.rotation.x = Math.sin(t * 0.3) * 0.05; p.armR.rotation.x = -Math.sin(t * 0.3) * 0.05; }
}

// ------------------------------------------------------------------ giant mouse
// Deliberately simple: plain low-poly shapes, no extra face details.
export function makeMouse(color = '#9a7350') {
  const g = new THREE.Group();
  const flat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true, ...extra });
  const base = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.2);
  const fur = flat(base, { emissive: base.clone().multiplyScalar(0.15) });
  const pink = flat('#f0a0aa', { emissive: '#2a1014' });
  // body: one big egg shape, leaning back slightly (sitting)
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), fur);
  body.scale.set(1.6, 1.9, 1.8); body.position.set(0, 1.9, -0.3); body.castShadow = true; g.add(body);
  // head
  const headG = new THREE.Group(); headG.position.set(0, 3.5, 1.1); g.add(headG);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), fur); head.scale.set(0.95, 0.85, 1.25); head.castShadow = true; headG.add(head);
  const nose = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), flat('#f28b9b', { emissive: '#3a1418' })); nose.position.set(0, -0.15, 1.28); headG.add(nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), pink); ear.scale.set(1, 1.1, 0.3); ear.position.set(s * 0.6, 0.85, -0.25); ear.rotation.z = -s * 0.3; headG.add(ear);
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), flat('#111111', { roughness: 0.3 })); eye.position.set(s * 0.4, 0.25, 0.92); headG.add(eye);
  }
  // little front paws and feet
  const feet = [];
  for (const s of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), pink); paw.scale.set(0.8, 1.4, 0.8); paw.position.set(s * 0.55, 1.7, 1.35); g.add(paw);
  }
  for (const [x, z] of [[-0.75, 0.9], [0.75, 0.9], [-0.9, -1.2], [0.9, -1.2]]) {
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), pink); f.scale.set(1, 0.5, 1.4); f.position.set(x, 0.22, z); f.castShadow = true; g.add(f); feet.push(f);
  }
  // tail curving up behind
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.6, -2.0), new THREE.Vector3(0, 0.6, -3.0), new THREE.Vector3(0, 1.8, -3.6), new THREE.Vector3(0, 3.8, -3.7)]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.12, 5), pink); g.add(tail);
  // "!" bubble shown while it chases (gameplay hint)
  const bang = new THREE.Group();
  bang.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' })));
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), new THREE.MeshBasicMaterial({ color: '#ff8a00' })); bar.position.set(0, 0.08, 0.5); bang.add(bar);
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: '#ff8a00' })); dot.position.set(0, -0.28, 0.5); bang.add(dot);
  bang.position.set(0, 2.0, 0); bang.visible = false; headG.add(bang);
  g.userData = { head: headG, feet, body, tail, bang };
  g.scale.setScalar(1.05);
  return g;
}

export function setMouseAngry(m, on) { if (m.userData.bang) m.userData.bang.visible = on; }

// ------------------------------------------------------------------ pickups & props
export function makeCheese(scale = 1) {
  const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(1.2, 0); shape.lineTo(0, 0.75); shape.lineTo(0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: false }); geo.center();
  const m = new THREE.Mesh(geo, std('#ffc928', { emissive: '#3a2600', roughness: 0.5 }));
  m.castShadow = true; m.scale.setScalar(scale);
  for (let i = 0; i < 3; i++) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.07 + i * 0.03, 10), lam('#c47a1a')); h.position.set(-0.2 + i * 0.22, -0.1 + (i % 2) * 0.12, 0.351); m.add(h); }
  return m;
}

export function makeKey(color) {
  const g = new THREE.Group();
  const mat = std(color, { metalness: 0.5, roughness: 0.35, emissive: new THREE.Color(color).multiplyScalar(0.25) });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 16), mat); ring.position.x = -0.45; g.add(ring);
  const shaft = box(0.8, 0.14, 0.14, mat); shaft.position.x = 0.15; g.add(shaft);
  const t1 = box(0.12, 0.26, 0.14, mat); t1.position.set(0.4, -0.15, 0); g.add(t1);
  const t2 = box(0.12, 0.18, 0.14, mat); t2.position.set(0.18, -0.12, 0); g.add(t2);
  return g;
}

export function makePlank(T, len = 3) {
  const m = box(len, 0.16, 0.6, new THREE.MeshLambertMaterial({ map: T.wood, color: '#e0a060' }));
  return m;
}

export function makeSoda() {
  const g = new THREE.Group();
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.62, 16), std('#c8102e', { metalness: 0.6, roughness: 0.3 }));
  g.add(can);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.2, 16), std('#ffffff', { metalness: 0.2 })); g.add(band);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), std('#cccccc', { metalness: 0.8 })); top.position.y = 0.32; g.add(top);
  return g;
}

export function makeAxe() {
  const g = new THREE.Group();
  const handle = box(0.12, 1.3, 0.12, std('#8a5a2a')); g.add(handle);
  const head = box(0.5, 0.36, 0.08, std('#c9cfd6', { metalness: 0.8, roughness: 0.3 })); head.position.set(0.22, 0.5, 0); g.add(head);
  return g;
}

export function makeShelf(T) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: T.metal, metalness: 0.6, roughness: 0.5 });
  for (const x of [-1.15, 1.15]) for (const z of [-0.45, 0.45]) { const p = box(0.08, 4.2, 0.08, mat); p.position.set(x, 2.1, z); g.add(p); }
  const items = ['#ffc928', '#a0522d', '#8a8f96', '#ffc928', '#5a7d9a'];
  for (let i = 0; i < 4; i++) {
    const s = box(2.4, 0.06, 1.0, mat); s.position.y = 0.3 + i * 1.2; g.add(s);
    if (i < 3 && Math.random() > 0.3) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 14), std(items[(i * 3 + 1) % items.length]));
      c.position.set(-0.6 + Math.random() * 1.2, 0.5 + i * 1.2, 0); g.add(c);
    }
  }
  return g;
}

export function makeCrates(T) {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ map: T.wood });
  const a = box(1.6, 1.6, 1.6, mat); a.position.y = 0.8; g.add(a);
  const b = box(1.2, 1.2, 1.2, mat); b.position.set(0.2, 2.2, 0.1); b.rotation.y = 0.4; g.add(b);
  return g;
}

export function makeLocker() {
  const g = new THREE.Group();
  const body = box(1.3, 3.6, 1.0, std('#4a6a8a', { metalness: 0.5, roughness: 0.5 })); body.position.y = 1.8; g.add(body);
  const door = new THREE.Group(); door.position.set(-0.6, 1.8, 0.51); g.add(door);
  const dm = box(1.2, 3.4, 0.06, std('#5b7fa3', { metalness: 0.5, roughness: 0.45 })); dm.position.x = 0.6; door.add(dm);
  for (let i = 0; i < 4; i++) { const s = box(0.7, 0.05, 0.02, std('#223')); s.position.set(0.6, 1.2 - i * 0.12, 0.04); door.add(s); }
  const h = box(0.08, 0.3, 0.08, std('#ccc', { metalness: 0.8 })); h.position.set(1.05, 0, 0.06); door.add(h);
  g.userData.door = door;
  return g;
}

export function makeButton() {
  const g = new THREE.Group();
  const base = box(1.6, 1.0, 1.6, std('#3a3f44', { metalness: 0.6 })); base.position.y = 0.5; g.add(base);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.3, 20), std('#30d158', { emissive: '#0a5a20' })); btn.position.y = 1.15; g.add(btn);
  g.userData.btn = btn;
  return g;
}

export function makeComputer() {
  const g = new THREE.Group();
  const desk = box(3, 1.2, 1.4, std('#4a3a2a')); desk.position.y = 0.6; g.add(desk);
  const mon = box(2.2, 1.5, 0.2, std('#222')); mon.position.set(0, 2.1, -0.3); g.add(mon);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.3), new THREE.MeshBasicMaterial({ color: '#2aff6a' })); screen.position.set(0, 2.1, -0.19); g.add(screen);
  g.userData.screen = screen;
  return g;
}

export function makeWheel() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.6, 28), std('#ffc928', { emissive: '#2a1a00' }));
  m.position.y = 0.8; m.castShadow = true; g.add(m);
  const cut = new THREE.Mesh(new THREE.CylinderGeometry(2.21, 2.21, 1.61, 28, 1, false, 0, 0.9), std('#f0a820')); cut.position.y = 0.8; g.add(cut);
  return g;
}

export function makePortal(color) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.18, 10, 32), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.45, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; g.add(disc);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 4, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 2; g.add(beam);
  g.userData.ring = ring;
  return g;
}

export function makeHole() {
  const g = new THREE.Group();
  const d = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28), new THREE.MeshBasicMaterial({ color: '#000' }));
  d.rotation.x = -Math.PI / 2; d.position.y = 0.03; g.add(d);
  const rim = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.8, 28), lam('#222')); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.04; g.add(rim);
  return g;
}

export function makeFlag() {
  const g = new THREE.Group();
  const pole = box(0.1, 2.6, 0.1, std('#ddd', { metalness: 0.6 })); pole.position.y = 1.3; g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshLambertMaterial({ color: '#777', side: THREE.DoubleSide }));
  cloth.position.set(0.5, 2.25, 0); g.add(cloth);
  g.userData.cloth = cloth;
  return g;
}

export function makeLampFixture() {
  const g = new THREE.Group();
  const housing = box(2.4, 0.15, 0.6, std('#333'));
  g.add(housing);
  const tube = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.4), new THREE.MeshBasicMaterial({ color: '#fff6d8' }));
  tube.position.y = -0.1; g.add(tube);
  g.userData.tube = tube;
  return g;
}

export function makeKeypadPanel() {
  const g = new THREE.Group();
  const p = box(0.9, 1.3, 0.12, std('#2b2f33', { metalness: 0.5 })); g.add(p);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.25), new THREE.MeshBasicMaterial({ color: '#0f3' })); scr.position.set(0, 0.4, 0.07); g.add(scr);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const b = box(0.15, 0.13, 0.04, std('#9aa')); b.position.set(-0.2 + c * 0.2, 0.1 - r * 0.18, 0.07); g.add(b); }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff3030' })); led.position.set(0.32, 0.56, 0.07); g.add(led);
  g.userData.led = led; g.userData.screen = scr;
  return g;
}

// ------------------------------------------------------------------ Chapter 1 extras
export function makeLadder(h = 7) {
  const g = new THREE.Group();
  const mat = std('#b8bcc2', { metalness: 0.6, roughness: 0.4 });
  for (const x of [-0.7, 0.7]) { const r = box(0.14, h, 0.14, mat); r.position.set(x, h / 2, 0); g.add(r); }
  for (let y = 0.5; y < h; y += 0.55) { const r = box(1.4, 0.08, 0.1, mat); r.position.y = y; g.add(r); }
  // truss look: diagonal braces
  for (let y = 0.5; y < h - 0.6; y += 1.1) { const d = box(0.06, 1.3, 0.06, mat); d.position.set(0, y + 0.55, -0.12); d.rotation.z = 0.9; g.add(d); }
  return g;
}

export function makeTable() {
  const g = new THREE.Group();
  const wood = std('#8a5a32', { roughness: 0.8 });
  const top = box(1.8, 0.14, 1.4, wood); top.position.y = 1.1; g.add(top);
  for (const [x, z] of [[-0.75, -0.55], [0.75, -0.55], [-0.75, 0.55], [0.75, 0.55]]) { const l = box(0.12, 1.05, 0.12, wood); l.position.set(x, 0.53, z); g.add(l); }
  return g;
}

export function makeFloorLamp(color = '#fff3c4') {
  const g = new THREE.Group();
  const base = box(0.6, 0.1, 0.6, std('#222')); base.position.y = 0.05; g.add(base);
  const pole = box(0.08, 2.2, 0.08, std('#333')); pole.position.y = 1.1; g.add(pole);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.6, 16, 1, true), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  shade.position.y = 2.4; g.add(shade);
  g.userData.shade = shade;
  return g;
}

export function makeMouseHole() {
  const g = new THREE.Group();
  const arch = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#050505' }));
  g.add(arch);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.02), new THREE.MeshBasicMaterial({ color: '#050505' }));
  g.add(base);
  return g;
}

export function makeWallButton() {
  const g = new THREE.Group();
  const plate = box(0.9, 0.9, 0.12, std('#3a3f44', { metalness: 0.5 })); g.add(plate);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 18), new THREE.MeshStandardMaterial({ color: '#30d158', emissive: '#0c6a26' }));
  btn.rotation.x = Math.PI / 2; btn.position.z = 0.12; g.add(btn);
  g.userData.btn = btn;
  return g;
}

export function makeReadyCircle() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.55, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.25 }));
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.03; g.add(fill);
  g.userData.ring = ring;
  return g;
}

export function makePedestal() {
  const g = new THREE.Group();
  const col = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.3, 2.2, 20), std('#e8e4d8', { roughness: 0.4 })); col.position.y = 1.1; g.add(col);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 18), new THREE.MeshBasicMaterial({ color: '#ffffff' })); orb.position.y = 3.2; g.add(orb);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 14), new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.25 })); halo.position.y = 3.2; g.add(halo);
  g.userData.orb = orb; g.userData.halo = halo;
  return g;
}

export function makeHeart() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.25); s.bezierCurveTo(0, 0.5, -0.5, 0.5, -0.5, 0.15); s.bezierCurveTo(-0.5, -0.15, 0, -0.3, 0, -0.55);
  s.bezierCurveTo(0, -0.3, 0.5, -0.15, 0.5, 0.15); s.bezierCurveTo(0.5, 0.5, 0, 0.5, 0, 0.25);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }); geo.center();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#ff3355', emissive: '#661020' }));
}

export function makeRedCheese() {
  const m = makeCheese(1.3);
  m.material = new THREE.MeshStandardMaterial({ color: '#e0242c', emissive: '#4a0005', roughness: 0.4 });
  return m;
}

export function makeChapterDoor() {
  const g = new THREE.Group();
  const frame = box(3.2, 5.6, 0.4, std('#ddd')); frame.position.y = 2.8; g.add(frame);
  const light = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.0), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  light.position.set(0, 2.6, 0.22); g.add(light);
  return g;
}

// ------------------------------------------------------------------ Chapter 2/3 extras
export function makeKeyCard(color) {
  const g = new THREE.Group();
  const card = box(1.0, 0.64, 0.05, std(color, { emissive: new THREE.Color(color).multiplyScalar(0.25), roughness: 0.4 }));
  g.add(card);
  const stripe = box(1.0, 0.12, 0.06, std('#222')); stripe.position.y = 0.16; g.add(stripe);
  const chip = box(0.2, 0.16, 0.06, std('#e8c45a', { metalness: 0.7 })); chip.position.set(-0.28, -0.08, 0.01); g.add(chip);
  return g;
}

export function makeLever() {
  const g = new THREE.Group();
  const plate = box(0.8, 1.2, 0.15, std('#3a3f44', { metalness: 0.5 })); g.add(plate);
  const arm = new THREE.Group(); arm.position.z = 0.1; g.add(arm);
  const stick = box(0.12, 0.9, 0.12, std('#bbb', { metalness: 0.7 })); stick.position.y = 0.4; arm.add(stick);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), std('#e8423a')); knob.position.y = 0.85; arm.add(knob);
  arm.rotation.x = -0.6;
  g.userData.arm = arm;
  return g;
}

export function makeToolItem(kind) {
  const g = new THREE.Group();
  if (kind === 'toolbox') { const b = box(0.9, 0.5, 0.45, std('#d23a3a')); g.add(b); const h = box(0.5, 0.08, 0.08, std('#333')); h.position.y = 0.32; g.add(h); }
  else if (kind === 'extinguisher') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 12), std('#e01818')); g.add(c); const n = box(0.3, 0.08, 0.08, std('#222')); n.position.set(0.15, 0.5, 0); g.add(n); }
  else if (kind === 'computerkey') { const k = makeKey('#c9d1d9'); k.scale.setScalar(0.8); g.add(k); const t = box(0.3, 0.3, 0.04, std('#30d158')); t.position.x = -0.55; g.add(t); }
  else { const k = makeKey('#c9d1d9'); g.add(k); }
  return g;
}
