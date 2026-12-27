import { RIVER_Y, riverX } from '../sim/maps';
import type { V3 } from '../sim/world';

/** Something to find. The id is what gets saved, so it must not change. The hint says where to look, not where it is. */
export interface Place { id: string; at: V3; hint: string }
const p = (id: string, at: V3, hint: string): Place => ({ id, at, hint });

/**
 * Five hidden things for each map, under the id of the map. A map that is missing here is not offered.
 * A test checks that the drone fits at each one and can get there from the open sky.
 */
export const PLACES: Record<string, Place[]> = {
  field: [
    p('verandah', [6.45, 1.8, 55.2], 'Pupils wait here when it rains.'), p('backyard', [-20, 3, 72], 'Nobody looks behind the school.'), p('tank', [52, 8, 40], 'Four legs, and a lot of water above you.'),
    p('shed', [-48, 1.5, 43], 'The shed has a side you cannot see from the start.'), p('screen', [0, 2.5, -94.5], 'The batsman looks at a white screen. Look at its back.'),
  ],
  race: [
    p('stands', [28, 2, 47], 'The fans sit with their backs to it.'), p('gap', [-36, 1.5, -14], 'Between two containers, west of the pits.'), p('stack', [30, 6, -29.5], 'Somebody put one container on top of two others.'),
    p('pitwall', [-24, 0.8, -35], 'Low, on the far side of the orange wall.'), p('lamp', [78, 19, -76], 'Higher than the lights, in the far corner.'),
  ],
  bando: [
    p('shaft', [0, 6.5, -40], 'The lift was never built. The hole was.'), p('corner', [-12, 1.5, -45], 'Ground floor, in a dark corner at the back.'), p('top', [11, 11, -36], 'The highest room, on the east side.'),
    p('hut', [-10, 14.8, -32.6], 'There is a small hut on the roof. Look behind it.'), p('chimney', [34, 31.5, -58], 'Where the smoke once came out.'),
  ],
  valley: [
    p('bridge', [riverX(-70), 0, -70], 'Under the feet of everybody who crosses the river.'), p('temple', [riverX(-150) + 34, 6, -159], 'The temple has a quiet side.'), p('spire', [riverX(-150) + 34, 20, -150], 'A bird would sit at the very top of the temple.'),
    p('water', [riverX(95), RIVER_Y + 1.4, 95], 'Turn round. Follow the river the other way, low over the water.'), p('ridge', [-110, 58, -40], 'High on the slope to the west, above the trees.'),
  ],
  farm: [
    p('pump', [-17, 1.6, -15.6], 'The pump is loud. It is quiet behind its house.'), p('stacks', [15.3, 1.2, -15.6], 'Nine heaps of straw can hide a lot.'), p('canal', [-55, 1.3, -96], 'Follow the canal to its far end.'),
    p('pole', [40, 11.2, -98], 'Birds like to sit on a pole of the power line.'), p('wires', [-20, 6, -98], 'Under the wires, not over them.'),
  ],
  village: [
    p('tower', [-98, 14, -20], 'Climb inside the legs of the water tower.'), p('temple', [45, 3.5, -78.6], 'Between two white pillars, under an orange roof.'), p('school', [-45, 2, -71], 'The school has a back wall too.'),
    p('pond', [96, 1.2, -57], 'Low over still water, between two rows of trees.'), p('post', [98, 1.5, -110], 'Behind the health post, where the road does not go.'),
  ],
  energy: [
    p('nacelle', [0, 40, -78], 'The turbine has a long back. Look there, high up.'), p('pylon', [-70, 8, -90], 'Inside the steel of the middle tower.'), p('panels', [60, 1.2, -50], 'Between two rows of glass, low down.'),
    p('container', [38, 2, -103], 'Behind the control room of the solar farm.'), p('boxes', [36.5, 1, -90], 'Five metal boxes stand in a row, close together.'),
  ],
  warehouse: [
    p('aisle', [16, 1.5, -40], 'The last aisle on the east side, right at the end.'), p('rack', [-4, 7.2, -27], 'Higher than the highest shelf.'), p('wall', [-16, 4.5, -26], 'Halfway up, beside the west wall.'),
    p('canopy', [0, 7, -53], 'Leave by the big door, then look above it.'), p('yard', [12, 1.4, -66.6], 'Outside, behind the containers.'),
  ],
  house: [
    p('table', [4.5, 0.35, -8], 'Dinner is served above it.'), p('cot', [1, 4.1, -7], 'Somebody sleeps under the stars up here.'), p('bed', [-3.2, 1.2, -13.4], 'A room with a pink blanket.'),
    p('stairs', [-6.2, 2.9, -9], 'On the way up to the terrace.'), p('tank', [5, 3.9, -14.3], 'Behind the black water tank.'),
  ],
  quake: [
    p('slab', [-18, 1.6, -37.6], 'A wall still stands near the start. Go in under its floor.'), p('tent', [-28, 1.2, -12], 'One of the tents is not empty.'), p('upstairs', [9, 4.9, -102], 'Upstairs, in a house with only one wall left.'),
    p('house', [87, 1.5, -69], 'Behind the houses in the east.'), p('north', [-22, 9.5, -119], 'Above the ruin that is furthest to the north west.'),
  ],
  arena: [
    p('hub', [0, 21, -90.5], 'Behind the middle of the big wheel.'), p('wheel', [0, 11, -85], 'Inside the big wheel, under its middle.'), p('stall', [43, 2.4, -32], 'A stall in the east sells something special today.'),
    p('back', [-48, 1.5, -41], 'Behind the stalls in the west.'), p('arch', [29, 12, -73.5], 'Between the two arches of light on the right.'),
  ],
  stadium: [
    p('board', [0, 14, -93.5], 'The score is on the front. Look at the back.'), p('bench', [-48.4, 1.5, -34], 'The players of one team sit here.'), p('roof', [50, 10, -66], 'High in the north east stand, under the roof.'),
    p('screen', [0, 3, -86.6], 'Behind the white screen at the far end.'), p('tunnel', [71, 2, -24], 'One of the ways in, on the east side.'),
  ],
  fort: [
    p('well', [30, -8, -33], 'Down the steps, almost at the water.'), p('hall', [0, 3, -25], 'A hall with six carved pillars.'), p('dome', [14, 2.6, -20], 'Eight thin pillars hold up a round roof.'),
    p('tower', [48, 10, -53], 'A guard once stood on this corner tower.'), p('outside', [15, 2, -57], 'Outside, at the foot of the back wall.'),
  ],
  railway: [
    p('footbridge', [12, 9.2, -42], 'People cross the tracks here, under a blue roof.'), p('bridge', [-9, 2, -112], 'In the steel bridge, over the water.'), p('goods', [37, 2, -46], 'Behind the long goods train.'),
    p('tank', [-24, 8, -25], 'Under the round water tank.'), p('platform', [24, 3.7, -76], 'Under the long roof of the far platform.'),
  ],
  harbour: [
    p('lighthouse', [-60, 1.5, -84.2], 'The lighthouse has a side that only ships see.'),
    p('ship', [36, 6, -35], 'The big ship has a gap between its containers.'),
    p('crane', [36, 33, -19], 'High up, where the legs of the blue crane come together.'),
    p('fuel', [89.5, 1.5, 22], 'Three round tanks stand in a row. Look behind the middle one.'),
    p('gantry', [52.8, 1.2, 19.4], 'Low between the containers, under the yellow gantry.'),
  ],
  rooftops: [
    p('gate', [-74, 3, -50.7], 'The market ends at an old gate in the west. Fly into it.'), p('hall', [13.2, 3, -85.3], 'A hall without walls, in front of the tall orange tower.'), p('dome', [-35.5, 7.7, -87.6], 'Two thin white towers and a round roof. Look behind it.'),
    p('clock', [46.2, 15.3, -50.7], 'Four small pillars stand above the four clocks.'), p('lane', [24.7, 1.6, -39], 'A lane too narrow for a car, on the way from the start to the market.'),
  ],
  taj: [
    p('gate', [0, 11, 40], 'The great gate has an open arch. Everybody looks through it, nobody looks up.'), p('mosque', [-87, 3, -132], 'Two buildings look like twins. Go behind the one in the west.'), p('roof', [0, 26, -145.5], 'High on the white roof, between the big dome and a small one.'),
    p('river', [0, 5.5, -164], 'The river side of the terrace, where visitors rarely stop.'), p('tank', [0, 1.6, -54], 'Low over the water, in the middle of the garden.'),
  ],
  flood: [
    p('temple', [0, 0.2, -27.3], 'Under an orange roof, close to the water.'), p('bus', [-44.6, 1.3, -33], 'This bus goes nowhere today. Only its roof is dry.'), p('stage', [0, -1, -10.6], 'Boats tie up here. Look under the wood.'),
    p('school', [-28, 1, -87], 'The school with the blue windows has a side that you cannot see from the bank.'), p('tent', [-24.6, 1.1, 6.5], 'The rescue team sleeps in white tents.'),
  ],
};
