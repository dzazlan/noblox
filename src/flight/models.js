// Sky Islands – world and aircraft models (original, low-poly). Aircraft face -Z.
import * as THREE from 'three';
import { WORLD, ISLANDS, AIRPORTS, terrainHeight, runwayLocal, helipadElev } from './data.js';

const lam = c => new THREE.MeshLambertMaterial({ color: c });
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const box = (w, h, d, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.castShadow = true; b.receiveShadow = true; return b; };
const cyl = (r1, r2, h, m, seg = 16) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); c.castShadow = true; return c; };

// ---------------------------------------------------------------- world
export function buildWorld(scene) {
  // ocean
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(WORLD * 3, WORLD * 3), new THREE.MeshStandardMaterial({ color: '#2a9fd6', roughness: 0.25, metalness: 0.1 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0; scene.add(sea);
  // terrain (vertex coloured: sand, grass, rock)
  const N = 220, geo = new THREE.PlaneGeometry(WORLD, WORLD, N, N); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [];
  const sand = new THREE.Color('#ecd9a0'), grass = new THREE.Color('#5fb04a'), dark = new THREE.Color('#3f8a3a'), rock = new THREE.Color('#8c7a6a'), shallow = new THREE.Color('#47c4d8');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = terrainHeight(x, z);
    pos.setY(i, h);
    let c;
    if (h < -2) c = shallow.clone().lerp(new THREE.Color('#1d6f9e'), Math.min(1, (-h - 2) / 25));
    else if (h < 3.5) c = sand;
    else if (h < 120) c = grass.clone().lerp(dark, Math.min(1, h / 120));
    else c = dark.clone().lerp(rock, Math.min(1, (h - 120) / 300));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  land.receiveShadow = true; scene.add(land);
  // airports
  for (const ap of AIRPORTS) scene.add(buildAirport(ap));
  // palm trees on islands (instanced)
  const trunks = [], leaves = [];
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const is = ISLANDS[Math.floor(rnd() * ISLANDS.length)];
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * is.r * 0.95, x = is.x + Math.cos(a) * d, z = is.z + Math.sin(a) * d;
    const h = terrainHeight(x, z);
    if (h < 2.5 || h > 200 || nearRunway(x, z)) continue;
    trunks.push([x, h, z]); leaves.push([x, h, z]);
  }
  const tGeo = new THREE.CylinderGeometry(0.5, 0.8, 14, 6); tGeo.translate(0, 7, 0);
  const lGeo = new THREE.ConeGeometry(6, 4, 7); lGeo.translate(0, 15, 0);
  const tIm = new THREE.InstancedMesh(tGeo, lam('#8a6a42'), trunks.length), lIm = new THREE.InstancedMesh(lGeo, lam('#2f9a40'), leaves.length);
  const m = new THREE.Matrix4();
  trunks.forEach(([x, h, z], i) => { const sc = 0.8 + ((i * 37) % 10) / 20; m.compose(new THREE.Vector3(x, h, z), new THREE.Quaternion(), new THREE.Vector3(sc, sc, sc)); tIm.setMatrixAt(i, m); lIm.setMatrixAt(i, m); });
  scene.add(tIm, lIm);
  // volcano smoke puff (gentle, always there)
  const vol = ISLANDS.find(i => i.volcano);
  const puff = new THREE.Group(); puff.position.set(vol.x, terrainHeight(vol.x, vol.z) + 20, vol.z);
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(60 + i * 18, 10, 8), new THREE.MeshLambertMaterial({ color: '#e8e8e8', transparent: true, opacity: 0.55 })); s.position.set(Math.sin(i) * 40, 40 + i * 55, Math.cos(i * 1.3) * 40); puff.add(s); }
  scene.add(puff);
  // clouds
  for (let i = 0; i < 40; i++) {
    const g = new THREE.Group(); g.position.set((rnd() - 0.5) * WORLD, 700 + rnd() * 900, (rnd() - 0.5) * WORLD);
    for (let k = 0; k < 5; k++) { const c = new THREE.Mesh(new THREE.SphereGeometry(90 + rnd() * 80, 9, 7), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 })); c.position.set((k - 2) * 110, rnd() * 40, rnd() * 90); c.scale.y = 0.55; g.add(c); }
    scene.add(g);
  }
  return { sea, land, puff };
}
function nearRunway(x, z) {
  for (const ap of AIRPORTS) {
    if (ap.size === 'water') continue;
    if (ap.size === 'heli') { if (Math.hypot(x - ap.x, z - ap.z) < 200) return true; continue; }
    const { along, side } = runwayLocal(ap, x, z);
    if (Math.abs(along) < ap.len / 2 + 350 && Math.abs(side) < ap.wid / 2 + 330) return true;
  }
  return false;
}

