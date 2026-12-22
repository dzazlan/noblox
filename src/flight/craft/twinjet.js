// Island Twinjet – an original narrow-body twin modelled on real A320-class proportions:
// 37.6 m long, 35.8 m span (with blended sharklets), 3.95 m wide fuselage, 12.6 m wheelbase, 7.6 m track,
// CFM-class engines (2.1 m nacelles) under a 25°-swept wing with a trailing-edge kink.
import * as THREE from 'three';
import { V, Loft, skinQuad, skinRound, loftSpheres } from './geom.js';
import { mesh, merge, buildWing, turbofan, gearLeg, bayDoor, navLight } from './parts.js';
import { finishCraft } from './finish.js';
import { wingLoft } from './geom.js';
import { baseMats, paint, paintColor, Painter, wingTexture, finTexture, airlineOf } from './look.js';

const ZN = -18.8;                       // nose station (forward is -Z)
const d = x => ZN + x;                 // metres from the nose → z

export const GEAR_H = 3.65;            // fuselage centre-line height above the ground with the gear down

export function buildTwinjet(ac, liv) {
  const m = { ...baseMats() };
  const g = new THREE.Group();
  const al = airlineOf(liv);

  // ---------------------------------------------------------------- fuselage
  const S = (x, T, B, W, o = {}) => ({ z: d(x), T, B, W, ...o });
  const fus = new Loft([
    S(0, -0.3, -0.4, 0), S(0.25, 0.05, -0.78, 0.5), S(0.6, 0.28, -1.08, 0.82), S(1.1, 0.55, -1.36, 1.12), S(1.8, 0.9, -1.6, 1.4),
    S(2.6, 1.25, -1.8, 1.62), S(3.5, 1.6, -1.94, 1.8), S(4.5, 1.88, -2.03, 1.92), S(5.6, 2.03, -2.07, 1.97), S(6.8, 2.07, -2.07, 1.975),
    S(25.6, 2.07, -2.07, 1.975), S(27.4, 2.06, -1.86, 1.94), S(29.4, 2.0, -1.28, 1.73), S(31.4, 1.9, -0.6, 1.4),
    S(33.4, 1.76, 0.1, 0.98), S(35.4, 1.56, 0.72, 0.5), S(36.9, 1.36, 1.04, 0.17), S(37.57, 1.24, 1.16, 0),
  ]);
  // angle (from the top, right side) where the skin is at height y
  const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
  const A = (p) => Math.PI - p;          // right-side angle from φ

  // ---------------------------------------------------------------- livery
  const P = new Painter(fus, 2048, 512), X = P.x;
  X.fillStyle = liv.body; X.fillRect(0, 0, P.W, P.H);
  P.belly(A(phi(15, -0.95)), al.belly);
  P.band(d(5.2), d(33), A(phi(15, -0.35)), A(phi(15, -0.22)), liv.stripe);   // cheatline under the windows
  P.band(d(8), d(33), A(phi(15, -0.62)), A(phi(15, -0.56)), liv.tail);
  // tail sweep: the aft fuselage under the fin in the tail colour
  X.fillStyle = liv.tail;
  for (const s of [1, -1]) {
    X.beginPath();
    for (let i = 0; i <= 20; i++) { const x = 27.5 + i * 0.5, y = 2.4 - Math.pow(i / 20, 0.8) * 2.0, a = s > 0 ? A(phi(x, Math.min(1.98, y))) : Math.PI * 2 - A(phi(x, Math.min(1.98, y))); const px = P.px(d(x)), py = P.py(a); i ? X.lineTo(px, py) : X.moveTo(px, py); }
    X.lineTo(P.px(d(37.6)), P.py(Math.PI)); X.lineTo(P.px(d(27.5)), P.py(Math.PI)); X.closePath(); X.fill();
  }
  P.panelLines([2.9, 6.9, 9.6, 12.9, 17.1, 20.2, 23.4, 26.5, 29.0, 32.0].map(d));
  // doors (L1/R1, L4/R4), over-wing exits, cargo doors, avionics hatch
  for (const x of [6.0, 29.6]) P.outline2(d(x), A(phi(x, -0.18)), 0.82, 1.85, { handle: true, port: true, lw: 2.5 });
  for (const x of [15.35, 16.15]) P.outline2(d(x), A(phi(x, 0.3)), 0.52, 0.98, { r: 0.25, color: 'rgba(200,40,40,0.55)' });
  for (const x of [9.6, 24.2]) P.outline(d(x), A(phi(x, -1.45)), 1.8, 1.22, { r: 0.1 });
  P.outline(d(3.6), 0.25, 0.7, 0.6, { r: 0.1 });
  // titles, logo and registration
  P.text(al.name, d(12.2), A(phi(12, 1.18)), 0.62, 1, al.font, liv.id === 'night' ? '#ffd23f' : liv.tail);
  P.text(al.name, d(12.2), A(phi(12, 1.18)), 0.62, -1, al.font, liv.id === 'night' ? '#ffd23f' : liv.tail);
  for (const s of [1, -1]) P.text('8Q-' + liv.id.slice(0, 3).toUpperCase(), d(31.5), A(phi(31.5, 0.85)), 0.32, s, '700', '#30343c');
  // cockpit: black frame behind the glass
  const panes = cockpitPanes(phi);
  X.fillStyle = '#16191e';
  for (const side of [1, -1]) for (const pn of panes) {
    X.beginPath(); pn.forEach(([x, f], i) => { const a = side > 0 ? A(f) : Math.PI + f; const px = P.px(d(x)), py = P.py(a); i ? X.lineTo(px, py) : X.moveTo(px, py); });
    X.closePath(); X.lineWidth = 9; X.strokeStyle = '#16191e'; X.stroke(); X.fill();
  }
  // window surrounds
  const wins = windowStations();
  X.fillStyle = 'rgba(120,128,140,0.55)';
  for (const x of wins) for (const side of [1, -1]) { const a = side > 0 ? A(phi(x, 0.42)) : Math.PI * 2 - A(phi(x, 0.42)); X.beginPath(); X.roundRect(P.px(d(x - 0.15)), P.py(a + 0.11), P.px(d(x + 0.15)) - P.px(d(x - 0.15)), P.py(a - 0.11) - P.py(a + 0.11), 6); X.fill(); }
  const bodyMat = paint(P.texture());
  g.add(mesh(fus.geometry({ nA: 64, nZ: 120 }), bodyMat, 'fus'));

  // glass: cockpit panes and cabin windows (reflective)
  const glassGeos = [];
  for (const pn of panes) for (const side of [1, -1]) {
    const c = pn.map(([x, f]) => [d(x), side > 0 ? A(f) : Math.PI + f]);
    glassGeos.push(skinQuad(fus, side > 0 ? c : [c[1], c[0], c[3], c[2]], 0.012, 5, 5));
  }
  for (const x of wins) for (const side of [1, -1]) { const a = A(phi(x, 0.42)); glassGeos.push(skinRound(fus, d(x), side > 0 ? a : Math.PI * 2 - a, 0.115, 0.155 / 2.07, 0.008, 3, 16)); }
  const glass = mesh(merge(glassGeos), m.glass, 'fus', false); glass.userData.noAO = true; g.add(glass);

  // ---------------------------------------------------------------- belly fairing (wing-to-body)
  const fair = new Loft([
    { z: d(10.6), T: -0.7, B: -1.96, W: 1.25, nb: 2.6 }, { z: d(12.4), T: -0.7, B: -2.15, W: 1.95, nb: 2.8 }, { z: d(14.6), T: -0.7, B: -2.24, W: 2.25, nb: 3 },
    { z: d(19.2), T: -0.7, B: -2.25, W: 2.3, nb: 3 }, { z: d(21.8), T: -0.7, B: -2.14, W: 2.05, nb: 2.8 }, { z: d(23.8), T: -0.7, B: -1.96, W: 1.3, nb: 2.6 },
  ]);
  g.add(mesh(fair.geometry({ nA: 48, nZ: 40 }), paintColor(al.belly), 'fus'));

  // ---------------------------------------------------------------- wing (with flaps, spoilers, ailerons, sharklets)
  const wl = (x) => 13.3 + (x - 1.6) * 0.52, wo = (x) => wl(6.3) + (x - 6.3) * 0.466;
  const wy = x => -1.205 + (x - 1.6) * 0.089;
  const wingSecs = [
    { le: [0.3, wy(0.3), d(wl(0.3))], chord: 7.4, t: 0.155, twist: 3.5, m: 0.02 },
    { le: [1.6, wy(1.6), d(wl(1.6))], chord: 6.7, t: 0.15, twist: 3.0, m: 0.02 },
    { le: [6.3, wy(6.3), d(wl(6.3))], chord: 4.1, t: 0.13, twist: 1.5, m: 0.02 },
    { le: [11.6, wy(11.6), d(wo(11.6))], chord: 2.88, t: 0.115, twist: 0, m: 0.02 },
    { le: [16.3, wy(16.3), d(wo(16.3))], chord: 1.81, t: 0.108, twist: -1, m: 0.02 },
    { le: [17.2, wy(17.2), d(wo(17.2))], chord: 1.6, t: 0.105, twist: -1.5, m: 0.015 },
    { le: [17.62, wy(17.2) + 0.2, d(wo(17.2) + 0.28)], chord: 1.36, t: 0.1, twist: -1, m: 0.01 },
    { le: [17.84, wy(17.2) + 0.65, d(wo(17.2) + 0.58)], chord: 1.1, t: 0.095, twist: 0, m: 0.01 },
    { le: [17.9, wy(17.2) + 1.25, d(wo(17.2) + 0.95)], chord: 0.9, t: 0.09, twist: 0, m: 0.01 },
    { le: [17.92, wy(17.2) + 2.35, d(wo(17.2) + 1.75)], chord: 0.52, t: 0.09, twist: 0, m: 0.0 },
  ];
  const wingMat = paint(wingTexture({ walkway: true, color: '#d6dade', lower: '#c9cdd3' }), { clearcoat: 0.3 });
  const sharkMat = paintColor(liv.tail);
  const wing = buildWing({
    sections: wingSecs, n: 18, breaks: [5], subs: { 5: 3 }, runMats: { 5: sharkMat },
    surfaces: [{ from: 1, to: 2, c0: 0.72, kind: 'flap' }, { from: 2, to: 3, c0: 0.72, kind: 'flap' }, { from: 3, to: 4, c0: 0.76, kind: 'aileron' }],
    spoilers: [{ from: 1, to: 2, c0: 0.58, c1: 0.715, n: 1 }, { from: 2, to: 3, c0: 0.56, c1: 0.715, n: 4 }],
  }, wingMat, { surface: wingMat, spoiler: wingMat }, 'wing');
  g.add(wing.group);

  // ---------------------------------------------------------------- tailplane & fin
  const hs = buildWing({
    sections: [
      { le: [0.3, 0.72, d(31.4)], chord: 4.0, t: 0.1 },
      { le: [1.25, 0.82, d(31.99)], chord: 3.65, t: 0.1 },
      { le: [6.2, 1.34, d(35.06)], chord: 1.35, t: 0.09 },
    ], n: 14, surfaces: [{ from: 1, to: 2, c0: 0.7, kind: 'elevator' }],
  }, wingMat, wingMat, 'tail');
  g.add(hs.group);
  const finMat = paint(finTexture(liv, { logoV: 0.5, logoSize: 0.32, aspect: 1.35 }));
  const fin = buildWing({
    sections: [
      { le: [0, 1.55, d(28.9)], chord: 7.4, t: 0.075, chordDir: [0, -0.05, 1] },
      { le: [0, 2.12, d(30.55)], chord: 5.75, t: 0.09 },
      { le: [0, 2.6, d(31.3)], chord: 5.2, t: 0.1 },
      { le: [0, 8.0, d(34.95)], chord: 1.95, t: 0.1 },
    ], n: 14, mirror: false, breaks: [2], runMats: { 0: paintColor(liv.tail) }, surfaces: [{ from: 2, to: 3, c0: 0.68, kind: 'rudder' }],
  }, finMat, finMat, 'tail');
  g.add(fin.group);

  // ---------------------------------------------------------------- engines + pylons
  const engMats = { ...m, paint: paintColor(liv.id === 'night' ? '#3a4256' : '#eef0f3'), coreCowl: paintColor('#b9bec5', { metalness: 0.35, roughness: 0.45 }), spinner: paintColor('#30343a', { metalness: 0.5 }) };
  const fans = [], spheres = [...loftSpheres(fus, 'fus', 1.6, 0.92)];
  for (const s of [1, -1]) {
    const e = turbofan(1.06, 4.3, engMats, { blades: 24, coreR: 0.55, coreL: 1.7, plugL: 1.0 });
    e.group.position.set(5.75 * s, -2.12, d(14.9)); g.add(e.group); fans.push(e.fan);
    e.spheres.forEach(sp => spheres.push({ ...sp, c: sp.c.clone().add(e.group.position) }));
    const py = wingLoft([
      { le: [5.75 * s, -1.3, d(13.2)], chord: 6.6, t: 0.085, chordDir: [0, 0.07, 1] },
      { le: [5.75 * s, -0.86, d(14.9)], chord: 5.2, t: 0.09 },
    ], { n: 10, capTip: false });
    g.add(mesh(py.geo, engMats.paint, 'pylon'));
  }
  // wing spheres (for AO on the nacelles, flap tracks, fuselage beside the root)
  for (const f of wing.frames) { if (f.le.y > 0.3) continue; const c = f.le.clone().addScaledVector(f.ch, f.chord * 0.4); spheres.push({ c, r: f.chord * 0.16, part: 'wing' }, { c: c.clone().setX(-c.x), r: f.chord * 0.16, part: 'wing' }); }

  // flap-track fairings (canoes) under the wing
  for (const x of [4.0, 8.4, 11.0]) for (const s of [1, -1]) {
    const le = d(x < 6.3 ? wl(x) : wo(x)), ch = x < 6.3 ? 6.7 - (x - 1.6) / 4.7 * 2.6 : 4.1 - (x - 6.3) / 10.9 * 2.5, y = wy(x) - 0.08;
    const c = new Loft([{ z: le + ch * 0.42, T: y + 0.04, B: y - 0.04, W: 0 }, { z: le + ch * 0.55, T: y + 0.03, B: y - 0.26, W: 0.15 }, { z: le + ch * 0.9, T: y + 0.02, B: y - 0.36, W: 0.18 }, { z: le + ch * 1.12, T: y, B: y - 0.28, W: 0.15 }, { z: le + ch * 1.22, T: y - 0.04, B: y - 0.16, W: 0 }].map(q => ({ ...q, cx: x * s })));
    g.add(mesh(c.geometry({ nA: 12, nZ: 10 }), wingMat, 'wing'));
  }

  // ---------------------------------------------------------------- landing gear (A320 layout: twin nose, twin mains)
  const gm = { ...m, paintPlain: paintColor(liv.body) };
  const nose = gearLeg(V(0, -1.72, d(5.25)), 1.55, { type: 'twin', r: 0.38, w: 0.23, spread: 0.46 }, gm, { strutR: 0.1, retract: { axis: V(1, 0, 0), dir: V(0, 0, -1), angle: 1.62 } });
  g.add(nose.pivot);
  const mains = [];
  for (const s of [1, -1]) {
    const mg = gearLeg(V(3.3 * s, -1.72, d(17.95)), 1.345, { type: 'twin', r: 0.585, w: 0.42, spread: 0.86 }, gm,
      { strutR: 0.15, retract: { axis: V(0, 0, 1), dir: V(-s, 0, 0), angle: 1.58 }, legDoor: { w: 1.0, h: 1.25, x: 0.16 * s, mat: gm.paintPlain, rot: 0 } });
    g.add(mg.pivot); mains.push(mg);
  }
  // nose-gear bay doors (open when the gear is down)
  const doors = [];
  for (const s of [1, -1]) {
    const dr = bayDoor(V(0.42 * s, -1.98, d(3.9)), V(0, 0, 1), 1.5, 0.4, gm.paintPlain, -s * 1.35, { u: V(0, 0, 1), v: V(-s, 0, 0), offset: [0, 0, 0] });
    dr.pivot.children[0].geometry.translate(-s * 0.2, 0, 0.75);
    g.add(dr.pivot); doors.push(dr);
  }
  const legs = [nose, ...mains];

  // ---------------------------------------------------------------- lights
  const tipR = V(17.25, wy(17.2) + 0.1, d(wo(17.2) + 0.25)), tipL = tipR.clone().setX(-tipR.x);
  const lights = {
    navR: navLight(m.navR, tipL, 0.09), navG: navLight(m.navG, tipR, 0.09), tail: navLight(m.navW, V(0, 1.2, d(37.55)), 0.08),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.3)), 0.07), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.3)), 0.07),
    beaconT: navLight(m.beacon, V(0, 2.1, d(16.5)), 0.12), beaconB: navLight(m.beacon, V(0, -2.27, d(18)), 0.12),
  };
  Object.values(lights).forEach(l => g.add(l));

  return finishCraft(g, { legs, doors, fans, surfaces: [...wing.surfaces, ...hs.surfaces, ...fin.surfaces], lights, spheres, gearH: GEAR_H, cockpit: V(-0.52, 0.95, d(3.35)) });
}

/** A320-style cockpit glass: [x from nose, φ from top] corners per pane (right side). */
function cockpitPanes(phi) {
  // windscreen (2), direct-vision side window, rear side window – the A320-family layout
  return [
    [[1.98, 0.04], [2.3, phi(2.3, 0.62)], [2.98, phi(2.98, 1.28)], [2.86, 0.04]],
    [[2.36, phi(2.36, 0.6)], [3.18, phi(3.18, 0.5)], [3.36, phi(3.36, 1.32)], [3.04, phi(3.04, 1.3)]],
    [[3.27, phi(3.27, 0.5)], [4.12, phi(4.12, 0.52)], [4.16, phi(4.16, 1.2)], [3.46, phi(3.46, 1.33)]],
  ];
}
function windowStations() {
  const out = [];
  for (let x = 7.4; x <= 27.6; x += 0.535) { if (x > 15.0 && x < 16.6) continue; out.push(x); }
  return out;
}

