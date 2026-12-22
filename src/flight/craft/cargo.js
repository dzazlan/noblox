// Cargo Lifter – an original four-turboprop military-style transport modelled on real C-130-class proportions:
// 29.8 m long, 40.4 m high wing, 4.3 m wide boxy hold, upswept tail with a loading ramp, four long nacelles
// with 4.1 m four-blade propellers, "greenhouse" cockpit, side sponsons with tandem main wheels that retract
// straight up, twin nose wheels.
import * as THREE from 'three';
import { V, Loft, skinQuad, skinRound, loftSpheres, wingLoft } from './geom.js';
import { mesh, merge, buildWing, propeller, gearLeg, bayDoor, navLight } from './parts.js';
import { finishCraft } from './finish.js';
import { baseMats, paint, paintColor, Painter, wingTexture, finTexture, airlineOf } from './look.js';

const ZN = -14.9, d = x => ZN + x;
export const GEAR_H = 3.15;

export function buildCargo(ac, liv) {
  const m = { ...baseMats() }, g = new THREE.Group(), al = airlineOf(liv);
  const S = (x, T, B, W, nt = 2, nb = 2) => ({ z: d(x), T, B, W, nt, nb });
  const fus = new Loft([
    S(0, -0.18, -0.42, 0), S(0.35, 0.3, -0.92, 0.72), S(0.95, 0.78, -1.34, 1.12), S(1.8, 1.25, -1.74, 1.5, 2.1, 2.2), S(2.8, 1.86, -2.04, 1.84, 2.2, 2.4),
    S(3.9, 2.24, -2.24, 2.05, 2.4, 2.8), S(5.2, 2.35, -2.3, 2.15, 2.5, 3.2), S(17.0, 2.35, -2.3, 2.15, 2.5, 3.2), S(18.6, 2.35, -2.16, 2.15, 2.5, 3.1),
    S(20.6, 2.31, -1.42, 2.05, 2.5, 2.9), S(22.6, 2.25, -0.55, 1.86, 2.4, 2.6), S(24.6, 2.14, 0.28, 1.5, 2.3, 2.4), S(26.6, 1.98, 0.96, 1.04, 2.2, 2.2),
    S(28.4, 1.78, 1.38, 0.5), S(29.8, 1.6, 1.54, 0),
  ]);
  const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
  const A = p => Math.PI - p;

  // ---------------------------------------------------------------- livery
  const P = new Painter(fus, 2048, 512), X = P.x;
  X.fillStyle = liv.body; X.fillRect(0, 0, P.W, P.H);
  P.belly(A(phi(10, -1.2)), al.belly);
  P.band(d(4.6), d(27), A(phi(10, -0.35)), A(phi(10, -0.1)), liv.stripe);
  P.band(d(4.6), d(27), A(phi(10, -0.62)), A(phi(10, -0.52)), liv.tail);
  P.panelLines([1.6, 4.6, 7.2, 9.8, 12.4, 15.0, 17.6, 20.2, 22.8, 25.4].map(d));
  P.outline(d(3.4), 2 * Math.PI - A(phi(3.4, -0.9)), 0.8, 1.6, { handle: true, port: true });      // crew door (left)
  P.outline2(d(17.6), A(phi(17.6, -0.75)), 0.9, 1.85, { handle: true, port: true });              // paratroop doors
  for (const x of [5.6, 7.0, 18.6]) for (const s of [1, -1]) { const a0 = A(phi(x, 0.6)), a = s > 0 ? a0 : Math.PI * 2 - a0; X.fillStyle = 'rgba(120,128,140,0.55)'; X.beginPath(); X.arc(P.px(d(x)), P.py(a), 9, 0, Math.PI * 2); X.fill(); }
  X.strokeStyle = 'rgba(20,24,30,0.45)'; X.lineWidth = 2.5;                                            // loading ramp outline
  X.strokeRect(P.px(d(19.2)), P.py(Math.PI * 2 - 0.55) , P.px(d(27.2)) - P.px(d(19.2)), P.py(0.55) - P.py(Math.PI * 2 - 0.55));
  for (const s of [1, -1]) {
    P.text(al.name.replace(/ (AIR|AIRWAYS|WINGS|EXPRESS|ISLANDS)$/, '') + ' CARGO', d(13.4), A(phi(13.4, 0.36)), 0.6, s, al.font, liv.id === 'night' ? '#ffd23f' : liv.tail);
    P.text('8Q-' + liv.id.slice(0, 3).toUpperCase() + 'C', d(24.5), A(phi(24.5, 1.35)), 0.38, s, '700', '#30343c');
  }
  // greenhouse cockpit: windscreen ×2, side ×2, eyebrows, chin windows
  const panes = [
    [[1.62, 0.05], [1.82, phi(1.82, 0.55)], [2.42, phi(2.42, 1.4)], [2.3, 0.05]],
    [[1.86, phi(1.86, 0.52)], [2.55, phi(2.55, 0.46)], [2.75, phi(2.75, 1.45)], [2.46, phi(2.46, 1.42)]],
    [[2.6, phi(2.6, 0.45)], [3.25, phi(3.25, 0.45)], [3.32, phi(3.32, 1.42)], [2.8, phi(2.8, 1.48)]],
    [[2.42, 0.06], [2.55, 0.42], [3.05, 0.4], [3.0, 0.06]],                                                     // eyebrow
  ];
  X.fillStyle = '#16191e'; X.strokeStyle = '#16191e'; X.lineWidth = 8;
  for (const side of [1, -1]) for (const pn of panes) { X.beginPath(); pn.forEach(([x, f], i) => { const a = side > 0 ? A(f) : Math.PI + f; i ? X.lineTo(P.px(d(x)), P.py(a)) : X.moveTo(P.px(d(x)), P.py(a)); }); X.closePath(); X.stroke(); X.fill(); }
  g.add(mesh(fus.geometry({ nA: 64, nZ: 110 }), paint(P.texture()), 'fus'));
  const glassGeos = [];
  for (const pn of panes) for (const side of [1, -1]) { const c = pn.map(([x, f]) => [d(x), side > 0 ? A(f) : Math.PI + f]); glassGeos.push(skinQuad(fus, side > 0 ? c : [c[1], c[0], c[3], c[2]], 0.012, 4, 4)); }
  for (const x of [5.6, 7.0, 18.6]) for (const s of [1, -1]) { const a = A(phi(x, 0.6)); glassGeos.push(skinRound(fus, d(x), s > 0 ? a : Math.PI * 2 - a, 0.17, 0.17 / 2.3, 0.01, 2, 16)); }
  const glass = mesh(merge(glassGeos), m.glass, 'fus', false); glass.userData.noAO = true; g.add(glass);

  // ---------------------------------------------------------------- sponsons (main-gear fairings) and wing-root fairing on top
  const plainBody = paintColor(liv.body), bellyMat = paintColor(al.belly);
  for (const s of [1, -1]) {
    const sp = new Loft([{ z: d(9.2), T: -0.9, B: -1.9, W: 0, cx: 1.9 * s }, { z: d(10.2), T: -0.55, B: -2.2, W: 0.48, cx: 1.95 * s, nb: 2.6 }, { z: d(15.5), T: -0.5, B: -2.25, W: 0.56, cx: 1.98 * s, nb: 2.8 },
      { z: d(17.2), T: -0.6, B: -2.15, W: 0.48, cx: 1.95 * s, nb: 2.6 }, { z: d(18.6), T: -1.0, B: -1.9, W: 0, cx: 1.9 * s }]);
    g.add(mesh(sp.geometry({ nA: 32, nZ: 30 }), bellyMat, 'fus'));
  }
  const topFair = new Loft([{ z: d(9.6), T: 2.3, B: 1.6, W: 0 }, { z: d(10.6), T: 2.72, B: 1.6, W: 0.9, nt: 2.6 }, { z: d(14.2), T: 2.95, B: 1.6, W: 1.0, nt: 2.6 }, { z: d(16.8), T: 2.78, B: 1.6, W: 0.85, nt: 2.4 }, { z: d(18.8), T: 2.35, B: 1.6, W: 0 }]);
  g.add(mesh(topFair.geometry({ nA: 32, nZ: 30 }), plainBody, 'fus'));

  // ---------------------------------------------------------------- wing (high, nearly straight, tapered)
  const LE = x => 11.0 + x * 0.05, CH = x => 4.9 - x / 20.2 * 2.2, WY = x => 2.62 + Math.max(0, x - 2.2) * 0.03, T = x => 0.17 - x / 20.2 * 0.05;
  const ws = x => ({ le: [x, WY(x), d(LE(x))], chord: CH(x), t: T(x), twist: 2 - x / 20.2 * 3, m: 0.025 });
  const wingSecs = [ws(0.3), ws(2.2), ws(7.4), ws(12.3), ws(19.0), { ...ws(20.2), chord: CH(20.2) * 0.92 }];
  const wingMat = paint(wingTexture({ color: liv.id === 'night' ? '#2f364a' : '#d8dce1', lower: liv.id === 'night' ? '#272d3d' : '#cbcfd5', ribs: 10 }), { clearcoat: 0.25 });
  const wing = buildWing({ sections: wingSecs, n: 18,
    surfaces: [{ from: 1, to: 2, c0: 0.7, kind: 'flap' }, { from: 2, to: 3, c0: 0.7, kind: 'flap' }, { from: 3, to: 4, c0: 0.72, kind: 'aileron' }] }, wingMat, wingMat, 'wing');
  g.add(wing.group);

  // ---------------------------------------------------------------- tail
  const hs = buildWing({ sections: [{ le: [0.3, 2.0, d(25.0)], chord: 4.1, t: 0.11 }, { le: [1.4, 2.02, d(25.1)], chord: 3.95, t: 0.11 }, { le: [8.0, 2.12, d(25.9)], chord: 2.0, t: 0.1 }],
    n: 14, surfaces: [{ from: 1, to: 2, c0: 0.68, kind: 'elevator' }] }, wingMat, wingMat, 'tail');
  g.add(hs.group);
  const finMat = paint(finTexture(liv, { logoV: 0.55, logoSize: 0.3, aspect: 1.2 }));
  const fin = buildWing({ sections: [
    { le: [0, 1.9, d(19.4)], chord: 9.4, t: 0.07, chordDir: [0, -0.03, 1] }, { le: [0, 2.35, d(21.8)], chord: 7.0, t: 0.1 },
    { le: [0, 2.8, d(22.5)], chord: 6.3, t: 0.12 }, { le: [0, 8.45, d(25.4)], chord: 3.1, t: 0.11 }],
    n: 14, mirror: false, breaks: [2], runMats: { 0: paintColor(liv.tail) }, surfaces: [{ from: 2, to: 3, c0: 0.66, kind: 'rudder' }] }, finMat, finMat, 'tail');
  g.add(fin.group);

  // ---------------------------------------------------------------- nacelles + propellers
  const props = [], spheres = [...loftSpheres(fus, 'fus', 1.4, 0.92)];
  const nacMat = paintColor(liv.body), propMats = { ...m, blade: paintColor('#24272c', { metalness: 0.3, roughness: 0.5 }), spinner: paintColor(liv.tail) };
  for (const x of [4.9, 9.75]) for (const s of [1, -1]) {
    const a = WY(x) - 0.55, cx = x * s;
    const nac = new Loft([
      { z: d(7.95), T: a + 0.46, B: a - 0.5, W: 0.48, cx, nt: 2.2, nb: 2.4 }, { z: d(8.9), T: a + 0.6, B: a - 0.86, W: 0.6, cx, nt: 2.2, nb: 2.6 },
      { z: d(10.8), T: a + 0.78, B: a - 1.0, W: 0.64, cx, nt: 2.3, nb: 2.6 }, { z: d(13.6), T: a + 0.74, B: a - 0.9, W: 0.58, cx, nb: 2.4 },
      { z: d(15.8), T: a + 0.58, B: a - 0.42, W: 0.36, cx }, { z: d(16.9), T: a + 0.5, B: a + 0.12, W: 0, cx },
    ]);
    g.add(mesh(nac.geometry({ nA: 36, nZ: 40 }), nacMat, 'eng'));
    spheres.push(...loftSpheres(nac, 'eng', 1.0, 0.9));
    // oil-cooler / intake scoop under the spinner
    const sc = new Loft([{ z: d(7.85), T: a - 0.3, B: a - 0.72, W: 0.26, cx }, { z: d(8.6), T: a - 0.4, B: a - 0.95, W: 0.3, cx }, { z: d(9.6), T: a - 0.6, B: a - 0.98, W: 0.28, cx }, { z: d(10.4), T: a - 0.75, B: a - 0.95, W: 0, cx }]);
    const scm = mesh(sc.geometry({ nA: 20, nZ: 12 }), nacMat, 'eng'); g.add(scm);
    const scIn = mesh(sc.geometry({ nA: 20, nZ: 12 }), new THREE.MeshStandardMaterial({ color: '#1e2126', side: THREE.BackSide, vertexColors: true }), 'eng'); g.add(scIn);
    // exhaust stub on the outboard side
    const ex = new Loft([{ z: d(12.6), T: a + 0.15, B: a - 0.15, W: 0.15, cx: cx + 0.58 * s }, { z: d(13.4), T: a + 0.15, B: a - 0.15, W: 0.15, cx: cx + 0.64 * s }]);
    g.add(mesh(ex.geometry({ nA: 14, nZ: 4 }), m.exhaust, 'eng'));
    const p = propeller(2.05, 4, propMats, { spinnerR: 0.46, spinnerL: 1.05, chord: 0.5, pitchRoot: 0.8, pitchTip: 0.26, phase: 0.4 });
    p.position.set(cx, a, d(7.9)); g.add(p); props.push(p);
  }
  for (const f of wing.frames) { const c = f.le.clone().addScaledVector(f.ch, f.chord * 0.4); spheres.push({ c, r: f.chord * 0.17, part: 'wing' }, { c: c.clone().setX(-c.x), r: f.chord * 0.17, part: 'wing' }); }

  // ---------------------------------------------------------------- gear
  const gm = { ...m, paintPlain: plainBody }, legs = [], doors = [];
  legs.push(gearLeg(V(0, -1.6, d(4.1)), -1.6 + GEAR_H - 0.45, { type: 'twin', r: 0.45, w: 0.28, spread: 0.52 }, gm, { strutR: 0.11, retract: { axis: V(1, 0, 0), dir: V(0, 0, -1), angle: 1.55 } }));
  for (const s of [1, -1]) for (const z of [12.3, 14.0]) {
    legs.push(gearLeg(V(2.1 * s, -1.85, d(z)), GEAR_H - 0.6 - 1.85, { type: 'single', r: 0.6, w: 0.42 }, gm, { strutR: 0.13, links: false, slide: 0.95 }));
  }
  legs.forEach(l => g.add(l.pivot));
  for (const s of [1, -1]) { const dr = bayDoor(V(0.5 * s, -2.26, d(2.9)), V(0, 0, 1), 2.0, 0.48, plainBody, -s * 1.35, { u: V(0, 0, 1), v: V(-s, 0, 0) }); dr.pivot.children[0].geometry.translate(-s * 0.24, 0, 1.0); g.add(dr.pivot); doors.push(dr); }

  // ---------------------------------------------------------------- lights
  const tipR = V(20.25, WY(20.2) + 0.02, d(LE(20.2) + 0.4)), tipL = tipR.clone().setX(-tipR.x);
  const lights = { navR: navLight(m.navR, tipL, 0.1), navG: navLight(m.navG, tipR, 0.1), tail: navLight(m.navW, V(0, 1.58, d(29.78)), 0.08),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.4)), 0.08), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.4)), 0.08),
    beaconT: navLight(m.beacon, V(0, 3.0, d(15)), 0.12), beaconB: navLight(m.beacon, V(0, -2.32, d(8)), 0.12) };
  Object.values(lights).forEach(l => g.add(l));
  return finishCraft(g, { legs, doors, props, surfaces: [...wing.surfaces, ...hs.surfaces, ...fin.surfaces], lights, spheres, gearH: GEAR_H, cockpit: V(-0.55, 1.35, d(2.75)) });
}
