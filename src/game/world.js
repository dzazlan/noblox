// Builds the 3D level from tile data and answers collision queries.
import * as THREE from 'three';
import { TILE, WALL_H, PLATFORM_H, DOOR_KEYS, KEY_COLORS, FLAG_DOORS } from './levels.js';
import { tileAt, inZone, pitGroupId, pitGroupTiles } from './rules.js';
import * as M from '../engine/models.js';
import { clueTexture, textTexture, crackTexture, carpetTexture } from '../engine/textures.js';

const DOORISH = 'RGBYUKEXQHWADLCZgONwhkmqjf';
const EVENT_DOOR_COLORS = { D: '#9a4be8', L: '#4a5057', C: '#c0262b', Z: '#151515', Q: '#f4efe0', k: '#59606a', m: '#6a737d', q: '#6a737d' };
const isWallChar = c => c === '#';

export class World {
  constructor(lvl, T, state) {
    this.lvl = lvl; this.T = T; this.state = state;
    this.W = lvl.map[0].length; this.H = lvl.map.length;
    this.group = new THREE.Group();
    this.boxCache = new Map();
    this.propBoxes = new Map(); // "x,z" -> [box]
    this.doors = new Map();     // "x,z" -> door record
    this.planks = new Map();    // pit group id -> mesh
    this.lampSpots = [];
    this.animated = [];
    this.mats = {
      cheese: { wall: new THREE.MeshLambertMaterial({ map: T.cheeseWall }), floor: new THREE.MeshLambertMaterial({ map: T.cheeseFloor }) },
      green: { wall: new THREE.MeshLambertMaterial({ map: T.greenWall }), floor: new THREE.MeshLambertMaterial({ map: T.greenFloor }) },
      factory: { wall: new THREE.MeshLambertMaterial({ map: T.factoryWall }), floor: new THREE.MeshLambertMaterial({ map: T.factoryFloor }) },
      wood: { wall: new THREE.MeshLambertMaterial({ map: T.wood, color: '#d9a066' }), floor: new THREE.MeshLambertMaterial({ map: T.wood, color: '#b07a44' }) },
      carpet: { wall: new THREE.MeshLambertMaterial({ map: T.factoryWall, color: '#d8c8c8' }), floor: new THREE.MeshLambertMaterial({ map: carpetTexture() }) },
    };
    this.ceilMat = new THREE.MeshLambertMaterial({ map: T.ceiling });
    this.pitMat = new THREE.MeshLambertMaterial({ color: '#0a0a0a' });
    this.gooMat = new THREE.MeshLambertMaterial({ map: T.goo, emissive: '#5a3000' });
    this.build();
  }

  t(x, z) { return tileAt(this.lvl, x, z); }
  space(x, z) { return inZone(this.lvl, x, z, 'space'); }
  styleAt(x, z) {
    for (const s of this.lvl.styles || []) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return s.style;
    return this.lvl.theme;
  }
  center(x, z) { return new THREE.Vector3((x + 0.5) * TILE, 0, (z + 0.5) * TILE); }
  tileOf(px, pz) { return [Math.floor(px / TILE), Math.floor(pz / TILE)]; }

