// Sky Islands aircraft – reusable parts built from the geometry toolkit: wings with real moving control
// surfaces, turbofans (hollow intake, fan blades, spinner, core exhaust), propellers, rotors, landing-gear legs
// (tyres, rims, oleo struts, torque links, bogies, doors) and navigation lights.
import * as THREE from 'three';
import { V, wingLoft, revolve, mirrorX, airfoil, makeGeo, plate, roundRect } from './geom.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const mesh = (geo, mat, part, shadow = true) => {
  const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; if (part) m.userData.part = part; return m;
};
export const merge = gs => mergeGeometries(gs.map(g => g.index ? g : g), false);

// ------------------------------------------------------------------ wings with control surfaces
/**
 * spec: { sections: [...wingLoft sections], surfaces: [{ from, to, c0, kind, gap }], spoilers: [{ from, to, c0, c1, n }],
 *         n, sub, mirror (build left from right), runs (optional: extra smoothing per run), capRoot }
 * kind: 'flap' | 'aileron' | 'elevator' | 'rudder' | 'fixed'. Returns { group, surfaces, frames, tip }.
 * Each moving surface gets a hinge pivot; deflect(sideSign) helpers live in userData.
 */
export function buildWing(spec, mat, surfMat, part = 'wing') {
  const group = new THREE.Group(), surfaces = [], secs = spec.sections, n = spec.n ?? 16;
  const cut = i => { const s = (spec.surfaces || []).find(s => i >= s.from && i < s.to); return s ? s.c0 : 1; };
  // runs of consecutive segments with the same trailing-edge cut
  const runs = []; let start = 0;
  for (let i = 1; i <= secs.length - 1; i++) {
    const endHere = i === secs.length - 1 || cut(i) !== cut(start) || (spec.breaks || []).includes(i);
    if (endHere) { runs.push([start, i]); start = i; }
  }
  const geos = [], sGeos = [], runGeos = new Map();
  const allFrames = [];
  for (const [ri, [a, b]] of runs.entries()) {
    const c1 = cut(a), last = b === secs.length - 1;
    const sub = (spec.subs && spec.subs[a]) || spec.sub || 1;
    const w = wingLoft(secs.slice(a, b + 1), { n, sub, c1, capTip: true, capRoot: true, smooth: sub > 1, flip: spec.flip });
    const rm = spec.runMats && spec.runMats[a];
    if (rm) { if (!runGeos.has(rm)) runGeos.set(rm, []); runGeos.get(rm).push(w.geo); } else geos.push(w.geo);
    allFrames.push(...w.frames);
    if (last) group.userData.tipFrame = w.frames[w.frames.length - 1];
  }
  for (const s of spec.surfaces || []) {
    const w = wingLoft(secs.slice(s.from, s.to + 1), { n: Math.max(6, n >> 1), sub: 1, c0: s.c0 + (s.gap ?? 0.006), capTip: true, capRoot: true, flip: spec.flip });
    const f0 = w.frames[0], f1 = w.frames[w.frames.length - 1];
    const hinge = (f) => { const af = airfoil(0, 0.4, f.t, 4, s.c0, s.c0); const y = (af.up[0][1] + af.lo[0][1]) / 2; return w.P(f, s.c0 + 0.02, y); };
    const h0 = hinge(f0), h1 = hinge(f1), axis = h1.clone().sub(h0).normalize();
    sGeos.push({ geo: w.geo, h0, axis, kind: s.kind, down: f0.up.clone().negate(), te: w.P(f0, 1, 0) });
  }
  for (const sp of spec.spoilers || []) {
    // thin panels lying on the upper skin, hinged at their front edge
    const fs = wingLoft(secs.slice(sp.from, sp.to + 1), { n: 6, sub: 1, c0: sp.c0, c1: sp.c1 }).frames;
    const f0 = fs[0], f1 = fs[fs.length - 1], k = sp.n || 3;
    for (let i = 0; i < k; i++) {
      const t0 = i / k + 0.012, t1 = (i + 1) / k - 0.012;
      const lerpF = t => ({ le: f0.le.clone().lerp(f1.le, t), ch: f0.ch.clone().lerp(f1.ch, t).normalize(), up: f0.up.clone().lerp(f1.up, t).normalize(), chord: f0.chord + (f1.chord - f0.chord) * t, t: f0.t + (f1.t - f0.t) * t });
      const pts = [], uv = [], idx = [], N = 5;
      for (const [r, T] of [[0, t0], [1, t1]]) {
        const f = lerpF(T), af = airfoil(0, 0.4, f.t, N, sp.c0, sp.c1);
        af.up.forEach(([x, y], j) => { const p = f.le.clone().addScaledVector(f.ch, x * f.chord).addScaledVector(f.up, (y + 0.004) * f.chord); pts.push(p.x, p.y, p.z); uv.push(j / N, r); });
      }
      for (let j = 0; j < N; j++) { const a = j, b = j + 1, c = N + 1 + j, d = c + 1; idx.push(a, c, b, b, c, d); }
      const geo = makeGeo(pts, null, uv, idx);
      const fA = lerpF(t0), fB = lerpF(t1);
      const afh = airfoil(0, 0.4, fA.t, 2, sp.c0, sp.c0);
      const h0 = fA.le.clone().addScaledVector(fA.ch, sp.c0 * fA.chord).addScaledVector(fA.up, afh.up[0][1] * fA.chord);
      const h1 = fB.le.clone().addScaledVector(fB.ch, sp.c0 * fB.chord).addScaledVector(fB.up, afh.up[0][1] * fB.chord);
      sGeos.push({ geo, h0, axis: h1.clone().sub(h0).normalize(), kind: 'spoiler', down: fA.up.clone().negate(), te: fA.le.clone().addScaledVector(fA.ch, sp.c1 * fA.chord), thin: true });
    }
  }
  const sides = spec.mirror === false ? [1] : [1, -1];
  for (const side of sides) {
    const gMain = side > 0 ? merge(geos) : mirrorX(merge(geos));
    group.add(mesh(gMain, mat, part));
    for (const [rm, gs] of runGeos) group.add(mesh(side > 0 ? merge(gs) : mirrorX(merge(gs)), rm, part));
    for (const s of sGeos) {
      const geo = side > 0 ? s.geo.clone() : mirrorX(s.geo);
      const h0 = s.h0.clone(), axis = s.axis.clone(), te = s.te.clone(), down = s.down.clone();
      if (side < 0) { h0.x *= -1; axis.x *= -1; te.x *= -1; down.x *= -1; axis.negate(); }
      geo.translate(-h0.x, -h0.y, -h0.z);
      const pivot = new THREE.Group(); pivot.position.copy(h0);
      const m = mesh(geo, s.thin ? surfMat.spoiler || surfMat : (surfMat.surface || surfMat), part); pivot.add(m); group.add(pivot);
      // sign so that +angle moves the trailing edge "down" (the surface's local down; for a rudder: towards +X)
      const arm = te.clone().sub(h0), test = arm.clone().applyAxisAngle(axis, 0.1).sub(arm);
      const want = s.kind === 'rudder' ? V(1, 0, 0) : down;
      const sign = test.dot(want) >= 0 ? 1 : -1;
      surfaces.push({ pivot, axis, sign, kind: s.kind, side, set(a) { pivot.quaternion.setFromAxisAngle(axis, a * sign); } });
    }
  }
  group.userData.frames = allFrames;
  return { group, surfaces, frames: allFrames, tip: group.userData.tipFrame };
}

