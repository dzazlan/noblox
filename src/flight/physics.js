// Sky Islands – (2) arcade-realistic physics. Planes (thrust, drag, capped lift, bank-to-turn, stall,
// gear, flaps, brakes, reverse), cruise autopilot, water buoyancy for seaplanes, helicopter VTOL hover,
// airport ground vehicles, and walking around on foot. Every function takes the game `g`.
import * as THREE from 'three';
import { terrainHeight, runwayLocal, AIRPORTS } from './data.js';

export const G = 9.8;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const groundAt = (x, z) => Math.max(terrainHeight(x, z), 0);
export const overWater = (x, z) => terrainHeight(x, z) < 0.2;
export const waveAt = (x, z, t) => Math.sin(x * 0.03 + t * 1.3) * 0.18 + Math.cos(z * 0.025 + t * 1.1) * 0.15;

export function axes(q) { return { f: V3(0, 0, -1).applyQuaternion(q), u: V3(0, 1, 0).applyQuaternion(q), r: V3(1, 0, 0).applyQuaternion(q) }; }
export const pitchOf = q => Math.asin(THREE.MathUtils.clamp(axes(q).f.y, -1, 1));
export const bankOf = q => { const { r, u } = axes(q); return Math.atan2(-r.y, u.y); };
const rotLocal = (q, axis, a) => q.multiply(new THREE.Quaternion().setFromAxisAngle(axis, a));
const rotWorldY = (q, a) => q.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), a));

// ---------------------------------------------------------------- planes
export function updatePlane(g, dt, c) {
  const ac = g.ac, q = g.q;
  const { f, u, r } = axes(q);
  const speed = g.vel.length(), air = g.vel.dot(f);
  // cruise: hold the altitude and the speed you had when you switched it on
  if (g.cruise && !g.onGround) {
    const want = THREE.MathUtils.clamp((g.cruiseSpd - air) * 0.08 + 0.5, 0, 1);
    g.throttle += (want - g.throttle) * Math.min(1, dt * 1.5); g.hudThrottle?.(g.throttle);
  }
  const thrust = g.engine ? ac.thrust * g.throttle * (g.reverse && g.onGround ? -0.5 : 1) : 0;
  g.vel.addScaledVector(f, thrust * dt);
  const k = ac.thrust / (ac.vmax * ac.vmax) * (1 + (g.gear ? 0.25 : 0) + g.flaps * 0.18);
  g.vel.addScaledVector(g.vel, -k * speed * dt);
  const liftSpeed = ac.stall * 1.12 * (1 - g.flaps * 0.1);
  const lift = air > 0 ? G * Math.min(1.12, (air / liftSpeed) ** 2) : 0;     // capped: the plane goes where the nose points
  g.vel.addScaledVector(u, lift * dt);
  g.vel.y -= G * dt;
  g.vel.addScaledVector(r, -g.vel.dot(r) * Math.min(1, 4 * dt));
  if (!g.onGround) g.vel.addScaledVector(u, -g.vel.dot(u) * Math.min(1, 2.6 * dt));
  const authority = THREE.MathUtils.clamp(air / (ac.stall * 1.2), 0.15, 1);
  g.stall = !g.onGround && !g.floating && air < ac.stall * 0.92;
  if (g.onGround || g.floating) {
    const steer = c.roll * 0.9 * THREE.MathUtils.clamp(1.2 - air / 60, 0.25, 1) + c.yaw * 0.5;
    if (Math.abs(air) > 0.3 || g.reverse) rotWorldY(q, -steer * dt * Math.sign(air || 1));
    else if (Math.abs(steer) > 0.1) rotWorldY(q, -steer * dt * 0.6);
    rotLocal(q, V3(0, 0, 1), bankOf(q) * Math.min(1, dt * 6));               // level the wings (bank > 0 = right wing down)
    if (air > ac.rotate * 0.92 && c.pitch > 0.1) rotLocal(q, V3(1, 0, 0), c.pitch * ac.pitch * 0.6 * dt);
    else { const p = pitchOf(q); if (Math.abs(p) > 0.01) rotLocal(q, V3(1, 0, 0), -p * Math.min(1, dt * 3)); }
    const fr = (g.floating ? 0.05 : 0.25) + (g.brake && !g.floating ? 5.5 : 0);
    const along = g.vel.dot(f), dec = Math.min(Math.abs(along), fr * dt) * Math.sign(along);
    g.vel.addScaledVector(f, -dec);
  } else if (g.cruise) {
    g.cruiseAlt = g.cruiseAlt ?? g.pos.y;
    const want = THREE.MathUtils.clamp((g.cruiseAlt - g.pos.y) * 0.004 - g.vel.y * 0.02, -0.12, 0.15);
    rotLocal(q, V3(1, 0, 0), (want - pitchOf(q)) * Math.min(1, dt * 1.5));
    // you can still turn gently in cruise; the stick steers, the plane keeps its height
    const wantBank = c.roll * 0.5; rotLocal(q, V3(0, 0, 1), -(wantBank - bankOf(q)) * Math.min(1, dt * 1.5));
    rotWorldY(q, -Math.tan(THREE.MathUtils.clamp(bankOf(q), -1.2, 1.2)) * G / Math.max(air, 20) * 0.9 * dt);
  } else {
    rotLocal(q, V3(1, 0, 0), c.pitch * ac.pitch * authority * dt);
    if (ac.smoke || ac.aero) rotLocal(q, V3(0, 0, 1), -c.roll * ac.roll * authority * dt);   // stunt/military: free rolls
    else {
      const want = c.roll * 0.9, bank = bankOf(q);
      rotLocal(q, V3(0, 0, 1), -THREE.MathUtils.clamp((want - bank) * 2.2, -ac.roll, ac.roll) * authority * dt);
    }
    rotLocal(q, V3(0, 1, 0), -c.yaw * 0.25 * authority * dt);
    rotWorldY(q, -Math.tan(THREE.MathUtils.clamp(bankOf(q), -1.2, 1.2)) * G / Math.max(air, 20) * 0.9 * dt);
    if (g.stall) rotLocal(q, V3(1, 0, 0), -0.5 * dt);
  }
  g.pos.addScaledVector(g.vel, dt);
  contact(g, dt);
}

