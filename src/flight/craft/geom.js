// Sky Islands aircraft – geometry toolkit. Everything here builds custom indexed BufferGeometry with
// UVs and smooth normals: cross-section lofts (fuselages, nacelles, floats, canopies), NACA airfoil wing
// lofts (wings, tails, pylons, blades), surfaces of revolution (tyres, spinners, intakes) and conformal
// "decals" that sit on a loft's skin (cockpit glass, cabin windows). Forward is -Z, up +Y, right +X.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export { V };

// ------------------------------------------------------------------ interpolation
/** Monotone cubic (Fritsch–Carlson) interpolation: smooth, never overshoots between keys. */
export function monotone(xs, ys) {
  const n = xs.length;
  if (n === 1) return () => ys[0];
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const sgnPow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

// ------------------------------------------------------------------ geometry assembly helpers
export function makeGeo(pos, nrm, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nrm) g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (!nrm) g.computeVertexNormals();
  return g;
}
/** Grid of rows × cols vertices (row-major) → quad indices. flip reverses winding. */
function gridIndex(rows, cols, flip, base = 0, idx = []) {
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
    const a = base + i * cols + j, b = a + cols, c = a + 1, d = b + 1;
    if (flip) idx.push(a, c, b, c, d, b); else idx.push(a, b, c, c, b, d);
  }
  return idx;
}
/** Average normals of vertex pairs that share a position across a UV seam. */
function weldSeam(g, pairs) {
  const n = g.attributes.normal;
  for (const [a, b] of pairs) {
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}
/** Mirror across the YZ plane (left side from right side). */
export function mirrorX(g) {
  const m = g.clone();
  const p = m.attributes.position, n = m.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); if (n) n.setX(i, -n.getX(i)); }
  const ix = m.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  return m;
}

// ------------------------------------------------------------------ cross-section lofts
/**
 * A body defined by stations along Z. Each station: { z, T (top line y), B (bottom line y), W (half width),
 * nt / nb (superellipse exponent of the upper / lower half; 2 = ellipse, bigger = boxier), cx (centre x) }.
 * A station with W = 0 at either end becomes a smooth pointed tip.
 * Angle a around the body: 0 = bottom, π/2 = right (+X), π = top, 3π/2 = left.
 */
