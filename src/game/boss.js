// The Rat boss fight from the secret ending.
// Attacks (as described for the original): Spin (chases you), Cheese Rain, Wedge Spin, Pound (shockwave – jump over it).
// Run into the big shiny cheese wedges to damage the rat; it drops hearts that heal you.
import * as THREE from 'three';
import { TILE } from './levels.js';
import { makeMouse, makeCheese, makeHeart, makePedestal, setMouseAngry } from '../engine/models.js';

const ATTACKS = ['spin', 'rain', 'wedgespin', 'pound'];

export class Boss {
  constructor(game, arena) {
    this.game = game;
    this.arena = arena; // {x0,z0,x1,z1} in tiles
    this.min = new THREE.Vector3(arena.x0 * TILE + 2, 0, arena.z0 * TILE + 2);
    this.max = new THREE.Vector3((arena.x1 + 1) * TILE - 2, 0, (arena.z1 + 1) * TILE - 2);
    this.center = this.min.clone().add(this.max).multiplyScalar(0.5);
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.rat = makeMouse('#5f8a4a'); this.rat.scale.setScalar(1.7); this.group.add(this.rat);
    this.active = false; this.defeated = false;
    this.maxHp = 8; this.hearts = 5;
    this.projectiles = []; this.wedges = []; this.pickups = [];
    this.ui = game.ui.bossbar;
  }

  rand() { return new THREE.Vector3(THREE.MathUtils.lerp(this.min.x, this.max.x, Math.random()), 0, THREE.MathUtils.lerp(this.min.z, this.max.z, Math.random())); }

  start() {
    this.active = true; this.defeated = false;
    this.hp = this.maxHp; this.hearts = 5; this.inv = 0;
    this.pos = this.center.clone().add(new THREE.Vector3(8, 0, 0)); this.yaw = -Math.PI / 2; this.vy = 0; this.y = 0;
    this.attack = 'intro'; this.t = 0; this.attackIdx = -1;
    this.clearAll();
    this.rat.visible = true;
    if (this.pedestal) { this.group.remove(this.pedestal); this.pedestal = null; }
    for (let i = 0; i < 2; i++) this.spawnWedge();
    this.ui.classList.add('show');
    this.renderUi();
    this.game.toast('THE RAT! Run into the shiny cheese to hurt it. Jump over shockwaves!', 4);
  }

  clearAll() {
    for (const a of [...this.projectiles, ...this.wedges, ...this.pickups]) this.group.remove(a.mesh);
    this.projectiles = []; this.wedges = []; this.pickups = []; this.respawns = [];
  }

