import { Vector3 } from 'three';
import { along, long, onStreet, route, type Spot } from '../sim/canals';
import { FLOOD } from '../sim/sites';
import type { V3 } from '../sim/world';
import { compass, Job } from './jobs';
import type { LessonRunner } from './runner';
import type { Step } from './types';

type Lead = Extract<Step, { kind: 'lead' }>;
/** How far the crew sees the light, sideways and up. */
export const LIGHT = { far: 20, high: 17 };
const FLY = 10;

export interface LeadBoat extends Job {
  readonly s: Lead; readonly pos: Vector3; readonly heading: number; readonly aboard: boolean[]; readonly sees: boolean; readonly boarding: number;
}
/** Made on first use: this file and jobs.ts need each other, and jobs.ts must be ready first. */
let Kind: (new (run: LessonRunner, s: Lead) => LeadBoat) | null = null;
export const leadBoat = (run: LessonRunner, s: Lead): LeadBoat => new (Kind ??= make())(run, s);

const make = () => class extends Job implements LeadBoat {
  readonly pos = new Vector3(FLOOD.home[0], FLOOD.water, FLOOD.home[1]);
  heading = 0; sees = false; boarding = 0;
  readonly aboard: boolean[];
  /** Where the boat stops for each person, on the water beside the house. */
  private readonly docks: Spot[];
  constructor(run: LessonRunner, readonly s: Lead) { super(run); this.aboard = s.people.map(() => false); this.docks = s.people.map(([x, , z]) => onStreet(x, z)); }

  update(dt: number) {
    const d = this.d, p = this.pos, here: Spot = [p.x, p.z], light = onStreet(d.pos.x, d.pos.z), flat = Math.hypot(d.pos.x - p.x, d.pos.z - p.z);
    this.sees = !d.onGround && flat < LIGHT.far && d.pos.y - FLOOD.water < LIGHT.high;
    const at = this.docks.findIndex(([x, z], i) => !this.aboard[i] && Math.hypot(x - p.x, z - p.z) < 2.6);
    if (at >= 0) { if ((this.boarding += dt / 1.6) >= 1) { this.boarding = 0; this.aboard[at] = true; this.run.note('item'); } }
    else if (this.sees) {
      const way = route(here, light), left = long(way);
      if (left > 1.2) {
        const [x, z] = along(way, Math.min(left, this.s.speed * dt)), want = compass(x - p.x, z - p.z);
        this.heading += (((want - this.heading + 540) % 360 + 360) % 360 - 180) * Math.min(1, dt * 4); p.x = x; p.z = z;
      }
    }
    const got = this.aboard.filter(Boolean).length, all = this.aboard.length, home = got === all, ways = home ? [route([p.x, p.z], FLOOD.home)] : this.docks.filter((_, i) => !this.aboard[i]).map((q) => route([p.x, p.z], q));
    const way = ways.sort((a, b) => long(a) - long(b))[0], left = long(way), [gx, gz] = along(way, Math.min(9, left));
    this.done = home && left < 2.5; this.progress = this.done ? 1 : (got + (home ? 0.5 : 0)) / (all + 1); this.ok = this.sees;
    this.status = `On board ${got} of ${all}   ${home ? 'bank' : 'next house'} ${left.toFixed(0)} m   boat ${flat.toFixed(0)} m away`;
    this.guide = { at: [gx, FLY, gz] as V3, r: 3, tall: 3, look: [p.x, p.y + 1, p.z], label: 'BOAT', heading: left > 3 ? compass(gx - p.x, gz - p.z) : undefined };
    const steer = this.run.steer(gx, gz, 2.6, home ? 'way back' : 'next place', 3);
    this.coach = this.ground() || this.height(FLY, 3)
      || (at >= 0 ? 'The crew is helping somebody on board. Wait here.' : '')
      || (!this.sees ? `The boat cannot see your light. ${flat > LIGHT.far ? 'Go back to it. ' : ''}${steer}` : steer)
      || (home ? 'Good. The boat follows you back to the bank.' : 'Good. The boat follows your light.');
  }
};
