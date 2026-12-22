// Light aircraft (original designs):
//  • Sky Trainer – 172-class proportions: 8.3 m long, 11.0 m strut-braced high wing, cabin with wrap windows,
//    cowled flat engine with 1.9 m two-blade prop, swept fin with dorsal, fixed tricycle gear with spring legs and pants.
//  • Float Hopper – Twin Otter-class proportions on floats: 15.8 m long, 19.8 m constant-chord strut-braced wing,
//    boxy cabin with big windows, two turboprops with 2.6 m three-blade props, twin floats on streamlined struts.
import * as THREE from 'three';
import { V, Loft, skinQuad, skinRound, loftSpheres, wingLoft, tube, revolve } from './geom.js';
import { mesh, merge, buildWing, propeller, wheel, navLight } from './parts.js';
import { finishCraft } from './finish.js';
import { baseMats, paint, paintColor, Painter, wingTexture, finTexture, airlineOf } from './look.js';

/** Streamlined strut between two points (airfoil section). */
function strutBetween(a, b, chord, mat, t = 0.28) {
  const w = wingLoft([{ le: [a.x, a.y, a.z - chord * 0.3], chord, t }, { le: [b.x, b.y, b.z - chord * 0.3], chord, t }], { n: 6, capTip: true, capRoot: true });
  return mesh(w.geo, mat, 'strut');
}
/** Teardrop wheel pant around a wheel at (x, y, z). */
function wheelPant(x, y, z, r, w, mat) {
  const L = new Loft([{ z: z - r * 1.6, T: y + r * 0.1, B: y - r * 0.2, W: 0, cx: x }, { z: z - r * 1.1, T: y + r * 0.75, B: y - r * 0.72, W: w * 0.75, cx: x },
    { z: z + r * 0.2, T: y + r * 1.02, B: y - r * 0.82, W: w * 0.85, cx: x }, { z: z + r * 1.5, T: y + r * 0.7, B: y - r * 0.4, W: w * 0.6, cx: x }, { z: z + r * 2.6, T: y + r * 0.25, B: y + r * 0.05, W: 0, cx: x }]);
  return mesh(L.geometry({ nA: 24, nZ: 16 }), mat, 'gear');
}

