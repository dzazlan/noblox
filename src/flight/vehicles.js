// Sky Islands – airport ground vehicles (tug, fuel truck, follow-me car, baggage cart). Aircraft live in ./craft/.
// Forward is -Z, wheels on y = 0.
import * as THREE from 'three';
const lam = c => new THREE.MeshLambertMaterial({ color: c });
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const box = (w, h, d, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.castShadow = true; b.receiveShadow = true; return b; };
const cyl = (r1, r2, h, m, seg = 16) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); c.castShadow = true; return c; };
/** Airport ground vehicles (drivable or parked). Forward -Z, wheels on y = 0. */
export function buildGroundVehicle(kind, liv = { body: '#ffd23f', stripe: '#2b2f36', tail: '#ff7a3a' }) {
  const g = new THREE.Group();
  const paint = std(kind === 'fuel' ? '#f4f6fa' : kind === 'followme' ? '#ffd23f' : liv.body, { roughness: 0.5 });
  const dark = std('#24282f'), glass = std('#20384f', { metalness: 0.4, roughness: 0.15 }), metal = std('#c7ccd4', { metalness: 0.55, roughness: 0.3 });
  const wheels = [];
  const wheel = (x, z, r) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.8, 14), dark); w.rotation.z = Math.PI / 2; w.position.set(x, r, z); w.castShadow = true; g.add(w); wheels.push(w); };
  const chk = c => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16; const x = cv.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#111' : c; x.fillRect(i * 8, 0, 8, 8); x.fillStyle = i % 2 ? c : '#111'; x.fillRect(i * 8, 8, 8, 8); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t }); };
  if (kind === 'tug') {
    const b = box(2.4, 1.1, 4.2, paint); b.position.y = 0.95; g.add(b);
    const cab = box(1.6, 1.1, 1.4, paint); cab.position.set(0, 2.05, 0.8); g.add(cab);
    const win = box(1.62, 0.6, 1.2, glass); win.position.set(0, 2.15, 0.8); g.add(win);
    const bar = box(0.2, 0.2, 3, metal); bar.position.set(0, 0.6, -3.3); g.add(bar);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff9a2a' })); beacon.position.set(0, 2.75, 0.8); g.add(beacon); g.userData.beacon = beacon;
    for (const [x, z] of [[-1.2, -1.4], [1.2, -1.4], [-1.2, 1.4], [1.2, 1.4]]) wheel(x, z, 0.5);
  } else if (kind === 'fuel') {
    const cab = box(2.4, 2.2, 2.2, std('#ff7a3a')); cab.position.set(0, 1.6, -3.2); g.add(cab);
    const win = box(2.42, 0.8, 1.6, glass); win.position.set(0, 2.1, -3.3); g.add(win);
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 4.6, 6, 16), paint); tank.rotation.x = Math.PI / 2; tank.position.set(0, 1.9, 0.9); tank.castShadow = true; g.add(tank);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.5, 16), std('#ff7a3a')); band.rotation.x = Math.PI / 2; band.position.set(0, 1.9, 0.9); g.add(band);
    for (const [x, z] of [[-1.1, -3], [1.1, -3], [-1.1, 1.4], [1.1, 1.4], [-1.1, 2.6], [1.1, 2.6]]) wheel(x, z, 0.55);
  } else if (kind === 'followme') {
    const b = box(2, 0.9, 4.2, paint); b.position.y = 0.85; g.add(b);
    const top = box(1.8, 0.8, 2.2, paint); top.position.set(0, 1.65, 0.3); g.add(top);
    const win = box(1.82, 0.5, 2, glass); win.position.set(0, 1.7, 0.3); g.add(win);
    const sign = box(1.6, 0.5, 0.12, chk('#ffd23f')); sign.position.set(0, 2.35, 0.3); g.add(sign);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff9a2a' })); beacon.position.set(0, 2.7, 0.3); g.add(beacon); g.userData.beacon = beacon;
    for (const [x, z] of [[-1, -1.4], [1, -1.4], [-1, 1.4], [1, 1.4]]) wheel(x, z, 0.4);
  } else if (kind === 'cart') {
    const b = box(1.6, 0.25, 2.6, metal); b.position.y = 0.6; g.add(b);
    for (let i = 0; i < 3; i++) { const bag = box(0.6, 0.45, 0.8, std(['#3a9bff', '#ff4b4b', '#4fd16a'][i])); bag.position.set(-0.3 + (i % 2) * 0.6, 0.95, -0.7 + i * 0.7); g.add(bag); }
    for (const [x, z] of [[-0.7, -1], [0.7, -1], [-0.7, 1], [0.7, 1]]) wheel(x, z, 0.25);
  }
  g.userData.wheels = wheels;
  return g;
}
