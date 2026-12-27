import type { Lesson } from '../types';
import { air, job } from './helpers';

export const MIST_TRAIN: Lesson = job({
  id: 'mist', title: 'Train in the mist', goal: 'Film a train in thick fog, then find the way home.', map: 'railway', weather: 'fog', traffic: 51, tilt: -38, par: 125, after: 'jeep',
  brief: ['On winter mornings in North India the fog is so thick that trains run late. Here you see about **60 metres**.', 'First film the train from the side. It stops, then it drives on. Stay beside it, high above the wires.', 'Then fly home. You cannot see the helipad from there. Trust two things: the **height reading**, and the **marker** that shows the way and the distance to the pad.', 'In India a small drone must stay in sight of its pilot. So a real flight in fog like this is not allowed. If fog comes while you fly, climb to a safe height and come back at once.'],
  watch: ['Sinking to see the ground better. The wires and the footbridge are down there.', 'Flying fast. In fog you see things late.'],
  steps: [
    { kind: 'film', start: air(1, 14, -46, 90), x: 1, y: 14, near: 11, far: 27, hold: 28, pace: 8, text: 'Film the train. Stay beside it at 14 m.', tip: 'Match its speed. It slows down before each stop.' },
    { kind: 'land', at: [0, 0], r: 2.5, high: 14, pace: 6, text: 'Now find the way home. Stay at 14 m, follow the marker, and land on the helipad. Then {disarm}.', tip: 'Look at the height and at the distance, not only at the picture.' }],
});
