import { RACE_CIRCUIT, BANDO } from '../sim/maps';
import type { Gate } from '../sim/world';
import type { Lesson, Look, Module, Step } from './types';

const ring = (x: number, y: number, z: number, heading: number, w = 5, h = 3.4): Gate => ({ at: [x, y, z], heading, w, h, ghost: true });
const gate = (x: number, y: number, z: number, heading: number, w = 3.4, h = 3): Gate => ({ at: [x, y, z], heading, w, h });
/** Rings around a circle. dir 1 = clockwise from above (right turns). `from` is the compass bearing of the first ring as seen from the centre. */
function circle(cx: number, cz: number, r: number, n: number, dir: 1 | -1, from: number, y0: number, y1 = y0): Gate[] {
  return Array.from({ length: n }, (_, i) => {
    const b = from + (dir * 360 * i) / n, a = (b * Math.PI) / 180;
    return ring(cx + r * Math.sin(a), y0 + ((y1 - y0) * i) / (n - 1), cz - r * Math.cos(a), (((b + dir * 90) % 360) + 360) % 360);
  });
}

const HOME: [number, number] = [0, 0];
export const arm: Step = { kind: 'arm', text: '{Arm}.', tip: 'Pilots call this arming. The propellers spin, but the drone stays down.', hint: { throttle: 0 }, start: { at: [0, 0, 0], heading: 0 } };
const land = (at = HOME, r = 2.5): Step => ({ kind: 'land', at, r, text: 'Land on the orange pad. When you are down, {disarm}.', tip: 'Sink slowly, all the way to the ground.' });
export const takeoff = (y = 2.5): Step => ({ kind: 'hover', at: [0, y, 0], r: 3, tall: 1.2, hold: 2, text: `{T+} to take off. Stay inside the orange box, about ${y} m up, for 2 seconds.`, tip: 'Go gently until it lifts. Then a little less, to stop climbing.', hint: { throttle: 0.42 } });
const air = (y = 3, x = 0, z = 0, heading = 0) => ({ at: [x, y, z] as [number, number, number], heading, air: true });

const RIGHT_BOX = [ring(-14, 4, -16, 0), ring(0, 4, -32, 90), ring(14, 4, -16, 180), ring(0, 4, -4, 270)];
const LEFT_BOX = [ring(14, 4, -16, 0), ring(0, 4, -32, 270), ring(-14, 4, -16, 180), ring(0, 4, -4, 90)];
const EIGHT = [...circle(11, -22, 11, 8, 1, 270, 4), ...circle(-11, -22, 11, 8, -1, 90, 4), ring(0, 4, -22, 0)];

// Big coloured balls to point the nose at, and the pilot standing by the pad.
const RED: Look = { at: [18, 3, -12], name: 'RED', color: '#e02d1b' };
const BLUE: Look = { at: [-18, 3, -12], name: 'BLUE', color: '#1f6fd6' };
const YELLOW: Look = { at: [0, 3, -24], name: 'YELLOW', color: '#f2c01d' };
const PILOT: Look = { at: [0, 1.2, 7], name: 'PILOT', color: '#ff5a1f', person: true };

const L = (l: Lesson) => l;

