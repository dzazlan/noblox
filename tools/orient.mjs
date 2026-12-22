import * as THREE from 'three';
import { Loft, wingLoft, revolve, skinQuad, skinRound, mirrorX } from '../src/flight/craft/geom.js';
const tri = (g) => { // fraction of triangles whose geometric normal agrees with stored vertex normal
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array; let ok = 0, tot = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i+1]); c.fromBufferAttribute(p, ix[i+2]);
    const f = b.clone().sub(a).cross(c.clone().sub(a)); if (f.length() < 1e-9) continue; nn.fromBufferAttribute(n, ix[i]); tot++; if (f.dot(nn) > 0) ok++; }
  return (ok / tot).toFixed(3);
};
const L = new Loft([{ z: -5, T: 0, B: 0, W: 0 }, { z: -3, T: 1, B: -1, W: 1 }, { z: 3, T: 1, B: -1, W: 1 }, { z: 5, T: 0.5, B: 0.3, W: 0 }]);
const g = L.geometry({ nA: 24, nZ: 20 });
const p = g.attributes.position, n = g.attributes.normal; let out = 0;
for (let i = 0; i < p.count; i++) if (p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) >= -1e-6) out++;
console.log('loft outward', out / p.count, 'tri agree', tri(g));
const w = wingLoft([{ le: [0, 0, 0], chord: 2, t: .12 }, { le: [5, 0.3, 1], chord: 1, t: .1 }], { n: 10 });
const wp = w.geo.attributes.position, wn = w.geo.attributes.normal; let up = 0, cnt = 0;
for (let i = 0; i < wp.count; i++) { if (wp.getX(i) > 4.9) continue; cnt++; } 
console.log('wing tri agree', tri(w.geo), 'frame up', w.frames[0].up.toArray().map(v => v.toFixed(2)));
// upper surface vertex 5 (first strip row0 j=5 is upper), normal y should be > 0
console.log('upper normal y', wn.getY(5).toFixed(2), 'lower normal y', wn.getY(15).toFixed(2));
const wm = mirrorX(w.geo); console.log('mirror tri agree', tri(wm), 'upper y', wm.attributes.normal.getY(5).toFixed(2));
const wp2 = wingLoft([{ le: [0, 0, 0], chord: 2, t: .12 }, { le: [5, 0.3, 1], chord: 1, t: .1 }], { n: 10, c0: 0.7 });
console.log('partial tri agree', tri(wp2.geo));
const fin = wingLoft([{ le: [0, 0, 0], chord: 2, t: .1 }, { le: [0, 4, 2], chord: 1, t: .1 }], { n: 10 });
console.log('fin up', fin.frames[0].up.toArray().map(v => v.toFixed(2)), 'tri', tri(fin.geo), 'n5x', fin.geo.attributes.normal.getX(5).toFixed(2));
const r = revolve([[0, -1], [0.5, -0.8], [1, 0], [0.5, 0.8], [0, 1]], { n: 16 });
const rp = r.attributes.position, rn = r.attributes.normal; out = 0;
for (let i = 0; i < rp.count; i++) if (rp.getX(i) * rn.getX(i) + rp.getY(i) * rn.getY(i) + 0.0001 >= 0) out++;
console.log('revolve outward', (out / rp.count).toFixed(3), 'tri', tri(r));
const q = skinQuad(L, [[-1, 2.6], [1, 2.6], [1, 3.4], [-1, 3.4]]); console.log('quad n', q.attributes.normal.getX(0).toFixed(2), q.attributes.normal.getY(0).toFixed(2), 'tri', tri(q));
const s = skinRound(L, 0, 1.4, .2, .15); console.log('round n', s.attributes.normal.getX(0).toFixed(2), 'tri', tri(s));
