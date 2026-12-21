// Paint Pals – an original kid-friendly paint maze. Pick up paint buckets, open colour doors,
// hide against walls of your colour from Smudge (a plain grey blob), collect every brush and
// walk through the rainbow exit. Getting caught is just a grey splat back to your last bucket.
import * as THREE from 'three';
import * as M from '../engine/models.js';
import { makeLevel, makeChapter, COLORS, DOOR_CH, WALL_CH, TOOLS, TOOL_CH, isWall } from './gen.js';

const TILE = 4, WALL_H = 6, R = 0.65, GREY = new THREE.Color('#a7abb3');
const box = (w, h, d, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = true; m.receiveShadow = true; return m; };
const flat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true, ...extra });

export class PaintGame {
  constructor(app, opts) {
    this.kind = 'paint';
    this.app = app; this.input = app.input; this.ui = app.ui; this.sound = app.sound;
    this.opts = opts;
    this.L = opts.chapter ? makeChapter(opts.chapter) : makeLevel(opts.level);
    this.n = opts.chapter || opts.level;
    this.chapter = this.L.chapter || null;
    this.theme = this.chapter ? this.chapter.theme : 'maze';
    this.tools = new Set();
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
    this.camYaw = Math.PI; this.camPitch = 0.35; this.camDist = 9;
    // a small bucket in the stickman's hand shows the colour you are holding
    this.handBucket = this.makeBucket('#ffffff', 0.45); this.handBucket.position.set(0.75, 1.0, 0.3); this.handBucket.visible = false; this.avatar.add(this.handBucket);
    this.buildHud();
    this.toast(this.chapter ? `${this.chapter.emoji} ${this.chapter.name} — find the red paint bucket 🪣 first!` : this.n === 1 ? 'Find the red paint bucket 🪣 and open the red door!' : `Level ${this.n} — find ${this.L.brushes.length} brushes 🖌️`, 3.5);
    window.__paint = this;
  }