export class Loft {
  constructor(stations, opt = {}) {
    this.st = stations;
    const zs = stations.map(s => s.z), f = k => monotone(zs, stations.map(s => s[k] ?? (k === 'nt' || k === 'nb' ? 2 : 0)));
    this.T = f('T'); this.B = f('B'); this.W = f('W'); this.nt = f('nt'); this.nb = f('nb'); this.cx = f('cx');
    this.wt = monotone(zs, stations.map(s => s.wt ?? 1));     // < 1 narrows the upper half (747-style hump, pear sections)
    this.z0 = zs[0]; this.z1 = zs[zs.length - 1];
    this.opt = opt;
  }
  /** Point on the skin at station z, angle a. */
  point(z, a, out = V()) {
    const W = Math.max(0, this.W(z)), T = this.T(z), B = this.B(z), yc = (T + B) / 2, h = Math.max(0, (T - B) / 2);
    const s = Math.sin(a), c = -Math.cos(a), n = c > 0 ? this.nt(z) : this.nb(z);
    const shrink = c > 0 ? 1 - (1 - this.wt(z)) * Math.pow(c, 1.4) : 1;
    return out.set(this.cx(z) + W * shrink * sgnPow(s, 2 / n), yc + h * sgnPow(c, 2 / n), z);
  }
  /** Outward normal by finite differences. */
  normal(z, a, out = V()) {
    const e = 1e-3, p = this.point(z, a), pz = this.point(Math.min(this.z1, z + e), a).sub(this.point(Math.max(this.z0, z - e), a));
    const pa = this.point(z, a + e).sub(this.point(z, a - e));
    out.crossVectors(pa, pz).normalize();
    if (out.dot(p.clone().sub(V(this.cx(z), (this.T(z) + this.B(z)) / 2, z))) < 0) out.negate();
    return out;
  }
  /** Z samples clustered towards the tips, plus any extra stations requested. */
  zSamples(n) {
    const out = [];
    for (let i = 0; i <= n; i++) { const u = i / n, cu = 0.5 - 0.5 * Math.cos(Math.PI * u); out.push(this.z0 + (this.z1 - this.z0) * (0.45 * u + 0.55 * cu)); }
    for (const s of this.st) if (!out.some(z => Math.abs(z - s.z) < 1e-4)) out.push(s.z);
    return out.sort((a, b) => a - b);
  }
  /** Build the skin. opt: nA (around), nZ (along), a0/a1 (partial arc), uvLen (metres per u for tiling, else 0..1). */
  geometry(o = {}) {
    const nA = o.nA ?? 48, a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
    const zs = o.zs || this.zSamples(o.nZ ?? 80);
    const pos = [], uv = [], idx = [], p = V();
    const tipStart = this.W(this.z0) < 1e-4 && full, tipEnd = this.W(this.z1) < 1e-4 && full;
    const rings = zs.filter((z, i) => !(tipStart && i === 0) && !(tipEnd && i === zs.length - 1));
    const L = this.z1 - this.z0;
    for (const z of rings) for (let j = 0; j <= nA; j++) {
      const a = a0 + (a1 - a0) * j / nA; this.point(z, a, p); pos.push(p.x, p.y, p.z); uv.push((z - this.z0) / L, a / (Math.PI * 2));
    }
    gridIndex(rings.length, nA + 1, true, 0, idx);
    const cols = nA + 1;
    let poleA = -1, poleB = -1;
    if (tipStart) { this.point(this.z0, 0, p); poleA = pos.length / 3; pos.push(this.cx(this.z0), (this.T(this.z0) + this.B(this.z0)) / 2, this.z0); uv.push(0, 0.5); for (let j = 0; j < nA; j++) idx.push(poleA, j + 1, j); }
    if (tipEnd) { poleB = pos.length / 3; pos.push(this.cx(this.z1), (this.T(this.z1) + this.B(this.z1)) / 2, this.z1); uv.push(1, 0.5); const b = (rings.length - 1) * cols; for (let j = 0; j < nA; j++) idx.push(poleB, b + j, b + j + 1); }
    const g = makeGeo(pos, null, uv, idx);
    if (full) weldSeam(g, rings.map((_, i) => [i * cols, i * cols + nA]));
    const nn = g.attributes.normal;
    if (poleA >= 0) nn.setXYZ(poleA, 0, 0, -1);
    if (poleB >= 0) nn.setXYZ(poleB, 0, 0, 1);
    return g;
  }
}

// ------------------------------------------------------------------ conformal decals on a loft
/** Quad patch on a loft's skin: corners [[z, a] ×4] in order bottom-left, bottom-right, top-right, top-left. */
export function skinQuad(loft, corners, offset = 0.012, nu = 6, nv = 6) {
  const pos = [], uv = [], idx = [], p = V(), n = V();
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) {
    const u = j / nu, v = i / nv;
    const z = (corners[0][0] * (1 - u) + corners[1][0] * u) * (1 - v) + (corners[3][0] * (1 - u) + corners[2][0] * u) * v;
    const a = (corners[0][1] * (1 - u) + corners[1][1] * u) * (1 - v) + (corners[3][1] * (1 - u) + corners[2][1] * u) * v;
    loft.point(z, a, p); loft.normal(z, a, n); p.addScaledVector(n, offset); pos.push(p.x, p.y, p.z); uv.push(u, v);
  }
  gridIndex(nv + 1, nu + 1, false, 0, idx);
  const g = makeGeo(pos, null, uv, idx);
  orientOutward(g, loft);
  return g;
}
/** Rounded-rectangle patch (cabin windows, portholes): centre (z, a), half length along z, half angle. */
export function skinRound(loft, z, a, hz, ha, offset = 0.01, round = 4, seg = 20) {
  const pos = [], uv = [], idx = [], p = V(), n = V();
  loft.point(z, a, p); loft.normal(z, a, n); p.addScaledVector(n, offset); pos.push(p.x, p.y, p.z); uv.push(0.5, 0.5);
  for (const k of [0.55, 1]) for (let i = 0; i < seg; i++) {
    const t = i / seg * Math.PI * 2, cu = sgnPow(Math.cos(t), 2 / round), cv = sgnPow(Math.sin(t), 2 / round);
    const zz = z + cu * hz * k, aa = a + cv * ha * k;
    loft.point(zz, aa, p); loft.normal(zz, aa, n); p.addScaledVector(n, offset); pos.push(p.x, p.y, p.z); uv.push(0.5 + cu * k / 2, 0.5 + cv * k / 2);
  }
  for (let i = 0; i < seg; i++) { const a1 = 1 + i, b1 = 1 + (i + 1) % seg; idx.push(0, a1, b1); const a2 = 1 + seg + i, b2 = 1 + seg + (i + 1) % seg; idx.push(a1, a2, b2, a1, b2, b1); }
  const g = makeGeo(pos, null, uv, idx);
  orientOutward(g, loft);
  return g;
}
/** Make sure a patch faces away from the loft axis. */
function orientOutward(g, loft) {
  const p = g.attributes.position, n = g.attributes.normal;
  const z = p.getZ(0), c = V(loft.cx(z), (loft.T(z) + loft.B(z)) / 2, z);
  const d = V(p.getX(0), p.getY(0), p.getZ(0)).sub(c);
  if (d.x * n.getX(0) + d.y * n.getY(0) < 0) {
    const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  }
}

