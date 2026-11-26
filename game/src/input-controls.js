/**
 * Keyboard + optional Mouse-stick flight input controller.
 */
export class InputController {
  constructor() {
    this.keys = new Set();
    this.mouseStick = false;
    this.mouseNorm = { x: 0, y: 0 };
    this.callbacks = {};

    this._onKeyDown = (e) => {
      if (e.repeat) {
        this.keys.add(e.code);
        return;
      }
      this.keys.add(e.code);

      if (e.code === 'KeyF' && this.callbacks.onFlaps) this.callbacks.onFlaps();
      if (e.code === 'KeyG' && this.callbacks.onGear) this.callbacks.onGear();
      if (e.code === 'KeyB' && this.callbacks.onAirbrake) this.callbacks.onAirbrake();
      if (e.code === 'KeyV' && this.callbacks.onCamera) this.callbacks.onCamera();
      if (e.code === 'KeyM') this.mouseStick = !this.mouseStick;
      if (e.code === 'KeyN' && this.callbacks.onMute) this.callbacks.onMute();
      if (e.code === 'KeyH' && this.callbacks.onHelp) this.callbacks.onHelp();
      if ((e.code === 'Escape' || e.code === 'KeyP') && this.callbacks.onPause) this.callbacks.onPause();
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onMouseMove = (e) => {
      if (!this.mouseStick) return;
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      this.mouseNorm.x = Math.max(-1, Math.min(1, nx * 1.4));
      this.mouseNorm.y = Math.max(-1, Math.min(1, ny * 1.4));
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
  }

  setCallbacks(cbs) {
    this.callbacks = cbs;
  }

  sample() {
    let pitch = 0;
    let roll = 0;
    let yaw = 0;
    let throttleDelta = 0;

    // S / ArrowDown pulls nose UP; W / ArrowUp pushes nose DOWN
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitch += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitch -= 1;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) roll -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) roll += 1;

    if (this.keys.has('KeyQ')) yaw -= 1;
    if (this.keys.has('KeyE')) yaw += 1;

    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Equal')) throttleDelta += 1;
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('Minus')) throttleDelta -= 1;

    if (this.mouseStick) {
      roll = Math.abs(roll) > 0.1 ? roll : this.mouseNorm.x;
      pitch = Math.abs(pitch) > 0.1 ? pitch : this.mouseNorm.y;
    }

    return {
      pitch,
      roll,
      yaw,
      throttleDelta,
      brake: this.keys.has('Space'),
    };
  }
}
