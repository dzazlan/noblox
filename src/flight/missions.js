// Sky Islands – missions: simple jobs to fly or drive, each with a marker to follow.
import * as THREE from 'three';
import { AIRPORTS, terrainHeight } from './data.js';

export const MISSIONS = [
  { id: 'pax',    emoji: '✈️', name: 'Passenger flight', cats: ['Airliners'], desc: 'Fly your passengers to another airport and land gently.', kind: 'fly', pick: ap => AIRPORTS.find(a => a.id === (ap.id === 'PKA' ? 'CBI' : 'PKA')) },
  { id: 'cargo',  emoji: '📦', name: 'Cargo run',        cats: ['Cargo', 'Light'], desc: 'Deliver boxes to Lighthouse Point.', kind: 'fly', pick: ap => AIRPORTS.find(a => a.id === (ap.id === 'LPA' ? 'CBI' : 'LPA')) },
  { id: 'hop',    emoji: '🌊', name: 'Island hop',       cats: ['Amphibious'], desc: 'Fly to the Lagoon Seaplane Base and land on the water.', kind: 'fly', pick: ap => AIRPORTS.find(a => a.id === (ap.id === 'LSB' ? 'TIS' : 'LSB')) },
  { id: 'rescue', emoji: '🚁', name: 'Sea rescue',       cats: ['Helicopters'], desc: 'A sailor needs help! Hover low over the little boat, then fly back and land.', kind: 'rescue' },
  { id: 'rings',  emoji: '🎪', name: 'Ring course',      cats: ['Stunt', 'Military', 'Light'], desc: 'Fly through all 8 glowing rings.', kind: 'rings' },
  { id: 'refuel', emoji: '⛽', name: 'Refuel the plane', cats: ['Ground'], desc: 'Drive the fuel truck to the parked plane on the apron.', kind: 'drive' },
];
export const missionsFor = ac => MISSIONS.filter(m => m.cats.includes(ac.cat));

