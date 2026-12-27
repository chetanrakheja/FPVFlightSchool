import { ENERGY, FARM, FORT, QUAKE, RAILWAY, STADIUM, VILLAGE, WAREHOUSE } from '../sim/sites';
import { marks } from '../sim/fort';
import { riverX } from '../sim/maps';
import type { Cargo } from '../sim/load';
import type { V3 } from '../sim/world';
import { arm, takeoff } from './curriculum';
import { FLOOD_RESCUE, ROOF_DELIVERY } from './missions/city';
import { HARBOUR_GAMES, HARBOUR_INSPECTIONS } from './missions/harbour';
import { BRIDGE_CHECK, LOST_SIGNAL, PATROL } from './missions/checks';
import { LONG_HAUL, POWER_CUT } from './missions/deliveries';
import { HEAVY } from './missions/heavy';
import { FIRE_WATCH, WILDLIFE } from './missions/lookout';
import { DRILLS } from './missions/drills';
import { MIST_TRAIN } from './missions/mist';
import { TAJ_FILM } from './missions/taj';
import type { Lesson, Module, Part, Step } from './types';

const air = (x: number, y: number, z: number, heading = 0) => ({ at: [x, y, z] as V3, heading, air: true });
const again: Step = { kind: 'arm', text: 'Start again: {arm}.', hint: { throttle: 0 } };
const cargo = (what: Cargo['what'], name: string, grams: number): Cargo => ({ what, name, grams });
const PLANNED = 'Real drones for this job usually fly a **planned route by themselves**. Here you do it by hand, because it is very good practice and because you must be able to take over.';
const PERMIT = 'Before you drop anything from a real drone, ask DGCA what permission you need. Never fly a load over people.';

const [px, , pz] = VILLAGE.post, [rx, ry, rz] = VILLAGE.roof, [dx, , dz] = QUAKE.drop;
const blade = (deg: number, name: string): Part => {
  const a = (deg * Math.PI) / 180, r = ENERGY.blade - 1;
  return { at: [ENERGY.turbine[0] + r * Math.sin(a), ENERGY.hubY + r * Math.cos(a), ENERGY.rotorZ], name, side: 180 };
};
const insulator = (i: number, s: 1 | -1, name: string): Part => ({ at: [ENERGY.pylons[i][0] + s * ENERGY.insX, ENERGY.insY, ENERGY.pylons[i][1]], name, side: s > 0 ? 90 : 270 });
/** A panel by its row from the north and its place from the west. */
const panel = (row: number, n: number): V3 => [ENERGY.solar.x0 + 3 + n * 6, 1.4, ENERGY.solar.z0 + 3 + row * ENERGY.solarPitch];
/** A stock label on a rack. side 90 faces east. */
const label = (rack: number, side: 90 | 270, shelf: number, z: number, name: string): Part =>
  ({ at: [WAREHOUSE.racks[rack] + (side === 90 ? 1 : -1) * (WAREHOUSE.rackW / 2 + 0.05), shelf * 1.5 + 0.6, z], name, side });
const ring = (x: number, y: number, z: number, heading: number, w = 5, h = 3.4) => ({ at: [x, y, z] as V3, heading, w, h, ghost: true });
const round = (n: number, f: (a: number, i: number) => V3): V3[] => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));

const CROP = { area: FARM.spray, y: 2.7, tall: 0.9, gap: 5, along: 'ns' as const, need: 0.92, floor: 0.5 };
const L = (l: Omit<Lesson, 'mode' | 'view'> & Partial<Lesson>): Lesson => ({ mode: 'angle', view: 'fpv', ...l });

const weave = (back: boolean) => STADIUM.poles.map(([x, z], i) =>
  ring(x + (i % 2 ? 2.6 : -2.6) * (back ? -1 : 1), 2, z, back ? 180 : 0, 4.2, 3.5));

