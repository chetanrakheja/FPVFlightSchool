import { ACTIVITIES } from '../lessons/activities';
import type { Lesson } from '../lessons/types';

export type Level = 1 | 2 | 3 | 4 | 5;
export type Sky = 'breeze' | 'wind' | 'rain' | 'fog' | 'dusk' | 'night';
/** A mission that already exists, with a customer. Pay is in rupees, and only a game value. */
export interface Contract {
  id: string;
  /** Id of the mission in `ACTIVITIES`. */
  job: string;
  level: Level; pay: number;
  who: string; why: string;
  /** When it is not the drone of the mission. */
  drone?: string;
  sky?: Sky;
  /** Seconds the customer allows. */
  within?: number;
  /** No crash and no restart. */
  clean?: boolean;
  /** A long flight: the battery runs down faster, and the customer wants the big one. */
  long?: boolean;
}

/** What the sky does to a mission. Rain in a mission is only a picture, so it brings its wind here. */
export const SKY: Record<Sky, { name: string; set: Partial<Lesson> }> = {
  breeze: { name: 'Light wind', set: { wind: { x: 1.8, z: 0.8, gust: 0.4 } } },
  wind: { name: 'Windy', set: { wind: { x: 3, z: 1.2, gust: 0.7 } } },
  rain: { name: 'Rain', set: { weather: 'rain', wind: { x: 1.2, z: 0.6, gust: 0.4 } } },
  fog: { name: 'Fog', set: { weather: 'fog' } },
  dusk: { name: 'Evening', set: { time: 'dusk' } },
  night: { name: 'Night', set: { time: 'night' } },
};