// ------------------------------------------------------------------ airfoils and wing lofts
/** NACA 4-digit style section between chord fractions c0..c1. Returns upper & lower point lists [x, y] (x along chord). */
export function airfoil(m, p, t, n = 18, c0 = 0, c1 = 1) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const b = Math.PI * i / n, x = c0 + (c1 - c0) * (0.5 - 0.5 * Math.cos(b));
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc = 0, dy = 0;
    if (m > 0) { if (x < p) { yc = m / (p * p) * (2 * p * x - x * x); dy = 2 * m / (p * p) * (p - x); } else { yc = m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x); dy = 2 * m / ((1 - p) ** 2) * (p - x); } }
    const th = Math.atan(dy);
    up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]);
    lo.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  return { up, lo };
}
/**
 * Loft an airfoil along sections. Each section: { le: [x,y,z], chord, t (thickness/chord), twist (deg, + = nose up),
 * m, p (camber), chordDir (default +Z) }. The local "up" is chordDir × spanDir, so winglets and fins orient themselves.
 * opt: c0/c1 chord range (control surfaces cut out of / from the wing), n (points per surface), sub (extra sections
 * between keys, smooth), capTip / capRoot, flip (for a span that runs the other way).
 * Returns { geo, frames } – frames let you find hinge lines and tip positions.
 */
