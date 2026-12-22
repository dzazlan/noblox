import { Loft, skinQuad } from '../src/flight/craft/geom.js';
const ZN = -18.8, d = x => ZN + x, S = (x, T, B, W) => ({ z: d(x), T, B, W });
const fus = new Loft([S(0, -0.3, -0.4, 0), S(0.25, 0.05, -0.78, 0.5), S(0.6, 0.28, -1.08, 0.82), S(1.1, 0.55, -1.36, 1.12), S(1.8, 0.9, -1.6, 1.4), S(2.6, 1.25, -1.8, 1.62), S(3.5, 1.6, -1.94, 1.8), S(4.5, 1.88, -2.03, 1.92), S(5.6, 2.03, -2.07, 1.97), S(6.8, 2.07, -2.07, 1.975), S(25.6, 2.07, -2.07, 1.975)]);
const phi = (x, y) => { const z = d(x), T = fus.T(z), B = fus.B(z), yc = (T + B) / 2, h = (T - B) / 2; return Math.acos(Math.max(-1, Math.min(1, (y - yc) / h))); };
const A = p => Math.PI - p;
const panes = [
  [[1.98, 0.04], [2.3, phi(2.3, 0.62)], [2.98, phi(2.98, 1.28)], [2.86, 0.04]],
  [[2.36, phi(2.36, 0.6)], [3.18, phi(3.18, 0.5)], [3.36, phi(3.36, 1.32)], [3.04, phi(3.04, 1.3)]],
  [[3.27, phi(3.27, 0.5)], [4.12, phi(4.12, 0.52)], [4.16, phi(4.16, 1.2)], [3.46, phi(3.46, 1.33)]]];
for (const pn of panes) {
  console.log(pn.map(([x, f]) => `(${x}, φ${f.toFixed(2)})`).join(' '));
  const g = skinQuad(fus, pn.map(([x, f]) => [d(x), A(f)]));
  const p = g.attributes.position; const xs = [], ys = [];
  for (let i = 0; i < p.count; i++) { xs.push(p.getX(i)); ys.push(p.getY(i)); }
  console.log('  x', Math.min(...xs).toFixed(2), Math.max(...xs).toFixed(2), ' y', Math.min(...ys).toFixed(2), Math.max(...ys).toFixed(2));
}