function runwayTexture(len, wid, id) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#3b3f46'; x.fillRect(0, 0, 64, 1024);
  x.fillStyle = '#ffffff';
  for (let y = 90; y < 934; y += 46) x.fillRect(30, y, 4, 24);           // centre dashes
  for (let k = 0; k < 6; k++) { x.fillRect(6 + k * 9, 14, 5, 50); x.fillRect(6 + k * 9, 960, 5, 50); }  // threshold bars
  x.fillRect(2, 0, 2, 1024); x.fillRect(60, 0, 2, 1024);                  // edges
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function labelSprite(text, bg = '#16324a') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, 512, 128, 30); x.fill();
  x.fillStyle = '#fff'; x.font = 'bold 56px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true })); s.scale.set(120, 30, 1);
  return s;
}

/** Where aircraft spawn: parked on the apron next to the runway start, pointing at the runway. */
export function spawnPoint(ap) {
  if (ap.size === 'water') return { x: ap.x, z: ap.z + 120, y: 0, hdg: 0, water: true };
  if (ap.size === 'heli') return { x: ap.x, z: ap.z, y: helipadElev(), hdg: 0.6 };
  const fx = -Math.sin(ap.hdg), fz = -Math.cos(ap.hdg), rx = -fz, rz = fx;
  const back = -ap.len / 2 + 60;
  return { x: ap.x + fx * back + rx * 0, z: ap.z + fz * back + rz * 0, y: ap.elev, hdg: ap.hdg, runway: true };
}
export function apronPoint(ap) {
  const fx = -Math.sin(ap.hdg), fz = -Math.cos(ap.hdg), rx = -fz, rz = fx;
  const back = -ap.len / 2 + 160, off = ap.wid / 2 + 110;
  return { x: ap.x + fx * back + rx * off, z: ap.z + fz * back + rz * off, y: ap.elev, hdg: ap.hdg - Math.PI / 2 };
}