// =================================================================================== Sky Trainer
export const SKYTRAINER_GEAR_H = 1.25;
export function buildSkyTrainer(ac, liv) {
  const m = { ...baseMats() }, g = new THREE.Group(), al = airlineOf(liv);
  const ZN = -3.6, d = x => ZN + x, GH = SKYTRAINER_GEAR_H;
  const S = (x, T, B, W, nt = 3, nb = 3) => ({ z: d(x), T, B, W, nt, nb });
  const fus = new Loft([
    S(0.0, 0.16, -0.2, 0.26, 2.2, 2.2), S(0.35, 0.33, -0.36, 0.42, 2.6, 2.6), S(0.95, 0.44, -0.48, 0.52, 3, 3), S(1.55, 0.5, -0.55, 0.56), S(2.0, 0.7, -0.6, 0.57, 3.6, 3.2),
    S(2.45, 0.93, -0.6, 0.58, 4, 3.2), S(3.9, 0.93, -0.56, 0.57, 4, 3.2), S(4.5, 0.74, -0.47, 0.51), S(5.5, 0.5, -0.27, 0.37), S(6.6, 0.36, -0.07, 0.23, 2.6, 2.6),
    S(7.6, 0.29, 0.05, 0.13, 2.4, 2.4), S(8.0, 0.26, 0.1, 0),
  ]);
  const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
  const A = p => Math.PI - p;
  const P = new Painter(fus, 1024, 512), X = P.x;
  X.fillStyle = liv.body; X.fillRect(0, 0, P.W, P.H);
  P.band(d(0), d(8), A(phi(4, -0.12)), A(phi(4, 0.02)), liv.stripe);
  P.band(d(0), d(8), A(phi(4, -0.24)), A(phi(4, -0.18)), liv.tail);
  X.fillStyle = liv.tail; X.fillRect(0, 0, P.px(d(0.35)), P.H);                                // spinner ring / cowl nose
  P.panelLines([0.35, 1.55, 2.45, 4.45, 5.6, 6.8].map(d));
  for (const s of [1, -1]) { P.text('8Q-' + liv.id.slice(0, 2).toUpperCase() + 'T', d(5.7), A(phi(5.7, 0.14)), 0.24, s, '700', '#30343c'); }
  // cowl air inlets & exhaust
  X.fillStyle = '#15181c'; for (const s of [1, -1]) { const a = s > 0 ? A(0.55) : Math.PI + 0.55; X.beginPath(); X.ellipse(P.px(d(0.08)), P.py(a), 7, 18, 0, 0, Math.PI * 2); X.fill(); }
  // windows: windscreen, door, rear side, rear
  const panes = [
    [[1.58, 0.05], [1.62, phi(1.62, 0.48)], [2.42, phi(2.42, 0.8)], [2.42, 0.05]],
    [[1.66, phi(1.66, 0.46)], [2.85, phi(2.85, 0.12)], [2.88, phi(2.88, 0.76)], [2.46, phi(2.46, 0.79)]],
    [[2.98, phi(2.98, 0.14)], [3.85, phi(3.85, 0.18)], [4.35, phi(4.35, 0.66)], [2.98, phi(2.98, 0.76)]],
    [[3.95, 0.05], [3.95, phi(3.95, 0.8)], [4.75, phi(4.75, 0.6)], [4.75, 0.05]],
  ];
  X.fillStyle = '#20252c'; X.strokeStyle = '#20252c'; X.lineWidth = 5;
  for (const side of [1, -1]) for (const pn of panes) { X.beginPath(); pn.forEach(([x, f], i) => { const a = side > 0 ? A(f) : Math.PI + f; i ? X.lineTo(P.px(d(x)), P.py(a)) : X.moveTo(P.px(d(x)), P.py(a)); }); X.closePath(); X.stroke(); X.fill(); }
  P.outline2(d(2.35), A(phi(2.35, -0.05)), 1.05, 1.15, { handle: true, r: 0.12 });
  g.add(mesh(fus.geometry({ nA: 48, nZ: 70 }), paint(P.texture()), 'fus'));
  const glassGeos = [];
  for (const pn of panes) for (const side of [1, -1]) { const c = pn.map(([x, f]) => [d(x), side > 0 ? A(f) : Math.PI + f]); glassGeos.push(skinQuad(fus, side > 0 ? c : [c[1], c[0], c[3], c[2]], 0.008, 5, 4)); }
  const glass = mesh(merge(glassGeos), m.glass, 'fus', false); glass.userData.noAO = true; g.add(glass);
  // wing (constant-chord centre, tapered outer panels), on top of the cabin
  const wingMat = paint(wingTexture({ color: liv.body, lower: liv.body, leMetal: false, ribs: 12 }), { clearcoat: 0.4 });
  const WY = x => 0.98 + x * 0.03, LE = x => x <= 2.6 ? 2.0 : 2.0 + (x - 2.6) * 0.04;
  const ws = (x, c, t = 0.14) => ({ le: [x, WY(x), d(LE(x))], chord: c, t, m: 0.02, p: 0.4, twist: 1.5 - x * 0.5 });
  const wing = buildWing({ sections: [ws(0.0, 1.63), ws(0.58, 1.63), ws(2.6, 1.63), ws(5.2, 1.18, 0.12), ws(5.5, 1.05, 0.12)], n: 14,
    surfaces: [{ from: 1, to: 2, c0: 0.72, kind: 'flap' }, { from: 2, to: 3, c0: 0.74, kind: 'aileron' }] }, wingMat, wingMat, 'wing');
  g.add(wing.group);
  // wing struts
  const metalPaint = paintColor(liv.body);
  for (const s of [1, -1]) g.add(strutBetween(V(0.52 * s, -0.46, d(2.55)), V(2.65 * s, WY(2.65) - 0.08, d(2.55)), 0.2, metalPaint));
  // tail
  const hs = buildWing({ sections: [{ le: [0.1, 0.24, d(6.75)], chord: 1.22, t: 0.1 }, { le: [0.25, 0.24, d(6.78)], chord: 1.2, t: 0.1 }, { le: [1.72, 0.24, d(7.02)], chord: 0.82, t: 0.09 }], n: 10,
    surfaces: [{ from: 1, to: 2, c0: 0.56, kind: 'elevator' }] }, wingMat, wingMat, 'tail');
  g.add(hs.group);
  const finMat = paint(finTexture(liv, { logoV: 0.5, logoSize: 0.28, aspect: 1.1 }));
  const fin = buildWing({ sections: [{ le: [0, 0.38, d(5.1)], chord: 2.8, t: 0.05 }, { le: [0, 0.4, d(6.35)], chord: 1.55, t: 0.1 }, { le: [0, 1.47, d(7.1)], chord: 0.88, t: 0.1 }],
    n: 10, mirror: false, breaks: [1], runMats: { 0: paintColor(liv.tail) }, surfaces: [{ from: 1, to: 2, c0: 0.62, kind: 'rudder' }] }, finMat, finMat, 'tail');
  g.add(fin.group);
  // engine: spinner + 2-blade prop, exhaust stack
  const props = [];
  const p = propeller(0.95, 2, { ...m, blade: paintColor('#2b2e33', { metalness: 0.4 }), spinner: paintColor(liv.tail) }, { spinnerR: 0.21, spinnerL: 0.42, chord: 0.13, pitchRoot: 0.9, pitchTip: 0.3 });
  p.position.set(0, 0, d(0.0)); g.add(p); props.push(p);
  g.add(mesh(tube([V(0.15, -0.5, d(1.2)), V(0.15, -0.6, d(1.45)), V(0.15, -0.62, d(1.7))], 0.04), m.exhaust, 'eng'));
  // fixed gear: spring-steel mains with pants, nose oleo with pant
  const gm = { ...m }, legs = [];
  const pantMat = paintColor(liv.body);
  const axY = -GH + 0.25;
  for (const s of [1, -1]) {
    const top = V(0.42 * s, -0.56, d(3.55)), ax = V(1.26 * s, axY, d(3.62));
    g.add(mesh(tube([top, top.clone().lerp(ax, 0.5).add(V(0.05 * s, -0.04, 0)), ax.clone().add(V(-0.08 * s, 0.05, 0))], 0.045, { n: 8 }), m.gearPaint, 'gear'));
    const w = wheel(0.25, 0.15, m); w.position.copy(ax); g.add(w); legs.push({ wheels: [w], r: 0.25, set() {} });
    g.add(wheelPant(ax.x, ax.y, ax.z, 0.25, 0.15, pantMat));
  }
  const nAx = V(0, -GH + 0.21, d(0.95));
  g.add(mesh(tube([V(0, -0.5, d(0.8)), V(0, -0.72, d(0.86)), V(0, nAx.y + 0.1, d(0.95))], 0.05, { n: 8 }), m.chrome, 'gear'));
  const nw = wheel(0.21, 0.13, m); nw.position.copy(nAx); g.add(nw); legs.push({ wheels: [nw], r: 0.21, set() {} });
  g.add(wheelPant(0, nAx.y, nAx.z, 0.21, 0.13, pantMat));
  // lights
  const tipR = V(5.52, WY(5.5), d(LE(5.5) + 0.3)), tipL = tipR.clone().setX(-tipR.x);
  const lights = { navR: navLight(m.navR, tipL, 0.04), navG: navLight(m.navG, tipR, 0.04), tail: navLight(m.navW, V(0, 0.26, d(8.02)), 0.035),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.12)), 0.035), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.12)), 0.035), beaconT: navLight(m.beacon, V(0, 1.5, d(7.4)), 0.05) };
  Object.values(lights).forEach(l => g.add(l));
  const spheres = loftSpheres(fus, 'fus', 0.5, 0.9);
  for (const f of wing.frames) { const c = f.le.clone().addScaledVector(f.ch, f.chord * 0.4); spheres.push({ c, r: f.chord * 0.13, part: 'wing' }, { c: c.clone().setX(-c.x), r: f.chord * 0.13, part: 'wing' }); }
  return finishCraft(g, { legs, props, surfaces: [...wing.surfaces, ...hs.surfaces, ...fin.surfaces], lights, spheres, gearH: GH, fixedGear: true, cockpit: V(-0.28, 0.55, d(2.75)) });
}

