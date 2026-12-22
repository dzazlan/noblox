// Sky Islands – the game: puts the four systems together (world, physics, vehicles, HUD) plus missions,
// cameras, the cruise / walk-around toggles and kind crash handling.
import * as THREE from 'three';
import * as DATA from './data.js';
import * as VEH from './vehicles.js';
import { AIRPORTS, AIRCRAFT, LIVERIES, SMOKE_COLORS } from './data.js';
import { buildWorld, spawnPoint } from './world.js';
import { buildGroundVehicle } from './vehicles.js';
import { buildAircraft, skyEnvironment } from './craft/index.js';
import * as PH from './physics.js';
import { buildHud, renderHud, setButtons, setThrottle } from './hud.js';
import { Mission, MISSIONS } from './missions.js';
import * as M from '../engine/models.js';
if (typeof window !== 'undefined') { window.__flightModels = { ...VEH, buildAircraft }; window.__flightData = DATA; window.__flightPhysics = PH; }

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class FlightGame {
  constructor(app, opts) {
    this.kind = 'flight';
    this.app = app; this.input = app.input; this.ui = app.ui; this.sound = app.sound;
    this.ap = AIRPORTS.find(a => a.id === opts.airport);
    this.ac = AIRCRAFT.find(a => a.id === opts.aircraft);
    this.liv = LIVERIES.find(l => l.id === opts.livery) || LIVERIES[0];
    this.opts = opts;
    this.paused = false; this.finished = false; this.time = 0;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8fd3ff'); this.scene.fog = new THREE.Fog('#a9ddff', 2500, 14000);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#5a8a6a', 1.2));
    this.sun = new THREE.DirectionalLight('#fff3dc', 1.6); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 700 });
    this.scene.add(this.sun, this.sun.target);
    this.worldInfo = buildWorld(this.scene);
    this.scene.environment = skyEnvironment(app.renderer);      // reflections on glass, metal and paint
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 40000);
    this.vehicle = this.ac.kind === 'car' ? buildGroundVehicle(this.ac.shape) : buildAircraft(this.ac, this.liv);
    this.plane = this.vehicle; this.scene.add(this.vehicle);
    this.gearT = 1; this.tailK = 1; this.ctl = { pitch: 0, roll: 0, yaw: 0 };
    this.walker = { mesh: M.makeAvatar(app.profile.avatar), pos: V3(), yaw: 0, speed: 0 }; this.walker.mesh.visible = false; this.scene.add(this.walker.mesh);
    this.camMode = 0; this.camYaw = 0; this.camPitch = 0.18; this.camDist = 1;
    this.smokeOn = false; this.smokeColor = 0; this.puffs = [];
    this.logbook = opts.logbook || { flights: 0, landings: 0, butter: 0, visited: [], missions: 0 };
    this.hudThrottle = v => setThrottle(this, v);
    this.reset();
    buildHud(this);
    const md = opts.mission && MISSIONS.find(m => m.id === opts.mission);
    if (md) { this.mission = new Mission(this, md); this.toast(`${md.emoji} ${md.name}: ${md.desc}`, 5); }
    else this.toast(this.ac.kind === 'car' ? `${this.ac.emoji} ${this.ac.name} — drive around ${this.ap.short}!` : `${this.ac.emoji} ${this.ac.name} at ${this.ap.short}. Tap ENGINE to start! 🔑`, 4);
    this.startEngineSound();
    window.__flight = this;
  }

  reset() {
    const sp = spawnPoint(this.ap);
    this.pos = V3(sp.x, 0, sp.z);
    this.q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), sp.hdg);
    if (this.ac.kind === 'car') { const { r } = PH.axes(this.q); this.pos.addScaledVector(r, (this.ap.wid || 40) / 2 + 110); this.pos.addScaledVector(PH.axes(this.q).f, 100); }
    this.vel = V3();
    this.throttle = 0; this.engine = this.ac.kind === 'car'; this.gear = true; this.flaps = this.ac.kind === 'plane' ? 1 : 0; this.brake = false; this.reverse = false;
    this.cruise = false; this.onGround = true; this.floating = false; this.crashed = 0; this.airborneT = 0;
    this.heliTilt = V3(); this.heliHdg = undefined; this.spin = 0;
    this.pos.y = this.ac.water && PH.overWater(this.pos.x, this.pos.z) ? this.ac.gearH * 0.85 : PH.groundAt(this.pos.x, this.pos.z) + this.ac.gearH;
    if (this.ui.fhud) setThrottle(this, 0);
  }
  axesNow() { return PH.axes(this.q); }
  axes() { return PH.axes(this.q); }
  groundAt(x, z) { return PH.groundAt(x, z); }
  overWater(x, z) { return PH.overWater(x, z); }
  get heading() {
    if (this.walking) return ((-this.walker.yaw * 180 / Math.PI) + 180 + 720) % 360;
    const { f } = PH.axes(this.q); return (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360;
  }
  nearAirport() { return PH.nearAirport(this.pos); }
  nearVehicle() { return this.walker.pos.distanceTo(this.pos) < 10 + this.ac.size * 8; }
  toast(msg, secs = 2.6) { const t = this.ui.toast; t.textContent = msg; t.classList.add('show'); clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => t.classList.remove('show'), secs * 1000); }
  makeParkedPlane() { const tj = AIRCRAFT.find(a => a.id === 'twinjet'); const p = buildAircraft(tj, LIVERIES[2]); p.position.y = tj.gearH; const g = new THREE.Group(); g.add(p); return g; }

  press(f) {
    if (f === 'engine') { this.engine = !this.engine; this.sound.tone(this.engine ? 220 : 160, 0.2, { type: 'square', vol: 0.06 }); this.toast(this.engine ? 'Engine on! Push the throttle up to go 🚀' : 'Engine off'); }
    if (f === 'gear') {
      if (this.ac.fixedGear || this.vehicle.userData.fixedGear) { this.toast(this.ac.water ? 'Floats can\'t fold away — they\'re your boat! 🌊' : 'This one has fixed wheels — they always stay down ⚙️'); return; }
      if (this.onGround && this.ac.kind === 'plane' && !this.floating) { this.toast('Keep the wheels down on the ground! ⚙️'); return; }
      this.gear = !this.gear; this.toast(this.gear ? 'Gear coming down ⚙️' : 'Gear going up — smoother and faster');
    }
    if (f === 'flaps') { this.flaps = (this.flaps + 1) % 3; this.toast(['Flaps up', 'Flaps 1 — for take-off', 'Flaps 2 — for landing slowly'][this.flaps]); }
    if (f === 'reverse') { this.reverse = !this.reverse; this.toast(this.reverse ? (this.onGround ? 'Reverse on: push back or slow down ↩️' : 'Reverse works on the ground') : 'Reverse off'); }
    if (f === 'cruise') {
      if (this.onGround && this.ac.kind === 'plane') { this.toast('Cruise works in the air ☁️'); return; }
      this.cruise = !this.cruise; this.cruiseAlt = this.pos.y; this.cruiseSpd = Math.max(this.vel.length(), (this.ac.stall || 10) * 1.4);
      this.toast(this.cruise ? (this.ac.kind === 'heli' ? 'Hover hold on 🅰️' : `Cruise on: ${Math.round(this.cruiseAlt * 3.281)} ft, ${Math.round(this.cruiseSpd * 1.944)} kt 🅰️ — steer with the stick`) : 'Cruise off');
    }
    if (f === 'cam') { this.camMode = this.walking ? 0 : (this.camMode + 1) % 3; this.camYaw = 0; this.toast(['Chase camera 🎥', 'Cockpit view 👨‍✈️', 'Free camera — drag to look around'][this.camMode]); }
    if (f === 'smoke') this.smokeOn = !this.smokeOn;
    if (f === 'smokec') { this.smokeColor = (this.smokeColor + 1) % SMOKE_COLORS.length; this.smokeOn = true; }
    if (f === 'horn') { this.sound.tone(330, 0.25, { type: 'square', vol: 0.08 }); this.sound.tone(415, 0.25, { type: 'square', vol: 0.06 }); }
    if (f === 'walk') this.getOut();
    if (f === 'board') this.getIn();
  }
  getOut() {
    if (!this.onGround || this.vel.length() > 1.5) { this.toast('Stop first, then you can get out 🛑'); return; }
    if (this.floating) { this.toast('You can\'t walk on water! Taxi to a dock or the shore first 🌊'); return; }
    const { r } = PH.axes(this.q), side = V3(r.x, 0, r.z).normalize();
    this.walking = true; if (this.ac.kind !== 'car') this.engine = false; this.throttle = 0; setThrottle(this, 0); this.cruise = false;
    this.walker.pos.copy(this.pos).addScaledVector(side, 4 + this.ac.size * 3.5); this.walker.pos.y = PH.groundAt(this.walker.pos.x, this.walker.pos.z);
    this.walker.mesh.visible = true; this.camMode = 0; this.camYaw = Math.atan2(side.x, side.z); this.camPitch = 0.3;
    setButtons(this); this.toast('You got out! 🚶 Walk around, then tap GET IN.');
  }
  getIn() {
    if (!this.nearVehicle()) { this.toast(`Walk closer to your ${this.ac.name} ✈️`); return; }
    this.walking = false; this.walker.mesh.visible = false; this.camYaw = 0; this.camPitch = 0.18; setButtons(this); this.toast('All aboard! ✈️');
  }

  update(dt) {
    if (this.input.consumePause()) this.app.togglePause();
    if (this.paused || this.finished) return;
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    const look = this.input.consumeLook();
    this.camYaw -= look.dx; this.camPitch = THREE.MathUtils.clamp(this.camPitch + look.dy, -0.6, 1.2);
    if (look.dx || look.dy) this.lookT = 3; else this.lookT = Math.max(0, (this.lookT || 0) - dt);
    if (this.input.zoom) { this.camDist = THREE.MathUtils.clamp(this.camDist + this.input.zoom * 0.08, 0.5, 3); this.input.zoom = 0; }
    this.input.consumeJump(); this.input.consumeUse();
    if (this.crashed > 0) { this.crashed -= dt; if (this.crashed <= 0) { this.reset(); this.gearT = 1; this.vehicle.userData.setGear?.(1); this.toast('Back at the airport. Try again! ✈️'); } this.updateFx(dt); this.updateCamera(dt); return; }
    const m = this.input.move, inv = this.app.profile.settings.flightInvert ? -1 : 1;
    const c = { pitch: m.y * (this.ac.kind === 'plane' ? inv : 1), roll: m.x, yaw: (this.rudR ? 1 : 0) - (this.rudL ? 1 : 0) };
    if (this.walking) {
      PH.updateWalk(this, dt, { pitch: m.y, roll: m.x });
      const w = this.walker; w.mesh.position.copy(w.pos); w.mesh.rotation.y = w.yaw;
      M.animateAvatar(w.mesh, Math.min(1, w.speed / 8), true, dt);
    } else if (this.ac.kind === 'car') PH.updateCar(this, dt, c);
    else if (this.ac.kind === 'heli') PH.updateHeli(this, dt, c);
    else PH.updatePlane(this, dt, c);
    this.animateVehicle(dt, c);
    const fl = this.vehicle.userData.flame; if (fl) { fl.visible = this.engine && this.throttle > 0.85; fl.scale.setScalar(0.8 + Math.random() * 0.4); }
    const bc = this.vehicle.userData.beacon; if (bc) bc.visible = Math.sin(this.time * 8) > 0;
    if (this.ac.smoke && this.smokeOn && !this.onGround) { this.smokeT = (this.smokeT || 0) - dt; if (this.smokeT <= 0) { this.smokeT = 0.05; this.puff(this.pos.clone().addScaledVector(PH.axes(this.q).f, -4), SMOKE_COLORS[this.smokeColor], 1.6, 6); } }
    if (this.mission) this.mission.update(dt);
    this.updatePapi();
    this.updateFx(dt);
    this.updateCamera(dt);
    this.updateSound();
    renderHud(this, dt);
    const focus = this.walking ? this.walker.pos : this.pos;
    this.sun.position.copy(focus).add(V3(200, 400, 150)); this.sun.target.position.copy(focus);
  }
  /** Moves the model: position/attitude (with the tail-down rest pose for taildraggers), spinning fans and props,
   *  gear extension, control surfaces, rolling wheels, nav / strobe / beacon lights. */
  animateVehicle(dt, c) {
    const v = this.vehicle, ud = v.userData;
    v.position.copy(this.pos); v.quaternion.copy(this.q);
    if (ud.restPitch) {                                     // taildragger: sits on its tail wheel, the tail lifts with speed
      const want = this.onGround && !this.walking ? THREE.MathUtils.clamp(1 - this.vel.length() / (this.ac.rotate * 0.65), 0, 1) : 0;
      this.tailK += (want - this.tailK) * Math.min(1, dt * 3);
      const ex = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), ud.restPitch * this.tailK), piv = V3(0, -this.ac.gearH, ud.restPivotZ);
      v.quaternion.copy(this.q).multiply(ex);
      v.position.add(piv.clone().sub(piv.clone().applyQuaternion(ex)).applyQuaternion(this.q));
    }
    const spinning = this.engine && this.ac.kind !== 'car' && !this.walking;
    this.spin = spinning ? 8 + this.throttle * 40 : Math.max(0, (this.spin || 0) - dt * 6);
    for (const p of ud.props || []) { if (p.userData.heli) p.rotation.y += this.spin * dt; else if (p.userData.tail) p.rotation.x += this.spin * dt * 1.5; else p.rotation.z += this.spin * dt; }
    if (ud.setGear) { const want = this.gear ? 1 : 0; if (this.gearT !== want) { this.gearT = THREE.MathUtils.clamp(this.gearT + Math.sign(want - this.gearT) * dt / 3.5, 0, 1); ud.setGear(this.gearT); } }
    else if (ud.gear) ud.gear.visible = this.gear;
    if (ud.setControls && c) {
      const k = Math.min(1, dt * 6), C = this.ctl;
      C.pitch += (c.pitch - C.pitch) * k; C.roll += (c.roll - C.roll) * k; C.yaw += (c.yaw - C.yaw) * k;
      ud.setControls({ ...C, flaps: this.flaps, spoiler: this.onGround && this.brake && this.vel.length() > 3 ? 1 : 0 });
    }
    if (ud.wheels && this.onGround) { const sp = this.vel.length() * dt; for (const w of ud.wheels) w.w.rotation.x -= sp / w.r; }
    if (ud.tick) ud.tick(this.time);
    if (ud.cockpit) this.cockpitEye = ud.cockpit;
  }
  /** PAPI: each of the 4 lights shows white when you are above its angle, red when below. 2 white + 2 red = on the glide path. */
  updatePapi() {
    const groups = this.scene.userData.airportGroups; if (!groups) return;
    for (const ap of AIRPORTS) {
      if (!ap.len) continue;
      const g = groups.get(ap.id); if (!g || !g.userData.papi) continue;
      if (Math.hypot(this.pos.x - ap.x, this.pos.z - ap.z) > 9000) continue;
      for (const p of g.userData.papi) {
        const dist = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
        const ang = Math.atan2(this.pos.y - p.pos.y, Math.max(dist, 1)) * 180 / Math.PI;
        p.lights.forEach((l, i) => { const col = ang > [3.5, 3.17, 2.83, 2.5][i] ? '#ffffff' : '#ff3030'; l.lamp.material.color.set(col); l.glow.material.color.set(col); });
        p.angle = ang;
      }
    }
  }
  landed(vs) {
    const ap = this.nearAirport();
    const stars = vs < 1.5 ? 3 : vs < 2.8 ? 2 : 1;
    const word = stars === 3 ? 'Butter landing!' : stars === 2 ? 'Nice landing!' : 'Bumpy landing — but safe!';
    const lb = this.logbook; lb.landings++; if (stars === 3) lb.butter++;
    if (ap && !lb.visited.includes(ap.id)) lb.visited.push(ap.id);
    if (ap && this.takeoffFrom && ap.id !== this.takeoffFrom.id) lb.flights++;
    this.app.saveFlight?.(lb);
    this.toast(`${word} ${'⭐'.repeat(stars)}${ap ? ` Welcome to ${ap.short}!` : ''} (${(vs * 196.85).toFixed(0)} ft/min)`, 4);
    this.sound.cheese();
    if (this.mission) this.mission.onLanded(ap);
  }
  crash(why) {
    this.crashed = 2.2; this.vel.set(0, 0, 0); this.engine = this.ac.kind === 'car'; this.throttle = 0; setThrottle(this, 0); this.cruise = false;
    for (let i = 0; i < 14; i++) this.puff(this.pos.clone().add(V3((Math.random() - 0.5) * 10, Math.random() * 4, (Math.random() - 0.5) * 10)), why === 'splash' ? '#ffffff' : '#9aa0a8', 3 + Math.random() * 3, 2.5);
    this.sound.splash();
    this.toast({ splash: 'Splash! 💦 This one can\'t land on water. Back to the airport!', gear: 'Oops — the wheels were up! ⚙️ Put the gear down before landing.', hard: 'Bump! That was too fast or too steep. Land slowly and gently next time.' }[why] || 'Oops!', 3.5);
  }
  puff(p, color, size, life) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.85 }));
    m.position.copy(p); m.userData = { life, max: life }; this.scene.add(m); this.puffs.push(m);
  }
  updateFx(dt) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]; p.userData.life -= dt; const k = p.userData.life / p.userData.max;
      p.material.opacity = 0.85 * k; p.scale.setScalar(1 + (1 - k) * 2.5); p.position.y += dt * 0.8;
      if (p.userData.life <= 0) { this.scene.remove(p); p.geometry.dispose(); p.material.dispose(); this.puffs.splice(i, 1); }
    }
  }
  updateCamera(dt) {
    if (this.walking) {
      const target = this.walker.pos.clone().add(V3(0, 2.2, 0));
      const dir = V3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
      const want = target.clone().addScaledVector(dir, 9 * this.camDist); want.y = Math.max(want.y, PH.groundAt(want.x, want.z) + 1);
      this.camera.position.lerp(want, Math.min(1, dt * 8)); this.camera.lookAt(target); this.vehicle.visible = true; return;
    }
    const { f } = PH.axes(this.q), S = this.ac.size;
    if (this.camMode === 1) {
      const eye = this.vehicle.userData.cockpit ? this.vehicle.userData.cockpit.clone().applyQuaternion(this.q).add(this.pos)
        : this.pos.clone().addScaledVector(f, (this.ac.kind === 'heli' ? 1.2 : this.ac.kind === 'car' ? 0.5 : 2.5) * S).add(V3(0, (this.ac.kind === 'car' ? 2 : 0.7) * Math.sqrt(S), 0).applyQuaternion(this.q));
      this.camera.position.copy(eye);
      const lookQ = this.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.camPitch * 0.6 - 0.1, this.camYaw, 0, 'YXZ')));
      this.camera.quaternion.slerp(lookQ, Math.min(1, dt * 12));
      this.vehicle.visible = false; return;
    }
    this.vehicle.visible = true;
    const flat = Math.atan2(f.x, f.z);
    if (this.camMode === 0 && !this.lookT) { let d = 0 - this.camYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; this.camYaw += d * Math.min(1, dt * 1.5); }
    const yaw = (this.camMode === 0 ? flat : 0) + this.camYaw + Math.PI;
    const dist = (this.ac.kind === 'car' ? 12 : 14 + 10 * S) * this.camDist, height = Math.sin(this.camPitch) * dist + 3 * S;
    const want = this.pos.clone().add(V3(Math.sin(yaw) * Math.cos(this.camPitch) * dist, height, Math.cos(yaw) * Math.cos(this.camPitch) * dist));
    want.y = Math.max(want.y, PH.groundAt(want.x, want.z) + 2);
    this.camera.position.lerp(want, Math.min(1, dt * 6));
    this.camera.lookAt(this.pos.clone().add(V3(0, 1.5 * S, 0)));
  }
  startEngineSound() {
    const s = this.sound; if (!s.ctx) return;
    const ctx = s.ctx;
    this.eng = { osc: ctx.createOscillator(), osc2: ctx.createOscillator(), gain: ctx.createGain(), lp: ctx.createBiquadFilter() };
    const e = this.eng; e.osc.type = 'sawtooth'; e.osc2.type = 'triangle'; e.lp.type = 'lowpass'; e.lp.frequency.value = 600; e.gain.gain.value = 0;
    e.osc.connect(e.lp); e.osc2.connect(e.lp); e.lp.connect(e.gain); e.gain.connect(s.master); e.osc.start(); e.osc2.start();
  }
  updateSound() {
    const e = this.eng; if (!e) return;
    const t = this.sound.ctx.currentTime, on = this.engine && !this.crashed && !this.walking;
    const base = this.ac.kind === 'heli' ? 22 : this.ac.kind === 'car' ? 35 : this.ac.shape.startsWith('jet') || this.ac.aero ? 70 : 45;
    const thr = this.ac.kind === 'car' ? Math.min(1, this.vel.length() / this.ac.vmax) : this.throttle;
    e.osc.frequency.setTargetAtTime(base + thr * base * 1.4, t, 0.2);
    e.osc2.frequency.setTargetAtTime((base + thr * base * 1.4) * 1.5, t, 0.2);
    e.gain.gain.setTargetAtTime(on ? 0.05 + thr * 0.06 : 0, t, 0.3);
  }
  persist() { this.app.saveFlight?.(this.logbook); }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.ui.hud.classList.remove('flight');
    if (this.ui.fhud) this.ui.fhud.style.display = 'none';
    if (this.mission) this.mission.dispose();
    if (this.eng) { try { this.eng.osc.stop(); this.eng.osc2.stop(); this.eng.gain.disconnect(); } catch { /* ignore */ } }
    clearTimeout(this.toastTimer); window.__flight = null;
  }
}
