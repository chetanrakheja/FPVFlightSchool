import { FLOOD, ROOFTOPS } from '../../sim/sites';
import type { V3 } from '../../sim/world';
import type { Lesson, Step } from '../types';

const air = (x: number, y: number, z: number, heading = 0) => ({ at: [x, y, z] as V3, heading, air: true });
const { sweets, grandmother, chemist, workshop } = ROOFTOPS.roofs, HIGH = 19;
const above = ([x, , z]: V3): Step => ({ kind: 'hover', at: [x, HIGH, z], r: 3, tall: 1.6, hold: 0.6, pace: 4, text: 'Climb straight up, above the tanks and stairs.', hint: { throttle: 0.6 } });

export const ROOF_DELIVERY: Lesson = {
  id: 'sweets', whole: true, title: 'Sweets over the roofs', goal: 'Carry sweets and medicine from roof to roof across the old city.', map: 'rooftops', mode: 'angle', view: 'fpv', tilt: -15, par: 100, after: 'roof', eye: [-31, 12, -58],
  brief: ['The lanes of the old city are too narrow for a car. Over the roofs it is only a minute.', 'Climb straight up from a roof **before** you fly on. Tanks, stairs and wires are higher than the roof you leave.', 'Every roof has a different height. The height on the screen jumps when you cross an edge. Watch the **ring**, not the number.'],
  watch: ['Washing lines and wires. Come down from straight above the ring.', 'Before you drop anything from a real drone, ask DGCA what permission you need. Never fly a load over people.'],
  steps: [
    { kind: 'pickup', start: air(sweets[0], sweets[1] + 4, sweets[2] + 4), at: sweets, cargo: { what: 'parcel', name: 'box of sweets', grams: 150 }, pace: 3, text: 'Hook on the box of sweets on the roof of the shop.', tip: 'Come down to 1 m above it and stay still.' }, above(sweets),
    { kind: 'drop', at: grandmother, r: 2.4, soft: 1, high: HIGH, name: 'roof', pace: 8, text: 'Grandmother waits for her sweets. Lower the box into the ring on her roof, then {release}.', tip: 'Stop high above the ring first. Then sink.' },
    { kind: 'pickup', at: chemist, cargo: { what: 'medicine', name: 'medicine box', grams: 120 }, start: air(chemist[0], chemist[1] + 5, chemist[2] + 4), pace: 3, text: 'Now the roof of the chemist. Hook on the medicine.' }, above(chemist),
    { kind: 'drop', at: workshop, r: 1.8, soft: 0.8, high: HIGH, name: 'roof', pace: 8, text: 'Take it over the market to the workshop. This ring is smaller. Gently, then {release}.' }],
};

const jackets = { what: 'jackets', name: 'life jackets', grams: 140 } as const;
/** Beside each person, never on top of them. */
const beside: V3[] = [[-22.4, 1.5, -26], [33, 1.5, -50], [-5, 1.5, -72.4]];
const drop = (i: number, text: string, more: object = {}): Step => ({ kind: 'drop', at: beside[i], r: 2.3, soft: 3, high: 11, cargo: jackets, name: 'roof', pace: 7, text, ...more });
export const FLOOD_RESCUE: Lesson = {
  id: 'floodrescue', title: 'Flood rescue', goal: 'Find three people, drop life jackets, and lead the rescue boat to them.', map: 'flood', mode: 'angle', view: 'fpv', tilt: -40, par: 210, after: 'search', time: 'dusk', eye: [0, 3, -4], people: FLOOD.people,
  brief: ['In a flood, streets turn into rivers and boats cannot see over the houses. A drone finds people first, and then shows the boat the way.', 'There are three parts. **Search** from above. **Drop** life jackets beside each person. Then **lead the boat**: it follows the light of your drone through the streets.', 'The boat must stay on the water, so it takes the corners slowly. Keep within 20 m of it and not too high, or the crew loses your light.'],
  watch: ['Flying ahead of the boat. Wait for it at the corners.', 'In a real flood, stay away unless the rescue team asks you to fly. Helicopters need that air.', 'Before you drop anything from a real drone, ask DGCA what permission you need. Drop beside people, never over them.'],
  steps: [
    { kind: 'search', start: air(-26, 16, -8), targets: FLOOD.people, what: 'person', one: 'a person', area: { x0: -40, x1: 40, z0: -76, z1: -16 }, y: 16, tall: 3.5, gap: 26, range: 40, pace: 6.5, text: 'Search the flooded town. Find 3 people on the roofs.', tip: 'They stand on a bright sheet beside a lantern.' },
    drop(0, 'Drop life jackets into the ring beside the first person. They are soft: 3 m is low enough. {Release}.', { start: air(-14, 11, -14, 320) }),
    drop(2, 'Now the second roof, further down the street. {Release}.'), drop(1, 'And the third roof, across the town. {Release}.'),
    { kind: 'lead', people: FLOOD.people, speed: 4, start: air(0, 10, -18), tilt: -30, pace: 5, text: 'Lead the boat to all three houses, then back to the bank. It follows your light.', tip: 'Stay over the street, a little ahead of the boat. The small picture shows it under you.' }],
};
