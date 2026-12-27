import { STEP, type Drone, type Sticks } from '../sim/drone';
import type { Traffic } from '../sim/traffic';
import { World, type MapDef } from '../sim/world';
import { recharge } from '../sim/chargers';
import type { Course } from './course';
import { Recorder, type Ghost } from './ghost';
import { LapTimer } from './lap';
import { TrickCounter, type TrickEvent } from './tricks';

export type FreeEvent = TrickEvent
  | { t: 'crash' } | { t: 'far' } | { t: 'start' } | { t: 'miss'; back: boolean }
  /** `ahead` is in seconds against the ghost: more than zero is faster. Null without a ghost. */
  | { t: 'gate'; ahead: number | null }
  | { t: 'lap'; time: number; ahead: number | null; ghost: Ghost };

/** Flying without a lesson: on a map, with or without a course. Knows nothing about graphics or browsers, so tests can fly it too. */
export class FreeFlight {
  readonly world: World;
  readonly laps: LapTimer | null;
  /** The lap to fly against, and how far ahead of it the last gate was. */
  ghost: Ghost | null = null; ahead: number | null = null;
  private readonly record = new Recorder();
  /** Things that drive about, in plain free flight only. Null in every race, cup and challenge. */
  traffic: Traffic | null = null;
  protected crashAt = 0;

  /** `tricks` counts tricks. Races leave it out to keep the screen simple. */
  constructor(readonly map: MapDef, readonly course: Course | null, readonly drone: Drone, private readonly emit: (e: FreeEvent) => void = () => {}, readonly tricks: TrickCounter | null = null) {
    this.world = new World(map); drone.drain = 1; this.laps = course && new LapTimer(course.gates);
    this.reset();
  }
  reset() {
    for (const e of this.tricks?.reset() ?? []) this.emit(e);
    this.drone.charge = 1; this.drone.spawn({ at: this.map.start.at, heading: this.map.start.heading }, this.world);
    this.laps?.reset(); this.record.reset(); this.ahead = null; this.crashAt = 0;
  }
  private against(i: number, time: number) { const s = this.ghost?.splits[i]; return s === undefined ? null : s - time; }
  tick(sticks: Sticks) {
    const d = this.drone;
    d.step(STEP, sticks, this.world); recharge(this.map.chargers ?? [], d, STEP); this.traffic?.step(STEP, d);
    for (const e of this.tricks?.update(STEP, d) ?? []) this.emit(e);
    if (d.crashed) {
      if (!this.crashAt) { this.crashAt = d.time; this.emit({ t: 'crash' }); } else if (d.time - this.crashAt > 1.8) this.reset();
      return;
    }
    if (Math.hypot(d.pos.x, d.pos.z) > this.map.size / 2 - 20) { this.reset(); this.emit({ t: 'far' }); return; }
    const l = this.laps; if (!l) return;
    for (const e of l.update(d)) {
      if (e.t === 'gate') this.emit({ t: 'gate', ahead: (this.ahead = this.against(e.gate - 1, e.time)) });
      else if (e.t === 'lap') this.emit({ t: 'lap', time: e.time, ahead: (this.ahead = this.against(l.gates.length - 1, e.time)), ghost: this.record.finish(e.time, e.splits, d.spec.id) });
      else { if (e.t === 'start') this.record.reset(); this.emit(e); }
    }
    if (l.start !== null) this.record.add(l.time(d.time), d);
  }
}
