// Paint Pals – an original kid-friendly paint maze. Pick up paint buckets, open colour doors,
// hide against walls of your colour from Smudge (a plain grey blob), collect every brush and
// walk through the rainbow exit. Getting caught is just a grey splat back to your last bucket.
import * as THREE from 'three';
import * as M from '../engine/models.js';
import { makeLevel, COLORS, DOOR_CH, WALL_CH, isWall } from './gen.js';

const TILE = 4, WALL_H = 2.6, R = 0.65, GREY = new THREE.Color('#a7abb3');
const box = (w, h, d, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = true; m.receiveShadow = true; return m; };
const flat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true, ...extra });

export class PaintGame {
  constructor(app, n) {
    this.kind = 'paint';
    this.app = app; this.input = app.input; this.ui = app.ui; this.sound = app.sound;
    this.n = n; this.L = makeLevel(n);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 400);
    this.paused = false; this.finished = false; this.time = 0;
    this.owned = new Set(); this.held = null; this.opened = new Set();
    this.got = new Set(); this.splats = 0; this.hidden = false; this.grace = 0;
    this.diff = { easy: 0.75, normal: 0.9, hard: 1.05 }[app.profile.settings.difficulty] || 0.9;
    this.build();
    const s = this.tileCenter(this.L.start.x, this.L.start.z);
    this.checkpoint = s.clone();
    this.avatar = M.makeAvatar(app.profile.avatar); this.scene.add(this.avatar);
    this.player = { pos: s.clone(), vel: new THREE.Vector3(), yaw: Math.PI };
    this.camYaw = 0; this.camPitch = 0.9; this.camDist = 19;
    // a small bucket in the avatar's hand shows the colour you are holding
    this.handBucket = this.makeBucket('#ffffff', 0.45); this.handBucket.position.set(0.75, 1.0, 0.3); this.handBucket.visible = false; this.avatar.add(this.handBucket);
    this.buildHud();
    this.toast(n === 1 ? 'Find the red paint bucket 🪣 and open the red door!' : `Level ${n} — find ${this.L.brushes.length} brushes 🖌️`, 3.5);
    window.__paint = this;
  }

  // ---------------------------------------------------------------- world
  tileCenter(x, z) { return new THREE.Vector3(x * TILE + TILE / 2, 0, z * TILE + TILE / 2); }
  tile(x, z) { return this.L.map[z]?.[x] ?? '#'; }
  build() {
    const s = this.scene, L = this.L;
    s.background = new THREE.Color('#e9f6ff'); s.fog = new THREE.Fog('#e9f6ff', 70, 170);
    s.add(new THREE.HemisphereLight('#ffffff', '#b9c4d6', 1.3));
    const sun = new THREE.DirectionalLight('#fff4e0', 1.3); sun.position.set(30, 60, 20); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 200 });
    const cx = L.W * TILE / 2, cz = L.H * TILE / 2;
    sun.position.set(cx + 30, 60, cz + 20); sun.target.position.set(cx, 0, cz); s.add(sun); s.add(sun.target);
    // floor: soft checker
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fx = fc.getContext('2d');
    fx.fillStyle = '#f4f2ee'; fx.fillRect(0, 0, 64, 64); fx.fillStyle = '#e8e5df'; fx.fillRect(0, 0, 32, 32); fx.fillRect(32, 32, 32, 32);
    const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(L.W, L.H); ft.magFilter = THREE.NearestFilter; ft.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.W * TILE, L.H * TILE), new THREE.MeshLambertMaterial({ map: ft }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true; s.add(floor);
    // walls: one instanced mesh for grey walls and one per paint colour (grey until you find that colour)
    const counts = { '#': 0 }; for (const c of WALL_CH) counts[c] = 0;
    L.map.forEach(row => [...row].forEach(c => { if (counts[c] !== undefined) counts[c]++; }));
    const geo = new THREE.BoxGeometry(TILE, WALL_H, TILE);
    this.wallMeshes = {};
    for (const c of Object.keys(counts)) {
      if (!counts[c]) continue;
      const mat = flat(c === '#' ? '#c4cad4' : GREY.clone());
      const im = new THREE.InstancedMesh(geo, mat, counts[c]); im.castShadow = im.receiveShadow = true;
      let i = 0; const m4 = new THREE.Matrix4();
      L.map.forEach((row, z) => [...row].forEach((ch, x) => { if (ch === c) { m4.makeTranslation(x * TILE + TILE / 2, WALL_H / 2, z * TILE + TILE / 2); im.setMatrixAt(i++, m4); } }));
      s.add(im); this.wallMeshes[c] = { mesh: im, mat, target: c === '#' ? null : GREY.clone(), color: c === '#' ? null : COLORS[WALL_CH.indexOf(c)] };
    }
    // colour doors (always shown in their colour, so you can see what's needed)
    this.doorMeshes = new Map();
    for (const d of L.doors) {
      const col = COLORS[d.color];
      const g = new THREE.Group(); g.position.copy(this.tileCenter(d.x, d.z));
      const vertical = isWall(this.tile(d.x - 1, d.z));    // walls left/right → door spans x
      const panel = box(vertical ? TILE : 0.5, WALL_H - 0.2, vertical ? 0.5 : TILE, flat(col.hex, { emissive: new THREE.Color(col.hex).multiplyScalar(0.15) }));
      panel.position.y = WALL_H / 2; g.add(panel);
      for (let i = 0; i < 3; i++) { const drip = box(0.35, 0.6 + i * 0.25, 0.35, flat(col.hex)); drip.position.set(vertical ? -1 + i : 0.3, WALL_H - 0.6 - i * 0.15, vertical ? 0.3 : -1 + i); g.add(drip); }
      s.add(g); this.doorMeshes.set(`${d.x},${d.z}`, { g, panel, open: 0, color: d.color });
    }
    // paint buckets
    this.buckets = L.buckets.map(b => { const m = this.makeBucket(COLORS[b.color].hex, 1); m.position.copy(this.tileCenter(b.x, b.z)); s.add(m); return { ...b, mesh: m }; });
    // brushes
    this.brushes = L.brushes.map((b, i) => { const m = this.makeBrush(COLORS[i % COLORS.length].hex); m.position.copy(this.tileCenter(b.x, b.z)).setY(1.3); s.add(m); return { ...b, mesh: m, i }; });
    // rainbow exit
    this.exit = this.makeExit(); this.exit.position.copy(this.tileCenter(L.exit.x, L.exit.z)); s.add(this.exit);
    // smudges
    this.smudges = L.smudges.map(sp => { const m = this.makeSmudge(); const p = this.tileCenter(sp.x, sp.z); m.position.copy(p); s.add(m); return { mesh: m, home: p.clone(), pos: p.clone(), path: [], state: 'wander', seenT: 0, think: 0, tile: [sp.x, sp.z] }; });
    this.fx = [];
  }
  makeBucket(hex, sc) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 1.2, 14), flat('#e8eaee', { metalness: 0.3, roughness: 0.4 })); body.position.y = 0.6; body.castShadow = true; g.add(body);
    const paint = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.1, 14), flat(hex)); paint.position.y = 1.18; g.add(paint);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.77, 0.35, 14, 1, true), flat(hex)); band.position.y = 0.55; g.add(band);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 16, Math.PI), flat('#777')); handle.position.y = 1.2; g.add(handle);
    g.userData.paint = [paint.material, band.material];
    g.scale.setScalar(sc);
    return g;
  }
  makeBrush(hex) {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.4, 8), flat('#c8925a')); stick.position.y = 0.7; g.add(stick);
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.3, 8), flat('#cfd3da', { metalness: 0.6, roughness: 0.3 })); ferrule.position.y = 1.5; g.add(ferrule);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 8), flat(hex)); tip.position.y = 1.9; tip.rotation.x = Math.PI; tip.position.y = 1.85; g.add(tip);
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 24), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = -1.2; g.add(glow);
    g.rotation.z = 0.5;
    return g;
  }
  makeExit() {
    const g = new THREE.Group();
    COLORS.forEach((c, i) => { const arc = new THREE.Mesh(new THREE.TorusGeometry(1.9 - i * 0.18, 0.1, 6, 24, Math.PI), flat(c.hex, { emissive: new THREE.Color(c.hex).multiplyScalar(0.3) })); arc.position.y = 0.1; g.add(arc); });
    const curtain = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    curtain.position.y = 0.1; g.add(curtain); g.userData.curtain = curtain;
    const lock = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex('🖌️'), transparent: true })); lock.scale.set(1.2, 1.2, 1); lock.position.y = 3.2; g.add(lock); g.userData.lock = lock;
    return g;
  }
  makeSmudge() {
    // plain grey blob with small dot eyes — nothing scary
    const g = new THREE.Group();
    const mat = flat('#8d929b', { roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 2), mat); body.scale.set(1, 0.85, 1); body.position.y = 1.0; body.castShadow = true; g.add(body);
    for (let i = 0; i < 5; i++) { const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), mat); const a = i / 5 * Math.PI * 2; blob.position.set(Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9); g.add(blob); }
    for (const sx of [-0.32, 0.32]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), flat('#1a1a1a')); e.position.set(sx, 1.25, 0.95); g.add(e); }
    g.userData.body = body;
    return g;
  }

  // ---------------------------------------------------------------- rules
  blocked(x, z) {
    const c = this.tile(x, z);
    if (isWall(c)) return true;
    if (DOOR_CH.includes(c)) return !this.opened.has(`${x},${z}`);
    return false;
  }
  tileOf(p) { return [Math.floor(p.x / TILE), Math.floor(p.z / TILE)]; }
  /** Hidden = standing still-ish right next to a wall painted in the colour you are holding. */
  isHidden() {
    if (this.held === null) return false;
    const [x, z] = this.tileOf(this.player.pos);
    const wallCh = COLORS[this.held].wall;
    const speed = Math.hypot(this.player.vel.x, this.player.vel.z);
    if (speed > 4) return false;
    const p = this.player.pos;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (this.tile(x + dx, z + dz) !== wallCh) continue;
      const wc = this.tileCenter(x + dx, z + dz);
      const d = Math.max(Math.abs(p.x - wc.x), Math.abs(p.z - wc.z)) - TILE / 2;  // distance to the wall face
      if (d < 1.4) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- actions
  near(v, r) { const p = this.player.pos; return Math.hypot(p.x - v.x, p.z - v.z) < r; }
  currentAction() {
    for (const b of this.buckets) {
      const c = this.tileCenter(b.x, b.z);
      if (this.near(c, 2.4)) {
        if (this.held === b.color) return { label: `You have ${COLORS[b.color].name} paint ${COLORS[b.color].emoji}`, can: false };
        return { label: `Pick up ${COLORS[b.color].name} paint ${COLORS[b.color].emoji}`, go: () => this.takeBucket(b) };
      }
    }
    return null;
  }
  takeBucket(b) {
    const first = !this.owned.has(b.color);
    this.held = b.color; this.owned.add(b.color);
    this.checkpoint = this.tileCenter(b.x, b.z);
    for (const m of this.handBucket.userData.paint) m.color.set(COLORS[b.color].hex);
    this.handBucket.visible = true;
    this.splash(this.tileCenter(b.x, b.z), COLORS[b.color].hex, 26);
    this.sound.cheese();
    if (first) {
      const w = this.wallMeshes[COLORS[b.color].wall];
      if (w) { w.target = new THREE.Color(COLORS[b.color].hex); }
      this.toast(`${COLORS[b.color].name} paint! ${COLORS[b.color].emoji} ${w ? `All the ${COLORS[b.color].name.toLowerCase()} walls came back! Stand next to one to hide.` : `Now open the ${COLORS[b.color].name.toLowerCase()} door.`}`, 3.5);
    } else this.toast(`You picked up ${COLORS[b.color].name} paint ${COLORS[b.color].emoji}`);
    this.hudSig = null;
  }
  tryDoors() {
    const [x, z] = this.tileOf(this.player.pos);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) {
      const tx = x + dx, tz = z + dz, c = this.tile(tx, tz), k = `${tx},${tz}`;
      if (!DOOR_CH.includes(c) || this.opened.has(k)) continue;
      const dc = this.tileCenter(tx, tz);
      if (!this.near(dc, TILE * 0.95)) continue;
      const need = DOOR_CH.indexOf(c);
      if (this.held === need) {
        this.opened.add(k); this.sound.door(); this.splash(dc.clone().setY(1.5), COLORS[need].hex, 30);
        this.toast(`The ${COLORS[need].name.toLowerCase()} door opened! 🎉`);
      } else if (this.doorHintT <= 0) {
        this.doorHintT = 3;
        this.toast(`This door needs ${COLORS[need].name.toUpperCase()} paint ${COLORS[need].emoji}${this.held !== null ? ` — you have ${COLORS[this.held].name.toLowerCase()}` : ''}`);
        this.sound.locked();
      }
    }
  }
  splash(pos, hex, n) {
    const g = new THREE.Group(); g.position.copy(pos); g.userData.life = 1.2;
    const mat = new THREE.MeshBasicMaterial({ color: hex });
    for (let i = 0; i < n; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), mat); d.position.y = 1; d.userData.v = new THREE.Vector3((Math.random() - 0.5) * 9, 4 + Math.random() * 6, (Math.random() - 0.5) * 9); g.add(d); }
    this.scene.add(g); this.fx.push(g);
  }

  // ---------------------------------------------------------------- smudge AI
  pathTo(from, to, avoidDoorsClosed = true) {
    const W = this.L.W, H = this.L.H, k = (x, z) => z * W + x;
    const prev = new Map([[k(...from), -1]]), q = [from];
    while (q.length) {
      const [x, z] = q.shift();
      if (x === to[0] && z === to[1]) break;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        if (prev.has(k(nx, nz)) || this.blocked(nx, nz)) continue;
        prev.set(k(nx, nz), k(x, z)); q.push([nx, nz]);
      }
    }
    if (!prev.has(k(...to))) return null;
    const out = []; for (let c = k(...to); c !== -1 && c !== k(...from); c = prev.get(c)) out.unshift(this.tileCenter(c % W, Math.floor(c / W)));
    return out;
  }
  canSee(s) {
    const a = this.tileOf(s.pos), b = this.tileOf(this.player.pos);
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 9) return false;
    // walk a line between the two tiles; any wall blocks the view
    const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 2 || 1;
    for (let i = 1; i < steps; i++) {
      const x = Math.round(a[0] + (b[0] - a[0]) * i / steps), z = Math.round(a[1] + (b[1] - a[1]) * i / steps);
      if (this.blocked(x, z)) return false;
    }
    return true;
  }
  updateSmudge(s, dt) {
    const hidden = this.hidden;
    const sees = !hidden && this.grace <= 0 && this.canSee(s);
    if (sees) { s.seenT = 2.5; if (s.state !== 'chase') { s.state = 'chase'; s.think = 0; this.sound.squeak(); } }
    else if (s.state === 'chase') { s.seenT -= dt; if (s.seenT <= 0 || hidden) { s.state = 'wander'; s.path = []; if (hidden) this.toast('Smudge can\'t see you! 🫥 You blended in.'); } }
    s.think -= dt;
    const here = this.tileOf(s.pos);
    if (s.state === 'chase' && s.think <= 0) { s.think = 0.4; s.path = this.pathTo(here, this.tileOf(this.player.pos)) || []; }
    if (s.state === 'wander' && !s.path.length) {
      for (let t = 0; t < 12; t++) {
        const x = 1 + Math.floor(Math.random() * (this.L.W - 2)), z = 1 + Math.floor(Math.random() * (this.L.H - 2));
        if (this.blocked(x, z) || Math.abs(x - here[0]) + Math.abs(z - here[1]) > 14) continue;
        const p = this.pathTo(here, [x, z]); if (p && p.length) { s.path = p; break; }
      }
    }
    const speed = (s.state === 'chase' ? this.L.info.smudgeSpeed : 2.6) * this.diff;
    let moving = false;
    if (s.path.length) {
      const t = s.path[0], dx = t.x - s.pos.x, dz = t.z - s.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.1) s.path.shift();
      else { const st = Math.min(d, speed * dt); s.pos.x += dx / d * st; s.pos.z += dz / d * st; s.mesh.rotation.y = Math.atan2(dx, dz); moving = true; }
    }
    s.mesh.position.copy(s.pos);
    const b = s.mesh.userData.body; const wob = Math.sin(this.time * (moving ? 9 : 3));
    b.scale.set(1 + wob * 0.05, 0.85 - wob * 0.05, 1 + wob * 0.05);
    // caught → gentle grey splat back to the last bucket
    if (this.grace <= 0 && this.near(s.pos, 1.5)) this.splat();
  }
  splat() {
    this.splats++; this.grace = 2.5;
    this.splash(this.player.pos.clone(), '#9aa0a8', 30);
    this.sound.splash();
    const el = this.ui.splat; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    this.player.pos.copy(this.checkpoint); this.player.vel.set(0, 0, 0);
    for (const s of this.smudges) { s.pos.copy(s.home); s.path = []; s.state = 'wander'; }
    this.toast('Splat! 🩶 Back to your paint bucket. Try hiding next to a wall of your colour!', 3.5);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.input.consumePause()) this.app.togglePause();
    if (this.paused || this.finished) return;
    this.time += dt; this.grace = Math.max(0, this.grace - dt); this.doorHintT = (this.doorHintT || 0) - dt;
    const look = this.input.consumeLook();
    this.camYaw -= look.dx; this.camPitch = Math.max(0.45, Math.min(1.3, this.camPitch + look.dy));
    if (this.input.zoom) { this.camDist = Math.max(8, Math.min(26, this.camDist + this.input.zoom)); this.input.zoom = 0; }
    this.updatePlayer(dt);
    this.tryDoors();
    this.hidden = this.isHidden();
    for (const s of this.smudges) this.updateSmudge(s, dt);
    // brushes
    for (const b of this.brushes) {
      if (this.got.has(b.i)) continue;
      b.mesh.rotation.y += dt * 2; b.mesh.position.y = 1.3 + Math.sin(this.time * 3 + b.i) * 0.2;
      if (this.near(b.mesh.position, 1.6)) {
        this.got.add(b.i); this.scene.remove(b.mesh); this.sound.cheese(); this.splash(b.mesh.position.clone(), COLORS[b.i % COLORS.length].hex, 16);
        const left = this.brushes.length - this.got.size;
        this.toast(left ? `Brush! 🖌️ ${left} more to find.` : 'All the brushes! 🌈 Go to the rainbow exit!', 2.8); this.hudSig = null;
      }
    }
    // exit
    const ready = this.got.size === this.brushes.length;
    this.exit.userData.curtain.material.opacity = ready ? 0.25 + Math.sin(this.time * 4) * 0.15 : 0.85;
    this.exit.userData.lock.visible = !ready;
    this.exit.rotation.y = Math.atan2(this.camera.position.x - this.exit.position.x, this.camera.position.z - this.exit.position.z);
    if (this.near(this.exit.position, 1.8)) {
      if (ready) { this.win(); return; }
      if ((this.exitHintT = (this.exitHintT || 0) - dt) <= 0) { this.exitHintT = 3; this.toast(`The rainbow exit needs all the brushes 🖌️ (${this.got.size}/${this.brushes.length})`); }
    }
    // doors slide down, walls fill with colour
    for (const [k, d] of this.doorMeshes) { const want = this.opened.has(k) ? 1 : 0; d.open += (want - d.open) * Math.min(1, dt * 4); d.g.position.y = -d.open * (WALL_H + 0.2); d.g.visible = d.open < 0.98; }
    for (const w of Object.values(this.wallMeshes)) if (w.target) w.mat.color.lerp(w.target, Math.min(1, dt * 2.5));
    for (const b of this.buckets) b.mesh.rotation.y += dt * 0.8;
    const act = this.currentAction();
    this.showAction(act);
    if (this.input.consumeUse() && act && act.go) act.go();
    this.setGhost(this.hidden);
    this.updateFx(dt);
    this.updateCamera();
    this.renderHud();
  }
  setGhost(on) {
    if (this.ghost === on) return; this.ghost = on;
    const fade = m => { const c = m.clone(); c.transparent = on; c.opacity = on ? 0.4 : 1; return c; };
    this.avatar.traverse(o => { if (o.isMesh || o.isSprite) o.material = Array.isArray(o.material) ? o.material.map(fade) : fade(o.material); });
    if (on) this.sound.tone(520, 0.1, { type: 'sine', vol: 0.06 });
  }
  updatePlayer(dt) {
    const p = this.player, inp = this.input;
    const fwd = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = fwd.multiplyScalar(inp.move.y).add(right.multiplyScalar(inp.move.x));
    const mag = Math.min(1, wish.length());
    const speed = (inp.sprint ? 12 : 8.5) * mag;
    if (mag > 0.01) wish.normalize();
    p.vel.x += (wish.x * speed - p.vel.x) * Math.min(1, 14 * dt);
    p.vel.z += (wish.z * speed - p.vel.z) * Math.min(1, 14 * dt);
    if (mag > 0.1) { const want = Math.atan2(wish.x, wish.z); let d = want - p.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; p.yaw += d * Math.min(1, dt * 14); }
    inp.consumeJump();
    const hit = (x, z) => {
      const x0 = Math.floor((x - R) / TILE), x1 = Math.floor((x + R) / TILE), z0 = Math.floor((z - R) / TILE), z1 = Math.floor((z + R) / TILE);
      for (let tz = z0; tz <= z1; tz++) for (let tx = x0; tx <= x1; tx++) if (this.blocked(tx, tz)) return true;
      return false;
    };
    const nx = p.pos.x + p.vel.x * dt, nz = p.pos.z + p.vel.z * dt;
    if (!hit(nx, p.pos.z)) p.pos.x = nx; else p.vel.x = 0;
    if (!hit(p.pos.x, nz)) p.pos.z = nz; else p.vel.z = 0;
    this.avatar.position.copy(p.pos); this.avatar.rotation.y = p.yaw;
    M.animateAvatar(this.avatar, Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 11), true, dt);
  }
  updateCamera() {
    const p = this.player.pos, target = new THREE.Vector3(p.x, 2, p.z);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    this.camera.position.copy(target).addScaledVector(dir, this.camDist); this.camera.lookAt(target);
  }
  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const g = this.fx[i]; g.userData.life -= dt;
      g.children.forEach(d => { d.userData.v.y -= 20 * dt; d.position.addScaledVector(d.userData.v, dt); if (d.position.y < 0.1) { d.position.y = 0.1; d.userData.v.set(0, 0, 0); } });
      if (g.userData.life <= 0) { this.scene.remove(g); this.fx.splice(i, 1); }
    }
  }
  win() {
    this.finished = true; this.sound.win();
    const t = Math.round(this.time);
    const stars = this.splats === 0 ? 3 : this.splats <= 2 ? 2 : 1;
    this.ui.use.classList.remove('show'); this.ui.prompt.classList.remove('show');
    this.app.paintWin(this, { stars, time: t, splats: this.splats });
  }

  // ---------------------------------------------------------------- HUD
  buildHud() {
    const hud = this.ui.hud;
    this.ui.splat = hud.querySelector('#psplat') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'psplat' }));
    this.ui.phide = hud.querySelector('#phide') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'phide' }));
    this.ui.phide.textContent = '🫥 Hidden! Smudge can\'t see you';
    this.ui.splat.style.display = this.ui.phide.style.display = '';
  }
  renderHud() {
    this.ui.phide.classList.toggle('show', this.hidden);
    const sig = [this.got.size, this.held, this.splats].join('|');
    if (sig === this.hudSig) return; this.hudSig = sig;
    const col = this.held !== null ? COLORS[this.held] : null;
    this.ui.counters.innerHTML = `<div class="ctr"><span style="font-size:28px">🖌️</span><b>${this.got.size}/${this.brushes.length}</b></div>
      <div class="ctr"><span class="pswatch" style="background:${col ? col.hex : 'repeating-linear-gradient(45deg,#ccc 0 6px,#eee 6px 12px)'}"></span><b>${col ? col.name : 'No paint'}</b></div>
      <div class="ctr"><span style="font-size:22px">🎨</span><b>Level ${this.n}</b></div>`;
  }
  showAction(act) {
    const btn = this.ui.use;
    if (act) { btn.classList.add('show'); btn.classList.toggle('locked', act.can === false); btn.querySelector('span').textContent = act.label; this.ui.prompt.textContent = (this.input.isTouch ? '' : '[E] ') + act.label; this.ui.prompt.classList.add('show'); }
    else { btn.classList.remove('show'); this.ui.prompt.classList.remove('show'); }
  }
  toast(msg, secs = 2.6) { const t = this.ui.toast; t.textContent = msg; t.classList.add('show'); clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => t.classList.remove('show'), secs * 1000); }
  persist() {}
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  dispose() {
    for (const el of [this.ui.splat, this.ui.phide]) if (el) { el.style.display = 'none'; el.classList.remove('show'); }
    this.ui.use.classList.remove('show'); this.ui.prompt.classList.remove('show');
    clearTimeout(this.toastTimer); window.__paint = null;
  }
}

function emojiTex(e) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill();
  x.font = '80px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
