import type { Gate, V3 } from '../../sim/world';
import type { Lesson } from '../types';
import { air, job } from './helpers';

const ring = (x: number, y: number, z: number, heading: number, w = 6, h = 4): Gate => ({ at: [x, y, z], heading, w, h, ghost: true });

export const LOST_DRONE: V3 = [12, 0.05, -84];
export const LOST_SIGNAL: Lesson = job({
  id: 'lostsignal', title: 'Lost signal', goal: 'Find a drone behind a building, and keep your own picture.', map: 'bando', tilt: -50, par: 130, after: 'goats', signal: true,
  brief: ['The picture travels from the drone to your goggles by radio. Concrete, walls and hills **block** it. Then the picture gets noisy, and at last it is gone.', 'It depends on what stands between **you and the drone**. You are on the ground in front of the building.', 'When the picture gets noisy, do not fly on. **Climb** until you can see over the building, or go **back** the way you came.', 'A friend lost a drone behind this building. First you will see how the picture goes. Then find the drone from high up.'],
  watch: ['Waiting to see if it gets better. After 6 seconds without a picture, you start again.', 'The picture and the sticks use different radio links. When the link for the sticks is lost, a real drone does its failsafe: it falls, or flies home if it is set up for that. Set it up before you fly.'],
  steps: [
    { kind: 'gates', start: air(18, 5, -14, 15), gates: [ring(23, 5, -40, 0), ring(8, 5, -60, 290)], pace: 4, text: 'Fly past the building on the right, then behind it. Watch the picture.', tip: 'The noise is part of this step.' },
    { kind: 'signal', up: 32, hold: 1, limit: 40, pace: 5, text: 'The building blocks the signal. Climb straight up until the picture is clear.', hint: { throttle: 0.6 } },
    { kind: 'search', what: 'drone', one: 'the lost drone', targets: [LOST_DRONE], area: { x0: -6, x1: 26, z0: -76, z1: -52 }, y: 32, tall: 2.5, gap: 16, range: 56, pace: 4, text: 'Stay at 32 m and look for the lost drone.', tip: 'It has an orange strap and a red light.' },
    { kind: 'land', at: [0, 0], r: 2.5, high: 26, pace: 6, text: 'Fly back over the building and land on the helipad. Then {disarm}.', tip: 'Stay high until you are past the building.' }],
});

export const BRIDGE_CHECK: Lesson = job({
  id: 'bridge', title: 'Bridge check', goal: 'Photograph five cracks low on the railway bridge, in gusty wind.', map: 'railway', tilt: -10, par: 130, after: 'tracks', eye: [-22, 8, -100], wind: { x: 1.6, z: 0.8, gust: 0.7 },
  brief: ['The rules of Indian Railways ask for every bridge to be inspected **once a year, after the monsoon**. A drone can look at places that are hard to reach from the bank.', 'The trains are stopped and the railway has agreed to this flight. Never fly near a real railway without its permission.', 'Today the wind comes in **gusts**. Wait for the lull, then hold still. Lean a little into the wind.', 'The cracks are ringed with chalk. The water is close below you, so watch your height.'],
  watch: ['Fighting every gust with a big push. Small and early is better.', 'The overhead wires are live. Cross high above them.'],
  steps: [
    { kind: 'inspect', mark: 'crack', start: air(-19, 2, -108, 90), near: 3.5, far: 7, hold: 1.2, pace: 3, text: 'Photograph the cracks on this side.', tip: 'Come in slowly and stop early.',
      parts: [{ at: [-11.62, -1.8, -102.9], side: 300, name: 'Near pier' }, { at: [-11.32, -0.3, -112], side: 270, name: 'Under the beam' }, { at: [-11.62, -1.8, -121.1], side: 240, name: 'Far pier' }] },
    { kind: 'hover', at: [-17, 12, -114], r: 3, tall: 1.5, hold: 0.7, text: 'Climb above the wires.', hint: { throttle: 0.6 } },
    { kind: 'gates', gates: [ring(-9, 12, -112, 90)], pace: 3, text: 'Cross high through the ring.' },
    { kind: 'hover', at: [-1.5, 12, -112], r: 2.5, tall: 1.5, hold: 0.7, text: 'Move clear of the wires before you sink.' },
    { kind: 'inspect', mark: 'crack', near: 3.5, far: 7, hold: 1.2, pace: 3, text: 'Now the two piers from this side.',
      parts: [{ at: [-6.38, -1.8, -121.1], side: 120, name: 'Far pier, east' }, { at: [-6.38, -1.8, -102.9], side: 60, name: 'Near pier, east' }] }],
});

/** Things that do not belong in the yard: a ladder, an open tool box, a pool of oil and a cut cable drum. */
export const THINGS: V3[] = [[22, 0, -112], [50, 0, -117], [57, 0, -91], [27, 0, -93]];
export const PATROL: Lesson = job({
  id: 'patrol', title: 'Night patrol', goal: 'Check a dark yard with the searchlight of the drone.', map: 'energy', time: 'night', searchlight: true, tilt: -45, par: 75, after: 'solar',
  brief: ['A guard with a torch needs a long time to walk round a power station. A drone with a **searchlight** can look at the whole yard in minutes.', 'The light points where the camera points. What is not in the light, you will not see. So fly **rows**, and leave no dark strip between them.', 'Find four things that should not be there. Then check that the door of the store is shut.', 'In the USA, a drone at night must carry a flashing light that can be seen from 3 miles (about 5 km) away. Look up the rules of your own country first.'],
  watch: ['Flying faster than you can look. The circle of light is small.', 'Shining the light at people or drivers. It blinds them.'],
  steps: [
    { kind: 'search', start: air(22, 12, -78), what: 'thing', one: 'something odd', targets: THINGS, area: { x0: 14, x1: 62, z0: -122, z1: -84 }, y: 12, tall: 2.5, gap: 16, range: 27, pace: 4, text: 'Search the yard with your light. Find 4 things that do not belong.', tip: 'A ladder, a tool box, spilled oil, a cable drum.' },
    { kind: 'inspect', mark: 'door', near: 4, far: 8.5, hold: 1.5, pace: 4, parts: [{ at: [38, 1.4, -93.45], side: 180, name: 'Store door' }], text: 'Now shine the light on the door of the store.', tip: 'Come from the side of the solar panels.' }],
});
