import type { MapId } from '../sim/maps';
import type { Gate } from '../sim/world';
import type { Lesson } from './types';

const ring = (x: number, z: number, heading: number): Gate => ({ at: [x, 2.2, z], heading, w: 3.4, h: 3 });
/** What flies behind the menu: up from the helipad, a round of the school ground, and back down on the pad. On other maps it lifts off, looks about and lands. */
export function homeFlight(map: MapId): Lesson {
  const y = map === 'house' ? 1.3 : 2;
  return {
    id: 'home', title: '', goal: '', brief: [], map, mode: 'angle', view: 'fpv', tilt: 10, par: 60,
    steps: [
      { kind: 'arm', text: '', start: { at: [0, 0, 0], heading: 0 } }, { kind: 'hover', at: [0, y, 0], r: 0.8, tall: 0.5, hold: map === 'field' ? 0.5 : 5, text: '' },
      ...(map === 'field' ? [{ kind: 'gates' as const, text: '', gates: [ring(0, -12, 0), ring(9, -22, 90), ring(18, -12, 180), ring(9, -2, 270)] }] : []),
      { kind: 'land', at: [0, 0], r: 1.5, text: '' },
    ],
  };
}
