// Military jets (original designs, display-team colours from the livery):
//  • Swift Jet Trainer – Hawk-class proportions: 12.0 m long, 9.4 m span, tandem stepped canopy, side intakes,
//    26° swept low wing, all-moving anhedral tailplane, single Adour-class nozzle.
//  • Delta Arrow – Mirage 2000-class proportions: 14.4 m long, 9.1 m span, 58° delta with elevons, half-cone
//    intakes with shock cones, bubble canopy, tall swept fin, long afterburning nozzle.
import * as THREE from 'three';
import { V, Loft, revolve, loftSpheres, wingLoft, skinRound } from './geom.js';
import { mesh, merge, buildWing, gearLeg, bayDoor, navLight } from './parts.js';
import { finishCraft } from './finish.js';
import { baseMats, paint, paintColor, Painter, wingTexture, finTexture, airlineOf, drawLogo } from './look.js';

/** Display-team scheme: liv.tail on top, white belly, stripe colour cheat band and nose flash. */
function jetLivery(fus, liv, o) {
  const P = new Painter(fus, 1024, 512), X = P.x, top = liv.id === 'night' ? '#2b3245' : liv.tail, belly = '#f3f5f8';
  X.fillStyle = belly; X.fillRect(0, 0, P.W, P.H);
  // upper colour down to the side line
  const side = Math.PI / 2 + 0.25;
  X.fillStyle = top; X.fillRect(0, P.py(Math.PI * 2 - side), P.W, P.py(side) - P.py(Math.PI * 2 - side));
  P.band(o.z0, o.z1, side - 0.05, side + 0.12, liv.stripe);
  // cockpit floor / sill area under the canopy (dark)
  X.fillStyle = '#23272e'; X.fillRect(P.px(o.cz0), P.py(Math.PI + 0.55), P.px(o.cz1) - P.px(o.cz0), P.py(Math.PI - 0.55) - P.py(Math.PI + 0.55));
  // radome
  X.fillStyle = o.radome || '#3a3f47'; X.fillRect(0, 0, P.px(o.rz), P.H);
  P.panelLines(o.panels);
  for (const s of [1, -1]) P.logo(airlineOf(liv).logo, o.lz, Math.PI / 2 + 0.05, o.ls, s, { ...liv, id: 'x' });
  return P;
}
/** Bubble canopy (transparent) + frame hoops + simple cockpit (tub, seats, coaming). */
function canopy(g, stations, frames, seats, m) {
  const c = new Loft(stations);
  const can = mesh(c.geometry({ nA: 40, nZ: 40 }), m.canopy, 'fus', false); can.userData.noAO = true; can.renderOrder = 2; g.add(can);
  const frameMat = m.frame;
  for (const z of frames) {
    const f = c.geometry({ zs: [z - 0.035, z + 0.035], nA: 30, a0: Math.PI / 2 + 0.05, a1: Math.PI * 1.5 - 0.05 });
    const ctr = V(0, (c.T(z) + c.B(z)) / 2, z); f.translate(-ctr.x, -ctr.y, -ctr.z); f.scale(1.03, 1.03, 1); f.translate(ctr.x, ctr.y, ctr.z);
    g.add(mesh(f, frameMat, 'fus'));
  }
  for (const s of seats) {
    // ejection seat: cushion, back and a headrest
    const cush = new Loft([{ z: s.z - 0.42, T: s.y + 0.3, B: s.y, W: 0.2, nt: 4, nb: 4 }, { z: s.z - 0.05, T: s.y + 0.3, B: s.y, W: 0.22, nt: 4, nb: 4 }]);
    const back = new Loft([{ z: s.z - 0.04, T: s.y + 0.78, B: s.y, W: 0.21, nt: 3, nb: 4 }, { z: s.z + 0.12, T: s.y + 0.8, B: s.y, W: 0.22, nt: 3, nb: 4 }]);
    const head = new Loft([{ z: s.z - 0.02, T: s.y + 0.95, B: s.y + 0.76, W: 0.13, nt: 2.5, nb: 3 }, { z: s.z + 0.1, T: s.y + 0.96, B: s.y + 0.76, W: 0.14, nt: 2.5, nb: 3 }]);
    for (const L of [cush, back, head]) g.add(mesh(L.geometry({ nA: 16, nZ: 3 }), m.seatGrey, 'fus'));
    const coam = new Loft([{ z: s.z - 1.05, T: s.y + 0.62, B: s.y + 0.3, W: 0.28, nt: 2.5, nb: 4 }, { z: s.z - 0.8, T: s.y + 0.7, B: s.y + 0.3, W: 0.3, nt: 2.5, nb: 4 }, { z: s.z - 0.72, T: s.y + 0.6, B: s.y + 0.3, W: 0.29, nt: 2.5, nb: 4 }]);
    g.add(mesh(coam.geometry({ nA: 16, nZ: 6 }), m.interior, 'fus'));
  }
  return c;
}
function nozzle(g, z0, z1, r0, r1, m) {
  g.add(mesh(revolve([[r0, z0], [r0 * 1.02, z0 + (z1 - z0) * 0.3], [r1, z1]], { n: 28 }), m.exhaust, 'eng'));
  g.add(mesh(revolve([[r1, z1], [r1 * 0.9, z1 - 0.15], [r1 * 0.85, z0 + 0.1]], { n: 28 }), m.duct, 'eng'));
  g.add(mesh(revolve([[r1 * 0.85, z0 + 0.1], [0.05, z0 + 0.15], [0, z0 + 0.15]], { n: 20 }), m.darkMetal, 'eng'));
  // afterburner flame (shown when the throttle is high)
  const flame = new THREE.Group(); flame.position.z = z1; flame.visible = false;
  const f1 = mesh(revolve([[r1 * 0.82, 0], [r1 * 0.75, 0.6], [r1 * 0.45, 1.6], [0, 2.8]], { n: 20 }), m.flame, null, false); f1.userData.noAO = true; flame.add(f1);
  const f2 = mesh(revolve([[r1 * 0.5, 0], [r1 * 0.4, 0.5], [0, 1.4]], { n: 16 }), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), null, false); f2.userData.noAO = true; flame.add(f2);
  g.add(flame);
  return flame;
}