export const MODULES: Module[] = [
  {
    id: 'ground', title: 'Ground school', about: 'Know the sticks and the checks before the motors spin.',
    lessons: [
      L({
        id: 'sticks', title: 'What each stick does', goal: 'Move every control and watch what the drone does.',
        map: 'field', mode: 'angle', view: 'los', eye: [0, 3.1, 3.6], bench: true, tilt: 10, par: 60, dgca: 'R1.S.2',
        brief: [
          'The drone is on an invisible stand, so nothing can go wrong. You are standing behind it. The **orange propellers are the front**, also called the nose.',
          'There are only four things to control: **climb or sink** (throttle), **turn** (yaw), **tip forward or back** (pitch) and **tip sideways** (roll).',
          'A drone moves the way it tips. It has no brakes: to stop, you tip it the other way for a moment.',
        ],
        watch: ['If the wrong thing moves, open Controller and run the setup. Fix it now, not in the air.'],
        steps: [
          { kind: 'stick', axis: 'throttle', dir: 1, text: '{T+}. The drone climbs.', tip: 'This control is called throttle: motor power.', hint: { throttle: 1 } },
          { kind: 'stick', axis: 'throttle', dir: -1, text: '{T-}. The drone sinks.', hint: { throttle: 0 } },
          { kind: 'stick', axis: 'yaw', dir: 1, text: '{Y+}. The nose turns right.', tip: 'This is yaw. The drone spins on the spot.', hint: { yaw: 1 } },
          { kind: 'stick', axis: 'yaw', dir: -1, text: '{Y-}. The nose turns left.', hint: { yaw: -1 } },
          { kind: 'stick', axis: 'pitch', dir: 1, text: '{P+}. The nose dips, and the drone would fly forward.', tip: 'This is pitch.', hint: { pitch: 1 } },
          { kind: 'stick', axis: 'pitch', dir: -1, text: '{P-}. It would fly backward. This is also your brake.', hint: { pitch: -1 } },
          { kind: 'stick', axis: 'roll', dir: 1, text: '{R+}. It tips right and would slide right.', tip: 'This is roll.', hint: { roll: 1 } },
          { kind: 'stick', axis: 'roll', dir: -1, text: '{R-}. It would slide left.', hint: { roll: -1 } },
        ],
      }),
      L({
        id: 'preflight', title: 'Pre-flight checks and the law', goal: 'Six questions every pilot in India should be able to answer.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 180, dgca: 'R1.F.1, R1.F.2',
        brief: [
          'Most crashes start on the ground: a loose prop, a tired battery, a person who walked in. Check **airspace, area, aircraft, battery, radio** in that order, every time.',
          'In India the airspace map is on Digital Sky. Green means no permission is needed up to the height limit. Yellow needs air traffic control. Red needs the Central Government.',
          'Law answers here come from the Drone Rules, 2021. Rules change, so check Digital Sky and DGCA before a real flight.',
        ],
        steps: [
          { kind: 'quiz', text: 'You are in a green zone, 20 km from any airport. How high may you fly without permission?', options: ['60 m', '120 m', '400 m', 'No limit'], answer: 1, why: 'A green zone runs up to 400 feet, or 120 m. Above that the airspace is yellow.' },
          { kind: 'quiz', text: 'And if you are 10 km from the edge of an operational airport?', options: ['60 m', '120 m', 'You can never fly there'], answer: 0, why: 'Between 8 and 12 km from an airport perimeter, green stops at 200 feet, or 60 m.' },
          { kind: 'quiz', text: 'Your 5-inch drone weighs 620 g. You fly for fun. Which statement is right?', options: ['Any drone needs a pilot certificate', 'It is a micro drone, so non-commercial flying needs no pilot certificate', 'It is a nano drone, so no rules apply'], answer: 1, why: 'Micro is above 250 g and up to 2 kg. Rule 36 exempts nano drones, and micro drones flown for non-commercial purposes.' },
          { kind: 'quiz', text: 'When do you check the Digital Sky map?', options: ['Once, when you buy the drone', 'Before every flight', 'Only near airports'], answer: 1, why: 'Rule 21 makes it mandatory before every operation. A temporary red zone can appear for up to 96 hours at a time.' },
          { kind: 'quiz', text: 'A helicopter appears, far away and low. What do you do?', options: ['Film it', 'Hold position', 'Get down and stay clear'], answer: 2, why: 'Manned aircraft always have right of way. Descend and land.' },
          { kind: 'quiz', text: 'The battery is connected. When do the props become dangerous?', options: ['Only when armed', 'From the moment the battery is connected', 'Only at high throttle'], answer: 1, why: 'Treat a powered drone as live. Fit props last, stand back, and keep people away.' },
        ],
      }),
    ],
  },
  {
    id: 'first', title: 'First flights', about: 'Self-levelling is on. Let go of the right stick and it levels itself.',
    lessons: [
      L({
        id: 'takeoff', title: 'Take off and land', goal: 'Start the motors, lift off, hover and land.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 45, dgca: 'R1.S.3, R1.S.4',
        brief: [
          'You see what the drone sees. If that is confusing, change the view to **Behind** or **Ground** at any time.',
          'Throttle sets **power, not height**. At one point, power equals weight and the drone hovers. A little more and you climb, a little less and you sink. On touch sticks, a game controller or the keyboard, letting go holds your height.',
          'The small round map near the sticks looks down from above: keep the white arrow inside the ring. The bar beside it shows height: keep the white line inside the coloured part.',
        ],
        watch: ['With a radio: pulling the throttle all the way down in the air. The drone falls.', 'Big throttle movements. Small ones are enough.'],
        steps: [arm, takeoff(2.5), land()],
      }),
      L({
        id: 'hover', title: 'Hold a hover', goal: 'Stay inside the box for 8 seconds.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 60, dgca: 'R1.F.4',
        brief: [
          'A hover is never still. It is many small corrections, made early.',
          'Correct, then **take the correction off**. If the drone drifts right, tap left and return to centre before it starts moving left.',
        ],
        watch: ['Waiting until the drift is large, then over-correcting.'],
        steps: [arm, takeoff(2.5),
          { kind: 'hover', at: [0, 2.5, 0], r: 2, tall: 0.9, hold: 8, text: 'Stay inside the box for 8 seconds.', tip: 'Small taps, then let go. Follow the orange help line.', hint: { throttle: 0.42 } },
          land()],
      }),
      L({
        id: 'ladder', title: 'Throttle ladder', goal: 'Stop exactly at 2, 5, 8 and back down.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 80, dgca: 'R1.F.4',
        brief: [
          'To stop a climb you must cut power **before** you arrive, and to stop a descent you must add it before. Lead the drone.',
        ],
        watch: ['Sinking straight down fast. The drone falls into its own dirty air and wobbles. Come down slowly.'],
        steps: [arm, takeoff(2),
          { kind: 'hover', at: [0, 5, 0], r: 4, tall: 0.8, hold: 3, text: 'Climb to 5 m and stop there for 3 seconds.' },
          { kind: 'hover', at: [0, 8, 0], r: 4, tall: 0.8, hold: 3, text: 'Climb to 8 m. Hold 3 seconds.' },
          { kind: 'hover', at: [0, 5, 0], r: 4, tall: 0.8, hold: 3, text: 'Back down to 5 m.', tip: 'Add power early to stop the descent.' },
          { kind: 'hover', at: [0, 2, 0], r: 4, tall: 0.7, hold: 3, text: 'Down to 2 m. Hold 3 seconds.' },
          land()],
      }),
      L({
        id: 'slide', title: 'Pitch and roll', goal: 'Visit four boxes without turning the nose.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 80, dgca: 'R1.F.5',
        brief: [
          'Tip, coast, brake. Pushing the stick starts a movement. Centring it keeps you gliding. The opposite stick stops you.',
          'When you tip, part of your lift points sideways, so you sink a little. Add a touch of throttle.',
        ],
        steps: [arm, takeoff(3),
          { kind: 'hover', at: [6, 3, 0], r: 2, tall: 1.3, hold: 2, text: '{R+} gently to slide into the box on the right. Do not turn.', hint: { roll: 0.35, throttle: 0.42 } },
          { kind: 'hover', at: [6, 3, -9], r: 2, tall: 1.3, hold: 2, text: '{P+} gently to go forward to the next box.', hint: { pitch: 0.35, throttle: 0.42 } },
          { kind: 'hover', at: [-6, 3, -9], r: 2, tall: 1.3, hold: 2, text: '{R-} gently to slide left, all the way across.', hint: { roll: -0.35, throttle: 0.42 } },
          { kind: 'hover', at: [-6, 3, 0], r: 2, tall: 1.3, hold: 2, text: '{P-} gently to fly backward to the last box.', hint: { pitch: -0.35, throttle: 0.42 } },
          { kind: 'hover', at: [0, 3, 0], r: 2, tall: 1.3, hold: 1, text: 'Return over the pad.' },
          land()],
      }),
      L({
        id: 'nosein', title: 'Point the nose', goal: 'Turn on the spot to face each target, and finally yourself.',
        map: 'field', mode: 'angle', view: 'los', tilt: 10, par: 100, dgca: 'R1.F.3',
        brief: [
          'Coloured balls stand around the field. **Turn the drone until its nose points at the ball you are asked for**, and stay in the box while you do it.',
          'From behind or from the ground, a white arrow shows where the nose points and a coloured arrow shows where it should point. In FPV, bring the ball to the middle of the screen, left to right.',
          'Last, you face the pilot: a person in an orange vest standing where you take off. That is you. Seen from the ground, left and right now look swapped. You need this the day your video cuts out and you must land by eye.',
        ],
        watch: ['Drifting out of the box while you think about turning. Stop the turn, fix the drift, then turn again.'],
        steps: [arm, takeoff(3),
          { kind: 'hover', at: [0, 3, 0], r: 3, tall: 1.4, hold: 3, look: RED, text: 'Point the nose at the RED ball and hold for 3 seconds.', hint: { yaw: 0.4 } },
          { kind: 'hover', at: [0, 3, 0], r: 3, tall: 1.4, hold: 3, look: BLUE, text: 'Now point it at the BLUE ball. Hold for 3 seconds.', hint: { yaw: -0.4 } },
          { kind: 'hover', at: [0, 3, 0], r: 3, tall: 1.4, hold: 4, look: PILOT, text: 'Turn round to face the PILOT in the orange vest. Hold for 4 seconds.', tipIn: { los: 'The drone now looks at you, so sideways moves look reversed. If it drifts, push the stick towards the side it drifts to.', fpv: 'You should see a person in an orange vest.', chase: 'You should see a person in an orange vest ahead of the drone.' } },
          { kind: 'hover', at: [0, 3, 0], r: 3, tall: 1.4, hold: 2, look: YELLOW, text: 'Turn away again, to the YELLOW ball.' },
          land()],
      }),
    ],
  },
  {
    id: 'circuits', title: 'Circuits', about: 'Join the controls together, through the camera.',
    lessons: [
      L({
        id: 'forward', title: 'Fly out and stop', goal: 'Three rings, then a clean stop.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 45, dgca: 'R1.S.3',
        brief: [
          'Look where you want to go: at the middle of the ring, then at the next ring before you have passed this one.',
          'To stop, pull back early. The nose rises and you lose sight of the ground for a moment. That is normal.',
        ],
        steps: [arm, takeoff(3),
          { kind: 'gates', gates: [ring(0, 3, -12, 0), ring(0, 4, -26, 0), ring(0, 3, -40, 0)], text: '{P+} to fly forward through the three rings.', hint: { pitch: 0.3, throttle: 0.45 }, pace: 5 },
          { kind: 'hover', at: [0, 3, -52], r: 3, tall: 1.6, hold: 2, text: 'Stop inside the box and hold for 2 seconds.', tip: 'Brake before you get there: {p-} for a moment.', hint: { pitch: -0.4, throttle: 0.42 } }],
      }),
      L({
        id: 'turns', title: 'Smooth turns', goal: 'Turn with roll and yaw together, both ways.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 60, dgca: 'R1.F.10',
        brief: [
          'Yaw alone only spins the nose while the drone keeps sliding the old way. Roll alone slides you sideways. **Together they make a turn.**',
          'Start the roll, add yaw the same way, hold a little forward pitch, and add a touch of throttle.',
        ],
        watch: ['Losing height in the turn. A tilted drone has less lift.'],
        steps: [
          { kind: 'gates', start: air(4), gates: [ring(0, 4, -12, 0), ring(8, 4, -25, 60), ring(22, 4, -28, 110), ring(30, 4, -16, 180)], text: 'Follow the rings to the right. To turn, {y+} and {r+} together, a little.', hint: { roll: 0.35, yaw: 0.35, pitch: 0.25, throttle: 0.48 }, pace: 5 },
          { kind: 'gates', start: air(4), gates: [ring(0, 4, -12, 0), ring(-8, 4, -25, 300), ring(-22, 4, -28, 250), ring(-30, 4, -16, 180)], text: 'Now to the left: {y-} and {r-} together, a little.', hint: { roll: -0.35, yaw: -0.35, pitch: 0.25, throttle: 0.48 }, pace: 5 }],
      }),
      L({
        id: 'square', whole: true, title: 'Square circuit', goal: 'One square to the right, one to the left.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 110, dgca: 'R1.S.8, R1.F.12',
        brief: ['Four straight legs with a tidy corner between each. Keep the same height and speed all the way round.', 'Most people have a favourite turning side. Practise the other one.'],
        steps: [
          { kind: 'gates', start: air(4, -14, -2), gates: RIGHT_BOX, text: 'Fly the square with right-hand turns.', pace: 5 },
          { kind: 'gates', start: air(4, 14, -2), gates: LEFT_BOX, text: 'Now with left-hand turns.', pace: 5 }],
      }),
      L({
        id: 'circle', whole: true, title: 'Circles', goal: 'One steady circle each way.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 80, dgca: 'R1.F.13',
        brief: ['A circle is one turn that never ends. Find a stick position that works and make tiny changes to it.', 'If the circle grows, add yaw and roll. If it shrinks, relax them.'],
        steps: [
          { kind: 'gates', start: air(4, 4, -8, 270), gates: circle(0, -22, 13, 10, 1, 180, 4), text: 'Circle to the right.', hint: { roll: 0.3, yaw: 0.35, pitch: 0.25, throttle: 0.47 }, pace: 5 },
          { kind: 'gates', start: air(4, -4, -8, 90), gates: circle(0, -22, 13, 10, -1, 180, 4), text: 'Circle to the left.', hint: { roll: -0.3, yaw: -0.35, pitch: 0.25, throttle: 0.47 }, pace: 5 }],
      }),
      L({
        id: 'eight', whole: true, title: 'Figure of eight', goal: 'Join a right and a left circle.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 70, dgca: 'R1.F.14',
        brief: ['The hard part is the middle, where one turn becomes the other. Level out for a moment at the crossing, look for the next ring, then roll the other way.'],
        steps: [{ kind: 'gates', start: air(4, 0, -10), gates: EIGHT, text: 'Fly the full figure of eight.', pace: 5 }],
      }),
      L({
        id: 'spiral', whole: true, title: 'Climbing and descending turns', goal: 'Spiral up to 14 m and back down.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 90, dgca: 'R1.F.11',
        brief: ['Now throttle works at the same time as the turn. Set the turn first, then change height with throttle alone.', 'On the way down, keep moving forward. That keeps you out of your own dirty air.'],
        steps: [
          { kind: 'gates', start: air(4, 4, -8, 270), gates: circle(0, -22, 14, 12, 1, 180, 4, 14), text: 'Spiral up to the right.', hint: { roll: 0.3, yaw: 0.3, pitch: 0.25, throttle: 0.55 }, pace: 5 },
          { kind: 'gates', start: air(14, -4, -8, 90), gates: circle(0, -22, 14, 12, -1, 180, 14, 4), text: 'Spiral down to the left.', hint: { roll: -0.3, yaw: -0.3, pitch: 0.25, throttle: 0.38 }, pace: 5 }],
      }),
    ],
  },
  {
    id: 'acro', title: 'Acro mode', about: 'No self-levelling. This is how FPV is really flown.',
    lessons: [
      L({
        id: 'acrohover', title: 'Acro: hold it level', goal: 'Hover with nothing levelling the drone but you.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 10, par: 45,
        brief: [
          'In self-level mode the stick sets an **angle**. In acro the stick sets a **speed of rotation**. Let go, and the drone keeps the angle it has.',
          'So every movement needs two inputs: one to tip it, and one to bring it back.',
          'You will crash a lot here. Everyone does. That is what a simulator is for.',
        ],
        watch: ['Holding the stick over. Tap and release.', 'Using yaw to fix a tilt. Look at the horizon and level it with roll.'],
        steps: [
          { kind: 'hover', start: air(8), at: [0, 8, 0], r: 12, tall: 5, hold: 6, text: 'Stay inside the large box for 6 seconds.', tip: 'Tap, release, look at the horizon.', hint: { throttle: 0.42 } },
          { kind: 'hover', at: [0, 8, 0], r: 6, tall: 3, hold: 8, text: 'Now the smaller box, 8 seconds.', hint: { throttle: 0.42 } }],
      }),
      L({
        id: 'acroforward', title: 'Acro: fly ahead', goal: 'Set an angle, hold it, and take it off.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 45,
        brief: ['The camera now points up by 20°. When you tip forward 20°, the horizon sits in the middle and you fly fast. That is why FPV cameras are tilted.', 'Tip forward with one short push, then leave the pitch stick alone and control height with the throttle.'],
        steps: [{ kind: 'gates', start: air(5), gates: [ring(0, 5, -14, 0, 7, 5), ring(0, 5, -32, 0, 7, 5), ring(0, 5, -50, 0, 6, 4)], text: 'Fly through the three large rings.', hint: { pitch: 0.25, throttle: 0.5 }, pace: 6 },
          { kind: 'hover', at: [0, 5, -66], r: 6, tall: 3, hold: 2, text: 'Slow down and hold inside the box.', tip: 'Pull back to level, then a bit more to brake.' }],
      }),
      L({
        id: 'acroturns', whole: true, title: 'Acro: banked turns', goal: 'A figure of eight with no help.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 80, dgca: 'R1.F.14',
        brief: ['Roll into the bank and centre the stick: the bank stays. Then yaw and a little pull bring the nose round. Roll back out the same amount.', 'Bank, turn, un-bank. Say it out loud.'],
        steps: [{ kind: 'gates', start: air(5, 0, -8), gates: EIGHT.map((g) => ({ ...g, w: 6.5, h: 5, at: [g.at[0], 5, g.at[2]] as [number, number, number] })), text: 'Fly the figure of eight in acro.', pace: 6 }],
      }),
      L({
        id: 'gates', whole: true, title: 'Real gates', goal: 'Six solid gates you can hit.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 60,
        brief: ['Line up early. A gate is easy when you arrive straight, and hard when you arrive turning.', 'Aim for the middle and look through the gate, not at the post. You fly where you look.'],
        steps: [{ kind: 'gates', start: air(2.5), gates: [gate(0, 1.8, -14, 0), gate(5, 1.8, -34, 25), gate(22, 2.5, -48, 80), gate(40, 1.8, -36, 160), gate(38, 1.8, -14, 200), gate(20, 1.8, 0, 270)], text: 'Fly all six gates in order.', pace: 6 }],
      }),
      L({
        id: 'recovery', title: 'Lost and upside down', goal: 'Recover from four bad positions.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 60, dgca: 'R1.F.8',
        brief: ['When you do not know which way is up: **throttle down, level it, throttle up**. In that order.', 'Power while upside down pushes you into the ground. With height you have time. Find the horizon, roll it level, then add power.'],
        steps: [
          { kind: 'recover', hold: 2, start: { ...air(35), roll: 70, speed: 4 }, text: 'Heavy bank to the right. Level it and hold steady for 2 seconds.', hint: { roll: -0.5 } },
          { kind: 'recover', hold: 2, start: { ...air(35), pitch: 75, speed: 6 }, text: 'Nose pointing at the ground. Pull up.', hint: { pitch: -0.5 } },
          { kind: 'recover', hold: 2, start: { ...air(40), roll: 180 }, text: 'Upside down. Throttle off, roll level, then power.', hint: { throttle: 0, roll: 0.8 } },
          { kind: 'recover', hold: 2, start: { ...air(40), roll: 130, pitch: 40, heading: 120, speed: 6 }, text: 'Tumbling and turned round. Recover.' }],
      }),
    ],
  },
  {
    id: 'freestyle', title: 'Tricks and racing', about: 'Each trick is a simple rotation. Height is your safety net.',
    lessons: [
      L({
        id: 'punch', title: 'Punch-out and dive', goal: 'Full power up, then fall and catch it.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 45,
        brief: ['A punch-out is full throttle, straight up. Watch how long the drone keeps climbing after you cut the power.', 'On the way down, start adding power well before you think you need to.'],
        steps: [
          { kind: 'altitude', start: air(3), above: 40, text: 'Punch up past 40 m.', hint: { throttle: 1 } },
          { kind: 'altitude', below: 12, text: 'Cut the throttle and drop below 12 m.', hint: { throttle: 0.1 } },
          { kind: 'recover', hold: 2, text: 'Catch it. Hold steady for 2 seconds.', hint: { throttle: 0.6 } }],
      }),
      L({
        id: 'roll', title: 'The roll', goal: 'One full roll to each side, or two of either.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 45,
        brief: ['Pop the throttle to climb, **cut it**, then full roll. Release the stick as the horizon comes back level. Add power to catch it.', 'Why cut the power? Because halfway round, power points at the ground.'],
        watch: ['Rolling slowly. A fast roll loses less height.'],
        steps: [
          { kind: 'trick', trick: 'roll', start: air(18), text: 'Pop up, cut, full roll, catch.', hint: { roll: 1, throttle: 0.1 } },
          { kind: 'trick', trick: 'roll', text: 'Again. Try the other direction.', hint: { roll: -1, throttle: 0.1 } }],
      }),
      L({
        id: 'flip', title: 'The flip', goal: 'Flip twice, forwards or backwards.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 45,
        brief: ['The same as a roll, but with pitch. You see sky, then ground, then the horizon again.', 'Wait for the horizon before you add power.'],
        steps: [
          { kind: 'trick', trick: 'flip', start: air(18), text: 'Pop up, cut, full pitch, catch.', hint: { pitch: 1, throttle: 0.1 } },
          { kind: 'trick', trick: 'flip', text: 'Once more.', hint: { pitch: -1, throttle: 0.1 } }],
      }),
      L({
        id: 'splits', title: 'Split-S', goal: 'Turn back the way you came, and lower.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 40,
        brief: ['Fly forward, roll **half way** so you are upside down, then pull back. You swoop down and come out facing the other way.', 'It costs height, so start high. It is the quickest way to turn round.'],
        watch: ['Pulling before you are fully upside down. You come out crooked.'],
        steps: [{ kind: 'trick', trick: 'splits', start: { ...air(28), speed: 5 }, text: 'Half roll, then pull back until you are level.', hint: { pitch: -0.8, throttle: 0.25 } }],
      }),
      L({
        id: 'powerloop', title: 'Power loop', goal: 'A loop up, over the gate and back through.',
        map: 'field', mode: 'acro', view: 'fpv', tilt: 20, par: 45,
        brief: ['Go through the gate, pull back and add power. You travel up, over the top of the gate upside down, and come down in front of it again.', 'Ease the power off at the top and let gravity bring you round. Then add it again on the way down.'],
        watch: ['Too little speed at the start. The loop needs energy.'],
        steps: [
          { kind: 'gates', start: air(2.5, 0, 6), gates: [gate(0, 1.9, -14, 0, 4.5, 3.4)], text: 'Go through the gate with speed.', pace: 9 },
          { kind: 'trick', trick: 'powerloop', text: 'Pull back and loop up over the gate.', hint: { pitch: -0.7, throttle: 0.7 } }],
      }),
      L({
        id: 'gaps', whole: true, title: 'Building gaps', goal: 'Through three floors and down the shaft.',
        map: 'bando', mode: 'acro', view: 'fpv', tilt: 20, par: 75,
        brief: ['A new place and tight spaces. Slow is smooth: go in slowly, level and in the middle.', 'Indoors, small throttle movements matter most. Look at the exit, not the walls.'],
        steps: [{
          kind: 'gates', start: air(2.2, 0, -16), pace: 4, text: 'Enter on the ground floor and follow the rings.',
          gates: [ring(0, 2, BANDO.z + 8.7, 0, 5, 3.4), ring(0, 2, BANDO.z - 8.7, 0, 5, 3.4), ring(-6, 9, BANDO.z - 20, 270, 6, 5), ring(-20, 9, BANDO.z - 14, 180, 6, 5), ring(-20, 9, BANDO.z + 12, 180, 6, 5), ring(-8, 6.6, BANDO.z + 22, 90, 6, 5), ring(0, 6.6, BANDO.z + 8.7, 0, 5, 3.4), ring(0, 6.6, BANDO.z - 8.7, 0, 5, 3.4)],
        },
        { kind: 'hover', start: { ...air(17, 0, BANDO.z) }, at: [0, 2, BANDO.z], r: 2.6, tall: 1.2, hold: 2, text: 'Now go down the shaft and stop near the ground floor.', tip: 'Straight down, slowly. Add power before you reach the bottom.' }],
      }),
      L({
        id: 'racelap', whole: true, title: 'Race lap', goal: 'One full lap of the ten-gate track.',
        map: 'race', mode: 'acro', view: 'fpv', tilt: 25, par: 60, time: 'dusk',
        brief: ['Fast laps come from smooth lines, not full throttle. Slow a little before a corner and leave it fast.', 'Then fly the same track in Free flight, where every lap is timed.'],
        steps: [{ kind: 'gates', start: air(2, 0, -4), gates: RACE_CIRCUIT, text: 'Ten gates. Go.', pace: 7 }],
      }),
    ],
  },
  {
    id: 'real', title: 'Ready for real', about: 'Wind, darkness, emergencies and airspace.',
    lessons: [
      L({
        id: 'wind', title: 'Flying in wind', goal: 'Hold a hover and fly a square in gusts.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 110, wind: { x: 4.5, z: 1.5, gust: 1.2 },
        brief: ['The wind blows from your left at about 17 km/h. To stay still you must lean into it.', 'Fly out **against** the wind, so that it carries you home when the battery is low.'],
        steps: [
          { kind: 'hover', start: air(4), at: [0, 4, 0], r: 3.5, tall: 1.6, hold: 8, text: 'Hold your place for 8 seconds.', hint: { roll: -0.15, throttle: 0.43 } },
          { kind: 'gates', start: air(4, -14, -2), gates: RIGHT_BOX, text: 'Fly the square. The lean changes on every leg.', pace: 5 }],
      }),
      L({
        id: 'night', whole: true, title: 'Night circuit', goal: 'Fly the square by lights alone.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 70, time: 'night', dgca: 'R1.S.10',
        brief: ['At night you lose the horizon and the feeling of speed. Trust the artificial horizon and the height reading on the screen.', 'Fly slower than you think you need to.'],
        steps: [{ kind: 'gates', start: air(4, -14, -2), gates: RIGHT_BOX, text: 'Fly the lit square.', pace: 4.5 }, { kind: 'hover', at: [0, 3, -4], r: 3.5, tall: 1.6, hold: 2, text: 'Stop inside the lit box.' }],
      }),
      L({
        id: 'emergency', title: 'Emergencies', goal: 'Low battery, a person on the field, a damaged prop.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 110, dgca: 'R1.S.11, R1.F.18',
        brief: [
          '**Low battery:** come back at once. Land with power to spare.',
          '**Someone walks in:** stop, climb a little, and land away from them.',
          '**Broken prop or loss of control near people:** disarm. A dropped drone is better than a flying one.',
        ],
        steps: [
          { kind: 'quiz', text: 'On the ground, you switch your radio off to test the failsafe. What should the drone do?', options: ['Keep the last command', 'Go to full throttle', 'Do what you set up: drop, or return home if it has GPS'], answer: 2, why: 'Test the failsafe with the props off, before the first flight of a new build.' },
          { kind: 'land', start: air(5, 0, -40, 180), at: HOME, r: 4, limit: 40, alarm: 'LAND NOW: 3.4 V per cell', text: 'Battery is low. Land on the orange pad within 40 seconds, then {disarm}.', pace: 6 },
          { kind: 'land', start: air(5, 0, -8), at: [16, -8], r: 4, limit: 40, alarm: 'PERSON ON THE PAD', text: 'Someone is on the pad. Land on the spare pad marked in orange, then {disarm}.', pace: 5 },
          { kind: 'disarm', start: air(3, 0, -30), shake: 14, limit: 6, alarm: 'PROP DAMAGED', text: 'It is shaking badly. Quick: {disarm}.' }],
      }),
      L({
        id: 'airspace', title: 'Green, yellow and red', goal: 'Reach the far pad without breaking airspace.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 80, dgca: 'R1.F.1', ceiling: 12,
        zones: [{ kind: 'red', at: [0, -34], r: 15 }, { kind: 'yellow', at: [30, -40], r: 14 }],
        brief: [
          'The zones are shrunk to fit the ground. Red is closed. Yellow needs permission you do not have. The ceiling here is 12 m, standing in for the real 120 m.',
          'Zones start at the ground. You cannot fly over or under them.',
          'Plan the route **before** you take off. The way round is on the left.',
        ],
        steps: [arm, takeoff(3), { kind: 'land', at: [0, -66], r: 4, text: 'Fly round the coloured zones, land on the far pad, then {disarm}.', pace: 5 }],
      }),
      L({
        id: 'check', whole: true, title: 'Practice skill check', goal: 'One clean flight with everything in it.',
        map: 'field', mode: 'angle', view: 'fpv', tilt: 10, par: 170, dgca: 'R1.S.T (practice only)',
        brief: ['Take off, hover, a square, a figure of eight, and a landing. Try to finish with no crash.', 'We built this from the exercise list in the DGCA syllabus. It is practice, not an official test. Hours here do not count: only a DGCA-authorised training organisation can certify you.'],
        steps: [arm, takeoff(3),
          { kind: 'hover', at: [0, 3, 0], r: 2, tall: 1, hold: 6, text: 'Hold a precise hover for 6 seconds.' },
          { kind: 'gates', gates: RIGHT_BOX, text: 'Fly the square.', pace: 5 },
          { kind: 'gates', gates: [ring(0, 4, -12, 0), ...EIGHT], text: 'Fly the figure of eight.', pace: 5 },
          { ...land(), pace: 5 } as Step],
      }),
    ],
  },
];

export const LESSONS: Lesson[] = MODULES.flatMap((m) => m.lessons);
export const lessonGates = (l: Lesson) => l.steps.flatMap((s) => (s.kind === 'gates' ? s.gates : []));
