// Garden Grove – one play session. Growth is based on real timestamps, so the garden keeps
// growing while the game is closed.
import * as THREE from 'three';
import * as M from '../engine/models.js';
import * as G from './models.js';
import { CROPS, crop, RARITY, WEATHER, GEAR, PETS, BED_PRICES, VARIANTS, MUTATIONS, fruitValue, rollFruit, addMutation, fruitLabel, START } from './data.js';

const CELL = 2, COLS = 6, ROWS = 4;
const R = 0.6;
const now = () => Date.now();

export function newGardenState() {
  return {
    v: 1, coins: START.coins, seeds: {}, gear: { shovel: 1 }, beds: START.beds,
    plants: [], inventory: [], sprinklers: [], eggs: [], pets: [], pet: null,
    weather: { id: 'sunny', until: 0 }, shop: { slot: -1, bought: {} }, lastSeen: now(), pupAt: now(), stats: { harvested: 0, earned: 0 },
  };
}

function seeded(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }

export class GardenGame {
  constructor(app, state) {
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
    this.player = { pos: new THREE.Vector3(0, 0, 8), vel: new THREE.Vector3(), yaw: Math.PI, grounded: true };
    this.avatar = M.makeAvatar(app.profile.avatar); this.scene.add(this.avatar);
    this.camYaw = 0; this.camPitch = 0.55; this.camDist = 12;
    this.ui.hud.classList.add('garden');
    this.buildHud();
    this.syncShop();
    this.welcomeBack();
    if (!this.state.weather.until || this.state.weather.until < now()) this.rollWeather(true);
    this.applyWeatherLook();
    this.refreshPlants(true);
    this.refreshPet();
    window.__garden = this;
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
    const path = new THREE.Mesh(new THREE.PlaneGeometry(4, 30), new THREE.MeshLambertMaterial({ color: '#d8c49a' }));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.02, -14); s.add(path);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(60, 5), new THREE.MeshLambertMaterial({ color: '#d8c49a' }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, -30); s.add(road);
    // fence around the garden
    for (const [x, z, len, rot] of [[0, 21, 38, 0], [-19, 1.5, 39, Math.PI / 2], [19, 1.5, 39, Math.PI / 2], [-11, -18, 16, 0], [11, -18, 16, 0]]) {
      const f = G.makeFence(len); f.position.set(x, 0, z); f.rotation.y = rot; s.add(f);
    }
    // trees around
    const rng = seeded(42);
    for (let i = 0; i < 26; i++) { const t = G.makeTree(); const a = rng() * Math.PI * 2, r = 45 + rng() * 40; t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); t.scale.setScalar(0.8 + rng() * 0.8); s.add(t); }
    // stalls
    this.stalls = [
      { id: 'seeds', title: '🌱 SEEDS', color: '#4caf50', x: -14, z: -34 },
      { id: 'sell', title: '💰 SELL', color: '#ffb020', x: 0, z: -34 },
      { id: 'gear', title: '🧰 GEAR', color: '#3a7de8', x: 14, z: -34 },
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
    return new THREE.Vector3(col === 0 ? -15 : 3, 0, -12 + row * 11);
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
    const price = id === 'bed' ? BED_PRICES[st.beds - 2] : g.price;
    if (id === 'bed' && st.beds >= 6) return this.toast('Your garden is as big as it can be!');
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
    st.coins += total; st.stats.earned += total; st.inventory = [];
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
  inGarden(p) { return p.x > -18 && p.x < 18 && p.z > -17 && p.z < 20; }

  plant(id, tc) {
    const st = this.state, c = crop(id);
    st.seeds[id]--; if (!st.seeds[id]) delete st.seeds[id];
    const p = { bed: tc.bed, cell: tc.cell, crop: id, plantedAt: now(), boost: 0 };
    if (!c.multi) p.fruit = rollFruit(id, Math.random, this.luckAt(p));
    st.plants.push(p);
    this.sound.step(0.15); this.sound.beep();
    this.refreshPlants(); this.renderHud(); this.persist();
  }
  harvest({ plant, fruit }) {
    const st = this.state, c = crop(plant.crop);
    if (st.inventory.length >= 200) return this.toast('Your basket is full (200)! Go sell your crops first.');
    const item = { crop: c.id, weight: fruit.weight, variant: fruit.variant, muts: [...(fruit.muts || [])] };
    st.inventory.push(item); st.stats.harvested++;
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
    pl.boost = (pl.boost || 0) + Math.max(8, c.grow * 0.06);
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
    } else if (!st.plants.length && !Object.keys(st.seeds).length && st.coins <= 20) {
      setTimeout(() => this.toast('Welcome to Garden Grove! Walk to the 🌱 SEEDS stall and buy some carrot seeds.', 5), 800);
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
    if (!blocked(nx, p.pos.z)) p.pos.x = THREE.MathUtils.clamp(nx, -70, 70);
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
    const sig = [st.coins, st.inventory.length, this.selected, ...items.map(i => i.id + i.count)].join('|');
    if (sig === this.hudSig) return;
    this.hudSig = sig;
    this.ui.counters.innerHTML = `<div class="ctr"><span style="font-size:30px">🪙</span><b>${st.coins.toLocaleString()}</b></div>`;
    this.ui.hotbar.innerHTML = items.map((it, i) => `<button data-i="${i}" class="hb ${i === this.selected ? 'on' : ''}">${it.kind === 'seed' ? `<i class="dot" style="background:${it.color}"></i>` : `<span class="em">${it.icon}</span>`}<small>${it.label}</small>${it.count !== undefined ? `<b>${it.count}</b>` : ''}</button>`).join('');
    this.ui.bag.innerHTML = `<span style="font-size:28px">🧺</span><b>${st.inventory.length}</b>`;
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

  persist() { this.state.lastSeen = now(); this.app.saveGarden(this.state); }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.persist();
    removeEventListener('keydown', this.keyHandler);
    this.ui.hud.classList.remove('garden');
    for (const el of [this.ui.weather, this.ui.hotbar, this.ui.bag]) if (el) el.style.display = 'none';
    clearTimeout(this.toastTimer);
    window.__garden = null;
  }
}

function paintSafe(m, f, t) { if (f) G.paintFruit(m, f, t); }
export { fruitValue, fruitLabel, VARIANTS, MUTATIONS };