// ---------------------------------------------------------------- helicopters (VTOL hover)
export function updateHeli(g, dt, c) {
  const lift = g.engine ? G * (g.throttle / 0.5) : 0;
  g.heliTilt.x += (-c.pitch * 0.42 - g.heliTilt.x) * Math.min(1, dt * 3);
  g.heliTilt.z += (-c.roll * 0.42 - g.heliTilt.z) * Math.min(1, dt * 3);
  g.heliHdg = g.heliHdg ?? -new THREE.Euler().setFromQuaternion(g.q, 'YXZ').y;
  if (!g.onGround || g.throttle > 0.3) g.heliHdg += (c.yaw * 1.2 + (g.onGround ? 0 : c.roll * 0.4)) * dt;
  g.q.setFromEuler(new THREE.Euler(g.onGround ? 0 : g.heliTilt.x, -g.heliHdg, g.onGround ? 0 : g.heliTilt.z, 'YXZ'));
  const { f, r } = axes(g.q);
  const flatF = V3(f.x, 0, f.z).normalize(), flatR = V3(r.x, 0, r.z).normalize();
  if (!g.onGround) { g.vel.addScaledVector(flatF, -g.heliTilt.x * G * 2.2 * dt); g.vel.addScaledVector(flatR, -g.heliTilt.z * G * 2.2 * dt); }
  g.vel.y += (lift - G) * dt;
  g.vel.x *= 1 - Math.min(1, 0.35 * dt); g.vel.z *= 1 - Math.min(1, 0.35 * dt); g.vel.y *= 1 - Math.min(1, 0.9 * dt);
  if (g.cruise && !g.onGround) { g.vel.y *= 1 - Math.min(1, 3 * dt); g.vel.y += (G - lift) * dt; }   // hover hold
  g.pos.addScaledVector(g.vel, dt);
  contact(g, dt);
}

// ---------------------------------------------------------------- ground vehicles
export function updateCar(g, dt, c) {
  const ac = g.ac, { f } = axes(g.q);
  let s = g.vel.dot(f);
  const want = c.pitch * (c.pitch > 0 ? ac.vmax : ac.vmax * 0.4);
  s += THREE.MathUtils.clamp(want - s, -ac.accel * 2 * dt, ac.accel * dt);
  if (g.brake) s -= Math.sign(s) * Math.min(Math.abs(s), 8 * dt);
  if (Math.abs(s) > 0.2) rotWorldY(g.q, -c.roll * 0.8 * dt * Math.sign(s) * Math.min(1, Math.abs(s) / 4));
  const { f: f2 } = axes(g.q);
  const next = g.pos.clone().addScaledVector(f2, s * dt);
  if (overWater(next.x, next.z)) { s = 0; if (!g.warnedWater) { g.warnedWater = true; g.toast('Stop! That\'s the sea 🌊 — cars stay on land.'); } }
  else { g.warnedWater = false; g.pos.copy(next); }
  g.vel.copy(f2).multiplyScalar(s);
  g.pos.y = groundAt(g.pos.x, g.pos.z);
  g.onGround = true;
  for (const w of g.vehicle.userData.wheels || []) w.rotation.x += s * dt * 2;
}

