import type { MapId } from '../sim/maps';
import { ENERGY, HARBOUR, VILLAGE } from '../sim/sites';
import { rad, type V3 } from '../sim/world';

/** One take: a way to fly, and something to keep in the picture. */
export interface Shot {
  name: string; how: string;
  subject: V3; what: string;
  /** Points close together, from the start to the end. */
  path: V3[];
  /** Slowest and fastest good speed, m/s. */
  speed: [number, number];
  /** Where the subject belongs in the picture: -1..1, y up. */
  place: [number, number];
}
export interface Film { id: string; name: string; about: string; map: MapId; time: 'day' | 'dusk'; shots: Shot[] }

const line = (a: V3, b: V3, n = 40): V3[] => Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + ((b[k] - v) * i) / n) as V3);
/** Round a point, from one compass side to another. More degrees at the end is clockwise from above. */
const arc = ([x, , z]: V3, r: number, y: number, from: number, to: number, n = 60): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = rad(from + ((to - from) * i) / n); return [x + r * Math.sin(a), y, z - r * Math.cos(a)]; });

const [tx, , tz] = VILLAGE.tower, light: V3 = [HARBOUR.pier.x, 11, HARBOUR.pier.end + 7], turbine: V3 = [0, ENERGY.hubY - 2, ENERGY.rotorZ];
const REVEAL = 'Fly backwards and climb, so that more and more comes into the picture.';
const CIRCLE = 'Slide sideways and keep turning, always at the same distance.';
const PASS = 'Fly along the line at one height. Turn slowly, so that it stays in the picture.';

export const FILMS: Film[] = [
  { id: 'village', name: 'Village morning', about: 'A temple, a school and a water tower.', map: 'village', time: 'day', shots: [
    { name: 'Slow reveal', how: REVEAL, subject: [45, 8, -85], what: 'temple', path: line([45, 11, -58], [45, 24, -22]), speed: [1.5, 4], place: [0, 0] },
    { name: 'Fly past the school', how: PASS, subject: [-45, 5, -62], what: 'school', path: line([-14, 8, -36], [-72, 8, -36]), speed: [2, 4.5], place: [0, 0] },
    { name: 'Round the water tower', how: CIRCLE, subject: [tx, 30, tz], what: 'water tower', path: arc([tx, 0, tz], 27, 25, 90, 270), speed: [2, 4.5], place: [0, 0] }] },
  { id: 'energy', name: 'Power of the wind', about: 'A tall turbine and a line of steel towers.', map: 'energy', time: 'dusk', shots: [
    { name: 'Slow reveal', how: REVEAL, subject: turbine, what: 'turbine', path: line([4, 24, -26], [10, 44, 12]), speed: [1.5, 4], place: [0, 0] },
    { name: 'Round the turbine', how: CIRCLE, subject: turbine, what: 'turbine', path: arc(turbine, 36, 38, 180, 330), speed: [2, 5], place: [0, 0] },
    { name: 'Fly past the pylon', how: PASS, subject: [-70, 15, -90], what: 'pylon', path: line([-36, 14, -122], [-36, 14, -58]), speed: [2, 4.5], place: [0, 0] }] },
  { id: 'harbour', name: 'Ships and light', about: 'A crane, a big ship and a lighthouse.', map: 'harbour', time: 'day', shots: [
    { name: 'Slow reveal', how: REVEAL, subject: [0, 18, -19], what: 'crane', path: line([-6, 8, 8], [-12, 25, 38]), speed: [1.5, 4], place: [0, 0] },
    { name: 'Fly past the ship', how: PASS, subject: [36, 7, HARBOUR.ship.z], what: 'ship', path: line([66, 6, -66], [6, 6, -66]), speed: [2, 4.5], place: [0, 0] },
    { name: 'Round the lighthouse', how: CIRCLE, subject: light, what: 'lighthouse', path: arc(light, 20, 12, 90, 300), speed: [2, 4.5], place: [0, 0] }] },
];