// ------------------------------------------------------------------ turbofan
/**
 * Turbofan nacelle along -Z (inlet forward). r = max radius, L = fan cowl length. Inlet at local z = 0.
 * opt: syLower (flattened bottom), core: { r, L }, plugL, blades, mats. Returns { group, fan, spheres }.
 */
export function turbofan(r, L, m, opt = {}) {
  const g = new THREE.Group(), n = opt.n ?? 40, sy = { syLower: opt.syLower ?? 1 };
  const hl = r * 0.86, fanR = r * 0.79, z = t => -L / 2 + t * L;        // centred on the nacelle middle
  const cowl = [[0.955 * r, z(0.06)], [0.985 * r, z(0.14)], [r, z(0.3)], [0.995 * r, z(0.5)], [0.965 * r, z(0.7)], [0.91 * r, z(0.88)], [0.86 * r, z(1)]];
  const lip = [[0.8 * r, z(0.045)], [0.815 * r, z(0.018)], [0.84 * r, z(0.004)], [hl, z(0)], [0.885 * r, z(0.004)], [0.925 * r, z(0.022)], [0.955 * r, z(0.06)]];
  const duct = [[fanR, z(0.24)], [0.795 * r, z(0.14)], [0.8 * r, z(0.045)]];
  const exitIn = [[0.86 * r, z(1)], [0.835 * r, z(0.93)], [0.8 * r, z(0.8)]];
  g.add(mesh(revolve(cowl, { n, ...sy }), m.paint, 'eng'));
  g.add(mesh(revolve(lip, { n, ...sy }), m.alu, 'eng'));
  g.add(mesh(revolve(duct, { n, ...sy }), m.duct, 'eng'));
  g.add(mesh(revolve(exitIn, { n, ...sy }), m.duct, 'eng'));
  // core: cowl, nozzle, plug
  const cr = (opt.coreR ?? 0.56) * r, cL = opt.coreL ?? 0.45 * L;
  const core = [[0.74 * r, z(0.78)], [0.72 * r, z(0.9)], [cr * 1.08, z(1) + cL * 0.25], [cr, z(1) + cL * 0.7], [cr * 0.93, z(1) + cL]];
  g.add(mesh(revolve(core, { n }), m.coreCowl || m.metal, 'eng'));
  const nozIn = [[cr * 0.93, z(1) + cL], [cr * 0.86, z(1) + cL * 0.8]];
  g.add(mesh(revolve(nozIn, { n }), m.duct, 'eng'));
  const pl = opt.plugL ?? 0.42 * L, plR = cr * 0.62;
  g.add(mesh(revolve([[plR, z(1) + cL * 0.7], [plR * 0.98, z(1) + cL + pl * 0.1], [plR * 0.7, z(1) + cL + pl * 0.55], [0.0, z(1) + cL + pl]], { n: 24 }), m.exhaust, 'eng'));
  // fan: back plate, spinner and blades (in a group that spins)
  g.add(mesh(revolve([[fanR * 1.01, z(0.3)], [0.2 * r, z(0.3)]], { n }), m.duct, 'eng'));
  const fan = new THREE.Group(); fan.position.z = z(0.25); g.add(fan);
  fan.add(mesh(revolve([[0, -0.2 * L], [0.07 * r, -0.17 * L], [0.17 * r, -0.1 * L], [0.25 * r, -0.02 * L], [0.27 * r, 0.03 * L], [0.27 * r, 0.06 * L]], { n: 28 }), m.spinner || m.metal, 'eng'));
  const B = opt.blades ?? 24, bGeo = [];
  for (let i = 0; i < B; i++) {
    const w = wingLoft([
      { le: [0, 0.25 * r, -0.03 * L], chord: 0.13 * L, t: 0.06, chordDir: [Math.cos(0.95), 0, Math.sin(0.95)] },
      { le: [0, fanR * 0.99, -0.03 * L], chord: 0.11 * L, t: 0.035, chordDir: [Math.cos(0.45), 0, Math.sin(0.45)] }], { n: 4, capTip: false });
    w.geo.rotateZ(i / B * Math.PI * 2); bGeo.push(w.geo);
  }
  fan.add(mesh(merge(bGeo), m.fan, 'eng'));
  return { group: g, fan, spheres: [{ c: V(0, 0, z(0.4)), r: r * 0.9, part: 'eng' }, { c: V(0, 0, z(0.85)), r: r * 0.75, part: 'eng' }] };
}

