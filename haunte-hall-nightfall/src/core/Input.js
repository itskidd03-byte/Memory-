/**
 * Input.js — touch joystick, action buttons, keyboard and camera drag.
 * Landscape Android first, desktop keyboard also supported.
 */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.x = 0;
    this.z = 0;
    this.sprint = false;
    this._pressed = new Set();
    this.onAction = () => {};
    this.onTap = () => {};
    this.onHover = () => {};
    this.onCamera = () => {};
    this.onZoom = () => {};
    this.joystick = null;
    this.stick = null;
    this._joyPointer = null;
    this._pointers = new Map();
    this._drag = null;
    this._pinchDist = 0;
    this._swallowClick = false;
    this._swallowTimer = 0;
    this._keys = new Set();
    this._bound = false;
    this.keys = { interact: 'KeyE', attack: 'Space', build: 'KeyB', hide: 'KeyH', pause: 'Escape' };
    this.allowGamepad = true;
    this._gpButtons = {};
    this.gpX = 0;
    this.gpZ = 0;
    this.gpSprint = false;
  }

  attach() {
    if (this._bound) return;
    this._bound = true;
    this.joystick = document.getElementById('joystick');
    this.stick = document.getElementById('stick');
    this._bindKeys();
    this._bindButtons();
    this._bindJoystick();
    this._bindCanvas();
    // A tap on the canvas can open a panel under the same finger. Swallow the
    // click that follows pointer-up so it cannot press a new button by mistake.
    window.addEventListener('click', (e) => {
      if (!this._swallowClick) return;
      this._swallowClick = false;
      clearTimeout(this._swallowTimer);
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
    }, true);
  }

  _bindButtons() {
    const actions = {
      'btn-interact': 'interact',
      'btn-attack': 'attack',
      'btn-build': 'build',
      'btn-evolve': 'evolve',
      'btn-hide': 'hide',
      'btn-pause': 'pause',
      'btn-fullscreen': 'fullscreen',
      'btn-repair-door': 'repairDoor',
      'btn-lock-door': 'lockDoor'
    };
    for (const [id, action] of Object.entries(actions)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.addEventListener('click', (e) => {
        e.preventDefault();
        this.onAction(action);
      });
    }
  }

  _bindKeys() {
    const map = {
      KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right'
    };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (map[e.code]) { this._keys.add(map[e.code]); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprint = true;
      if (e.code === this.keys.attack) { e.preventDefault(); this.onAction('attack'); }
      if (e.code === this.keys.interact) this.onAction('interact');
      if (e.code === this.keys.build) this.onAction('build');
      if (e.code === this.keys.hide) this.onAction('hide');
      if (e.code === this.keys.pause) this.onAction('pause');
      if (e.code === 'KeyM') this.onAction('evolve');
      if (e.code === 'Digit1') this.onAction('ability:0');
      if (e.code === 'Digit2') this.onAction('ability:1');
      if (e.code === 'Digit3') this.onAction('ability:2');
      if (e.code === 'Digit4') this.onAction('ability:3');
      if (e.code === 'Digit5') this.onAction('ability:4');
      if (e.code === 'Digit6') this.onAction('ability:5');
      if (e.code === 'Digit7') this.onAction('ability:6');
      if (e.code === 'Digit8') this.onAction('ability:7');
      if (e.code === 'Digit9') this.onAction('ability:8');
      if (e.code === 'Digit0') this.onAction('ability:9');
      if (e.code === 'KeyZ') this.onCamera(-40, 0);
      if (e.code === 'KeyC') this.onCamera(40, 0);
    });
    window.addEventListener('keyup', (e) => {
      if (map[e.code]) this._keys.delete(map[e.code]);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprint = false;
    });
    window.addEventListener('blur', () => {
      this._keys.clear();
      this.sprint = false;
      this._joyPointer = null;
      this._setAxis(0, 0);
    });
  }

  _bindJoystick() {
    if (!this.joystick) return;
    const start = (e) => {
      e.preventDefault();
      this._joyPointer = e.pointerId;
      this.joystick.setPointerCapture?.(e.pointerId);
      this._moveStick(e);
    };
    const move = (e) => {
      if (e.pointerId !== this._joyPointer) return;
      this._moveStick(e);
    };
    const end = (e) => {
      if (e.pointerId !== this._joyPointer) return;
      this._joyPointer = null;
      this._setAxis(0, 0);
      this.stick.style.transform = 'translate(-50%, -50%)';
    };
    this.joystick.addEventListener('pointerdown', start);
    this.joystick.addEventListener('pointermove', move);
    this.joystick.addEventListener('pointerup', end);
    this.joystick.addEventListener('pointercancel', end);
    this.joystick.addEventListener('pointerleave', end);
  }

  _moveStick(e) {
    const rect = this.joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (e.clientX - cx) / (rect.width * 0.42);
    let dy = (e.clientY - cy) / (rect.height * 0.42);
    const mag = Math.hypot(dx, dy);
    if (mag > 1) { dx /= mag; dy /= mag; }
    this._setAxis(dx, dy);
    const px = dx * rect.width * 0.3;
    const py = dy * rect.height * 0.3;
    this.stick.style.transform = `translate(calc(-50% + ${px}px), calc(-50% + ${py}px))`;
  }

  _setAxis(x, y) {
    this.x = x;
    this.z = y;
    // sprint when the stick is pushed far
    this.joySprint = Math.hypot(x, y) > 0.92;
  }

  _bindCanvas() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture?.(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pointers.size === 1) {
        this._drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      } else if (this._pointers.size === 2) {
        const [a, b] = [...this._pointers.values()];
        this._pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        this._drag = null;
      }
      this.onAction('pointer'); // lets the game resume audio
    });
    c.addEventListener('pointermove', (e) => {
      if (this._pointers.has(e.pointerId)) this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pointers.size === 2) {
        const [a, b] = [...this._pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this._pinchDist > 0) this.onZoom((this._pinchDist - d) * 0.14);
        this._pinchDist = d;
        return;
      }
      if (!this._drag) { this.onHover(e.clientX, e.clientY); return; }
      if (e.pointerId !== this._drag.id) return;
      const dx = e.clientX - this._drag.x;
      const dy = e.clientY - this._drag.y;
      this._drag.moved += Math.abs(dx) + Math.abs(dy);
      if (this._drag.moved > 8) {
        this.onCamera(dx, dy);
        this._drag.x = e.clientX;
        this._drag.y = e.clientY;
      }
    });
    const up = (e) => {
      const wasDrag = this._drag && e.pointerId === this._drag.id;
      const moved = this._drag?.moved || 0;
      this._pointers.delete(e.pointerId);
      if (this._pointers.size < 2) this._pinchDist = 0;
      if (wasDrag) this._drag = null;
      if (wasDrag && moved < 10) {
        this._swallowClick = true;
        clearTimeout(this._swallowTimer);
        this._swallowTimer = setTimeout(() => { this._swallowClick = false; }, 300);
        this.onTap(e.clientX, e.clientY);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => {
      this._pointers.delete(e.pointerId);
      this._drag = null;
      this._pinchDist = 0;
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.onZoom(e.deltaY * 0.02);
    }, { passive: false });
  }

  isDown(key) { return this._keys.has(key); }

  /** Read a connected controller. Called once per frame by the game loop. */
  pollGamepad() {
    if (!this.allowGamepad || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const gp = pads && [...pads].find((p) => p && p.connected);
    if (!gp) { this.gpX = 0; this.gpZ = 0; this.gpSprint = false; return; }
    const dz = 0.18;
    this.gpX = Math.abs(gp.axes[0] || 0) > dz ? gp.axes[0] : 0;
    this.gpZ = Math.abs(gp.axes[1] || 0) > dz ? gp.axes[1] : 0;
    this.gpSprint = Math.hypot(this.gpX, this.gpZ) > 0.9;
    const map = { 0: 'attack', 1: 'build', 2: 'interact', 3: 'hide', 9: 'pause' };
    for (const [idx, action] of Object.entries(map)) {
      const down = Boolean(gp.buttons[Number(idx)]?.pressed);
      if (down && !this._gpButtons[idx]) this.onAction(action);
      this._gpButtons[idx] = down;
    }
  }

  readMove() {
    let x = this.x;
    let z = this.z;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('right')) x += 1;
    if (this.isDown('up')) z -= 1;
    if (this.isDown('down')) z += 1;
    if (this.gpX || this.gpZ) { x += this.gpX; z += this.gpZ; }
    const m = Math.hypot(x, z);
    if (m > 1) { x /= m; z /= m; }
    return { x, z, sprint: this.sprint || Boolean(this.joySprint) || this.gpSprint };
  }

  reset() {
    this._keys.clear();
    this.sprint = false;
    this._pressed.clear();
    this._setAxis(0, 0);
    this._drag = null;
    this._pointers.clear();
  }
}