// =================================================================================== Swift Jet Trainer
export const TRAINER_GEAR_H = 1.75;
export function buildJetTrainer(ac, liv) {
  const m = { ...baseMats(), frame: paintColor('#2a2e35'), seatGrey: paintColor('#5b626c', { clearcoat: 0, roughness: 0.8 }) }, g = new THREE.Group();
  const ZN = -6.0, d = x => ZN + x;
  const S = (x, T, B, W, nt = 2, nb = 2) => ({ z: d(x), T, B, W, nt, nb });
  const fus = new Loft([
    S(0, -0.04, -0.1, 0), S(0.35, 0.08, -0.2, 0.11), S(1.1, 0.22, -0.37, 0.28), S(2.0, 0.36, -0.5, 0.4), S(2.7, 0.42, -0.57, 0.47, 3),
    S(3.6, 0.44, -0.62, 0.52, 3.2), S(4.8, 0.46, -0.66, 0.56, 3.2), S(6.0, 0.5, -0.7, 0.6, 3), S(6.8, 0.62, -0.72, 0.63, 2.5), S(8.0, 0.62, -0.68, 0.58, 2.2),
    S(9.5, 0.54, -0.58, 0.48), S(10.8, 0.44, -0.46, 0.38), S(11.75, 0.36, -0.36, 0.31),
  ]);
  const P = jetLivery(fus, liv, { z0: d(1.2), z1: d(11.7), cz0: d(2.6), cz1: d(6.5), rz: d(0.3), panels: [1.0, 2.5, 6.6, 8.2, 9.8].map(d), lz: d(8.6), ls: 0.32 });
  g.add(mesh(fus.geometry({ nA: 48, nZ: 70 }), paint(P.texture()), 'fus'));
  g.add(mesh(revolve([[0.31, d(11.75)], [0, d(11.76)]], { n: 20 }), m.duct, 'fus'));
  const top = liv.id === 'night' ? '#2b3245' : liv.tail, topMat = paintColor(top), bellyMat = paintColor('#f3f5f8');
  // canopy: stepped tandem with a spine behind it
  canopy(g, [
    { z: d(2.55), T: 0.42, B: 0.2, W: 0 }, { z: d(2.9), T: 0.78, B: 0.2, W: 0.34 }, { z: d(3.6), T: 0.98, B: 0.2, W: 0.43 }, { z: d(4.6), T: 1.02, B: 0.2, W: 0.45 },
    { z: d(5.15), T: 1.14, B: 0.2, W: 0.46 }, { z: d(5.9), T: 1.16, B: 0.2, W: 0.46 }, { z: d(6.5), T: 1.02, B: 0.2, W: 0.4 }, { z: d(6.9), T: 0.86, B: 0.2, W: 0.3 },
  ], [d(2.95), d(4.85), d(6.55)], [{ z: d(4.3), y: -0.05 }, { z: d(5.9), y: 0.1 }], m);
  const spine = new Loft([{ z: d(6.6), T: 0.98, B: 0.3, W: 0.32 }, { z: d(7.4), T: 0.9, B: 0.3, W: 0.3 }, { z: d(8.8), T: 0.68, B: 0.3, W: 0.24 }, { z: d(9.6), T: 0.5, B: 0.3, W: 0 }]);
  g.add(mesh(spine.geometry({ nA: 24, nZ: 20 }), topMat, 'fus'));
  // side intakes (D-shaped, hollow)
  const inMat = new THREE.MeshStandardMaterial({ color: '#1f2228', side: THREE.BackSide, roughness: 0.8, vertexColors: true });
  for (const s of [1, -1]) {
    const it = new Loft([{ z: d(4.9), T: 0.4, B: -0.1, W: 0.2, cx: 0.64 * s, nt: 2.4, nb: 2.4 }, { z: d(5.5), T: 0.42, B: -0.14, W: 0.22, cx: 0.64 * s, nt: 2.6, nb: 2.6 },
      { z: d(6.5), T: 0.38, B: -0.16, W: 0.17, cx: 0.6 * s }, { z: d(7.5), T: 0.28, B: -0.1, W: 0.05, cx: 0.55 * s }]);
    g.add(mesh(it.geometry({ nA: 24, nZ: 20 }), topMat, 'eng')); g.add(mesh(it.geometry({ nA: 24, nZ: 20 }), inMat, 'eng'));
  }
  // wing
  const wingMat = paint(wingTexture({ color: top, lower: '#f3f5f8', leMetal: false, ribs: 6 }), { clearcoat: 0.45 });
  const LE = x => 5.55 + (x - 0.5) * 0.49, CH = x => 2.7 - (x - 0.5) / 4.2 * 1.75, WY = x => -0.36 + (x - 0.5) * 0.035;
  const ws = (x, t) => ({ le: [x, WY(x), d(LE(x))], chord: CH(x), t, twist: 1 - x / 4.7 * 2, m: 0.01 });
  const wing = buildWing({ sections: [ws(0.2, 0.11), ws(0.5, 0.11), ws(2.6, 0.1), ws(4.45, 0.09), ws(4.7, 0.09)], n: 14,
    surfaces: [{ from: 1, to: 2, c0: 0.74, kind: 'flap' }, { from: 2, to: 3, c0: 0.74, kind: 'aileron' }] }, wingMat, wingMat, 'wing');
  g.add(wing.group);
  // tail: all-moving tailplane with anhedral, swept fin with dorsal
  const hs = buildWing({ sections: [{ le: [0.2, 0.05, d(10.0)], chord: 1.5, t: 0.08 }, { le: [0.45, 0.01, d(10.1)], chord: 1.42, t: 0.08 }, { le: [2.2, -0.29, d(11.2)], chord: 0.6, t: 0.07 }], n: 10,
    surfaces: [{ from: 1, to: 2, c0: 0.55, kind: 'elevator' }] }, wingMat, wingMat, 'tail');
  g.add(hs.group);
  const finMat = paint(finTexture(liv, { logoV: 0.55, logoSize: 0.3, aspect: 1.1 }));
  const fin = buildWing({ sections: [{ le: [0, 0.48, d(7.4)], chord: 3.9, t: 0.05 }, { le: [0, 0.62, d(8.9)], chord: 2.65, t: 0.09 }, { le: [0, 2.22, d(10.6)], chord: 1.05, t: 0.09 }],
    n: 12, mirror: false, breaks: [1], runMats: { 0: topMat }, surfaces: [{ from: 1, to: 2, c0: 0.7, kind: 'rudder' }] }, finMat, finMat, 'tail');
  g.add(fin.group);
  const flame = nozzle(g, d(11.45), d(12.0), 0.3, 0.27, m);
  // gear: nose forward, mains inward into the wing
  const gm = { ...m, paintPlain: bellyMat }, legs = [], doors = [];
  const GH = TRAINER_GEAR_H;
  legs.push(gearLeg(V(0, -0.45, d(2.4)), GH - 0.24 - 0.45, { type: 'single', r: 0.24, w: 0.16 }, gm, { strutR: 0.05, retract: { axis: V(1, 0, 0), dir: V(0, 0, -1), angle: 1.6 } }));
  for (const s of [1, -1]) legs.push(gearLeg(V(1.72 * s, -0.42, d(7.05)), GH - 0.3 - 0.42, { type: 'single', r: 0.3, w: 0.18 }, gm, { strutR: 0.06, wheelSide: -0.12 * s, retract: { axis: V(0, 0, 1), dir: V(-s, 0, 0), angle: 1.57 } }));
  legs.forEach(l => g.add(l.pivot));
  for (const s of [1, -1]) { const dr = bayDoor(V(0.13 * s, -0.66, d(1.9)), V(0, 0, 1), 0.9, 0.16, bellyMat, -s * 1.3, { u: V(0, 0, 1), v: V(-s, 0, 0) }); dr.pivot.children[0].geometry.translate(-s * 0.08, 0, 0.45); g.add(dr.pivot); doors.push(dr); }
  const tipR = V(4.72, WY(4.7) + 0.02, d(LE(4.7) + 0.2)), tipL = tipR.clone().setX(-tipR.x);
  const lights = { navR: navLight(m.navR, tipL, 0.05), navG: navLight(m.navG, tipR, 0.05), tail: navLight(m.navW, V(0, 2.2, d(11.6)), 0.05),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.15)), 0.045), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.15)), 0.045), beaconT: navLight(m.beacon, V(0, 0.72, d(8.2)), 0.06) };
  Object.values(lights).forEach(l => g.add(l));
  const spheres = loftSpheres(fus, 'fus', 0.6, 0.9);
  for (const f of wing.frames) { const c = f.le.clone().addScaledVector(f.ch, f.chord * 0.4); spheres.push({ c, r: f.chord * 0.12, part: 'wing' }, { c: c.clone().setX(-c.x), r: f.chord * 0.12, part: 'wing' }); }
  return finishCraft(g, { legs, doors, surfaces: [...wing.surfaces, ...hs.surfaces, ...fin.surfaces], lights, spheres, gearH: GH, flame, cockpit: V(0, 0.82, d(4.35)) });
}

