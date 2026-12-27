import { dayNumber } from '../race/daily';

// A fixed rotation, independent of the order of the groups on the Jobs page.
const rotation = [
  'spot', 'pickup', 'balloons', 'mapfield', 'jeep', 'turbine', 'coins', 'medicine', 'orbit', 'search',
  'spray', 'solar', 'slalom', 'roof', 'mapvillage', 'firefly', 'stock', 'relief', 'limbo', 'tracks',
  'spraywind', 'bullseye', 'goats', 'insulators', 'river', 'relay', 'football', 'stepwell', 'trolley',
  'crane', 'tower', 'hull', 'containers',
  'wildlife', 'longhaul', 'patrol', 'firewatch', 'bridge', 'powercut', 'lostsignal',
  'sweets', 'floodrescue',
  'watertank', 'turbinepart', 'shipcrate',
  'mist', 'taj',
];

export function jobOfDay<T extends { id: string }>(day: string, jobs: T[]): T | undefined {
  const list = rotation.flatMap((id) => jobs.filter((j) => j.id === id));
  if (!list.length) return;
  const i = dayNumber(day);
  return list[((i % list.length) + list.length) % list.length];
}
