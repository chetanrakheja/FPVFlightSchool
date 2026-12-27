import { CONTRACTS, contract, droneOf, type Contract, type Level } from './contracts';

/** All money here is in rupees and only fits the game. It says nothing about real prices. */
export const SHOP = {
  battery: { name: 'Big battery', price: 1500, from: 3 },
  whoop: { name: 'Tiny whoop', price: 1800, from: 2 },
  racer: { name: '5-inch racer', price: 4500, from: 3 },
  camera: { name: 'Camera drone', price: 7000, from: 3 },
  lifter: { name: 'Heavy lifter', price: 14000, from: 4 },
} as const;
export type Item = keyof typeof SHOP;
export const ITEMS = Object.keys(SHOP) as Item[];
/** Price of repairing one crash. More than `WORST` crashes cost no more. */
export const REPAIR: Record<string, number> = { trainer: 120, whoop: 80, racer: 250, camera: 400, lifter: 800 };
const WORST = 3;
/** Charging and travel, for every flight. */
export const COSTS = 40;
/** Reputation at which each level of customer calls, and the name of a business there. */
export const LEVELS: { from: number; name: string }[] = [
  { from: 0, name: 'New in town' }, { from: 8, name: 'Known nearby' }, { from: 24, name: 'Trusted pilot' }, { from: 45, name: 'Wanted by big companies' }, { from: 70, name: 'Best in the district' }];
/** Work of a level cannot lift the reputation higher than this. */
const TOP = [15, 35, 60, 85, 100];

export interface Career {
  v: 1; seed: number; money: number; rep: number;
  /** Contracts finished or given up. */
  flights: number; finished: number;
  /** Drones, and `battery`. The trainer is always there. */
  owned: string[];
  /** Crashes that are not repaired yet, by drone. */
  damage: Record<string, number>;
  /** How often each mission was paid. */
  done: Record<string, number>;
  /** The last missions, which are not offered again at once. */
  recent: string[];
  offers: string[];
  /** The last contract went wrong, so an easy one is offered. */
  slump: boolean;
}

export const levelOf = (s: Career) => LEVELS.filter((l) => l.from <= s.rep).length as Level;
export const has = (s: Career, id: string) => id === 'trainer' || s.owned.includes(id);
export const damaged = (s: Career, id: string) => (s.damage[id] ?? 0) > 0;
export const repairCost = (s: Career, id: string) => Math.min(WORST, s.damage[id] ?? 0) * REPAIR[id];
/** What is missing for this contract: something to buy, or null. */
export const missing = (s: Career, c: Contract): Item | null => (!has(s, droneOf(c)) ? (droneOf(c) as Item) : c.long && !has(s, 'battery') ? 'battery' : null);
export const canFly = (s: Career, c: Contract) => !missing(s, c) && !damaged(s, droneOf(c));

/** The same work pays less each time. Small jobs end at the costs of the flight, the others at half. */
export function payOf(s: Career, c: Contract) {
  const k = 0.75 ** (s.done[c.job] ?? 0);
  return Math.max(COSTS, Math.round((c.pay * (c.level === 1 ? k : Math.max(0.5, k))) / 10) * 10);
}

/** 0..1, always the same for the same career, flight and place in the list. */
function dice(s: Career, n: number) {
  let h = (s.seed ^ Math.imul(s.flights + 1, 0x9e3779b1) ^ Math.imul(n + 1, 0x85ebca6b)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}
/**
 * Three contracts. The first can always be flown with the trainer and is below the hardest level, so nobody gets stuck.
 * The second is as hard as the reputation allows, with the drones there are. The third may need something new.
 */
function offers(s: Career): string[] {
  const top = levelOf(s), out: Contract[] = [], open = CONTRACTS.filter((c) => c.level <= top && !s.recent.includes(c.job));
  const add = (...tests: ((c: Contract) => boolean)[]) => {
    for (const t of tests) {
      const list = open.filter((c) => t(c) && !out.some((o) => o.job === c.job));
      if (list.length) { out.push(list[Math.floor(dice(s, out.length) * list.length)]); return; }
    }
  };
  const mine = (c: Contract) => !missing(s, c), easy = s.slump ? 1 : Math.max(1, top - 1);
  add((c) => mine(c) && droneOf(c) === 'trainer' && c.level <= easy);
  add((c) => mine(c) && c.level === top, mine);
  add((c) => !mine(c), () => true);
  return out.map((c) => c.id);
}

export function begin(seed = 1): Career {
  const s: Career = { v: 1, seed: seed | 0, money: 500, rep: 0, flights: 0, finished: 0, owned: [], damage: {}, done: {}, recent: [], offers: [], slump: false };
  s.offers = offers(s); return s;
}

const MOST = 1e7;
const whole = (v: unknown, max: number, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : or);
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const counts = (v: unknown, ok: (id: string) => boolean, max: number) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k]) => ok(k)).map(([k, n]) => [k, whole(n, max)]).filter(([, n]) => n));
/** Whatever was saved, this gives a career that can go on. Data of another version starts again. */
export function restore(raw: unknown, seed = 1): Career {
  const r = raw as Partial<Record<keyof Career, unknown>> | null;
  if (!r || typeof r !== 'object' || r.v !== 1) return begin(seed);
  const s: Career = {
    v: 1, seed: whole(r.seed, 2 ** 31 - 1, seed), money: whole(r.money, MOST, 500), rep: whole(r.rep, 100), flights: whole(r.flights, MOST), finished: whole(r.finished, MOST),
    owned: [...new Set(list(r.owned))].filter((id) => Object.hasOwn(SHOP, id)), damage: counts(r.damage, (id) => Object.hasOwn(REPAIR, id), WORST),
    done: counts(r.done, (id) => CONTRACTS.some((c) => c.job === id), 999), recent: list(r.recent).filter((id) => CONTRACTS.some((c) => c.job === id)).slice(-3), offers: [], slump: r.slump === true,
  };
  const kept = [...new Set(list(r.offers))].filter((id) => contract(id)).slice(0, 3);
  s.offers = kept.length === 3 && kept.some((id) => !missing(s, contract(id)!) && droneOf(contract(id)!) === 'trainer') ? kept : offers(s);
  return s;
}