// =================================================================================== Float Hopper
export const FLOAT_GEAR_H = 2.55;
export function buildFloatHopper(ac, liv) {
  const m = { ...baseMats() }, g = new THREE.Group(), al = airlineOf(liv);
  const ZN = -7.4, d = x => ZN + x, GH = FLOAT_GEAR_H;
  const S = (x, T, B, W, nt = 3.4, nb = 3.8) => ({ z: d(x), T, B, W, nt, nb });
  const fus = new Loft([
    S(0, 0.0, -0.3, 0, 2, 2), S(0.4, 0.28, -0.5, 0.36, 2.4, 2.4), S(1.3, 0.52, -0.66, 0.6, 2.8, 3), S(2.4, 0.62, -0.76, 0.76, 3, 3.4), S(3.1, 0.92, -0.8, 0.8),
    S(3.7, 1.0, -0.82, 0.82), S(10.4, 1.0, -0.82, 0.82), S(12.0, 0.92, -0.32, 0.64), S(13.8, 0.76, 0.12, 0.4, 3, 3), S(15.2, 0.6, 0.36, 0.16, 2.5, 2.5), S(15.8, 0.52, 0.44, 0),
  ]);
  const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
  const A = p => Math.PI - p;
  const P = new Painter(fus, 2048, 512), X = P.x;
  X.fillStyle = liv.body; X.fillRect(0, 0, P.W, P.H);
  P.belly(A(phi(7, -0.5)), al.belly);
  P.band(d(0.5), d(15.5), A(phi(7, -0.32)), A(phi(7, -0.1)), liv.stripe);
  P.band(d(0.5), d(15.5), A(phi(7, -0.44)), A(phi(7, -0.38)), liv.tail);
  P.panelLines([1.3, 2.6, 3.7, 5.4, 7.2, 9.0, 10.6, 12.4].map(d));
  P.outline2(d(4.0), A(phi(4.0, 0.05)), 0.7, 1.35, { handle: true, r: 0.12 });            // crew doors
  P.outline(d(10.6), A(phi(10.6, -0.05)), 1.2, 1.4, { handle: true, r: 0.08 });          // rear cargo door
  for (const s of [1, -1]) { P.text(al.name, d(8.2), A(phi(8.2, 0.82)), 0.36, s, al.font, liv.id === 'night' ? '#ffd23f' : liv.tail); P.text('8Q-' + liv.id.slice(0, 2).toUpperCase() + 'F', d(12.8), A(phi(12.8, 0.5)), 0.3, s, '700', '#30343c'); }
  const panes = [
    [[2.45, 0.05], [2.5, phi(2.5, 0.55)], [3.2, phi(3.2, 0.95)], [3.2, 0.05]],
    [[2.55, phi(2.55, 0.52)], [3.35, phi(3.35, 0.1)], [3.6, phi(3.6, 0.85)], [3.25, phi(3.25, 0.93)]],
  ];
  X.fillStyle = '#20252c'; X.strokeStyle = '#20252c'; X.lineWidth = 6;
  for (const side of [1, -1]) for (const pn of panes) { X.beginPath(); pn.forEach(([x, f], i) => { const a = side > 0 ? A(f) : Math.PI + f; i ? X.lineTo(P.px(d(x)), P.py(a)) : X.moveTo(P.px(d(x)), P.py(a)); }); X.closePath(); X.stroke(); X.fill(); }
  const wins = [4.95, 5.75, 6.55, 7.35, 8.15, 8.95, 9.75];
  g.add(mesh(fus.geometry({ nA: 56, nZ: 90 }), paint(P.texture()), 'fus'));
  const glassGeos = [];
  for (const pn of panes) for (const side of [1, -1]) { const c = pn.map(([x, f]) => [d(x), side > 0 ? A(f) : Math.PI + f]); glassGeos.push(skinQuad(fus, side > 0 ? c : [c[1], c[0], c[3], c[2]], 0.01, 5, 4)); }
  for (const x of wins) for (const s of [1, -1]) { const a = A(phi(x, 0.38)); glassGeos.push(skinRound(fus, d(x), s > 0 ? a : Math.PI * 2 - a, 0.22, 0.26 / 0.9, 0.01, 4, 20)); }
  const glass = mesh(merge(glassGeos), m.glass, 'fus', false); glass.userData.noAO = true; g.add(glass);
  // constant-chord high wing
  const wingMat = paint(wingTexture({ color: liv.body, lower: liv.body, leMetal: false, ribs: 14 }), { clearcoat: 0.4 });
  const WY = x => 1.12 + x * 0.006, ws = (x, t = 0.16) => ({ le: [x, WY(x), d(4.35)], chord: 1.98, t, m: 0.02, p: 0.4, twist: 0 });
  const wing = buildWing({ sections: [ws(0), ws(0.8), ws(6.4), ws(9.6, 0.15), ws(9.9, 0.15)], n: 14,
    surfaces: [{ from: 1, to: 2, c0: 0.7, kind: 'flap' }, { from: 2, to: 3, c0: 0.72, kind: 'aileron' }] }, wingMat, wingMat, 'wing');
  g.add(wing.group);
  const bodyMat = paintColor(liv.body);
  for (const s of [1, -1]) g.add(strutBetween(V(0.78 * s, -0.55, d(5.2)), V(4.5 * s, WY(4.5) - 0.1, d(5.2)), 0.26, bodyMat));
  // tail
  const hs = buildWing({ sections: [{ le: [0.1, 0.72, d(12.7)], chord: 1.85, t: 0.1 }, { le: [0.4, 0.72, d(12.75)], chord: 1.8, t: 0.1 }, { le: [3.15, 0.72, d(13.25)], chord: 1.2, t: 0.09 }], n: 10,
    surfaces: [{ from: 1, to: 2, c0: 0.6, kind: 'elevator' }] }, wingMat, wingMat, 'tail');
  g.add(hs.group);
  const finMat = paint(finTexture(liv, { logoV: 0.5, logoSize: 0.28, aspect: 1.2 }));
  const fin = buildWing({ sections: [{ le: [0, 0.82, d(11.0)], chord: 3.4, t: 0.05 }, { le: [0, 0.95, d(12.4)], chord: 2.2, t: 0.11 }, { le: [0, 3.35, d(13.55)], chord: 1.45, t: 0.1 }],
    n: 10, mirror: false, breaks: [1], runMats: { 0: paintColor(liv.tail) }, surfaces: [{ from: 1, to: 2, c0: 0.62, kind: 'rudder' }] }, finMat, finMat, 'tail');
  g.add(fin.group);
  // nacelles + 3-blade props
  const props = [], spheres = [...loftSpheres(fus, 'fus', 0.8, 0.9)];
  for (const s of [1, -1]) {
    const cx = 2.65 * s, a = 0.86;
    const nac = new Loft([{ z: d(2.8), T: a + 0.24, B: a - 0.26, W: 0.26, cx }, { z: d(3.4), T: a + 0.36, B: a - 0.36, W: 0.34, cx, nt: 2.4, nb: 2.6 },
      { z: d(4.6), T: a + 0.44, B: a - 0.42, W: 0.38, cx, nt: 2.6, nb: 2.8 }, { z: d(6.4), T: a + 0.4, B: a - 0.3, W: 0.32, cx }, { z: d(7.5), T: a + 0.3, B: a + 0.05, W: 0, cx }]);
    g.add(mesh(nac.geometry({ nA: 28, nZ: 30 }), bodyMat, 'eng')); spheres.push(...loftSpheres(nac, 'eng', 0.6, 0.9));
    g.add(mesh(tube([V(cx + 0.33 * s, a - 0.05, d(4.0)), V(cx + 0.48 * s, a - 0.08, d(4.3)), V(cx + 0.52 * s, a - 0.1, d(4.75))], 0.08, { n: 10 }), m.exhaust, 'eng'));
    const p = propeller(1.3, 3, { ...m, blade: paintColor('#25282d', { metalness: 0.4 }), spinner: paintColor(liv.tail) }, { spinnerR: 0.22, spinnerL: 0.45, chord: 0.2, pitchRoot: 0.95, pitchTip: 0.32 });
    p.position.set(cx, a, d(2.78)); g.add(p); props.push(p);
  }
  // floats on struts
  const floatMat = paintColor('#eef0f3'), legs = [];
  const fy = -GH + 0.42;
  for (const s of [1, -1]) {
    const cx = 1.75 * s;
    const fl = new Loft([{ z: d(2.6), T: fy + 0.38, B: fy + 0.22, W: 0, cx, nt: 3, nb: 2 }, { z: d(3.2), T: fy + 0.44, B: fy - 0.08, W: 0.32, cx, nt: 3.4, nb: 1.7 }, { z: d(4.6), T: fy + 0.46, B: fy - 0.4, W: 0.45, cx, nt: 3.8, nb: 1.5 },
      { z: d(8.6), T: fy + 0.46, B: fy - 0.42, W: 0.46, cx, nt: 3.8, nb: 1.5 }, { z: d(9.0), T: fy + 0.44, B: fy - 0.26, W: 0.45, cx, nt: 3.6, nb: 1.6 }, { z: d(11.6), T: fy + 0.36, B: fy - 0.08, W: 0.32, cx, nt: 3, nb: 1.8 },
      { z: d(13.4), T: fy + 0.28, B: fy + 0.12, W: 0, cx }]);
    g.add(mesh(fl.geometry({ nA: 32, nZ: 50 }), floatMat, 'float'));
    spheres.push(...loftSpheres(fl, 'float', 0.7, 0.9));
    for (const z of [4.7, 8.3]) {
      g.add(strutBetween(V(cx, fy + 0.4, d(z)), V(0.62 * s, -0.78, d(z)), 0.22, bodyMat, 0.3));
      g.add(strutBetween(V(cx, fy + 0.4, d(z)), V(cx * 0.9, -0.78 - 0.2, d(z + (z < 6 ? 0.9 : -0.9))), 0.16, bodyMat, 0.3));
    }
    g.add(mesh(tube([V(cx, fy + 0.45, d(9.0)), V(cx, fy + 0.45, d(9.6))], 0.035), m.darkMetal, 'float'));   // water rudder post
  }
  const tipR = V(9.92, WY(9.9), d(4.35 + 0.4)), tipL = tipR.clone().setX(-tipR.x);
  const lights = { navR: navLight(m.navR, tipL, 0.05), navG: navLight(m.navG, tipR, 0.05), tail: navLight(m.navW, V(0, 0.5, d(15.8)), 0.04),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.2)), 0.04), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.2)), 0.04), beaconT: navLight(m.beacon, V(0, 3.4, d(14.4)), 0.06) };
  Object.values(lights).forEach(l => g.add(l));
  for (const f of wing.frames) { const c = f.le.clone().addScaledVector(f.ch, f.chord * 0.4); spheres.push({ c, r: f.chord * 0.14, part: 'wing' }, { c: c.clone().setX(-c.x), r: f.chord * 0.14, part: 'wing' }); }
  return finishCraft(g, { legs, props, surfaces: [...wing.surfaces, ...hs.surfaces, ...fin.surfaces], lights, spheres, gearH: GH, fixedGear: true, cockpit: V(-0.38, 0.62, d(3.45)) });
}
