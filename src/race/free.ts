import { STEP, type Drone, type Sticks } from '../sim/drone';
import { World, type MapDef } from '../sim/world';
import type { Course } from './course';
import { LapTimer } from './lap';

export type FreeEvent =
  | { t: 'crash' } | { t: 'far' } | { t: 'start' } | { t: 'miss' }
  | { t: 'gate' }
  | { t: 'lap'; time: number };

/** Flying without a lesson: on a map, with or without a course. Knows nothing about graphics or browsers, so tests can fly it too. */
export class FreeFlight {
  readonly world: World;
  readonly laps: LapTimer | null;
  private crashAt = 0;

  constructor(readonly map: MapDef, readonly course: Course | null, readonly drone: Drone, private readonly emit: (e: FreeEvent) => void = () => {}) {
    this.world = new World(map); this.laps = course && new LapTimer(course.gates);
    this.reset();
  }
  reset() {
    this.drone.charge = 1; this.drone.spawn({ at: this.map.start.at, heading: this.map.start.heading }, this.world);
    this.laps?.reset(); this.crashAt = 0;
  }
  tick(sticks: Sticks) {
    const d = this.drone;
    d.step(STEP, sticks, this.world);
    if (d.crashed) {
      if (!this.crashAt) { this.crashAt = d.time; this.emit({ t: 'crash' }); } else if (d.time - this.crashAt > 1.8) this.reset();
      return;
    }
    if (Math.hypot(d.pos.x, d.pos.z) > this.map.size / 2 - 20) { this.reset(); this.emit({ t: 'far' }); return; }
    for (const e of this.laps?.update(d) ?? []) this.emit(e.t === 'gate' ? { t: 'gate' } : e);
  }
}