  // ------------------------------------------------------------ geometry
  build() {
    const buckets = new Map();
    const bucket = (mat) => { if (!buckets.has(mat)) buckets.set(mat, { p: [], n: [], u: [] }); return buckets.get(mat); };
    // quad from 4 corners (counter-clockwise seen from the front)
    const quad = (mat, a, b, c, d, n, uw, vh, u0 = 0, v0 = 0) => {
      const B = bucket(mat);
      for (const v of [a, b, c, a, c, d]) B.p.push(...v);
      for (let i = 0; i < 6; i++) B.n.push(...n);
      const uv = [[u0, v0], [u0 + uw, v0], [u0 + uw, v0 + vh], [u0, v0 + vh]];
      for (const k of [0, 1, 2, 0, 2, 3]) B.u.push(...uv[k]);
    };
    const S = TILE;
    for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) {
      const c = this.t(x, z);
      const x0 = x * S, x1 = x0 + S, z0 = z * S, z1 = z0 + S;
      if (isWallChar(c)) {
        if (this.space(x, z)) continue;
        // faces towards open neighbours
        const faces = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (const [dx, dz] of faces) {
          const nc = this.t(x + dx, z + dz);
          if (isWallChar(nc) && !this.space(x + dx, z + dz)) continue;
          if (isWallChar(nc) && this.space(x + dx, z + dz)) continue;
          const mat = this.mats[this.styleAt(x + dx, z + dz)].wall;
          const yb = (nc === 'P' || nc === 'p' || nc === '~' || '123'.includes(nc)) ? -10 : 0;
          const vh = (WALL_H - yb) / WALL_H, v0 = yb / WALL_H;
          if (dz === -1) quad(mat, [x1, yb, z0], [x0, yb, z0], [x0, WALL_H, z0], [x1, WALL_H, z0], [0, 0, -1], 1, vh, 0, v0);
          if (dz === 1) quad(mat, [x0, yb, z1], [x1, yb, z1], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, 0, 1], 1, vh, 0, v0);
          if (dx === -1) quad(mat, [x0, yb, z0], [x0, yb, z1], [x0, WALL_H, z1], [x0, WALL_H, z0], [-1, 0, 0], 1, vh, 0, v0);
          if (dx === 1) quad(mat, [x1, yb, z1], [x1, yb, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [1, 0, 0], 1, vh, 0, v0);
        }
        continue;
      }
      const sp = this.space(x, z);
      const style = this.mats[this.styleAt(x, z)];
      if (c === 'o') {
        const m = new THREE.Mesh(new THREE.BoxGeometry(S * 0.96, 1.4, S * 0.96), new THREE.MeshLambertMaterial({ map: this.T.cheeseFloor, color: '#ffe08a' }));
        m.position.set(x0 + S / 2, -0.7, z0 + S / 2); m.receiveShadow = true; this.group.add(m);
        continue;
      }
      if (c === 'P' || c === 'p') {
        quad(this.pitMat, [x0, -10, z1], [x1, -10, z1], [x1, -10, z0], [x0, -10, z0], [0, 1, 0], 1, 1);
        for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          const nc = this.t(x + dx, z + dz);
          if (nc === 'P' || nc === 'p' || isWallChar(nc)) continue;
          if (dz === -1) quad(this.pitMat, [x0, -10, z0], [x1, -10, z0], [x1, 0, z0], [x0, 0, z0], [0, 0, 1], 1, 1);
          if (dz === 1) quad(this.pitMat, [x1, -10, z1], [x0, -10, z1], [x0, 0, z1], [x1, 0, z1], [0, 0, -1], 1, 1);
          if (dx === -1) quad(this.pitMat, [x0, -10, z1], [x0, -10, z0], [x0, 0, z0], [x0, 0, z1], [1, 0, 0], 1, 1);
          if (dx === 1) quad(this.pitMat, [x1, -10, z0], [x1, -10, z1], [x1, 0, z1], [x1, 0, z0], [-1, 0, 0], 1, 1);
        }
      } else if (c === '~' || '123'.includes(c)) {
        quad(this.gooMat, [x0, -0.5, z1], [x1, -0.5, z1], [x1, -0.5, z0], [x0, -0.5, z0], [0, 1, 0], 1, 1);
        if ('123'.includes(c)) {
          const h = PLATFORM_H[c] + 3;
          const m = new THREE.Mesh(new THREE.BoxGeometry(2.8, h, 2.8), [style.wall, style.wall, this.mats.cheese.floor, style.wall, style.wall, style.wall]);
          m.position.set(x0 + S / 2, PLATFORM_H[c] - h / 2, z0 + S / 2); m.castShadow = m.receiveShadow = true; this.group.add(m);
        }
      } else {
        quad(style.floor, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], 1, 1);
      }
      if (!sp) quad(this.ceilMat, [x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0], 1, 1);
      if (c === 'v') {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(S, WALL_H - 3.0, S), new THREE.MeshLambertMaterial({ map: this.T.metal, color: '#777' }));
        vent.position.set(x0 + S / 2, 3.0 + (WALL_H - 3.0) / 2, z0 + S / 2); this.group.add(vent);
      }
      if (DOORISH.includes(c)) this.makeDoor(x, z, c);
    }
    for (const [mat, B] of buckets) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true; mesh.castShadow = mat !== this.ceilMat;
      if (mat === this.ceilMat) { mesh.castShadow = false; mesh.userData.ceiling = true; }
      this.group.add(mesh);
      if (mat !== this.ceilMat) (this.solidMeshes ||= []).push(mesh);
    }
    // planks already placed (resumed games)
    for (const f of this.state.flags) if (f.startsWith('plank:')) this.placePlank(f.slice(6), true);
  }

  doorAxisX(x, z) { // true if the door spans along X (walls left & right)
    return isWallChar(this.t(x - 1, z)) && isWallChar(this.t(x + 1, z));
  }

  makeDoor(x, z, c) {
    const k = `${x},${z}`;
    const g = new THREE.Group();
    const c0 = this.center(x, z); g.position.copy(c0);
    if (!this.doorAxisX(x, z)) g.rotation.y = Math.PI / 2;
    const style = this.mats[this.styleAt(x, z)];
    const S = TILE;
    let mesh;
    if (DOOR_KEYS[c] || EVENT_DOOR_COLORS[c]) {
      const col = EVENT_DOOR_COLORS[c] || KEY_COLORS[DOOR_KEYS[c]];
      mesh = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(S, WALL_H, 0.6), new THREE.MeshStandardMaterial({ color: '#3b4046', metalness: 0.6, roughness: 0.45 }));
      slab.position.y = WALL_H / 2; slab.castShadow = true; mesh.add(slab);
      for (const s of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(S * 0.8, 4.6, 0.05), new THREE.MeshStandardMaterial({ color: col, emissive: new THREE.Color(col).multiplyScalar(0.18), roughness: 0.5 }));
        panel.position.set(0, 2.9, s * 0.33); mesh.add(panel);
        const lock = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.1), new THREE.MeshStandardMaterial({ color: '#222' })); lock.position.set(1.2, 2.6, s * 0.37); mesh.add(lock);
        if (DOOR_KEYS[c]) { const kk = M.makeKey(col); kk.scale.setScalar(0.9); kk.position.set(0, 5.6, s * 0.37); if (s < 0) kk.rotation.y = Math.PI; mesh.add(kk); }
        if (c === 'Z') { const q = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: textTexture(['???'], { w: 256, h: 128, bg: '#151515', fg: '#ff3b3b', font: 'bold 70px sans-serif' }) })); q.position.set(0, 4.8, s * 0.4); if (s < 0) q.rotation.y = Math.PI; mesh.add(q); }
        if (c === 'D') { const q = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), new THREE.MeshBasicMaterial({ map: textTexture(['BUTTON', 'DOOR'], { w: 256, h: 128, bg: '#3a1a5a', fg: '#e9d4ff', font: 'bold 34px sans-serif' }) })); q.position.set(0, 5.6, s * 0.4); if (s < 0) q.rotation.y = Math.PI; mesh.add(q); }
      }
    } else if (c === 'K') {
      mesh = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(S, WALL_H, 0.7), new THREE.MeshStandardMaterial({ map: this.T.metal, color: '#9aa', metalness: 0.7, roughness: 0.4 }));
      slab.position.y = WALL_H / 2; slab.castShadow = true; mesh.add(slab);
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(S, 0.2, 0.8), new THREE.MeshStandardMaterial({ color: '#555' })); b.position.y = 1 + i * 1.6; mesh.add(b); }
      for (const s of [-1, 1]) { const kp = M.makeKeypadPanel(); kp.position.set(1.3, 2.8, s * 0.42); if (s < 0) kp.rotation.y = Math.PI; mesh.add(kp); (g.userData.pads ||= []).push(kp); }
    } else if (c === 'w') {
      mesh = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.BoxGeometry(S, WALL_H, 0.15), new THREE.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, depthWrite: false }));
      glass.position.y = WALL_H / 2; mesh.add(glass);
      const fr = new THREE.MeshStandardMaterial({ color: '#555' });
      for (const y of [0.1, WALL_H - 0.1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(S, 0.2, 0.3), fr); b.position.y = y; mesh.add(b); }
    } else if (c === 'h') {
      mesh = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(S, WALL_H, S * 0.96), style.wall); slab.position.y = WALL_H / 2; mesh.add(slab);
    } else if (c === 'j') {
      mesh = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(S, WALL_H, 0.5), new THREE.MeshStandardMaterial({ color: '#3a3f44' })); slab.position.y = WALL_H / 2; mesh.add(slab);
      g.userData.glow = true;
    } else if (c === 'f') {
      mesh = new THREE.Group();
      for (let i = 0; i < 7; i++) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.5 + (i % 3) * 0.15, 1.6 + (i % 2) * 0.8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff8a1f' : '#ffd23f', transparent: true, opacity: 0.9 }));
        fl.position.set(-1.5 + i * 0.5, 0.9, (i % 3 - 1) * 0.6); mesh.add(fl);
      }
      const glow = new THREE.PointLight('#ff7a1a', 18, 10, 1.4); glow.position.y = 1.5; mesh.add(glow);
      g.userData.fire = mesh;
    } else if (c === 'E' || c === 'g') {
      mesh = new THREE.Group();
      const barMat = new THREE.MeshStandardMaterial({ color: c === 'g' ? '#7a8088' : '#c9a227', metalness: 0.8, roughness: 0.3 });
      for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, WALL_H), barMat); b.position.set(-S / 2 + 0.25 + i * 0.44, WALL_H / 2, 0); b.castShadow = true; mesh.add(b); }
      for (const y of [0.4, 3.5, 6.6]) { const r = new THREE.Mesh(new THREE.BoxGeometry(S, 0.25, 0.25), barMat); r.position.y = y; mesh.add(r); }
      if (c === 'E') {
      const signTex = textTexture(['EXIT', '0/0'], { w: 256, h: 128, bg: '#102010', fg: '#7dff8a', font: 'bold 44px monospace' });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }));
      sign.position.set(0, 5.2, 0.3); g.add(sign); g.userData.sign = sign;
      }
    } else if (c === 'X') {
      mesh = new THREE.Group();
      const wm = new THREE.MeshLambertMaterial({ map: this.T.wood });
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(S + 0.2, 0.9, 0.35), wm); p.position.set(0, 0.6 + i * 1.12, (i % 2) * 0.15); p.rotation.z = (i % 3 - 1) * 0.06; p.castShadow = true; mesh.add(p); }
      const top = new THREE.Mesh(new THREE.BoxGeometry(S, 0.4, 0.4), wm); top.position.y = WALL_H - 0.2; mesh.add(top);
    } else if (c === 'H') {
      mesh = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(S, WALL_H, S * 0.96), style.wall);
      panel.position.y = WALL_H / 2; mesh.add(panel);
      const crackMat = new THREE.MeshBasicMaterial({ map: crackTexture(), transparent: true, depthWrite: false });
      for (const s of [-1, 1]) {
        const cr = new THREE.Mesh(new THREE.PlaneGeometry(S, WALL_H), crackMat);
        cr.position.set(0, WALL_H / 2, s * (S * 0.48 + 0.02)); if (s < 0) cr.rotation.y = Math.PI; mesh.add(cr);
      }
    }
    g.add(mesh);
    this.group.add(g);
    const rec = { x, z, c, g, mesh, open: this.state.opened.has(k), anim: 0 };
    this.doors.set(k, rec);
    if (rec.open) this.applyOpen(rec, true);
  }

  applyOpen(rec, instant = false) {
    rec.open = true;
    this.boxCache.clear();
    if (instant) { rec.mesh.visible = false; if (rec.g.userData.sign) rec.g.userData.sign.visible = false; return; }
    rec.anim = 0.0001;
    this.animated.push(rec);
  }

  closeDoor(rec) {
    rec.open = false;
    this.animated = this.animated.filter(a => a !== rec);
    rec.mesh.visible = true; rec.mesh.position.y = 0;
    this.boxCache.clear();
  }

  updateGateSign(cheese, need, extra) {
    for (const rec of this.doors.values()) {
      if (rec.c !== 'E' || rec.open) continue;
      const sign = rec.g.userData.sign;
      const key = `${cheese}/${need}${extra}`;
      if (sign.userData.key === key) continue;
      sign.userData.key = key;
      sign.material.map.dispose();
      sign.material.map = textTexture(['EXIT', `🧀 ${cheese}/${need}${extra}`], { w: 256, h: 128, bg: '#102010', fg: cheese >= need ? '#7dff8a' : '#ffcc33', font: 'bold 38px sans-serif' });
      sign.material.needsUpdate = true;
    }
  }

  placePlank(groupId, instant = false) {
    if (this.planks.has(groupId)) return;
    const tiles = pitGroupTiles(this.lvl, groupId);
    const xs = tiles.map(t => t[0]), zs = tiles.map(t => t[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const alongX = (maxX - minX) >= (maxZ - minZ);
    const len = ((alongX ? maxX - minX : maxZ - minZ) + 1) * TILE + 1.2;
    const across = ((alongX ? maxZ - minZ : maxX - minX) + 1) * TILE;
    const half = Math.max(1.1, across / 2 - 0.4);
    const m = M.makePlank(this.T, len);
    m.scale.set(1, 1, half * 2 / 0.6);
    m.position.set((minX + maxX + 1) / 2 * TILE, -0.08, (minZ + maxZ + 1) / 2 * TILE);
    if (!alongX) m.rotation.y = Math.PI / 2;
    m.userData.box = alongX
      ? { minX: minX * TILE - 0.6, maxX: (maxX + 1) * TILE + 0.6, minZ: (minZ + maxZ + 1) / 2 * TILE - half, maxZ: (minZ + maxZ + 1) / 2 * TILE + half }
      : { minZ: minZ * TILE - 0.6, maxZ: (maxZ + 1) * TILE + 0.6, minX: (minX + maxX + 1) / 2 * TILE - half, maxX: (minX + maxX + 1) / 2 * TILE + half };
    this.group.add(m);
    this.planks.set(groupId, m);
    this.boxCache.clear();
    if (!instant) { m.position.y = 3; m.userData.drop = true; this.animated.push({ plank: m }); }
  }

  addPropBox(x, z, box) {
    const [tx, tz] = this.tileOf((box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2);
    const k = `${tx},${tz}`;
    if (!this.propBoxes.has(k)) this.propBoxes.set(k, []);
    this.propBoxes.get(k).push(box);
    this.boxCache.clear();
  }

  /** Solid boxes for one tile: {minX,maxX,minY,maxY,minZ,maxZ,kind} */
  boxesAt(x, z) {
    const key = `${x},${z}`;
    if (this.boxCache.has(key)) return this.boxCache.get(key);
    const out = [];
    const c = this.t(x, z);
    const x0 = x * TILE, z0 = z * TILE, x1 = x0 + TILE, z1 = z0 + TILE;
    const full = (minY, maxY, kind = 'solid') => out.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, minY, maxY, kind });
    const sp = this.space(x, z);
    const door = this.doors.get(key);
    if (c === '#') { if (!sp) full(-30, WALL_H + 30); }
    else if (door && !door.open) full(-30, WALL_H + 30);
    else {
      if (c === 'p') { /* open gap: jump over it */ }
      else if (c === 'P') {
        const gid = pitGroupId(this.lvl, x, z); const pl = this.planks.get(gid);
        if (pl) { const b = pl.userData.box; out.push({ minX: Math.max(b.minX, x0), maxX: Math.min(b.maxX, x1), minZ: Math.max(b.minZ, z0), maxZ: Math.min(b.maxZ, z1), minY: -1, maxY: 0, kind: 'floor' }); }
      } else if (c === '~') full(-3, -0.5, 'goo');
      else if ('123'.includes(c)) {
        full(-3, -0.5, 'goo');
        out.push({ minX: x0 + 0.6, maxX: x1 - 0.6, minZ: z0 + 0.6, maxZ: z1 - 0.6, minY: -3, maxY: PLATFORM_H[c], kind: 'floor' });
      } else if (c === 'o') { out.push({ minX: x0 + 0.08, maxX: x1 - 0.08, minZ: z0 + 0.08, maxZ: z1 - 0.08, minY: -1.4, maxY: 0, kind: 'floor' }); }
      else full(-2, 0, 'floor');
      if (c === 'v') full(3.0, WALL_H + 30);
      if (!sp) full(WALL_H, WALL_H + 30);
    }
    for (const b of this.propBoxes.get(key) || []) out.push(b);
    this.boxCache.set(key, out);
    return out;
  }

  /** Is a world point inside something solid? (camera collision) */
  pointSolid(px, py, pz) {
    const [x, z] = this.tileOf(px, pz);
    for (const b of this.boxesAt(x, z)) {
      if (b.kind === 'goo') continue;
      if (px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && py > b.minY && py < b.maxY) return true;
    }
    return false;
  }

  /** Line of sight between two points (walls & closed doors block). */
  lineClear(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.ceil(d / 0.8);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const [x, z] = this.tileOf(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      const c = this.t(x, z);
      if (c === '#' && !this.space(x, z)) return false;
      const door = this.doors.get(`${x},${z}`);
      if (door && !door.open) return false;
    }
    return true;
  }

  update(dt, time) {
    for (let i = this.animated.length - 1; i >= 0; i--) {
      const a = this.animated[i];
      if (a.plank) {
        a.plank.position.y = Math.max(-0.08, a.plank.position.y - dt * 12);
        if (a.plank.position.y <= -0.08) this.animated.splice(i, 1);
        continue;
      }
      a.anim += dt;
      if (a.c === 'X') {
        a.mesh.children.forEach((p, j) => { p.position.y -= dt * (6 + j); p.rotation.x += dt * (j % 2 ? 3 : -3); p.position.z += dt * (j % 2 ? 2 : -2); });
        if (a.anim > 0.8) { a.mesh.visible = false; this.animated.splice(i, 1); }
      } else if (a.c === 'H') {
        a.mesh.position.z = -Math.min(1, a.anim / 1.2) * TILE * 0.9;
        a.mesh.position.y = -Math.max(0, a.anim - 0.8) * 6;
        if (a.anim > 2) { a.mesh.visible = false; this.animated.splice(i, 1); }
      } else {
        a.mesh.position.y = Math.min(1, a.anim / 1.1) * (WALL_H - 0.2);
        if (a.g.userData.sign) a.g.userData.sign.visible = false;
        if (a.anim > 1.2) { a.mesh.visible = false; this.animated.splice(i, 1); }
      }
    }
    this.gooMat.map.offset.set(Math.sin(time * 0.3) * 0.05, time * 0.03);
  }
}
