/**
 * Procedural Web Audio API sound synthesizer: jet turbine, wind rush,
 * stall warning, ring chimes, touchdown thump, and crash rumble.
 */
export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.lastStallBeep = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Turbine hum
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 65;

    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(engFilter);
    engFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();

    // Wind noise buffer
    const bufSize = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.8;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    noiseSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    noiseSrc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.engineGain && this.windGain) {
      this.engineGain.gain.value = 0;
      this.windGain.gain.value = 0;
    }
    return this.muted;
  }

  update(physics, active, time) {
    if (!this.ctx || !this.engineGain || !this.windGain) return;
    if (this.muted || !active || physics.crashed) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }

    const thr = physics.fuel > 0 ? physics.throttle : 0;
    this.engineOsc.frequency.setTargetAtTime(58 + thr * 95, this.ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(0.02 + thr * 0.065, this.ctx.currentTime, 0.06);

    const speedNorm = Math.min(1, physics.knots / 220);
    this.windFilter.frequency.setTargetAtTime(280 + speedNorm * 650, this.ctx.currentTime, 0.08);
    this.windGain.gain.setTargetAtTime(speedNorm * 0.045, this.ctx.currentTime, 0.08);

    if (physics.stalling && time - this.lastStallBeep > 0.45) {
      this.lastStallBeep = time;
      this._beep(780, 0.12, 0.08);
    }
  }

  _beep(freq, dur, vol = 0.1) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + dur);
  }

  playRingChime() {
    this._beep(587, 0.14, 0.12);
    setTimeout(() => this._beep(880, 0.22, 0.12), 70);
  }

  playDropTone() {
    this._beep(440, 0.12, 0.11);
    setTimeout(() => this._beep(660, 0.18, 0.11), 90);
  }

  playTouchdown() {
    this._beep(110, 0.18, 0.16);
  }

  playCrash() {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(24, this.ctx.currentTime + 0.65);
    g.gain.setValueAtTime(0.24, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.7);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.72);
  }
}