/** Every contract that can appear. The tests fly each one with the demo pilot. Ids are saved, so do not rename them. */
export const CONTRACTS: Contract[] = [
  // Small jobs for people nearby.
  { id: 'spot-show', job: 'spot', level: 1, pay: 200, who: 'Village school', why: 'The science teacher wants to show the class an exact landing.' },
  { id: 'crate-shop', job: 'pickup', level: 1, pay: 240, who: 'Hardware shop', why: 'A box of tools must cross the field while the path is under repair.' },
  { id: 'statue-film', job: 'orbit', level: 1, pay: 220, who: 'Sports club', why: 'The club wants a film that goes all the way round its new monument.' },
  { id: 'party-balloons', job: 'balloons', level: 1, pay: 200, who: 'Party organiser', why: 'Ten balloons are left over in the arena and nobody can reach them.' },
  { id: 'fair-bullseye', job: 'bullseye', level: 1, pay: 260, who: 'Town fair', why: 'The visitors want to see a drone hit the target.' },
  { id: 'field-photos', job: 'mapfield', level: 1, pay: 300, who: 'Wheat farmer', why: 'The farmer wants to see which part of the field grows badly.' },
  { id: 'goats-lost', job: 'goats', level: 1, pay: 280, who: 'Goat keeper', why: 'Five goats did not come home from the fort.' },
  { id: 'crate-breeze', job: 'pickup', level: 1, pay: 300, who: 'Hardware shop', why: 'The next box is ready, and today there is some wind.', sky: 'breeze' },
  // Regular work.
  { id: 'medicine-post', job: 'medicine', level: 2, pay: 480, who: 'Village clinic', why: 'The health post has no more medicine, and the road is slow.' },
  { id: 'medicine-fast', job: 'medicine', level: 2, pay: 640, who: 'Village clinic', why: 'A patient is waiting for this box.', within: 90 },
  { id: 'school-parcels', job: 'roof', level: 2, pay: 500, who: 'Village school', why: 'Two parcels belong on the roof, and the ladder is broken.' },
  { id: 'crop-spray', job: 'spray', level: 2, pay: 560, who: 'Farm cooperative', why: 'One plot needs its spray today, evenly and with nothing wasted.' },
  { id: 'jeep-advert', job: 'jeep', level: 2, pay: 520, who: 'Jeep dealer', why: 'The dealer needs one long shot for an advert.' },
  { id: 'solar-check', job: 'solar', level: 2, pay: 580, who: 'Solar farm', why: 'The farm makes less power than last month. Some panels must be broken.' },
  { id: 'coin-show', job: 'coins', level: 2, pay: 460, who: 'Town fair', why: 'The evening show needs a fast pilot with a steady hand.', clean: true },
  { id: 'stock-count', job: 'stock', level: 2, pay: 900, who: 'Warehouse', why: 'The shelves are too high to read, and the aisles are too narrow for a big drone.' },
  { id: 'stock-clean', job: 'stock', level: 2, pay: 1050, who: 'Warehouse', why: 'This time the shelves hold glass.', clean: true },
  { id: 'nilgai-count', job: 'wildlife', level: 2, pay: 560, who: 'Forest office', why: 'The office wants to know how many nilgai live on the farm land.' },
  // Bigger customers.
  { id: 'turbine-check', job: 'turbine', level: 3, pay: 950, who: 'Wind power company', why: 'A storm has passed. Is there a crack in a blade?', sky: 'breeze' },
  { id: 'crane-check', job: 'crane', level: 3, pay: 900, who: 'Harbour office', why: 'The crane cannot work again until somebody has looked at it.' },
  { id: 'hull-check', job: 'hull', level: 3, pay: 960, who: 'Shipping company', why: 'The captain felt a knock in the night.' },
  { id: 'insulator-check', job: 'insulators', level: 3, pay: 1050, who: 'Power line company', why: 'The lights in town went out twice this week.' },
  { id: 'village-map', job: 'mapvillage', level: 3, pay: 1300, who: 'District office', why: 'The families need a map for the papers of their homes. The whole village in one flight.', long: true },
  { id: 'windy-spray', job: 'spraywind', level: 3, pay: 1000, who: 'Farm cooperative', why: 'The crop cannot wait for a calm day.' },
  { id: 'sweets-wedding', job: 'sweets', level: 3, pay: 1000, who: 'Sweet shop', why: 'A wedding in the old city is waiting for its sweets.', within: 95 },
  { id: 'rail-check', job: 'tracks', level: 3, pay: 1050, who: 'Railway', why: 'The trains stop for one hour. The photos must be ready by then.' },
  { id: 'bridge-check', job: 'bridge', level: 3, pay: 1000, who: 'Railway', why: 'The river was high last week, and wind blows between the beams.' },
  { id: 'quake-search', job: 'search', level: 3, pay: 1300, who: 'Rescue team', why: 'The team must know where to go first. The area is large.', long: true },
  { id: 'quake-supplies', job: 'relief', level: 3, pay: 1000, who: 'Rescue team', why: 'Water and food must arrive before the road is open again.' },
  { id: 'orbit-film', job: 'orbit', level: 3, pay: 1300, who: 'Film studio', why: 'The studio wants a calm picture that only a camera drone can make.', drone: 'camera', clean: true },
  { id: 'jeep-film', job: 'jeep', level: 3, pay: 1500, who: 'Film studio', why: 'The hero drives home in the evening light.', drone: 'camera', sky: 'dusk' },
  { id: 'slalom-race', job: 'slalom', level: 3, pay: 1250, who: 'Racing club', why: 'The club needs a racer to open the season.', drone: 'racer', within: 72 },
  { id: 'river-race', job: 'river', level: 3, pay: 1250, who: 'Drone magazine', why: 'The magazine wants a fast flight low over the river.', drone: 'racer', within: 50 },
  // Work that needs experience.
  { id: 'platform-relay', job: 'relay', level: 4, pay: 1800, who: 'Parcel company', why: 'Three parcels must change trains in a single flight.', clean: true },
  { id: 'container-hunt', job: 'containers', level: 4, pay: 1900, who: 'Customs office', why: 'The marked containers must be found before the ship leaves.', sky: 'rain' },
  { id: 'stepwell-photos', job: 'stepwell', level: 4, pay: 1700, who: 'Museum', why: 'The old stones are fragile. The museum has the permission, and wants no accident.', clean: true },
  { id: 'night-patrol', job: 'patrol', level: 4, pay: 1750, who: 'Solar farm', why: 'Something moved between the panels last night.' },
  { id: 'fire-watch', job: 'firewatch', level: 4, pay: 1900, who: 'Forest office', why: 'A satellite saw heat in the valley. Somebody must look.' },
  { id: 'lost-drone', job: 'lostsignal', level: 4, pay: 1800, who: 'Survey company', why: 'Another drone is missing behind the old building.' },
  { id: 'mist-film', job: 'mist', level: 4, pay: 2600, who: 'Railway museum', why: 'The museum dreams of a film of the morning train in the fog.', drone: 'camera' },
  { id: 'medicine-hills', job: 'longhaul', level: 4, pay: 2100, who: 'District hospital', why: 'The mountain road is closed, and the village needs medicine.' },
  { id: 'tank-roof', job: 'watertank', level: 4, pay: 3000, who: 'Village school', why: 'The new water tank is far too heavy for the stairs.' },
  { id: 'medicine-night', job: 'medicine', level: 4, pay: 1800, who: 'District hospital', why: 'It is the middle of the night, and the road is under water.', sky: 'night', clean: true },
  { id: 'firefly-chase', job: 'firefly', level: 4, pay: 2200, who: 'Night festival', why: 'A racer must chase the light round the empty arena.', drone: 'racer', clean: true },
  // The hardest customers.
  { id: 'power-cut', job: 'powercut', level: 5, pay: 3200, who: 'District hospital', why: 'A storm has cut the power, and three places need medicine.', clean: true },
  { id: 'flood-rescue', job: 'floodrescue', level: 5, pay: 3600, who: 'Rescue team', why: 'Families wait on their roofs, and the boat cannot find the way.', long: true },
  { id: 'turbine-part', job: 'turbinepart', level: 5, pay: 4600, who: 'Wind power company', why: 'Each day without this part costs the company a lot of power.', clean: true },
  { id: 'ship-box', job: 'shipcrate', level: 5, pay: 4400, who: 'Shipping company', why: 'The ship leaves in ten minutes.', within: 48 },
  { id: 'hull-evening', job: 'hull', level: 5, pay: 3300, who: 'Shipping company', why: 'The ship leaves tonight, and the light is going.', drone: 'camera', sky: 'dusk', clean: true },
  { id: 'crane-wind', job: 'crane', level: 5, pay: 3200, who: 'Harbour office', why: 'The wind is rising, and the crane must be checked before it gets worse.', sky: 'wind', clean: true },
  { id: 'tower-stack', job: 'tower', level: 5, pay: 3300, who: 'Container company', why: 'The company tests its best pilots with a tower of boxes.', sky: 'breeze', clean: true },
];

