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
export function makeMouse(color = '#5f8a4a') {
  const g = new THREE.Group();
  const fur = std(color, { roughness: 0.95 });
  const belly = std(new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.25), { roughness: 0.95 });
  const pink = std('#e7909a', { roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), fur); body.scale.set(1.7, 1.9, 1.6); body.position.y = 2.0; body.castShadow = true; g.add(body);
  const bel = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), belly); bel.scale.set(1.2, 1.4, 0.8); bel.position.set(0, 1.8, 0.95); g.add(bel);
  const headG = new THREE.Group(); headG.position.set(0, 4.1, 0.6); g.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), fur); head.scale.set(1.15, 1.0, 1.2); head.castShadow = true; headG.add(head);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.3, 16), fur); snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.25, 1.35); headG.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), std('#d8262b', { emissive: '#400000' })); nose.position.set(0, -0.25, 2.0); headG.add(nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 20), fur); ear.rotation.x = Math.PI / 2; ear.position.set(s * 0.95, 0.95, -0.1); headG.add(ear);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.13, 20), pink); inner.rotation.x = Math.PI / 2; inner.position.set(s * 0.95, 0.95, -0.03); headG.add(inner);
    // friendly cartoon eyes: white, big pupil, shiny highlight
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), std('#ffffff', { roughness: 0.3 })); white.scale.z = 0.6; white.position.set(s * 0.42, 0.28, 0.9); headG.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), std('#1a1a1a', { roughness: 0.2 })); pupil.position.set(s * 0.42, 0.26, 1.08); headG.add(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' })); shine.position.set(s * 0.42 + 0.07, 0.34, 1.25); headG.add(shine);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), std('#ff9db0', { roughness: 0.9 })); cheek.scale.set(1, 0.6, 0.4); cheek.position.set(s * 0.72, -0.25, 0.85); headG.add(cheek);
    const glow = new THREE.Object3D(); g.userData['glow' + s] = glow;
    const tooth = box(0.16, 0.22, 0.06, std('#fffbe8')); tooth.position.set(s * 0.09, -0.6, 1.5); headG.add(tooth);
    for (let w = 0; w < 3; w++) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.4), std('#222')); wh.rotation.z = Math.PI / 2 + (w - 1) * 0.18 * s; wh.position.set(s * 0.8, -0.25 - w * 0.08, 1.6); headG.add(wh);
    }
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 16, Math.PI), std('#3a1a1a'));
  smile.rotation.z = Math.PI; smile.position.set(0, -0.42, 1.58); headG.add(smile);
  // "!" bubble shown while it chases
  const bang = new THREE.Group();
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' })); bang.add(bubble);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), new THREE.MeshBasicMaterial({ color: '#ff8a00' })); bar.position.set(0, 0.08, 0.5); bang.add(bar);
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: '#ff8a00' })); dot.position.set(0, -0.28, 0.5); bang.add(dot);
  bang.position.set(0, 2.1, 0); bang.visible = false; headG.add(bang);
  g.userData.bang = bang;
  const feet = [];
  for (const [x, z] of [[-0.9, 0.9], [0.9, 0.9], [-1.0, -0.6], [1.0, -0.6]]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), pink); f.scale.set(1, 0.6, 1.4); f.position.set(x, 0.25, z); f.castShadow = true; g.add(f); feet.push(f);
  }
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), pink); arm.scale.set(1, 1.6, 1); arm.position.set(s * 0.7, 2.6, 1.5); g.add(arm);
  }
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.6, -1.4), new THREE.Vector3(0, 0.3, -2.6), new THREE.Vector3(0.6, 0.5, -3.6), new THREE.Vector3(1.2, 1.4, -4.2)]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.14, 6), pink); g.add(tail);
  g.userData.head = headG; g.userData.feet = feet; g.userData.body = body; g.userData.tail = tail;
  g.scale.setScalar(0.95);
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