export class Mission {
  constructor(g, def) {
    this.g = g; this.def = def; this.done = false; this.stage = 0;
    this.group = new THREE.Group(); g.scene.add(this.group);
    const ap = g.ap;
    if (def.kind === 'fly') { this.dest = def.pick(ap); this.target = new THREE.Vector3(this.dest.x, this.dest.elev, this.dest.z); this.beacon(this.target, '#ffd23f'); this.text = `Fly to ${this.dest.name}`; }
    if (def.kind === 'rescue') {
      // a little boat out at sea, 3–4 km from the start
      let p = null; for (let a = 0.3; a < 7 && !p; a += 0.4) { const x = ap.x + Math.cos(a) * 3500, z = ap.z + Math.sin(a) * 3500; if (terrainHeight(x, z) < -10) p = new THREE.Vector3(x, 0, z); }
      this.target = p || new THREE.Vector3(ap.x + 3500, 0, ap.z);
      const boat = new THREE.Group(); boat.position.copy(this.target);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 9), new THREE.MeshLambertMaterial({ color: '#ff6b5a' })); hull.position.y = 0.4; boat.add(hull);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(2.2, 6, 3), new THREE.MeshLambertMaterial({ color: '#ffffff' })); sail.position.y = 4; boat.add(sail);
      this.group.add(boat); this.boat = boat; this.beacon(this.target, '#ff4b4b'); this.hoverT = 0; this.text = 'Fly to the boat 🛟';
    }
    if (def.kind === 'rings') {
      this.rings = []; const { f } = g.axesNow(); const dir = new THREE.Vector3(f.x, 0, f.z).normalize(); const side = new THREE.Vector3(-dir.z, 0, dir.x);
      const start = g.pos.clone().addScaledVector(dir, 1400);
      for (let i = 0; i < 8; i++) {
        const p = start.clone().addScaledVector(dir, i * 650).addScaledVector(side, Math.sin(i * 0.9) * 400); p.y = Math.max(terrainHeight(p.x, p.z), 0) + 160 + Math.sin(i * 1.3) * 60;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(26, 3, 10, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f' })); ring.position.copy(p); ring.lookAt(p.clone().add(dir)); this.group.add(ring); this.rings.push(ring);
      }
      this.target = this.rings[0].position; this.text = 'Fly through ring 1 of 8';
    }
    if (def.kind === 'drive') {
      // a plane parked on the apron, a little way from the truck
      const p = g.pos.clone(); const { f } = g.axesNow(); p.addScaledVector(new THREE.Vector3(f.x, 0, f.z).normalize(), 140); p.y = terrainHeight(p.x, p.z);
      this.target = p; const pl = g.makeParkedPlane(); pl.position.copy(p); this.group.add(pl); this.beacon(p, '#4fd16a'); this.text = 'Drive to the plane ⛽';
    }
  }
  beacon(p, color) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 600, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    col.position.set(p.x, Math.max(p.y, 0) + 300, p.z); this.group.add(col); this.col = col;
  }
  update(dt) {
    if (this.done) return;
    const g = this.g, d = g.pos.distanceTo(this.target), flat = Math.hypot(g.pos.x - this.target.x, g.pos.z - this.target.z);
    if (this.col) this.col.material.opacity = 0.25 + Math.sin(g.time * 3) * 0.1;
    if (this.def.kind === 'rings') {
      const r = this.rings[this.stage];
      if (r && g.pos.distanceTo(r.position) < 32) {
        r.material.color.set('#4fd16a'); this.stage++; g.sound.cheese();
        if (this.stage >= this.rings.length) return this.finish('All 8 rings! 🎪 Amazing flying!');
        this.target = this.rings[this.stage].position; this.text = `Fly through ring ${this.stage + 1} of 8`; g.toast(`Ring ${this.stage}! ✨`);
      }
      for (let i = 0; i < this.rings.length; i++) if (i >= this.stage) this.rings[i].material.color.set(i === this.stage ? '#ffd23f' : '#ffffff');
    }
    if (this.def.kind === 'rescue') {
      if (this.stage === 0) {
        const low = g.pos.y - Math.max(0, terrainHeight(g.pos.x, g.pos.z)) < 25;
        if (flat < 30 && low) { this.hoverT += dt; this.text = `Hover low… ${Math.max(0, 3 - this.hoverT).toFixed(1)}s`; } else { this.hoverT = 0; this.text = flat < 30 ? 'Come down lower over the boat ⬇️' : 'Fly to the boat 🛟'; }
        if (this.hoverT > 3) { this.stage = 1; this.boat.visible = false; g.sound.cheese(); g.toast('Sailor on board! 🙌 Now fly back and land at any airport.', 3.5); this.text = 'Land at any airport or heliport'; this.col.material.color.set('#4fd16a'); this.target = new THREE.Vector3(g.ap.x, g.ap.elev, g.ap.z); this.col.position.set(g.ap.x, 300 + g.ap.elev, g.ap.z); }
      }
    }
    if (this.def.kind === 'drive' && flat < 14 && g.vel.length() < 2) this.finish('Fuel delivered! ⛽ The plane is ready to fly.');
    this.dist = d;
  }
  onLanded(ap) {
    if (this.done) return;
    if (this.def.kind === 'fly' && ap && ap.id === this.dest.id) this.finish(`Mission complete! ${this.def.emoji} Welcome to ${this.dest.short}!`);
    if (this.def.kind === 'rescue' && this.stage === 1 && ap) this.finish('The sailor is safe! 🚁 Great rescue!');
  }
  finish(msg) {
    this.done = true; this.text = '✅ ' + this.def.name + ' done!';
    const g = this.g; g.sound.win(); g.toast(msg, 4.5);
    g.logbook.missions = (g.logbook.missions || 0) + 1; g.app.saveFlight?.(g.logbook);
    if (this.col) this.col.visible = false;
  }
  dispose() { this.g.scene.remove(this.group); }
}
