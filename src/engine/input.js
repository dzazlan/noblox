// Unified input: keyboard + mouse (desktop) and multi-touch joystick/buttons (iPad).
export class Input {
  constructor(canvas, ui) {
    this.canvas = canvas; this.ui = ui;
    this.keys = new Set();
    this.move = { x: 0, y: 0 };
    this.look = { dx: 0, dy: 0 };
    this.jumpHeld = false; this._jump = false; this._use = false; this._pause = false;
    this.sprintToggle = false;
    this.enabled = true;
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.joyId = null; this.camId = null; this.camLast = null;
    this.sensitivity = 1;

    addEventListener('keydown', e => {
      if (e.repeat) { if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
      this.keys.add(e.code);
      if (e.code === 'Space') { this._jump = true; this.jumpHeld = true; e.preventDefault(); }
      if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') this._use = true;
      if (e.code === 'Escape' || e.code === 'KeyP') this._pause = true;
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code === 'Space') this.jumpHeld = false; });
    addEventListener('blur', () => { this.keys.clear(); this.jumpHeld = false; });

    // Desktop mouse look: pointer lock, with drag fallback
    canvas.addEventListener('mousedown', () => {
      if (!this.enabled || this.isTouch) return;
      if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
        try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* ignore */ }
      }
      this.dragging = true;
    });
    addEventListener('mouseup', () => { this.dragging = false; });
    addEventListener('mousemove', e => {
      if (!this.enabled) return;
      if (document.pointerLockElement === canvas || this.dragging) {
        this.look.dx += e.movementX * 0.0026 * this.sensitivity;
        this.look.dy += e.movementY * 0.0026 * this.sensitivity;
      }
    });
    canvas.addEventListener('wheel', e => { this.zoom = (this.zoom || 0) + Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });

    this.bindTouch();
  }

  bindTouch() {
    const { joy, knob, jump, use, run, pause } = this.ui;
    const opts = { passive: false };
    const joyCenter = () => { const r = joy.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
    const setJoy = (t) => {
      const c = joyCenter();
      let dx = t.clientX - c.x, dy = t.clientY - c.y;
      const len = Math.hypot(dx, dy), max = c.r * 0.8;
      if (len > max) { dx *= max / len; dy *= max / len; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / max, ny = -dy / max;
      const m = Math.hypot(nx, ny);
      const dead = 0.12;
      const k = m < dead ? 0 : (m - dead) / (1 - dead) / m;
      this.move.x = nx * k; this.move.y = ny * k;
      this.touchRun = m > 0.92;
    };
    const releaseJoy = () => { this.joyId = null; knob.style.transform = ''; this.move.x = 0; this.move.y = 0; this.touchRun = false; };

    const onStart = e => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        const leftSide = t.clientX < innerWidth * 0.42 && t.clientY > innerHeight * 0.35;
        if (leftSide && this.joyId === null) { this.joyId = t.identifier; setJoy(t); }
        else if (this.camId === null) { this.camId = t.identifier; this.camLast = { x: t.clientX, y: t.clientY }; }
      }
      e.preventDefault();
    };
    const onMove = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyId) setJoy(t);
        if (t.identifier === this.camId) {
          this.look.dx += (t.clientX - this.camLast.x) * 0.0065 * this.sensitivity;
          this.look.dy += (t.clientY - this.camLast.y) * 0.0055 * this.sensitivity;
          this.camLast = { x: t.clientX, y: t.clientY };
        }
      }
      e.preventDefault();
    };
    const onEnd = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyId) releaseJoy();
        if (t.identifier === this.camId) this.camId = null;
      }
    };
    // Only touches that land on the 3D view itself (menus and buttons sit above it)
    const surface = this.canvas;
    surface.addEventListener('touchstart', onStart, opts);
    surface.addEventListener('touchmove', onMove, opts);
    surface.addEventListener('touchend', onEnd);
    surface.addEventListener('touchcancel', onEnd);

    const press = (el, down, up) => {
      el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); down(); }, opts);
      el.addEventListener('touchend', e => { e.preventDefault(); el.classList.remove('down'); up && up(); }, opts);
      el.addEventListener('touchcancel', () => { el.classList.remove('down'); up && up(); });
      el.addEventListener('mousedown', e => { e.stopPropagation(); down(); });
      el.addEventListener('mouseup', () => up && up());
    };
    press(jump, () => { this._jump = true; this.jumpHeld = true; }, () => { this.jumpHeld = false; });
    press(use, () => { this._use = true; });
    press(run, () => { this.sprintToggle = !this.sprintToggle; run.classList.toggle('on', this.sprintToggle); });
    press(pause, () => { this._pause = true; });
  }

  update() {
    if (this.joyId === null) {
      let x = 0, y = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      const l = Math.hypot(x, y) || 1;
      this.move.x = x / l; this.move.y = y / l;
    }
    if (this.keys.has('KeyQ')) this.look.dx -= 0.04;
  }
  get sprint() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.sprintToggle || this.touchRun; }
  consumeJump() { const j = this._jump; this._jump = false; return j; }
  consumeUse() { const u = this._use; this._use = false; return u; }
  consumePause() { const p = this._pause; this._pause = false; return p; }
  consumeLook() { const l = { ...this.look }; this.look.dx = 0; this.look.dy = 0; return l; }
  reset() { this._jump = this._use = this._pause = false; this.look.dx = this.look.dy = 0; this.move.x = this.move.y = 0; }
}
