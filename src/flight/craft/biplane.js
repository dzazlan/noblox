// Loop Biplane – an original aerobatic biplane with Pitts S-2-class proportions: 5.7 m long, 6.1 m staggered top
// wing over a 5.8 m lower wing, N interplane struts and cabane struts with flying wires, round cowl, open cockpit with
// a little windscreen, spring-steel main gear with pants and a tail wheel (it sits tail-down on the ground).
import * as THREE from 'three';
import { V, Loft, loftSpheres, wingLoft, tube, revolve, skinQuad } from './geom.js';
import { mesh, merge, buildWing, propeller, wheel, navLight } from './parts.js';
import { finishCraft } from './finish.js';
import { baseMats, paint, paintColor, Painter, wingTexture, finTexture, airlineOf } from './look.js';

export const BIPLANE_GEAR_H = 1.22;
export function buildBiplane(ac, liv) {
  const m = { ...baseMats() }, g = new THREE.Group();
  const ZN = -2.6, d = x => ZN + x, GH = BIPLANE_GEAR_H;
  const S = (x, T, B, W, nt = 2.2, nb = 2.2) => ({ z: d(x), T, B, W, nt, nb });
  const fus = new Loft([
    S(0.0, 0.33, -0.37, 0.38), S(0.25, 0.42, -0.44, 0.44), S(0.8, 0.46, -0.46, 0.46, 2.4, 2.4), S(1.45, 0.44, -0.44, 0.43, 2.6, 2.6), S(2.0, 0.36, -0.4, 0.38, 3, 2.6),
    S(2.8, 0.32, -0.34, 0.33, 3, 2.6), S(3.6, 0.27, -0.24, 0.26, 2.8, 2.4), S(4.5, 0.2, -0.1, 0.16, 2.4, 2.2), S(5.4, 0.15, 0.0, 0.06), S(5.7, 0.12, 0.04, 0),
  ]);
  const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
  const A = p => Math.PI - p;
  // sunburst scheme: body colour with stripe-colour rays from the cowl, tail colour flash
  const P = new Painter(fus, 1024, 512), X = P.x;
  X.fillStyle = liv.body; X.fillRect(0, 0, P.W, P.H);
  X.fillStyle = liv.tail; X.fillRect(0, 0, P.px(d(0.9)), P.H);
  X.fillStyle = liv.stripe;
  // sunburst: rays fanning out from the cowl
  for (let i = -2; i <= 2; i++) for (const s of [1, -1]) {
    const a0 = s > 0 ? Math.PI / 2 : Math.PI * 1.5;
    X.beginPath(); X.moveTo(P.px(d(0.9)), P.py(a0 + i * 0.1 - 0.035)); X.lineTo(P.px(d(3.9)), P.py(a0 + i * 0.62 - 0.12)); X.lineTo(P.px(d(3.9)), P.py(a0 + i * 0.62 + 0.12)); X.lineTo(P.px(d(0.9)), P.py(a0 + i * 0.1 + 0.035)); X.fill();
  }
  // open cockpit opening (dark) and coaming ring
  X.fillStyle = '#1b1e23'; X.beginPath(); X.ellipse(P.px(d(2.55)), P.py(Math.PI), (P.px(d(3.05)) - P.px(d(2.05))) / 2, P.H * 0.075, 0, 0, Math.PI * 2); X.fill();
  X.strokeStyle = '#4a3a2a'; X.lineWidth = 8; X.stroke();
  P.panelLines([0.9, 1.6, 2.0, 3.2, 4.4].map(d));
  for (const s of [1, -1]) P.text('8Q-' + liv.id.slice(0, 2).toUpperCase() + 'P', d(4.0), A(phi(4.0, 0.06)), 0.18, s, '800', '#20252c');
  g.add(mesh(fus.geometry({ nA: 44, nZ: 60 }), paint(P.texture()), 'fus'));
  // seat + headrest fairing (turtle deck) + windscreen
  const seat = new Loft([{ z: d(2.75), T: 0.1, B: -0.3, W: 0.2, nt: 4, nb: 4 }, { z: d(2.95), T: 0.35, B: -0.3, W: 0.2, nt: 3, nb: 4 }, { z: d(3.02), T: 0.35, B: -0.3, W: 0.18, nt: 3, nb: 4 }]);
  g.add(mesh(seat.geometry({ nA: 14, nZ: 4 }), paintColor('#6b4a32', { clearcoat: 0, roughness: 0.7 }), 'fus'));
  const turtle = new Loft([{ z: d(3.0), T: 0.48, B: 0.2, W: 0.16, nt: 2 }, { z: d(3.4), T: 0.47, B: 0.2, W: 0.18 }, { z: d(4.6), T: 0.27, B: 0.1, W: 0.05 }, { z: d(5.0), T: 0.2, B: 0.1, W: 0 }]);
  g.add(mesh(turtle.geometry({ nA: 20, nZ: 16 }), paintColor(liv.tail), 'fus'));
  const ws = new Loft([{ z: d(1.95), T: 0.38, B: 0.25, W: 0.24, nt: 2.4 }, { z: d(2.15), T: 0.58, B: 0.25, W: 0.27, nt: 2.4 }, { z: d(2.2), T: 0.6, B: 0.25, W: 0.27, nt: 2.4 }]);
  const wsm = mesh(ws.geometry({ nA: 24, nZ: 6, a0: Math.PI / 2, a1: Math.PI * 1.5 }), m.canopy, 'fus', false); wsm.userData.noAO = true; g.add(wsm);
  // cowl front with the round opening + spinner and 2-blade prop
  g.add(mesh(revolve([[0.36, d(0.0)], [0.3, d(-0.02)], [0.24, d(0.02)], [0.22, d(0.12)]], { n: 36 }), paintColor(liv.tail), 'fus'));
  g.add(mesh(revolve([[0.22, d(0.12)], [0.0, d(0.14)]], { n: 24 }), m.duct, 'fus'));
  const props = [];
  const p = propeller(0.98, 2, { ...m, blade: paintColor('#2b2e33', { metalness: 0.4 }), spinner: paintColor(liv.stripe) }, { spinnerR: 0.2, spinnerL: 0.45, chord: 0.14, pitchRoot: 0.85, pitchTip: 0.32 });
  p.position.set(0, 0, d(-0.05)); g.add(p); props.push(p);
  // wings: top staggered forward, lower on the fuselage bottom; ailerons on both
  const wingMat = paint(wingTexture({ color: liv.tail, lower: liv.body, leMetal: false, ribs: 10 }), { clearcoat: 0.5 });
  const top = buildWing({ sections: [{ le: [0, 1.0, d(0.45)], chord: 1.02, t: 0.13 }, { le: [0.55, 1.0, d(0.47)], chord: 1.02, t: 0.13 }, { le: [2.9, 1.0, d(0.72)], chord: 0.98, t: 0.12 }, { le: [3.05, 1.0, d(0.77)], chord: 0.9, t: 0.12 }], n: 12,
    surfaces: [{ from: 1, to: 2, c0: 0.72, kind: 'aileron' }] }, wingMat, wingMat, 'wing');
  const low = buildWing({ sections: [{ le: [0.2, -0.36, d(1.05)], chord: 0.98, t: 0.13 }, { le: [0.45, -0.35, d(1.06)], chord: 0.98, t: 0.13 }, { le: [2.75, -0.23, d(1.3)], chord: 0.94, t: 0.12 }, { le: [2.9, -0.22, d(1.35)], chord: 0.86, t: 0.12 }], n: 12,
    surfaces: [{ from: 1, to: 2, c0: 0.72, kind: 'aileron' }] }, wingMat, wingMat, 'wing');
  g.add(top.group, low.group);
  // struts: N interplane, cabane, flying wires
  const strutMat = paintColor(liv.body);
  const foil = (a, b, c) => mesh(wingLoft([{ le: [a.x, a.y, a.z], chord: c, t: 0.3 }, { le: [b.x, b.y, b.z], chord: c, t: 0.3 }], { n: 5, capRoot: true }).geo, strutMat, 'strut');
  for (const s of [1, -1]) {
    g.add(foil(V(2.35 * s, -0.27, d(1.28)), V(2.4 * s, 1.0, d(0.66)), 0.09));
    g.add(foil(V(2.35 * s, -0.27, d(1.9)), V(2.4 * s, 1.0, d(1.3)), 0.09));
    g.add(foil(V(0.28 * s, 0.4, d(1.5)), V(0.5 * s, 1.0, d(0.62)), 0.07));
    g.add(foil(V(0.28 * s, 0.38, d(1.9)), V(0.5 * s, 1.0, d(1.25)), 0.07));
    for (const [a, b] of [[V(0.42 * s, -0.34, d(1.3)), V(2.38 * s, 0.98, d(0.8))], [V(0.5 * s, 0.98, d(0.85)), V(2.36 * s, -0.25, d(1.4))]])
      g.add(mesh(tube([a, b], 0.008, { n: 5, segs: 2 }), m.metal, 'strut'));
  }
  // tail
  const hs = buildWing({ sections: [{ le: [0.05, 0.08, d(4.75)], chord: 0.8, t: 0.08 }, { le: [0.15, 0.08, d(4.75)], chord: 0.8, t: 0.08 }, { le: [1.15, 0.08, d(4.95)], chord: 0.5, t: 0.08 }], n: 8,
    surfaces: [{ from: 1, to: 2, c0: 0.5, kind: 'elevator' }] }, wingMat, wingMat, 'tail');
  g.add(hs.group);
  const finMat = paint(finTexture(liv, { logoV: 0.45, logoSize: 0.32, aspect: 1.0 }));
  const fin = buildWing({ sections: [{ le: [0, 0.16, d(4.55)], chord: 1.1, t: 0.08 }, { le: [0, 0.95, d(5.0)], chord: 0.72, t: 0.08 }], n: 8, mirror: false,
    surfaces: [{ from: 0, to: 1, c0: 0.42, kind: 'rudder' }] }, finMat, finMat, 'tail');
  g.add(fin.group);
  // gear: spring legs with pants, tail wheel
  const legs = [], pantMat = paintColor(liv.tail);
  const axY = -GH + 0.22;
  for (const s of [1, -1]) {
    const ax = V(0.78 * s, axY, d(0.95));
    g.add(mesh(tube([V(0.3 * s, -0.42, d(1.15)), V(0.55 * s, -0.7, d(1.05)), ax.clone().add(V(-0.08 * s, 0.05, 0))], 0.04, { n: 8 }), m.gearPaint, 'gear'));
    const w = wheel(0.22, 0.13, m); w.position.copy(ax); g.add(w); legs.push({ wheels: [w], r: 0.22, set() {} });
    const pant = new Loft([{ z: ax.z - 0.34, T: ax.y + 0.02, B: ax.y - 0.04, W: 0, cx: ax.x }, { z: ax.z - 0.22, T: ax.y + 0.17, B: ax.y - 0.16, W: 0.11, cx: ax.x }, { z: ax.z + 0.05, T: ax.y + 0.24, B: ax.y - 0.18, W: 0.12, cx: ax.x }, { z: ax.z + 0.38, T: ax.y + 0.14, B: ax.y - 0.07, W: 0.07, cx: ax.x }, { z: ax.z + 0.6, T: ax.y + 0.05, B: ax.y, W: 0, cx: ax.x }]);
    g.add(mesh(pant.geometry({ nA: 20, nZ: 12 }), pantMat, 'gear'));
  }
  const twZ = d(5.3), twY = 0.0 - 0.1;
  g.add(mesh(tube([V(0, 0.0, d(5.05)), V(0, -0.05, d(5.2)), V(0, twY + 0.03, twZ)], 0.02), m.gearPaint, 'gear'));
  const tw = wheel(0.07, 0.05, m, { n: 16 }); tw.position.set(0, twY, twZ); g.add(tw); legs.push({ wheels: [tw], r: 0.07, set() {} });
  // ground attitude: rotate about the main-wheel contact until the tail wheel touches
  const mainZ = d(0.95), restPitch = Math.atan2((twY - 0.07) + GH, twZ - mainZ);
  const tipR = V(3.06, 1.0, d(1.2)), tipL = tipR.clone().setX(-tipR.x);
  const lights = { navR: navLight(m.navR, tipL, 0.035), navG: navLight(m.navG, tipR, 0.035), tail: navLight(m.navW, V(0, 0.95, d(5.72)), 0.03),
    strobeL: navLight(m.navW, tipL.clone().add(V(0, 0, 0.1)), 0.03), strobeR: navLight(m.navW, tipR.clone().add(V(0, 0, 0.1)), 0.03) };
  Object.values(lights).forEach(l => g.add(l));
  const spheres = loftSpheres(fus, 'fus', 0.35, 0.9);
  return finishCraft(g, { legs, props, surfaces: [...top.surfaces, ...low.surfaces, ...hs.surfaces, ...fin.surfaces], lights, spheres, gearH: GH, fixedGear: true, restPitch, restPivotZ: mainZ, cockpit: V(0, 0.62, d(2.85)) });
}