  spawnWedge() {
    const mesh = makeCheese(2.2);
    mesh.material = new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: '#a07a00', metalness: 0.4, roughness: 0.2 });
    let p; do { p = this.rand(); } while (p.distanceTo(this.pos || this.center) < 8);
    mesh.position.set(p.x, 1.6, p.z);
    this.group.add(mesh);
    this.wedges.push({ mesh, pos: p });
  }

  renderUi() {
    const hp = Math.max(0, this.hp);
    this.ui.innerHTML = `<div class="bname">THE RAT</div><div class="bhp"><i style="width:${hp / this.maxHp * 100}%"></i></div><div class="phearts">${'❤️'.repeat(Math.max(0, this.hearts))}${'🖤'.repeat(Math.max(0, 5 - this.hearts))}</div>`;
  }

  hurtPlayer(from) {
    if (this.inv > 0 || this.defeated) return;
    this.hearts--; this.inv = 1.4;
    const g = this.game, p = g.player;
    const away = p.pos.clone().sub(from); away.y = 0; away.normalize();
    p.vel.x = away.x * 22; p.vel.z = away.z * 22; p.vel.y = 9;
    g.sound.locked(); g.ui.vignette.style.opacity = '0.8';
    this.renderUi();
    if (this.hearts <= 0) {
      g.toast('The Rat won this time… try again!', 3);
      this.stop();
      g.placePlayer([58, 40]);
    }
  }

  stop() { this.active = false; this.clearAll(); this.ui.classList.remove('show'); this.rat.visible = false; }

  nextAttack() {
    this.attackIdx = (this.attackIdx + 1) % ATTACKS.length;
    this.attack = ATTACKS[this.attackIdx]; this.t = 0;
    const names = { spin: 'Spin!', rain: 'Cheese Rain!', wedgespin: 'Wedge Spin!', pound: 'Pound — JUMP!' };
    this.game.toast(names[this.attack], 1.4);
    if (this.attack === 'wedgespin') {
      for (let i = 0; i < 6; i++) {
        const mesh = makeCheese(1.3); this.group.add(mesh);
        this.projectiles.push({ kind: 'orbit', mesh, a: i / 6 * Math.PI * 2, r: 3, life: 5 });
      }
    }
    if (this.attack === 'pound') { this.vy = 16; }
  }

  update(dt) {
    if (!this.active) {
      if (this.pedestal) {
        const orb = this.pedestal.userData;
        orb.halo.scale.setScalar(1 + Math.sin(performance.now() / 300) * 0.1);
        const d = this.game.player.pos.distanceTo(new THREE.Vector3(this.pedestal.position.x, this.game.player.pos.y, this.pedestal.position.z));
        if (d < 2.6) this.game.complete(true);
      }
      return;
    }
    const g = this.game, p = g.player.pos, diff = g.difficultyMul;
    this.inv = Math.max(0, this.inv - dt);
    for (let i = this.respawns.length - 1; i >= 0; i--) { this.respawns[i] -= dt; if (this.respawns[i] <= 0) { this.respawns.splice(i, 1); this.spawnWedge(); } }
    this.t += dt;
    if (this.flash > 0) { this.flash -= dt; if (this.flash <= 0) this.rat.userData.body.material.emissive.set('#000'); }
    const toP = p.clone().sub(this.pos); toP.y = 0; const dist = toP.length();
    let speed = 0;
    switch (this.attack) {
      case 'intro': if (this.t > 2.5) this.nextAttack(); break;
      case 'spin': speed = 10.5 * diff; this.rat.rotation.z = 0; this.spinA = (this.spinA || 0) + dt * 14; if (this.t > 6) this.nextAttack(); break;
      case 'rain':
        this.rainT = (this.rainT || 0) - dt;
        if (this.rainT <= 0 && this.t < 4) {
          this.rainT = 0.45;
          const at = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));
          const mesh = makeCheese(1.1); mesh.position.set(at.x, 16, at.z); this.group.add(mesh);
          const mark = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 20), new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
          mark.rotation.x = -Math.PI / 2; mark.position.set(at.x, 0.05, at.z); this.group.add(mark);
          this.projectiles.push({ kind: 'rain', mesh, mark, vy: -4, life: 5 });
        }
        if (this.t > 5.5) this.nextAttack();
        break;
      case 'wedgespin': speed = 3; if (this.t > 5.5) this.nextAttack(); break;
      case 'pound':
        this.vy -= 30 * dt; this.y += this.vy * dt;
        if (this.y <= 0 && this.vy < 0) {
          this.y = 0; this.vy = 0;
          if (!this.pounded) {
            this.pounded = true; g.sound.thump(0.8, 0); g.sound.smash();
            const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.25, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffcc33' }));
            ring.rotation.x = Math.PI / 2; ring.position.set(this.pos.x, 0.4, this.pos.z); this.group.add(ring);
            this.projectiles.push({ kind: 'wave', mesh: ring, r: 1, life: 3.5, hit: false });
          }
        }
        if (this.t > 3.5) { this.pounded = false; this.nextAttack(); }
        break;
    }
    if (speed && dist > 0.5) {
      this.pos.addScaledVector(toP.normalize(), Math.min(dist, speed * dt));
      this.yaw = Math.atan2(toP.x, toP.z);
    }
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, this.min.x, this.max.x);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, this.min.z, this.max.z);
    this.rat.position.set(this.pos.x, this.y, this.pos.z);
    this.rat.rotation.y = this.attack === 'spin' ? this.spinA : this.yaw;
    setMouseAngry(this.rat, true);
    // contact damage
    if (dist < 3.6 && p.y < this.y + 4) this.hurtPlayer(this.pos);

    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.kind === 'rain') {
        pr.vy -= 30 * dt; pr.mesh.position.y += pr.vy * dt; pr.mesh.rotation.x += dt * 5;
        if (pr.mesh.position.y < 0.6) {
          if (Math.hypot(p.x - pr.mesh.position.x, p.z - pr.mesh.position.z) < 1.6 && p.y < 2) this.hurtPlayer(pr.mesh.position);
          pr.life = 0;
        }
      } else if (pr.kind === 'orbit') {
        pr.a += dt * 2.6; pr.r = Math.min(9, pr.r + dt * 2.2);
        pr.mesh.position.set(this.pos.x + Math.cos(pr.a) * pr.r, 1.2, this.pos.z + Math.sin(pr.a) * pr.r);
        pr.mesh.rotation.y += dt * 6;
        if (pr.mesh.position.distanceTo(new THREE.Vector3(p.x, 1.2, p.z)) < 1.6 && p.y < 2.5) this.hurtPlayer(pr.mesh.position);
      } else if (pr.kind === 'wave') {
        pr.r += dt * 9; pr.mesh.scale.setScalar(pr.r);
        const dp = Math.hypot(p.x - pr.mesh.position.x, p.z - pr.mesh.position.z);
        if (!pr.hit && Math.abs(dp - pr.r) < 0.9 && p.y < 0.6) { pr.hit = true; this.hurtPlayer(pr.mesh.position); }
      }
      if (pr.life <= 0) { this.group.remove(pr.mesh); if (pr.mark) this.group.remove(pr.mark); this.projectiles.splice(i, 1); }
    }
    // damage wedges
    for (let i = this.wedges.length - 1; i >= 0; i--) {
      const w = this.wedges[i];
      w.mesh.rotation.y += dt * 2; w.mesh.position.y = 1.6 + Math.sin(performance.now() / 250 + i) * 0.3;
      if (Math.hypot(p.x - w.pos.x, p.z - w.pos.z) < 2.2 && p.y < 3) {
        this.group.remove(w.mesh); this.wedges.splice(i, 1);
        this.hp--; g.sound.cheese(); g.sound.squeak();
        this.flash = 0.25; this.rat.userData.body.material.emissive.set('#ff2020');
        this.renderUi();
        if (Math.random() < 0.45 && this.hearts < 5) { const mesh = makeHeart(); const at = this.rand(); mesh.position.set(at.x, 1.2, at.z); this.group.add(mesh); this.pickups.push({ mesh, pos: at }); }
        if (this.hp <= 0) return this.win();
        this.respawns.push(2);
      }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const h = this.pickups[i]; h.mesh.rotation.y += dt * 3;
      if (Math.hypot(p.x - h.pos.x, p.z - h.pos.z) < 1.8) { this.hearts = Math.min(5, this.hearts + 1); g.sound.good(); this.group.remove(h.mesh); this.pickups.splice(i, 1); this.renderUi(); }
    }
  }

  win() {
    const g = this.game;
    this.stop();
    g.state.flags.add('bossdown');
    g.sound.win();
    g.toast('You defeated the Rat! A glowing orb appeared…', 4);
    this.pedestal = makePedestal(); this.pedestal.position.copy(this.center); this.group.add(this.pedestal);
    g.persist();
  }
}
