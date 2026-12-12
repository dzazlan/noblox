// A neighbour's garden and avatar, drawn from snapshots their device sends.
import * as THREE from 'three';
import * as M from '../engine/models.js';
import * as G from './models.js';
import { crop } from './data.js';
import { textTexture } from '../engine/textures.js';

export const CELL = 2, COLS = 8, ROWS = 5, PLOT_GAP = 64;
export const bedOrigin = (i, ox = 0) => new THREE.Vector3((i % 2 === 0 ? -20 : 4) + ox, 0, -16 + Math.floor(i / 2) * 12);

export function nameTag(text, color = '#ffffff') {
  const tex = textTexture([text], { w: 512, h: 128, bg: 'rgba(0,0,0,0)', fg: color, font: 'bold 64px sans-serif' });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.scale.set(4, 1, 1);
  return s;
}

export class Neighbour {
  constructor(scene, info, offsetX) {
    this.scene = scene; this.info = info; this.ox = offsetX;
    this.group = new THREE.Group(); scene.add(this.group);
    this.plantGroup = new THREE.Group(); this.group.add(this.plantGroup);
    this.meshes = new Map();
    this.snapshot = null; this.skew = 0;
    this.buildPlot();
    this.avatar = M.makeAvatar(info.avatar || {}); this.avatar.position.set(offsetX, 0, -14); scene.add(this.avatar);
    const tag = nameTag(info.name || 'Player', '#ffe066'); tag.position.y = 3.4; this.avatar.add(tag);
    this.target = this.avatar.position.clone(); this.yaw = 0; this.speed = 0;
    this.bubble = null;
  }
  buildPlot() {
    const ox = this.ox, g = this.group;
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(50, 54), new THREE.MeshLambertMaterial({ color: '#7cc858' }));
    grass.rotation.x = -Math.PI / 2; grass.position.set(ox, 0.01, 6.5); g.add(grass);
    for (const [x, z, len, rot] of [[0, 33, 50, 0], [-25, 6.5, 53, Math.PI / 2], [25, 6.5, 53, Math.PI / 2], [-14.5, -20, 21, 0], [14.5, -20, 21, 0]]) {
      const f = G.makeFence(len); f.position.set(x + ox, 0, z); f.rotation.y = rot; g.add(f);
    }
    const path = new THREE.Mesh(new THREE.PlaneGeometry(5, 66), new THREE.MeshLambertMaterial({ color: '#d8c49a' }));
    path.rotation.x = -Math.PI / 2; path.position.set(ox, 0.02, -3); g.add(path);
    // sign at the gate
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.6, 0.2), new THREE.MeshLambertMaterial({ color: '#8a5a32' })); post.position.set(ox - 4, 1.3, -20.5); g.add(post);
    const mat = new THREE.MeshBasicMaterial({ map: textTexture([`${this.info.name || 'Player'}'s Garden`], { w: 512, h: 128, bg: '#fff8e8', fg: '#3a2a10', font: 'bold 52px sans-serif' }) });
    for (const r of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.2), mat); b.rotation.y = r; b.position.set(ox - 4, 2.6, -20.5 + (r ? -0.03 : 0.03)); g.add(b); }
    this.bedMeshes = new THREE.Group(); g.add(this.bedMeshes);
  }
  buildBeds(n) {
    if (this.beds === n) return;
    this.beds = n; this.bedMeshes.clear();
    for (let i = 0; i < n; i++) {
      const o = bedOrigin(i, this.ox);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(COLS * CELL, 0.2, ROWS * CELL), new THREE.MeshLambertMaterial({ color: '#7a5230' }));
      bed.position.set(o.x + COLS * CELL / 2, 0.1, o.z + ROWS * CELL / 2); bed.receiveShadow = true; this.bedMeshes.add(bed);
    }
  }
  cellCenter(bed, cell) { const o = bedOrigin(bed, this.ox); return new THREE.Vector3(o.x + (cell % COLS + 0.5) * CELL, 0.2, o.z + (Math.floor(cell / COLS) + 0.5) * CELL); }
  cellAt(p) {
    for (let b = 0; b < (this.beds || 0); b++) {
      const o = bedOrigin(b, this.ox);
      const cx = Math.floor((p.x - o.x) / CELL), cz = Math.floor((p.z - o.z) / CELL);
      if (cx >= 0 && cx < COLS && cz >= 0 && cz < ROWS) return { bed: b, cell: cz * COLS + cx };
    }
    return null;
  }
  plantAt(bed, cell) { return this.snapshot?.plants.find(p => p.b === bed && p.c === cell); }

  setGarden(snap) {
    this.snapshot = snap; this.skew = snap.now - Date.now();
    this.buildBeds(snap.beds);
    for (const m of this.meshes.values()) this.plantGroup.remove(m);
    this.meshes.clear();
    for (const p of snap.plants) {
      const c = crop(p.k); if (!c) continue;
      const m = G.makePlant(c); m.position.copy(this.cellCenter(p.b, p.c));
      m.userData.seedling = G.makeSeedling(); m.add(m.userData.seedling);
      m.userData.fruitMeshes = [];
      if (c.multi) for (const a of m.userData.anchors) { const f = G.makeFruit(c); f.position.copy(a); f.visible = false; m.add(f); m.userData.fruitMeshes.push(f); }
      this.plantGroup.add(m); this.meshes.set(p, m);
    }
    this.refresh();
  }
  refresh(t = 0) {
    if (!this.snapshot) return;
    const nowThere = Date.now() + this.skew;
    for (const [p, m] of this.meshes) {
      const c = crop(p.k);
      const prog = Math.min(1, ((nowThere - p.t) / 1000 + (p.bo || 0)) / c.grow);
      m.userData.body.visible = prog > 0.08; m.userData.seedling.visible = prog <= 0.08;
      m.userData.setGrowth(prog);
      if (!c.multi && m.userData.cropPart && p.f) G.paintFruit(m.userData.cropPart, p.f, t);
      if (c.multi) m.userData.fruitMeshes.forEach((fm, i) => {
        const f = p.fr && p.fr[i];
        if (!f) { fm.visible = false; return; }
        const age = (nowThere - f.bornAt) / 1000 + (f.boost || 0);
        const k = Math.min(1, age / c.regrow);
        fm.visible = k > 0.05; fm.scale.setScalar(0.3 + 0.7 * k); G.paintFruit(fm, f, t);
      });
    }
  }
  setPose(d) { this.target.set(d.x + this.ox, d.y, d.z); this.yaw = d.yaw; this.speed = d.s || 0; }
  emote(e) {
    if (this.bubble) this.avatar.remove(this.bubble);
    this.bubble = nameTag(e, '#ffffff'); this.bubble.scale.set(3, 0.75, 1); this.bubble.position.y = 4.4;
    this.avatar.add(this.bubble);
    clearTimeout(this.bubbleT); this.bubbleT = setTimeout(() => { if (this.bubble) { this.avatar.remove(this.bubble); this.bubble = null; } }, 3000);
  }
  update(dt) {
    this.avatar.position.lerp(this.target, Math.min(1, dt * 10));
    let d = this.yaw - this.avatar.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    this.avatar.rotation.y += d * Math.min(1, dt * 10);
    M.animateAvatar(this.avatar, Math.min(1, this.speed / 14), this.target.y < 0.3, dt);
  }
  dispose() { this.scene.remove(this.group); this.scene.remove(this.avatar); clearTimeout(this.bubbleT); }
}
