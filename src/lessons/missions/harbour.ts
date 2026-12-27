import { markedTops } from '../../sim/harbour';
import { HARBOUR } from '../../sim/sites';
import type { V3 } from '../../sim/world';
import type { Lesson, Step } from '../types';

const { rows, box, trolley, hook, boom, ship, tower, crates } = HARBOUR;
const air = (x: number, y: number, z: number, heading = 0) => ({ at: [x, y, z] as V3, heading, air: true });
const ring = (x: number, y: number, z: number, heading: number, w = 5, h = 3.4) => ({ at: [x, y, z] as V3, heading, w, h, ghost: true });
const L = (l: Omit<Lesson, 'mode' | 'view' | 'map'>): Lesson => ({ mode: 'angle', view: 'fpv', map: 'harbour', ...l });
const PORT = 'The harbour has agreed to this flight, and all work has stopped. Never fly near a real harbour without its permission.';
/** A number plate in the aisle between the second and the third row. */
const plate = (row: 1 | 2, level: number, bay: number, name: string) =>
  ({ at: [rows[row] + (row === 1 ? 1 : -1) * (box.w / 2 + 0.06), level * box.h + 1.55, HARBOUR.bays[bay]] as V3, side: row === 1 ? 90 : 270, name });

export const HARBOUR_INSPECTIONS: Lesson[] = [
  L({
    id: 'crane', title: 'Inspect the harbour crane', goal: 'Take three photos of the crane: cable, boom tip and hook.', tilt: 0, par: 80, after: 'turbine', eye: [-14, 1.7, -8],
    brief: [PORT, 'A crane works all day, and its cables wear out. A drone can look at them without anybody climbing up.', 'The long arm over the ship is the **boom**. Stay beside it, 5 to 10 m away. Then fly **under** it to reach the hook from the other side.'],
    watch: ['The thin cables. They are hard to see on video, so keep your distance.'],
    steps: [
      { kind: 'inspect', start: air(-10, 14, -12), near: 5, far: 10, hold: 1.5, pace: 4, text: 'Climb beside the crane. Photograph the cable, then the tip of the boom.', tip: 'Turn right to face the crane, then climb.',
        parts: [{ at: [-1.45, 31.6, -33], side: 270, name: 'Cable' }, { at: [-2, boom + 0.7, -49.8], side: 270, name: 'Boom tip' }] },
      { kind: 'gates', gates: [ring(0, 18, -43, 90, 6, 4)], pace: 4, text: 'Sink below the boom and fly under it, through the ring.', tip: 'Go down first. Then fly forward.' },
      { kind: 'inspect', near: 5, far: 10, hold: 1.5, pace: 4, text: 'Turn round and photograph the hook from this side.',
        parts: [{ at: [1.25, hook + 0.3, trolley], side: 90, name: 'Hook' }] }],
  }),
  L({
    id: 'hull', title: 'Check the hull of a ship', goal: 'Photograph the side of a ship, just above the water.', tilt: 0, par: 110, after: 'turbine', eye: [-60, 3, -60],
    brief: [PORT, 'Salt water makes steel rust, most of all near the **waterline**. A drone can check it while the ship stays in the harbour.', 'Fly low along the ship and stop at each mark. Stay 3 to 6 m away.', 'Water looks flat and tells you nothing about your height. Trust the **height reading**: keep it above 1 m.'],
    watch: ['Looking only at the ship and sinking into the water.'],
    steps: [
      { kind: 'inspect', start: air(6, 1.5, -51, 90), near: 3, far: 6, hold: 1.5, pace: 4, text: 'Fly along the ship, low over the water. Photograph the three marks.', tip: 'Turn to the ship at each mark, then hold still.',
        parts: [{ at: [18, -1, ship.far - 0.06], side: 0, name: 'Rust' }, { at: [35, -0.6, ship.far - 0.06], side: 0, name: 'Load line' }, { at: [51, -1, ship.far - 0.06], side: 0, name: 'Scratch' }] },
      { kind: 'hover', at: [80, 0.5, -48], r: 2.5, tall: 1, hold: 1, pace: 5, text: 'Fly past the back of the ship, into the box.' },
      { kind: 'inspect', near: 3, far: 6, hold: 1.5, pace: 3, text: 'Now photograph the rudder. It steers the ship.',
        parts: [{ at: [ship.x1 + 2.4, -1.2, ship.z], side: 90, name: 'Rudder' }] }],
  }),
  L({
    id: 'containers', title: 'Find the marked containers', goal: 'Find four marked roofs, then read two number plates.', tilt: -45, par: 130, after: 'solar', eye: [36, 14, -20],
    brief: [PORT, 'A harbour has thousands of containers, and sometimes one is in the wrong place. From above, a drone finds it in minutes.', 'Look for **orange roofs with a white cross**. Low ones hide between tall stacks, so look at both sides.', 'Then sink into the open lane and read two number plates. The lane is narrow: stop, turn, then move.'],
    watch: ['Flying too fast to look between the stacks.', 'Turning and sliding at the same time between the containers.'],
    steps: [
      { kind: 'search', start: air(27, 18, -8, 180), targets: markedTops, what: 'container', one: 'a marked roof', area: { x0: 20, x1: 60, z0: -4, z1: 42 }, y: 18, tall: 2.5, gap: 13, range: 30, pace: 5, text: 'Search the rows. Find 4 marked roofs.', tip: 'The camera looks down at 45 degrees.' },
      { kind: 'hover', at: [36, 17, -5], r: 1.8, tall: 1.5, hold: 1, text: 'Stay high. Fly to the box in front of the lane.' },
      { kind: 'hover', at: [36, 3.5, -5], r: 1.8, tall: 0.8, hold: 1, tilt: 0, text: 'The camera looks straight ahead now. Sink straight down in front of the lane.' },
      { kind: 'inspect', near: 1.6, far: 3.8, hold: 1.5, pace: 2.5, tilt: 0, text: 'Fly into the lane and read both number plates.', tip: 'Stay in the middle of the lane.', parts: [plate(1, 1, 0, 'Plate A'), plate(2, 0, 2, 'Plate B')] }],
  }),
];

const COLORS = ['#e8a13a', '#d8503a', '#3f8fd0', '#46a86b', '#c9569a'];
export const HARBOUR_GAMES: Lesson[] = [
  L({
    id: 'tower', title: 'Tower stack', goal: 'Stack five crates into one tower.', tilt: -40, par: 170, after: 'pickup',
    brief: ['Pick up a crate, carry it to the tower, and set it on top. Do this five times.', 'A crate stays up when its **middle** is over the crate below. The ring always shows the middle of the top crate, so a crooked tower is still fair.', 'If a crate slides off, the tower still stands. You get the same crate back and can try again.', 'Over the ring, wait until the crate stops swinging. Then {release}.'],
    watch: ['Coming in too low. The crate hangs more than a metre below you.'],
    steps: crates.flatMap((at, i): Step[] => [
      { kind: 'pickup', at, ...(i ? {} : { start: air(-14, 4, 3) }), cargo: { what: 'block', name: 'crate', grams: 160, size: 0.3, color: COLORS[i] }, pace: 3, text: `Pick up crate ${i + 1} of ${crates.length}. Hold still above it.` },
      { kind: 'drop', at: tower, r: i ? 0.65 : 1.2, soft: 0.8, stack: true, name: i ? 'tower' : 'ring', pace: 3, text: i ? 'Set it on top of the tower. Stop above it, sink slowly, then {release}.' : 'Set it down inside the ring, then {release}.' }]),
  }),
];
