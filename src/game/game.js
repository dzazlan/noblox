// One play session of a Cheddar Chase chapter.
import * as THREE from 'three';
import { TILE, WALL_H, KEY_COLORS, DOOR_KEYS, FLAG_DOORS } from './levels.js';
import { Boss } from './boss.js';
import { tileAt, inZone, pitGroupId, exitReady } from './rules.js';
import { World } from './world.js';
import { GiantMouse } from './mouse.js';
import * as M from '../engine/models.js';
import { clueTexture, wallMapTexture, questionTexture, textTexture } from '../engine/textures.js';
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
        case 'cheese': if (!taken) { e.mesh = M.makeCheese(1.3); e.float = o.table ? 1.75 : 1.3; } break;
        case 'key': if (!taken) { e.mesh = o.card ? M.makeKeyCard(KEY_COLORS[o.color]) : M.makeKey(KEY_COLORS[o.color]); e.mesh.scale.setScalar(o.card ? 1.3 : 1.4); e.float = o.table ? 1.7 : 1.4; } break;
        case 'item': if (!taken) { e.mesh = M.makeToolItem(o.item); e.float = o.table ? 1.7 : 1.2; } break;
        case 'lever': {
          e.mesh = M.makeLever(); e.fixed = true; e.interact = true;
          const [dx, dz] = this.wallDir(o.x, o.z);
          e.mesh.position.set(c.x + dx * (TILE / 2 - 0.1), 2.0, c.z + dz * (TILE / 2 - 0.1)); e.mesh.rotation.y = Math.atan2(-dx, -dz);
          if (this.state.flags.has(o.flag)) e.mesh.userData.arm.rotation.x = 0.6;
          break;
        }
        case 'pc': {
          e.mesh = M.makeComputer(); e.fixed = true; e.interact = true; this.againstWall(o, e.mesh, 3, 1.4);
          e.mesh.userData.screen.material = new THREE.MeshBasicMaterial({ color: this.state.flags.has(o.flag) ? '#2aff6a' : o.broken ? '#202020' : '#2a4aff' });
          break;
        }
        case 'countwall': {
          const [dx, dz] = this.wallDir(o.x, o.z);
          e.mesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
          e.mesh.position.set(c.x + dx * (TILE / 2 - 0.03), 4.2, c.z + dz * (TILE / 2 - 0.03)); e.mesh.rotation.y = Math.atan2(-dx, -dz); e.fixed = true;
          this.countWall = e.mesh; this.countWallKey = null;
          break;
        }
        case 'desk': { e.mesh = M.makeTable(); e.fixed = true; e.mesh.scale.set(1.3, 1, 1); e.mesh.position.set(c.x, 0, c.z); const mon = M.makeComputer(); mon.scale.setScalar(0.45); mon.position.set(0, 0.6, 0); e.mesh.add(mon); this.world.addPropBox(o.x, o.z, { minX: c.x - 1.2, maxX: c.x + 1.2, minZ: c.z - 0.9, maxZ: c.z + 0.9, minY: 0, maxY: 1.2, kind: 'floor' }); break; }
        case 'endgame': case 'scripted': break;
        case 'redcheese': if (!taken) { e.mesh = M.makeRedCheese(); e.float = 1.75; e.hidden = !this.state.flags.has('redbutton'); } break;
        case 'ladder': {
          e.mesh = M.makeLadder(WALL_H); e.fixed = true; e.interact = true;
          const [dx, dz] = this.wallDir(o.x, o.z);
          e.mesh.position.set(c.x + dx * (TILE / 2 - 0.2), 0, c.z + dz * (TILE / 2 - 0.2)); e.mesh.rotation.y = Math.atan2(-dx, -dz);
          break;
        }
        case 'floorlamp': { e.mesh = M.makeFloorLamp(); e.fixed = true; const [dx, dz] = this.wallDir(o.x, o.z); e.mesh.position.set(c.x + dx * 1.4, 0, c.z + dz * 1.4); this.world.lampSpots.push(new THREE.Vector3(c.x, 3, c.z)); break; }
        case 'mousehole': {
          e.mesh = M.makeMouseHole(); e.fixed = true;
          const [dx, dz] = this.wallDir(o.x, o.z);
          e.mesh.position.set(c.x + dx * (TILE / 2 - 0.02), 0.01, c.z + dz * (TILE / 2 - 0.02)); e.mesh.rotation.y = Math.atan2(-dx, -dz);
          break;
        }
        case 'wallmap': {
          const [dx, dz] = this.wallDir(o.x, o.z);
          const L = this.lvl;
          const tex = wallMapTexture(L, [['START', 12, 37, '#30d158'], ['EXIT', 31, 9, '#111'], ['STAIRS', 7, 7, '#888'], ['ELECTRICAL DOOR', 24, 37, '#f2c230'], ['???', 10, 24, '#e01818']]);
          e.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.85), new THREE.MeshBasicMaterial({ map: tex }));
          e.mesh.position.set(c.x + dx * (TILE / 2 - 0.03), 3.4, c.z + dz * (TILE / 2 - 0.03)); e.mesh.rotation.y = Math.atan2(-dx, -dz); e.fixed = true;
          break;
        }
        case 'endgame':
          if (d < 1.8 && this.state.flags.has(o.after) && !this.state.flags.has('endgame')) {
            this.state.flags.add('endgame'); this.sound.teleport(); this.placePlayer(o.to); this.state.checkpoint = o.to;
            this.toast('You were sent back to the very beginning… the end game starts now!', 4); this.persist();
          }
          break;
        case 'scripted':
          if (d < 6 && !this.scripted && !this.state.flags.has('hallwaydone')) {
            this.scripted = 1.6;
            const r = this.entities.find(f => f.o.type === 'statrat' && f.o.facing !== undefined);
            if (r) { r.mesh.visible = true; r.hidden = false; this.scriptRat = r.mesh; }
            this.toast('…something is coming down the hallway!', 2);
          }
          break;
        case 'redq': {
          const [dx, dz] = this.wallDir(o.x, o.z);
          e.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: questionTexture(), transparent: true }));
          e.mesh.position.set(c.x + dx * (TILE / 2 - 0.03), 2.4, c.z + dz * (TILE / 2 - 0.03)); e.mesh.rotation.y = Math.atan2(-dx, -dz); e.fixed = true;
          e.pos.set(c.x + dx * (TILE / 2 - 0.8), 0, c.z + dz * (TILE / 2 - 0.8));
          break;
        }
        case 'statrat': { e.mesh = M.makeMouse('#9a7350'); e.fixed = true; e.mesh.position.set(c.x, 0, c.z); e.mesh.rotation.y = o.facing ?? -Math.PI / 2; if (o.hidden) e.hidden = true; break; }
        case 'gbutton': {
          e.mesh = M.makeWallButton(); e.fixed = true; e.interact = true;
          const [dx, dz] = this.wallDir(o.x, o.z);
          e.mesh.position.set(c.x + dx * (TILE / 2 - 0.07), 2.2, c.z + dz * (TILE / 2 - 0.07)); e.mesh.rotation.y = Math.atan2(-dx, -dz);
          if (this.state.searched.has(i)) e.mesh.userData.btn.material.color.set('#e8423a');
          break;
        }
        case 'readycircle': e.mesh = M.makeReadyCircle(); e.fixed = true; break;
        case 'chapterdoor': { e.mesh = M.makeChapterDoor(); e.fixed = true; this.againstWall(o, e.mesh, 3.2, 0.5); break; }
        case 'boss': {
          const a = { x0: o.x, z0: o.z, x1: o.x, z1: o.z };
          while (tileAt(this.lvl, a.x0 - 1, o.z) === '.') a.x0--; while (tileAt(this.lvl, a.x1 + 1, o.z) === '.') a.x1++;
          while (tileAt(this.lvl, o.x, a.z0 - 1) === '.') a.z0--; while (tileAt(this.lvl, o.x, a.z1 + 1) === '.') a.z1++;
          this.boss = new Boss(this, a); this.boss.rat.visible = false;
          if (this.state.flags.has('bossdown')) { this.boss.pedestal = M.makePedestal(); this.boss.pedestal.position.copy(this.boss.center); this.boss.group.add(this.boss.pedestal); }
          return;
        }
        case 'plank': if (!taken) { e.mesh = M.makePlank(this.T, 3); e.mesh.rotation.z = 0.3; e.float = 0.9; } break;
        case 'soda': if (!taken) { e.mesh = M.makeSoda(); e.mesh.scale.setScalar(1.6); e.float = o.table ? 1.75 : 1.2; } break;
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
        case 'crates':
          e.mesh = M.makeCrates(this.T); e.fixed = true;
          if (o.free) { e.mesh.position.set(c.x, 0, c.z); this.world.addPropBox(o.x, o.z, { minX: c.x - 0.85, maxX: c.x + 0.85, minZ: c.z - 0.85, maxZ: c.z + 0.85, minY: 0, maxY: 1.6, kind: 'floor' }); }
          else this.againstWall(o, e.mesh, 1.7, 1.7);
          break;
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
      if (o.table && !taken) { const t = M.makeTable(); t.position.set(c.x, base, c.z); this.scene.add(t); e.table = t; }
      if (e.mesh) {
        if (!e.fixed) e.mesh.position.set(c.x, e.float, c.z);
        else if (o.type === 'portal' || o.type === 'drop') e.mesh.position.set(c.x, 0, c.z);
        this.scene.add(e.mesh);
        if (e.hidden) e.mesh.visible = false;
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

    if (this.cutscene) { this.cutscene.t -= dt; this.updateCamera(dt); if (this.cutscene.t <= 0) this.cutscene = null; return; }
    this.updatePlayer(dt);
    this.updateTriggers(dt);
    this.syncFlagDoors();
    this.updateButtonTimer(dt);
    this.updateHack(dt);
    this.updateScript(dt);
    this.updateCountWall();
    if (this.boss) this.boss.update(dt);
    const nearest = this.updateInteract();
    if (inp.consumeUse() && nearest) nearest.use();

    let closest = 999, anyChase = false;
    for (const m of this.mice) { const d = m.update(dt) ?? 999; closest = Math.min(closest, d); if (m.state === 'chase') anyChase = true; }
    this.chasing = anyChase;
    if (anyChase) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) { this.heartTimer = closest < 15 ? 0.6 : 0.9; this.sound.heartbeat(closest < 15 ? 0.14 : 0.08); }
    }
    this.ui.vignette.style.opacity = anyChase ? (Math.max(0, 1 - closest / 30) * 0.7).toFixed(2) : '0';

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
        case 'cheese': case 'key': case 'plank': case 'soda': case 'redcheese': case 'item':
          if (!this.state.taken.has(e.i) && !e.hidden && d < 2.0 && Math.abs(dy) < 2.5) this.pickup(e);
          break;
        case 'endgame':
          if (d < 1.8 && this.state.flags.has(o.after) && !this.state.flags.has('endgame')) {
            this.state.flags.add('endgame'); this.sound.teleport(); this.placePlayer(o.to); this.state.checkpoint = o.to;
            this.toast('You were sent back to the very beginning… the end game starts now!', 4); this.persist();
          }
          break;
        case 'scripted':
          if (d < 6 && !this.scripted && !this.state.flags.has('hallwaydone')) {
            this.scripted = 1.6;
            const r = this.entities.find(f => f.o.type === 'statrat' && f.o.facing !== undefined);
            if (r) { r.mesh.visible = true; r.hidden = false; this.scriptRat = r.mesh; }
            this.toast('…something is coming down the hallway!', 2);
          }
          break;
        case 'redq':
          if (d < 1.6 && this.portalCooldown <= 0) { this.sound.teleport(); this.placePlayer(o.to); this.portalCooldown = 1.2; this.toast('A strange room… the rat isn\'t moving.', 3); }
          break;
        case 'readycircle':
          if (d < 1.4 && this.boss && !this.boss.active && !this.state.flags.has('bossdown')) {
            const b = this.boss; this.sound.teleport();
            this.player.pos.set(b.center.x - 10, 0.05, b.center.z); this.player.vel.set(0, 0, 0); this.camYaw = -Math.PI / 2 + Math.PI; b.start();
          }
          break;
        case 'chapterdoor':
          if (d < 1.8 && !this.leaving) {
            if (this.app.unlocked(o.to)) { this.leaving = true; this.sound.teleport(); this.persist(); setTimeout(() => this.app.startChapter(o.to, !!this.app.runs[o.to]), 300); }
            else if (this.toastTimer <= 0) this.toast('This doorway leads to Chapter 2. Escape this chapter first!');
          }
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
            if (o.rage) { this.state.flags.add('arena'); for (const m of this.mice) if (m.spec.arena) m.reset(); this.toast('RUN! The rats are behind you — follow the path to the end!', 3); }
            if (o.type === 'drop' && o.x === 15) this.state.flags.add('slid');
            if (o.flag) this.state.flags.add(o.flag);
            if ((o.scare && !this.state.flags.has('scare:' + o.x)) || (o.redflash && !this.state.flags.has('scare:' + o.x))) {
              this.state.flags.add('scare:' + o.x); this.flash('#ff5a5a');
              if (o.scare) { for (const f of this.entities) if (f.o.type === 'statrat' && f.o.hidden && f.o.facing === undefined) { f.mesh.visible = true; f.hidden = false; } this.toast('Eek! The lights went red… they\'re just statues. Find the code!', 3.5); }
            }
            if (o.flag === 'spacedone') this.toast('You made it across Space! Follow the red carpet…', 3);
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
    if (o.type === 'item') { st.items.add(o.item); this.sound.key(); this.toast(`You got the ${o.label || o.item}!`); }
    if (o.type === 'cheese' && o.flag) st.flags.add(o.flag);
    if (o.type === 'cheese') { st.cheese.add(e.i); this.sound.cheese(); this.toast(`Cheese! ${st.cheese.size}/${this.lvl.cheeseNeeded}`); this.app.addCheese(); }
    if (o.type === 'key') { st.items.add('key:' + o.color); this.sound.key(); this.toast(`You got the ${o.color} ${o.card ? 'keycard' : 'key'}!`); }
    if (o.type === 'plank') { st.items.add('plank'); this.sound.key(); this.toast('You got a plank! Use it to cross a pit.'); }
    if (o.type === 'soda') { st.items.add('soda'); this.sound.fizz(); this.toast('A can of cola! Tap it to take a sip. (Interesting…)'); }
    if (o.type === 'redcheese') { st.items.add('redcheese'); this.sound.key(); this.toast('The RED CHEESE! Maybe the rat would like it… let it catch you.', 4); }
    if (e.table) { /* table stays as decoration */ }
    if (o.to) { setTimeout(() => { this.sound.teleport(); this.placePlayer(o.to); this.state.checkpoint = this.state.checkpoint || this.lvl.spawn; this.faceOpen(); if (o.toMsg) this.toast(o.toMsg, 4); }, 350); }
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
        label = can ? `Unlock ${key} door` : `Needs the ${key} ${this.lvl.objects.some(q => q.card && q.color === key) ? 'keycard' : 'key'}`;
        use = () => can ? this.openDoor(d) : this.lockedMsg(label);
      } else if (d.c === 'K') {
        label = 'Use keypad'; can = true; use = () => this.app.openKeypad(lvl.code, st.cluesSeen, ok => { if (ok) this.openDoor(d); });
      } else if (d.c === 'E') {
        can = exitReady(lvl, st);
        const needBtn = lvl.exitNeeds.includes('button') && !st.flags.has('button');
        label = can ? 'Open the exit gate!' : (st.cheese.size < lvl.cheeseNeeded ? `Bring all ${lvl.cheeseNeeded} cheese (${st.cheese.size}/${lvl.cheeseNeeded})` : needBtn ? 'Press the button first' : 'Locked');
        use = () => can ? this.openDoor(d) : this.lockedMsg(label);
      } else if (d.c === 'f') {
        can = st.items.has('extinguisher'); label = can ? 'Spray the fire extinguisher' : 'Too hot! Find a fire extinguisher';
        use = () => { if (!can) return this.lockedMsg(label); st.flags.add('fireout'); this.sound.fizz(); this.toast('Pssshhh… the fire is out!'); this.persist(); };
      } else if (d.c === 'w') {
        can = false; label = 'A window… there is a room on the other side'; use = () => this.toast(label);
      } else if (FLAG_DOORS[d.c] || d.c === 'D') {
        can = false;
        label = { D: 'Locked — a button somewhere opens it', L: 'A large locked door…', C: 'Locked tight', Z: '???', g: 'Press all 6 green buttons', h: 'A wall… something might move it', k: 'Locked — maybe a lever?', m: 'Security gate — a computer controls it', q: 'Security gate — a computer controls it', j: 'A strange door… collect every cheese' }[d.c] || 'Locked';
        use = () => this.lockedMsg(label);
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
      if (o.type === 'button' && o.opens) list.push({ pos: e.mesh.position, range: 3.4, label: this.buttonTimer ? `Button (${Math.ceil(this.buttonTimer.t)}s)` : 'Press the green button', can: !this.buttonTimer, use: () => {
        if (this.buttonTimer) return;
        const d = this.world.doors.get(o.opens.join(','));
        if (!d) return;
        this.sound.good(); e.mesh.userData.btn.position.y = 1.0;
        this.state.opened.add(o.opens.join(',')); this.world.applyOpen(d);
        this.buttonTimer = { t: o.timer || 30, door: d, btn: e.mesh.userData.btn };
        this.toast(`The Button Door is open for ${o.timer || 30} seconds — GO!`, 3);
      } });
      else if (o.type === 'button' && o.flag) { if (!st.flags.has(o.flag)) list.push({ pos: e.mesh.position, range: 3.4, label: 'Press the button', can: true, use: () => {
        st.flags.add(o.flag); e.mesh.userData.btn.position.y = 1.0; this.sound.good();
        if (o.flag === 'redbutton') this.startCutscene();
        this.persist();
      } }); }
      else if (o.type === 'button' && !st.flags.has('button')) list.push({ pos: e.mesh.position, range: 3.4, label: 'Press the button', can: true, use: () => {
        st.flags.add('button'); e.mesh.userData.btn.position.y = 1.0; this.sound.good();
        this.toast(st.cheese.size >= lvl.cheeseNeeded ? 'Click! The exit gate is ready!' : `Click! Now bring all ${lvl.cheeseNeeded} cheese to the exit gate.`); this.persist();
      } });
      if (o.type === 'lever' && !st.flags.has(o.flag)) list.push({ pos: e.mesh.position, range: 3.2, label: o.label || 'Pull the lever', can: true, use: () => {
        st.flags.add(o.flag); e.mesh.userData.arm.rotation.x = 0.6; this.sound.door(); this.toast('Clunk! A door opened.'); this.persist();
      } });
      if (o.type === 'pc' && !st.flags.has(o.flag)) {
        const has = st.items.has(o.needs), ready = !o.after || st.flags.has(o.after);
        const label = !has ? (o.broken ? 'Broken computer — needs a toolbox' : 'Locked computer — needs the computer key') : !ready ? 'Turn on the computer next to it first' : this.hack && this.hack.e === e ? `${o.broken ? 'Repairing' : 'Hacking'}… ${Math.round(this.hack.t / 2 * 100)}%` : (o.broken ? 'Repair with the toolbox (hold)' : 'Use the computer key (hold)');
        list.push({ pos: e.mesh.position, range: 3.8, label, can: has && ready, use: () => {
          if (!has || !ready) return this.lockedMsg(label);
          if (!this.hack) this.hack = { e, t: 0 };
        } });
      }
      if (o.type === 'ladder') list.push({ pos: e.mesh.position, range: 3.0, label: o.label || 'Climb', can: true, use: () => { this.sound.step(0.1); this.placePlayer(o.to); this.faceOpen(); } });
      if (o.type === 'gbutton' && !st.searched.has(e.i)) list.push({ pos: e.mesh.position, range: 3.0, label: 'Press the green button', can: true, use: () => {
        st.searched.add(e.i); e.mesh.userData.btn.material.color.set('#e8423a'); e.mesh.userData.btn.material.emissive.set('#5a0a0a'); this.sound.beep();
        const n = this.entities.filter(f => f.o.type === 'gbutton' && st.searched.has(f.i)).length, total = this.entities.filter(f => f.o.type === 'gbutton').length;
        if (n >= total) { st.flags.add('greybuttons'); this.sound.good(); this.toast('All 6 buttons pressed! The gate in the middle opened.', 3); }
        else this.toast(`Button ${n}/${total}`);
        this.persist();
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

  syncFlagDoors() {
    const st = this.state;
    if (st.cheese.size >= this.lvl.cheeseNeeded && st.flags.has('hallwaydone') && !st.flags.has('glowdoor')) { st.flags.add('glowdoor'); this.toast('The glowing door by the cheese-count wall is open!', 4); }
    for (const d of this.world.doors.values()) {
      const f = FLAG_DOORS[d.c];
      if (!f || d.open) continue;
      const ok = f === 'ch1done' ? !!this.app.progress.completed[this.lvl.id] : st.flags.has(f);
      if (ok) { st.opened.add(`${d.x},${d.z}`); this.world.applyOpen(d, f === 'ch1done'); }
    }
    for (const e of this.entities) if (e.o.type === 'redcheese' && e.hidden && st.flags.has('redbutton')) { e.hidden = false; e.mesh.visible = true; }
  }

  updateHack(dt) {
    const h = this.hack; if (!h) return;
    const p = this.player.pos;
    if (Math.hypot(p.x - h.e.mesh.position.x, p.z - h.e.mesh.position.z) > 4.2) { this.hack = null; this.toast('Stay at the computer until the screen turns green!'); return; }
    h.t += dt;
    if (Math.floor(h.t * 4) !== Math.floor((h.t - dt) * 4)) this.sound.beep();
    if (h.t >= 2) {
      const o = h.e.o; this.state.flags.add(o.flag); this.hack = null;
      h.e.mesh.userData.screen.material.color.set('#2aff6a'); this.sound.good();
      this.toast(o.broken ? 'Fixed! The computer powers on — a gate opened.' : 'The screen turned green! Doors around the map opened.', 3); this.persist();
    }
  }
  updateScript(dt) {
    if (!this.scripted) return;
    this.scripted -= dt;
    if (this.scriptRat) { this.scriptRat.position.x -= dt * 9; }
    if (this.scripted <= 0) {
      this.scripted = 0;
      this.ui.caught.classList.add('show'); this.sound.squeak();
      setTimeout(() => this.ui.caught.classList.remove('show'), 1700);
      const o = this.lvl.objects.find(q => q.type === 'scripted');
      this.state.flags.add('hallwaydone'); this.placePlayer(o.to); this.state.checkpoint = o.to;
      if (this.scriptRat) this.scriptRat.visible = false;
      this.toast('Back at the start — and your cheese is safe! Now go to the cheese-count wall…', 4); this.persist();
    }
  }
  updateCountWall() {
    if (!this.countWall) return;
    const n = this.state.cheese.size, need = this.lvl.cheeseNeeded, key = `${n}/${need}`;
    if (key === this.countWallKey) return;
    this.countWallKey = key;
    this.countWall.material.map?.dispose();
    this.countWall.material.map = textTexture([`🧀 ${n} / ${need}`], { w: 512, h: 300, bg: '#0c140c', fg: n >= need ? '#7dff8a' : '#ffcc33', font: 'bold 110px sans-serif' });
    this.countWall.material.needsUpdate = true;
  }
  flash(color) {
    const v = this.ui.vignette; v.style.transition = 'none'; v.style.background = color; v.style.opacity = '0.45';
    setTimeout(() => { v.style.transition = ''; v.style.opacity = '0'; setTimeout(() => { v.style.background = ''; }, 500); }, 350);
  }

  updateButtonTimer(dt) {
    const b = this.buttonTimer; if (!b) return;
    const before = Math.ceil(b.t);
    b.t -= dt;
    if (Math.ceil(b.t) !== before && b.t > 0 && (b.t < 10 || Math.ceil(b.t) % 5 === 0)) { this.toast(`Button Door closes in ${Math.ceil(b.t)}…`, 1.1); this.sound.beep(); }
    if (b.t <= 0) {
      const [tx, tz] = this.playerTile();
      if (tx === b.door.x && tz === b.door.z) return; // never close on the player
      this.state.opened.delete(`${b.door.x},${b.door.z}`);
      this.world.closeDoor(b.door); this.sound.door();
      b.btn.position.y = 1.15; this.buttonTimer = null;
      // trapped inside? the original shows a glowing hole that takes you back
      const inside = this.closetTiles(b.door).some(([x, z]) => x === tx && z === tz);
      if (inside) { this.toast('The door shut! A glowing hole takes you back to the start…', 3); setTimeout(() => this.placePlayer(this.lvl.spawn), 1200); }
    }
  }
  closetTiles(door) {
    const out = [];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = door.x + dx, z = door.z + dz;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => tileAt(this.lvl, x + a, z + b) !== '#').length;
      if (tileAt(this.lvl, x, z) === '.' && n === 1) out.push([x, z]);
    }
    return out;
  }

  startCutscene() {
    const rc = this.entities.find(e => e.o.type === 'redcheese');
    if (!rc) return;
    rc.hidden = false; rc.mesh.visible = true;
    const at = rc.mesh.position.clone();
    this.cutscene = { t: 3.2, look: at, pos: at.clone().add(new THREE.Vector3(4, 3, 4)) };
    this.toast('Something appeared in the spawn room… the RED CHEESE!', 3.5);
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
    const list = [].concat(e.o.contains || []);
    if (list.length > 1 || (list.length === 1 && ['cheese', 'board', 'soda', 'toolbox', 'extinguisher', 'computerkey'].includes(list[0]))) {
      const names = [];
      for (const w of list) {
        if (w === 'cheese') { st.cheese.add(`L${e.i}`); this.app.addCheese(); names.push('🧀 cheese'); }
        else if (w === 'board') { st.items.add('plank'); names.push('a board'); }
        else if (w === 'soda') { st.items.add('soda'); names.push('a can of cola'); }
        else if (w.startsWith('key:')) { st.items.add(w); names.push(`the ${w.slice(4)} key`); }
        else { st.items.add(w); names.push({ toolbox: 'a toolbox', axe: 'an axe', extinguisher: 'a fire extinguisher', computerkey: 'the computer key' }[w] || w); }
      }
      if (list.includes('cheese')) this.sound.cheese(); else this.sound.key();
      this.toast('Found ' + names.join(' + ') + (list.includes('cheese') ? `  (${st.cheese.size}/${this.lvl.cheeseNeeded})` : ''), 3);
      this.persist(); return;
    }
    const what = list[0];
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
  onChaseStart() { if (!this.chasing) this.toast('The mouse spotted you — run! 🐭', 1.6); }
  onCaught(mouse) {
    if (this.caught) return;
    if (mouse.spec.grey) {
      this.sound.squeak(); this.toast('The Grey Maze Rat sent you back to the safe zone!', 3);
      this.placePlayer(this.lvl.spawn); mouse.reset(); return;
    }
    if (this.state.items.has('redcheese')) {
      this.state.items.delete('redcheese'); this.state.flags.add('space');
      const sp = this.lvl.objects.find(o => o.type === 'checkpoint' && inZone(this.lvl, o.x, o.z, 'space'));
      this.sound.squeak(); this.sound.teleport(); mouse.reset();
      this.placePlayer([sp.x, sp.z]); this.state.checkpoint = [sp.x, sp.z];
      this.toast('The rat gobbled the Red Cheese… and you\'re in SPACE! Jump across the platforms.', 4);
      this.persist(); return;
    }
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
      this.toast('Back at the checkpoint — your cheese is safe! Try another way.');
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
    if (this.cutscene) { this.camera.position.copy(this.cutscene.pos); this.camera.lookAt(this.cutscene.look); return; }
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
    const allKeys = [...new Set(lvl.objects.filter(o => o.type === 'key').map(o => o.color).concat(lvl.objects.filter(o => o.type === 'locker').flatMap(o => [].concat(o.contains || [])).filter(w => typeof w === 'string' && w.startsWith('key:')).map(w => w.slice(4))))];
    const keyColors = allKeys.filter((k, i) => i < 4 || st.items.has('key:' + k));
    const sig = [st.cheese.size, ...st.items].join('|');
    if (!force && sig === this.hudSig) return;
    this.hudSig = sig;
    let h = `<div class="ctr">${icon('cheese')}<b>${st.cheese.size}</b><small>/${lvl.cheeseNeeded}</small></div>`;
    for (const k of keyColors) h += `<div class="ctr ${st.items.has('key:' + k) ? '' : 'dim'}">${icon('key', KEY_COLORS[k])}<b>${st.items.has('key:' + k) ? 1 : 0}</b></div>`;
    if (lvl.objects.some(o => o.type === 'plank')) h += `<div class="ctr ${st.items.has('plank') ? '' : 'dim'}">${icon('plank')}<b>${st.items.has('plank') ? 1 : 0}</b></div>`;
    if (st.items.has('axe')) h += `<div class="ctr">${icon('axe')}<b>1</b></div>`;
    if (st.items.has('secretkey')) h += `<div class="ctr">${icon('key', '#f5f0e0')}<b>?</b></div>`;
    for (const [it, em] of [['computerkey', '💾'], ['toolbox', '🧰'], ['extinguisher', '🧯']]) if (st.items.has(it)) h += `<div class="ctr"><span style="font-size:26px">${em}</span></div>`;
    if (st.items.has('redcheese')) h += `<div class="ctr">${icon('cheese').replace('#ffc928', '#e0242c')}<b>!</b></div>`;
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