  // ---------------------------------------------------------------- world
  tileCenter(x, z) { return new THREE.Vector3(x * TILE + TILE / 2, 0, z * TILE + TILE / 2); }
  tile(x, z) { return this.L.map[z]?.[x] ?? '#'; }
  build() {
    const s = this.scene, L = this.L;
    const TH = { maze: { bg: '#e9f6ff', wall: '#c4cad4', floorA: '#f4f2ee', floorB: '#e8e5df' }, gallery: { bg: '#f3efe8', wall: '#d6d0c4', floorA: '#e9dcc6', floorB: '#dccdb4' },
      factory: { bg: '#e6eef5', wall: '#bfc5cf', floorA: '#e8ecf0', floorB: '#d9dee5' }, tower: { bg: '#eef0ff', wall: '#d2d4e4', floorA: '#f2f2fb', floorB: '#e4e4f3' },
      castle: { bg: '#e6ebf5', wall: '#c3c9d6', floorA: '#e9ecf2', floorB: '#d8dde7' } }[this.theme];
    this.TH = TH;
    s.background = new THREE.Color(TH.bg); s.fog = new THREE.Fog(TH.bg, 70, 170);
    s.add(new THREE.HemisphereLight('#ffffff', '#b9c4d6', 1.3));
    const sun = new THREE.DirectionalLight('#fff4e0', 1.3); sun.position.set(30, 60, 20); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 200 });
    const cx = L.W * TILE / 2, cz = L.H * TILE / 2;
    sun.position.set(cx + 30, 60, cz + 20); sun.target.position.set(cx, 0, cz); s.add(sun); s.add(sun.target);
    // floor: soft checker
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fx = fc.getContext('2d');
    fx.fillStyle = TH.floorA; fx.fillRect(0, 0, 64, 64); fx.fillStyle = TH.floorB; fx.fillRect(0, 0, 32, 32); fx.fillRect(32, 32, 32, 32);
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
      const mat = flat(c === '#' ? TH.wall : GREY.clone());
      const im = new THREE.InstancedMesh(geo, mat, counts[c]); im.castShadow = im.receiveShadow = true;
      let i = 0; const m4 = new THREE.Matrix4();
      L.map.forEach((row, z) => [...row].forEach((ch, x) => { if (ch === c) { m4.makeTranslation(x * TILE + TILE / 2, WALL_H / 2, z * TILE + TILE / 2); im.setMatrixAt(i++, m4); } }));
      s.add(im); this.wallMeshes[c] = { mesh: im, mat, target: c === '#' ? null : GREY.clone(), color: c === '#' ? null : COLORS[WALL_CH.indexOf(c)] };
    }
    // colour doors (always shown in their colour, so you can see what's needed)
    this.doorMeshes = new Map();
    for (const d of L.doors) {
      if (d.tool) continue;                       // tool doors are built below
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
    // tool doors
    for (let z = 0; z < L.H; z++) for (let x = 0; x < L.W; x++) {
      const c = L.map[z][x]; if (!TOOL_CH.includes(c)) continue;
      const tool = Object.keys(TOOLS).find(t => TOOLS[t].door === c);
      const g = this.makeToolDoor(tool, isWall(this.tile(x - 1, z))); g.position.copy(this.tileCenter(x, z)); s.add(g);
      this.doorMeshes.set(`${x},${z}`, { g, open: 0, tool });
    }
    // tools to pick up
    this.toolItems = (L.tools || []).map(t => { const m = this.makeTool(t.tool); m.position.copy(this.tileCenter(t.x, t.z)); s.add(m); return { ...t, mesh: m }; });
    // safe spot (Smudge never comes in)
    L.map.forEach((row, z) => [...row].forEach((c, x) => {
      if (c !== ':') return;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), new THREE.MeshBasicMaterial({ color: '#7ed957', transparent: true, opacity: 0.45 }));
      pad.rotation.x = -Math.PI / 2; pad.position.copy(this.tileCenter(x, z)).setY(0.03); s.add(pad);
    }));
    this.decorate();
    // brushes
    this.brushes = L.brushes.map((b, i) => { const m = this.makeBrush(COLORS[i % COLORS.length].hex); m.position.copy(this.tileCenter(b.x, b.z)).setY(1.3); s.add(m); return { ...b, mesh: m, i }; });
    // rainbow exit
    this.exit = this.makeExit(); this.exit.position.copy(this.tileCenter(L.exit.x, L.exit.z)); s.add(this.exit);
    // smudges
    this.smudges = L.smudges.map(sp => { const m = this.makeSmudge(); const p = this.tileCenter(sp.x, sp.z); m.position.copy(p); s.add(m); return { mesh: m, home: p.clone(), pos: p.clone(), path: [], state: 'wander', seenT: 0, think: 0, tile: [sp.x, sp.z] }; });
    this.fx = [];
  }
  makeTool(tool) {
    const g = new THREE.Group();
    if (tool === 'key') {
      const gold = flat('#ffcc33', { metalness: 0.6, roughness: 0.3 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 8, 16), gold); ring.position.y = 1.6; g.add(ring);
      const shaft = box(0.14, 0.9, 0.14, gold); shaft.position.y = 0.95; g.add(shaft);
      for (const y of [0.6, 0.8]) { const t = box(0.3, 0.12, 0.12, gold); t.position.set(0.18, y, 0); g.add(t); }
    } else if (tool === 'sponge') {
      const sp = box(1.1, 0.5, 0.7, flat('#ffe066')); sp.position.y = 0.9; g.add(sp);
      const top = box(1.1, 0.18, 0.7, flat('#4fd16a')); top.position.y = 1.24; g.add(top);
    } else if (tool === 'hammer') {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.3, 8), flat('#3a9bff')); h.position.y = 0.8; g.add(h);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 12), flat('#ff4b4b')); head.rotation.z = Math.PI / 2; head.position.y = 1.5; g.add(head);
    } else if (tool === 'scissors') {
      const m = flat('#a35cff');
      for (const sx of [-0.25, 0.25]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 14), m); r.position.set(sx, 0.7, 0); g.add(r); }
      for (const a of [-0.25, 0.25]) { const b = box(0.1, 0.9, 0.06, flat('#cfd3da', { metalness: 0.6, roughness: 0.3 })); b.position.set(a * 0.4, 1.3, 0); b.rotation.z = a; g.add(b); }
    }
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04; g.add(glow);
    return g;
  }
  makeToolDoor(tool, vertical) {
    const g = new THREE.Group();
    const w = vertical ? TILE : 0.6, d = vertical ? 0.6 : TILE;
    if (tool === 'key') {
      const door = box(w, WALL_H - 0.1, d, flat('#a8784a')); door.position.y = WALL_H / 2; g.add(door);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), new THREE.MeshBasicMaterial({ color: '#ffcc33' }));
      hole.position.set(0, 1.4, vertical ? 0.31 : 0); if (!vertical) { hole.rotation.y = Math.PI / 2; hole.position.x = 0.31; } g.add(hole);
      const hole2 = hole.clone(); hole2.position.multiply(new THREE.Vector3(-1, 1, -1)); hole2.rotation.y += Math.PI; g.add(hole2);
    } else if (tool === 'sponge') {
      const goo = flat('#8d929b', { roughness: 0.5 });
      for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75 + Math.random() * 0.3, 1), goo); b.position.set(vertical ? -1.4 + (i % 3) * 1.4 : 0, 0.6 + Math.floor(i / 3) * 0.8, vertical ? 0 : -1.4 + (i % 3) * 1.4); g.add(b); }
    } else if (tool === 'hammer') {
      const card = flat('#c8955a');
      for (let i = 0; i < 6; i++) { const b = box(1.25, 1.1, 1.25, card); b.position.set(vertical ? -1.3 + (i % 3) * 1.3 : 0, 0.55 + Math.floor(i / 3) * 1.1, vertical ? 0 : -1.3 + (i % 3) * 1.3); b.rotation.y = (Math.random() - 0.5) * 0.3; g.add(b); }
    } else if (tool === 'scissors') {
      for (const s2 of [-1.8, 1.8]) { const post = box(0.3, WALL_H, 0.3, flat('#ffffff')); post.position.set(vertical ? s2 : 0, WALL_H / 2, vertical ? 0 : s2); g.add(post); }
      COLORS.forEach((c, i) => { const rb = box(vertical ? TILE : 0.08, 0.22, vertical ? 0.08 : TILE, flat(c.hex)); rb.position.y = 0.5 + i * 0.36; rb.rotation[vertical ? 'z' : 'x'] = (i % 2 ? 0.12 : -0.12); g.add(rb); });
    }
    return g;
  }
  /** Theme decorations that start grey and get their colour back as you find paint. */
  decorate() {
    const L = this.L; this.decos = [];
    if (this.theme === 'maze') return;
    const colorsHere = L.buckets.map(b => b.color);
    const spots = [];
    for (let z = 1; z < L.H - 1; z++) for (let x = 1; x < L.W - 1; x++) {
      if (L.map[z][x] !== '#') continue;
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => '.:'.includes(L.map[z + dz][x + dx]));
      if (open) spots.push({ x, z, dx: open[0], dz: open[1] });
    }
    let r = 7; const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const want = Math.min(spots.length, Math.floor(spots.length * 0.22));
    for (let i = 0; i < want; i++) {
      const sp = spots.splice(Math.floor(rand() * spots.length), 1)[0];
      const color = colorsHere[Math.floor(rand() * colorsHere.length)];
      const c = this.tileCenter(sp.x, sp.z), mats = [];
      const g = new THREE.Group();
      if (this.theme === 'gallery') {
        // a framed painting on the wall face
        const frame = box(2.2, 1.6, 0.12, flat('#b08a3e', { metalness: 0.4, roughness: 0.5 })); g.add(frame);
        const canvas = box(1.9, 1.3, 0.14, flat(GREY.clone())); mats.push(canvas.material); g.add(canvas);
        const blob = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), flat(GREY.clone())); blob.position.set(0.3, 0.1, 0.08); mats.push(blob.material); g.add(blob);
        g.position.set(c.x + sp.dx * (TILE / 2 + 0.07), 2.8, c.z + sp.dz * (TILE / 2 + 0.07));
        g.rotation.y = Math.atan2(sp.dx, sp.dz);
      } else if (this.theme === 'factory') {
        // a giant crayon standing on the wall top
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 12), flat(GREY.clone())); body.position.y = 1.1; mats.push(body.material); g.add(body);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 12), flat(GREY.clone())); tip.position.y = 2.65; mats.push(tip.material); g.add(tip);
        const label = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.9, 12), flat('#f4f2ee')); label.position.y = 1.1; g.add(label);
        g.position.set(c.x, WALL_H, c.z);
      } else if (this.theme === 'castle') {
        // castle battlements on the wall top, grey until you find that colour
        for (const ox of [-1.2, 0, 1.2]) { const b = box(0.9, 0.9, 0.9, flat(GREY.clone())); b.position.set(ox, 0.45, 0); mats.push(b.material); g.add(b); }
        g.position.set(c.x, WALL_H, c.z); g.rotation.y = sp.dx ? Math.PI / 2 : 0;
      } else if (this.theme === 'tower') {
        // a little flag on the wall top
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), flat('#ffffff')); pole.position.y = 1.1; g.add(pole);
        const flag = box(1.2, 0.7, 0.05, flat(GREY.clone())); flag.position.set(0.62, 1.8, 0); mats.push(flag.material); g.add(flag);
        g.position.set(c.x, WALL_H, c.z); g.rotation.y = rand() * Math.PI;
      }
      this.scene.add(g); this.decos.push({ mats, color });
    }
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
    // a bold black stick figure with a blank round head
    const g = makeStickman();
    g.scale.setScalar(1.2);
    return g;
  }

  // ---------------------------------------------------------------- rules
  blocked(x, z, smudge = false) {
    const c = this.tile(x, z);
    if (isWall(c)) return true;
    if (DOOR_CH.includes(c) || TOOL_CH.includes(c)) return !this.opened.has(`${x},${z}`);
    if (smudge && c === ':') return true;
    return false;
  }
  onSafe() { const [x, z] = this.tileOf(this.player.pos); return this.tile(x, z) === ':'; }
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
    for (const t of this.toolItems) {
      if (this.tools.has(t.tool)) continue;
      if (this.near(this.tileCenter(t.x, t.z), 2.4)) return { label: `Pick up the ${TOOLS[t.tool].name} ${TOOLS[t.tool].emoji}`, go: () => this.takeTool(t) };
    }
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
  takeTool(t) {
    this.tools.add(t.tool); this.scene.remove(t.mesh); this.sound.key();
    this.splash(this.tileCenter(t.x, t.z), '#ffffff', 18);
    this.toast(`You got the ${TOOLS[t.tool].name} ${TOOLS[t.tool].emoji}! It opens the ${TOOLS[t.tool].doorName}.`, 3.2); this.hudSig = null;
  }
  tryDoors() {
    const [x, z] = this.tileOf(this.player.pos);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) {
      const tx = x + dx, tz = z + dz, c = this.tile(tx, tz), k = `${tx},${tz}`;
      if (!(DOOR_CH.includes(c) || TOOL_CH.includes(c)) || this.opened.has(k)) continue;
      const dc = this.tileCenter(tx, tz);
      if (!this.near(dc, TILE * 0.95)) continue;
      if (TOOL_CH.includes(c)) {
        const tool = Object.keys(TOOLS).find(t => TOOLS[t].door === c);
        if (this.tools.has(tool)) {
          this.opened.add(k); this.sound.door(); this.splash(dc.clone().setY(1.5), tool === 'sponge' ? '#8fd8ff' : tool === 'hammer' ? '#c8955a' : tool === 'scissors' ? '#ff8fb8' : '#ffcc33', 30);
          this.toast({ key: 'Click! The golden key opened the door 🔑', sponge: 'Scrub scrub! The sponge washed the goo away 🧽', hammer: 'Bonk! The boxes tumbled down 🔨', scissors: 'Snip snip! The ribbons are cut ✂️' }[tool]);
        } else if (this.doorHintT <= 0) { this.doorHintT = 3; this.toast(TOOLS[tool].hint); this.sound.locked(); }
        continue;
      }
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
  pathTo(from, to, smudge = false) {
    const W = this.L.W, H = this.L.H, k = (x, z) => z * W + x;
    const prev = new Map([[k(...from), -1]]), q = [from];
    while (q.length) {
      const [x, z] = q.shift();
      if (x === to[0] && z === to[1]) break;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        if (prev.has(k(nx, nz)) || this.blocked(nx, nz, smudge)) continue;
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
    const hidden = this.hidden || this.onSafe();
    const sees = !hidden && this.grace <= 0 && this.canSee(s);
    if (sees) { s.seenT = 2.5; if (s.state !== 'chase') { s.state = 'chase'; s.think = 0; this.sound.squeak(); } }
    else if (s.state === 'chase') { s.seenT -= dt; if (s.seenT <= 0 || hidden) { s.state = 'wander'; s.path = []; if (hidden) this.toast('Smudge can\'t see you! 🫥 You blended in.'); } }
    s.think -= dt;
    const here = this.tileOf(s.pos);
    if (s.state === 'chase' && s.think <= 0) { s.think = 0.4; s.path = this.pathTo(here, this.tileOf(this.player.pos), true) || []; }
    if (s.state === 'wander' && !s.path.length) {
      for (let t = 0; t < 12; t++) {
        const x = 1 + Math.floor(Math.random() * (this.L.W - 2)), z = 1 + Math.floor(Math.random() * (this.L.H - 2));
        if (this.blocked(x, z, true) || Math.abs(x - here[0]) + Math.abs(z - here[1]) > 14) continue;
        const p = this.pathTo(here, [x, z], true); if (p && p.length) { s.path = p; break; }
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
    animateStickman(s.mesh, moving ? Math.min(1, speed / 6) : 0, dt);
    s.mesh.position.y += 0;
    // caught → gentle grey splat back to the last bucket
    if (this.grace <= 0 && !this.onSafe() && !this.hidden && this.near(s.pos, 1.5)) this.splat();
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
    this.camYaw -= look.dx; this.camPitch = Math.max(-0.3, Math.min(1.1, this.camPitch + look.dy));
    if (this.input.zoom) { this.camDist = Math.max(4, Math.min(14, this.camDist + this.input.zoom)); this.input.zoom = 0; }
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
        this.toast(left ? `Brush! 🖌️ ${left} more to find. (You keep brushes even if you get splatted)` : 'All the brushes! 🌈 Go to the rainbow exit!', 2.8); this.hudSig = null;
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
    for (const [k, d] of this.doorMeshes) { const want = this.opened.has(k) ? 1 : 0; d.open += (want - d.open) * Math.min(1, dt * 4); d.g.position.y = -d.open * (WALL_H + 0.2); if (d.tool === 'sponge' || d.tool === 'hammer') d.g.scale.setScalar(1 - d.open * 0.6); d.g.visible = d.open < 0.98; }
    for (const w of Object.values(this.wallMeshes)) if (w.target) w.mat.color.lerp(w.target, Math.min(1, dt * 2.5));
    for (const d of this.decos) if (this.owned.has(d.color)) for (const m of d.mats) m.color.lerp(new THREE.Color(COLORS[d.color].hex), Math.min(1, dt * 2));
    for (const t of this.toolItems) { t.mesh.rotation.y += dt * 1.5; }
    for (const b of this.buckets) b.mesh.rotation.y += dt * 0.8;
    const act = this.currentAction();
    this.showAction(act);
    if (this.input.consumeUse() && act && act.go) act.go();
    this.setGhost(this.hidden);
    this.updateFx(dt);
    this.updateCamera(dt);
    this.updateChaseFx(dt);
    this.renderHud();
  }
  updateChaseFx(dt) {
    let closest = 999, chasing = false;
    for (const s of this.smudges) { if (s.state === 'chase') { chasing = true; closest = Math.min(closest, s.pos.distanceTo(this.player.pos)); } }
    if (chasing) { this.heartT = (this.heartT || 0) - dt; if (this.heartT <= 0) { this.heartT = closest < 12 ? 0.6 : 0.9; this.sound.heartbeat(closest < 12 ? 0.12 : 0.07); } }
    if (this.ui.vignette) this.ui.vignette.style.opacity = chasing ? (Math.max(0, 1 - closest / 26) * 0.55).toFixed(2) : '0';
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
  updateCamera(dt = 1 / 60) {
    const p = this.player.pos, target = new THREE.Vector3(p.x, 2.3, p.z);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    const solid = (x, y, z) => y < WALL_H && this.blocked(Math.floor(x / TILE), Math.floor(z / TILE));
    let dist = this.camDist;
    for (let t = 0.3; t <= this.camDist; t += 0.25) {
      const q = target.clone().addScaledVector(dir, t);
      if (solid(q.x, q.y, q.z) || solid(q.x + 0.25, q.y, q.z) || solid(q.x - 0.25, q.y, q.z) || solid(q.x, q.y, q.z + 0.25) || solid(q.x, q.y, q.z - 0.25)) { dist = Math.max(0.8, t - 0.35); break; }
    }
    this.camDistSmooth = this.camDistSmooth ? (dist < this.camDistSmooth ? dist : this.camDistSmooth + (dist - this.camDistSmooth) * Math.min(1, dt * 4)) : dist;
    const pos = target.clone().addScaledVector(dir, this.camDistSmooth);
    pos.y = Math.min(pos.y, WALL_H - 0.35);
    this.camera.position.copy(pos); this.camera.lookAt(target);
    this.avatar.visible = this.camDistSmooth > 1.4;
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
    const sig = [this.got.size, this.held, this.splats, this.tools.size].join('|');
    if (sig === this.hudSig) return; this.hudSig = sig;
    const col = this.held !== null ? COLORS[this.held] : null;
    this.ui.counters.innerHTML = `<div class="ctr"><span style="font-size:28px">🖌️</span><b>${this.got.size}/${this.brushes.length}</b></div>
      <div class="ctr"><span class="pswatch" style="background:${col ? col.hex : 'repeating-linear-gradient(45deg,#ccc 0 6px,#eee 6px 12px)'}"></span><b>${col ? col.name : 'No paint'}</b></div>
      <div class="ctr"><span style="font-size:22px">${this.chapter ? this.chapter.emoji : '🎨'}</span><b>${this.chapter ? this.chapter.name : 'Level ' + this.n}</b></div>
      ${this.tools.size ? `<div class="ctr"><span style="font-size:24px">${[...this.tools].map(t => TOOLS[t].emoji).join(' ')}</span></div>` : ''}`;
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
    if (this.ui.vignette) this.ui.vignette.style.opacity = '0';
    for (const el of [this.ui.splat, this.ui.phide]) if (el) { el.style.display = 'none'; el.classList.remove('show'); }
    this.ui.use.classList.remove('show'); this.ui.prompt.classList.remove('show');
    clearTimeout(this.toastTimer); window.__paint = null;
  }
}

/** Smudge's look: a bold black stick figure — hollow round head (white inside, thick black rim, no face),
 *  a body that widens towards the hips, thick arms with round fists, bent knees and wedge feet. */
function makeStickman(o = {}) {
  const g = new THREE.Group();
  const ink = new THREE.MeshStandardMaterial({ color: o.ink || '#16171b', roughness: 0.55 });
  const cap = (r, len) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), ink); m.castShadow = true; return m; };
  const pivot = (parent, x, y, z = 0) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };
  const rig = new THREE.Group(); g.add(rig);
  // body: narrow at the neck, wide at the hips
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.42, 1.5, 14), ink); body.position.y = 2.0; body.castShadow = true; rig.add(body);
  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ink); hips.position.y = 1.25; hips.castShadow = true; rig.add(hips);
  const neck = cap(0.1, 0.35); neck.position.y = 2.9; rig.add(neck);
  // hollow-looking head: white ball inside a slightly bigger black shell seen from the back = a thick rim from every side
  const head = new THREE.Group(); head.position.y = 3.55; rig.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 18), new THREE.MeshStandardMaterial({ color: o.head || '#ffffff', emissive: '#d8d8d8', roughness: 0.9 })); head.add(face);
  const rim = new THREE.Mesh(new THREE.SphereGeometry(0.64, 24, 18), new THREE.MeshBasicMaterial({ color: o.ink || '#16171b', side: THREE.BackSide })); head.add(rim);
  // legs: hip → knee → foot
  const leg = x => {
    const hip = pivot(rig, x, 1.2);
    const thigh = cap(0.15, 0.55); thigh.position.y = -0.4; hip.add(thigh);
    const knee = pivot(hip, 0, -0.8);
    const shin = cap(0.14, 0.5); shin.position.y = -0.36; knee.add(shin);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), ink);
    foot.scale.set(0.9, 0.7, 1.7); foot.position.set(0, -0.72, 0.18); foot.castShadow = true; knee.add(foot);
    return { hip, knee };
  };
  const L = leg(-0.2), Rr = leg(0.2);
  // arms: shoulder → elbow → round fist
  const arm = x => {
    const sh = pivot(rig, x, 2.65);
    const up = cap(0.11, 0.45); up.position.y = -0.32; sh.add(up);
    const el = pivot(sh, 0, -0.65);
    const lo = cap(0.1, 0.4); lo.position.y = -0.28; el.add(lo);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), ink); fist.scale.set(1, 1.1, 1); fist.position.y = -0.62; fist.castShadow = true; el.add(fist);
    return { sh, el };
  };
  const AL = arm(-0.22), AR = arm(0.22);
  AL.sh.rotation.z = -0.35; AR.sh.rotation.z = 0.35;
  g.userData = { rig, L, R: Rr, AL, AR, t: 0 };
  return g;
}
function animateStickman(g, speed, dt) {
  const u = g.userData; u.t += dt * (3 + speed * 9);
  const s = Math.sin(u.t), sw = s * 0.75 * speed;
  u.L.hip.rotation.x = sw; u.R.hip.rotation.x = -sw;
  u.L.knee.rotation.x = Math.max(0, -s) * 0.9 * speed + 0.08; u.R.knee.rotation.x = Math.max(0, s) * 0.9 * speed + 0.08;
  u.AL.sh.rotation.x = -sw * 1.1; u.AR.sh.rotation.x = sw * 1.1;
  u.AL.el.rotation.x = -0.5 - Math.abs(sw) * 0.4; u.AR.el.rotation.x = -0.5 - Math.abs(sw) * 0.4;
  u.rig.position.y = Math.abs(Math.cos(u.t)) * 0.1 * speed;
}

function emojiTex(e) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill();
  x.font = '80px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
