import type { Lesson, Part } from '../types';
import { air, job } from './helpers';

/** Fires on the banks of the valley, with the side to look from. All of those places are over the river. */
export const FIRES: Part[] = [
  { at: [25, -3.4, -165], side: 270, name: 'North fire' }, { at: [-40, -3, -90], side: 90, name: 'West fire' }, { at: [24, -2.4, -70], side: 270, name: 'Bridge fire' }];
export const FIRE_WATCH: Lesson = job({
  id: 'firewatch', title: 'Fire watch', goal: 'Find three smoke columns, then mark the hot spot under each one.', map: 'valley', tilt: -45, par: 150, after: 'goats',
  brief: ['Forest fires in India come mostly from **November to June**. Satellites look for heat, and the Forest Survey of India sends warnings to the forest teams.', 'Many warnings are not a forest fire, so somebody must go and look. A drone can do that without sending people close to the flames.', 'First find the **smoke**. Then hold the camera on the glowing **hot spot** at the foot of it, so the team gets the exact place.', 'Stay 26 to 40 m away. Hot air rises and pushes a drone about.'],
  watch: ['Looking only at the ground. Smoke is easier to see from far away.', 'At a real fire, never fly unless the fire team asks you to. Helicopters may be working there.'],
  steps: [
    { kind: 'search', start: air(-5, 40, -20), what: 'smoke', one: 'smoke', targets: FIRES.map((f) => f.at), area: { x0: -40, x1: 34, z0: -185, z1: -50 }, y: 40, tall: 4, gap: 35, range: 75, pace: 7, text: 'Fly up the valley at 40 m. Find 3 columns of smoke.', tip: 'Look all round the picture, not only in the middle.' },
    { kind: 'inspect', mark: 'hot', parts: FIRES, near: 26, far: 40, hold: 2, pace: 7, text: 'Now mark each hot spot. Put it in the middle and hold still.', tip: 'It glows at the foot of the smoke.' }],
});

/** Groups of nilgai on the farm, by place and by how many. */
export const NILGAI: [number, number, number][] = [[-30, 0.5, -48], [-5, 0, -76], [30, 0.5, -35], [55, 0.5, -68]];
export const HERD_SIZES = [3, 4, 2, 5];
export const WILDLIFE: Lesson = job({
  id: 'wildlife', title: 'Wildlife count', goal: 'Count the nilgai on the farm without scaring them.', map: 'farm', tilt: -45, par: 130, after: 'firewatch',
  brief: ['Nilgai are the largest antelope in Asia. They come to the fields to eat. A count from the air tells people how many there are.', 'A drone that is too low or too close **frightens** animals. Running costs them strength, and a running group is easily counted twice.', 'Here they run when you are nearer than **17 m**. That costs you 10 seconds, and you must count that group again. Stay at about 26 m.', 'Studies of real antelopes found the same: the higher the drone, the fewer animals react. Real counts often fly at 40 to 80 m or higher.'],
  watch: ['Going lower to see better. Let the camera do it.', 'In a real wildlife reserve you need permission from the forest department.'],
  steps: [{ kind: 'search', start: air(-26, 26, -4), what: 'nilgai', one: 'a group of nilgai', targets: NILGAI, herds: HERD_SIZES, calm: 17, area: { x0: -45, x1: 70, z0: -88, z1: -14 }, y: 26, tall: 3, gap: 29, range: 44, pace: 6, text: 'Fly the rows at 26 m. Count all 4 groups.', tip: 'Hold a group near the middle for a moment, and it is counted.' }],
});