// ------------------------------------------------------------------ propeller
/** Propeller spinning about Z (forward -Z). r radius, k blades. Returns a group (rotate .rotation.z). */
export function propeller(r, k, m, opt = {}) {
  const g = new THREE.Group();
  const sr = opt.spinnerR ?? r * 0.16, sl = opt.spinnerL ?? sr * 2.4;
  g.add(mesh(revolve([[0, -sl], [sr * 0.35, -sl * 0.85], [sr * 0.72, -sl * 0.55], [sr * 0.95, -sl * 0.2], [sr, 0], [sr * 0.98, sl * 0.25]], { n: 28 }), opt.spinnerMat || m.spinner || m.metal, 'prop'));
  const bl = [];
  for (let i = 0; i < k; i++) {
    const c = opt.chord ?? r * 0.13, sec = [];
    const N = 6;
    for (let j = 0; j <= N; j++) {
      const t = j / N, rr = sr * 0.7 + (r - sr * 0.7) * t;
      const pitch = (opt.pitchRoot ?? 1.0) * (1 - t) + (opt.pitchTip ?? 0.32) * t;
      const ch = c * (j === N ? 0.45 : (0.75 + 0.55 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.75)) * (1 - 0.35 * t));
      sec.push({ le: [-ch * 0.35 * Math.cos(pitch), rr, -ch * 0.35 * Math.sin(pitch) - sl * 0.05], chord: ch, t: 0.14 - 0.08 * t, chordDir: [Math.cos(pitch), 0, Math.sin(pitch)], m: 0.03, p: 0.4 });
    }
    const w = wingLoft(sec, { n: 6, sub: 1 }); w.geo.rotateZ(i / k * Math.PI * 2 + (opt.phase ?? 0)); bl.push(w.geo);
  }
  g.add(mesh(merge(bl), m.blade || m.rotor, 'prop'));
  if (opt.tips) { /* painted tips */ }
  return g;
}

