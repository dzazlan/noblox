// Sky Islands – (4) clean aviation HUD: speed / altitude / heading / vertical speed, artificial horizon,
// status chips, minimap, throttle lever, mission tracker, and the touch buttons for each mode.
import * as THREE from 'three';
import { AIRPORTS, WORLD, SMOKE_COLORS, terrainHeight, fits } from './data.js';
import { pitchOf, bankOf } from './physics.js';

export function buildHud(g) {
  const hud = g.ui.hud; hud.classList.add('flight');
  let el = hud.querySelector('#fhud');
  if (!el) { el = document.createElement('div'); el.id = 'fhud'; hud.appendChild(el); }
  el.style.display = '';
  el.innerHTML = `
    <div class="fins"><div><small>SPEED</small><b id="fspd">0</b><i>kt</i></div><div><small>ALT</small><b id="falt">0</b><i>ft</i></div><div><small>HDG</small><b id="fhdg">0</b><i>°</i></div><div><small>V/S</small><b id="fvs">0</b><i>fpm</i></div></div>
    <div class="fchips" id="fchips"></div>
    <div class="fwarn" id="fwarn"></div>
    <canvas id="fmap" width="180" height="180"></canvas>
    <canvas id="fadi" width="160" height="160"></canvas>
    <div class="fmis" id="fmis"></div>
    <div class="fthr"><small>THROTTLE</small><div class="ftrack" id="ftrack"><i id="ffill"></i><b id="fknob"></b></div><span id="fthrv">0%</span></div>
    <div class="fbtns" id="fbtns"></div>`;
  g.ui.fhud = el;
  const track = el.querySelector('#ftrack');
  const setFrom = e => { const r = track.getBoundingClientRect(); g.throttle = THREE.MathUtils.clamp(1 - (e.clientY - r.top) / r.height, 0, 1); g.cruise = g.cruise && g.ac.kind === 'heli'; setThrottle(g, g.throttle); };
  track.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); track.setPointerCapture(e.pointerId); g.thrDrag = true; setFrom(e); });
  track.addEventListener('pointermove', e => { if (g.thrDrag) setFrom(e); });
  for (const ev of ['pointerup', 'pointercancel']) track.addEventListener(ev, () => { g.thrDrag = false; });
  drawMapBase(g);
  setButtons(g);
  setThrottle(g, 0);
}