export function wingLoft(sections, opt = {}) {
  const c0 = opt.c0 ?? 0, c1 = opt.c1 ?? 1, n = opt.n ?? 16, sub = opt.sub ?? 1;
  // densify sections (Catmull-Rom on LE for smooth bends, linear on the rest)
  const keys = sections.map(s => ({ ...s, le: V(...s.le) }));
  const secs = [];
  for (let i = 0; i < keys.length; i++) {
    secs.push(keys[i]);
    if (i === keys.length - 1) break;
    const a = keys[i], b = keys[i + 1], pa = keys[i - 1] || a, pb = keys[i + 2] || b;
    for (let k = 1; k <= sub - 1; k++) {
      const t = k / sub, crv = new THREE.CatmullRomCurve3([pa.le, a.le, b.le, pb.le], false, 'centripetal');
      const le = keys.length > 2 && (opt.smooth ?? true) ? crv.getPoint((1 + t) / 3) : a.le.clone().lerp(b.le, t);
      const L = (x, y) => (x ?? 0) + ((y ?? 0) - (x ?? 0)) * t;
      secs.push({ le, chord: L(a.chord, b.chord), t: L(a.t, b.t), twist: L(a.twist, b.twist), m: L(a.m, b.m), p: L(a.p ?? 0.4, b.p ?? 0.4), chordDir: a.chordDir });
    }
  }
  const frames = secs.map((s, i) => {
    const prev = secs[Math.max(0, i - 1)].le, next = secs[Math.min(secs.length - 1, i + 1)].le;
    const span = next.clone().sub(prev).normalize();
    // chords keep their own direction (streamwise), even on swept spans; "up" is square to both
    const ch = s.chordDir ? V(...s.chordDir).normalize() : V(0, 0, 1);
    let up = V().crossVectors(ch, span).normalize();
    if (opt.flip) up.negate();
    const tw = (s.twist || 0) * Math.PI / 180;
    const ch2 = ch.clone().multiplyScalar(Math.cos(tw)).addScaledVector(up, -Math.sin(tw));
    const up2 = up.clone().multiplyScalar(Math.cos(tw)).addScaledVector(ch, Math.sin(tw));
    return { le: s.le, ch: ch2, up: up2, span, chord: s.chord, t: s.t };
  });
  const P = (f, x, y) => f.le.clone().addScaledVector(f.ch, x * f.chord).addScaledVector(f.up, y * f.chord);
  const pos = [], uv = [], idx = [];
  const strips = [];
  const prof = s => airfoil(s.m || 0, s.p ?? 0.4, s.t, n, c0, c1);
  // ring order: upper TE → LE, then lower LE → TE. Partial chords are split into upper / front face / lower strips.
  const ringOf = (f, s) => { const a = prof(s); const ur = a.up.slice().reverse(); return { up: ur.map(([x, y]) => P(f, x, y)), lo: a.lo.map(([x, y]) => P(f, x, y)), ux: ur.map(q => q[0]), lx: a.lo.map(q => q[0]) }; };
  const rings = frames.map((f, i) => ringOf(f, secs[i]));
  // u follows the true chord position: 0 = upper TE, 0.5 = LE, 1 = lower TE. v = span (0 root … 1 tip).
  const addStrip = (get, len, uOf) => {
    const base = pos.length / 3;
    rings.forEach((r, i) => { for (let j = 0; j < len; j++) { const p = get(r, j); pos.push(p.x, p.y, p.z); uv.push(uOf(r, j), i / (rings.length - 1)); } });
    gridIndex(rings.length, len, !!opt.flip, base, idx);
    strips.push(base);
  };
  const uU = (r, j) => 0.5 - 0.5 * r.ux[j], uL = (r, j) => 0.5 + 0.5 * r.lx[j];
  if (c0 <= 0) addStrip((r, j) => j <= n ? r.up[j] : r.lo[j - n], 2 * n + 1, (r, j) => j <= n ? uU(r, j) : uL(r, j - n));
  else { addStrip((r, j) => r.up[j], n + 1, uU); addStrip((r, j) => (j === 0 ? r.up[n] : r.lo[0]), 2, (r, j) => (j === 0 ? uU(r, n) : uL(r, 0))); addStrip((r, j) => r.lo[j], n + 1, uL); }
  // caps
  const cap = (r, f, outward) => {
    const base = pos.length / 3, L = r.up.length;
    for (let j = 0; j < L; j++) { const a = r.up[j], b = r.lo[L - 1 - j]; pos.push(a.x, a.y, a.z, b.x, b.y, b.z); uv.push(j / (L - 1), 1, j / (L - 1), 0); }
    for (let j = 0; j < L - 1; j++) {
      const a = base + j * 2, b = a + 1, c = a + 2, d = a + 3;
      if (outward !== !!opt.flip) idx.push(a, c, b, c, d, b); else idx.push(a, b, c, c, b, d);
    }
  };
  if (opt.capTip ?? true) cap(rings[rings.length - 1], frames[frames.length - 1], true);
  if (opt.capRoot) cap(rings[0], frames[0], false);
  const g = makeGeo(pos, null, uv, idx);
  return { geo: g, frames, P };
}

// ------------------------------------------------------------------ surfaces of revolution
/**
 * Revolve a profile [[r, z], ...] around the Z axis (or the axis given). opt: n, sx/sy (oval scale),
 * syLower (squash the lower half, e.g. flattened nacelles), a0/a1 (partial), flip.
 */
