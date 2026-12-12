// The giant mouse: patrols, hears and sees the player, chases with grid pathfinding.
import * as THREE from 'three';
import { TILE } from './levels.js';
import { mousePassable, tileAt } from './rules.js';
import { makeMouse, setMouseAngry } from '../engine/models.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class GiantMouse {
  constructor(game, spec) {
    this.game = game; this.spec = spec;
    this.mesh = makeMouse(spec.color);
    this.home = [spec.x, spec.z];
    this.pos = new THREE.Vector3((spec.x + 0.5) * TILE, 0, (spec.z + 0.5) * TILE);
    this.mesh.position.copy(this.pos);
    this.yaw = 0;
    this.state = 'patrol';
    this.path = []; this.repath = 0; this.lostTimer = 0; this.lastSeen = null;
    this.stepTimer = 0; this.beatTimer = 0; this.idle = 0;
    this.bob = 0;
  }

  get lvl() { return this.game.lvl; }
  tile() { return [Math.floor(this.pos.x / TILE), Math.floor(this.pos.z / TILE)]; }
  passable(x, z) { return mousePassable(this.lvl, this.game.state, x, z); }

  reset() {
    this.pos.set((this.home[0] + 0.5) * TILE, 0, (this.home[1] + 0.5) * TILE);
    this.path = []; this.state = 'patrol'; this.idle = 1.5;
  }

  /** BFS from mouse tile to goal; if goal isn't walkable, stop next to it. */
  findPath(goal) {
    const [sx, sz] = this.tile();
    const W = this.lvl.map[0].length;
    const id = (x, z) => z * W + x;
    const prev = new Map(); prev.set(id(sx, sz), -1);
    const q = [[sx, sz]]; let best = null, bestD = Infinity;
    let head = 0;
    while (head < q.length && head < 4000) {
      const [x, z] = q[head++];
      const d = Math.abs(x - goal[0]) + Math.abs(z - goal[1]);
      if (d < bestD) { bestD = d; best = [x, z]; }
      if (d === 0) break;
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz, k = id(nx, nz);
        if (prev.has(k) || !this.passable(nx, nz)) continue;
        prev.set(k, id(x, z)); q.push([nx, nz]);
      }
    }
    if (!best) return [];
    const out = []; let k = id(best[0], best[1]);
    while (k !== -1 && k !== id(sx, sz)) { out.unshift([k % W, Math.floor(k / W)]); k = prev.get(k); }
    return out;
  }

  randomPatrolGoal() {
    const [sx, sz] = this.tile();
    for (let i = 0; i < 40; i++) {
      const x = sx + Math.round((Math.random() - 0.5) * 20), z = sz + Math.round((Math.random() - 0.5) * 20);
      if (this.passable(x, z)) return [x, z];
    }
    return this.home;
  }

  canSensePlayer() {
    const p = this.game.player;
    const pt = this.game.playerTile();
    const safe = 'zv'.includes(tileAt(this.lvl, pt[0], pt[1]));
    if (safe || this.game.inSpace) return false;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (d > 38) return false;
    const eyes = this.pos, target = p.pos;
    const visible = this.game.world.lineClear(eyes, target);
    if (visible && d < 34) return true;
    if (d < 9 && (visible || d < 6)) return true;
    if (this.game.player.sprinting && d < 15 && visible) return true;
    return false;
  }

  update(dt) {
    const g = this.game;
    if (this.spec.arena && !g.state.flags.has('arena')) { this.mesh.visible = false; return 999; }
    this.mesh.visible = true;
    if (this.idle > 0) { this.idle -= dt; this.animate(dt, 0); return; }
    const sensed = (this.spec.arena && g.state.flags.has('arena') && !g.inSpace) || this.canSensePlayer();
    const diff = g.difficultyMul;
    const rage = this.spec.arena && g.state.flags.has('arena') ? 1.1 : 1;
    if (sensed) {
      if (this.state !== 'chase') g.onChaseStart(this);
      this.state = 'chase'; this.lostTimer = 0; this.lastSeen = g.playerTile();
    } else if (this.state === 'chase') {
      this.lostTimer += dt;
      if (this.lostTimer > 3.5) { this.state = 'search'; this.path = this.findPath(this.lastSeen || this.home); }
    }
    this.repath -= dt;
    if (this.state === 'chase' && this.repath <= 0) { this.path = this.findPath(this.lastSeen); this.repath = 0.3; }
    if (this.state !== 'chase' && this.path.length === 0) {
      this.state = 'patrol';
      if (Math.random() < 0.01 || this.repath < -2) { this.path = this.findPath(this.randomPatrolGoal()); this.repath = 0; }
    }
    const speed = (this.state === 'chase' ? 11.5 : this.state === 'search' ? 7 : 4.5) * diff * this.spec.speed * rage;
    let moving = 0;
    if (this.path.length) {
      const [tx, tz] = this.path[0];
      const target = new THREE.Vector3((tx + 0.5) * TILE, 0, (tz + 0.5) * TILE);
      // when chasing on the last tile, aim straight at the player
      if (this.state === 'chase' && this.path.length === 1 && this.passable(...g.playerTile())) target.set(g.player.pos.x, 0, g.player.pos.z);
      const to = target.clone().sub(this.pos); to.y = 0;
      const d = to.length();
      if (d < 0.3) this.path.shift();
      else {
        const step = Math.min(d, speed * dt);
        this.pos.addScaledVector(to.normalize(), step);
        const want = Math.atan2(to.x, to.z);
        let dy = want - this.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
        this.yaw += dy * Math.min(1, dt * 8);
        moving = speed;
      }
    } else if (this.state === 'chase') {
      // can't reach (player in a vent/safe room) – stare
      const to = g.player.pos.clone().sub(this.pos);
      this.yaw = Math.atan2(to.x, to.z);
    }
    setMouseAngry(this.mesh, this.state === 'chase');
    this.animate(dt, moving);

    // sounds: thumping footsteps get louder as it comes closer
    const d = Math.hypot(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z);
    if (moving) {
      this.stepTimer -= dt * (moving / 6);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.55;
        const vol = Math.max(0, 1 - d / 40) * 0.35;
        if (vol > 0.02) {
          const rel = this.pos.clone().sub(g.camera.position).normalize();
          const right = new THREE.Vector3(Math.cos(g.camYaw), 0, -Math.sin(g.camYaw));
          g.sound.thump(vol, Math.max(-1, Math.min(1, rel.dot(right))));
        }
      }
    }
    // catch
    const pt = g.playerTile();
    const safe = 'zv'.includes(tileAt(this.lvl, pt[0], pt[1]));
    if (!safe && d < 2.7 && g.player.pos.y < 3 && !g.inSpace) g.onCaught(this);
    return d;
  }

  animate(dt, moving) {
    this.bob += dt * (moving ? moving * 0.9 : 1.5);
    this.mesh.position.set(this.pos.x, Math.abs(Math.sin(this.bob)) * (moving ? 0.35 : 0.05), this.pos.z);
    this.mesh.rotation.y = this.yaw;
    const f = this.mesh.userData.feet;
    f.forEach((ft, i) => { ft.position.y = 0.25 + (moving ? Math.max(0, Math.sin(this.bob + i * Math.PI / 2)) * 0.4 : 0); });
    this.mesh.userData.head.rotation.x = Math.sin(this.bob * 0.5) * 0.06;
    this.mesh.userData.tail.rotation.y = Math.sin(this.bob * 0.7) * 0.3;
  }
}