const BTN = {
  engine: ['🔑', 'Engine', 'big'], gear: ['⚙️', 'Gear'], flaps: ['🪶', 'Flaps'], brake: ['🛑', 'Brake', 'hold'], reverse: ['↩️', 'Reverse'],
  cruise: ['🅰️', 'Cruise'], rudL: ['⬅️', 'Rudder', 'hold'], rudR: ['➡️', 'Rudder', 'hold'], cam: ['🎥', 'Camera'], walk: ['🚶', 'Get out'],
  smoke: ['💨', 'Smoke'], smokec: ['🎨', 'Colour'], board: ['✈️', 'Get in', 'big'], horn: ['📯', 'Horn'],
};
export function setButtons(g) {
  const el = g.ui.fhud, box = el.querySelector('#fbtns');
  let list;
  if (g.walking) list = ['board', 'cam'];
  else if (g.ac.kind === 'car') list = ['brake', 'horn', 'cam', 'walk'];
  else if (g.ac.kind === 'heli') list = ['engine', 'cruise', 'rudL', 'rudR', 'cam', 'walk'];
  else list = ['engine', 'gear', 'flaps', 'brake', 'reverse', 'cruise', 'rudL', 'rudR', 'cam', 'walk', ...(g.ac.smoke ? ['smoke', 'smokec'] : [])];
  box.innerHTML = list.map(f => `<button data-f="${f}" class="fb ${BTN[f][2] || ''}">${BTN[f][0]}<small>${BTN[f][1]}</small></button>`).join('');
  box.style.gridTemplateColumns = `repeat(${Math.min(5, list.length)}, 64px)`;
  el.querySelector('.fthr').style.display = g.walking || g.ac.kind === 'car' ? 'none' : '';
  el.querySelector('#fadi').style.display = g.walking || g.ac.kind === 'car' ? 'none' : '';
  box.querySelectorAll('.fb').forEach(b => {
    const f = b.dataset.f;
    b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (f === 'brake') g.brake = true; else if (f === 'rudL') g.rudL = true; else if (f === 'rudR') g.rudR = true; else g.press(f);
      g.hudSig = null;
    });
    const up = () => { if (f === 'brake') g.brake = false; if (f === 'rudL') g.rudL = false; if (f === 'rudR') g.rudR = false; g.hudSig = null; };
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, up);
  });
  g.hudSig = null;
}
export function setThrottle(g, v) {
  const el = g.ui.fhud; if (!el) return;
  el.querySelector('#ffill').style.height = (v * 100) + '%';
  el.querySelector('#fknob').style.bottom = `calc(${v * 100}% - 14px)`;
  el.querySelector('#fthrv').textContent = Math.round(v * 100) + '%';
}
function drawMapBase(g) {
  const c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d');
  x.fillStyle = '#2a8fc4'; x.fillRect(0, 0, 180, 180);
  const sc = 180 / WORLD;
  for (let py = 0; py < 180; py += 2) for (let px = 0; px < 180; px += 2) {
    const h = terrainHeight((px - 90) / sc, (py - 90) / sc);
    if (h > 0) { x.fillStyle = h < 4 ? '#ecd9a0' : h < 150 ? '#5fb04a' : '#8c7a6a'; x.fillRect(px, py, 2, 2); }
  }
  x.font = 'bold 10px system-ui'; x.textAlign = 'center';
  for (const ap of AIRPORTS) { const px = 90 + ap.x * sc, py = 90 + ap.z * sc; x.fillStyle = fits(g.ac, ap) ? '#ffd23f' : 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(px, py, 3.5, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.fillText(ap.id, px, py - 6); }
  g.mapBase = c;
}
function drawHorizon(g) {
  const cv = g.ui.fhud.querySelector('#fadi'), x = cv.getContext('2d'), R = 72;
  const pitch = pitchOf(g.q), bank = bankOf(g.q);
  x.clearRect(0, 0, 160, 160);
  x.save(); x.beginPath(); x.arc(80, 80, R, 0, Math.PI * 2); x.clip();
  x.translate(80, 80); x.rotate(bank); const off = pitch * 180 / Math.PI * 2.2;
  x.fillStyle = '#3d9be0'; x.fillRect(-160, -320 + off, 320, 320);
  x.fillStyle = '#9a6a3e'; x.fillRect(-160, off, 320, 320);
  x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(-100, off); x.lineTo(100, off); x.stroke();
  x.lineWidth = 1.5; x.font = 'bold 9px system-ui'; x.fillStyle = '#fff'; x.textAlign = 'center';
  for (const d of [-20, -10, 10, 20]) { const y = off - d * 2.2; const w = d % 20 === 0 ? 28 : 16; x.beginPath(); x.moveTo(-w, y); x.lineTo(w, y); x.stroke(); x.fillText(Math.abs(d), w + 10, y + 3); }
  x.restore();
  x.strokeStyle = '#ffd23f'; x.lineWidth = 4; x.beginPath(); x.moveTo(40, 80); x.lineTo(68, 80); x.lineTo(74, 88); x.moveTo(120, 80); x.lineTo(92, 80); x.lineTo(86, 88); x.stroke();
  x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(80, 80, 3, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 4; x.beginPath(); x.arc(80, 80, R, 0, Math.PI * 2); x.stroke();
}

export function renderHud(g, dt) {
  const el = g.ui.fhud; if (!el) return;
  const subject = g.walking ? g.walker.pos : g.pos;
  const kt = (g.walking ? g.walker.speed : g.vel.length()) * 1.944, alt = (subject.y - (g.walking ? 0 : g.ac.gearH)) * 3.281, vs = (g.walking ? 0 : g.vel.y) * 196.85;
  el.querySelector('#fspd').textContent = Math.round(kt);
  el.querySelector('#falt').textContent = Math.max(0, Math.round(alt));
  el.querySelector('#fhdg').textContent = String(Math.round(g.heading)).padStart(3, '0');
  el.querySelector('#fvs').textContent = Math.round(vs / 10) * 10;
  let warn = '';
  if (g.walking) warn = g.nearVehicle() ? '✈️ Tap GET IN to climb aboard' : '';
  else if (g.stall) warn = '⚠️ STALL — push the nose down and add throttle';
  else if (!g.onGround && !g.gear && g.ac.kind === 'plane' && g.pos.y - Math.max(0, terrainHeight(g.pos.x, g.pos.z)) < 120 && g.vel.y < -1) warn = '⚙️ Gear is up!';
  else if (!g.engine && g.onGround && g.ac.kind !== 'car' && g.time < 30) warn = '🔑 Tap ENGINE, then push the THROTTLE up';
  else if (g.ac.kind === 'car' && g.time < 8) warn = '🕹️ Push the stick up to drive, left/right to steer';
  else if (g.onGround && !g.floating && g.engine && g.ac.kind === 'plane' && g.throttle > 0.5 && g.vel.length() > g.ac.rotate * 0.92) warn = '⬆️ Pull up on the stick to take off!';
  else if (g.floating && g.engine && g.vel.length() > g.ac.rotate * 0.92) warn = '⬆️ Pull up to lift off the water!';
  const w = el.querySelector('#fwarn'); if (w.textContent !== warn) { w.textContent = warn; w.classList.toggle('show', !!warn); }
  const sig = [g.engine, g.gear, g.flaps, g.reverse, g.cruise, g.brake, g.rudL, g.rudR, g.smokeOn, g.camMode, g.walking, g.floating, g.onGround].join();
  if (sig !== g.hudSig) {
    g.hudSig = sig;
    const on = { engine: g.engine, gear: g.gear, flaps: g.flaps > 0, reverse: g.reverse, cruise: g.cruise, brake: g.brake, rudL: g.rudL, rudR: g.rudR, smoke: g.smokeOn, cam: g.camMode > 0 };
    el.querySelectorAll('.fb').forEach(b => b.classList.toggle('on', !!on[b.dataset.f]));
    const fl = el.querySelector('[data-f=flaps] small'); if (fl) fl.textContent = `Flaps ${g.flaps}`;
    const chips = [];
    if (!g.walking && g.ac.kind !== 'car') {
      chips.push(`<span class="${g.engine ? 'ok' : 'off'}">ENG ${g.engine ? 'ON' : 'OFF'}</span>`);
      if (g.ac.kind === 'plane') { chips.push(`<span class="${g.gear ? 'ok' : 'mid'}">GEAR ${g.gear ? 'DOWN' : 'UP'}</span>`, `<span>FLAPS ${g.flaps}</span>`); }
      if (g.cruise) chips.push('<span class="ap">CRUISE</span>');
      if (g.floating) chips.push('<span class="ap">ON WATER</span>');
      if (g.brake) chips.push('<span class="off">BRAKE</span>');
    } else if (g.walking) chips.push('<span class="ap">ON FOOT 🚶</span>');
    else chips.push('<span class="ap">DRIVING 🚗</span>');
    el.querySelector('#fchips').innerHTML = chips.join('');
  }
  // mission tracker
  const m = g.mission, mis = el.querySelector('#fmis');
  if (m) {
    const t = m.target, d = Math.hypot(subject.x - t.x, subject.z - t.z);
    const brg = (Math.atan2(t.x - subject.x, -(t.z - subject.z)) * 180 / Math.PI + 360) % 360, rel = ((brg - g.heading + 540) % 360) - 180;
    mis.innerHTML = `<b>${m.def.emoji} ${m.def.name}</b><span>${m.text}</span>${m.done ? '' : `<i style="transform:rotate(${rel}deg)">⬆️</i><em>${d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'}</em>`}`;
    mis.style.display = '';
  } else mis.style.display = 'none';
  g.adiT = (g.adiT || 0) - dt;
  if (g.adiT <= 0 && !g.walking && g.ac.kind !== 'car') { g.adiT = 1 / 20; drawHorizon(g); }
  g.mapT = (g.mapT || 0) - dt;
  if (g.mapT <= 0) {
    g.mapT = 0.2;
    const cv = el.querySelector('#fmap'), x = cv.getContext('2d'), sc = 180 / WORLD;
    x.drawImage(g.mapBase, 0, 0);
    if (m && !m.done) { x.fillStyle = '#ff4b4b'; x.beginPath(); x.arc(90 + m.target.x * sc, 90 + m.target.z * sc, 4, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#fff'; x.stroke(); }
    const px = 90 + subject.x * sc, py = 90 + subject.z * sc, h = g.heading * Math.PI / 180;
    x.save(); x.translate(px, py); x.rotate(h); x.fillStyle = '#ffd23f'; x.strokeStyle = '#12304a'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(0, -8); x.lineTo(5, 6); x.lineTo(0, 3); x.lineTo(-5, 6); x.closePath(); x.fill(); x.stroke(); x.restore();
  }
}
export { SMOKE_COLORS };
