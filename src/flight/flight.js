// Sky Islands – flying. Arcade-style physics that still feels like a plane: thrust, drag, lift that
// depends on speed, stalls, flaps, gear, brakes, reverse/pushback, altitude hold, helicopter mode.
// A bad landing is never scary: a puff of smoke and you're back at the airport.
import * as THREE from 'three';
import { AIRPORTS, AIRCRAFT, LIVERIES, SMOKE_COLORS, WORLD, ISLANDS, terrainHeight, runwayLocal, fits } from './data.js';
import { buildWorld, buildAircraft, spawnPoint } from './models.js';

const G = 9.8;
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
    this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 600 });
    this.scene.add(this.sun, this.sun.target);
    this.world = buildWorld(this.scene);
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 40000);
    this.plane = buildAircraft(this.ac, this.liv); this.scene.add(this.plane);
    this.camMode = 0; this.camYaw = 0; this.camPitch = 0.18; this.camDist = 1;
    this.smokeOn = false; this.smokeColor = 0; this.puffs = [];
    this.logbook = opts.logbook || { flights: 0, landings: 0, butter: 0, visited: [] };
    this.reset();
    this.buildHud();
    this.toast(`${this.ac.emoji} ${this.ac.name} at ${this.ap.short}. Tap ENGINE to start! 🔑`, 4);
    this.startEngineSound();
    window.__flight = this;
  }

  // ---------------------------------------------------------------- state
  reset() {
    const sp = spawnPoint(this.ap);
    this.pos = V3(sp.x, 0, sp.z);
    this.q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), sp.hdg);   // faces along the runway
    this.vel = V3();
    this.throttle = 0; this.engine = false; this.gear = true; this.flaps = this.ac.kind === 'plane' ? 1 : 0; this.brake = false; this.reverse = false;
    this.ap_hold = false; this.onGround = true; this.crashed = 0; this.airborneT = 0; this.maxAlt = 0;
    this.pos.y = this.groundAt(this.pos.x, this.pos.z) + this.ac.gearH;
    this.heliTilt = V3();
    this.spin = 0;
    if (this.ui.thr) this.setThrottleUI(0);
  }
  groundAt(x, z) {
    const h = terrainHeight(x, z);
    return Math.max(h, 0);       // water surface is 0
  }
  overWater(x, z) { return terrainHeight(x, z) < 0.2; }
  axes() {
    const f = V3(0, 0, -1).applyQuaternion(this.q), u = V3(0, 1, 0).applyQuaternion(this.q), r = V3(1, 0, 0).applyQuaternion(this.q);
    return { f, u, r };
  }
  rotLocal(axis, ang) { this.q.multiply(new THREE.Quaternion().setFromAxisAngle(axis, ang)); }
  rotWorldY(ang) { this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), ang)); }
  get pitchAngle() { const { f } = this.axes(); return Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)); }
  get bankAngle() { const { r, u } = this.axes(); return Math.atan2(-r.y, u.y); }
  get heading() { const { f } = this.axes(); return (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360; }

  // ---------------------------------------------------------------- update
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
    if (this.crashed > 0) { this.crashed -= dt; if (this.crashed <= 0) { this.reset(); this.toast('Back at the airport. Try again! ✈️'); } this.updateFx(dt); this.updateCamera(dt); return; }
    if (this.ac.kind === 'heli') this.updateHeli(dt); else this.updatePlane(dt);
    this.plane.position.copy(this.pos); this.plane.quaternion.copy(this.q);
    // props / rotor
    const spinRate = this.engine ? 8 + this.throttle * 40 : Math.max(0, (this.spin || 0) - dt * 10);
    this.spin = spinRate;
    for (const p of this.plane.userData.props) { if (p.userData.heli) p.rotation.y += spinRate * dt; else if (p.userData.tail) p.rotation.x += spinRate * dt * 1.5; else p.rotation.z += spinRate * dt; }
    this.plane.userData.gear.visible = this.gear;
    // smoke trail
    if (this.ac.smoke && this.smokeOn && !this.onGround) { this.smokeT = (this.smokeT || 0) - dt; if (this.smokeT <= 0) { this.smokeT = 0.05; this.puff(this.pos.clone().addScaledVector(this.axes().f, -4), SMOKE_COLORS[this.smokeColor], 1.6, 6); } }
    this.updateFx(dt);
    this.updateCamera(dt);
    this.updateSound();
    this.renderHud(dt);
    const s = this.sun; s.position.copy(this.pos).add(V3(200, 400, 150)); s.target.position.copy(this.pos);
  }

  controls() {
    const m = this.input.move;          // joystick: x = roll / steer, y = pitch
    const inv = this.app.profile.settings.flightInvert ? -1 : 1;
    return { pitch: m.y * inv, roll: m.x, yaw: (this.rudR ? 1 : 0) - (this.rudL ? 1 : 0) };
  }

  updatePlane(dt) {
    const ac = this.ac, c = this.controls();
    let { f, u, r } = this.axes();
    const speed = this.vel.length(), air = this.vel.dot(f);
    // engine + thrust (reverse / pushback only on the ground)
    const thrust = this.engine ? ac.thrust * this.throttle * (this.reverse && this.onGround ? -0.5 : 1) : 0;
    this.vel.addScaledVector(f, thrust * dt);
    // drag (more with gear and flaps)
    const k = ac.thrust / (ac.vmax * ac.vmax) * (1 + (this.gear ? 0.25 : 0) + this.flaps * 0.18);
    this.vel.addScaledVector(this.vel, -k * speed * dt);
    // lift
    const liftSpeed = ac.stall * 1.12 * (1 - this.flaps * 0.1);
    const lift = air > 0 ? G * Math.min(1.12, (air / liftSpeed) ** 2) : 0;   // capped: the plane goes where the nose points, no ballooning
    this.vel.addScaledVector(u, lift * dt);
    this.vel.y -= G * dt;
    // the plane goes where it points (no sliding sideways, little ballooning)
    this.vel.addScaledVector(r, -this.vel.dot(r) * Math.min(1, 4 * dt));
    if (!this.onGround) this.vel.addScaledVector(u, -this.vel.dot(u) * Math.min(1, 2.6 * dt));
    const authority = THREE.MathUtils.clamp(air / (ac.stall * 1.2), 0.15, 1);
    this.stall = !this.onGround && air < ac.stall * 0.92;
    if (this.onGround) {
      // steering on the ground, rotate the nose up once fast enough
      const steer = c.roll * 0.9 * THREE.MathUtils.clamp(1.2 - air / 60, 0.25, 1) + c.yaw * 0.5;
      if (Math.abs(air) > 0.3 || this.reverse) this.rotWorldY(-steer * dt * Math.sign(air || 1));
      else if (Math.abs(steer) > 0.1) this.rotWorldY(-steer * dt * 0.6);  // tiny turn on the spot for small planes
      const bank = this.bankAngle; this.rotLocal(V3(0, 0, 1), -bank * Math.min(1, dt * 6));
      if (air > ac.rotate * 0.92 && c.pitch > 0.1) this.rotLocal(V3(1, 0, 0), c.pitch * ac.pitch * 0.6 * dt);
      else { const p = this.pitchAngle; if (p > 0.01 || p < -0.01) this.rotLocal(V3(1, 0, 0), -p * Math.min(1, dt * 3)); }
      // rolling friction + brakes
      const fr = 0.25 + (this.brake ? 5.5 : 0);
      const along = this.vel.dot(f); const dec = Math.min(Math.abs(along), fr * dt) * Math.sign(along);
      this.vel.addScaledVector(f, -dec);
    } else if (this.ap_hold) {
      // altitude hold: keep the height and heading, wings level
      this.holdAlt = this.holdAlt ?? this.pos.y;
      const want = THREE.MathUtils.clamp((this.holdAlt - this.pos.y) * 0.004 - this.vel.y * 0.02, -0.12, 0.15);
      this.rotLocal(V3(1, 0, 0), (want - this.pitchAngle) * Math.min(1, dt * 1.5));
      this.rotLocal(V3(0, 0, 1), -this.bankAngle * Math.min(1, dt * 1.5));
    } else {
      this.rotLocal(V3(1, 0, 0), c.pitch * ac.pitch * authority * dt);
      if (ac.smoke) this.rotLocal(V3(0, 0, 1), -c.roll * ac.roll * authority * dt);   // stunt plane: free rolls
      else {
        // easy steering: the stick sets how far the plane leans; let go and the wings level out
        const want = c.roll * 0.9, bank = this.bankAngle;
        const rate = THREE.MathUtils.clamp((want - bank) * 2.2, -ac.roll, ac.roll) * authority;
        this.rotLocal(V3(0, 0, 1), -rate * dt);
      }
      this.rotLocal(V3(0, 1, 0), -c.yaw * 0.25 * authority * dt);
      // banked planes turn
      const bank = this.bankAngle;
      this.rotWorldY(-Math.tan(THREE.MathUtils.clamp(bank, -1.2, 1.2)) * G / Math.max(air, 20) * 0.9 * dt);
      if (this.stall) this.rotLocal(V3(1, 0, 0), -0.5 * dt);   // nose drops gently in a stall
    }
    this.pos.addScaledVector(this.vel, dt);
    this.groundContact(dt);
  }

  updateHeli(dt) {
    const c = this.controls();
    // collective = throttle: 50% hovers
    const lift = this.engine ? G * (this.throttle / 0.5) : 0;
    const tgtPitch = -c.pitch * 0.42, tgtRoll = -c.roll * 0.42;
    this.heliTilt.x += (tgtPitch - this.heliTilt.x) * Math.min(1, dt * 3);
    this.heliTilt.z += (tgtRoll - this.heliTilt.z) * Math.min(1, dt * 3);
    if (!this.onGround) this.heliYaw = (this.heliYaw || 0);
    const yawRate = (c.yaw * 1.2 + (this.onGround ? 0 : c.roll * 0.4));
    const hdgQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
    // keep a separate heading angle for the helicopter
    this.heliHdg = this.heliHdg ?? -new THREE.Euler().setFromQuaternion(this.q, 'YXZ').y;
    if (!this.onGround || this.throttle > 0.3) this.heliHdg += yawRate * dt;
    this.q.setFromEuler(new THREE.Euler(this.onGround ? 0 : this.heliTilt.x, -this.heliHdg, this.onGround ? 0 : this.heliTilt.z, 'YXZ'));
    const { f, r } = this.axes();
    const flatF = V3(f.x, 0, f.z).normalize(), flatR = V3(r.x, 0, r.z).normalize();
    if (!this.onGround) { this.vel.addScaledVector(flatF, -this.heliTilt.x * G * 2.2 * dt); this.vel.addScaledVector(flatR, -this.heliTilt.z * G * 2.2 * dt); }
    this.vel.y += (lift - G) * dt;
    this.vel.x *= 1 - Math.min(1, 0.35 * dt); this.vel.z *= 1 - Math.min(1, 0.35 * dt); this.vel.y *= 1 - Math.min(1, 0.9 * dt);
    if (this.ap_hold && !this.onGround) { this.vel.y *= 1 - Math.min(1, 3 * dt); this.vel.y += (G - lift) * dt; }
    this.pos.addScaledVector(this.vel, dt);
    this.groundContact(dt);
  }

  groundContact(dt) {
    const ac = this.ac, gh = this.groundAt(this.pos.x, this.pos.z), floor = gh + ac.gearH;
    const water = this.overWater(this.pos.x, this.pos.z);
    if (this.pos.y > floor + 0.05) {
      if (this.onGround) { this.onGround = false; this.airborneT = 0; this.takeoffFrom = this.nearAirport(); if (this.ac.kind === 'plane') this.toast('Lift off! 🛫'); }
      this.airborneT += dt; this.maxAlt = Math.max(this.maxAlt, this.pos.y - gh);
      return;
    }
    // touching down
    const vs = -this.vel.y, bank = Math.abs(this.bankAngle), pitch = this.pitchAngle;
    if (!this.onGround) {
      const softEnough = vs < (ac.kind === 'heli' ? 3.5 : 4.2) && bank < 0.4 && pitch > -0.2;
      const rightSurface = water ? !!ac.water || false : true;
      const gearOk = this.gear || ac.kind === 'heli' || (water && ac.water);
      if (!softEnough || !rightSurface || !gearOk) return this.crash(!rightSurface ? 'splash' : !gearOk ? 'gear' : 'hard');
      this.onGround = true;
      if (this.airborneT > 6) this.landed(vs);
    }
    if (water && !ac.water && ac.kind !== 'heli') return this.crash('splash');
    if (water && ac.kind === 'heli') return this.crash('splash');
    // hitting a hill side at speed
    if (!water && ac.kind === 'plane' && this.vel.length() > 12) {
      const ahead = this.groundAt(this.pos.x + this.vel.x * 0.5, this.pos.z + this.vel.z * 0.5);
      if (ahead - gh > 3) return this.crash('hard');
    }
    this.pos.y = floor; if (this.vel.y < 0) this.vel.y = 0;
    if (water) { this.vel.multiplyScalar(1 - Math.min(1, (this.throttle > 0.1 ? 0.04 : 0.3) * dt)); }
  }
  nearAirport() {
    let best = null, bd = 1e9;
    for (const ap of AIRPORTS) {
      let d;
      if (ap.len) { const { along, side } = runwayLocal(ap, this.pos.x, this.pos.z); d = Math.max(Math.abs(along) - ap.len / 2, Math.abs(side) - ap.wid / 2 - 200, 0); }
      else d = Math.hypot(this.pos.x - ap.x, this.pos.z - ap.z) - (ap.size === 'water' ? 1500 : 150);
      if (d < bd) { bd = d; best = ap; }
    }
    return bd < 60 ? best : null;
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
  }
  crash(why) {
    this.crashed = 2.2; this.vel.set(0, 0, 0); this.engine = false; this.throttle = 0; this.setThrottleUI(0);
    for (let i = 0; i < 14; i++) this.puff(this.pos.clone().add(V3((Math.random() - 0.5) * 10, Math.random() * 4, (Math.random() - 0.5) * 10)), why === 'splash' ? '#ffffff' : '#9aa0a8', 3 + Math.random() * 3, 2.5);
    this.sound.splash();
    this.toast({ splash: 'Splash! 💦 This plane can\'t land on water. Back to the airport!', gear: 'Oops — the wheels were up! ⚙️ Put the gear down before landing.', hard: 'Bump! That was too fast or too steep. Land slowly and gently next time.' }[why] || 'Oops!', 3.5);
  }

  // ---------------------------------------------------------------- effects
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

  // ---------------------------------------------------------------- camera
  updateCamera(dt) {
    const { f } = this.axes(), S = this.ac.size;
    if (this.camMode === 1) {
      // cockpit
      const eye = this.pos.clone().addScaledVector(f, (this.ac.kind === 'heli' ? 1.2 : 2.5) * S).add(V3(0, 0.7 * Math.sqrt(S), 0).applyQuaternion(this.q));
      this.camera.position.copy(eye);
      const lookQ = this.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.camPitch * 0.6 - 0.1, this.camYaw, 0, 'YXZ')));
      this.camera.quaternion.slerp(lookQ, Math.min(1, dt * 12));
      this.plane.visible = false;
      return;
    }
    this.plane.visible = true;
    const flat = Math.atan2(f.x, f.z);
    if (this.camMode === 0 && !this.lookT) { let d = 0 - this.camYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; this.camYaw += d * Math.min(1, dt * 1.5); }
    const yaw = (this.camMode === 0 ? flat : 0) + this.camYaw + Math.PI;
    const dist = (14 + 10 * S) * this.camDist, height = Math.sin(this.camPitch) * dist + 3 * S;
    const want = this.pos.clone().add(V3(Math.sin(yaw) * Math.cos(this.camPitch) * dist, height, Math.cos(yaw) * Math.cos(this.camPitch) * dist));
    want.y = Math.max(want.y, this.groundAt(want.x, want.z) + 2);
    this.camera.position.lerp(want, Math.min(1, dt * 6));
    this.camera.lookAt(this.pos.clone().add(V3(0, 1.5 * S, 0)));
  }

  // ---------------------------------------------------------------- sound
  startEngineSound() {
    const s = this.sound; if (!s.ctx) return;
    const ctx = s.ctx;
    this.eng = { osc: ctx.createOscillator(), osc2: ctx.createOscillator(), gain: ctx.createGain(), lp: ctx.createBiquadFilter() };
    const e = this.eng; e.osc.type = 'sawtooth'; e.osc2.type = 'triangle'; e.lp.type = 'lowpass'; e.lp.frequency.value = 600; e.gain.gain.value = 0;
    e.osc.connect(e.lp); e.osc2.connect(e.lp); e.lp.connect(e.gain); e.gain.connect(s.master); e.osc.start(); e.osc2.start();
  }
  updateSound() {
    const e = this.eng; if (!e) return;
    const t = this.sound.ctx.currentTime, on = this.engine && !this.crashed;
    const base = this.ac.kind === 'heli' ? 22 : this.ac.shape.startsWith('jet') ? 70 : 45;
    e.osc.frequency.setTargetAtTime(base + this.throttle * base * 1.4, t, 0.2);
    e.osc2.frequency.setTargetAtTime((base + this.throttle * base * 1.4) * 1.5, t, 0.2);
    e.gain.gain.setTargetAtTime(on ? 0.05 + this.throttle * 0.06 : 0, t, 0.3);
  }

  // ---------------------------------------------------------------- HUD
  buildHud() {
    const hud = this.ui.hud; hud.classList.add('flight');
    let el = hud.querySelector('#fhud');
    if (!el) { el = document.createElement('div'); el.id = 'fhud'; hud.appendChild(el); }
    el.style.display = '';
    el.innerHTML = `
      <div class="fins"><div><small>SPEED</small><b id="fspd">0</b><i>kt</i></div><div><small>ALT</small><b id="falt">0</b><i>ft</i></div><div><small>HDG</small><b id="fhdg">0</b><i>°</i></div><div><small>V/S</small><b id="fvs">0</b><i>fpm</i></div></div>
      <div class="fwarn" id="fwarn"></div>
      <canvas id="fmap" width="180" height="180"></canvas>
      <div class="fthr"><small>THROTTLE</small><div class="ftrack" id="ftrack"><i id="ffill"></i><b id="fknob"></b></div><span id="fthrv">0%</span></div>
      <div class="fbtns">
        <button data-f="engine" class="fb big">🔑<small>Engine</small></button>
        <button data-f="gear" class="fb">⚙️<small>Gear</small></button>
        <button data-f="flaps" class="fb">🪶<small>Flaps</small></button>
        <button data-f="brake" class="fb hold">🛑<small>Brake</small></button>
        <button data-f="reverse" class="fb">↩️<small>Reverse</small></button>
        <button data-f="ap" class="fb">🅰️<small>Alt hold</small></button>
        <button data-f="rudL" class="fb hold">⬅️<small>Rudder</small></button>
        <button data-f="rudR" class="fb hold">➡️<small>Rudder</small></button>
        <button data-f="cam" class="fb">🎥<small>Camera</small></button>
        ${this.ac.smoke ? '<button data-f="smoke" class="fb">💨<small>Smoke</small></button><button data-f="smokec" class="fb">🎨<small>Colour</small></button>' : ''}
      </div>`;
    this.ui.fhud = el;
    this.ui.thr = el.querySelector('#ftrack');
    // throttle slider (drag)
    const track = this.ui.thr;
    const setFrom = e => { const r = track.getBoundingClientRect(); const v = 1 - (e.clientY - r.top) / r.height; this.throttle = THREE.MathUtils.clamp(v, 0, 1); this.setThrottleUI(this.throttle); };
    track.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); track.setPointerCapture(e.pointerId); this.thrDrag = true; setFrom(e); });
    track.addEventListener('pointermove', e => { if (this.thrDrag) setFrom(e); });
    track.addEventListener('pointerup', () => { this.thrDrag = false; });
    track.addEventListener('pointercancel', () => { this.thrDrag = false; });
    // buttons
    el.querySelectorAll('.fb').forEach(b => {
      const f = b.dataset.f;
      b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        if (f === 'brake') this.brake = true; else if (f === 'rudL') this.rudL = true; else if (f === 'rudR') this.rudR = true;
        else this.press(f);
        this.hudSig = null;
      });
      const up = () => { if (f === 'brake') this.brake = false; if (f === 'rudL') this.rudL = false; if (f === 'rudR') this.rudR = false; this.hudSig = null; };
      b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    });
    this.drawMapBase();
    this.setThrottleUI(0);
  }
  press(f) {
    if (f === 'engine') { this.engine = !this.engine; this.sound.tone(this.engine ? 220 : 160, 0.2, { type: 'square', vol: 0.06 }); this.toast(this.engine ? 'Engine on! Push the throttle up to go 🚀' : 'Engine off'); }
    if (f === 'gear') { if (this.onGround && this.ac.kind === 'plane') { this.toast('Keep the wheels down on the ground! ⚙️'); return; } this.gear = !this.gear; this.toast(this.gear ? 'Gear down ⚙️' : 'Gear up — smoother and faster'); }
    if (f === 'flaps') { this.flaps = (this.flaps + 1) % 3; this.toast(['Flaps up', 'Flaps 1 — for take-off', 'Flaps 2 — for landing slowly'][this.flaps]); }
    if (f === 'reverse') { this.reverse = !this.reverse; this.toast(this.reverse ? (this.onGround ? 'Reverse on: push back or slow down ↩️' : 'Reverse works on the ground') : 'Reverse off'); }
    if (f === 'ap') { this.ap_hold = !this.ap_hold; this.holdAlt = this.pos.y; this.toast(this.ap_hold ? `Altitude hold at ${Math.round(this.pos.y * 3.281)} ft 🅰️` : 'Altitude hold off'); }
    if (f === 'cam') { this.camMode = (this.camMode + 1) % 3; this.camYaw = 0; this.toast(['Chase camera 🎥', 'Cockpit view 👨‍✈️', 'Free camera — drag to look around'][this.camMode]); }
    if (f === 'smoke') { this.smokeOn = !this.smokeOn; }
    if (f === 'smokec') { this.smokeColor = (this.smokeColor + 1) % SMOKE_COLORS.length; this.smokeOn = true; }
  }
  setThrottleUI(v) {
    if (!this.ui.fhud) return;
    this.ui.fhud.querySelector('#ffill').style.height = (v * 100) + '%';
    this.ui.fhud.querySelector('#fknob').style.bottom = `calc(${v * 100}% - 14px)`;
    this.ui.fhud.querySelector('#fthrv').textContent = Math.round(v * 100) + '%';
  }
  drawMapBase() {
    const c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d');
    x.fillStyle = '#2a8fc4'; x.fillRect(0, 0, 180, 180);
    const sc = 180 / WORLD;
    for (let py = 0; py < 180; py += 2) for (let px = 0; px < 180; px += 2) {
      const h = terrainHeight((px - 90) / sc, (py - 90) / sc);
      if (h > 0) { x.fillStyle = h < 4 ? '#ecd9a0' : h < 150 ? '#5fb04a' : '#8c7a6a'; x.fillRect(px, py, 2, 2); }
    }
    x.font = 'bold 10px system-ui'; x.textAlign = 'center';
    for (const ap of AIRPORTS) { const px = 90 + ap.x * sc, py = 90 + ap.z * sc; x.fillStyle = fits(this.ac, ap) ? '#ffd23f' : 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(px, py, 3.5, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.fillText(ap.id, px, py - 6); }
    this.mapBase = c;
  }
  renderHud(dt) {
    const el = this.ui.fhud; if (!el) return;
    const kt = this.vel.length() * 1.944, alt = (this.pos.y - this.ac.gearH) * 3.281, vs = this.vel.y * 196.85;
    el.querySelector('#fspd').textContent = Math.round(kt);
    el.querySelector('#falt').textContent = Math.max(0, Math.round(alt));
    el.querySelector('#fhdg').textContent = String(Math.round(this.heading)).padStart(3, '0');
    el.querySelector('#fvs').textContent = Math.round(vs / 10) * 10;
    let warn = '';
    if (this.stall) warn = '⚠️ STALL — push the nose down and add throttle';
    else if (!this.onGround && !this.gear && this.ac.kind === 'plane' && this.pos.y - this.groundAt(this.pos.x, this.pos.z) < 120 && this.vel.y < -1) warn = '⚙️ Gear is up!';
    else if (!this.engine && this.onGround && this.time < 30) warn = '🔑 Tap ENGINE, then push the THROTTLE up';
    else if (this.onGround && this.engine && this.ac.kind === 'plane' && this.throttle > 0.5 && this.vel.length() > this.ac.rotate * 0.92) warn = '⬆️ Pull up on the stick to take off!';
    const w = el.querySelector('#fwarn'); if (w.textContent !== warn) { w.textContent = warn; w.classList.toggle('show', !!warn); }
    const sig = [this.engine, this.gear, this.flaps, this.reverse, this.ap_hold, this.brake, this.rudL, this.rudR, this.smokeOn, this.camMode].join();
    if (sig !== this.hudSig) {
      this.hudSig = sig;
      const on = { engine: this.engine, gear: this.gear, flaps: this.flaps > 0, reverse: this.reverse, ap: this.ap_hold, brake: this.brake, rudL: this.rudL, rudR: this.rudR, smoke: this.smokeOn, cam: this.camMode > 0 };
      el.querySelectorAll('.fb').forEach(b => b.classList.toggle('on', !!on[b.dataset.f]));
      el.querySelector('[data-f=flaps] small').textContent = `Flaps ${this.flaps}`;
    }
    // minimap
    this.mapT = (this.mapT || 0) - dt;
    if (this.mapT <= 0) {
      this.mapT = 0.2;
      const cv = el.querySelector('#fmap'), x = cv.getContext('2d'), sc = 180 / WORLD;
      x.drawImage(this.mapBase, 0, 0);
      const px = 90 + this.pos.x * sc, py = 90 + this.pos.z * sc, h = this.heading * Math.PI / 180;
      x.save(); x.translate(px, py); x.rotate(h); x.fillStyle = '#ff4b4b'; x.strokeStyle = '#fff'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(0, -8); x.lineTo(5, 6); x.lineTo(0, 3); x.lineTo(-5, 6); x.closePath(); x.fill(); x.stroke(); x.restore();
    }
  }
  toast(msg, secs = 2.6) { const t = this.ui.toast; t.textContent = msg; t.classList.add('show'); clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => t.classList.remove('show'), secs * 1000); }
  persist() { this.app.saveFlight?.(this.logbook); }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.ui.hud.classList.remove('flight');
    if (this.ui.fhud) this.ui.fhud.style.display = 'none';
    if (this.eng) { try { this.eng.osc.stop(); this.eng.osc2.stop(); this.eng.gain.disconnect(); } catch { /* ignore */ } }
    clearTimeout(this.toastTimer); window.__flight = null;
  }
}
