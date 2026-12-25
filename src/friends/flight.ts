import { blocked, bareWorld, courseMap } from '../race/course';
import { FreeFlight } from '../race/free';
import { getMap } from '../sim/maps';
import { headingVec, type MapDef } from '../sim/world';
import type { Plan } from './wire';

/** In a race with friends a crash costs time, not the whole race: the drone comes back at the last gate. */
export class FriendFlight extends FreeFlight {
  reset() {
    const l = this.laps; if (!l || l.start === null) return super.reset();
    const g = l.gates[(l.gate + l.gates.length - 1) % l.gates.length];
    this.drone.charge = 1; this.drone.spawn({ at: g.at, heading: g.heading, air: true }, this.world); l.moved(); this.crashAt = 0;
  }
}

/** The map of a plan, with a place of its own at the start for each pilot, side by side where there is room. */
export function lineUp(plan: Plan, id: number): MapDef {
  const m = plan.course ? courseMap(plan.course) : getMap(plan.map), w = bareWorld(plan.map), side = headingVec(m.start.heading + 90), off = [0, 1.2, -1.2, 2.4][id] ?? 0;
  const x = m.start.at[0] + side.x * off, z = m.start.at[2] + side.z * off, y = w.heightAt(x, z);
  return Math.abs(y - w.heightAt(m.start.at[0], m.start.at[2])) > 0.4 || blocked(w, x, y + 0.4, z) || blocked(w, x, y + 1.2, z) ? m : { ...m, start: { ...m.start, at: [x, y, z] } };
}
