import { GateWatch } from '../lessons/runner';
import type { Drone } from '../sim/drone';
import type { Gate } from '../sim/world';

export type LapEvent = { t: 'start' } | { t: 'gate'; gate: number; time: number } | { t: 'lap'; time: number; splits: number[] } | { t: 'miss'; /** Through the opening, but from the wrong side. */ back: boolean };

/** Counts gates in order and times laps from the first gate back to the first gate. */
export class LapTimer {
  gate = 0; start: number | null = null; last: number | null = null;
  /** Seconds since the start of the lap at gates 2, 3 and so on. */
  splits: number[] = [];
  private readonly watch = new GateWatch();
  constructor(readonly gates: Gate[]) {}
  reset() { this.gate = 0; this.start = null; this.splits = []; this.watch.reset(); }
  /** Forget which side of the gate the drone was on, after it was moved. The lap goes on. */
  moved() { this.watch.reset(); }
  time(now: number) { return this.start === null ? 0 : now - this.start; }
  update(d: Drone): LapEvent[] {
    const r = this.watch.update(this.gates[this.gate], d);
    if (r === 'miss' || r === 'back') return [{ t: 'miss', back: r === 'back' }];
    if (r !== 'pass') return [];
    this.watch.reset();
    const at = this.gate, time = this.time(d.time), out: LapEvent[] = [];
    this.gate = (at + 1) % this.gates.length;
    if (at) { this.splits.push(time); return [{ t: 'gate', gate: at, time }]; }
    if (this.start !== null) { this.last = time; out.push({ t: 'lap', time, splits: [...this.splits, time] }); }
    this.start = d.time; this.splits = [];
    return [...out, { t: 'start' }];
  }
}
