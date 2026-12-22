// Dev-only QC viewer: front / side / top / rear / perspective + close-ups of one aircraft.
// /tools/craft.html?id=twinjet&liv=sky&gear=1&flaps=0&w=2400&h=1500
import * as THREE from 'three';
import { AIRCRAFT, LIVERIES } from '../src/flight/data.js';
import { buildAircraft, skyEnvironment } from '../src/flight/craft/index.js';
const q = new URLSearchParams(location.search);
const W = +(q.get('w') || 2400), H = +(q.get('h') || 1500);
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
const sc = new THREE.Scene(); sc.background = new THREE.Color('#9fd2f5'); sc.environment = skyEnvironment(r);
sc.add(new THREE.HemisphereLight('#ffffff', '#5a7a6a', 0.9));
const sun = new THREE.DirectionalLight('#fff3dc', 2.2); sun.position.set(40, 70, 30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 }); sun.shadow.bias = -0.0004; sc.add(sun);
const ac = AIRCRAFT.find(a => a.id === (q.get('id') || 'twinjet')), liv = LIVERIES.find(l => l.id === (q.get('liv') || 'sky'));
const t0 = performance.now();
const plane = buildAircraft(ac, liv);
const buildMs = performance.now() - t0;
const gh = plane.userData.gearH ?? ac.gearH;
plane.position.y = gh; sc.add(plane);
if (plane.userData.restPitch && q.get('rest') !== '0') { const pz = plane.userData.restPivotZ, piv = new THREE.Group(); piv.position.set(0, 0, pz); piv.rotation.x = plane.userData.restPitch; sc.remove(plane); plane.position.set(0, gh, -pz); piv.add(plane); sc.add(piv); }
if (plane.userData.setGear) plane.userData.setGear(+(q.get('gear') ?? 1));
if (plane.userData.setControls) plane.userData.setControls({ pitch: +(q.get('pitch') || 0), roll: +(q.get('roll') || 0), yaw: +(q.get('yaw') || 0), flaps: +(q.get('flaps') || 0), spoiler: +(q.get('spoiler') || 0) });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#8a9096', roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; if (q.get('ground') !== '0') sc.add(ground);
const box = new THREE.Box3().setFromObject(plane), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
let tris = 0; plane.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
const views = [];
const ortho = (dir, up, w, h) => { const c = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 500); c.position.copy(ctr).addScaledVector(dir, 150); c.up.copy(up); c.lookAt(ctr); return c; };
const span = Math.max(size.x, size.z) * 1.08;
const cell = (cw, ch) => cw / ch;
const zoom = q.get('zoom') ? q.get('zoom').split(',').map(Number) : null;
const L = [ // [camera, x, y, w, h, label]
  ['side', 0, 0, 0.5, 0.36], ['front', 0.5, 0, 0.25, 0.36], ['rear', 0.75, 0, 0.25, 0.36],
  ['top', 0, 0.36, 0.5, 0.64], ['persp', 0.5, 0.36, 0.5, 0.32], ['persp2', 0.5, 0.68, 0.5, 0.32],
];
for (const [k, x, y, w, h] of L) {
  const asp = (w * W) / (h * H); let cam;
  if (k === 'side') { const ww = size.z * 1.06; cam = ortho(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), ww, ww / asp); cam.position.y = ctr.y + (ww / asp) * 0.12; }
  if (k === 'front') { const ww = size.x * 1.06; cam = ortho(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), ww, ww / asp); }
  if (k === 'rear') { const ww = size.x * 1.06; cam = ortho(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), ww, ww / asp); }
  if (k === 'top') { const hh = size.z * 1.06; cam = ortho(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), hh * asp, hh); }
  if (k === 'persp' || k === 'persp2') {
    cam = new THREE.PerspectiveCamera(30, asp, 0.1, 1000);
    const dd = span * 1.25;
    if (k === 'persp') cam.position.set(ctr.x - dd * 0.75, ctr.y + dd * 0.22, ctr.z - dd * 0.62); else cam.position.set(ctr.x + dd * 0.6, ctr.y + dd * 0.12, ctr.z + dd * 0.55);
    cam.lookAt(ctr);
  }
  views.push({ cam, x, y, w, h, k });
}
if (zoom) { // close-up: zoom=x,y,z,dist,yawDeg,pitchDeg,fov
  views.length = 0;
  const [zx, zy, zz, dist, yaw, pitch, fov] = zoom; const cam = new THREE.PerspectiveCamera(fov || 35, W / H, 0.05, 500);
  const yr = yaw * Math.PI / 180, pr = pitch * Math.PI / 180;
  const tgt = new THREE.Vector3(zx, zy + gh, zz);
  cam.position.copy(tgt).add(new THREE.Vector3(Math.sin(yr) * Math.cos(pr), Math.sin(pr), Math.cos(yr) * Math.cos(pr)).multiplyScalar(dist)); cam.lookAt(tgt);
  views.push({ cam, x: 0, y: 0, w: 1, h: 1, k: 'zoom' });
}
r.setScissorTest(true);
for (const v of views) {
  const px = v.x * W, py = (1 - v.y - v.h) * H, pw = v.w * W, ph = v.h * H;
  r.setViewport(px, py, pw, ph); r.setScissor(px, py, pw, ph);
  sc.background = new THREE.Color(v.k.startsWith('persp') || v.k === 'zoom' ? '#9fd2f5' : '#c9d6e2');
  ground.visible = v.k.startsWith('persp') || v.k === 'zoom';
  r.render(sc, v.cam);
}
window.__info = { tris: Math.round(tris), size: size.toArray().map(v => +v.toFixed(2)), buildMs: Math.round(buildMs), minY: +box.min.y.toFixed(3) };
document.title = 'done';