function buildAirport(ap) {
  const g = new THREE.Group();
  if (ap.size === 'water') {
    // floating dock and buoys on the lagoon
    const dock = box(140, 2, 18, lam('#b88a5a')); dock.position.set(ap.x, 0.8, ap.z + 40); g.add(dock);
    const hut = box(24, 12, 16, lam('#ffffff')); hut.position.set(ap.x + 60, 7, ap.z + 40); g.add(hut);
    const roof = box(28, 2, 20, lam('#16b8a6')); roof.position.set(ap.x + 60, 14, ap.z + 40); g.add(roof);
    for (let i = 0; i < 10; i++) { const b = cyl(2, 2, 3, lam(i % 2 ? '#ff4b4b' : '#ffffff'), 10); b.position.set(ap.x + (i % 2 ? 30 : -30), 1, ap.z - 80 - i * 90); g.add(b); }
    const l = labelSprite(ap.short, '#0d8f8a'); l.position.set(ap.x + 60, 50, ap.z + 40); g.add(l);
    return g;
  }
  if (ap.size === 'heli') {
    const e = helipadElev();
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 2, 32), lam('#5a5f68')); pad.position.set(ap.x, e - 0.8, ap.z); pad.receiveShadow = true; g.add(pad);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.strokeStyle = '#ffd23f'; x.lineWidth = 14; x.beginPath(); x.arc(128, 128, 110, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#fff'; x.font = 'bold 150px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 128, 136);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const top = new THREE.Mesh(new THREE.CircleGeometry(38, 32), new THREE.MeshLambertMaterial({ map: t })); top.rotation.x = -Math.PI / 2; top.position.set(ap.x, e + 0.25, ap.z); g.add(top);
    const hut = box(20, 10, 14, lam('#ff6b5a')); hut.position.set(ap.x + 70, e + 5, ap.z); g.add(hut);
    const l = labelSprite(ap.short, '#c0503a'); l.position.set(ap.x, e + 60, ap.z); g.add(l);
    return g;
  }
  const fx = -Math.sin(ap.hdg), fz = -Math.cos(ap.hdg), rx = -fz, rz = fx;
  const at = (along, side, y = 0) => new THREE.Vector3(ap.x + fx * along + rx * side, ap.elev + y, ap.z + fz * along + rz * side);
  // runway
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(ap.wid, ap.len), new THREE.MeshLambertMaterial({ map: runwayTexture(ap.len, ap.wid, ap.id) }));
  rw.rotation.x = -Math.PI / 2; rw.rotation.z = ap.hdg; rw.position.copy(at(0, 0, 0.3)); rw.receiveShadow = true; g.add(rw);
  // taxiway + apron
  const tw = new THREE.Mesh(new THREE.PlaneGeometry(20, ap.len * 0.9), lam('#4a4f57')); tw.rotation.x = -Math.PI / 2; tw.rotation.z = ap.hdg; tw.position.copy(at(0, ap.wid / 2 + 70, 0.25)); g.add(tw);
  for (const along of [-ap.len * 0.45, ap.len * 0.45, 0]) { const link = new THREE.Mesh(new THREE.PlaneGeometry(70, 18), lam('#4a4f57')); link.rotation.x = -Math.PI / 2; link.rotation.z = ap.hdg; link.position.copy(at(along, ap.wid / 2 + 35, 0.24)); g.add(link); }
  const apronW = ap.size === 'large' ? 700 : ap.size === 'medium' ? 380 : 180;
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(160, apronW), lam('#6b7079')); apron.rotation.x = -Math.PI / 2; apron.rotation.z = ap.hdg; apron.position.copy(at(-ap.len / 2 + 160 + apronW / 2 - 90, ap.wid / 2 + 160, 0.22)); g.add(apron);
  // terminal + tower + hangar
  const termLen = ap.size === 'large' ? 420 : ap.size === 'medium' ? 200 : 60;
  const term = box(40, ap.size === 'small' ? 8 : 18, termLen, lam('#f2f2f2')); term.position.copy(at(-ap.len / 2 + 160 + termLen / 2, ap.wid / 2 + 270, ap.size === 'small' ? 4 : 9)); term.rotation.y = ap.hdg; g.add(term);
  const glass = box(41, 6, termLen - 10, std('#7fc8ff', { metalness: 0.3, roughness: 0.2 })); glass.position.copy(term.position).setY(term.position.y + 2); glass.rotation.y = ap.hdg; g.add(glass);
  if (ap.tower) {
    const tp = at(-ap.len / 2 + 140, ap.wid / 2 + 230, 0);
    const shaft = cyl(6, 8, 50, lam('#e8e8e8')); shaft.position.copy(tp).setY(ap.elev + 25); g.add(shaft);
    const cab = cyl(12, 10, 9, std('#4aa3ff', { metalness: 0.3, roughness: 0.2 }), 10); cab.position.copy(tp).setY(ap.elev + 54); g.add(cab);
    const capTop = cyl(13, 13, 2, lam('#ffffff'), 10); capTop.position.copy(tp).setY(ap.elev + 59.5); g.add(capTop);
  }
  const hangar = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 70, 16, 1, false, 0, Math.PI), lam('#c9ced6'));
  hangar.rotation.z = Math.PI / 2; hangar.rotation.y = ap.hdg; hangar.position.copy(at(ap.len / 2 - 220, ap.wid / 2 + 190, 0)); g.add(hangar);
  // spawn pad on the apron
  const pad = new THREE.Mesh(new THREE.RingGeometry(14, 18, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f' })); pad.rotation.x = -Math.PI / 2; pad.position.copy(at(-ap.len / 2 + 160, ap.wid / 2 + 110, 0.35)); g.add(pad);
  // lighthouse
  if (ap.lighthouse) {
    const lp = at(ap.len / 2 + 300, -260, 0);
    for (let i = 0; i < 5; i++) { const s = cyl(9 - i, 10 - i, 12, lam(i % 2 ? '#ffffff' : '#ff4b4b')); s.position.set(lp.x, ap.elev + 6 + i * 12, lp.z); g.add(s); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff3a0' })); lamp.position.set(lp.x, ap.elev + 66, lp.z); g.add(lamp);
  }
  // a little town
  if (ap.city) {
    let s2 = 5; const r2 = () => ((s2 = (s2 * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      const p = at(-ap.len / 2 + 200 + r2() * ap.len, -(ap.wid / 2 + 450 + r2() * 700), 0);
      if (terrainHeight(p.x, p.z) < 3) continue;
      const h = 10 + r2() * (i % 7 === 0 ? 90 : 30);
      const b = box(30 + r2() * 30, h, 30 + r2() * 30, lam(['#ffe0b8', '#ffffff', '#cfe8ff', '#ffd0d8', '#d8f5d0'][i % 5])); b.position.set(p.x, terrainHeight(p.x, p.z) + h / 2, p.z); g.add(b);
    }
  }
  const l = labelSprite(ap.short); l.position.copy(at(-ap.len / 2 + 160, ap.wid / 2 + 270, 70)); g.add(l);
  return g;
}

// ---------------------------------------------------------------- aircraft
export function buildAircraft(ac, liv) {
  const g = new THREE.Group(), body = std(liv.body), stripe = std(liv.stripe), tail = std(liv.tail);
  const dark = std('#2b2f36'), glass = std('#20384f', { metalness: 0.4, roughness: 0.15 }), metal = std('#c7ccd4', { metalness: 0.5, roughness: 0.35 });
  const S = ac.size;
  const gear = new THREE.Group(); g.add(gear);
  const props = [];
  const wheel = (x, y, z, r = 0.35 * Math.sqrt(S)) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.7, 12), dark); w.rotation.z = Math.PI / 2; w.position.set(x, y, z); w.castShadow = true; gear.add(w); const st = box(0.12, -y, 0.12, metal); st.position.set(x, y / 2, z); gear.add(st); };
  const fuselage = (len, r, y = 0) => {
    const f = cyl(r, r, len, body, 18); f.rotation.x = Math.PI / 2; f.position.y = y; g.add(f);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), body); nose.scale.z = 1.6; nose.position.set(0, y, -len / 2); nose.castShadow = true; g.add(nose);
    const tailc = new THREE.Mesh(new THREE.ConeGeometry(r, len * 0.28, 18), body); tailc.rotation.x = -Math.PI / 2; tailc.position.set(0, y + r * 0.25, len / 2 + len * 0.14); tailc.castShadow = true; g.add(tailc);
    const st = cyl(r * 1.01, r * 1.01, len * 0.95, stripe, 18); st.rotation.x = Math.PI / 2; st.position.y = y; st.scale.set(1, 1, 1); st.geometry = new THREE.CylinderGeometry(r * 1.01, r * 1.01, len * 0.95, 18, 1, true, Math.PI * 0.38, Math.PI * 0.24); g.add(st);
    const cock = new THREE.Mesh(new THREE.SphereGeometry(r * 0.75, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), glass); cock.position.set(0, y + r * 0.35, -len / 2 + r * 0.2); cock.scale.z = 1.3; g.add(cock);
  };
  const wing = (span, chord, y, z, thick = 0.25, sweep = 0) => { const w = box(span, thick, chord, body); w.position.set(0, y, z); g.add(w); if (sweep) { /* swept look via rotated halves */ w.visible = false; for (const s of [-1, 1]) { const h = box(span / 2, thick, chord, body); h.position.set(s * span / 4, y, z + span * 0.1 * sweep); h.rotation.y = -s * 0.32 * sweep; g.add(h); } } const tip = box(0.3, thick * 1.2, chord * 0.6, tail); for (const s of [-1, 1]) { const t = tip.clone(); t.position.set(s * span / 2, y, z); g.add(t); } };
  const fin = (h, chord, z, y) => { const f = box(0.25 * Math.sqrt(S), h, chord, tail); f.position.set(0, y + h / 2, z); f.rotation.x = 0.25; g.add(f); };
  const tailplane = (span, chord, z, y) => { const t = box(span, 0.18 * Math.sqrt(S), chord, body); t.position.set(0, y, z); g.add(t); };
  const prop = (x, y, z, r) => { const p = new THREE.Group(); p.position.set(x, y, z); for (let i = 0; i < 3; i++) { const b = box(0.15, r, 0.05, dark); b.position.y = 0; b.rotation.z = i * Math.PI * 2 / 3; b.geometry.translate(0, r / 2, 0); p.add(b); } const hub = new THREE.Mesh(new THREE.ConeGeometry(r * 0.15, r * 0.3, 10), stripe); hub.rotation.x = -Math.PI / 2; p.add(hub); g.add(p); props.push(p); return p; };
  const engine = (x, y, z, r, len) => { const e = cyl(r, r * 0.85, len, metal, 14); e.rotation.x = Math.PI / 2; e.position.set(x, y, z); g.add(e); const ring = cyl(r * 1.05, r * 1.05, len * 0.2, stripe, 14); ring.rotation.x = Math.PI / 2; ring.position.set(x, y, z - len * 0.42); g.add(ring); };

  if (ac.shape === 'highwing' || ac.shape === 'float') {
    const L = ac.shape === 'float' ? 12 : 7.5, R = ac.shape === 'float' ? 0.95 : 0.7;
    fuselage(L, R, 0);
    wing(L * 1.45, 1.6 * Math.sqrt(S), R * 0.95, -L * 0.12);
    fin(2.2 * Math.sqrt(S), 1.4, L / 2 + 0.8, R * 0.3); tailplane(3.6 * Math.sqrt(S), 1, L / 2 + 1.1, R * 0.35);
    if (ac.shape === 'float') { prop(-2.4, R * 0.7, -L * 0.18 - 1.4, 1.5); prop(2.4, R * 0.7, -L * 0.18 - 1.4, 1.5); engine(-2.4, R * 0.7, -L * 0.18, 0.4, 2); engine(2.4, R * 0.7, -L * 0.18, 0.4, 2);
      for (const s of [-1.5, 1.5]) { const fl = cyl(0.45, 0.45, L * 0.8, std('#e8eaee'), 12); fl.rotation.x = Math.PI / 2; fl.position.set(s, -1.4, -0.4); g.add(fl); const strut = box(0.1, 1.1, 0.1, metal); strut.position.set(s, -0.8, -0.4); g.add(strut); }
    } else { prop(0, 0, -L / 2 - 1.3, 1.1); wheel(-1, -1.2, -0.4); wheel(1, -1.2, -0.4); wheel(0, -1.2, -L / 2 + 0.6, 0.25); }
  } else if (ac.shape === 'jet2' || ac.shape === 'jet4') {
    const big = ac.shape === 'jet4', L = big ? 64 : 37, R = big ? 3.3 : 2;
    fuselage(L, R, 0);
    wing(L * 0.95, big ? 9 : 5.5, -R * 0.45, -L * 0.02, big ? 0.7 : 0.45, 1);
    fin(big ? 11 : 7, big ? 9 : 6, L / 2 + L * 0.1, R * 0.3); tailplane(big ? 22 : 13, big ? 5 : 3.2, L / 2 + L * 0.12, R * 0.35);
    const ex = big ? [-L * 0.22, -L * 0.36, L * 0.22, L * 0.36] : [-L * 0.17, L * 0.17];
    for (const x of ex) engine(x, -R * 0.95, -L * 0.07 + Math.abs(x) * 0.15, big ? 1.4 : 1.1, big ? 5 : 3.8);
    wheel(0, -R - 1.2, -L * 0.38, 0.5); for (const x of [-2.5 * S / 3, 2.5 * S / 3]) { wheel(x, -R - 1.2, L * 0.05, 0.7); wheel(x, -R - 1.2, L * 0.05 + 1.6, 0.7); }
  } else if (ac.shape === 'cargo') {
    const L = 30, R = 2.4;
    fuselage(L, R, 0);
    wing(L * 1.25, 5, R * 0.95, -L * 0.08, 0.5);
    for (const x of [-6, -11, 6, 11]) { engine(x, R * 0.7, -L * 0.14, 0.8, 4); prop(x, R * 0.7, -L * 0.14 - 2.4, 2.4); }
    fin(8, 6, L / 2 + 3, R * 0.4); tailplane(13, 3.5, L / 2 + 4, R * 1.1 + 6);
    wheel(0, -R - 0.9, -L * 0.38, 0.5); for (const x of [-2.4, 2.4]) { wheel(x, -R - 0.9, 0.5, 0.7); wheel(x, -R - 0.9, 2.2, 0.7); }
  } else if (ac.shape === 'biplane') {
    fuselage(6, 0.6, 0);
    wing(8, 1.3, 1.3, -0.6, 0.15); wing(8, 1.3, -0.5, -0.4, 0.15);
    for (const x of [-3, 3]) { const st = box(0.08, 1.8, 0.08, metal); st.position.set(x, 0.4, -0.5); g.add(st); }
    fin(1.4, 1, 3.6, 0.2); tailplane(2.8, 0.8, 3.8, 0.2);
    prop(0, 0, -3.9, 1); wheel(-0.8, -1.2, -0.8, 0.32); wheel(0.8, -1.2, -0.8, 0.32);
  } else if (ac.shape === 'heli') {
    const cab = new THREE.Mesh(new THREE.SphereGeometry(1.6, 18, 14), body); cab.scale.set(1, 0.95, 1.5); cab.castShadow = true; g.add(cab);
    const win = new THREE.Mesh(new THREE.SphereGeometry(1.45, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), glass); win.rotation.x = -Math.PI / 2.4; win.position.set(0, 0.2, -1.2); g.add(win);
    const boom = cyl(0.35, 0.18, 7, body, 10); boom.rotation.x = Math.PI / 2; boom.position.set(0, 0.4, 4.6); g.add(boom);
    const st = cyl(0.37, 0.37, 2.5, stripe, 10); st.rotation.x = Math.PI / 2; st.position.set(0, 0.4, 2.6); g.add(st);
    fin(1.6, 0.9, 7.8, 0.4);
    const rotor = new THREE.Group(); rotor.position.set(0, 2.1, 0); for (let i = 0; i < 4; i++) { const b = box(0.35, 0.06, 11, dark); b.rotation.y = i * Math.PI / 2; rotor.add(b); } g.add(rotor); props.push(rotor); rotor.userData.heli = true;
    const trot = new THREE.Group(); trot.position.set(0.3, 1, 8.1); for (let i = 0; i < 2; i++) { const b = box(0.06, 2.2, 0.18, dark); b.rotation.x = i * Math.PI / 2; trot.add(b); } g.add(trot); props.push(trot); trot.userData.tail = true;
    for (const x of [-1.1, 1.1]) { const sk = box(0.15, 0.15, 4.2, metal); sk.position.set(x, -1.4, 0); g.add(sk); const leg = box(0.1, 0.6, 0.1, metal); leg.position.set(x, -1.1, -0.8); g.add(leg); const leg2 = leg.clone(); leg2.position.z = 0.8; g.add(leg2); }
  }
  g.userData = { gear, props };
  return g;
}
