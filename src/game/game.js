// One play session of a Cheddar Chase chapter.
import * as THREE from 'three';
import { TILE, WALL_H, KEY_COLORS, DOOR_KEYS } from './levels.js';
import { tileAt, inZone, pitGroupId, exitReady } from './rules.js';
import { World } from './world.js';
import { GiantMouse } from './mouse.js';
import * as M from '../engine/models.js';
import { clueTexture } from '../engine/textures.js';
import { packState } from '../save.js';
import { icon } from '../ui/icons.js';

const R = 0.6, HEIGHT = 2.6;
const THEME = {
  cheese: { fog: '#140f05', bg: '#0a0703', hemiSky: '#ffe7a8', hemiGround: '#2a1a05' },
  green: { fog: '#07140b', bg: '#040a06', hemiSky: '#bfffcf', hemiGround: '#0a1a0d' },
  factory: { fog: '#0b0d10', bg: '#050607', hemiSky: '#c8d8ff', hemiGround: '#111' },
};

export class Game {
  constructor(app, lvl, saved) {
    this.app = app; this.lvl = lvl; this.T = app.textures; this.sound = app.sound; this.input = app.input; this.ui = app.ui;
    this.state = saved;
    this.time = saved.time || 0;
    this.scene = new THREE.Scene();
    const th = THEME[lvl.theme];
    this.theme = th;
    this.scene.background = new THREE.Color(th.bg);
    this.scene.fog = new THREE.Fog(th.fog, 10, 70);
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 400);
    this.world = new World(lvl, this.T, this.state);
    this.scene.add(this.world.group);
    this.setupLights();