export function revolve(profile, opt = {}) {
  const n = opt.n ?? 32, a0 = opt.a0 ?? 0, a1 = opt.a1 ?? Math.PI * 2, full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
  const pos = [], uv = [], idx = [];
  const lenAcc = [0]; for (let i = 1; i < profile.length; i++) lenAcc.push(lenAcc[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  const tot = lenAcc[lenAcc.length - 1] || 1;
  profile.forEach(([r, z], i) => {
    for (let j = 0; j <= n; j++) {
      const a = a0 + (a1 - a0) * j / n, c = Math.cos(a), s = Math.sin(a);
      const y = r * s * (opt.sy ?? 1) * (s < 0 ? opt.syLower ?? 1 : 1);
      pos.push(r * c * (opt.sx ?? 1), y, z); uv.push(j / n, lenAcc[i] / tot);
    }
  });
  gridIndex(profile.length, n + 1, !opt.flip, 0, idx);
  const g = makeGeo(pos, null, uv, idx);
  if (full) weldSeam(g, profile.map((_, i) => [i * (n + 1), i * (n + 1) + n]));
  // points on the axis: give them the axis normal
  const nn = g.attributes.normal;
  profile.forEach(([r], i) => { if (r < 1e-5) for (let j = 0; j <= n; j++) { const k = i * (n + 1) + j; const sgn = i === 0 ? -1 : 1; nn.setXYZ(k, 0, 0, sgn * (opt.flip ? -1 : 1)); } });
  return g;
}
/** Rotate/translate a geometry built along Z so its axis points along dir, centred at pos. */
export function placeAxis(g, dir, pos) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
  g.applyQuaternion(q); g.translate(pos.x, pos.y, pos.z); return g;
}

// ------------------------------------------------------------------ thin plates (doors, panels)
/** Thin plate from an outline in its own (u, v) plane, extruded by thickness along w. Rounded corners optional. */
export function plate(outline, thick, basis) {
  const { o, u, v } = basis, w = V().crossVectors(u, v).normalize();
  const shape = new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, b)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 6 });
  const m = new THREE.Matrix4().makeBasis(u, v, w).setPosition(o);
  geo.applyMatrix4(m);
  return geo;
}
/** Rounded-rectangle outline helper. */
export function roundRect(w, h, r, seg = 4) {
  const pts = [], cs = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, Math.PI * 1.5]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= seg; i++) { const a = a0 + i / seg * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return pts;
}

// ------------------------------------------------------------------ baked ambient occlusion
/**
 * Cheap, good-looking AO: every mesh gets a vertex colour from (a) analytic sphere occluders that belong to
 * *other* parts (wing over nacelle, fuselage beside wing root, gear bays) and (b) a soft sky/ground term.
 * Meshes opt out with userData.noAO. Spheres: [{ c: Vector3, r, part }].
 */
export function bakeAO(root, spheres, strength = 1) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const p = V(), n = V(), d = V(), nm = new THREE.Matrix3();
  root.traverse(o => {
    if (!o.isMesh || o.userData.noAO) return;
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m);
    const col = new Float32Array(P.count * 3), part = o.userData.part;
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      let occ = 0;
      for (const s of spheres) {
        if (s.part === part) continue;
        d.subVectors(s.c, p); const dist = d.length(); if (dist < 1e-4) continue;
        const cos = d.dot(n) / dist; if (cos <= 0) continue;
        occ += cos * Math.min(1, (s.r * s.r) / (dist * dist));
      }
      let ao = 1 - Math.min(0.55, occ * 0.55 * strength);
      ao *= 0.8 + 0.2 * (0.5 + 0.5 * n.y);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  });
}
/** Spheres along a loft's axis (for AO). */
export function loftSpheres(loft, part, step = 1.2, scale = 0.95) {
  const out = [];
  for (let z = loft.z0 + step / 2; z < loft.z1; z += step) {
    const W = loft.W(z), h = (loft.T(z) - loft.B(z)) / 2; if (W < 0.05) continue;
    out.push({ c: V(loft.cx(z), (loft.T(z) + loft.B(z)) / 2, z), r: Math.min(W, h) * scale, part });
  }
  return out;
}

// ------------------------------------------------------------------ tubes (skids, wires, exhausts, bent struts)
/** Sweep a circle (radius r, or r(t) function) along a smooth path through the given points. */
export function tube(points, r, opt = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => p.clone ? p.clone() : V(...p)), false, 'centripetal', 0.5);
  const segs = opt.segs ?? Math.max(4, points.length * 8), n = opt.n ?? 10;
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, P = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], rr = typeof r === 'function' ? r(t) : r;
    for (let j = 0; j <= n; j++) { const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(P.x + rr * (c * N.x + s * B.x), P.y + rr * (c * N.y + s * B.y), P.z + rr * (c * N.z + s * B.z)); uv.push(j / n, t); }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = makeGeo(pos, null, uv, idx);
  weldSeam(g, Array.from({ length: segs + 1 }, (_, i) => [i * (n + 1), i * (n + 1) + n]));
  // make sure normals point outward (flip if the frame handedness made them inward)
  const p0 = V().fromBufferAttribute(g.attributes.position, 0), c0 = curve.getPointAt(0), n0 = V().fromBufferAttribute(g.attributes.normal, 0);
  if (n0.dot(p0.sub(c0)) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}
