import { chargerAt, type Charger } from '../sim/chargers';
import { seeded, type MapDef } from '../sim/world';
import type { Drone } from '../sim/drone';
import type { FreeEvent } from '../race/free';
import { ModeFlight } from './types';

/** Landing roulette: one pad lights up. Land on it before the time is gone. Every landing buys less time than the last. */
export class Roulette extends ModeFlight {
  /** Six pads round the start, near enough to see each other. */
  readonly pads: Charger[];
  target = 0; landed = 0; left = 25;
  private readonly pick: () => number;
  constructor(map: MapDef, drone: Drone, emit?: (e: FreeEvent) => void, seed = Date.now()) {
    super(map, drone, emit);
    this.pads = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return { at: [Math.sin(a) * 14, 0, -20 - Math.cos(a) * 14], r: 1.5 }; });
    this.pick = seeded(seed); this.target = Math.floor(this.pick() * 6);
  }
  update(dt: number) {
    if (this.started) this.left -= dt;
    const c = this.pads[this.target], over = chargerAt([c], this.drone);
    this.goal = { at: [c.at[0], 0.5, c.at[2]], r: c.r, tall: 1, label: 'pad' };
    this.text = !this.started ? '{Arm}, then {t+} and fly to the lit pad.' : over ? 'Down!' : 'Land on the lit pad.';
    this.status = `Pads ${this.landed}   Time ${Math.max(0, this.left).toFixed(1)} s`;
    this.progress = Math.max(0, Math.min(1, this.left / 25));
    if (over && this.started && this.drone.speed < 0.5) {
      this.landed++; this.left = Math.min(25, this.left + Math.max(5, 13 - this.landed * 0.6));
      this.target = (this.target + 1 + Math.floor(this.pick() * 5)) % 6; this.sound('good');
    }
    if (this.left <= 0) this.result = { title: 'Time is up', rows: [['Pads', String(this.landed)], ['Crashes', String(this.crashes)]] };
  }
}