// =================================================================================== Delta Arrow
export const DELTA_GEAR_H = 2.05;
export function buildDelta(ac, liv) {
  const m = { ...baseMats(), frame: paintColor('#2a2e35'), seatGrey: paintColor('#5b626c', { clearcoat: 0, roughness: 0.8 }) }, g = new THREE.Group();
  const ZN = -7.2, d = x => ZN + x;
  const S = (x, T, B, W, nt = 2, nb = 2) => ({ z: d(x), T, B, W, nt, nb });
  const fus = new Loft([
    S(0.55, 0.0, -0.08, 0), S(0.9, 0.08, -0.16, 0.1), S(1.6, 0.18, -0.29, 0.23), S(2.8, 0.31, -0.44, 0.37), S(3.7, 0.38, -0.52, 0.45, 3),
    S(4.6, 0.4, -0.58, 0.5, 3.2), S(5.8, 0.42, -0.6, 0.56, 3), S(6.8, 0.55, -0.62, 0.62, 2.6), S(8.6, 0.6, -0.62, 0.68, 2.4), S(10.6, 0.6, -0.6, 0.66, 2.2),
    S(12.4, 0.55, -0.55, 0.58), S(13.5, 0.5, -0.5, 0.5),
  ]);
  const P = jetLivery(fus, liv, { z0: d(1.0), z1: d(13.4), cz0: d(3.6), cz1: d(6.4), rz: d(2.4), radome: '#e6e8ec', panels: [2.4, 6.6, 8.6, 10.6, 12.4].map(d), lz: d(9.6), ls: 0.36 });
  g.add(mesh(fus.geometry({ nA: 48, nZ: 70 }), paint(P.texture()), 'fus'));
  const top = liv.id === 'night' ? '#2b3245' : liv.tail, topMat = paintColor(top), bellyMat = paintColor('#f3f5f8');
  // pitot
  g.add(mesh(revolve([[0, d(-0.15)], [0.018, d(0.0)], [0.03, d(0.6)], [0.05, d(0.7)]], { n: 10 }), m.metal, 'fus'));
  canopy(g, [{ z: d(3.55), T: 0.38, B: 0.15, W: 0 }, { z: d(3.95), T: 0.78, B: 0.15, W: 0.36 }, { z: d(4.7), T: 1.0, B: 0.15, W: 0.46 }, { z: d(5.6), T: 1.02, B: 0.15, W: 0.47 },
    { z: d(6.3), T: 0.9, B: 0.15, W: 0.42 }, { z: d(6.9), T: 0.68, B: 0.15, W: 0.25 }], [d(4.05)], [{ z: d(5.4), y: -0.1 }], m);
  const spine = new Loft([{ z: d(6.4), T: 0.85, B: 0.3, W: 0.34 }, { z: d(7.6), T: 0.86, B: 0.3, W: 0.34 }, { z: d(9.6), T: 0.74, B: 0.3, W: 0.3 }, { z: d(11.4), T: 0.62, B: 0.3, W: 0 }]);
  g.add(mesh(spine.geometry({ nA: 24, nZ: 20 }), topMat, 'fus'));
  // half-cone intakes with shock cones
  const inMat = new THREE.MeshStandardMaterial({ color: '#1f2228', side: THREE.BackSide, roughness: 0.8, vertexColors: true });
  for (const s of [1, -1]) {
    const cx = 0.78 * s;
    const it = new Loft([{ z: d(5.3), T: 0.26, B: -0.5, W: 0.36, cx }, { z: d(6.4), T: 0.3, B: -0.54, W: 0.4, cx }, { z: d(8.4), T: 0.3, B: -0.54, W: 0.36, cx: 0.74 * s }, { z: d(10.4), T: 0.2, B: -0.45, W: 0.12, cx: 0.6 * s }]);
    g.add(mesh(it.geometry({ nA: 28, nZ: 20 }), topMat, 'eng')); g.add(mesh(it.geometry({ nA: 28, nZ: 20 }), inMat, 'eng'));
    const cone = revolve([[0, -1.0], [0.1, -0.6], [0.24, -0.1], [0.27, 0.2]], { n: 20 }); cone.translate(cx * 1.06, -0.12, d(5.6));
    g.add(mesh(cone, m.metal, 'eng'));
    // strake on the intake
    const st = wingLoft([{ le: [cx + 0.3 * s, 0.24, d(5.6)], chord: 0.9, t: 0.06 }, { le: [cx + 0.62 * s, 0.24, d(6.1)], chord: 0.3, t: 0.06 }], { n: 6 });
    g.add(mesh(st.geo, topMat, 'eng'));
  }
  // delta wing with elevons
  const wingMat = paint(wingTexture({ color: top, lower: '#eef0f4', leMetal: false, ribs: 6 }), { clearcoat: 0.45 });
  const LE = x => 5.6 + (x - 0.62) * 1.6, WY = x => -0.28 - (x - 0.62) * 0.015;
  const ws = x => ({ le: [x, WY(x), d(LE(x))], chord: 13.65 - LE(x), t: 0.045, m: 0 });
  const wing = buildWing({ sections: [{ ...ws(0.3), chord: 13.65 - LE(0.62) }, ws(0.62), ws(1.1), ws(2.7), ws(4.35), { ...ws(4.55), chord: 13.65 - LE(4.55) - 0.12 }], n: 12,
    surfaces: [{ from: 2, to: 3, c0: 0.8, kind: 'elevon' }, { from: 3, to: 4, c0: 0.72, kind: 'elevon' }] }, wingMat, wingMat, 'wing');
  g.add(wing.group);
  const finMat = paint(finTexture(liv, { logoV: 0.45, logoSize: 0.3, aspect: 1.2 }));
  const fin = buildWing({ sections: [{ le: [0, 0.5, d(7.9)], chord: 5.6, t: 0.035 }, { le: [0, 0.72, d(9.3)], chord: 4.25, t: 0.05 }, { le: [0, 3.15, d(12.45)], chord: 1.2, t: 0.05 }],
    n: 12, mirror: false, breaks: [1], runMats: { 0: topMat }, surfaces: [{ from: 1, to: 2, c0: 0.72, kind: 'rudder' }] }, finMat, finMat, 'tail');
  g.add(fin.group);
  const flame = nozzle(g, d(13.4), d(14.36), 0.49, 0.43, m);
  // gear
  const gm = { ...m, paintPlain: bellyMat }, legs = [], doors = [], GH = DELTA_GEAR_H;
  legs.push(gearLeg(V(0, -0.45, d(4.4)), GH - 0.26 - 0.45, { type: 'twin', r: 0.26, w: 0.15, spread: 0.32 }, gm, { strutR: 0.06, retract: { axis: V(1, 0, 0), dir: V(0, 0, -1), angle: 1.6 } }));
  for (const s of [1, -1]) legs.push(gearLeg(V(1.55 * s, -0.4, d(9.7)), GH - 0.34 - 0.4, { type: 'single', r: 0.34, w: 0.2 }, gm, { strutR: 0.07, wheelSide: -0.14 * s, retract: { axis: V(0, 0, 1), dir: V(-s, 0, 0), angle: 1.57 } }));
  legs.forEach(l => g.add(l.pivot));
  for (const s of [1, -1]) { const dr = bayDoor(V(0.16 * s, -0.6, d(3.8)), V(0, 0, 1), 1.2, 0.2, bellyMat, -s * 1.3, { u: V(0, 0, 1), v: V(-s, 0, 0) }); dr.pivot.children[0].geometry.translate(-s * 0.1, 0, 0.6); g.add(dr.pivot); doors.push(dr); }
  const tipR = V(4.56, WY(4.55), d(LE(4.55) + 0.3)), tipL = tipR.clone().setX(-tipR.x);
  const lights = { navR: navLight(m.navR, tipL, 0.05), navG: navLight(m.navG, tipR, 0.05), tail: navLight(m.navW, V(0, 3.1, d(13.6)), 0.05),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.2)), 0.045), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.2)), 0.045), beaconT: navLight(m.beacon, V(0, 0.88, d(8.2)), 0.06) };
  Object.values(lights).forEach(l => g.add(l));
  const spheres = loftSpheres(fus, 'fus', 0.7, 0.9);
  return finishCraft(g, { legs, doors, surfaces: [...wing.surfaces, ...fin.surfaces], lights, spheres, gearH: GH, flame, cockpit: V(0, 0.72, d(5.45)) });
}
