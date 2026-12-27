import { Vector3 } from 'three';
import type { FreeEvent } from '../race/free';
import type { Drone } from '../sim/drone';
import type { MapDef } from '../sim/world';
import type { Place } from './places';
import { ModeFlight } from './types';

/** Explore: find the hidden things of a map. No clock, and no marker: only a hint, and how close the thing in the hint is. */
export class Explore extends ModeFlight {
  readonly got: boolean[];
  /** How near the drone must come. Less for a small drone, which flies in small rooms. */
  readonly reach: number;
  private hint = 0; private wait = 0; private readonly v = new Vector3();
  constructor(map: MapDef, readonly places: Place[], drone: Drone, emit?: (e: FreeEvent) => void, found: readonly string[] = [], private readonly onFound: (id: string) => void = () => {}) {
    super(map, drone, emit);
    this.reach = drone.spec.id === 'whoop' ? 0.45 : 1.3;
    this.got = places.map((p) => found.includes(p.id));
  }
  /** Metres to one of them. */
  private far(i: number) { const [x, y, z] = this.places[i].at, p = this.drone.pos; return Math.hypot(p.x - x, p.y - y, p.z - z); }
  /** Nothing solid between the drone and the thing, so it cannot be picked up through a wall. */
  private open(i: number) {
    const [x, y, z] = this.places[i].at, p = this.drone.pos; let hit = false;
    for (let k = 0; k <= 12 && !hit; k++) this.world.collide(this.v.set(x, y, z).lerp(p, k / 12), 0.02, () => { hit = true; });
    return !hit;
  }
  update(dt: number) {
    const left = this.places.map((_, i) => i).filter((i) => !this.got[i]).sort((a, b) => this.far(a) - this.far(b)), near = left[0];
    if (near !== undefined && this.started && !this.drone.crashed && this.far(near) < this.reach && this.open(near)) {
      this.got[near] = true; left.shift(); this.wait = 0; this.sound('great'); this.onFound(this.places[near].id);
    }
    // The hint is for the nearest one, but it stays long enough to be read.
    if (((this.wait -= dt) <= 0 || this.got[this.hint]) && left.length) { this.hint = left[0]; this.wait = 6; }
    const n = this.got.filter(Boolean).length, all = this.places.length, d = this.far(this.hint) * (this.reach < 1 ? 3 : 1);
    this.text = !this.started ? `{Arm}, then {t+}. ${this.places[this.hint].hint}` : this.places[this.hint].hint;
    this.status = `Found ${n} of ${all}   ${d < 8 ? 'Very close!' : d < 20 ? 'Close' : d < 45 ? 'Getting closer' : 'Far away'}`;
    this.chips = this.places.map((_, i) => ({ mark: this.got[i] ? '★' : '?', color: this.got[i] ? '#ffd035' : '#b9b6aa', text: String(i + 1), on: i === this.hint && !this.got[i] }));
    if (!left.length) this.result = { title: 'You found everything', rows: [['Found', `${n} of ${all}`], ['Time', `${Math.floor(this.clock / 60)}:${String(Math.floor(this.clock % 60)).padStart(2, '0')}`], ['Crashes', String(this.crashes)]] };
  }
}