// ------------------------------------------------------------------ wheels & gear
/** Tyre + rim + hub around the X axis, centred at origin. */
export function wheel(r, w, m, opt = {}) {
  const g = new THREE.Group();
  const tyre = [[0.6 * r, -0.4 * w], [0.66 * r, -0.47 * w], [0.86 * r, -0.5 * w], [0.96 * r, -0.44 * w], [r, -0.28 * w], [r, 0.28 * w], [0.96 * r, 0.44 * w], [0.86 * r, 0.5 * w], [0.66 * r, 0.47 * w], [0.6 * r, 0.4 * w]];
  const rim = [[0, 0.2 * w], [0.14 * r, 0.22 * w], [0.2 * r, 0.3 * w], [0.5 * r, 0.33 * w], [0.6 * r, 0.42 * w], [0.6 * r, -0.42 * w], [0.5 * r, -0.33 * w], [0.2 * r, -0.3 * w], [0.14 * r, -0.22 * w], [0, -0.2 * w]];
  const t = revolve(tyre, { n: opt.n ?? 28 }); t.rotateY(Math.PI / 2); g.add(mesh(t, m.rubber, 'gear'));
  const rm = revolve(rim, { n: opt.n ?? 28 }); rm.rotateY(Math.PI / 2); g.add(mesh(rm, opt.rimMat || m.metal, 'gear'));
  return g;
}
/** Cylinder-like strut piece from a profile (radius along length), along -Y from origin. */
export function strut(len, r0, r1, mat, n = 14) {
  const g = revolve([[0, 0], [r0, 0], [r0, -len * 0.02], [r1, -len * 0.98], [r1, -len], [0, -len]], { n });
  g.rotateX(-Math.PI / 2);          // axis Z → Y; profile z ∈ [-len, 0] becomes y ∈ [-len, 0]
  return mesh(g, mat, 'gear');
}
/**
 * A landing-gear leg. top: Vector3 pivot, len: pivot → axle. wheels: { type: 'single'|'twin'|'bogie4', r, w, spread, base }.
 * retract: { axis: Vector3, dir: Vector3 (where the wheels should go) , angle }. Returns { pivot, set(t) } (t 1 = down).
 */
