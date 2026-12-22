// Cloud Jumbo – an original four-engine wide-body modelled on real 747-400-class proportions:
// 70.7 m long, 64.4 m span, 6.5 m wide fuselage with the upper-deck hump, 40° LE sweep, canted winglets,
// four 2.8 m nacelles, 16-wheel main gear (2 wing + 2 body bogies), 25.6 m wheelbase.
import * as THREE from 'three';
import { V, Loft, skinQuad, skinRound, loftSpheres, wingLoft } from './geom.js';
import { mesh, merge, buildWing, turbofan, gearLeg, bayDoor, navLight } from './parts.js';
import { finishCraft } from './finish.js';
import { baseMats, paint, paintColor, Painter, wingTexture, finTexture, airlineOf } from './look.js';

const ZN = -35.3, d = x => ZN + x;
export const GEAR_H = 5.2;

export function buildJumbo(ac, liv) {
  const m = { ...baseMats() }, g = new THREE.Group(), al = airlineOf(liv);
  const S = (x, T, B, W, wt = 1) => ({ z: d(x), T, B, W, wt });
  const fus = new Loft([
    S(0, -0.45, -0.55, 0), S(0.4, 0.2, -1.2, 0.95, 0.95), S(1.2, 1.0, -2.0, 1.65, 0.9), S(2.4, 2.0, -2.68, 2.28, 0.85), S(3.8, 2.92, -3.08, 2.72, 0.8),
    S(5.6, 3.72, -3.32, 3.02, 0.76), S(8.0, 4.42, -3.42, 3.2, 0.74), S(11.0, 4.82, -3.45, 3.25, 0.73), S(14, 4.95, -3.45, 3.25, 0.73),
    S(23.6, 4.95, -3.45, 3.25, 0.73), S(27.0, 4.72, -3.45, 3.25, 0.76), S(30.0, 4.08, -3.45, 3.25, 0.86), S(32.6, 3.52, -3.45, 3.25, 0.97), S(34.2, 3.4, -3.45, 3.25),
    S(52.0, 3.4, -3.45, 3.25), S(55.0, 3.36, -3.02, 3.16), S(58.5, 3.2, -1.95, 2.82), S(62.0, 2.92, -0.75, 2.24), S(65.5, 2.48, 0.45, 1.44),
    S(68.5, 2.02, 1.22, 0.62), S(70.2, 1.76, 1.54, 0.16), S(70.66, 1.69, 1.61, 0),
  ]);
  const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
  const A = p => Math.PI - p;

  // ---------------------------------------------------------------- livery
  const P = new Painter(fus, 4096, 512), X = P.x;
  X.fillStyle = liv.body; X.fillRect(0, 0, P.W, P.H);
  P.belly(A(phi(45, -1.6)), al.belly);
  P.band(d(9), d(66), A(phi(45, 0.15)), A(phi(45, 0.32)), liv.stripe);
  P.band(d(9), d(66), A(phi(45, -0.2)), A(phi(45, -0.12)), liv.tail);
  // tail sweep
  X.fillStyle = liv.tail;
  for (const s of [1, -1]) { X.beginPath(); for (let i = 0; i <= 24; i++) { const x = 53 + i * 0.73, y = 3.6 - Math.pow(i / 24, 0.75) * 3.2, a = A(phi(x, Math.min(3.3, y))); const aa = s > 0 ? a : Math.PI * 2 - a; i ? X.lineTo(P.px(d(x)), P.py(aa)) : X.moveTo(P.px(d(x)), P.py(aa)); } X.lineTo(P.px(d(70.7)), P.py(Math.PI)); X.lineTo(P.px(d(53)), P.py(Math.PI)); X.closePath(); X.fill(); }
  P.panelLines([4.5, 9.6, 14, 19.5, 25, 31, 37, 43, 49, 55, 61].map(d));
  for (const x of [10.0, 19.6, 31.2, 44.6, 56.2]) P.outline2(d(x), A(phi(x, 0.1)), 1.07, 1.93, { handle: true, port: true, lw: 3 });
  P.outline2(d(21.3), A(phi(21.3, 3.85)), 0.62, 1.2, { handle: true, lw: 2.5 });     // upper-deck exit
  for (const x of [15.5, 47.5]) P.outline(d(x), A(phi(x, -2.4)), 2.7, 1.7, { r: 0.08 });  // cargo doors
  for (const s of [1, -1]) {
    P.text(al.name, d(15.5), A(phi(15.5, 4.5)), 0.85, s, al.font, liv.id === 'night' ? '#ffd23f' : liv.tail);
    P.logo(al.logo, d(6.6), A(phi(6.6, 2.0)), 0.75, s, { ...liv, id: liv.id === 'night' ? 'night' : 'x', stripe: liv.stripe });
    P.text('8Q-' + liv.id.slice(0, 3).toUpperCase() + 'J', d(63), A(phi(63, 1.55)), 0.5, s, '700', '#30343c');
  }
  const panes = [
    [[4.55, 0.035], [4.95, phi(4.95, 3.48)], [5.75, phi(5.75, 4.02)], [5.55, 0.035]],
    [[4.98, phi(4.98, 3.46)], [5.9, phi(5.9, 3.42)], [6.05, phi(6.05, 4.1)], [5.78, phi(5.78, 4.05)]],
    [[5.98, phi(5.98, 3.42)], [6.75, phi(6.75, 3.45)], [6.8, phi(6.8, 4.05)], [6.12, phi(6.12, 4.12)]],
  ];
  X.fillStyle = '#16191e'; X.strokeStyle = '#16191e'; X.lineWidth = 10;
  for (const side of [1, -1]) for (const pn of panes) { X.beginPath(); pn.forEach(([x, f], i) => { const a = side > 0 ? A(f) : Math.PI + f; i ? X.lineTo(P.px(d(x)), P.py(a)) : X.moveTo(P.px(d(x)), P.py(a)); }); X.closePath(); X.stroke(); X.fill(); }
  const mainWins = [], upWins = [];
  for (let x = 7.2; x <= 64.5; x += 0.508) { if ([10.0, 19.6, 31.2, 44.6, 56.2].some(dx => Math.abs(x - dx) < 0.9)) continue; mainWins.push(x); }
  for (let x = 8.8; x <= 25.5; x += 0.8) { if (Math.abs(x - 21.3) < 0.6) continue; upWins.push(x); }
  X.fillStyle = 'rgba(120,128,140,0.5)';
  const surround = (x, y) => { for (const side of [1, -1]) { const a0 = A(phi(x, y)), a = side > 0 ? a0 : Math.PI * 2 - a0; X.beginPath(); X.roundRect(P.px(d(x - 0.15)), P.py(a + 0.075), P.px(d(x + 0.15)) - P.px(d(x - 0.15)), P.py(a - 0.075) - P.py(a + 0.075), 6); X.fill(); } };
  mainWins.forEach(x => surround(x, 0.85)); upWins.forEach(x => surround(x, 4.05));
  g.add(mesh(fus.geometry({ nA: 72, nZ: 160 }), paint(P.texture()), 'fus'));
  const glassGeos = [];
  for (const pn of panes) for (const side of [1, -1]) { const c = pn.map(([x, f]) => [d(x), side > 0 ? A(f) : Math.PI + f]); glassGeos.push(skinQuad(fus, side > 0 ? c : [c[1], c[0], c[3], c[2]], 0.014, 5, 5)); }
  for (const [list, y] of [[mainWins, 0.85], [upWins, 4.05]]) for (const x of list) for (const side of [1, -1]) {
    const a = A(phi(x, y)); const R = (fus.T(d(x)) - fus.B(d(x))) / 2;
    glassGeos.push(skinRound(fus, d(x), side > 0 ? a : Math.PI * 2 - a, 0.12, 0.18 / R, 0.01, 3, 14));
  }
  const glass = mesh(merge(glassGeos), m.glass, 'fus', false); glass.userData.noAO = true; g.add(glass);

  // ---------------------------------------------------------------- wing-to-body fairing
  const fair = new Loft([
    { z: d(20.5), T: -1.4, B: -3.3, W: 1.8, nb: 2.6 }, { z: d(24), T: -1.4, B: -3.7, W: 3.1, nb: 2.8 }, { z: d(28), T: -1.4, B: -3.9, W: 3.85, nb: 3 },
    { z: d(37), T: -1.4, B: -3.92, W: 3.95, nb: 3 }, { z: d(42), T: -1.4, B: -3.75, W: 3.4, nb: 2.8 }, { z: d(46.5), T: -1.4, B: -3.35, W: 1.9, nb: 2.6 },
  ]);
  g.add(mesh(fair.geometry({ nA: 48, nZ: 40 }), paintColor(al.belly), 'fus'));

  // ---------------------------------------------------------------- wing
  const LE = x => 25.5 + (x - 3.2) * 0.84, WY = x => -2.45 + (x - 3.2) * 0.122;
  const ch = x => x <= 12 ? 14.8 - (x - 3.2) / 8.8 * 5.8 : 9.0 - (x - 12) / 19.3 * 5.2;
  const sec = (x, t, tw, mm = 0.02) => ({ le: [x, WY(x), d(LE(x))], chord: ch(x), t, twist: tw, m: mm });
  const wingSecs = [
    { le: [1.2, WY(1.2), d(LE(1.2))], chord: 16.2, t: 0.14, twist: 3.5, m: 0.02 },
    sec(3.2, 0.135, 3), sec(12, 0.12, 1.5), sec(21, 0.105, 0), sec(22.6, 0.1, -0.3), sec(29.6, 0.09, -1.5), sec(31.3, 0.088, -2, 0.015),
    { le: [31.55, WY(31.3) + 0.3, d(LE(31.3) + 0.55)], chord: 3.0, t: 0.09, twist: -1, m: 0.01 },
    { le: [32.2, WY(31.3) + 2.05, d(LE(31.3) + 2.6)], chord: 1.15, t: 0.09, twist: 0, m: 0.0 },
  ];
  const wingMat = paint(wingTexture({ walkway: true, color: '#d3d7dd', lower: '#c6cad0', ribs: 12 }), { clearcoat: 0.3 });
  const wlMat = paintColor(liv.tail);
  const wing = buildWing({
    sections: wingSecs, n: 18, breaks: [6], runMats: { 6: wlMat },
    surfaces: [{ from: 1, to: 2, c0: 0.74, kind: 'flap' }, { from: 2, to: 3, c0: 0.74, kind: 'flap' }, { from: 4, to: 5, c0: 0.78, kind: 'aileron' }],
    spoilers: [{ from: 1, to: 2, c0: 0.6, c1: 0.735, n: 2 }, { from: 2, to: 3, c0: 0.58, c1: 0.735, n: 4 }],
  }, wingMat, { surface: wingMat, spoiler: wingMat }, 'wing');
  g.add(wing.group);
  // flap-track fairings
  for (const x of [6.5, 10.0, 15.0, 18.5, 24.5, 27.5]) for (const s of [1, -1]) {
    const le = d(LE(x)), c = ch(x), y = WY(x) - 0.12;
    const f = new Loft([{ z: le + c * 0.45, T: y + 0.05, B: y - 0.05, W: 0 }, { z: le + c * 0.58, T: y + 0.04, B: y - 0.42, W: 0.22 }, { z: le + c * 0.92, T: y + 0.03, B: y - 0.55, W: 0.26 }, { z: le + c * 1.14, T: y, B: y - 0.42, W: 0.22 }, { z: le + c * 1.24, T: y - 0.06, B: y - 0.24, W: 0 }].map(q => ({ ...q, cx: x * s })));
    g.add(mesh(f.geometry({ nA: 12, nZ: 10 }), wingMat, 'wing'));
  }

  // ---------------------------------------------------------------- tail
  const hs = buildWing({
    sections: [{ le: [0.6, 1.18, d(59.3)], chord: 8.9, t: 0.1 }, { le: [2.2, 1.38, d(60.5)], chord: 8.2, t: 0.1 }, { le: [11.1, 2.48, d(67.2)], chord: 2.7, t: 0.09 }],
    n: 14, surfaces: [{ from: 1, to: 2, c0: 0.7, kind: 'elevator' }],
  }, wingMat, wingMat, 'tail');
  g.add(hs.group);
  const finMat = paint(finTexture(liv, { logoV: 0.5, logoSize: 0.33, aspect: 1.25 }));
  const fin = buildWing({
    sections: [
      { le: [0, 2.9, d(52.2)], chord: 15.5, t: 0.07, chordDir: [0, -0.04, 1] },
      { le: [0, 3.6, d(55.4)], chord: 12.0, t: 0.09 },
      { le: [0, 4.3, d(56.4)], chord: 11.0, t: 0.1 },
      { le: [0, 14.2, d(66.4)], chord: 3.5, t: 0.1 },
    ], n: 14, mirror: false, breaks: [2], runMats: { 0: paintColor(liv.tail) }, surfaces: [{ from: 2, to: 3, c0: 0.7, kind: 'rudder' }],
  }, finMat, finMat, 'tail');
  g.add(fin.group);

  // ---------------------------------------------------------------- engines
  const engMats = { ...m, paint: paintColor(liv.id === 'night' ? '#3a4256' : '#eef0f3'), coreCowl: paintColor('#b4b9c0', { metalness: 0.35, roughness: 0.45 }), spinner: paintColor('#2e3238', { metalness: 0.5 }) };
  const fans = [], spheres = [...loftSpheres(fus, 'fus', 2.4, 0.92)];
  for (const [x, cy, cz] of [[11.9, -3.05, 31.0], [21.0, -1.95, 38.7]]) for (const s of [1, -1]) {
    const e = turbofan(1.4, 5.6, engMats, { blades: 26, coreR: 0.52, coreL: 2.6, plugL: 1.5 });
    e.group.position.set(x * s, cy, d(cz)); g.add(e.group); fans.push(e.fan);
    e.spheres.forEach(sp => spheres.push({ ...sp, c: sp.c.clone().add(e.group.position) }));
    const wy = WY(x), le = LE(x);
    const py = wingLoft([{ le: [x * s, cy + 1.05, d(cz - 2.0)], chord: le - cz + 2.0 + ch(x) * 0.55 + 1.2, t: 0.075, chordDir: [0, 0.06, 1] }, { le: [x * s, wy - 0.2, d(le - 0.4)], chord: ch(x) * 0.62, t: 0.08 }], { n: 10, capTip: false });
    g.add(mesh(py.geo, engMats.paint, 'pylon'));
  }
  for (const f of wing.frames) { if (f.le.y > 0.6) continue; const c = f.le.clone().addScaledVector(f.ch, f.chord * 0.4); spheres.push({ c, r: f.chord * 0.14, part: 'wing' }, { c: c.clone().setX(-c.x), r: f.chord * 0.14, part: 'wing' }); }

  // ---------------------------------------------------------------- gear: twin nose, 2 wing + 2 body 4-wheel bogies
  const gm = { ...m, paintPlain: paintColor(liv.body) }, tyre = { r: 0.62, w: 0.43, spread: 0.94, base: 1.47 };
  const legs = [], doors = [];
  const ax = -GEAR_H + tyre.r;
  legs.push(gearLeg(V(0, -2.9, d(9.0)), -2.9 - ax, { type: 'twin', r: 0.62, w: 0.43, spread: 0.75 }, gm, { strutR: 0.16, retract: { axis: V(1, 0, 0), dir: V(0, 0, -1), angle: 1.6 } }));
  for (const s of [1, -1]) {
    legs.push(gearLeg(V(5.5 * s, -2.75, d(32.6)), GEAR_H - tyre.r - 2.75, { type: 'bogie4', ...tyre }, gm, { strutR: 0.22, retract: { axis: V(0, 0, 1), dir: V(-s, 0, 0), angle: 1.57 } }));
    legs.push(gearLeg(V(1.95 * s, -2.5, d(35.4)), GEAR_H - tyre.r - 2.5, { type: 'bogie4', ...tyre }, gm, { strutR: 0.22, retract: { axis: V(1, 0, 0), dir: V(0, 0, -1), angle: 1.57 } }));
  }
  legs.forEach(l => g.add(l.pivot));
  for (const s of [1, -1]) {
    const dr = bayDoor(V(0.55 * s, -3.38, d(7.3)), V(0, 0, 1), 2.6, 0.55, gm.paintPlain, -s * 1.4, { u: V(0, 0, 1), v: V(-s, 0, 0) }); dr.pivot.children[0].geometry.translate(-s * 0.27, 0, 1.3); g.add(dr.pivot); doors.push(dr);
    const bd = bayDoor(V(0.35 * s, -3.42, d(33.3)), V(0, 0, 1), 3.2, 1.2, gm.paintPlain, -s * 1.45, { u: V(0, 0, 1), v: V(s, 0, 0) }); bd.pivot.children[0].geometry.translate(s * 0.6, 0, 1.6); g.add(bd.pivot); doors.push(bd);
  }

  // ---------------------------------------------------------------- lights
  const tipR = V(31.4, WY(31.3) + 0.12, d(LE(31.3) + 0.35)), tipL = tipR.clone().setX(-tipR.x);
  const lights = {
    navR: navLight(m.navR, tipL, 0.12), navG: navLight(m.navG, tipR, 0.12), tail: navLight(m.navW, V(0, 1.66, d(70.62)), 0.1),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.5)), 0.1), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.5)), 0.1),
    beaconT: navLight(m.beacon, V(0, 5.0, d(19)), 0.16), beaconB: navLight(m.beacon, V(0, -3.95, d(33)), 0.16),
  };
  Object.values(lights).forEach(l => g.add(l));
  return finishCraft(g, { legs, doors, fans, surfaces: [...wing.surfaces, ...hs.surfaces, ...fin.surfaces], lights, spheres, gearH: GEAR_H, cockpit: V(-0.55, 3.95, d(6.1)) });
}
