// Pawprint Clinic – one shift. Check patients in at the front desk, spot sneaky pretenders in
// costumes, scan patients, bring the right item from the shelves, and play the room mini-games.
// Gentle by design: no monsters, no "dying" — wrong guesses just get a giggle and a try-again.
import * as THREE from 'three';
import * as M from '../engine/models.js';
import * as C from './models.js';
import { SPECIES, SNEAKS, NAMES, ITEMS, SYMPTOMS, FIX_TOOLS, ROOMS, TELLS, UPGRADES, UNIFORMS, shiftConfig } from './data.js';

const R = 0.6;
const V = (x, z) => new THREE.Vector3(x, 0, z);
const pick = a => a[Math.floor(Math.random() * a.length)];
const WINDOW = V(0, 10.6);
const SEATS = [V(-3.5, 14), V(3.5, 14), V(-3.5, 18), V(3.5, 18), V(-6, 21), V(6, 21)];
const DOOR_IN = V(0, 23), OUTSIDE = V(0, 30);
const BED_Z = -14;
const SHELF_Z = 10, SHELF_XS = [11.5, 14.5, 17.5, 20.5, 23.5, 26.5];
const COCOA = V(-14, 8.6);

export class ClinicGame {
  constructor(app, state) {
    this.kind = 'clinic';
    this.app = app; this.input = app.input; this.ui = app.ui; this.sound = app.sound;
    this.state = state;
    this.shift = state.shift;
    this.cfg = shiftConfig(this.shift);
    this.up = id => state.upgrades[id] || 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 300);
    this.paused = false; this.finished = false; this.busy = false;
    this.time = 0;
    this.boxes = [];
    this.patients = []; this.spawned = 0; this.spawnT = 2; this.nextId = 1;
    this.tally = { helped: 0, spotted: 0, caught: 0, oops: 0, missed: 0, coins: 0, bonus: 0 };
    this.energy = 100; this.held = null;
    this.puddles = []; this.puddleT = 40 + Math.random() * 30;
    this.kitten = null;
    this.buildWorld();
    const uni = UNIFORMS.find(u => u.id === state.uniform) || UNIFORMS[0];
    this.avatar = M.makeAvatar({ ...app.profile.avatar, shirt: uni.shirt, pants: uni.pants }); this.scene.add(this.avatar);
    this.player = { pos: V(0, 3.5), vel: new THREE.Vector3(), yaw: Math.PI, grounded: true };
    this.camYaw = 0; this.camPitch = 0.8; this.camDist = 13;
    this.heldSprite = C.bubble('✋'); this.heldSprite.visible = false; this.heldSprite.position.y = 3.6; this.avatar.add(this.heldSprite);
    this.buildHud();
    if (Math.random() < 0.6 || this.shift === 1) this.hideKitten();
    this.toast(`Shift ${this.shift} — help ${this.cfg.patients} patients! 🐾`, 3.5);
    window.__clinic = this;
  }

  // ---------------------------------------------------------------- world
  buildWorld() {
    const s = this.scene;
    s.background = new THREE.Color('#3a2f6a');
    s.fog = new THREE.Fog('#3a2f6a', 70, 140);
    s.add(new THREE.HemisphereLight('#fff4e0', '#7a6a9a', 1.25));
    this.sun = new THREE.DirectionalLight('#ffe8c8', 1.2); this.sun.position.set(15, 40, 20); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 120 });
    s.add(this.sun);
    // floor tiles
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fx = fc.getContext('2d');
    fx.fillStyle = '#f3efe6'; fx.fillRect(0, 0, 64, 64); fx.fillStyle = '#e6dfd0'; fx.fillRect(0, 0, 32, 32); fx.fillRect(32, 32, 32, 32);
    const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(28, 24); ft.magFilter = THREE.NearestFilter; ft.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(56, 46), new THREE.MeshLambertMaterial({ map: ft }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 1); floor.receiveShadow = true; s.add(floor);
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ color: '#4a8a4a' }));
    outside.rotation.x = -Math.PI / 2; outside.position.y = -0.02; s.add(outside);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(5, 20), new THREE.MeshLambertMaterial({ color: '#c8c0b0' })); path.rotation.x = -Math.PI / 2; path.position.set(0, 0.01, 34); s.add(path);
    // stars in the evening sky
    const sg = new THREE.BufferGeometry(); const sp = [];
    for (let i = 0; i < 300; i++) { const a = Math.random() * Math.PI * 2, e = 0.2 + Math.random() * 1.2, r = 120; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    s.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.2, fog: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff6d8', fog: false })); moon.position.set(-50, 55, -90); s.add(moon);
    // walls (low so the camera sees over them)
    const H = 3.2, wallMat = new THREE.MeshLambertMaterial({ color: '#cfeee8' }), trim = new THREE.MeshLambertMaterial({ color: '#2bb5a8' });
    const wall = (x1, z1, x2, z2) => {
      const w = Math.max(0.3, Math.abs(x2 - x1)), d = Math.max(0.3, Math.abs(z2 - z1));
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallMat); m.position.set((x1 + x2) / 2, H / 2, (z1 + z2) / 2); m.castShadow = m.receiveShadow = true; s.add(m);
      const t = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.25, d + 0.02), trim); t.position.set((x1 + x2) / 2, H, (z1 + z2) / 2); s.add(t);
      this.boxes.push({ minX: (x1 + x2) / 2 - w / 2, maxX: (x1 + x2) / 2 + w / 2, minZ: (z1 + z2) / 2 - d / 2, maxZ: (z1 + z2) / 2 + d / 2 });
    };
    wall(-28, -22, 28, -22); wall(-28, -22, -28, 24); wall(28, -22, 28, 24);
    wall(-28, 24, -2.2, 24); wall(2.2, 24, 28, 24);
    for (const x of [-20, -12, -4, 4, 12, 20]) wall(x, -22, x, -5);
    // room front wall with door gaps
    let x0 = -28;
    for (const r of ROOMS.slice().sort((a, b) => a.x - b.x)) { wall(x0, -5, r.x - 1.7, -5); x0 = r.x + 1.7; }
    wall(x0, -5, 28, -5);
    // lobby side walls
    wall(-8, 8, -8, 24); wall(8, 8, 8, 24);
    // rooms
    this.rooms = ROOMS.map(r => ({ ...r, patient: null, bed: V(r.x, BED_Z) }));
    for (const r of this.rooms) {
      const bed = C.makeBed(r.color || '#7ec8ff'); bed.position.set(r.x, 0, BED_Z); s.add(bed);
      this.boxes.push({ minX: r.x - 1.6, maxX: r.x + 1.6, minZ: BED_Z - 2.5, maxZ: BED_Z + 2.5 });
      if (r.color) { const tint = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 16.6), new THREE.MeshLambertMaterial({ color: r.color, transparent: true, opacity: 0.25 })); tint.rotation.x = -Math.PI / 2; tint.position.set(r.x, 0.02, -13.5); s.add(tint); }
      const sign = C.makeSign(r.label, r.color || '#2bb5a8', 3.4); sign.position.set(r.x, H + 0.75, -4.8); s.add(sign);
      r.locked = r.from && this.shift < r.from;
      if (r.locked) {
        const tape = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 0.1), new THREE.MeshLambertMaterial({ color: '#ffd23f' }));
        tape.position.set(r.x, 1.5, -5); tape.rotation.z = 0.15; s.add(tape);
        const t2 = tape.clone(); t2.rotation.z = -0.15; s.add(t2);
        this.boxes.push({ minX: r.x - 1.7, maxX: r.x + 1.7, minZ: -5.2, maxZ: -4.8 });
        const soon = C.makeSign(`Opens on shift ${r.from}`, '#888888', 3.4); soon.position.set(r.x, 2.3, -4.7); s.add(soon);
      }
      // little machine per special room
      if (r.kind === 'xray') { const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 2), new THREE.MeshLambertMaterial({ color: '#dde' })); m.position.set(r.x, 3.4, BED_Z); s.add(m); }
      if (r.kind === 'heart') { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 0.8), new THREE.MeshLambertMaterial({ color: '#333' })); m.position.set(r.x - 2.6, 2.2, BED_Z + 1.5); s.add(m); const sc = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.7), new THREE.MeshBasicMaterial({ color: '#ff6b8a' })); sc.position.set(r.x - 2.6, 2.2, BED_Z + 1.91); s.add(sc); }
      if (r.kind === 'fix') { const t = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1), new THREE.MeshLambertMaterial({ color: '#ffb020' })); t.position.set(r.x - 2.8, 0.6, BED_Z); s.add(t); }
    }
    // front desk + gate
    this.desk = C.makeDesk(); this.desk.position.set(0, 0, 7); s.add(this.desk);
    this.boxes.push({ minX: -6, maxX: 6, minZ: 6, maxZ: 8 });
    this.gate = C.makeGate(12); this.gate.position.set(0, 3.4, 8.3); s.add(this.gate); this.gateT = 0;
    const deskSign = C.makeSign('Pawprint Clinic', '#2bb5a8', 6); deskSign.position.set(0, 5.6, 23.8); deskSign.rotation.y = Math.PI; s.add(deskSign);
    const deskSign2 = C.makeSign('Front Desk', '#2bb5a8', 4); deskSign2.position.set(0, 4.4, 8.5); s.add(deskSign2);
    for (const p of SEATS) { const ch = C.makeChair(pick(['#4aa3ff', '#ff8fb8', '#ffd23f', '#7ed957'])); ch.position.set(p.x, 0, p.z + 0.9); ch.rotation.y = Math.PI; s.add(ch); }
    for (const [x, z] of [[-7, 23], [7, 23], [-27, -21], [27, 23], [-27, 23]]) { const pl = C.makePlant(); pl.position.set(x, 0, z); s.add(pl); }
    // shelves
    this.shelves = Object.keys(ITEMS).map((id, i) => {
      const sh = C.makeShelf(ITEMS[id]); sh.position.set(SHELF_XS[i], 0, SHELF_Z); sh.rotation.y = Math.PI; s.add(sh);
      this.boxes.push({ minX: SHELF_XS[i] - 1.3, maxX: SHELF_XS[i] + 1.3, minZ: SHELF_Z - 0.7, maxZ: SHELF_Z + 0.8 });
      return { id, x: SHELF_XS[i], front: V(SHELF_XS[i], SHELF_Z - 1.8), mesh: sh };
    });
    const chart = C.makeChart(); chart.position.set(19, 6.2, SHELF_Z + 0.9); chart.rotation.y = Math.PI; s.add(chart);
    const supSign = C.makeSign('Supplies', '#ff9a3c', 4); supSign.position.set(19, 8.6, SHELF_Z + 0.9); supSign.rotation.y = Math.PI; s.add(supSign);
    // cocoa corner
    const cm = C.makeCocoaMachine(); cm.position.set(COCOA.x, 0, COCOA.z + 1.6); cm.rotation.y = Math.PI; s.add(cm);
    this.boxes.push({ minX: COCOA.x - 0.8, maxX: COCOA.x + 0.8, minZ: COCOA.z + 1, maxZ: COCOA.z + 2.2 });
    for (const x of [-18, -22]) { const ch = C.makeChair('#c0503a'); ch.position.set(x, 0, 14); s.add(ch); }
    const brSign = C.makeSign('Cocoa Corner', '#c0503a', 4.5); brSign.position.set(-18, 4.2, 10.5); brSign.rotation.y = Math.PI; s.add(brSign);
    // lamps (warm pools of light)
    for (const [x, z] of [[0, 0], [-16, 0], [16, 0], [0, 15], [19, 7], [-18, 12]]) { const l = new THREE.PointLight('#ffd9a0', 30, 18, 2); l.position.set(x, 6, z); s.add(l); }
    this.fx = [];
  }

  hideKitten() {
    const free = this.rooms.filter(r => !r.locked);
    const r = pick(free);
    const k = C.makeAnimal(SPECIES.kitten); k.scale.setScalar(0.45); k.position.set(r.x + 1.2, 0, BED_Z + 2.9); k.rotation.y = 0.5;
    this.scene.add(k); this.kitten = { mesh: k, pos: k.position.clone() };
  }

  // ---------------------------------------------------------------- patients
  spawnPatient(urgent = false) {
    const cfg = this.cfg;
    const disguise = pick(Object.keys(SPECIES));
    const pretend = !urgent && this.spawned > 0 && Math.random() < cfg.pretenderChance;
    const tells = TELLS.filter(t => t.from <= this.shift);
    const tell = pretend ? pick(tells) : null;
    const sneak = pretend ? pick(Object.keys(SNEAKS)) : null;
    const mesh = C.makeAnimal(SPECIES[disguise], tell && (tell.id === 'zipper' || tell.id === 'shoes' || tell.id === 'mismatch') ? tell.id : null);
    mesh.position.copy(urgent ? V(0, 26) : OUTSIDE);
    this.scene.add(mesh);
    const bub = C.bubble('🙂'); bub.position.y = 3.4; mesh.add(bub);
    const specials = this.rooms.filter(r => r.kind !== 'check' && !r.locked).map(r => r.kind);
    const p = {
      id: this.nextId++, name: pick(NAMES), species: disguise, sneak, tell, mesh, bub,
      state: 'arriving', path: [DOOR_IN.clone()], speed: urgent ? 7 : 4.5, arrived: this.time,
      patience: urgent ? this.cfg.patience * 0.6 : this.cfg.patience * (1 + this.up('chairs') * 0.35), maxPatience: 0,
      symptom: pick(Object.keys(SYMPTOMS)), special: specials.length && Math.random() < 0.4 ? pick(specials) : null,
      scanned: false, scanT: 0, miniDone: false, urgent, room: null, photo: null,
    };
    p.maxPatience = p.patience;
    if (urgent) { p.mesh.position.copy(V(0, 30)); this.toast(`🚑 Ambulance! ${p.name} needs help quickly — check them in!`, 3.5); this.sound.teleport(); }
    this.patients.push(p); this.spawned++;
    return p;
  }
  queue() { return this.patients.filter(p => p.state === 'queue' || p.state === 'arriving').sort((a, b) => (b.urgent - a.urgent) || a.arrived - b.arrived); }
  atWindow() { const q = this.queue()[0]; return q && q.state === 'queue' && q.mesh.position.distanceTo(WINDOW) < 0.6 ? q : null; }
  arrangeQueue() {
    this.queue().forEach((p, i) => {
      const spot = i === 0 ? WINDOW : SEATS[Math.min(i - 1, SEATS.length - 1)];
      if (p.state === 'arriving' && p.path.length) return;
      p.state = 'queue';
      const last = p.path.length ? p.path[p.path.length - 1] : p.mesh.position;
      if (last.distanceTo(spot) > 0.1) p.path = [spot.clone()];
    });
  }
  freeRoom(kind) { return this.rooms.find(r => !r.locked && !r.patient && r.kind === kind); }

  checkIn(p) {
    let room = p.special && this.freeRoom(p.special);
    if (!room) { room = this.freeRoom('check'); if (room) p.special = null; }
    if (!room) { this.toast('All rooms are busy! Help a patient first. 🛏️'); this.sound.locked(); return false; }
    room.patient = p; p.room = room; p.state = 'toRoom';
    p.path = [V(7, 10), V(7, 1), V(room.x, 1), V(room.x, -6), V(room.x, BED_Z + 0.5)];
    this.sound.beep();
    if (p.sneak) {
      // a pretender got in: it giggles and runs around until you shoo it out
      p.state = 'sneaking'; room.patient = null; p.room = null;
      p.path = [V(7, 10), V(7, 1)];
      this.tally.oops++;
      setTimeout(() => { if (!this.finished) { this.toast(`Hee hee! "${p.name}" was a sneaky ${SNEAKS[p.sneak].name} in a costume! Catch it! 🙌`, 4); C.setBubble(p.bub, '🤭', '#ffe066'); this.sound.squeak(); } }, 1200);
    } else this.toast(`${p.name} is going to ${room.label} ${p.urgent ? '🚑' : ''}`);
    this.closePhoto();
    return true;
  }
  reject(p) {
    this.gateT = 2.2; this.sound.door();
    p.state = 'leaving'; p.path = [DOOR_IN.clone(), OUTSIDE.clone()]; p.speed = 6;
    if (p.sneak) {
      this.tally.spotted++; this.give(15, `Great spotting! "${p.name}" was really a ${SNEAKS[p.sneak].name}! 🕵️`);
      C.setBubble(p.bub, '😅', '#ffe066'); this.state.spotted = (this.state.spotted || 0) + 1;
    } else {
      this.tally.oops++; this.toast(`Oh! ${p.name} was a real ${SPECIES[p.species].name}. Try to look carefully! 💛`, 3.5);
      C.setBubble(p.bub, '😢');
    }
    this.closePhoto();
  }
  sendHome(p, happy) {
    if (p.room) { p.room.patient = null; p.room = null; }
    p.state = 'leaving'; p.speed = 5;
    const x = p.mesh.position.x;
    p.path = [V(x, -6), V(x, 1), V(7, 1), V(7, 10), DOOR_IN.clone(), OUTSIDE.clone()];
    if (p.mesh.position.z > 4) p.path = [DOOR_IN.clone(), OUTSIDE.clone()];
    C.setBubble(p.bub, happy ? '❤️' : '😴', happy ? '#ffd0dc' : '#dddddd');
  }

  treat(p) {
    const bell = 1 + this.up('bell') * 0.25;
    const amt = Math.round((20 + this.shift * 3) * bell * (p.urgent ? 2 : 1));
    this.tally.helped++; this.state.helped = (this.state.helped || 0) + 1;
    this.give(amt, `${p.name} feels all better! ${p.urgent ? '🚑 Super fast! ' : ''}+🪙${amt}`);
    this.sound.good(); this.hearts(p.mesh.position);
    this.sendHome(p, true);
  }

  // ---------------------------------------------------------------- actions
  near(v, r) { const p = this.player.pos; return Math.hypot(p.x - v.x, p.z - v.z) < r; }
  atDesk() { const p = this.player.pos; return p.x > -7 && p.x < 7 && p.z > 1.5 && p.z < 6.3; }
  currentAction() {
    if (this.scanning) return { label: `🔬 Scanning… ${Math.round(this.scanning.scanT / this.scanTime() * 100)}%`, can: false };
    // patient in a room
    for (const r of this.rooms) {
      const p = r.patient; if (!p || p.state !== 'inRoom') continue;
      if (!this.near(V(r.x, BED_Z), 3.6)) continue;
      if (!p.scanned) return { label: `🔬 Scan ${p.name}`, go: () => { this.scanning = p; p.scanT = 0; this.sound.beep(); } };
      if (p.special && !p.miniDone) return { label: p.special === 'xray' ? '🦴 Start X-ray' : p.special === 'heart' ? '💓 Check heart' : '🛠️ Fix-it time!', go: () => this.openMini(p) };
      const need = ITEMS[SYMPTOMS[p.symptom].item];
      if (!this.held) return { label: `${p.name} needs ${need.icon} ${need.name}`, can: false };
      return { label: `Give ${ITEMS[this.held].icon} ${ITEMS[this.held].name}`, go: () => this.giveItem(p) };
    }
    // loose pretender
    for (const p of this.patients) if (p.state === 'sneaking' && this.near(p.mesh.position, 2.6)) return { label: `🙌 Shoo out the ${SNEAKS[p.sneak].name}`, go: () => this.shoo(p) };
    // shelves
    for (const s of this.shelves) if (this.near(s.front, 1.9)) return { label: `Take ${ITEMS[s.id].icon} ${ITEMS[s.id].name}`, go: () => { this.held = s.id; this.sound.key(); this.hudSig = null; } };
    if (this.near(COCOA, 2.4)) return { label: '☕ Drink cocoa', go: () => { this.energy = 100; this.sound.splash(); this.toast('Yum! Warm cocoa. You feel wide awake! ☕'); } };
    for (const pd of this.puddles) if (this.near(pd.position, 2.4)) return { label: '🧽 Mop up the puddle', go: () => this.mop(pd) };
    if (this.kitten && this.near(this.kitten.pos, 2.4)) return { label: '🐱 Pick up the lost kitten', go: () => this.foundKitten() };
    if (this.atDesk() && !this.atWindow() && this.queue().length === 0 && this.spawned < this.cfg.patients) return { label: '🔔 Ring the bell for the next patient', go: () => { this.spawnT = 0; this.sound.cheese(); } };
    return null;
  }
  scanTime() { return 3 / (1 + this.up('scanner') * 0.5); }
  giveItem(p) {
    const right = SYMPTOMS[p.symptom].item === this.held;
    this.held = null; this.hudSig = null;
    if (right) this.treat(p);
    else { p.patience -= 8; this.sound.locked(); this.toast(`Hmm, not that one! Look at the chart near the shelves. 🤔`); C.setBubble(p.bub, '🤔'); setTimeout(() => this.moodBubble(p), 1200); }
  }
  shoo(p) {
    p.state = 'leaving'; p.speed = 7; p.path = [V(7, 1), V(7, 10), DOOR_IN.clone(), OUTSIDE.clone()];
    if (p.mesh.position.z > 4) p.path = [DOOR_IN.clone(), OUTSIDE.clone()];
    this.tally.caught++; this.give(10, `Shoo! The ${SNEAKS[p.sneak].name} waddles home. 🙌 +🪙10`);
    C.setBubble(p.bub, '😅', '#ffe066'); this.sound.jump();
  }
  mop(pd) { this.scene.remove(pd); this.puddles.splice(this.puddles.indexOf(pd), 1); this.give(5, 'Squeaky clean! 🧽 +🪙5'); this.sound.splash(); }
  foundKitten() {
    this.scene.remove(this.kitten.mesh); this.kitten = null; this.tally.bonus += 25;
    this.give(25, 'You found a lost kitten! 🐱 It\'s going back to its family. +🪙25'); this.sound.win();
  }
  give(n, msg) { this.tally.coins += n; if (msg) this.toast(msg, 3); this.hudSig = null; }
  moodBubble(p) {
    if (p.state === 'leaving' || p.state === 'gone') return;
    const k = p.patience / p.maxPatience;
    if (p.state === 'inRoom' && p.scanned && !(p.special && !p.miniDone)) { C.setBubble(p.bub, SYMPTOMS[p.symptom].icon, k > 0.25 ? '#ffffff' : '#ffd0d0'); return; }
    if (p.state === 'inRoom' && p.scanned && p.special) { C.setBubble(p.bub, p.special === 'xray' ? '🦴' : p.special === 'heart' ? '💓' : '🛠️', '#e8f4ff'); return; }
    C.setBubble(p.bub, p.state === 'sneaking' ? '🤭' : k > 0.5 ? '🙂' : k > 0.2 ? '😐' : '😟', p.state === 'sneaking' ? '#ffe066' : '#ffffff');
  }
  hearts(pos) {
    const g = new THREE.Group(); g.position.copy(pos); g.userData.life = 1.5;
    for (let i = 0; i < 8; i++) { const h = C.bubble('❤️', 'rgba(0,0,0,0)'); h.scale.setScalar(0.7); h.position.set(0, 2.5, 0); h.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, 4 + Math.random() * 2, (Math.random() - 0.5) * 3); g.add(h); }
    this.scene.add(g); this.fx.push(g);
  }

  // ---------------------------------------------------------------- photo & security camera
  snapshot(p, mode) {
    if (!this.snap) {
      this.snap = { rt: new THREE.WebGLRenderTarget(256, 256), scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(40, 1, 0.1, 50) };
      this.snap.scene.add(new THREE.HemisphereLight('#ffffff', '#888888', 2));
      const d = new THREE.DirectionalLight('#ffffff', 1.5); d.position.set(2, 5, 6); this.snap.scene.add(d);
    }
    const { rt, scene, cam } = this.snap;
    scene.background = new THREE.Color(mode === 'photo' ? '#bfe8ff' : '#1a2a1a');
    const reveal = p.tell && p.tell.how === mode;
    const tellAcc = p.tell && ['zipper', 'shoes', 'mismatch'].includes(p.tell.id) ? p.tell.id : null;
    const m = reveal ? C.makeAnimal(SNEAKS[p.sneak]) : C.makeAnimal(SPECIES[p.species], tellAcc);
    scene.add(m);
    if (mode === 'photo') { cam.position.set(0, 2.2, 6); cam.lookAt(0, 1.4, 0); m.rotation.y = 0.25; }
    else { cam.position.set(4, 6.5, 5); cam.lookAt(0, 1.2, 0); m.rotation.y = 0.5; }
    const r = this.app.renderer;
    r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null);
    const px = new Uint8Array(256 * 256 * 4); r.readRenderTargetPixels(rt, 0, 0, 256, 256, px);
    scene.remove(m);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const img = x.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let i = 0; i < 256 * 4; i++) img.data[(255 - y) * 256 * 4 + i] = px[y * 256 * 4 + i];
    if (mode === 'camera') for (let i = 0; i < img.data.length; i += 4) { const l = (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3; img.data[i] = l * 0.6; img.data[i + 1] = Math.min(255, l * 1.2 + 10); img.data[i + 2] = l * 0.6; }
    x.putImageData(img, 0, 0);
    if (mode === 'camera') { x.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < 256; y += 4) x.fillRect(0, y, 256, 1); x.fillStyle = '#9f9'; x.font = 'bold 18px monospace'; x.fillText('CAM 1 ● REC', 10, 24); }
    else { x.strokeStyle = '#fff'; x.lineWidth = 12; x.strokeRect(0, 0, 256, 256); }
    return c.toDataURL();
  }
  closePhoto() { this.photoFor = null; this.photoMode = null; this.deskSig = null; }

  // ---------------------------------------------------------------- mini-games
  openMini(p) {
    this.busy = true; this.input.reset();
    const el = document.createElement('div'); el.id = 'cmini'; el.className = 'screen dim fadein';
    document.body.appendChild(el); this.miniEl = el;
    const done = () => {
      this.closeMini(); p.miniDone = true; this.sound.good();
      if (p.special === 'fix') { this.treat(p); return; }
      this.toast(p.special === 'xray' ? `X-ray done! It shows ${p.name} is ${SYMPTOMS[p.symptom].name.toLowerCase()} ${SYMPTOMS[p.symptom].icon}` : `Heart check done! ${p.name} is ${SYMPTOMS[p.symptom].name.toLowerCase()} ${SYMPTOMS[p.symptom].icon}`, 3.5);
      this.moodBubble(p);
    };
    const later = () => { this.closeMini(); };
    if (p.special === 'xray') this.miniXray(el, done, later);
    else if (p.special === 'heart') this.miniHeart(el, done, later);
    else this.miniFix(el, done, later);
  }
  closeMini() { if (this.miniEl) this.miniEl.remove(); this.miniEl = null; clearInterval(this.miniTimer); clearTimeout(this.miniTimeout); this.busy = false; this.input.reset(); }
  miniShell(el, title, sub, body, later) {
    el.innerHTML = `<div class="panel minipanel"><h2>${title}</h2><p class="note" id="msub">${sub}</p>${body}<div class="row" style="margin-top:12px"><button class="btn alt small" id="mlater">Do it later</button></div></div>`;
    el.querySelector('#mlater').onclick = later;
    el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  }
  miniXray(el, done, later) {
    const colors = ['#ff5a5a', '#4aa3ff', '#7ed957', '#ffd23f'];
    const len = Math.min(3 + Math.floor(this.shift / 3), 6);
    const seq = Array.from({ length: len }, () => Math.floor(Math.random() * 4));
    this.miniShell(el, '🦴 X-ray', 'Watch the lights, then tap them in the same order!', `<div class="simon">${colors.map((c, i) => `<button data-i="${i}" style="background:${c}"></button>`).join('')}</div>`, later);
    const pads = [...el.querySelectorAll('.simon button')], sub = el.querySelector('#msub');
    let input = [], locked = true;
    const flash = (i, ms = 380) => { pads[i].classList.add('lit'); this.sound.tone(300 + i * 120, 0.25, { type: 'triangle', vol: 0.15 }); setTimeout(() => pads[i].classList.remove('lit'), ms); };
    const play = () => { locked = true; input = []; sub.textContent = 'Watch…'; seq.forEach((v, k) => { this.miniTimeout = setTimeout(() => flash(v), 700 + k * 650); }); this.miniTimeout = setTimeout(() => { locked = false; sub.textContent = 'Your turn! Tap the same order.'; }, 700 + seq.length * 650); };
    pads.forEach(b => b.onclick = () => {
      if (locked) return; const i = +b.dataset.i; flash(i, 200); input.push(i);
      if (seq[input.length - 1] !== i) { sub.textContent = 'Oops! Watch again 👀'; locked = true; setTimeout(play, 900); return; }
      if (input.length === seq.length) { sub.textContent = 'Perfect! 🎉'; locked = true; setTimeout(done, 700); }
    });
    play();
  }
  miniHeart(el, done, later) {
    this.miniShell(el, '💓 Heart check', 'Tap the hearts ❤️ to fill the meter. Skip the rain clouds ☁️!', `<div class="hmeter"><i id="hfill"></i></div><div class="harea" id="harea"></div>`, later);
    const area = el.querySelector('#harea'), fill = el.querySelector('#hfill');
    let pct = 0;
    const set = v => { pct = Math.max(0, Math.min(100, v)); fill.style.width = pct + '%'; if (pct >= 100) { clearInterval(this.miniTimer); setTimeout(done, 400); } };
    this.miniTimer = setInterval(() => {
      const cloud = Math.random() < 0.3;
      const b = document.createElement('button'); b.className = 'hitem'; b.textContent = cloud ? '☁️' : '❤️';
      b.style.left = (5 + Math.random() * 80) + '%'; b.style.top = (5 + Math.random() * 70) + '%';
      b.onclick = () => { b.remove(); if (cloud) { set(pct - 10); this.sound.locked(); } else { set(pct + 14); this.sound.beep(); } };
      area.appendChild(b); setTimeout(() => b.remove(), 1900);
    }, 550);
  }
  miniFix(el, done, later) {
    const round = () => {
      const order = [...FIX_TOOLS].sort(() => Math.random() - 0.5).slice(0, 3);
      let k = 0, t = 30;
      this.miniShell(el, '🛠️ Fix-it Room', 'Use the tools in this order:', `<div class="forder">${order.map((o, i) => `<span data-k="${i}">${o.icon}</span>`).join('<b>→</b>')}</div><div class="ftimer"><i id="ftime"></i></div><div class="ftools">${FIX_TOOLS.map(o => `<button data-id="${o.id}">${o.icon}<small>${o.name}</small></button>`).join('')}</div>`, later);
      const steps = [...el.querySelectorAll('.forder span')], bar = el.querySelector('#ftime');
      el.querySelectorAll('.ftools button').forEach(b => b.onclick = () => {
        if (b.dataset.id === order[k].id) { steps[k].classList.add('ok'); this.sound.beep(); k++; if (k === order.length) { clearInterval(this.miniTimer); setTimeout(done, 500); } }
        else { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); this.sound.locked(); }
      });
      clearInterval(this.miniTimer);
      this.miniTimer = setInterval(() => { t -= 0.1; bar.style.width = (t / 30 * 100) + '%'; if (t <= 0) { clearInterval(this.miniTimer); this.toast('Out of time — let\'s try again! 💪'); round(); } }, 100);
    };
    round();
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.busy) return;
    if (this.input.consumePause()) this.app.togglePause();
    if (this.paused || this.finished) return;
    this.time += dt;
    const look = this.input.consumeLook();
    this.camYaw -= look.dx; this.camPitch = Math.max(0.35, Math.min(1.25, this.camPitch + look.dy));
    if (look.dx || look.dy) this.lookT = 2.5; else this.lookT = Math.max(0, (this.lookT || 0) - dt);
    // desk view: turn round to face the animal at the window so you can look for clues
    const deskView = this.atDesk() && this.atWindow();
    if (!this.lookT) {
      const wantYaw = deskView ? Math.PI : null;
      if (wantYaw !== null) {
        let d = wantYaw - this.camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        this.camYaw += d * Math.min(1, dt * 3);
        this.camPitch += (0.62 - this.camPitch) * Math.min(1, dt * 3);
        this.camDist += (9 - this.camDist) * Math.min(1, dt * 3);
      } else if (this.wasDesk) { this.camPitch = Math.max(this.camPitch, 0.7); this.camDist = Math.max(this.camDist, 12); }
    }
    this.wasDesk = deskView;
    if (this.input.zoom) { this.camDist = Math.max(7, Math.min(22, this.camDist + this.input.zoom)); this.input.zoom = 0; }
    this.updatePlayer(dt);
    // spawning
    const active = this.patients.filter(p => p.state !== 'gone');
    const waiting = this.queue().length;
    this.spawnT -= dt;
    if (this.spawned < this.cfg.patients && this.spawnT <= 0 && waiting < this.cfg.maxWaiting) {
      this.spawnT = this.cfg.spawnEvery;
      this.spawnPatient(this.cfg.ambulance && this.spawned > 1 && Math.random() < 0.18);
    }
    this.arrangeQueue();
    for (const p of this.patients) this.updatePatient(p, dt);
    // scanning
    if (this.scanning) {
      const p = this.scanning;
      if (!p.room || !this.near(p.room.bed, 3.8)) { this.scanning = null; this.toast('Stay next to the bed while scanning 🔬'); }
      else { p.scanT += dt; if (p.scanT >= this.scanTime()) { p.scanned = true; this.scanning = null; this.sound.cheese(); this.moodBubble(p); this.afterScan(p); } }
    }
    // events
    if (this.cfg.puddles) { this.puddleT -= dt; if (this.puddleT <= 0 && this.puddles.length < 2) { this.puddleT = 50 + Math.random() * 40; const pd = C.makePuddle(); pd.position.set(-20 + Math.random() * 40, 0.03, -3 + Math.random() * 6); this.scene.add(pd); this.puddles.push(pd); this.toast('Splash! Someone spilled water in the hallway 💧'); } }
    // sleepy meter
    this.energy -= dt * 100 / (150 + this.up('cocoa') * 60);
    if (this.energy <= 0) { this.energy = 0; this.endShift('sleepy'); return; }
    // finished?
    if (this.spawned >= this.cfg.patients && active.length === 0) { this.endShift('done'); return; }
    if (this.gateT > 0) { this.gateT -= dt; this.gate.position.y = this.gateT > 0.6 ? Math.max(0, this.gate.position.y - dt * 10) : Math.min(3.4, this.gate.position.y + dt * 6); }
    this.gate.visible = this.gate.position.y < 3.35;
    // shelf hint glow
    for (const s of this.shelves) {
      const want = this.cfg.hints && this.rooms.some(r => r.patient && r.patient.scanned && (!r.patient.special || r.patient.miniDone) && SYMPTOMS[r.patient.symptom].item === s.id) && this.held !== s.id;
      s.mesh.userData.glow.visible = want; if (want) s.mesh.userData.glow.material.opacity = 0.5 + Math.sin(this.time * 6) * 0.35;
    }
    if (this.kitten) this.kitten.mesh.rotation.y = 0.5 + Math.sin(this.time * 2) * 0.3;
    const act = this.currentAction();
    this.showAction(act);
    if (this.input.consumeUse() && act && act.go && act.can !== false) act.go();
    this.updateFx(dt);
    this.updateCamera();
    this.renderHud();
  }
  afterScan(p) {
    if (p.special) this.toast(p.special === 'xray' ? `${p.name} needs an X-ray! 🦴` : p.special === 'heart' ? `Let's check ${p.name}'s heart! 💓` : `${p.name} needs a little fix-up! 🛠️`, 3);
    else this.toast(`${p.name} is ${SYMPTOMS[p.symptom].name.toLowerCase()} ${SYMPTOMS[p.symptom].icon} — bring ${ITEMS[SYMPTOMS[p.symptom].item].icon} from the shelves!`, 3.5);
  }

  updatePatient(p, dt) {
    if (p.state === 'gone') return;
    const pos = p.mesh.position;
    let moving = false;
    if (p.path.length) {
      const tgt = p.path[0]; const dx = tgt.x - pos.x, dz = tgt.z - pos.z, d = Math.hypot(dx, dz);
      let speed = p.speed;
      if (this.puddles.some(pd => Math.hypot(pd.position.x - pos.x, pd.position.z - pos.z) < 1.6)) speed *= 0.6;
      if (d < 0.08) { p.path.shift(); }
      else { const st = Math.min(d, speed * dt); pos.x += dx / d * st; pos.z += dz / d * st; p.mesh.rotation.y = Math.atan2(dx, dz); moving = true; }
    }
    if (!p.path.length) {
      if (p.state === 'arriving') p.state = 'queue';
      else if (p.state === 'toRoom') { p.state = 'inRoom'; p.mesh.position.y = 1.2; p.mesh.rotation.y = Math.PI; this.moodBubble(p); }
      else if (p.state === 'leaving') { p.state = 'gone'; this.scene.remove(p.mesh); return; }
      else if (p.state === 'queue') p.mesh.rotation.y = Math.PI;
      else if (p.state === 'sneaking') { p.path = [V(-24 + Math.random() * 48, -3 + Math.random() * 7)]; p.speed = 3.5; }
    }
    if (p.state !== 'inRoom') p.mesh.position.y = 0;
    C.animateAnimal(p.mesh, moving, dt);
    // patience (only while waiting for you)
    if (p.state === 'queue' || (p.state === 'inRoom' && this.scanning !== p)) {
      const sneaky = this.patients.some(q => q.state === 'sneaking');
      p.patience -= dt * (sneaky ? 1.5 : 1);
      if (Math.floor(p.patience) !== p.lastP) { p.lastP = Math.floor(p.patience); if (p.lastP % 3 === 0) this.moodBubble(p); }
      if (p.patience <= 0) {
        if (p.sneak && p.state === 'queue') { p.state = 'leaving'; p.path = [DOOR_IN.clone(), OUTSIDE.clone()]; return; }
        this.tally.missed++; this.toast(`${p.name} got tired of waiting and went home to rest 😴`, 3); this.sendHome(p, false);
      }
    }
  }

  updatePlayer(dt) {
    const p = this.player, inp = this.input;
    const fwd = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = fwd.multiplyScalar(inp.move.y).add(right.multiplyScalar(inp.move.x));
    const mag = Math.min(1, wish.length());
    let speed = (inp.sprint ? 13 : 9) * (1 + this.up('skates') * 0.15) * mag;
    if (this.puddles.some(pd => this.near(pd.position, 1.6))) speed *= 0.6;
    if (mag > 0.01) wish.normalize();
    p.vel.x += (wish.x * speed - p.vel.x) * Math.min(1, 14 * dt);
    p.vel.z += (wish.z * speed - p.vel.z) * Math.min(1, 14 * dt);
    if (mag > 0.1) { const want = Math.atan2(wish.x, wish.z); let d = want - p.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; p.yaw += d * Math.min(1, dt * 14); }
    if (inp.consumeJump() && p.grounded) { p.vel.y = 12; p.grounded = false; this.sound.jump(); }
    p.vel.y -= 40 * dt;
    const blocked = (x, z) => this.boxes.some(b => x > b.minX - R && x < b.maxX + R && z > b.minZ - R && z < b.maxZ + R);
    const nx = p.pos.x + p.vel.x * dt, nz = p.pos.z + p.vel.z * dt;
    if (!blocked(nx, p.pos.z)) p.pos.x = nx;
    if (!blocked(p.pos.x, nz)) p.pos.z = nz;
    p.pos.x = THREE.MathUtils.clamp(p.pos.x, -27.3, 27.3); p.pos.z = THREE.MathUtils.clamp(p.pos.z, -21.3, 23.3);
    p.pos.y += p.vel.y * dt;
    if (p.pos.y <= 0) { p.pos.y = 0; p.vel.y = 0; p.grounded = true; }
    this.avatar.position.copy(p.pos); this.avatar.rotation.y = p.yaw;
    M.animateAvatar(this.avatar, Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 12), p.grounded, dt);
    this.heldSprite.visible = !!this.held;
    if (this.held && this.heldSprite.userData.item !== this.held) { C.setBubble(this.heldSprite, ITEMS[this.held].icon); this.heldSprite.userData.item = this.held; }
  }
  updateCamera() {
    const p = this.player.pos;
    const target = new THREE.Vector3(p.x, p.y + 2.2, p.z);
    // at the desk, look past yourself at the patient
    this.deskBlend = THREE.MathUtils.lerp(this.deskBlend || 0, this.wasDesk && !this.lookT ? 1 : 0, 0.08);
    target.lerp(new THREE.Vector3(WINDOW.x, 1.2, WINDOW.z - 1), this.deskBlend * 0.75);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    this.camera.position.copy(target).addScaledVector(dir, this.camDist);
    this.camera.lookAt(target);
  }
  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const g = this.fx[i]; g.userData.life -= dt;
      g.children.forEach(d => { d.userData.v.y -= 6 * dt; d.position.addScaledVector(d.userData.v, dt); });
      if (g.userData.life <= 0) { this.scene.remove(g); this.fx.splice(i, 1); }
    }
  }

  endShift(why) {
    if (this.finished) return;
    this.finished = true; this.closeMini();
    const t = this.tally;
    const mistakes = t.oops + t.missed;
    const stars = why === 'sleepy' ? Math.max(1, t.helped >= this.cfg.patients / 2 ? 2 : 1) : mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
    const bonus = stars * 20 + this.shift * 5;
    t.coins += bonus; t.shiftBonus = bonus; t.stars = stars; t.why = why;
    const st = this.state;
    st.coins += t.coins;
    st.stars[this.shift] = Math.max(st.stars[this.shift] || 0, stars);
    st.best = Math.max(st.best || 0, this.shift);
    if (why === 'done') st.shift = this.shift + 1;
    this.app.saveClinic(st);
    this.sound.win();
    this.ui.use.classList.remove('show'); this.ui.prompt.classList.remove('show');
    this.app.showClinicEnd(this, t);
  }

  // ---------------------------------------------------------------- HUD
  buildHud() {
    const hud = this.ui.hud;
    this.ui.cdesk = hud.querySelector('#cdesk') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'cdesk' }));
    this.ui.cheld = hud.querySelector('#cheld') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'cheld' }));
    this.ui.cdesk.style.display = this.ui.cheld.style.display = '';
    this.ui.cdesk.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    this.ui.cdesk.onclick = e => {
      const b = e.target.closest('[data-d]'); if (!b) return;
      const p = this.atWindow(); if (!p) return;
      const a = b.dataset.d;
      if (a === 'photo' || a === 'camera') { this.photoFor = p.id; this.photoMode = a; this.photoImg = this.snapshot(p, a); this.sound.tone(1800, 0.05, { type: 'square', vol: 0.08 }); this.deskSig = null; }
      if (a === 'in') this.checkIn(p);
      if (a === 'no') this.reject(p);
    };
    this.ui.hud.classList.add('clinic');
  }
  renderHud() {
    const t = this.tally, done = t.helped + t.spotted + t.missed + t.oops - t.caught * 0;
    const sig = [this.tally.coins, this.held, Math.round(this.energy), this.patientsLeft()].join('|');
    if (sig !== this.hudSig) {
      this.hudSig = sig;
      const low = this.energy < 25;
      this.ui.counters.innerHTML = `<div class="ctr"><span style="font-size:28px">🪙</span><b>${(this.state.coins + this.tally.coins).toLocaleString()}</b></div>
        <div class="ctr"><span style="font-size:26px">🐾</span><b>${this.patientsLeft()} left</b></div>
        <div class="ctr energy ${low ? 'low' : ''}"><span style="font-size:24px">${low ? '🥱' : '😊'}</span><div class="ebar"><i style="width:${this.energy}%"></i></div></div>`;
      this.ui.cheld.innerHTML = this.held ? `<span>${ITEMS[this.held].icon}</span><small>Holding ${ITEMS[this.held].name}</small>` : '';
      this.ui.cheld.style.display = this.held ? '' : 'none';
    }
    // desk panel
    const p = this.atDesk() ? this.atWindow() : null;
    const dsig = p ? [p.id, this.photoFor, this.photoMode].join('|') : 'none';
    if (dsig === this.deskSig) return;
    this.deskSig = dsig;
    if (!p) { this.ui.cdesk.classList.remove('show'); return; }
    if (this.photoFor !== p.id) { this.photoFor = null; this.photoMode = null; }
    const img = this.photoFor === p.id ? `<img src="${this.photoImg}" class="${this.photoMode}">` : `<div class="noimg">${this.shift >= 2 ? '📷' : '👀'}</div>`;
    this.ui.cdesk.innerHTML = `${img}<div class="dinfo"><b>${p.name}</b> the ${SPECIES[p.species].name}${p.urgent ? ' 🚑' : ''}
      <small>${this.shift === 1 ? 'Look closely! Costume zippers, sneakers or odd ears mean a sneaky pretender.' : 'Look closely, take a photo' + (this.shift >= 3 ? ' and check the camera' : '') + '!'}</small>
      <div class="drow">${this.shift >= 2 ? '<button class="btn small alt" data-d="photo">📷 Photo</button>' : ''}${this.shift >= 3 ? '<button class="btn small alt" data-d="camera">📺 Camera</button>' : ''}
      <button class="btn small" data-d="in">✅ Check in</button><button class="btn small warn" data-d="no">🚪 Not today!</button></div></div>`;
    this.ui.cdesk.classList.add('show');
  }
  patientsLeft() { return this.cfg.patients - this.patients.filter(p => p.state === 'gone' || p.state === 'leaving').length; }
  showAction(act) {
    const btn = this.ui.use;
    if (act) {
      btn.classList.add('show'); btn.classList.toggle('locked', act.can === false);
      btn.querySelector('span').textContent = act.label;
      this.ui.prompt.textContent = (this.input.isTouch ? '' : '[E] ') + act.label; this.ui.prompt.classList.add('show');
    } else { btn.classList.remove('show'); this.ui.prompt.classList.remove('show'); }
  }
  toast(msg, secs = 2.6) {
    const t = this.ui.toast; t.textContent = msg; t.classList.add('show');
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => t.classList.remove('show'), secs * 1000);
  }
  persist() { /* progress is saved at the end of each shift */ }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.closeMini();
    this.ui.hud.classList.remove('clinic');
    for (const el of [this.ui.cdesk, this.ui.cheld]) if (el) { el.style.display = 'none'; el.classList.remove('show'); }
    this.ui.use.classList.remove('show'); this.ui.prompt.classList.remove('show');
    clearTimeout(this.toastTimer);
    if (this.snap) this.snap.rt.dispose();
    window.__clinic = null;
  }
}
export { UPGRADES, UNIFORMS };
