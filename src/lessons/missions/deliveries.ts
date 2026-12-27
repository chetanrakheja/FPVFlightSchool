import { VILLAGE } from '../../sim/sites';
import { arm, takeoff } from '../curriculum';
import type { Lesson } from '../types';
import { air, job, medicine, PERMIT } from './helpers';

/** A shelf high on the west side of the valley, flat enough to put a box down. */
export const HIGH_VILLAGE: [number, number, number] = [-128, 62.3, -264];
const RAFT: [number, number] = [-10, -110];
const [px, , pz] = VILLAGE.post, [rx, ry, rz] = VILLAGE.roof;
/** The only pad of the village with its own battery. */
const WORKS: [number, number] = [60, -80];

export const LONG_HAUL: Lesson = job({
  id: 'longhaul', whole: true, title: 'Long haul', goal: 'Take medicine to a high mountain village. Your battery cannot do it in one go.', map: 'valley', tilt: -10, par: 195, after: 'medicine', battery: 0.6, drain: 2.9, pads: [2],
  brief: ['In October 2023 a drone took medicine from Keylong to Tholang in the mountains of Himachal Pradesh. The news said 26 minutes by air, against two hours by road.', 'The village here is far away and high up. Your battery is a little over half full, and that is **not enough**. Land on the charging raft on the river, stop the motors, and wait until the battery is full enough. Then fly on.', 'A load and a long climb use more power. Watch the battery reading at the top.', 'Our valley is small, so this battery runs down about three times faster than usual. Charging is much faster than in real life too.'],
  watch: ['Flying past the raft because the battery still looks good. The climb comes after it.', PERMIT],
  steps: [
    arm, takeoff(3),
    { kind: 'pickup', at: [0, 0, -6], cargo: medicine('medicine box', 150), pace: 3, text: 'Hook on the medicine box.', tip: 'Come down to 1 m above it and stay still.' },
    { kind: 'charge', at: RAFT, r: 1.3, to: 0.95, high: 14, pace: 4.5, text: 'Follow the river to the charging raft. Land, then {disarm}.', tip: 'Stay above the rope bridge. The box may touch the raft first. That is fine.' },
    { kind: 'arm', text: 'The battery is full enough. {Arm}.', hint: { throttle: 0 } },
    { kind: 'hover', at: [RAFT[0], 30, RAFT[1]], r: 5, tall: 3, hold: 0.5, pace: 6, text: 'Climb straight up to 30 m, above the trees.', hint: { throttle: 0.6 } },
    { kind: 'drop', at: HIGH_VILLAGE, r: 3, soft: 1, high: 84, name: 'village', pace: 4.5, text: 'Climb to the village on the left side of the valley. Lower the box, then {release}.', tip: 'Climb first. The mountain rises faster than you think.' }],
});

export const POWER_CUT: Lesson = job({
  id: 'powercut', whole: true, title: 'Power cut', goal: 'Take medicine to three places in the dark. Only one charger works.', map: 'village', time: 'night', dark: true, tilt: -20, par: 170, after: 'longhaul', battery: 0.6, drain: 2.9, pads: [2],
  brief: ['A storm has cut the power. Three places need medicine tonight. The drone carries three boxes and lets one down at each place.', 'The power went off before your battery was full. Most charging pads are **dark**. Only the pad near the temple has its own battery, and its **blue lights** are on.', 'Go to the school and the small house first. Then charge. Then fly to the health post.', 'It is hard to judge distance at night. Trust the height reading, and stay at 13 m between the places.'],
  watch: ['Coming down early. You cannot see the wires and trees below you.', PERMIT],
  steps: [
    { kind: 'drop', start: air(0, 13, -4, 325), cargo: medicine('first box', 120), at: [rx, ry, rz], r: 2.8, soft: 1, high: 13, name: 'school roof', pace: 4.3, text: 'First to the school. Lower the box onto the roof, then {release}.', tip: 'The rings are painted with bright paint.' },
    { kind: 'drop', cargo: medicine('second box', 120), at: [9, 0, -48], r: 2.6, soft: 1, high: 13, name: 'small house', pace: 4.3, text: 'Now the small house by the road. Lower the second box, then {release}.' },
    { kind: 'charge', at: WORKS, r: 1.3, to: 0.6, high: 13, pace: 6, text: 'Your battery is low. Land on the pad with blue lights, then {disarm}.', tip: 'The other pads are dark. They cannot help you.' },
    { kind: 'arm', text: 'That is enough. {Arm}.', hint: { throttle: 0 } },
    { kind: 'drop', cargo: medicine('third box', 120), at: [px, 0, pz], r: 2.8, soft: 1, high: 13, name: 'health post', pace: 4.3, text: 'The last box goes to the health post. Lower it, then {release}.' }],
});
