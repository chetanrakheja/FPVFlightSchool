import { TAJ } from '../../sim/sites';
import type { Lesson } from '../types';

const { z: C, plinth: P, roof: R, towers: T } = TAJ;
const ring = (x: number, y: number, z: number, heading: number, w = 5, h = 3.4) => ({ at: [x, y, z] as [number, number, number], heading, w, h, ghost: true });

/** A film flight nobody can make for real. The rule in the text is quoted from https://www.tajmahal.gov.in/dos-and-donts.aspx, read on 28 December 2026. */
export const TAJ_FILM: Lesson = {
  id: 'taj', title: 'The film nobody can make', goal: 'Film the Taj Mahal: the long pool, the great arch, the dome and a tower.', map: 'taj', mode: 'angle', view: 'fpv', tilt: 0, par: 150, after: 'orbit', eye: [-9, 5, -60],
  brief: ['You can’t fly a drone here in real life. The official website of the Taj Mahal says: “Drone camera is strictly prohibited inside and around the Taj Mahal.” This is a simulator, so today you may.',
    'Start low over the long pool. Its water shows the dome upside down, so fly slowly and keep the picture calm.', 'Then climb, take three photos, and go round the back between the towers and the tomb.'],
  watch: ['Climbing late. The white terrace is 4 m high, and the steps begin right behind the pool.', 'Try this at other old buildings only with written permission. Many monuments have the same rule.'],
  steps: [
    { kind: 'gates', start: { at: [0, 2.4, -6], heading: 0, air: true }, gates: [ring(0, 2.4, -18, 0), ring(0, 3.4, -50, 0), ring(0, 7, -78, 0)], pace: 4, text: 'Follow the pool, low and slow. Then climb.' },
    { kind: 'inspect', near: 6, far: 16, hold: 1.5, pace: 4, text: 'Photograph the great arch and the dome.', tip: 'Stay in front of the building and climb for the dome.',
      parts: [{ at: [0, P + 13, C + 19.3], side: 180, name: 'Great arch' }, { at: [0, P + R + 9, C + 12.4], side: 180, name: 'Dome' }] },
    { kind: 'gates', gates: [ring(25, 14, -110, 10), ring(25, 14, -144, 350), ring(0, 16, -166, 270), ring(-25, 14, -144, 190), ring(-25, 14, -110, 170)], pace: 5, text: 'Go once round the tomb, inside the four towers.' },
    { kind: 'inspect', near: 4, far: 11, hold: 1.5, pace: 3, text: 'Photograph the top balcony of the tower.', parts: [{ at: [-T, P + 30, C + T + 2.4], side: 180, name: 'Tower balcony' }] },
    { kind: 'gates', gates: [ring(-14, 9, -70, 160), ring(0, 4, -28, 180)], pace: 4, text: 'Fly back down the garden to the start.' },
    { kind: 'land', at: [0, 0], r: 1.5, text: 'Land on the pad. Then {disarm}.' }],
};
