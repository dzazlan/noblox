// Rescue Heli – an original light twin-engine helicopter with H145-class proportions: ~10.2 m fuselage, 11 m four-blade
// main rotor, big wrap-around glass nose, sliding cabin doors, raised engine cowling with intakes, slim tail boom with
// an end-plated stabiliser, a ducted fan ("fenestron") in the tail fin, skid landing gear.
import * as THREE from 'three';
import { V, Loft, skinQuad, skinRound, loftSpheres, wingLoft, tube, revolve } from './geom.js';
import { mesh, merge, buildWing, navLight } from './parts.js';
import { finishCraft } from './finish.js';
import { baseMats, paint, paintColor, Painter, finTexture, airlineOf } from './look.js';

export const HELI_GEAR_H = 1.35;
export function buildHeli(ac, liv) {
  const m = { ...baseMats() }, g = new THREE.Group(), al = airlineOf(liv);
  const ZN = -3.4, d = x => ZN + x, GH = HELI_GEAR_H;
  const S = (x, T, B, W, nt = 2.3, nb = 2.6) => ({ z: d(x), T, B, W, nt, nb });
  const fus = new Loft([
    S(0.0, -0.12, -0.42, 0, 2, 2), S(0.25, 0.18, -0.66, 0.5, 2, 2.2), S(0.8, 0.55, -0.8, 0.78, 2.1, 2.4), S(1.6, 0.8, -0.84, 0.88), S(2.4, 0.88, -0.84, 0.9, 2.5, 2.8),
    S(4.2, 0.9, -0.82, 0.9, 2.5, 2.8), S(5.0, 0.84, -0.66, 0.84), S(5.7, 0.72, -0.28, 0.62, 2.3, 2.3), S(6.2, 0.6, 0.08, 0.34, 2.2, 2.2), S(7.8, 0.52, 0.16, 0.24, 2, 2),
    S(9.0, 0.48, 0.2, 0.2, 2, 2), S(9.4, 0.5, 0.2, 0.19),
  ]);
  const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
  const A = p => Math.PI - p;
  const P = new Painter(fus, 1024, 512), X = P.x;
  X.fillStyle = liv.body; X.fillRect(0, 0, P.W, P.H);
  P.belly(A(phi(3, -0.35)), liv.tail);                                   // rescue scheme: coloured lower half
  P.band(d(0.6), d(9.4), A(phi(3, -0.32)), A(phi(3, -0.18)), liv.stripe);
  P.panelLines([1.5, 2.6, 4.4, 5.6, 6.3, 7.6].map(d));
  P.outline2(d(3.35), A(phi(3.35, 0.0)), 1.3, 1.35, { handle: true, r: 0.1 });            // sliding doors
  P.outline2(d(1.9), A(phi(1.9, 0.0)), 0.9, 1.3, { handle: true, r: 0.14 });             // pilot doors
  for (const s of [1, -1]) { P.text('RESCUE', d(7.2), A(phi(7.2, 0.33)), 0.22, s, '900', liv.id === 'night' ? '#ffd23f' : liv.tail); P.text('8Q-' + liv.id.slice(0, 2).toUpperCase() + 'H', d(3.35), A(phi(3.35, -0.62)), 0.2, s, '700', '#ffffff'); }
  // glass: wrap windscreen, chin windows, door windows, sliding-door windows
  const panes = [
    [[0.32, 0.05], [0.42, phi(0.42, -0.2)], [1.55, phi(1.55, 0.25)], [1.25, 0.05]],
    [[1.55, phi(1.55, 0.08)], [2.25, phi(2.25, 0.08)], [2.25, phi(2.25, 0.72)], [1.6, phi(1.6, 0.72)]],
    [[2.85, phi(2.85, 0.06)], [3.85, phi(3.85, 0.06)], [3.85, phi(3.85, 0.62)], [2.85, phi(2.85, 0.62)]],
  ];
  X.fillStyle = '#20252c'; X.strokeStyle = '#20252c'; X.lineWidth = 6;
  for (const side of [1, -1]) for (const pn of panes) { X.beginPath(); pn.forEach(([x, f], i) => { const a = side > 0 ? A(f) : Math.PI + f; i ? X.lineTo(P.px(d(x)), P.py(a)) : X.moveTo(P.px(d(x)), P.py(a)); }); X.closePath(); X.stroke(); X.fill(); }
  g.add(mesh(fus.geometry({ nA: 52, nZ: 70 }), paint(P.texture()), 'fus'));
  const glassGeos = [];
  for (const pn of panes) for (const side of [1, -1]) { const c = pn.map(([x, f]) => [d(x), side > 0 ? A(f) : Math.PI + f]); glassGeos.push(skinQuad(fus, side > 0 ? c : [c[1], c[0], c[3], c[2]], 0.01, 6, 5)); }
  const glass = mesh(merge(glassGeos), m.glass, 'fus', false); glass.userData.noAO = true; g.add(glass);
  // engine / gearbox cowling with intakes and exhausts
  const bodyMat = paintColor(liv.body), tailMat = paintColor(liv.tail);
  const cowl = new Loft([{ z: d(1.5), T: 0.92, B: 0.7, W: 0 }, { z: d(2.0), T: 1.32, B: 0.7, W: 0.52, nt: 2.6 }, { z: d(3.6), T: 1.42, B: 0.7, W: 0.62, nt: 3 }, { z: d(5.2), T: 1.3, B: 0.62, W: 0.55, nt: 2.6 },
    { z: d(6.4), T: 0.86, B: 0.52, W: 0.32 }, { z: d(7.0), T: 0.62, B: 0.5, W: 0 }]);
  g.add(mesh(cowl.geometry({ nA: 36, nZ: 36 }), bodyMat, 'fus'));
  const darkIn = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.8, vertexColors: true });
  for (const s of [1, -1]) {
    g.add(mesh(skinRound(cowl, d(3.2), s > 0 ? Math.PI / 2 + 0.25 : Math.PI * 1.5 - 0.25, 0.38, 0.2, 0.01, 6, 20), darkIn, 'fus'));
    g.add(mesh(tube([V(0.42 * s, 1.08, d(4.9)), V(0.55 * s, 1.12, d(5.3)), V(0.62 * s, 1.18, d(5.6))], 0.1, { n: 12 }), m.exhaust, 'eng'));
  }
  // main rotor: mast, hub, 4 blades (spins about Y)
  const mastY = 1.42, mastZ = d(3.3), props = [];
  g.add(mesh(revolve([[0.2, 0], [0.16, 0.25], [0.13, 0.42]], { n: 16 }).rotateX(-Math.PI / 2).translate(0, mastY, mastZ), m.darkMetal, 'rotor'));
  const rotor = new THREE.Group(); rotor.position.set(0, mastY + 0.45, mastZ); rotor.userData.heli = true;
  rotor.add(mesh(revolve([[0, -0.12], [0.28, -0.1], [0.32, 0.02], [0.18, 0.14], [0, 0.16]], { n: 20 }).rotateX(-Math.PI / 2), m.metal, 'rotor'));
  const bl = [];
  for (let i = 0; i < 4; i++) {
    const w = wingLoft([{ le: [0.25, 0, -0.14], chord: 0.3, t: 0.14, chordDir: [0, 0, 1], twist: 6 }, { le: [1.2, 0.01, -0.17], chord: 0.34, t: 0.12, twist: 4 }, { le: [5.1, -0.06, -0.17], chord: 0.32, t: 0.1, twist: -2 }, { le: [5.5, -0.07, -0.09], chord: 0.22, t: 0.09 }], { n: 6 });
    w.geo.rotateY(i * Math.PI / 2); bl.push(w.geo);
  }
  rotor.add(mesh(merge(bl), paintColor('#2a2d33', { metalness: 0.35, roughness: 0.5 }), 'rotor'));
  g.add(rotor); props.push(rotor);
  // tail: end-plated stabiliser, fin with the ducted fan
  const stab = buildWing({ sections: [{ le: [0.15, 0.36, d(7.6)], chord: 0.62, t: 0.12, m: 0.04 }, { le: [1.05, 0.36, d(7.68)], chord: 0.55, t: 0.12 }], n: 8 }, tailMat, tailMat, 'tail');
  g.add(stab.group);
  for (const s of [1, -1]) g.add(mesh(wingLoft([{ le: [1.05 * s, 0.1, d(7.62)], chord: 0.6, t: 0.08 }, { le: [1.05 * s, 0.68, d(7.78)], chord: 0.48, t: 0.08 }], { n: 6, capRoot: true }).geo, tailMat, 'tail'));
  // shrouded ducted fan at the end of the boom, with the fin rising above it
  const fc = V(0, 0.62, d(9.55)), fr = 0.4;
  const shroud = revolve([[fr + 0.02, -0.17], [fr + 0.15, -0.17], [fr + 0.22, -0.1], [fr + 0.24, 0.0], [fr + 0.22, 0.1], [fr + 0.15, 0.17], [fr + 0.02, 0.17], [fr, 0.1], [fr, -0.1], [fr + 0.02, -0.17]], { n: 40 });
  shroud.rotateY(Math.PI / 2); shroud.translate(fc.x, fc.y, fc.z);
  g.add(mesh(shroud, tailMat, 'tail'));
  // fairing that joins the boom to the shroud
  const join = new Loft([{ z: d(8.6), T: 0.5, B: 0.2, W: 0.19 }, { z: d(9.0), T: 0.62, B: 0.16, W: 0.17, nt: 2.6, nb: 2.6 }, { z: d(9.2), T: 0.68, B: 0.14, W: 0.15, nt: 3, nb: 3 }]);
  g.add(mesh(join.geometry({ nA: 24, nZ: 10 }), tailMat, 'tail'));
  const finMat = paint(finTexture(liv, { logoV: 0.5, logoSize: 0.3, aspect: 1.0 }));
  const fin = buildWing({ sections: [{ le: [0, fc.y + fr + 0.2, d(9.2)], chord: 1.0, t: 0.16 }, { le: [0, 1.95, d(9.75)], chord: 0.66, t: 0.12 }], n: 10, mirror: false }, finMat, finMat, 'tail');
  g.add(fin.group);
  const fanG = new THREE.Group(); fanG.position.copy(fc); fanG.userData.tail = true;
  const fb = [];
  for (let i = 0; i < 10; i++) { const w = wingLoft([{ le: [0, 0.08, -0.05], chord: 0.1, t: 0.08, chordDir: [0.5, 0, 0.86] }, { le: [0, fr - 0.02, -0.04], chord: 0.08, t: 0.06, chordDir: [0.6, 0, 0.8] }], { n: 4 }); w.geo.rotateY(Math.PI / 2); w.geo.rotateX(i / 10 * Math.PI * 2); fb.push(w.geo); }
  fanG.add(mesh(merge(fb), m.fan, 'tail'));
  const hubG = revolve([[0, -0.1], [0.1, -0.08], [0.1, 0.08], [0, 0.1]], { n: 14 }); hubG.rotateY(Math.PI / 2); fanG.add(mesh(hubG, m.darkMetal, 'tail'));
  // stator vanes behind the fan
  const st = []; for (let i = 0; i < 3; i++) { const w = wingLoft([{ le: [0.06, 0.09, -0.03], chord: 0.06, t: 0.2 }, { le: [0.06, fr, -0.03], chord: 0.06, t: 0.2 }], { n: 3 }); w.geo.rotateY(Math.PI / 2); w.geo.rotateX(i / 3 * Math.PI * 2 + 0.5); w.geo.translate(fc.x, fc.y, fc.z); st.push(w.geo); }
  g.add(mesh(merge(st), m.darkMetal, 'tail'));
  g.add(fanG); props.push(fanG);
  // skids: two tubes with upturned fronts, two arched cross tubes
  const sy = -GH + 0.05, skMat = m.metal;
  for (const s of [1, -1]) g.add(mesh(tube([V(1.08 * s, sy + 0.32, d(0.25)), V(1.08 * s, sy + 0.08, d(0.55)), V(1.08 * s, sy, d(1.0)), V(1.08 * s, sy, d(4.3)), V(1.08 * s, sy + 0.04, d(4.7))], 0.045, { n: 10, segs: 40 }), skMat, 'gear'));
  for (const z of [1.5, 3.9]) g.add(mesh(tube([V(1.08, sy, d(z)), V(0.92, sy + 0.45, d(z)), V(0.55, -0.78, d(z)), V(0, -0.82, d(z)), V(-0.55, -0.78, d(z)), V(-0.92, sy + 0.45, d(z)), V(-1.08, sy, d(z))], 0.05, { n: 10, segs: 40 }), skMat, 'gear'));
  // lights
  const lights = { navR: navLight(m.navR, V(-1.08, 0.38, d(7.7)), 0.04), navG: navLight(m.navG, V(1.08, 0.38, d(7.7)), 0.04), tail: navLight(m.navW, V(0, 1.96, d(10.4)), 0.04),
    beaconT: navLight(m.beacon, V(0, 1.45, d(5.3)), 0.06), beaconB: navLight(m.beacon, V(0, -0.86, d(3.6)), 0.06) };
  Object.values(lights).forEach(l => g.add(l));
  const spheres = loftSpheres(fus, 'fus', 0.5, 0.92);
  return finishCraft(g, { legs: [], props, surfaces: [], lights, spheres, gearH: GH, fixedGear: true, cockpit: V(-0.42, 0.42, d(1.45)) });
}