// ---------------------------------------------------------------- walking around
export function updateWalk(g, dt, c) {
  const w = g.walker;
  const fwd = V3(-Math.sin(g.camYaw), 0, -Math.cos(g.camYaw)), right = V3(-fwd.z, 0, fwd.x);
  const wish = fwd.multiplyScalar(c.pitch).add(right.multiplyScalar(c.roll));
  const mag = Math.min(1, wish.length()); if (mag > 0.01) wish.normalize();
  const speed = (g.input.sprint ? 9 : 5.5) * mag;
  const next = w.pos.clone().addScaledVector(wish, speed * dt);
  if (!overWater(next.x, next.z) || onDock(g, next)) w.pos.copy(next);
  w.pos.y = onDock(g, w.pos) ? 2 : groundAt(w.pos.x, w.pos.z);
  if (mag > 0.1) w.yaw = Math.atan2(wish.x, wish.z);
  w.speed = speed;
}
function onDock(g, p) { return (g.worldInfo.docks || []).some(d => Math.hypot(p.x - d.x, p.z - d.z) < 40) && overWater(p.x, p.z); }

// ---------------------------------------------------------------- touching the ground / water
export function contact(g, dt) {
  const ac = g.ac, water = overWater(g.pos.x, g.pos.z);
  // seaplanes float: a spring pulls them to the waterline and the waves rock them
  if (water && ac.water) {
    const line = waveAt(g.pos.x, g.pos.z, g.time) + ac.gearH * 0.85, depth = line - g.pos.y;
    if (depth > -0.4) {
      if (!g.floating && !g.onGround) {
        const vs = -g.vel.y;
        if (vs > 4.5 || Math.abs(bankOf(g.q)) > 0.4 || pitchOf(g.q) < -0.2) return g.crash('hard');
        if (g.airborneT > 6) g.landed(vs);
      }
      g.floating = true; g.onGround = true;
      g.vel.y += (depth * 18 - g.vel.y * 6) * dt;                       // buoyancy + damping
      g.vel.multiplyScalar(1 - Math.min(1, (g.throttle > 0.1 ? 0.04 : 0.35) * dt));
      const roll = Math.sin(g.time * 1.7 + g.pos.x * 0.01) * 0.025;
      rotLocal(g.q, V3(0, 0, 1), -(roll - bankOf(g.q)) * Math.min(1, dt * 2));   // gentle wave rocking around level
      // lift off the water once the wings carry the plane
      if (g.vel.dot(axes(g.q).f) > ac.rotate && pitchOf(g.q) > 0.05) { g.floating = false; g.onGround = false; g.airborneT = 0; g.takeoffFrom = g.nearAirport(); }
      return;
    }
    g.floating = false;
    // above the floating band: a seaplane over water is simply flying
    if (g.onGround) { g.onGround = false; g.airborneT = 0; g.takeoffFrom = g.nearAirport(); g.toast('Lift off! 🛫'); }
    g.airborneT += dt;
    return;
  } else g.floating = false;
  const gh = groundAt(g.pos.x, g.pos.z), floor = gh + ac.gearH;
  if (g.pos.y > floor + 0.05) {
    if (g.onGround) { g.onGround = false; g.airborneT = 0; g.takeoffFrom = g.nearAirport(); if (ac.kind === 'plane') g.toast('Lift off! 🛫'); }
    g.airborneT += dt;
    return;
  }
  const vs = -g.vel.y, bank = Math.abs(bankOf(g.q)), pitch = pitchOf(g.q);
  if (!g.onGround) {
    const soft = vs < (ac.kind === 'heli' ? 3.5 : 4.2) && bank < 0.4 && pitch > -0.2;
    const gearOk = g.gear || ac.kind === 'heli' || ac.fixedGear;
    if (water) return g.crash('splash');
    if (!soft || !gearOk) return g.crash(!gearOk ? 'gear' : 'hard');
    g.onGround = true;
    if (g.airborneT > 6) g.landed(vs);
  }
  if (water && ac.kind !== 'car') return g.crash('splash');
  if (!water && ac.kind === 'plane' && g.vel.length() > 12) {
    const ahead = groundAt(g.pos.x + g.vel.x * 0.5, g.pos.z + g.vel.z * 0.5);
    if (ahead - gh > 3) return g.crash('hard');
  }
  g.pos.y = floor; if (g.vel.y < 0) g.vel.y = 0;
}

/** Which airport (if any) is right here. */
export function nearAirport(pos) {
  let best = null, bd = 1e9;
  for (const ap of AIRPORTS) {
    let d;
    if (ap.len) { const { along, side } = runwayLocal(ap, pos.x, pos.z); d = Math.max(Math.abs(along) - ap.len / 2, Math.abs(side) - ap.wid / 2 - 200, 0); }
    else d = Math.hypot(pos.x - ap.x, pos.z - ap.z) - (ap.size === 'water' ? 1500 : 150);
    if (d < bd) { bd = d; best = ap; }
  }
  return bd < 60 ? best : null;
}
