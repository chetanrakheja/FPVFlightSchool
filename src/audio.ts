import { store } from './store';

/** Motor whine and a few beeps, all synthesised, so there is nothing to download. */
export class Sound {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode[] = [];
  private motor!: GainNode; private filter!: BiquadFilterNode;
  constructor() { for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, () => this.start(), { passive: true }); }
  private start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const c = (this.ctx = new AudioContext());
      this.motor = c.createGain(); this.motor.gain.value = 0;
      this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = 1.5;
      this.filter.connect(this.motor).connect(c.destination);
      for (const [type, detune, vol] of [['sawtooth', 0, 0.3], ['sawtooth', 14, 0.25], ['square', -1200, 0.15], ['triangle', 1206, 0.3]] as const) {
        const o = c.createOscillator(), g = c.createGain(); o.type = type; o.detune.value = detune; g.gain.value = vol; o.connect(g).connect(this.filter); o.start(); this.osc.push(o);
      }
    } catch { this.ctx = null; }
  }
  update(power: number, on: boolean, distance: number, pitch: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, vol = on && power > 0.005 ? store.settings.volume * (0.05 + power * 0.22) / (1 + distance * 0.06) : 0;
    this.motor.gain.setTargetAtTime(vol, t, 0.03);
    this.filter.frequency.setTargetAtTime(500 + power * 5200, t, 0.03);
    for (const o of this.osc) o.frequency.setTargetAtTime((95 + power * 330) * pitch, t, 0.025);
  }
  beep(notes: number[], length = 0.08) {
    if (!this.ctx || !store.settings.volume) return;
    notes.forEach((f, i) => {
      const o = this.ctx!.createOscillator(), g = this.ctx!.createGain(), t = this.ctx!.currentTime + i * length;
      o.frequency.value = f; g.gain.setValueAtTime(store.settings.volume * 0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + length * 1.4);
      o.connect(g).connect(this.ctx!.destination); o.start(t); o.stop(t + length * 1.5);
    });
  }
  crash() {
    if (!this.ctx || !store.settings.volume) return;
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 0.35, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = store.settings.volume * 0.5; s.connect(g).connect(c.destination); s.start();
  }
}
