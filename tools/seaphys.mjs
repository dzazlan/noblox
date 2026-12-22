import * as THREE from 'three';
import * as PH from '../src/flight/physics.js';
import { AIRCRAFT, AIRPORTS } from '../src/flight/data.js';
const ac = AIRCRAFT.find(a => a.id === 'float'), ap = AIRPORTS.find(a => a.id === 'LSB');
const g = { ac, q: new THREE.Quaternion(), vel: new THREE.Vector3(0, 0, -36), pos: new THREE.Vector3(ap.x, ac.gearH * 0.85, ap.z), throttle: 1, engine: true, gear: true, flaps: 1, brake: false, reverse: false,
  onGround: true, floating: true, airborneT: 0, time: 0, worldInfo: { docks: [] }, crash: w => console.log('crash', w), landed: v => console.log('landed', v), nearAirport: () => ap, input: { move: { x: 0, y: 0 } }, toast() {} };
for (let i = 0; i < 20; i++) {
  const p0 = PH.pitchOf(g.q);
  PH.updatePlane(g, 1 / 30, { pitch: 0.6, roll: 0, yaw: 0 });
  const p1 = PH.pitchOf(g.q);
  g.time += 1 / 30;
  if (i % 4 === 0) console.log(i, 'pitch before', (p0 * 57.3).toFixed(2), 'after plane', (p1 * 57.3).toFixed(2), 'after contact', (PH.pitchOf(g.q) * 57.3).toFixed(2), 'floating', g.floating, 'y', g.pos.y.toFixed(2));
}