    this.player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), grounded: false, coyote: 0, yaw: 0, sprinting: false, jumpBuf: 0 };
    this.avatar = M.makeAvatar(app.profile.avatar);
    this.scene.add(this.avatar);
    const cp = this.state.checkpoint || lvl.spawn;
    this.placePlayer(cp);
    this.camYaw = Math.PI; this.camPitch = 0.35; this.camDist = 9;
    this.faceOpen();

    this.mice = lvl.mice.map(s => new GiantMouse(this, s));
    this.mice.forEach(m => this.scene.add(m.mesh));

    this.entities = [];
    this.buildEntities();
    this.portalCooldown = 0;
    this.caught = null; this.paused = false; this.finished = false;
    this.toastTimer = 0; this.heartTimer = 0; this.saveTimer = 0; this.lightTimer = 0; this.stepTimer = 0;
    this.chasing = false;
    this.renderHud(true);
    window.__game = this;
  }

  get difficultyMul() { return { easy: 0.68, normal: 0.88, hard: 1.03 }[this.app.profile.settings.difficulty] || 0.88; }
  get inSpace() { const [x, z] = this.playerTile(); return inZone(this.lvl, x, z, 'space'); }
  playerTile() { return [Math.floor(this.player.pos.x / TILE), Math.floor(this.player.pos.z / TILE)]; }

  placePlayer([x, z]) {
    const h = this.groundHeightAt(x, z);
    this.player.pos.set((x + 0.5) * TILE, h + 0.05, (z + 0.5) * TILE);
    this.player.vel.set(0, 0, 0);
  }
  groundHeightAt(x, z) {
    let h = 0;
    for (const b of this.world.boxesAt(x, z)) if (b.kind === 'floor' && b.maxY < 4) h = Math.max(h, b.maxY);
    return h;
  }
  faceOpen() { // point camera down the first open direction
    const [x, z] = this.playerTile();
    for (const [dx, dz, yaw] of [[1, 0, -Math.PI / 2], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [0, -1, 0]]) {
      const c = tileAt(this.lvl, x + dx, z + dz);
      if (c !== '#') { this.camYaw = yaw + Math.PI; this.player.yaw = yaw; return; }
    }
  }

  setupLights() {
    const th = this.theme;
    this.hemi = new THREE.HemisphereLight(th.hemiSky, th.hemiGround, 0.75);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4dc', 0.55);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const s = this.sun.shadow.camera; s.left = -22; s.right = 22; s.top = 22; s.bottom = -22; s.near = 1; s.far = 60;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);
    this.lampPool = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#ffe9b8', 0, 30, 1.2); this.scene.add(l); this.lampPool.push(l); }
    this.playerLight = new THREE.PointLight('#ffd9a0', 14, 18, 1.4);
    this.scene.add(this.playerLight);
  }

  // ------------------------------------------------------------------ entities
  wallDir(x, z) {
    for (const [dx, dz] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (tileAt(this.lvl, x + dx, z + dz) === '#') return [dx, dz];
    return [0, -1];
  }
  againstWall(obj, mesh, w, d) {
    const [dx, dz] = this.wallDir(obj.x, obj.z);
    const c = this.world.center(obj.x, obj.z);
    const off = TILE / 2 - d / 2 - 0.08;
    mesh.position.set(c.x + dx * off, 0, c.z + dz * off);
    mesh.rotation.y = Math.atan2(-dx, -dz);
    const hw = dx ? d / 2 : w / 2, hd = dx ? w / 2 : d / 2;
    const box = { minX: mesh.position.x - hw, maxX: mesh.position.x + hw, minZ: mesh.position.z - hd, maxZ: mesh.position.z + hd, minY: 0, maxY: 4.5, kind: 'solid' };
    this.world.addPropBox(obj.x, obj.z, box);
    return [dx, dz];
  }

  buildEntities() {
    const lvl = this.lvl;
    lvl.objects.forEach((o, i) => {
      const c = this.world.center(o.x, o.z);
      const e = { o, i, pos: c.clone(), mesh: null };
      const base = this.groundHeightAt(o.x, o.z);
      const taken = this.state.taken.has(i);
      switch (o.type) {
        case 'cheese': if (!taken) { e.mesh = M.makeCheese(1.3); e.float = 1.3; } break;
        case 'key': if (!taken) { e.mesh = M.makeKey(KEY_COLORS[o.color]); e.mesh.scale.setScalar(1.4); e.float = 1.4; } break;
        case 'plank': if (!taken) { e.mesh = M.makePlank(this.T, 3); e.mesh.rotation.z = 0.3; e.float = 0.9; } break;
        case 'soda': if (!taken) { e.mesh = M.makeSoda(); e.mesh.scale.setScalar(1.6); e.float = 1.2; } break;
        case 'orbitcheese': e.mesh = M.makeCheese(5); e.float = 3.5; break;
        case 'clue': {
          const [dx, dz] = this.wallDir(o.x, o.z);
          const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: clueTexture(lvl.code[o.digit], o.digit, lvl.code.length), transparent: true }));
          m.position.set(c.x + dx * (TILE / 2 - 0.03), 3.6, c.z + dz * (TILE / 2 - 0.03));
          m.rotation.y = Math.atan2(-dx, -dz);
          e.mesh = m; e.fixed = true;
          break;
        }
        case 'button': { e.mesh = M.makeButton(); e.fixed = true; this.againstWall(o, e.mesh, 1.6, 1.6); if (this.state.flags.has('button')) e.mesh.userData.btn.position.y = 1.0; e.interact = true; break; }
        case 'portal': e.mesh = M.makePortal(o.color); e.fixed = true; break;
        case 'drop': e.mesh = M.makeHole(); e.fixed = true; break;
        case 'checkpoint': {
          e.mesh = M.makeFlag(); e.fixed = true;
          const [dx, dz] = this.wallDir(o.x, o.z);
          e.mesh.position.set(c.x + dx * 1.5, 0, c.z + dz * 1.5);
          const cp = this.state.checkpoint;
          if (cp && cp[0] === o.x && cp[1] === o.z) e.mesh.userData.cloth.material.color.set('#30d158');
          break;
        }
        case 'shelf': e.mesh = M.makeShelf(this.T); e.fixed = true; this.againstWall(o, e.mesh, 2.5, 1.1); break;
        case 'crates': e.mesh = M.makeCrates(this.T); e.fixed = true; this.againstWall(o, e.mesh, 1.7, 1.7); break;
        case 'locker': {
          e.mesh = M.makeLocker(); e.fixed = true; this.againstWall(o, e.mesh, 1.35, 1.05); e.interact = true;
          if (this.state.searched.has(i)) e.mesh.userData.door.rotation.y = -1.9;
          break;
        }
        case 'lamp': {
          const f = M.makeLampFixture(); f.position.set(c.x, WALL_H - 0.1, c.z); this.scene.add(f);
          this.world.lampSpots.push(new THREE.Vector3(c.x, WALL_H - 1, c.z));
          return;
        }
        case 'colorlamp': {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshBasicMaterial({ color: '#f0f' }));
          bulb.position.set(c.x, WALL_H - 1.2, c.z); this.scene.add(bulb);
          const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1), new THREE.MeshBasicMaterial({ color: '#111' })); cord.position.set(c.x, WALL_H - 0.5, c.z); this.scene.add(cord);
          const light = new THREE.PointLight('#f0f', 30, 16, 1.2); light.position.copy(bulb.position); this.scene.add(light);
          this.colorLamp = { bulb, light };
          return;
        }
        case 'wheel': e.mesh = M.makeWheel(); e.fixed = true; this.world.addPropBox(o.x, o.z, { minX: c.x - 1.9, maxX: c.x + 1.9, minZ: c.z - 1.9, maxZ: c.z + 1.9, minY: 0, maxY: 1.6, kind: 'floor' }); break;
        case 'computer': {
          e.mesh = M.makeComputer(); e.fixed = true; this.againstWall(o, e.mesh, 3, 1.4); e.interact = true;
          break;
        }
        case 'exit': break;
        case 'crack': return;
      }
      if (e.float) e.float += base;
      if (e.mesh) {
        if (!e.fixed) e.mesh.position.set(c.x, e.float, c.z);
        else if (o.type === 'portal' || o.type === 'drop') e.mesh.position.set(c.x, 0, c.z);
        this.scene.add(e.mesh);
      }
      this.entities.push(e);
    });
    // Space backdrop meshes
    if ((this.lvl.zones || []).some(z => z.kind === 'space')) {
      const planet = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 24), new THREE.MeshLambertMaterial({ map: this.T.cheeseFloor, color: '#ffe48a', emissive: '#3a2a00' }));
      planet.position.set(46 * TILE, -60, -10 * TILE); this.scene.add(planet);
      this.planet = planet;
    }
  }

  // ------------------------------------------------------------------ main loop
  update(dt) {
    const inp = this.input;
    if (inp.consumePause() && !this.caught && !this.finished) this.app.togglePause();
    if (this.paused) return;
    this.time += dt; this.state.time = this.time;
    this.world.update(dt, this.time);
    if (this.caught) { this.updateCaught(dt); this.updateCamera(dt); return; }
    if (this.finished) { this.updateCamera(dt, true); return; }

    // look
    const look = inp.consumeLook();
    this.camYaw -= look.dx; this.camPitch = Math.max(-0.5, Math.min(1.15, this.camPitch + look.dy));
    if (inp.zoom) { this.camDist = Math.max(4, Math.min(14, this.camDist + inp.zoom)); inp.zoom = 0; }

    this.updatePlayer(dt);
    this.updateTriggers(dt);
    const nearest = this.updateInteract();
    if (inp.consumeUse() && nearest) nearest.use();

    let closest = 999, anyChase = false;
    for (const m of this.mice) { const d = m.update(dt) ?? 999; closest = Math.min(closest, d); if (m.state === 'chase') anyChase = true; }
    this.chasing = anyChase;
    if (anyChase) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) { this.heartTimer = closest < 15 ? 0.5 : 0.8; this.sound.heartbeat(closest < 15 ? 0.35 : 0.2); }
    }
    this.ui.vignette.style.opacity = anyChase ? Math.max(0, 1 - closest / 30).toFixed(2) : '0';

    this.updateCamera(dt);
    this.updateLights(dt);
    this.updateEntitiesAnim(dt);
    this.toastTimer -= dt; if (this.toastTimer <= 0) this.ui.toast.classList.remove('show');
    this.saveTimer -= dt;
    this.renderHud();
  }

  updatePlayer(dt) {
    const p = this.player, inp = this.input;
    const space = this.inSpace;
    const fwd = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = fwd.multiplyScalar(inp.move.y).add(right.multiplyScalar(inp.move.x));
    const mag = Math.min(1, wish.length());
    p.sprinting = inp.sprint && mag > 0.1;
    const speed = (p.sprinting ? 15.5 : 10) * mag;
    if (mag > 0.01) wish.normalize();
    const accel = p.grounded ? 14 : 6;
    p.vel.x += (wish.x * speed - p.vel.x) * Math.min(1, accel * dt);
    p.vel.z += (wish.z * speed - p.vel.z) * Math.min(1, accel * dt);
    if (mag > 0.1) {
      const want = Math.atan2(wish.x, wish.z);
      let d = want - p.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      p.yaw += d * Math.min(1, dt * 14);
    }
    // jump (with coyote time & buffer)
    if (inp.consumeJump()) p.jumpBuf = 0.15;
    p.jumpBuf -= dt; p.coyote -= dt;
    if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
      p.vel.y = space ? 13 : 15; p.grounded = false; p.coyote = 0; p.jumpBuf = 0; this.sound.jump();
    }
    const grav = space ? 14 : 42;
    p.vel.y = Math.max(-40, p.vel.y - grav * dt * (p.vel.y > 0 && !inp.jumpHeld ? 1.8 : 1));

    // integrate with collision, axis by axis, in small steps
    const steps = Math.ceil(Math.max(Math.abs(p.vel.x), Math.abs(p.vel.z), Math.abs(p.vel.y)) * dt / 0.4) || 1;
    const sdt = dt / steps;
    const wasGrounded = p.grounded;
    p.grounded = false; let ground = null;
    for (let s = 0; s < steps; s++) {
      this.moveAxis('x', p.vel.x * sdt, wasGrounded);
      this.moveAxis('z', p.vel.z * sdt, wasGrounded);
      const g = this.moveY(p.vel.y * sdt);
      if (g) ground = g;
    }
    if (ground) { p.grounded = true; p.coyote = 0.12; }
    if (ground === 'goo') return this.fellIn('goo');
    if (p.pos.y < -7) return this.fellIn('pit');

    // footsteps
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (p.grounded && hs > 2) { this.stepTimer -= dt * hs / 10; if (this.stepTimer <= 0) { this.stepTimer = 0.32; this.sound.step(0.03); } }
    this.avatar.position.copy(p.pos);
    this.avatar.rotation.y = p.yaw;
    M.animateAvatar(this.avatar, Math.min(1, hs / 14), p.grounded, dt);
  }

  nearbyBoxes() {
    const [tx, tz] = this.playerTile();
    const out = [];
    for (let z = tz - 1; z <= tz + 1; z++) for (let x = tx - 1; x <= tx + 1; x++) for (const b of this.world.boxesAt(x, z)) out.push(b);
    return out;
  }
  overlaps(b, px, py, pz) {
    return px - R < b.maxX && px + R > b.minX && pz - R < b.maxZ && pz + R > b.minZ && py < b.maxY - 0.001 && py + HEIGHT > b.minY + 0.001;
  }
  moveAxis(ax, amt, grounded) {
    if (!amt) return;
    const p = this.player.pos;
    p[ax] += amt;
    for (const b of this.nearbyBoxes()) {
      if (!this.overlaps(b, p.x, p.y, p.z)) continue;
      const up = b.maxY - p.y;
      if (up > 0 && up <= 0.55 && grounded && !this.blockedAbove(b.maxY)) { p.y = b.maxY; continue; }
      const mn = ax === 'x' ? b.minX : b.minZ, mx = ax === 'x' ? b.maxX : b.maxZ;
      if (amt > 0) p[ax] = mn - R - 0.001; else p[ax] = mx + R + 0.001;
      this.player.vel[ax] = 0;
    }
  }
  blockedAbove(y) { const p = this.player.pos; return this.nearbyBoxes().some(b => this.overlaps(b, p.x, y, p.z) && b.minY > p.y + 0.6); }
  moveY(amt) {
    const p = this.player.pos;
    const prevY = p.y;
    p.y += amt;
    let ground = null;
    for (const b of this.nearbyBoxes()) {
      if (!this.overlaps(b, p.x, p.y, p.z)) continue;
      if (amt <= 0 && prevY >= b.maxY - 0.6) { p.y = b.maxY; this.player.vel.y = 0; ground = b.kind; }
      else if (amt > 0 && prevY + HEIGHT <= b.minY + 0.6) { p.y = b.minY - HEIGHT - 0.001; this.player.vel.y = 0; }
    }
    return ground;
  }

  fellIn(kind) {
    if (kind === 'goo') { this.sound.splash(); this.toast('Splat! Cheese goo — back to the checkpoint'); }
    else this.toast('Whoops! Back to the checkpoint');
    this.respawn();
  }
  respawn() {
    const cp = this.state.checkpoint || this.lvl.spawn;
    this.placePlayer(cp);
    for (const m of this.mice) {
      const d = Math.hypot(m.pos.x - this.player.pos.x, m.pos.z - this.player.pos.z);
      if (d < 26) m.reset();
    }
  }

  // ------------------------------------------------------------------ triggers & interaction
  updateTriggers(dt) {
    const p = this.player.pos;
    this.portalCooldown -= dt;
    for (const e of this.entities) {
      const o = e.o;
      const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
      const dy = p.y - (e.float ? e.float - 1.2 : 0);
      switch (o.type) {
        case 'cheese': case 'key': case 'plank': case 'soda':
          if (!this.state.taken.has(e.i) && d < 2.0 && Math.abs(dy) < 2.5) this.pickup(e);
          break;
        case 'orbitcheese':
          if (d < 4.5 && !this.finished) this.complete(false);
          break;
        case 'exit':
          if (d < 2.4 && !this.finished) this.complete(false);
          break;
        case 'clue':
          if (!this.state.cluesSeen.has(o.digit) && d < 8 && this.world.lineClear(p, e.pos)) {
            this.state.cluesSeen.add(o.digit); this.sound.beep();
            const known = this.lvl.code.split('').map((ch, k) => this.state.cluesSeen.has(k) ? ch : '•').join(' ');
            this.toast(`Code number found! ${known}`);
          }
          break;
        case 'checkpoint': {
          const cp = this.state.checkpoint;
          if (d < 2.6 && !(cp && cp[0] === o.x && cp[1] === o.z)) {
            this.state.checkpoint = [o.x, o.z];
            for (const f of this.entities) if (f.o.type === 'checkpoint') f.mesh.userData.cloth.material.color.set(f === e ? '#30d158' : '#777');
            this.toast('Checkpoint saved ✔'); this.sound.good(); this.persist();
          }
          break;
        }
        case 'portal': case 'drop':
          if (d < 1.5 && this.portalCooldown <= 0 && p.y < 1.5) {
            if (o.secret && !this.state.flags.has('secret-seen')) this.state.flags.add('secret-seen');
            if (o.rage) { this.state.flags.add('arena'); this.toast('RUN! Grab the cheese and get back to the portal!'); }
            if (o.type === 'drop' && o.x === 15) this.state.flags.add('slid');
            this.sound.teleport();
            this.placePlayer(o.to); this.portalCooldown = 1.2;
            if (inZone(this.lvl, o.to[0], o.to[1], 'space')) { this.state.flags.add('space'); this.toast('Welcome to… SPACE?! Jump between the floating cheese!'); }
            this.camYaw = Math.PI;
            this.faceOpen();
            this.state.checkpoint = this.state.checkpoint || this.lvl.spawn;
          }
          break;
      }
    }
    if (this.colorLamp) { const c = new THREE.Color().setHSL((this.time * 0.15) % 1, 1, 0.55); this.colorLamp.bulb.material.color.copy(c); this.colorLamp.light.color.copy(c); }
  }

  pickup(e) {
    const o = e.o, st = this.state;
    st.taken.add(e.i);
    this.scene.remove(e.mesh);
    if (o.type === 'cheese') { st.cheese.add(e.i); this.sound.cheese(); this.toast(`Cheese! ${st.cheese.size}/${this.lvl.cheeseNeeded}`); this.app.addCheese(); }
    if (o.type === 'key') { st.items.add('key:' + o.color); this.sound.key(); this.toast(`You got the ${o.color} key!`); }
    if (o.type === 'plank') { st.items.add('plank'); this.sound.key(); this.toast('You got a plank! Use it to cross a pit.'); }
    if (o.type === 'soda') { st.items.add('soda'); this.sound.fizz(); this.toast('Fizzy Fromage Soda! Tap it to take a sip.'); }
    this.persist();
  }

  buildInteractables() {
    const list = [];
    const st = this.state, lvl = this.lvl;
    for (const [k, d] of this.world.doors) {
      if (d.open) continue;
      const c = this.world.center(d.x, d.z);
      const key = DOOR_KEYS[d.c];
      let label, can, use;
      if (key) {
        can = st.items.has('key:' + key);
        label = can ? `Unlock ${key} door` : `Needs the ${key} key`;
        use = () => can ? this.openDoor(d, () => st.items.delete('key:' + key)) : this.lockedMsg(label);
      } else if (d.c === 'K') {
        label = 'Use keypad'; can = true; use = () => this.app.openKeypad(lvl.code, st.cluesSeen, ok => { if (ok) this.openDoor(d); });
      } else if (d.c === 'E') {
        can = exitReady(lvl, st);
        const needBtn = lvl.exitNeeds.includes('button') && !st.flags.has('button');
        label = can ? 'Open the exit gate!' : (st.cheese.size < lvl.cheeseNeeded ? `Bring all ${lvl.cheeseNeeded} cheese (${st.cheese.size}/${lvl.cheeseNeeded})` : needBtn ? 'Press the button first' : 'Locked');
        use = () => can ? this.openDoor(d) : this.lockedMsg(label);
      } else if (d.c === 'X') {
        can = st.items.has('axe'); label = can ? 'Smash plank wall' : 'Needs an axe';
        use = () => can ? (this.sound.smash(), this.openDoor(d, null, true)) : this.lockedMsg(label);
      } else if (d.c === 'Q') {
        can = st.items.has('secretkey'); label = can ? 'Use the strange key' : 'A strange keyhole…';
        use = () => can ? this.openDoor(d) : this.lockedMsg(label);
      } else if (d.c === 'H') {
        can = true; label = 'Push the loose wall';
        use = () => { this.openDoor(d); this.toast('The wall slid away… a secret room!'); };
      }
      list.push({ pos: c, range: 4.2, label, can, use });
    }
    // pits
    if (st.items.has('plank')) {
      const seen = new Set();
      lvl.map.forEach((row, z) => [...row].forEach((ch, x) => {
        if (ch !== 'P') return;
        const gid = pitGroupId(lvl, x, z);
        if (st.flags.has('plank:' + gid)) return;
        const c = this.world.center(x, z);
        list.push({ pos: c, range: 4.6, label: 'Place the plank', can: true, use: () => {
          if (seen.has(gid)) return; seen.add(gid);
          st.items.delete('plank'); st.flags.add('plank:' + gid); this.world.placePlank(gid); this.sound.door(); this.toast('Bridge built!'); this.persist();
        } });
      }));
    }
    for (const e of this.entities) {
      if (!e.interact) continue;
      const o = e.o;
      if (o.type === 'locker' && !st.searched.has(e.i)) list.push({ pos: e.mesh.position, range: 3.2, label: 'Search locker', can: true, use: () => this.searchLocker(e) });
      if (o.type === 'button' && !st.flags.has('button')) list.push({ pos: e.mesh.position, range: 3.4, label: 'Press the button', can: true, use: () => {
        st.flags.add('button'); e.mesh.userData.btn.position.y = 1.0; this.sound.good();
        this.toast(st.cheese.size >= lvl.cheeseNeeded ? 'Click! The exit gate is ready!' : `Click! Now bring all ${lvl.cheeseNeeded} cheese to the exit gate.`); this.persist();
      } });
      if (o.type === 'computer') list.push({ pos: e.mesh.position, range: 4.6, label: 'Use the computer', can: true, use: () => this.complete(true) });
    }
    return list;
  }

  updateInteract() {
    const p = this.player.pos;
    let best = null, bd = Infinity;
    for (const it of this.buildInteractables()) {
      const d = Math.hypot(p.x - it.pos.x, p.z - it.pos.z);
      if (d < it.range && d < bd) { bd = d; best = it; }
    }
    const btn = this.ui.use;
    if (best) {
      btn.classList.add('show'); btn.classList.toggle('locked', !best.can);
      btn.querySelector('span').textContent = best.label;
      this.ui.prompt.textContent = (this.input.isTouch ? '' : '[E] ') + best.label;
      this.ui.prompt.classList.add('show'); this.ui.prompt.classList.toggle('locked', !best.can);
    } else { btn.classList.remove('show'); this.ui.prompt.classList.remove('show'); }
    return best;
  }

  lockedMsg(label) { this.sound.locked(); this.toast(label); }
  openDoor(d, after, silent) {
    if (!silent) this.sound.door();
    this.state.opened.add(`${d.x},${d.z}`);
    this.world.applyOpen(d);
    after && after();
    this.persist();
  }

  searchLocker(e) {
    const st = this.state;
    st.searched.add(e.i);
    e.mesh.userData.door.rotation.y = -1.9;
    this.sound.door();
    const what = e.o.contains;
    if (!what) this.toast('Empty…');
    else if (what === 'axe') { st.items.add('axe'); this.sound.key(); this.toast('You found an AXE! Smash plank walls with it.'); }
    else if (what === 'secretkey') { st.items.add('secretkey'); this.sound.key(); this.toast('A strange white key… what could it open?'); }
    else if (what.startsWith('key:')) { st.items.add(what); this.sound.key(); this.toast(`You found the ${what.slice(4)} key!`); }
    else if (what.startsWith('note:')) { this.app.showNote(what.slice(5)); }
    this.persist();
  }

  drinkSoda() {
    if (!this.state.items.has('soda')) return;
    this.state.flags.add('drank'); this.sound.fizz(); this.toast('Gulp gulp… *BURP!* 😄');
  }

  // ------------------------------------------------------------------ caught / complete
  onChaseStart() { if (!this.chasing) this.toast('The mouse sees you — RUN!', 1.6); }
  onCaught(mouse) {
    if (this.caught) return;
    this.caught = { t: 0, mouse };
    this.input.reset();
    this.sound.squeak();
    const spooky = this.app.profile.settings.scare === 'spooky';
    this.ui.caught.classList.add('show'); this.ui.caught.classList.toggle('spooky', spooky);
  }
  updateCaught(dt) {
    const c = this.caught;
    c.t += dt;
    if (c.t > 1.7) {
      this.ui.caught.classList.remove('show');
      this.respawn();
      this.caught = null;
      this.toast('The mouse got you! Try another way.');
    }
  }

  complete(secret) {
    if (this.finished) return;
    this.finished = true; this.state.done = true;
    this.sound.win();
    this.app.onChapterComplete(this.lvl, { time: this.time, cheese: this.state.cheese.size, secret, drank: this.state.flags.has('drank') });
  }

  persist() { this.app.saveRun(this.lvl.id, packState(this.state)); }

  // ------------------------------------------------------------------ camera, lights, hud
  updateCamera(dt, orbit) {
    const p = this.player.pos;
    if (this.caught && this.app.profile.settings.scare === 'spooky') {
      const m = this.caught.mouse;
      const head = m.mesh.userData.head.getWorldPosition(new THREE.Vector3());
      const fwd = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
      const t = Math.min(1, this.caught.t * 3);
      const camPos = head.clone().addScaledVector(fwd, 4.2 - t * 1.4); camPos.y -= 0.2;
      this.camera.position.lerp(camPos, 0.5);
      this.camera.lookAt(head);
      return;
    }
    if (orbit) this.camYaw += dt * 0.4;
    const target = new THREE.Vector3(p.x, p.y + 2.3, p.z);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    let dist = this.camDist;
    for (let t = 0.3; t <= this.camDist; t += 0.25) {
      const q = target.clone().addScaledVector(dir, t);
      if (this.world.pointSolid(q.x, q.y, q.z) || this.world.pointSolid(q.x + 0.25, q.y, q.z) || this.world.pointSolid(q.x - 0.25, q.y, q.z) || this.world.pointSolid(q.x, q.y, q.z + 0.25) || this.world.pointSolid(q.x, q.y, q.z - 0.25)) { dist = Math.max(0.8, t - 0.35); break; }
    }
    this.camDistSmooth = this.camDistSmooth ? (dist < this.camDistSmooth ? dist : this.camDistSmooth + (dist - this.camDistSmooth) * Math.min(1, dt * 4)) : dist;
    const pos = target.clone().addScaledVector(dir, this.camDistSmooth);
    if (!this.inSpace) pos.y = Math.min(pos.y, WALL_H - 0.35);
    this.camera.position.copy(pos);
    this.camera.lookAt(target);
    this.avatar.visible = this.camDistSmooth > 1.4;
  }

  updateLights(dt) {
    const p = this.player.pos;
    this.sun.position.set(p.x + 8, p.y + 30, p.z + 5); this.sun.target.position.set(p.x, p.y, p.z);
    this.playerLight.position.set(p.x, p.y + 3.5, p.z);
    const space = this.inSpace;
    if (space !== this.wasSpace) {
      this.wasSpace = space;
      this.scene.background = space ? this.T.space : new THREE.Color(this.theme.bg);
      this.scene.fog.near = space ? 200 : 10; this.scene.fog.far = space ? 600 : 70;
      this.hemi.intensity = space ? 1.4 : 0.75; this.sun.intensity = space ? 1.6 : 0.55;
    }
    this.lightTimer -= dt;
    if (this.lightTimer <= 0) {
      this.lightTimer = 0.4;
      const spots = this.world.lampSpots.slice().sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p));
      this.lampPool.forEach((l, i) => { const s = spots[i]; if (s) { l.position.copy(s); l.intensity = 32; } else l.intensity = 0; });
    }
  }

  updateEntitiesAnim(dt) {
    for (const e of this.entities) {
      if (!e.mesh || e.fixed) continue;
      e.mesh.rotation.y += dt * (e.o.type === 'orbitcheese' ? 0.6 : 2);
      e.mesh.position.y = e.float + Math.sin(this.time * 2.5 + e.i) * (e.o.type === 'orbitcheese' ? 0.6 : 0.2);
    }
    for (const e of this.entities) if (e.o.type === 'portal' && e.mesh) e.mesh.userData.ring.rotation.z += dt * 2;
    if (this.planet) this.planet.rotation.y += dt * 0.03;
    const st = this.state;
    this.world.updateGateSign(st.cheese.size, this.lvl.cheeseNeeded, this.lvl.exitNeeds.includes('button') && !st.flags.has('button') ? ' +🔘' : '');
  }

  toast(msg, secs = 2.6) {
    this.ui.toast.textContent = msg; this.ui.toast.classList.add('show'); this.toastTimer = secs;
  }

  renderHud(force) {
    const st = this.state, lvl = this.lvl;
    const keyColors = [...new Set(lvl.objects.filter(o => o.type === 'key').map(o => o.color).concat(lvl.objects.filter(o => o.type === 'locker' && o.contains?.startsWith('key:')).map(o => o.contains.slice(4))))];
    const sig = [st.cheese.size, ...st.items].join('|');
    if (!force && sig === this.hudSig) return;
    this.hudSig = sig;
    let h = `<div class="ctr">${icon('cheese')}<b>${st.cheese.size}</b><small>/${lvl.cheeseNeeded}</small></div>`;
    for (const k of keyColors) h += `<div class="ctr ${st.items.has('key:' + k) ? '' : 'dim'}">${icon('key', KEY_COLORS[k])}<b>${st.items.has('key:' + k) ? 1 : 0}</b></div>`;
    if (lvl.objects.some(o => o.type === 'plank')) h += `<div class="ctr ${st.items.has('plank') ? '' : 'dim'}">${icon('plank')}<b>${st.items.has('plank') ? 1 : 0}</b></div>`;
    if (st.items.has('axe')) h += `<div class="ctr">${icon('axe')}<b>1</b></div>`;
    if (st.items.has('secretkey')) h += `<div class="ctr">${icon('key', '#f5f0e0')}<b>?</b></div>`;
    if (st.items.has('soda')) h += `<button class="ctr soda" id="sodaBtn">${icon('soda')}</button>`;
    this.ui.counters.innerHTML = h;
    const sb = this.ui.counters.querySelector('#sodaBtn');
    if (sb) { const f = e => { e.preventDefault(); e.stopPropagation(); this.drinkSoda(); }; sb.addEventListener('touchstart', f, { passive: false }); sb.addEventListener('click', f); }
  }

  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }

  dispose() {
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    window.__game = null;
  }
}