const byId = new Map(CONTRACTS.map((c) => [c.id, c])), jobs = new Map(ACTIVITIES.map((l) => [l.id, l]));
export const contract = (id: string) => byId.get(id);
/** The mission as everybody knows it. */
export const missionOf = (c: Contract): Lesson => jobs.get(c.job)!;
export const droneOf = (c: Contract) => c.drone ?? missionOf(c).drone ?? 'trainer';

/** Seconds of hovering in a normal battery of the trainer; see `hoverMinutes` in sim/fleet.ts. */
const FULL = 480;
/**
 * The mission as this customer wants it. It is a copy: the mission itself never changes.
 * The battery always runs down. On a long flight, the big battery lasts for about 1.3 times the time of the third star.
 */
export function lessonOf(c: Contract): Lesson {
  const l = missionOf(c);
  return { ...l, battery: l.battery ?? 1, ...(c.sky && SKY[c.sky].set), ...(c.drone && { drone: c.drone }), ...(c.long && { drain: FULL / (1.3 * l.par) }) };
}

/** What the customer asks for, in short words. */
export function terms(c: Contract): string[] {
  return [c.sky && SKY[c.sky].name, c.within && `Under ${c.within} seconds`, c.clean && 'No crash or restart', c.long && 'Long flight'].filter((t): t is string => !!t);
}
