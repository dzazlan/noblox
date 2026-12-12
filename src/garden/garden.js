// Garden Grove – one play session. Growth is based on real timestamps, so the garden keeps
// growing while the game is closed.
import * as THREE from 'three';
import * as M from '../engine/models.js';
import * as G from './models.js';
import { Neighbour, PLOT_GAP, nameTag } from './neighbor.js';
import { CROPS, crop, RARITY, WEATHER, GEAR, PETS, BED_PRICES, VARIANTS, MUTATIONS, fruitValue, rollFruit, addMutation, fruitLabel, START, QUESTS, MAX_BEDS } from './data.js';

const CELL = 2, COLS = 8, ROWS = 5;
const R = 0.6;
const now = () => Date.now();

export function newGardenState() {
  return {
    v: 3, coins: START.coins, seeds: {}, gear: { shovel: 1 }, beds: START.beds,
    plants: [], inventory: [], sprinklers: [], eggs: [], pets: [], pet: null,
    weather: { id: 'sunny', until: 0 }, shop: { slot: -1, bought: {} }, lastSeen: now(), pupAt: now(), stats: { harvested: 0, earned: 0 },
  };
}

function seeded(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }

export class GardenGame {
  constructor(app, state) {
    this.net = app.net; this.neighbours = new Map(); this.poseT = 0;
    this.kind = 'garden';
    this.app = app; this.input = app.input; this.ui = app.ui; this.sound = app.sound;
    this.state = state;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 500);
    this.paused = false; this.finished = false;
    this.time = 0; this.tick = 0; this.saveT = 0;
    this.selected = 0;
    this.plantMeshes = new Map();
    this.buildWorld();
    this.player = { pos: new THREE.Vector3(0, 0, -14), vel: new THREE.Vector3(), yaw: Math.PI, grounded: true };
    this.avatar = M.makeAvatar(app.profile.avatar); this.scene.add(this.avatar);
    this.camYaw = 0; this.camPitch = 0.55; this.camDist = 12;
    this.pickups = []; this.butterflies = []; this.pickupT = 3; this.flyT = 8;
    if (!state.v || state.v < 2) { state.coins += 500; this.gift500 = true; }
    if (!state.v || state.v < 3) { // bigger beds: remap old 6x4 cells to 8x5, at least 4 beds
      for (const p of state.plants) { const cx = p.cell % 6, cz = Math.floor(p.cell / 6); p.cell = cz * COLS + cx; }
      state.beds = Math.max(START.beds, state.beds);
      state.v = 3;
    }
    if (!state.quest || (state.quest.type === 'water' && !(state.gear.can >= 4))) this.newQuest();
    this.buildChest();
    this.ui.hud.classList.add('garden');
    this.buildHud();
    this.syncShop();
    this.welcomeBack();
    if (!this.state.weather.until || this.state.weather.until < now()) this.rollWeather(true);
    this.applyWeatherLook();
    this.refreshPlants(true);
    this.refreshPet();
    // family multiplayer
    this.unsub = this.net.on((ev, d) => this.onNet(ev, d));
    if (this.net.online) { this.onNet('roster', this.net.roster); }
    window.__garden = this;
  }

  // ---------------------------------------------------------------- multiplayer
  offsetFor(slot) { return (slot - this.net.mySlot()) * PLOT_GAP; }
  onNet(ev, d) {
    if (ev === 'roster') {
      const ids = new Set();
      for (const r of d) {
        if (r.id === this.net.myId) continue;
        ids.add(r.id);
        const off = this.offsetFor(r.slot);
        let nb = this.neighbours.get(r.id);
        if (nb && nb.ox !== off) { nb.dispose(); this.neighbours.delete(r.id); nb = null; }
        if (!nb) { nb = new Neighbour(this.scene, r, off); this.neighbours.set(r.id, nb); this.toast(`🏡 ${r.name} is your neighbour now! Their garden is ${off > 0 ? 'to the right' : 'to the left'} →`, 4); }
      }
      for (const [id, nb] of this.neighbours) if (!ids.has(id)) { nb.dispose(); this.neighbours.delete(id); this.toast(`${nb.info.name} went home.`); }
      if (ids.size) { this.sendGarden(true); this.sendPose(); }
      this.renderNetHud();
    } else if (ev === 'msg') {
      const nb = this.neighbours.get(d.from);
      if (d.t === 'pose' && nb) nb.setPose(d);
      else if (d.t === 'garden' && nb) nb.setGarden(d);
      else if (d.t === 'emote' && nb) { nb.emote(d.e); this.sound.beep(); }
      else if (d.t === 'water') {
        const pl = this.plantAt(d.b, d.c); if (!pl) return;
        const c = crop(pl.crop);
        pl.boost = (pl.boost || 0) + Math.max(8, c.grow * 0.06);
        if (pl.fruits) for (const f of pl.fruits) f.boost = (f.boost || 0) + Math.max(5, (c.regrow || 30) * 0.08);
        this.splash(this.cellCenter(pl.bed, pl.cell));
        this.toast(`💧 ${nb ? nb.info.name : 'Your neighbour'} watered your ${c.name}!`, 3); this.persist();
      }
    } else if (ev === 'status') {
      if (d.status === 'error' || (d.status === 'offline' && d.detail)) this.toast(d.detail || 'Connection problem', 3.5);
      this.renderNetHud();
      if (this.paused && this.app.gardenPauseOpen) this.app.showGardenPause();
    } else if (ev === 'closed') this.renderNetHud();
  }
  snapshot() {
    return { t: 'garden', now: now(), beds: this.state.beds, plants: this.state.plants.map(p => ({ b: p.bed, c: p.cell, k: p.crop, t: p.plantedAt, bo: p.boost || 0, f: p.fruit, fr: p.fruits })) };
  }
  sendGarden(force) {
    if (!this.net.online || !this.neighbours.size) return;
    clearTimeout(this.gardenSendT);
    const go = () => this.net.send(this.snapshot());
    if (force) go(); else this.gardenSendT = setTimeout(go, 800);
  }
  sendPose() {
    const p = this.player;
    this.net.send({ t: 'pose', x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(2), s: +Math.hypot(p.vel.x, p.vel.z).toFixed(1) });
  }
  emote(e) {
    if (!this.net.online) return;
    this.net.send({ t: 'emote', e });
    if (this.myBubble) this.avatar.remove(this.myBubble);
    this.myBubble = nameTag(e); this.myBubble.scale.set(3, 0.75, 1); this.myBubble.position.y = 4.4; this.avatar.add(this.myBubble);
    clearTimeout(this.myBubbleT); this.myBubbleT = setTimeout(() => { this.avatar.remove(this.myBubble); this.myBubble = null; }, 3000);
  }
  neighbourAt(pos) {
    for (const [id, nb] of this.neighbours) { const tc = nb.cellAt(pos); if (tc) return { id, nb, tc }; }
    return null;
  }
  renderNetHud() {
    if (!this.ui.emotes) return;
    const on = this.net.online && this.neighbours.size > 0;
    this.ui.emotes.style.display = on ? '' : 'none';
    this.ui.netBadge.style.display = this.net.online ? '' : 'none';
    this.ui.netBadge.textContent = this.net.online ? `👨‍👩‍👧 ${this.neighbours.size + 1} · room ${this.net.code}` : '';
  }

  // ---------------------------------------------------------------- world
  buildWorld() {
    const s = this.scene;
    this.sky = new THREE.Color('#9fd8ff');
    s.background = this.sky.clone();
    s.fog = new THREE.Fog('#9fd8ff', 60, 160);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#5a8a3a', 1.1); s.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff6e0', 1.6); this.sun.position.set(20, 40, 15); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 120 });
    s.add(this.sun);
    // grass
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d');
    gx.fillStyle = '#6fbf4a'; gx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 600; i++) { gx.fillStyle = Math.random() < 0.5 ? '#63b043' : '#7dcb55'; gx.fillRect(Math.random() * 128, Math.random() * 128, 2, 3); }
    const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(40, 40); gt.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ map: gt }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
    // path to the shops
    const path = new THREE.Mesh(new THREE.PlaneGeometry(5, 66), new THREE.MeshLambertMaterial({ color: '#d8c49a' }));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.02, -3); s.add(path);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(70, 5), new THREE.MeshLambertMaterial({ color: '#d8c49a' }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, -34); s.add(road);
    // fence around the garden
    for (const [x, z, len, rot] of [[0, 33, 50, 0], [-25, 6.5, 53, Math.PI / 2], [25, 6.5, 53, Math.PI / 2], [-14.5, -20, 21, 0], [14.5, -20, 21, 0]]) {
      const f = G.makeFence(len); f.position.set(x, 0, z); f.rotation.y = rot; s.add(f);
    }
    // trees around
    const rng = seeded(42);
    for (let i = 0; i < 26; i++) { const t = G.makeTree(); const a = rng() * Math.PI * 2, r = 55 + rng() * 40; t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); t.scale.setScalar(0.8 + rng() * 0.8); s.add(t); }
    // stalls
    this.stalls = [
      { id: 'seeds', title: '🌱 SEEDS', color: '#4caf50', x: -14, z: -40 },
      { id: 'sell', title: '💰 SELL', color: '#ffb020', x: 0, z: -40 },
      { id: 'gear', title: '🧰 GEAR', color: '#3a7de8', x: 14, z: -40 },
    ];
    const keeper = { seeds: { shirt: '#3f9a3f', pants: '#5a3a22', hair: 'cap' }, sell: { shirt: '#ffb020', pants: '#2a4a8a', hair: 'bun', hairColor: '#1a1a1a' }, gear: { shirt: '#3a7de8', pants: '#333', hair: 'spiky', hairColor: '#c0502a' } };
    for (const st of this.stalls) {
      const g = G.makeStall(st.color, st.title); g.position.set(st.x, 0, st.z); s.add(g);
      const npc = M.makeAvatar(keeper[st.id]); npc.position.set(st.x, 0, st.z - 1.6); npc.scale.setScalar(1.2); s.add(npc); st.npc = npc;
      st.box = { minX: st.x - 2.6, maxX: st.x + 2.6, minZ: st.z - 2.2, maxZ: st.z + 0.8 };
    }
    // beds
    this.bedGroup = new THREE.Group(); s.add(this.bedGroup);
    this.buildBeds();
    // weather effects
    this.rain = this.makeParticles(1500, '#9fd0ff', 0.12); this.snow = this.makeParticles(900, '#ffffff', 0.3);
    s.add(this.rain.points, this.snow.points);
    this.rainbow = new THREE.Group();
    ['#ff4b4b', '#ff9a3c', '#ffe23f', '#5bd16b', '#4aa3ff', '#7b5bff'].forEach((c, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(70 - i * 2.2, 1.1, 6, 48, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, fog: false })); this.rainbow.add(r); });
    this.rainbow.position.set(0, -5, -110); s.add(this.rainbow);
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshBasicMaterial({ color: '#f4f0ff', fog: false })); this.moon.position.set(-40, 60, -120); s.add(this.moon);
    this.flashLight = new THREE.AmbientLight('#ffffff', 0); s.add(this.flashLight);
    this.extras = new THREE.Group(); s.add(this.extras);
  }

  makeParticles(n, color, size) {
    const geo = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 80; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * 80; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.8 }));
    points.visible = false;
    return { points, pos, n };
  }

  bedOrigin(i) { // top-left corner of bed i
    const col = i % 2, row = Math.floor(i / 2);
    return new THREE.Vector3(col === 0 ? -20 : 4, 0, -16 + row * 12);
  }
  buildBeds() {
    this.bedGroup.clear();
    const dc = document.createElement('canvas'); dc.width = dc.height = 64; const dx = dc.getContext('2d');
    dx.fillStyle = '#7a5230'; dx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 300; i++) { dx.fillStyle = Math.random() < 0.5 ? '#6a4626' : '#8a5e38'; dx.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
    dx.strokeStyle = 'rgba(0,0,0,0.25)'; dx.lineWidth = 2; dx.strokeRect(1, 1, 62, 62);
    const tex = new THREE.CanvasTexture(dc); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(COLS, ROWS); tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < this.state.beds; i++) {
      const o = this.bedOrigin(i);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(COLS * CELL, 0.2, ROWS * CELL), new THREE.MeshLambertMaterial({ map: tex }));
      bed.position.set(o.x + COLS * CELL / 2, 0.1, o.z + ROWS * CELL / 2); bed.receiveShadow = true; this.bedGroup.add(bed);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(COLS * CELL + 0.4, 0.15, ROWS * CELL + 0.4), new THREE.MeshLambertMaterial({ color: '#a8743f' }));
      rim.position.set(bed.position.x, 0.05, bed.position.z); this.bedGroup.add(rim);
    }
    // cell highlight
    this.highlight = new THREE.Mesh(new THREE.PlaneGeometry(CELL * 0.92, CELL * 0.92), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }));
    this.highlight.rotation.x = -Math.PI / 2; this.highlight.visible = false; this.bedGroup.add(this.highlight);
  }
  cellCenter(bed, cell) {
    const o = this.bedOrigin(bed);
    return new THREE.Vector3(o.x + (cell % COLS + 0.5) * CELL, 0.2, o.z + (Math.floor(cell / COLS) + 0.5) * CELL);
  }
  cellAt(p) {
    for (let b = 0; b < this.state.beds; b++) {
      const o = this.bedOrigin(b);
      const cx = Math.floor((p.x - o.x) / CELL), cz = Math.floor((p.z - o.z) / CELL);
      if (cx >= 0 && cx < COLS && cz >= 0 && cz < ROWS) return { bed: b, cell: cz * COLS + cx };
    }
    return null;
  }
  plantAt(bed, cell) { return this.state.plants.find(p => p.bed === bed && p.cell === cell); }

  // ---------------------------------------------------------------- growth model
  progress(p) { return (now() - p.plantedAt) / 1000 + (p.boost || 0); }
  isMature(p) { return this.progress(p) >= crop(p.crop).grow; }
  fruitAge(f) { return (now() - f.bornAt) / 1000 + (f.boost || 0); }
  /** Make sure multi-harvest plants have their fruit slots once mature (works offline too). */
  ensureFruits(p) {
    const c = crop(p.crop);
    if (!c.multi || !this.isMature(p)) return;
    if (!p.fruits) {
      const matured = now() - (this.progress(p) - c.grow) * 1000;
      p.fruits = Array.from({ length: c.fruits }, () => ({ bornAt: matured, boost: 0, ...rollFruit(c.id, Math.random, this.luckAt(p)) }));
    }
  }
  ripeFruits(p) {
    const c = crop(p.crop);
    if (!c.multi) return this.isMature(p) ? [p.fruit] : [];
    this.ensureFruits(p);
    return (p.fruits || []).filter(f => !f.picked && this.fruitAge(f) >= c.regrow);
  }

  // ---------------------------------------------------------------- weather
  rollWeather(quiet) {
    let r = Math.random(), id = 'sunny';
    for (const [k, w] of Object.entries(WEATHER)) { if (r < w.chance) { id = k; break; } r -= w.chance; }
    const dur = id === 'sunny' ? 300 : 150;
    this.state.weather = { id, until: now() + dur * 1000 };
    if (!quiet && id !== 'sunny') { this.toast(`${WEATHER[id].icon} ${WEATHER[id].name}! ${this.weatherTip(id)}`, 4); this.sound.good(); }
    this.applyWeatherLook();
  }
  weatherTip(id) {
    return { rain: 'Plants grow faster and fruit can get Wet ×2.', storm: 'Lightning can Shock fruit ×100!', snow: 'Fruit can get Chilled ×2 (Wet + Chilled = Frozen ×10).', night: 'Fruit can become Moonlit ×2.', rainbow: 'Everything grows 2× faster and new fruit can be Gold or Rainbow!' }[id] || '';
  }
  applyWeatherLook() {
    const id = this.state.weather.id;
    const sky = { sunny: '#9fd8ff', rain: '#7f95a8', storm: '#4a5562', snow: '#c9d6e2', night: '#141a3a', rainbow: '#a8e4ff' }[id];
    this.scene.background.set(sky); this.scene.fog.color.set(sky);
    this.rain.points.visible = id === 'rain' || id === 'storm';
    this.snow.points.visible = id === 'snow';
    this.rainbow.visible = id === 'rainbow';
    this.moon.visible = id === 'night';
    this.hemi.intensity = id === 'night' ? 0.35 : id === 'storm' ? 0.6 : 1.1;
    this.sun.intensity = id === 'night' ? 0.25 : id === 'storm' || id === 'rain' ? 0.6 : 1.6;
    this.sun.color.set(id === 'night' ? '#8a9cff' : '#fff6e0');
    this.ui.weather.textContent = `${WEATHER[id].icon} ${WEATHER[id].name}`;
  }
  growthAt(pos) {
    let g = WEATHER[this.state.weather.id].growth || 1;
    for (const s of this.state.sprinklers) if (s.until > now() && Math.hypot(s.x - pos.x, s.z - pos.z) < GEAR.find(q => q.id === s.type).radius) g *= GEAR.find(q => q.id === s.type).growth;
    return g;
  }
  luckAt(p) {
    let l = WEATHER[this.state.weather.id].luck || 1;
    const pos = this.cellCenter(p.bed, p.cell);
    for (const s of this.state.sprinklers) if (s.until > now() && Math.hypot(s.x - pos.x, s.z - pos.z) < GEAR.find(q => q.id === s.type).radius) l *= GEAR.find(q => q.id === s.type).luck;
    return l;
  }

  // ---------------------------------------------------------------- shop restock (every 5 min)
  syncShop() {
    const slot = Math.floor(now() / 300000);
    if (this.state.shop.slot !== slot) { this.state.shop = { slot, bought: {} }; if (this.shopOpen) this.app.showSeedShop(this); }
    const rng = seeded(slot * 7919 + 13);
    this.stock = {};
    for (const c of CROPS) {
      const r = RARITY[c.rarity];
      const inStock = rng() < r.stockChance;
      const n = r.stock[0] + Math.floor(rng() * (r.stock[1] - r.stock[0] + 1));
      this.stock[c.id] = inStock ? Math.max(0, n - (this.state.shop.bought[c.id] || 0)) : 0;
    }
  }
  restockIn() { return 300 - Math.floor((now() / 1000) % 300); }

  buySeed(id) {
    const c = crop(id);
    if (this.stock[id] <= 0) return this.toast('Out of stock — wait for the restock!');
    if (this.state.coins < c.price) return this.toast('Not enough coins yet!');
    this.state.coins -= c.price; this.state.seeds[id] = (this.state.seeds[id] || 0) + 1;
    this.state.shop.bought[id] = (this.state.shop.bought[id] || 0) + 1; this.stock[id]--;
    this.sound.beep(); this.renderHud(); this.persist();
    return true;
  }
  buyGear(id) {
    const g = GEAR.find(q => q.id === id), st = this.state;
    const price = id === 'bed' ? BED_PRICES[st.beds - START.beds] : g.price;
    if (id === 'bed' && st.beds >= MAX_BEDS) return this.toast('Your garden is as big as it can be!');
    if (st.coins < price) return this.toast('Not enough coins yet!');
    st.coins -= price;
    if (id === 'bed') { st.beds++; this.buildBeds(); this.refreshPlants(true); this.toast('Your garden got bigger! 🟫'); }
    else if (id === 'can') st.gear.can = (st.gear.can || 0) + g.uses;
    else st.gear[id] = (st.gear[id] || 0) + 1;
    this.sound.good(); this.renderHud(); this.persist();
    return true;
  }
  sellAll() {
    const st = this.state;
    if (!st.inventory.length) return this.toast('Your basket is empty — harvest some crops first!');
    let total = 0;
    for (const f of st.inventory) total += this.sellValue(f);
    st.coins += total; st.stats.earned += total; st.inventory = []; this.questProgress('sell');
    this.sound.win(); this.toast(`Sold everything for 🪙 ${total.toLocaleString()}!`, 3); this.renderHud(); this.persist();
    return total;
  }
  sellValue(f) {
    let v = fruitValue(f);
    if (this.state.pet === 'bunny' && (f.crop === 'carrot' || f.crop === 'strawberry')) v = Math.round(v * 1.5);
    return v;
  }

  // ---------------------------------------------------------------- hotbar
  hotbarItems() {
    const st = this.state, items = [];
    for (const c of CROPS) if (st.seeds[c.id] > 0) items.push({ kind: 'seed', id: c.id, label: c.name, count: st.seeds[c.id], color: c.color });
    if (st.gear.can > 0) items.push({ kind: 'gear', id: 'can', label: 'Watering Can', count: st.gear.can, icon: '🚿' });
    for (const id of ['sprinkler', 'gsprink', 'egg']) if (st.gear[id] > 0) items.push({ kind: 'gear', id, label: GEAR.find(g => g.id === id).name, count: st.gear[id], icon: GEAR.find(g => g.id === id).icon });
    items.push({ kind: 'gear', id: 'shovel', label: 'Shovel', icon: '🪏' });
    return items;
  }
  selectedItem() { const items = this.hotbarItems(); if (this.selected >= items.length) this.selected = 0; return items[this.selected]; }

  // ---------------------------------------------------------------- actions
  nearestStall() {
    const p = this.player.pos;
    for (const s of this.stalls) if (Math.hypot(p.x - s.x, p.z - (s.z + 1.6)) < 4.5) return s;
    return null;
  }
  targetCell() {
    const p = this.player.pos;
    const ahead = new THREE.Vector3(p.x + Math.sin(this.player.yaw) * 1.1, 0, p.z + Math.cos(this.player.yaw) * 1.1);
    return this.cellAt(ahead) || this.cellAt(p);
  }
  nearestRipe() {
    const p = this.player.pos; let best = null, bd = 3.2;
    for (const pl of this.state.plants) {
      const c = crop(pl.crop), base = this.cellCenter(pl.bed, pl.cell);
      for (const f of this.ripeFruits(pl)) {
        let pos = base;
        if (c.multi) { const i = pl.fruits.indexOf(f); const a = this.meshAnchors(pl)[i]; if (a) pos = base.clone().add(new THREE.Vector3(a.x, 0, a.z)); }
        const d = Math.hypot(p.x - pos.x, p.z - pos.z);
        if (d < bd) { bd = d; best = { plant: pl, fruit: f }; }
      }
    }
    return best;
  }
  meshAnchors(pl) { const m = this.plantMeshes.get(pl); return m ? m.userData.anchors : []; }

  currentAction() {
    if (this.chestReady() && Math.hypot(this.player.pos.x - this.chest.position.x, this.player.pos.z - this.chest.position.z) < 3.5)
      return { label: '🎁 Open your daily gift!', go: () => this.openChest() };
    const stall = this.nearestStall();
    if (stall) return { label: { seeds: 'Open the Seed Shop', sell: 'Sell your crops', gear: 'Open the Gear Shop' }[stall.id], go: () => this.app.openGardenPanel(this, stall.id) };
    const ripe = this.nearestRipe();
    if (ripe) return { label: `Harvest ${crop(ripe.plant.crop).name}`, go: () => this.harvest(ripe) };
    const item = this.selectedItem(); const tc = this.targetCell();
    if (!item) return null;
    if (item.kind === 'seed') {
      if (!tc) return null;
      if (this.plantAt(tc.bed, tc.cell)) return { label: 'Something is already growing here', can: false };
      return { label: `Plant ${crop(item.id).name}`, go: () => this.plant(item.id, tc) };
    }
    if (item.id === 'can' && !tc) {
      const p = this.player.pos, ahead = new THREE.Vector3(p.x + Math.sin(this.player.yaw) * 1.1, 0, p.z + Math.cos(this.player.yaw) * 1.1);
      const hit = this.neighbourAt(ahead) || this.neighbourAt(p);
      const np = hit && hit.nb.plantAt(hit.tc.bed, hit.tc.cell);
      if (np) return { label: `Water ${hit.nb.info.name}'s ${crop(np.k).name}`, go: () => {
        const st = this.state; st.gear.can--; if (!st.gear.can) delete st.gear.can;
        this.net.send({ t: 'water', to: hit.id, b: hit.tc.bed, c: hit.tc.cell });
        this.sound.fizz(); this.splash(hit.nb.cellCenter(hit.tc.bed, hit.tc.cell)); this.questProgress('water');
        this.toast(`💧 You watered ${hit.nb.info.name}'s ${crop(np.k).name}!`); this.hudSig = null; this.persist();
      } };
    }
    if (item.id === 'can') {
      const pl = tc && this.plantAt(tc.bed, tc.cell);
      return pl ? { label: `Water the ${crop(pl.crop).name}`, go: () => this.water(pl) } : null;
    }
    if (item.id === 'shovel') {
      const pl = tc && this.plantAt(tc.bed, tc.cell);
      return pl ? { label: `Dig up the ${crop(pl.crop).name}`, go: () => this.dig(pl) } : null;
    }
    if (item.id === 'sprinkler' || item.id === 'gsprink') {
      if (!this.inGarden(this.player.pos)) return { label: 'Place sprinklers inside your garden', can: false };
      return { label: `Place ${GEAR.find(g => g.id === item.id).name}`, go: () => this.placeSprinkler(item.id) };
    }
    if (item.id === 'egg') {
      if (!this.inGarden(this.player.pos)) return { label: 'Place the egg inside your garden', can: false };
      return { label: 'Place the Pet Egg', go: () => this.placeEgg() };
    }
    return null;
  }
  inGarden(p) { return p.x > -24 && p.x < 24 && p.z > -19 && p.z < 32; }

  plant(id, tc) {
    const st = this.state, c = crop(id);
    st.seeds[id]--; if (!st.seeds[id]) delete st.seeds[id];
    const p = { bed: tc.bed, cell: tc.cell, crop: id, plantedAt: now(), boost: 0 };
    if (!c.multi) p.fruit = rollFruit(id, Math.random, this.luckAt(p));
    st.plants.push(p); this.questProgress('plant');
    this.sound.step(0.15); this.sound.beep();
    this.refreshPlants(); this.renderHud(); this.persist();
  }
  harvest({ plant, fruit }) {
    const st = this.state, c = crop(plant.crop);
    if (st.inventory.length >= 200) return this.toast('Your basket is full (200)! Go sell your crops first.');
    const item = { crop: c.id, weight: fruit.weight, variant: fruit.variant, muts: [...(fruit.muts || [])] };
    st.inventory.push(item); st.stats.harvested++; this.questProgress('harvest');
    if (c.multi) { Object.assign(fruit, { bornAt: now(), boost: 0, ...rollFruit(c.id, Math.random, this.luckAt(plant)) }); }
    else st.plants.splice(st.plants.indexOf(plant), 1);
    this.sound.cheese();
    const special = item.variant || item.muts.length;
    this.toast(`${special ? '✨ ' : ''}${fruitLabel(item)} (${item.weight}kg) — worth 🪙 ${this.sellValue(item).toLocaleString()}`, special ? 3.5 : 2);
    this.refreshPlants(); this.renderHud(); this.persist();
  }
  water(pl) {
    const st = this.state; st.gear.can--; if (!st.gear.can) delete st.gear.can;
    const c = crop(pl.crop);
    pl.boost = (pl.boost || 0) + Math.max(8, c.grow * 0.06); this.questProgress('water');
    if (pl.fruits) for (const f of pl.fruits) f.boost = (f.boost || 0) + Math.max(5, (c.regrow || 30) * 0.08);
    this.sound.fizz(); this.toast('Splash! It grew a little faster.'); this.splash(this.cellCenter(pl.bed, pl.cell));
    this.renderHud(); this.persist();
  }
  dig(pl) {
    if (this.digArmed !== pl) { this.digArmed = pl; this.toast(`Tap again to dig up the ${crop(pl.crop).name}`); setTimeout(() => { if (this.digArmed === pl) this.digArmed = null; }, 3000); return; }
    this.digArmed = null;
    this.state.plants.splice(this.state.plants.indexOf(pl), 1); this.sound.door(); this.refreshPlants(); this.persist();
  }
  placeSprinkler(type) {
    const st = this.state; st.gear[type]--; if (!st.gear[type]) delete st.gear[type];
    const g = GEAR.find(q => q.id === type);
    st.sprinklers.push({ type, x: this.player.pos.x, z: this.player.pos.z, until: now() + g.time * 1000 });
    this.sound.good(); this.toast(`${g.name} placed! Lasts 5 minutes.`); this.refreshExtras(); this.renderHud(); this.persist();
  }
  placeEgg() {
    const st = this.state; st.gear.egg--; if (!st.gear.egg) delete st.gear.egg;
    st.eggs.push({ x: this.player.pos.x, z: this.player.pos.z, placedAt: now() });
    this.sound.good(); this.toast('Egg placed! It hatches in 1 minute.'); this.refreshExtras(); this.renderHud(); this.persist();
  }
  equipPet(id) { this.state.pet = id; this.refreshPet(); this.persist(); }

  splash(pos) {
    const g = new THREE.Group();
    for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color: '#7ad1ff' })); d.position.set(pos.x, 1.5, pos.z); d.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3); g.add(d); }
    g.userData.life = 0.8; this.scene.add(g); (this.fx ||= []).push(g);
  }

  // ---------------------------------------------------------------- per-second simulation
  simulate() {
    const st = this.state, w = WEATHER[st.weather.id];
    if (st.weather.until < now()) this.rollWeather();
    this.syncShop();
    // growth boosts from weather & sprinklers & pets (live only)
    for (const p of st.plants) {
      const pos = this.cellCenter(p.bed, p.cell);
      const g = this.growthAt(pos) * (st.pet === 'bunny' && p.crop === 'carrot' ? 1.2 : 1);
      if (g !== 1) { p.boost = (p.boost || 0) + (g - 1); if (p.fruits) for (const f of p.fruits) f.boost = (f.boost || 0) + (g - 1); }
      // weather mutations on fruit that's on the plant
      const fruits = crop(p.crop).multi ? (this.ensureFruits(p), p.fruits || []) : [p.fruit];
      for (const f of fruits) {
        if (w.mut && Math.random() < w.mutChance) addMutation(f, w.mut);
        if (st.pet === 'bee' && Math.random() < 0.004) addMutation(f, 'pollinated');
      }
    }
    // lightning
    if (w.lightning && Math.random() < 0.06 && st.plants.length) {
      const p = st.plants[Math.floor(Math.random() * st.plants.length)];
      const fruits = crop(p.crop).multi ? (p.fruits || []) : [p.fruit];
      fruits.forEach(f => addMutation(f, 'shocked'));
      this.lightning(this.cellCenter(p.bed, p.cell));
      if (fruits.length) this.toast(`⚡ Lightning struck your ${crop(p.crop).name}! Shocked ×100!`, 3);
    }
    // eggs
    for (const e of [...st.eggs]) if (now() - e.placedAt >= 60000) this.hatch(e);
    // puppy digs a seed
    if (st.pet === 'pup' && now() - st.pupAt > 180000) {
      st.pupAt = now();
      const pool = CROPS.filter(c => ['common', 'uncommon', 'rare'].includes(c.rarity));
      const c = pool[Math.floor(Math.random() * pool.length)];
      st.seeds[c.id] = (st.seeds[c.id] || 0) + 1; this.toast(`🐶 Your puppy dug up a ${c.name} seed!`); this.renderHud();
    }
    st.sprinklers = st.sprinklers.filter(s => s.until > now());
    this.refreshPlants();
    this.refreshExtras();
    for (const nb of this.neighbours.values()) nb.refresh(this.time);
  }
  hatch(e) {
    const st = this.state;
    st.eggs.splice(st.eggs.indexOf(e), 1);
    let r = Math.random(), pet = PETS[0];
    for (const p of PETS) { if (r < p.chance) { pet = p; break; } r -= p.chance; }
    if (!st.pets.includes(pet.id)) st.pets.push(pet.id);
    st.pet = pet.id; this.refreshPet();
    this.sound.win(); this.toast(`🥚 Your egg hatched — a ${pet.name}! ${pet.desc}`, 5); this.persist();
  }
  lightning(pos) {
    this.flashLight.intensity = 3; this.flashT = 0.25; this.sound.smash();
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 40, 4), new THREE.MeshBasicMaterial({ color: '#fffbd0' }));
    bolt.position.set(pos.x, 20, pos.z); this.scene.add(bolt); setTimeout(() => this.scene.remove(bolt), 250);
  }

  welcomeBack() {
    const st = this.state;
    const away = (now() - (st.lastSeen || now())) / 1000;
    for (const p of st.plants) this.ensureFruits(p);
    const ready = st.plants.reduce((n, p) => n + this.ripeFruits(p).length, 0);
    // eggs that hatched while away
    for (const e of [...st.eggs]) if (now() - e.placedAt >= 60000) this.hatch(e);
    if (away > 60 && st.plants.length) {
      const t = away > 3600 ? `${Math.floor(away / 3600)}h ${Math.floor(away % 3600 / 60)}m` : `${Math.floor(away / 60)} min`;
      setTimeout(() => this.toast(`🌱 Welcome back! Your garden kept growing for ${t}. ${ready ? `${ready} crop${ready > 1 ? 's are' : ' is'} ready to harvest!` : ''}`, 5), 800);
    } else if (!st.plants.length && !Object.keys(st.seeds).length && st.coins <= 100) {
      setTimeout(() => this.toast('Welcome to Garden Grove! Open your 🎁 gift by the gate, then buy seeds at the 🌱 SEEDS stall.', 5), 800);
    }
    if (this.gift500) setTimeout(() => this.toast('🎉 Thank-you gift: +🪙 500! Look out for shiny coins, golden butterflies and your daily 🎁.', 5), 6500);
  }

  // ---------------------------------------------------------------- fun ways to earn coins
  coinScale() { return Math.max(1, Math.round((this.state.stats.earned || 0) / 2000)); }
  give(amount, msg) {
    this.state.coins += amount; this.sound.cheese(); this.toast(`${msg} +🪙 ${amount.toLocaleString()}`, 2.4); this.hudSig = null; this.persist();
  }
  newQuest() {
    const pool = QUESTS.filter(x => x.type !== 'water' || (this.state.gear.can || 0) >= 4);
    const q = pool[Math.floor(Math.random() * pool.length)];
    const n = q.n[Math.floor(Math.random() * q.n.length)];
    const reward = Math.round((40 + n * 35) * (1 + Math.min(20, this.coinScale()) * 0.5) / 10) * 10;
    this.state.quest = { type: q.type, n, have: 0, reward };
    this.hudSig = null;
  }
  questText() { const q = this.state.quest; return q ? QUESTS.find(x => x.type === q.type).text(q.n) : ''; }
  questProgress(type, k = 1) {
    const q = this.state.quest; if (!q || q.type !== type) return;
    q.have = Math.min(q.n, q.have + k); this.hudSig = null;
    if (q.have >= q.n) {
      const r = q.reward; this.state.coins += r; this.sound.win();
      this.toast(`⭐ Quest done: ${this.questText()}! +🪙 ${r.toLocaleString()}`, 3.5);
      this.newQuest(); this.persist();
    }
  }
  today() { const d = new Date(now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
  chestReady() { return (this.state.daily?.last || '') !== this.today(); }
  buildChest() {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: '#a0602a' }), gold = new THREE.MeshLambertMaterial({ color: '#ffd23f', emissive: '#4a3500' });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.1), wood); base.position.y = 0.45; g.add(base);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.4, 1.15), wood); lid.position.y = 1.1; g.add(lid);
    for (const x of [-0.6, 0.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.35, 1.18), gold); b.position.set(x, 0.68, 0); g.add(b); }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.1), gold); lock.position.set(0, 0.85, 0.6); g.add(lock);
    g.position.set(5, 0, -17.5); g.rotation.y = -Math.PI / 2; g.userData.lid = lid;
    this.scene.add(g); this.chest = g;
  }
  openChest() {
    const st = this.state, d = st.daily || { last: '', streak: 0 };
    const y = new Date(now() - 86400000); const yesterday = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`;
    const streak = d.last === yesterday ? Math.min(7, d.streak + 1) : 1;
    st.daily = { last: this.today(), streak };
    const coins = 150 * streak * Math.min(10, this.coinScale());
    const pool = CROPS.filter(c => ['common', 'uncommon', 'rare', 'epic'].includes(c.rarity) && (streak >= 4 || c.rarity !== 'epic'));
    const seed = pool[Math.floor(Math.random() * pool.length)];
    st.seeds[seed.id] = (st.seeds[seed.id] || 0) + (seed.rarity === 'common' ? 3 : 1);
    st.coins += coins; this.sound.win(); this.hudSig = null;
    this.toast(`🎁 Day ${streak} gift: +🪙 ${coins.toLocaleString()} and ${seed.rarity === 'common' ? '3 ' : 'a '}${seed.name} seed${seed.rarity === 'common' ? 's' : ''}! Come back tomorrow for a bigger gift.`, 5);
    this.persist();
  }
  spawnPickup() {
    const spots = () => { const a = Math.random(); return a < 0.65 ? new THREE.Vector3(-22 + Math.random() * 44, 0, -18 + Math.random() * 48) : new THREE.Vector3(-28 + Math.random() * 56, 0, -35.5 + Math.random() * 3); };
    let p; for (let i = 0; i < 10; i++) { p = spots(); if (!this.cellAt(p)) break; }
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 18), new THREE.MeshLambertMaterial({ color: '#ffd23f', emissive: '#6a4a00' }));
    m.rotation.x = Math.PI / 2; m.position.set(p.x, 1, p.z); m.castShadow = true; this.scene.add(m);
    const big = Math.random() < 0.15;
    if (big) m.scale.setScalar(1.6);
    this.pickups.push({ m, value: Math.round((big ? 60 : 15) * (0.8 + Math.random() * 0.6) * Math.min(25, this.coinScale())) });
  }
  spawnButterfly(rainbow) {
    const g = new THREE.Group();
    const col = rainbow ? '#ff6bd6' : '#ffd23f';
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.45, 6), new THREE.MeshLambertMaterial({ color: col, emissive: rainbow ? '#4a1040' : '#5a4000', side: THREE.DoubleSide })); w.position.x = s * 0.35; w.rotation.x = -Math.PI / 2; w.userData.side = s; g.add(w); }
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 5), new THREE.MeshLambertMaterial({ color: '#3a2a10' })); body.rotation.x = Math.PI / 2; g.add(body);
    const c = new THREE.Vector3(-20 + Math.random() * 40, 0, -15 + Math.random() * 44);
    g.position.set(c.x, 1.6, c.z); this.scene.add(g);
    this.butterflies.push({ g, c, a: Math.random() * 6, r: 2 + Math.random() * 3, rainbow, life: 60 });
  }
  updateFun(dt) {
    const p = this.player.pos;
    this.pickupT -= dt; this.flyT -= dt;
    if (this.pickupT <= 0) { this.pickupT = 12 + Math.random() * 8; if (this.pickups.length < 8) this.spawnPickup(); }
    if (this.flyT <= 0) { this.flyT = 35 + Math.random() * 25; if (this.butterflies.length < 2) this.spawnButterfly(Math.random() < 0.12); }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i]; k.m.rotation.z += dt * 3; k.m.position.y = 1 + Math.sin(this.time * 3 + i) * 0.2;
      if (Math.hypot(p.x - k.m.position.x, p.z - k.m.position.z) < 1.4 && p.y < 3) {
        this.scene.remove(k.m); this.pickups.splice(i, 1); this.give(k.value, '✨ Shiny coin!'); this.questProgress('coins');
      }
    }
    for (let i = this.butterflies.length - 1; i >= 0; i--) {
      const b = this.butterflies[i]; b.a += dt * 0.8; b.life -= dt;
      b.g.position.set(b.c.x + Math.cos(b.a) * b.r, 1.4 + Math.sin(this.time * 2 + i) * 0.6, b.c.z + Math.sin(b.a * 1.3) * b.r);
      b.g.rotation.y = -b.a;
      b.g.children.forEach(w => { if (w.userData.side) w.rotation.y = w.userData.side * Math.sin(this.time * 18) * 0.9; });
      const d = Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z);
      if (d < 1.6 && Math.abs((p.y + 1.3) - b.g.position.y) < 1.6) {
        this.scene.remove(b.g); this.butterflies.splice(i, 1); this.questProgress('butterfly');
        if (b.rainbow) {
          const pool = CROPS.filter(c => ['epic', 'legendary'].includes(c.rarity)); const c = pool[Math.floor(Math.random() * pool.length)];
          this.state.seeds[c.id] = (this.state.seeds[c.id] || 0) + 1; this.sound.win(); this.hudSig = null;
          this.toast(`🌈 Rainbow butterfly! You got a ${c.name} seed!`, 3.5); this.persist();
        } else this.give(Math.round(120 * Math.min(25, this.coinScale()) * (0.8 + Math.random() * 0.5)), '🦋 Golden butterfly!');
      } else if (b.life <= 0) { this.scene.remove(b.g); this.butterflies.splice(i, 1); }
    }
    if (this.chest) {
      const ready = this.chestReady();
      this.chest.userData.lid.rotation.x = ready ? Math.sin(this.time * 3) * 0.05 : -1.1;
      this.chest.userData.lid.position.z = ready ? 0 : -0.35;
      this.chest.position.y = ready ? Math.abs(Math.sin(this.time * 2)) * 0.15 : 0;
    }
  }

  // ---------------------------------------------------------------- visuals for plants / extras
  refreshPlants(full) {
    if (full) { for (const m of this.plantMeshes.values()) this.scene.remove(m); this.plantMeshes.clear(); }
    const alive = new Set(this.state.plants);
    for (const [p, m] of this.plantMeshes) if (!alive.has(p)) { this.scene.remove(m); this.plantMeshes.delete(p); }
    for (const p of this.state.plants) {
      const c = crop(p.crop);
      let m = this.plantMeshes.get(p);
      if (!m) {
        m = G.makePlant(c); m.position.copy(this.cellCenter(p.bed, p.cell));
        m.userData.seedling = G.makeSeedling(); m.add(m.userData.seedling);
        m.userData.fruitMeshes = [];
        if (c.multi) for (const a of m.userData.anchors) { const f = G.makeFruit(c); f.position.copy(a); f.visible = false; m.add(f); m.userData.fruitMeshes.push(f); }
        this.scene.add(m); this.plantMeshes.set(p, m);
      }
      const prog = Math.min(1, this.progress(p) / c.grow);
      m.userData.body.visible = prog > 0.08; m.userData.seedling.visible = prog <= 0.08;
      m.userData.setGrowth(prog);
      if (!c.multi && m.userData.cropPart) { paintSafe(m.userData.cropPart, p.fruit, this.time); m.userData.ripe = prog >= 1; }
      if (c.multi) {
        this.ensureFruits(p);
        m.userData.fruitMeshes.forEach((fm, i) => {
          const f = p.fruits && p.fruits[i];
          if (!f) { fm.visible = false; return; }
          const t = Math.min(1, this.fruitAge(f) / c.regrow);
          fm.visible = t > 0.05; fm.scale.setScalar(0.3 + 0.7 * t);
          paintSafe(fm, f, this.time);
        });
      }
    }
  }
  refreshExtras() {
    this.extras.clear();
    for (const s of this.state.sprinklers) { const m = G.makeSprinkler(s.type === 'gsprink'); m.position.set(s.x, 0, s.z); this.extras.add(m); }
    for (const e of this.state.eggs) { const m = G.makeEgg(); m.position.set(e.x, 0.55, e.z); m.rotation.z = Math.sin(this.time * 6) * 0.1; this.extras.add(m); }
  }
  refreshPet() {
    if (this.petMesh) this.scene.remove(this.petMesh);
    this.petMesh = null;
    const id = this.state.pet; if (!id) return;
    const p = PETS.find(q => q.id === id);
    this.petMesh = G.makePet(id, p.color); this.petMesh.position.copy(this.player.pos).add(new THREE.Vector3(1.5, 0, 1.5)); this.scene.add(this.petMesh);
  }

  // ---------------------------------------------------------------- loop
  update(dt) {
    if (this.input.consumePause()) this.app.togglePause();
    if (this.paused) return;
    this.time += dt; this.tick += dt; this.saveT += dt;
    if (this.tick >= 1) { this.tick = 0; this.simulate(); }
    if (this.saveT >= 10) { this.saveT = 0; this.persist(); }
    const look = this.input.consumeLook();
    this.camYaw -= look.dx; this.camPitch = Math.max(0.1, Math.min(1.2, this.camPitch + look.dy));
    if (this.input.zoom) { this.camDist = Math.max(6, Math.min(22, this.camDist + this.input.zoom)); this.input.zoom = 0; }
    this.updatePlayer(dt);
    const act = this.currentAction();
    this.showAction(act);
    if (this.input.consumeUse() && act && act.go && act.can !== false) act.go();
    this.updateCamera();
    this.updateFx(dt);
    this.updateFun(dt);
    if (this.net.online && this.neighbours.size) {
      this.poseT -= dt; if (this.poseT <= 0) { this.poseT = 0.12; this.sendPose(); }
      for (const nb of this.neighbours.values()) nb.update(dt);
    }
    this.renderHud();
  }

  updatePlayer(dt) {
    const p = this.player, inp = this.input;
    const fwd = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = fwd.multiplyScalar(inp.move.y).add(right.multiplyScalar(inp.move.x));
    const mag = Math.min(1, wish.length());
    const speed = (inp.sprint ? 15 : 10) * mag;
    if (mag > 0.01) wish.normalize();
    p.vel.x += (wish.x * speed - p.vel.x) * Math.min(1, 14 * dt);
    p.vel.z += (wish.z * speed - p.vel.z) * Math.min(1, 14 * dt);
    if (mag > 0.1) { const want = Math.atan2(wish.x, wish.z); let d = want - p.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; p.yaw += d * Math.min(1, dt * 14); }
    if (inp.consumeJump() && p.grounded) { p.vel.y = 13; p.grounded = false; this.sound.jump(); }
    p.vel.y -= 40 * dt;
    const nx = p.pos.x + p.vel.x * dt, nz = p.pos.z + p.vel.z * dt;
    const blocked = (x, z) => this.stalls.some(s => x > s.box.minX - R && x < s.box.maxX + R && z > s.box.minZ - R && z < s.box.maxZ + R);
    let lo = -70, hi = 70;
    for (const nb of this.neighbours.values()) { lo = Math.min(lo, nb.ox - 40); hi = Math.max(hi, nb.ox + 40); }
    if (!blocked(nx, p.pos.z)) p.pos.x = THREE.MathUtils.clamp(nx, lo, hi);
    if (!blocked(p.pos.x, nz)) p.pos.z = THREE.MathUtils.clamp(nz, -70, 70);
    const floor = this.cellAt(p.pos) ? 0.2 : 0;
    p.pos.y += p.vel.y * dt;
    if (p.pos.y <= floor) { p.pos.y = floor; p.vel.y = 0; p.grounded = true; }
    this.avatar.position.copy(p.pos); this.avatar.rotation.y = p.yaw;
    M.animateAvatar(this.avatar, Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 14), p.grounded, dt);
    // pet follows
    if (this.petMesh) {
      const target = p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw + 2.4) * 1.8, 0, Math.cos(p.yaw + 2.4) * 1.8));
      this.petMesh.position.lerp(target, Math.min(1, dt * 4));
      this.petMesh.position.y = this.petMesh.userData.fly ? 1.8 + Math.sin(this.time * 4) * 0.2 : Math.abs(Math.sin(this.time * 8)) * 0.15 * Math.min(1, Math.hypot(p.vel.x, p.vel.z));
      this.petMesh.rotation.y = p.yaw;
    }
    // highlight target cell
    const item = this.selectedItem(), tc = this.targetCell();
    if (tc && item && (item.kind === 'seed' || item.id === 'can' || item.id === 'shovel')) {
      const c = this.cellCenter(tc.bed, tc.cell); this.highlight.position.set(c.x, 0.22, c.z); this.highlight.visible = true;
      this.highlight.material.color.set(item.kind === 'seed' && this.plantAt(tc.bed, tc.cell) ? '#ff6b6b' : '#ffffff');
    } else this.highlight.visible = false;
  }

  updateCamera() {
    const p = this.player.pos;
    const target = new THREE.Vector3(p.x, p.y + 2.2, p.z);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    this.camera.position.copy(target).addScaledVector(dir, this.camDist);
    this.camera.lookAt(target);
    this.sun.position.set(p.x + 20, 40, p.z + 15); this.sun.target.position.set(p.x, 0, p.z); this.sun.target.updateMatrixWorld();
  }

  updateFx(dt) {
    for (const ps of [this.rain, this.snow]) {
      if (!ps.points.visible) continue;
      const fall = ps === this.rain ? 30 : 4;
      for (let i = 0; i < ps.n; i++) {
        ps.pos[i * 3 + 1] -= fall * dt;
        if (ps === this.snow) ps.pos[i * 3] += Math.sin(this.time + i) * dt;
        if (ps.pos[i * 3 + 1] < 0) { ps.pos[i * 3 + 1] = 40; ps.pos[i * 3] = this.player.pos.x + (Math.random() - 0.5) * 80; ps.pos[i * 3 + 2] = this.player.pos.z + (Math.random() - 0.5) * 80; }
      }
      ps.points.geometry.attributes.position.needsUpdate = true;
    }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flashLight.intensity = 0; }
    if (this.fx) for (let i = this.fx.length - 1; i >= 0; i--) {
      const g = this.fx[i]; g.userData.life -= dt;
      g.children.forEach(d => { d.userData.v.y -= 9 * dt; d.position.addScaledVector(d.userData.v, dt); });
      if (g.userData.life <= 0) { this.scene.remove(g); this.fx.splice(i, 1); }
    }
    // rainbow fruit shimmer + ripe bounce
    for (const [p, m] of this.plantMeshes) {
      if (m.userData.ripe) m.userData.body.rotation.z = Math.sin(this.time * 3 + p.cell) * 0.04;
    }
    for (const s of this.stalls) s.npc.rotation.y = Math.sin(this.time * 0.5 + s.x) * 0.3;
    this.extras.children.forEach(o => { if (o.userData.head) o.userData.head.rotation.y += dt * 6; });
  }

  // ---------------------------------------------------------------- HUD
  buildHud() {
    const hud = this.ui.hud;
    this.ui.weather = hud.querySelector('#gweather') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'gweather' }));
    this.ui.hotbar = hud.querySelector('#hotbar') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'hotbar' }));
    this.ui.quest = hud.querySelector('#gquest') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'gquest' }));
    this.ui.quest.style.display = '';
    this.ui.emotes = hud.querySelector('#gemotes') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'gemotes' }));
    this.ui.emotes.innerHTML = ['👋', '❤️', '👍', '😂', '🌱'].map(e => `<button class="tbtn em" data-e="${e}">${e}</button>`).join('');
    this.ui.emotes.onclick = e => { const b = e.target.closest('[data-e]'); if (b) this.emote(b.dataset.e); };
    this.ui.emotes.ontouchstart = e => e.stopPropagation();
    this.ui.netBadge = hud.querySelector('#gnet') || hud.appendChild(Object.assign(document.createElement('div'), { id: 'gnet' }));
    this.renderNetHud();
    this.ui.bag = hud.querySelector('#gbag') || hud.appendChild(Object.assign(document.createElement('button'), { id: 'gbag', className: 'tbtn' }));
    this.ui.weather.style.display = this.ui.hotbar.style.display = this.ui.bag.style.display = '';
    const stop = e => { e.stopPropagation(); };
    this.ui.hotbar.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { this.selected = +b.dataset.i; this.sound.beep(); this.hudSig = null; } };
    this.ui.hotbar.ontouchstart = stop;
    this.ui.bag.onclick = () => this.app.openGardenPanel(this, 'bag');
    this.ui.bag.ontouchstart = stop;
    this.keyHandler = e => { if (/^[1-9]$/.test(e.key)) { this.selected = +e.key - 1; this.hudSig = null; } };
    addEventListener('keydown', this.keyHandler);
  }
  renderHud() {
    const st = this.state, items = this.hotbarItems();
    const q = st.quest;
    const sig = [st.coins, st.inventory.length, this.selected, q && q.type + q.have + q.n, ...items.map(i => i.id + i.count)].join('|');
    if (sig === this.hudSig) return;
    this.hudSig = sig;
    this.ui.counters.innerHTML = `<div class="ctr"><span style="font-size:30px">🪙</span><b>${st.coins.toLocaleString()}</b></div>`;
    this.ui.hotbar.innerHTML = items.map((it, i) => `<button data-i="${i}" class="hb ${i === this.selected ? 'on' : ''}">${it.kind === 'seed' ? `<i class="dot" style="background:${it.color}"></i>` : `<span class="em">${it.icon}</span>`}<small>${it.label}</small>${it.count !== undefined ? `<b>${it.count}</b>` : ''}</button>`).join('');
    this.ui.bag.innerHTML = `<span style="font-size:28px">🧺</span><b>${st.inventory.length}</b>`;
    if (q) this.ui.quest.innerHTML = `<small>⭐ QUEST</small><div>${this.questText()}</div><div class="qbar"><i style="width:${q.have / q.n * 100}%"></i></div><small>${q.have}/${q.n} · reward 🪙 ${q.reward.toLocaleString()}</small>`;
  }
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

  persist() { this.state.lastSeen = now(); this.app.saveGarden(this.state); this.sendGarden(); }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.persist();
    removeEventListener('keydown', this.keyHandler);
    this.ui.hud.classList.remove('garden');
    for (const el of [this.ui.weather, this.ui.hotbar, this.ui.bag, this.ui.quest, this.ui.emotes, this.ui.netBadge]) if (el) el.style.display = 'none';
    this.unsub && this.unsub();
    for (const nb of this.neighbours.values()) nb.dispose();
    this.neighbours.clear();
    clearTimeout(this.toastTimer);
    window.__garden = null;
  }
}

function paintSafe(m, f, t) { if (f) G.paintFruit(m, f, t); }
export { fruitValue, fruitLabel, VARIANTS, MUTATIONS };