export function gearLeg(top, len, wheels, m, opt = {}) {
  const pivot = new THREE.Group(); pivot.position.copy(top);
  const leg = new THREE.Group(); pivot.add(leg);
  const sr = opt.strutR ?? wheels.r * 0.22;
  leg.add(strut(len * 0.58, sr, sr * 0.92, m.gearPaint));
  const oleo = strut(len * 0.42, sr * 0.72, sr * 0.72, m.chrome); oleo.position.y = -len * 0.55; leg.add(oleo);
  // torque links (scissor) – two thin plates
  if (opt.links !== false) {
    const lk = (y0, y1, zOff) => { const geo = plate([[0, 0], [sr * 0.5, 0], [sr * 0.25, (y1 - y0)]], sr * 0.35, { o: V(-sr * 0.17, y0, zOff), u: V(0, 0, 1), v: V(0, 1, 0) }); return mesh(geo, m.gearPaint, 'gear'); };
    leg.add(lk(-len * 0.52, -len * 0.7, sr * 1.05)); leg.add(lk(-len * 0.88, -len * 0.7, sr * 1.05));
  }
  const axleY = -len, list = [];
  const addWheel = (x, z) => { const w = wheel(wheels.r, wheels.w, m, opt); w.position.set(x, axleY, z); leg.add(w); list.push(w); };
  const sp = wheels.spread ?? wheels.w * 1.25;
  if (wheels.type === 'single') addWheel(opt.wheelSide ?? 0, 0);
  else if (wheels.type === 'twin') { addWheel(-sp / 2, 0); addWheel(sp / 2, 0); }
  else {
    const b = wheels.base ?? wheels.r * 2.4;
    const beam = revolve([[0, -b / 2 - 0.1], [sr * 0.7, -b / 2], [sr * 0.7, b / 2], [0, b / 2 + 0.1]], { n: 10 }); beam.translate(0, axleY, 0);
    leg.add(mesh(beam, m.gearPaint, 'gear'));
    for (const z of [-b / 2, b / 2]) { addWheel(-sp / 2, z); addWheel(sp / 2, z); }
  }
  // axle
  const ax = revolve([[0, -sp / 2 - wheels.w * 0.2], [sr * 0.45, -sp / 2 - wheels.w * 0.2], [sr * 0.45, sp / 2 + wheels.w * 0.2], [0, sp / 2 + wheels.w * 0.2]], { n: 8 }); ax.rotateY(Math.PI / 2); ax.translate(0, axleY, 0);
  if (wheels.type !== 'single') leg.add(mesh(ax, m.metal, 'gear'));
  // a door attached to the leg (rides with it)
  if (opt.legDoor) { const d = opt.legDoor; const geo = plate(roundRect(d.w, d.h, Math.min(d.w, d.h) * 0.1), 0.04, { o: V(d.x ?? sr * 1.3, -d.h / 2 - (d.y0 ?? 0.1), 0), u: V(0, 0, 1), v: V(0, 1, 0) }); geo.rotateY(d.rot ?? 0); leg.add(mesh(geo, d.mat || m.paintPlain || m.gearPaint, 'gear')); }
  const r = opt.retract;
  let sign = 1;
  if (r) { const foot = V(0, -len, 0), moved = foot.clone().applyAxisAngle(r.axis, 0.1).sub(foot); sign = moved.dot(r.dir) >= 0 ? 1 : -1; }
  return {
    pivot, wheels: list, r: wheels.r,
    set(t) {
      if (r) pivot.quaternion.setFromAxisAngle(r.axis, sign * r.angle * (1 - t));
      if (opt.slide) pivot.position.y = top.y + opt.slide * (1 - t);      // straight-up retraction (C-130 sponsons)
    },
  };
}
/** Hinged bay door: a thin plate; open angle rotates about its hinge edge. */
export function bayDoor(hinge, axis, w, h, mat, openAngle, opt = {}) {
  const pivot = new THREE.Group(); pivot.position.copy(hinge);
  const geo = plate(roundRect(w, h, Math.min(w, h) * 0.08), opt.thick ?? 0.035, { o: V(0, 0, 0), u: opt.u || V(0, 0, 1), v: opt.v || V(1, 0, 0) });
  geo.translate(...(opt.offset || [0, 0, 0]));
  pivot.add(mesh(geo, mat, 'door'));
  return { pivot, set(t) { pivot.quaternion.setFromAxisAngle(axis, openAngle * t); } };
}

// ------------------------------------------------------------------ lights
export function navLight(mat, pos, r = 0.08, lensMat) {
  const g = new THREE.Group(); g.position.copy(pos);
  const core = mesh(revolve([[0, -r], [r * 0.7, -r * 0.7], [r, 0], [r * 0.7, r * 0.7], [0, r]], { n: 10 }), mat, null, false); core.userData.noAO = true; g.add(core);
  return g;
}
