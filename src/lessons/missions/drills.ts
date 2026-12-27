import type { V3 } from '../../sim/world';
import { arm, takeoff } from '../curriculum';
import type { Lesson, Module } from '../types';

const air = (x: number, y: number, z: number, heading = 0) => ({ at: [x, y, z] as V3, heading, air: true });
const ring = (x: number, y: number, z: number, heading = 0) => ({ at: [x, y, z] as V3, heading, w: 6, h: 4, ghost: true });
const L = (l: Omit<Lesson, 'mode' | 'view'>): Lesson => ({ mode: 'angle', view: 'fpv', ...l });

export const DRILLS: Module = {
  id: 'drills', title: 'Emergency drills', about: 'Something goes wrong on purpose. Learn it here, where a crash costs nothing.',
  lessons: [
    L({
      id: 'weakmotor', title: 'Weak motor', goal: 'Bring the drone home when it pulls to one side.', map: 'field', tilt: 10, par: 75, after: 'slide',
      brief: ['A worn motor or a chipped propeller gives less lift. The drone then **leans to that side** and drifts, even with your hands off the sticks.', 'Do not fight it with big movements. Push a **little** the other way and keep that small push all the time.', 'Then land soon. A weak motor can stop completely.'],
      watch: ['Letting go of the stick when the drone is still. Here you must keep a small push.', 'Flying on to finish the job. Land first.'],
      steps: [arm, takeoff(3),
        { kind: 'hover', at: [0, 4, -12], r: 3.5, tall: 1.5, hold: 7, trouble: { motor: 1, after: 4, say: 'A left motor is weak. {R+} a little, and keep it there.' }, text: 'Fly to the box and hold your place for 7 seconds.', tip: 'If it pulls to one side, push a little the other way.', hint: { throttle: 0.42 } },
        { kind: 'land', at: [0, 0], r: 3, trouble: { motor: 1 }, alarm: 'WEAK MOTOR: PULLS LEFT', text: 'Bring it back and land on the pad. Then {disarm}.', tip: 'Keep a small push to the right, also while you sink.', hint: { roll: 0.2, throttle: 0.42 } },
        { kind: 'land', start: air(-10, 5, -24), at: [6, -12], r: 2.5, trouble: { motor: -1 }, alarm: 'WEAK MOTOR: PULLS RIGHT', text: 'Now the other side is weak. Land on the pad, then {disarm}.', tip: 'Keep a small push to the left.', hint: { roll: -0.2, throttle: 0.42 } }],
    }),
    L({
      id: 'gust', title: 'Sudden gust', goal: 'Hold on when a strong gust hits.', map: 'field', tilt: 10, par: 75, after: 'wind', time: 'dusk',
      brief: ['A gust can come from nowhere, above all near trees, buildings and before rain. These gusts blow at more than 30 km/h.', 'Lean **into** the wind at once. When the gust ends, take the lean off again, or the drone shoots forward.', 'The blue arrow on the screen shows where the wind pushes you.'],
      watch: ['Keeping the lean after the gust has gone.', 'Coming down in a gust. Wait until it has passed, then land.'],
      steps: [
        { kind: 'hover', start: air(0, 5, -8), at: [0, 5, -8], r: 4, tall: 2, hold: 10, trouble: { after: 3, gust: { x: 9, z: 0, lasts: 4 }, say: 'Gust from the left! {R-} to lean into it.' }, text: 'Hold your place for 10 seconds. A gust will come.', tip: 'Lean into the wind, then take the lean off.', hint: { throttle: 0.42 } },
        { kind: 'gates', gates: [ring(0, 5, -20), ring(0, 5, -34), ring(0, 5, -48)], pace: 4, trouble: { after: 2.5, gust: { x: -9, z: 0, lasts: 3.5 }, say: 'Gust from the right! {R+} to lean into it.' }, text: 'Fly on through the three rings. Another gust is on its way.', tip: 'If it blows you off the line, stop, come back, and try again.' },
        { kind: 'land', at: [0, -58], r: 3, pace: 3, trouble: { after: 3, gust: { x: 0, z: 8, lasts: 3 }, say: 'Gust from ahead! {P+} to lean into it.' }, text: 'Land on the pad, then {disarm}. Wait if a gust hits you.', tip: 'Stop sinking while it blows.' }],
    }),
    L({
      id: 'lowbattery', title: 'Low battery, far from home', goal: 'Land on the nearest charging pad, then fly home.', map: 'farm', tilt: 5, par: 95, after: 'forward', battery: 0.2,
      brief: ['You are almost 130 m from home and the battery is almost empty. Home is **too far**. A charging pad stands half way.', 'Go to the nearest safe place, not to the place you like best. Fly straight and gently: full throttle empties a battery much faster.', 'With no pad near you, land in any open place while you still have power. An empty battery decides for you.'],
      watch: ['Climbing first. Height costs power that you do not have.', 'Hurrying the landing. You have enough for one calm landing.'],
      steps: [
        { kind: 'charge', start: air(100, 5, -80, 225), at: [70, -50], r: 1.3, to: 0.6, pace: 6, alarm: 'LOW BATTERY', text: 'Fly to the charging pad and land. {Disarm}, and wait for 60%.', tip: 'Straight there, gently, no climbing.' },
        { kind: 'arm', text: 'You have enough power now. {Arm}.', hint: { throttle: 0 } },
        { kind: 'hover', at: [70, 4, -50], r: 3, tall: 1.5, hold: 1, text: '{T+} and climb to about 4 m.', hint: { throttle: 0.5 } },
        { kind: 'land', at: [0, 0], r: 2.5, pace: 7, text: 'Now fly home and land on the pad. Then {disarm}.', tip: 'Watch the battery on the way.' }],
    }),
    L({
      id: 'nopicture', title: 'Lost picture', goal: 'Stay calm when the video goes black.', map: 'arena', tilt: 5, par: 70, after: 'nosein',
      brief: ['Walls, trees and distance can cut the video. It often comes back after a few seconds. What you do in those seconds decides the flight.', '**Let go of the right stick.** In self-level the drone levels itself. Then hold your height: the height reading still works.', 'You can also look at the drone itself: change the view to **Ground**. On a real flight, a second person watches the drone for this reason.'],
      watch: ['Pulling the throttle down in a panic. The drone falls.', 'Turning or flying on. You cannot see what is in front of you.'],
      steps: [
        { kind: 'gates', start: air(0, 5, 0), gates: [ring(0, 5, -9)], pace: 3, text: '{P+} gently and fly through the ring.' },
        { kind: 'hover', at: [0, 5, -18], r: 5, tall: 2.5, hold: 9, trouble: { after: 4, blind: 5, say: 'No picture! Let go of the right stick and hold your height.' }, text: 'Stop inside the box and stay there for 9 seconds.', tip: 'No picture? Do less, not more.', hint: { throttle: 0.42 } },
        { kind: 'gates', gates: [ring(0, 5, -28), ring(0, 5, -40)], pace: 3, trouble: { after: 1.5, blind: 4, say: 'No picture again. Stop first: {p-} for a moment, then let go.' }, text: 'Go on through the two rings. If the picture goes, stop and wait.', tip: 'Wait for the picture. Then go on.' },
        { kind: 'land', at: [0, -46], r: 3, text: 'Land on the pad and {disarm}.' }],
    }),
  ],
};