/** Each crash counts at once, so closing the page does not undo it. */
export function crash(s: Career, c: Contract) { const d = droneOf(c); s.damage[d] = Math.min(WORST, (s.damage[d] ?? 0) + 1); }

export interface Flown { time: number; crashes: number; /** Restarts, whatever the reason. */ restarts: number }
export interface Receipt { rows: [string, number][]; /** What the customer did not get, in words. */ missed: string[]; money: number; rep: number }
function close(s: Career, c: Contract, money: number, rep: number, bad: boolean) {
  const was = [s.money, s.rep];
  s.money = Math.max(0, s.money + money); s.rep = Math.max(0, Math.min(100, s.rep + rep)); s.slump = bad;
  s.flights++; s.recent = [...s.recent, c.job].slice(-3); s.offers = offers(s);
  return { money: s.money - was[0], rep: s.rep - was[1] };
}
/** The mission is finished. When the customer did not get what was agreed, half is paid. */
export function finish(s: Career, c: Contract, f: Flown): Receipt {
  const missed: string[] = [], slips = f.crashes + f.restarts;
  if (c.within && f.time > c.within) missed.push(`It took ${Math.ceil(f.time)} seconds, not ${c.within}.`);
  if (c.clean && slips) missed.push('There was a crash or a restart.');
  const full = payOf(s, c), rows: [string, number][] = [['Pay', full]];
  if (missed.length) rows.push(['Half pay', -Math.ceil(full / 2)]);
  rows.push(['Charging and travel', -COSTS]);
  const gain = missed.length ? -1 : Math.min(slips ? 1 : c.level + 1, Math.max(0, TOP[c.level - 1] - s.rep));
  s.done[c.job] = (s.done[c.job] ?? 0) + 1; s.finished++;
  return { rows, missed, ...close(s, c, rows.reduce((n, [, v]) => n + v, 0), gain, missed.length > 0) };
}
/** The pilot left after the start. */
export const giveUp = (s: Career, c: Contract) => close(s, c, 0, -2, true);

/** The workshop always helps with the trainer: with too little money, it takes what there is. */
export const canRepair = (s: Career, id: string) => damaged(s, id) && (id === 'trainer' || s.money >= repairCost(s, id));
export function repair(s: Career, id: string) {
  if (!canRepair(s, id)) return false;
  s.money = Math.max(0, s.money - repairCost(s, id)); delete s.damage[id]; return true;
}
export const canBuy = (s: Career, id: Item) => !has(s, id) && s.money >= SHOP[id].price;
export function buy(s: Career, id: Item) {
  if (!canBuy(s, id)) return false;
  s.money -= SHOP[id].price; s.owned.push(id); return true;
}

/** What to save for: the cheapest thing that customers of this level ask for. */
export const goal = (s: Career): Item | null => ITEMS.filter((i) => !has(s, i) && SHOP[i].from <= levelOf(s)).sort((a, b) => SHOP[a].price - SHOP[b].price)[0] ?? null;
export type Next = { do: 'repair'; id: string } | { do: 'buy'; id: Item } | { do: 'fly'; id: string };
/** The one thing to do now. There always is one. */
export function next(s: Career): Next {
  if (damaged(s, 'trainer')) return { do: 'repair', id: 'trainer' };
  const open = s.offers.map((id) => contract(id)!);
  // Keep enough for one repair.
  const want = open.map((c) => missing(s, c)).find((i) => i && s.money >= SHOP[i].price + REPAIR.trainer); if (want) return { do: 'buy', id: want };
  const hurt = open.map(droneOf).find((d) => has(s, d) && canRepair(s, d)); if (hurt) return { do: 'repair', id: hurt };
  return { do: 'fly', id: open.filter((c) => canFly(s, c)).sort((a, b) => payOf(s, b) - payOf(s, a))[0].id };
}
