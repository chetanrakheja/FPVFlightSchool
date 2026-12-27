import type { DeviceMap } from './input/mapping';
import type { Course } from './race/course';
import type { Draft } from './race/edit';
import type { MissionDraft } from './lessons/own/edit';
import type { Mission } from './lessons/own/mission';
import type { Streak } from './race/daily';
import { noHabits, type Habits } from './progress/coach';
import { weatherOf, type Weather } from './sim/weather';
import { dropGhosts } from './race/ghost';

export const CROSS = { white: '#fffaf0', yellow: '#ffe14a', green: '#4dff88', pink: '#ff5fd2', blue: '#4fd8ff', black: '#101512' };
export type Cross = keyof typeof CROSS;

export interface Settings {
  rates: 'gentle' | 'betaflight' | 'freestyle';
  tilt: number; fov: number; volume: number;
  stickMode: 1 | 2;
  /** Language of the texts, and whether another one was offered already. */
  lang: string; langAsked: boolean;
  /** Show the best lap as a see-through drone. */
  ghost: boolean;
  /** Colour of the cross and the horizon line in the FPV view. */
  cross: Cross;
  /** The tilt instrument, and the ring and ground line in the view from behind. */
  guides: boolean;
  hints: boolean; rules: boolean; battery: boolean;
  quality: 'high' | 'low';
  /** The camera last chosen in flight. */
  view: 'fpv' | 'chase' | 'los';
}
export interface Free { map: string; drone: string; mode: 'angle' | 'horizon' | 'acro'; time: 'day' | 'dusk' | 'night'; wind: number; weather: Weather;
  /** The drone to go back to after a map that suggested another one. */
  before?: string }
/** How often each trick was done, and the best score with the tricks in it. */
export interface Tricks { count: Record<string, number>; best: number; of: string[] }
interface Saved {
  /** Best scores of the modes, and anything else a mode keeps under its own name. */
  scores: Record<string, number>; modes: Record<string, unknown>;
  /** What goes wrong often, and the flight mode chosen for a game. */
  coach: Habits; gameMode: Record<string, string>;
  deliveries: number; medals: Record<string, string>;
  cup: Record<string, number>; badges: string[]; jobDays: string[];
  tricks: Tricks; streak: Streak;
  /** Courses people built or were sent, and the one being built now. */
  courses: Course[]; draft?: Draft | null;
  /** The same for missions. Their results are kept apart from the stars. */
  missions: Mission[]; missionDraft: MissionDraft | null; missionBest: Record<string, { stars: number; time: number }>;
  settings: Settings; free: Free;
  stars: Record<string, number>; best: Record<string, number>; laps: Record<string, number>;
  devices: Record<string, DeviceMap>;
}
const KEY = 'fpv-school-v1';
const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const defaults: Saved = {
  settings: { lang: 'en', langAsked: false, rates: 'gentle', tilt: 20, fov: 95, volume: 0.5, stickMode: 2, ghost: true, hints: true, guides: true, cross: 'white', rules: true, battery: true, quality: phone ? 'low' : 'high', view: 'fpv' },
  free: { map: 'field', drone: 'trainer', mode: 'angle', time: 'day', wind: 0, weather: 'clear' },
  scores: {}, modes: {}, coach: noHabits(), gameMode: {}, deliveries: 0, medals: {}, cup: {}, badges: [], jobDays: [], stars: {}, best: {}, laps: {}, devices: {}, tricks: { count: {}, best: 0, of: [] }, streak: { last: '', run: 0, best: 0 }, courses: [], draft: null, missions: [], missionDraft: null, missionBest: {},
};
function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    // A part that is not what it should be, such as null, is left out, so its default is used and the rest is kept.
    const fits = ([k, v]: [string, unknown]) => { const d = (defaults as unknown as Record<string, unknown>)[k]; return d === undefined || d === null || (v !== null && typeof v === typeof d && Array.isArray(v) === Array.isArray(d)); };
    const s = Object.fromEntries(Object.entries(raw ?? {}).filter(fits)) as Partial<Saved>;
    return { ...defaults, ...s, settings: { ...defaults.settings, ...s.settings }, modes: { ...s.modes }, free: { ...defaults.free, ...s.free, weather: weatherOf(s.free?.weather) }, coach: { ...defaults.coach, ...s.coach }, tricks: { ...defaults.tricks, ...s.tricks }, streak: { ...defaults.streak, ...s.streak } };
  } catch { return structuredClone(defaults); }
}
export const store = load();
export function save() {
  const put = () => localStorage.setItem(KEY, JSON.stringify(store));
  // When the browser is full, stars and times matter more than recorded laps.
  try { put(); } catch { dropGhosts(); try { put(); } catch { /* private window: progress lasts until the tab closes */ } }
}