export const ACTIVITY_MODULES: Module[] = [
  {
    id: 'warmup', title: 'Warm up', about: 'Two skills that every job needs.',
    lessons: [
      L({
        id: 'spot', title: 'Spot landings', goal: 'Land on two small pads, each smaller than the last.', map: 'field', tilt: 10, par: 80, after: 'slide',
        brief: ['A delivery is only useful if it arrives in the right place. So first, land exactly where you want.', 'Stop **above** the pad, wait until the drone is still, and only then come down. If you drift, stop sinking, fix the drift, and go on.'],
        watch: ['Moving sideways while you sink. Do one thing at a time.'],
        steps: [arm, takeoff(3),
          { kind: 'land', at: [6, -8], r: 1.5, text: 'Land on the small pad ahead and to the right. Then {disarm}.', tip: 'Stop above it first. Then sink slowly.' }, again,
          { kind: 'hover', at: [6, 3, -8], r: 2.5, tall: 1.2, hold: 1, text: '{T+} and climb to about 3 m.' },
          { kind: 'land', at: [-6, -12], r: 1.1, text: 'Now the smaller pad on the left. Then {disarm}.', tip: 'The small round map shows the pad under you.' }],
      }),
      L({
        id: 'orbit', title: 'Circle round a point', goal: 'Fly all the way round a ball with the nose always on it.', map: 'field', tilt: 0, par: 85, after: 'nosein',
        brief: ['Film makers and inspectors use this all the time. The drone slides **sideways** while the nose turns to keep looking at the middle.', 'Roll one way and yaw the **other** way, both very gently. Use pitch to stay at the right distance.'],
        watch: ['Too much roll. Start slowly: the turn must keep up with the slide.'],
        steps: [
          { kind: 'orbit', start: air(0, 3, -8), at: [0, 3, -18], near: 7, far: 13, tall: 1.6, turns: 1, dir: 1, pace: 3, text: 'Slide left round the ball. Keep the nose on it.', tip: 'Left with roll, right with yaw.', hint: { roll: -0.2, yaw: 0.25, throttle: 0.42 } },
          { kind: 'orbit', at: [0, 3, -18], near: 7, far: 13, tall: 1.6, turns: 1, dir: -1, pace: 3, text: 'Now go round the other way.', tip: 'Right with roll, left with yaw.', hint: { roll: 0.2, yaw: -0.25, throttle: 0.42 } }],
      }),
    ],
  },
  {
    id: 'deliver', title: 'Deliveries', about: 'Pick something up, carry it, and put it down gently.',
    lessons: [
      L({
        id: 'pickup', whole: true, title: 'Your first pick-up', goal: 'Hook a crate, carry it, and set it down on the target.', map: 'field', tilt: -10, par: 75, after: 'takeoff',
        brief: ['Drones carry medicine, tools and food to places that are hard to reach. The load hangs on a short line under the drone.', 'Fly over the crate, come down to about **1 metre** above it, and stay still. It hooks on by itself.', 'A load makes the drone **heavier**, so it needs more throttle. It also **swings**. Start slowly, stop slowly, and the swing stays small.', 'When you are over the target, {release}.'],
        watch: ['Rushing. A swinging load pulls the drone with it.', PERMIT],
        steps: [arm, takeoff(3),
          { kind: 'pickup', at: [0, 0, -9], cargo: cargo('crate', 'crate', 180), pace: 3, text: 'Fly to the crate and stop about 1 m above it.', tip: 'Slow and low. The hook catches it when you are still.' },
          { kind: 'drop', at: [9, 0, -16], r: 2.6, soft: 1, pace: 3, text: 'Carry it to the orange ring. Lower it, then {release}.', tip: 'Or just hold steady over the ring: after a moment it lets go by itself.' }],
      }),
      L({
        id: 'medicine', whole: true, title: 'Medicine to the health post', goal: 'Take a medicine box across the village.', map: 'village', tilt: -10, par: 110, after: 'forward',
        brief: ['When a road is flooded or very slow, a drone can bring medicine or a blood sample in minutes.', 'Climb above the roofs **before** you leave. Find the health post with the marker on the screen, and slow down early: a load needs more room to stop.', PLANNED],
        watch: ['Leaving too low. Trees and water tanks are higher than they look.', PERMIT],
        steps: [
          { kind: 'pickup', start: air(0, 3, 4), at: [0, 0, -3], cargo: cargo('medicine', 'medicine box', 150), pace: 3, text: 'Hook on the medicine box in front of the clinic.', tip: 'Come down to 1 m above it and stay still.' },
          { kind: 'hover', at: [0, 13, -1], r: 4, tall: 2, hold: 1, text: 'Climb to 13 m, above the roofs and trees.', hint: { throttle: 0.6 } },
          { kind: 'drop', at: [px, 0, pz], r: 3, soft: 1, high: 13, name: 'health post', pace: 8, text: 'Fly to the health post. Lower the box inside the ring, then {release}.', tip: 'Turn the nose to the marker first, then fly forward.' }],
      }),
      L({
        id: 'roof', title: 'Parcel onto the school roof', goal: 'Set two parcels down on a flat roof.', map: 'village', eye: [-28, 1.7, -36], tilt: -15, par: 120, after: 'medicine',
        brief: ['Landing on something high is harder: the ground is far below, and the roof seems to come up quickly.', 'Come in **above** the roof, never level with it. Near a roof, wind can lift or push the drone, so stay ready with the throttle.', 'The height on the screen is measured from what is below you. It jumps when you cross the edge of the roof. That is normal.'],
        watch: ['Coming in too low and hitting the wall with the load.'],
        steps: [
          { kind: 'drop', start: air(-14, 15, -34, 315), cargo: cargo('parcel', 'parcel', 160), at: [rx, ry, rz], r: 2.8, soft: 0.9, high: ry + 6, name: 'school roof', pace: 4, text: 'Lower the parcel onto the ring on the school roof, then {release}.', tip: 'Stop above the roof first.' },
          { kind: 'drop', start: air(-14, 15, -90, 225), cargo: cargo('parcel', 'parcel', 220), at: [rx + 6, ry, rz], r: 1.8, soft: 0.7, high: ry + 6, name: 'school roof', pace: 4, text: 'A heavier parcel and a smaller ring. Gently.' }],
      }),
      L({
        id: 'relay', title: 'Parcel relay', goal: 'Carry three parcels between the platforms in one flight.', whole: true, map: 'railway', tilt: -18, par: 135, after: 'medicine',
        eye: [12, 14, -19],
        brief: ['The trains are stopped. The railway has agreed to this flight. Never fly near a real railway without its permission.', 'The overhead wires are live and hard to see on video. Climb above the footbridge before you cross.', 'Lower each parcel into its ring. Pick up the next one on the same platform. A crash starts the relay again.'],
        steps: [0, 2, 4].flatMap((i): Step[] => {
          const at = RAILWAY.parcels[i];
          return [
            { kind: 'pickup', at, ...(i === 0 ? { start: air(1, 4, -25) } : {}), cargo: cargo('parcel', 'parcel', 145), pace: 2.5, text: `Pick up parcel ${1 + i / 2}. Hold still above it.` },
            { kind: 'hover', at: [at[0], 15, at[2]], r: 2.5, tall: 1, hold: 1, text: 'Climb straight up to clear the bridge and wires.' },
            { kind: 'drop', at: RAILWAY.parcels[i + 1], r: 2.3, soft: 1, high: 15, pace: 4, name: 'ring', text: 'Fly over the bridge. Lower it. {Release}.' },
          ];
        }),
      }),
      ROOF_DELIVERY,
      L({
        id: 'trolley', title: 'Land on a moving trolley', goal: 'Match the speed of the trolley and land twice.', map: 'railway', tilt: -32, par: 28, after: 'jeep',
        eye: [4, 3, 4],
        brief: ['The railway has agreed to this flight. The trains are stopped. The overhead wires are live and hard to see. Stay low.', 'Fly just above the trolley. When it looks still below you, you have matched its speed. Come down gently.', 'Hold your place over the deck until it catches you. The second ride is a little faster.'],
        steps: [1.4, 1.8].map((speed, i): Step => ({ kind: 'trolley', speed, start: air(RAILWAY.trolley, 3.5, 10), pace: 3,
          text: i ? 'A little faster now. Match its speed and land.' : 'Match the trolley. Sink onto the ring.' })),
      }),
      LONG_HAUL, POWER_CUT, ...HEAVY,
    ],
  },
  {
    id: 'farmwork', title: 'Maps and farms', about: 'Fly straight rows at a steady height and speed.',
    lessons: [
      L({
        id: 'mapfield', title: 'Map a field', goal: 'Photograph a wheat field in rows.', map: 'farm', eye: [39, 1.7, -8], tilt: -35, par: 160, after: 'forward',
        brief: ['A map from a drone is made of many photos, joined by a computer. A camera under the drone takes one by itself every 0.8 seconds.', 'The computer finds the **same spots** in several photos to join them. So each photo must cover much of the one before it (**front overlap**), and each row must cover much of the row beside it (**side overlap**).', 'A Survey of India contract asks for at least 80% front and 70% side overlap. Fly at **20 m** and about 15 to 20 km/h. If you fly faster, the overlap gets too small.', PLANNED],
        watch: ['Changing height. Every photo then has a different size.', 'Leaving a gap between two rows. Orange ground was seen from one row only. Green ground is finished.'],
        steps: [{ kind: 'cover', job: 'map', start: air(16.5, 20, -13), area: FARM.survey, y: 20, tall: 3, gap: 9, along: 'ns', need: 0.95, strips: 2, floor: 0.5, pace: 5, text: 'Fly the rows at 20 m until the field is green.', tip: 'You can slide sideways to the next row and fly it backward, or turn round.' }],
      }),
      L({
        id: 'spray', title: 'Spray a crop', goal: 'Give the whole plot an even spray.', map: 'farm', eye: [-30, 2.4, -14], tilt: -25, par: 150, after: 'mapfield',
        brief: ['Spraying drones save farmers from walking through chemicals. A Government of India guide puts the drone **1.5 to 2.5 m above most crops**, at no more than about 18 km/h.', 'Too high, and the wind takes the spray. Too low, and the air from the propellers bends the plants. Too fast, and the plants get too little.', 'The pump runs by itself when you are moving over the plot at the right height. Fly between 2 and 3.5 m on the height reading.', PLANNED],
        watch: ['Flying past the end of a row. That spray is wasted and can harm other plants.', 'The canal here is close because our map is small. The government guide says to keep 100 m away from water.'],
        steps: [{ kind: 'cover', job: 'spray', start: air(-39.5, 2.7, -17), ...CROP, pace: 4, text: 'Fly the rows low and steady. The ground turns green where it has enough.', tip: 'Height 2 to 3.5 m. Slow down before the end of each row.' }],
      }),
      L({
        id: 'spraywind', title: 'Spray in wind', goal: 'Fly a little into the wind, so the spray lands in the right place.', map: 'farm', eye: [-30, 2.4, -14], tilt: -25, par: 170, after: 'wind', wind: { x: 2.4, z: 0, gust: 0.3 },
        brief: ['The wind blows from the left, at about 9 km/h. The spray lands to the **right** of the drone. The blue patch on the ground shows where.', 'Put the **patch** on the row, not the drone. Fly a little to the left. Stay low: drops that fall a shorter way drift less.', 'The government guide says not to spray when the wind is **above 3 m/s** (about 11 km/h). This is close to the limit.'],
        watch: ['Spray that crosses the right edge. If more than 20% falls outside, you start again.'],
        steps: [{ kind: 'cover', job: 'spray', start: air(-41.5, 2.7, -17), ...CROP, pace: 4, text: 'Keep the blue patch on the row. Do not let it leave the crop.', tip: 'Lower means less drift.' }],
      }),
      L({
        id: 'mapvillage', title: 'Map a village', goal: 'Two sets of rows, one across the other.', map: 'village', eye: [2, 1.7, -36], tilt: -35, par: 220, after: 'mapfield',
        brief: ['In India, drones photograph villages so that families can get papers for their homes. The scheme is called SVAMITVA.', 'Houses are harder than a field, because walls hide things. A second set of rows **across** the first shows the other walls.', 'Fly at **25 m** here, well above every roof.', PLANNED],
        watch: ['Watching only the picture. Look at your height too.', 'Real homes are private. Ask before you photograph them.'],
        steps: [
          { kind: 'cover', job: 'map', start: air(-22, 25, -46), area: VILLAGE.survey, y: 25, tall: 3.5, gap: 12, along: 'ns', need: 0.95, strips: 2, floor: 0.2, pace: 6.5, text: 'First set: fly the rows away from you and back, at 25 m.' },
          { kind: 'cover', job: 'map', area: VILLAGE.survey, y: 25, tall: 3.5, gap: 20, along: 'ew', need: 0.95, strips: 1, floor: 0.2, pace: 6.5, text: 'Second set: now fly rows across the first ones.', tip: 'Only three rows this time.' }],
      }),
    ],
  },
  {
    id: 'inspect', title: 'Inspection', about: 'Get a sharp photo from a safe distance.',
    lessons: [
      L({
        id: 'turbine', title: 'Inspect the wind turbine', goal: 'One sharp photo of the hub and of each blade tip.', map: 'energy', eye: [0, 1.7, -14], tilt: 0, par: 120, after: 'orbit',
        brief: ['Small cracks in a blade become big ones. A drone finds them, and nobody has to hang on a rope.', 'The turbine is **stopped and locked** before anyone flies near it. Stay **7 to 12 m** away. We found no single official distance; inspection companies often use about 8 to 10 m.', 'For a sharp photo, put the part in the **middle of the picture** and keep still.'],
        watch: ['Looking only at the blade and forgetting your height and distance.', 'Going closer to see better. A real camera zooms.'],
        steps: [{ kind: 'inspect', start: air(0, 36, -46), near: 7, far: 12, hold: 2, pace: 4, parts: [{ at: [0, ENERGY.hubY, ENERGY.rotorZ + 1.5], name: 'Hub', side: 180 }, blade(0, 'Top blade'), blade(120, 'Right blade'), blade(240, 'Left blade')], text: 'Photograph each marked part from 7 to 12 m away.', tip: 'Centre it, then hold still for 2 seconds.' }],
      }),
      L({
        id: 'insulators', title: 'Inspect line insulators', goal: 'Photograph insulators on both sides of the power line.', map: 'energy', eye: [-40, 1.7, -60], tilt: 0, par: 150, after: 'turbine',
        brief: ['Insulators are the stacks of discs that hold the wires away from the steel tower. A broken disc can cut the power for thousands of homes.', 'The wire can be **live**, and thin wires are nearly invisible on video. Stay 6 to 11 m away here. On a real line, the **owner of the line** sets the distance and must agree to the flight.', 'To reach the other side, go **over the top** of the tower. Never fly under or between the wires.'],
        watch: ['Drifting towards the wires while you look at one insulator.'],
        steps: [
          { kind: 'inspect', start: air(-54, 19, -18, 270), near: 6, far: 11, hold: 2, pace: 5, parts: [insulator(0, 1, 'Tower 1'), insulator(1, 1, 'Tower 2'), insulator(2, 1, 'Tower 3')], text: 'Photograph the insulator on this side of each tower.', tip: 'Fly beside the line, not towards it.' },
          { kind: 'gates', gates: [ring(-70, 34, -150, 270, 8, 5)], pace: 4, text: 'Climb and cross over the top of the tower, through the ring.', tip: 'Back away and climb first. Then cross.' },
          { kind: 'inspect', near: 6, far: 11, hold: 2, pace: 5, parts: [insulator(2, -1, 'Tower 3, far side'), insulator(1, -1, 'Tower 2, far side')], text: 'Turn round and photograph the insulators on the far side.' }],
      }),
      L({
        id: 'solar', title: 'Find the hot solar panels', goal: 'Find four hot panels in the solar farm.', map: 'energy', eye: [60, 5, -8], tilt: -45, par: 150, after: 'mapfield',
        brief: ['A broken solar panel gets hotter than the others. A heat camera sees it at once. Here, hot panels **glow orange**.', 'Fly along the rows with the camera looking down in front of you. When a hot panel is near the middle of the picture for a moment, it is marked.', 'Real heat checks need strong sun: an international guide asks for at least 600 watts on each square metre.', PLANNED],
        watch: ['Flying too fast to look. Steady is quicker than going back.'],
        steps: [{ kind: 'search', start: air(36, 10, -12), targets: [panel(7, 1), panel(3, 3), panel(6, 5), panel(1, 8)], what: 'panel', one: 'a hot panel', area: ENERGY.solar, y: 10, tall: 2.5, gap: 12, range: 28, pace: 5, text: 'Search the rows. Find 4 hot panels.', tip: 'The camera looks down at 45 degrees.' }],
      }),
      L({
        id: 'stock', title: 'Stock check with the tiny whoop', goal: 'Read four labels between the racks with a very small indoor drone.', map: 'warehouse', tilt: 0, par: 130, after: 'turbine', drone: 'whoop',
        brief: ['Counting boxes on high shelves is slow and needs a ladder. A tiny drone with guards on its propellers can read the labels.', 'This drone weighs only 32 g. It reacts quickly, so use **small** stick movements.', 'Stop in the middle of the aisle, turn to the shelf, and hold the label in the middle of the picture.', 'Real warehouse drones usually find their own way. By hand, it is great practice for tight places.'],
        watch: ['Turning and sliding at the same time in a narrow aisle. Stop, turn, then move.'],
        steps: [
          { kind: 'inspect', start: air(0, 2, -4), near: 1.2, far: 3, hold: 1.5, pace: 2.5, parts: [label(1, 90, 1, -19, 'Label A'), label(2, 270, 2, -30, 'Label B')], text: 'Fly into the aisle ahead and read labels A and B.', tip: 'Label A is on the left, B on the right.' },
          { kind: 'gates', gates: [ring(0, 3, -40, 0, 4, 3), ring(4, 3, -46, 90, 3.4, 3), ring(8, 3, -40, 180, 4, 3)], pace: 2.2, text: 'Go round the end of the rack into the next aisle.' },
          { kind: 'inspect', near: 1.2, far: 3, hold: 1.5, pace: 2.5, parts: [label(2, 90, 0, -33, 'Label C'), label(3, 270, 3, -21, 'Label D')], text: 'Now labels C and D.' }],
      }),
      L({
        id: 'stepwell', title: 'Down into the stepwell', goal: 'Photograph three stones and fly back out.', map: 'fort', tilt: 0, par: 40, after: 'turbine',
        eye: [28, 4, -30],
        brief: ['Old wells and forts are often protected monuments. You need **written permission** to fly a drone there.', 'Stay over the water. Sink slowly and stop at each gold mark for a photo.', 'The height shows the distance to the step below you. It changes as you move sideways.'],
        steps: [
          { kind: 'inspect', start: air(30, 3, -33), near: 4, far: 7, hold: 1.5, pace: 2, parts: marks, text: 'Sink slowly. Take three photos.' },
          { kind: 'hover', at: [30, 3, -33], r: 3, tall: 1, hold: 1, text: 'Climb straight up above the rim.' },
          { kind: 'gates', gates: [ring(30, 3, -22, 180, 6, 4)], pace: 3, text: 'Fly out through the ring.' }],
      }),
      L({
        id: 'tracks', title: 'Railway inspection', goal: 'Take six photos along the railway.', map: 'railway', tilt: 0, par: 95, after: 'turbine',
        eye: [-22, 8, -100],
        brief: ['The trains are stopped and the railway has agreed to this flight. Never fly near a real railway without its permission.', 'The overhead wires are **live**. They are hard to see on video. Climb first and cross high above them.', 'Look at the joint where two rails meet. Check the signal, the support under the bridge and both sides of its steel beam. Finish at the footbridge roof.'],
        steps: [
          { kind: 'inspect', start: air(-15, 2, -80, 90), near: 3, far: 6, hold: 1.4, pace: 3, text: 'Check the joint and signal.',
            parts: [{ at: [-10, 0.22, -83], side: 270, name: 'Rail joint' }, { at: [-11.6, 4.4, -94], side: 240, name: 'Signal' }] },
          { kind: 'hover', at: [-16, 3, -106], r: 2, tall: 1, hold: 1, text: 'Fly out over the water before you go lower.' },
          { kind: 'inspect', near: 3, far: 6, hold: 1.4, pace: 3, text: 'Look under the beam, then at its side.',
            parts: [{ at: [-11.3, -0.75, -102.5], side: 300, name: 'Bridge bearing' }, { at: [-11.2, 1.9, -112], side: 270, name: 'Steel beam' }] },
          { kind: 'hover', at: [-16, 12, -112], r: 2.5, tall: 1, hold: 1, text: 'Climb straight up above the wires.' },
          { kind: 'gates', gates: [ring(-9, 12, -112, 90, 6, 4)], pace: 3, text: 'Cross high through the ring.' },
          { kind: 'hover', at: [-2.5, 12, -112], r: 2, tall: 1, hold: 1, text: 'Move clear of the wires before you sink.' },
          { kind: 'inspect', near: 3, far: 6, hold: 1.4, pace: 3, text: 'Photograph the far side.',
            parts: [{ at: [-6.8, 1.9, -112], side: 90, name: 'Other side' }] },
          { kind: 'hover', at: [-2.5, 12, -112], r: 2, tall: 1, hold: 1, text: 'Climb above the station roofs.' },
          { kind: 'inspect', near: 3, far: 6, hold: 1.4, pace: 5, text: 'Photograph the edge of the footbridge roof.',
            parts: [{ at: [1, 10.55, RAILWAY.footbridge - 2.4], side: 0, name: 'Footbridge roof' }] }],
      }),
      ...HARBOUR_INSPECTIONS,
      BRIDGE_CHECK, PATROL,
    ],
  },
  {
    id: 'rescue', title: 'Rescue and film', about: 'Use your eyes as well as your thumbs.',
    lessons: [
      L({
        id: 'search', title: 'Search the earthquake zone', goal: 'Find five people who are waiting for help.', map: 'quake', tilt: -40, par: 220, after: 'solar',
        brief: ['After an earthquake, a drone can look at a large area in minutes. Rescue teams then know where to go first.', 'Search in **rows**, so that no place is missed. People may be behind a wall, so look from more than one side.', 'When a person is near the middle of the picture for a moment, the place is sent to the team.'],
        watch: ['Flying to and fro without a plan. You look twice at one place and never at another.', 'In a real disaster, stay away unless the rescue team asks you to fly. Helicopters need that air.'],
        steps: [{ kind: 'search', start: air(-50, 20, -10), targets: QUAKE.people, what: 'person', one: 'a person', area: QUAKE.area, y: 20, tall: 4, gap: 20, range: 46, pace: 6.5, text: 'Search the area. Find 5 people.', tip: 'They wave, and stand on a bright blanket.' }],
      }),
      L({
        id: 'relief', title: 'Drop supplies', goal: 'Bring water and food to the drop zone, in wind.', map: 'quake', tilt: -20, par: 130, after: 'search', wind: { x: 2.5, z: 1, gust: 0.4 },
        brief: ['Water, food, a radio: a small bag can matter a lot while people wait for the road to open.', 'The first bag has glass bottles, so set it down gently. The second is **padded**, so you can let go from up to 5 m.', 'The wind pushes the drone **and** the load. When you let go from high up, the bag drifts a little with the wind.'],
        watch: [PERMIT, 'Dropping from too high. The higher you are, the harder it is to aim.'],
        steps: [
          { kind: 'pickup', start: air(0, 3, 3), at: [0, 0, -4], cargo: cargo('relief', 'water bag', 200), pace: 3, text: 'Hook on the water bag at the camp.' },
          { kind: 'drop', at: [dx, 0, dz], r: 3, soft: 1, high: 15, name: 'drop zone', pace: 7, text: 'Take it to the drop zone. Lower it gently, then {release}.', tip: 'Stay above the broken buildings on the way.' },
          { kind: 'drop', start: air(0, 15, -20, 330), cargo: cargo('relief', 'food bag', 240), at: [dx, 0, dz], r: 2.6, soft: 5, high: 15, name: 'drop zone', pace: 7, text: 'This bag is padded. Let go from 5 m or lower: {release}.' }],
      }),
      FLOOD_RESCUE,
      L({
        id: 'jeep', title: 'Follow the jeep', goal: 'Film a moving jeep for 35 seconds.', map: 'village', eye: [-45, 8.7, -62], tilt: -20, par: 100, after: 'turns',
        brief: ['A smooth moving shot is mostly about **matching speed**. Look at the jeep, but think about the road ahead of it.', 'Stay 7 to 17 m away, at about 6 m high. Turn the nose with the jeep, and add roll in the corners.', 'The jeep waits for you. It starts when you have it in the picture.'],
        watch: ['Chasing. If you are too fast you overshoot, and then you must wait.', 'On a real shoot everybody near the car has agreed to be there, and somebody else watches the sky for you.'],
        steps: [{ kind: 'follow', what: 'jeep', start: air(-84, 6, -36, 90), path: VILLAGE.road.map(([x, z]) => [x, 0.9, z] as V3), speed: 4.5, near: 7, far: 17, hold: 35, film: true, y: 6, pace: 5, text: 'Follow the jeep. Keep it in the picture, 7 to 17 m away.', tip: 'Fly a little behind it.', hint: { pitch: 0.2, throttle: 0.44 } }],
      }),
      L({
        id: 'goats', title: 'Find the lost goats', goal: 'Look for five goats in and around the fort.', map: 'fort', tilt: -50, par: 110, after: 'solar',
        brief: ['Five goats have wandered away. Look for white coats and bright collars.', 'Search in rows above the walls. Hold each goat near the middle of the picture until its place turns green.'],
        steps: [{ kind: 'search', start: air(-11.5, 18, 5), what: 'goat', targets: FORT.goats, one: 'a goat', area: FORT.area,
          y: 18, tall: 3, gap: 21, range: 36, pace: 5, text: 'Find all five goats. Stay above the walls.' }],
      }),
      FIRE_WATCH, WILDLIFE, LOST_SIGNAL, MIST_TRAIN, TAJ_FILM,
    ],
  },
  DRILLS,
  {
    id: 'games', title: 'Games', about: 'Just for fun. They train your thumbs too.',
    lessons: [
      L({
        id: 'balloons', title: 'Pop the balloons', goal: 'Touch ten balloons, in any order.', map: 'arena', tilt: 5, par: 110, after: 'takeoff',
        brief: ['Fly into a balloon to pop it. That is all.', 'You learn to judge distance and height on the way, and those are the hardest things to see on video.'],
        steps: [{ kind: 'collect', what: 'balloon', r: 1.3, pace: 5, start: air(0, 4, -6), text: 'Pop all ten balloons.', tip: 'Stop, turn to the next one, match its height, then go.', items: [[0, 4, -16], [6, 5, -24], [-6, 3.5, -26], [-15, 6, -20], [-20, 5, -36], [-9, 8, -44], [2, 5, -50], [13, 7, -46], [21, 4.5, -34], [15, 6, -18]] }],
      }),
      L({
        id: 'coins', whole: true, title: 'Coin rush', goal: 'Collect sixteen coins in 100 seconds.', map: 'arena', tilt: 15, par: 60, after: 'square', time: 'dusk',
        brief: ['The coins hang along a winding line. Look at the **next** coin before you have this one.', 'If time runs out, all the coins come back.'],
        watch: ['Stopping at every coin. Keep moving and make a smooth line.'],
        steps: [{ kind: 'collect', what: 'coin', r: 1.4, limit: 100, pace: 7, start: air(0, 4, 0), text: 'Collect every coin before the time runs out.', items: round(16, (a) => [20 * Math.sin(a), 5 + 2 * Math.sin(2 * a), -34 + 20 * Math.cos(a)]) }],
      }),
      L({
        id: 'bullseye', title: 'Bullseye', goal: 'Drop three sandbags on smaller and smaller targets.', map: 'arena', tilt: -40, par: 100, after: 'pickup',
        brief: ['The camera looks down, so you see the target come towards you.', 'A bag keeps the speed of the drone when you let go. If you are moving, it lands **further on**. So stop first, or let go early if you are brave.', 'Over the target, {release}.'],
        steps: [
          { kind: 'drop', start: air(-14, 7, -10), cargo: cargo('sandbag', 'sandbag', 150), at: [-14, 0, -26], r: 3.5, soft: 12, name: 'target', pace: 4, text: 'Drop the sandbag on the large target: {release}.' },
          { kind: 'drop', start: air(0, 7, -12), cargo: cargo('sandbag', 'sandbag', 150), at: [2, 0, -36], r: 2.4, soft: 12, name: 'target', pace: 4, text: 'The middle target. {Release}.' },
          { kind: 'drop', start: air(12, 7, -16), cargo: cargo('sandbag', 'sandbag', 150), at: [15, 0, -48], r: 1.6, soft: 12, name: 'target', pace: 4, text: 'The small target. Lower is easier.' }],
      }),
      L({
        id: 'firefly', title: 'Catch the firefly light', goal: 'Stay close to a glowing firefly for 25 seconds.', map: 'arena', tilt: 0, par: 90, after: 'circle', time: 'night',
        brief: ['A firefly flies round the dark fairground. Stay within 5 m of it and your jar fills with light.', 'It climbs, sinks and turns, so all four controls work together. This is what flying close to another drone feels like.', 'It waits if you lose it.'],
        watch: ['Looking only at its height or only at its side. Move your eyes: ahead, height, ahead, height.'],
        steps: [{ kind: 'follow', what: 'firefly', start: air(0, 4, -8), path: round(24, (a) => [16 * Math.sin(a), 5 + 1.8 * Math.sin(2 * a), -34 + 20 * Math.cos(a) * (1 - 0.25 * Math.cos(2 * a))]), speed: 3, near: 0, far: 5, hold: 25, film: false, y: 5, pace: 5, text: 'Stay within 5 m of the firefly.', tip: 'Gently. Match its speed, then make small changes.' }],
      }),
      L({
        id: 'river', whole: true, title: 'River gold', goal: 'Follow the river, under the bridge, and collect the gold.', map: 'valley', tilt: 10, par: 70, after: 'turns',
        brief: ['Fourteen coins float above the river in the mountain valley. One lies on the far side of the rope bridge: fly **under** it.', 'Stay low, but not too low. Water looks flat and tells you nothing about your height. Trust the height reading.'],
        watch: ['Pulling up when you see the bridge. There is plenty of room below it.'],
        steps: [{ kind: 'collect', what: 'coin', r: 1.6, pace: 7, start: { at: [riverX(-10), -2, -10], heading: 330, air: true }, text: 'Follow the river and collect all fourteen coins.', items: Array.from({ length: 14 }, (_, i) => { const z = -24 - i * 11; return [riverX(z), -2.5 + 0.7 * Math.sin(i), z] as V3; }) }],
      }),
      L({
        id: 'slalom', title: 'Slalom', goal: 'Weave past eight poles and back again.', map: 'stadium', tilt: 5, par: 80, after: 'slide',
        brief: ['Go through the green rings. Each one shows which side of the pole to pass.', 'Keep the nose down the row. Slide left and right as you fly forward. Turn round after the last pole.'],
        steps: [{ kind: 'gates', drill: 'slalom', start: air(-20, 2, 8), pace: 3.6, text: 'Weave through the rings. Turn at the far end.',
          gates: [...weave(false), ring(-20, 2, -64, 0, 6, 3.5), ...weave(true).reverse()] }],
      }),
      L({
        id: 'limbo', title: 'Limbo', goal: 'Fly under six bars. Each one is lower.', map: 'stadium', tilt: 0, par: 40, after: 'forward',
        brief: ['Aim for the middle of the gap under the bar. Going over it does not count.', 'Come down a little after each bar. The last gap is just over a metre high.'],
        steps: [{ kind: 'gates', drill: 'limbo', start: air(18, 1.8, 10), pace: 3, text: 'Stay low. Fly under each bar.',
          gates: STADIUM.bars.map(([x, h, z]) => ring(x, h / 2, z, 0, 5.6, h)) }],
      }),
      L({
        id: 'football', title: 'Drone football', goal: 'Beat the keeper and score five goals.', map: 'stadium', time: 'dusk', tilt: 0, par: 65, after: 'slalom',
        eye: [32, 3, -20],
        brief: ['Fly through the orange hoop from the front. Wait for the keeper to move aside. A touch bounces you back.', 'After each goal, go back across the white half line before you try again. Keep facing the hoop and fly backwards to see the keeper.', 'Score five goals in three minutes.'],
        steps: [{ kind: 'football', goals: 5, limit: 180, start: air(39, 3.5, -21), pace: 4, text: 'Score five. Return after each goal.' }],
      }),
      ...HARBOUR_GAMES,
    ],
  },
];
export const ACTIVITIES: Lesson[] = ACTIVITY_MODULES.flatMap((m) => m.lessons);
