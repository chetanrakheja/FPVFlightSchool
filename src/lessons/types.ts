import type { MapId } from '../sim/maps';
import type { FlightMode, Spawn } from '../sim/drone';
import type { Cargo } from '../sim/load';
import type { Rect } from '../sim/sites';
import type { Gate, V3 } from '../sim/world';

export type Axis = 'throttle' | 'yaw' | 'pitch' | 'roll';
export type Trick = 'roll' | 'flip' | 'splits' | 'powerloop';
/** Ghost stick positions drawn on the stick display to show roughly what to do. */
export type StickHint = Partial<Record<Axis, number>>;

interface StepBase {
  /** May contain tokens such as {y+}; see words.ts. */
  text: string;
  tip?: string;
  /** Extra help that is only true in one camera view. */
  tipIn?: Partial<Record<'fpv' | 'chase' | 'los', string>>;
  hint?: StickHint;
  /** Where to put the drone when this step begins, and again after a crash. */
  start?: Spawn;
  /** Seconds allowed. Running out restarts the step. */
  limit?: number;
  /** Red banner, used for simulated emergencies. */
  alarm?: string;
  /** How fast the demo pilot flies this step, in m/s. */
  pace?: number;
  /** Camera tilt for this step only, when it differs from the rest of the lesson. */
  tilt?: number;
}
/** Something in the world to point the nose at. Means the same thing in every camera view. */
export interface Look { at: [number, number, number]; name: string; color: string; person?: boolean }
/** A part to photograph. `side` is the compass side of it to stand on: 180 means south of it, looking north. */
export interface Part { at: V3; name: string; side: number }
export type Step = StepBase & (
  | { kind: 'stick'; axis: Axis; dir: 1 | -1 }
  | { kind: 'quiz'; options: string[]; answer: number; why: string }
  | { kind: 'arm' }
  | { kind: 'disarm'; shake?: number }
  | { kind: 'hover'; at: V3; r: number; tall: number; hold: number; look?: Look }
  | { kind: 'gates'; gates: Gate[]; drill?: 'slalom' | 'limbo' }
  | { kind: 'altitude'; above?: number; below?: number }
  | { kind: 'recover'; hold: number }
  | { kind: 'trick'; trick: Trick }
  | { kind: 'land'; at: [number, number]; r: number }
  /** Land on one of the charging pads of the map, stop the motors and wait until the battery is this full, 0..1. */
  | { kind: 'charge'; at: [number, number]; r: number; to: number }
  /** Come down over a load until it hooks on, then lift it. */
  | { kind: 'pickup'; at: V3; cargo: Cargo }
  /** Put the load on a target. `soft` is the greatest drop it survives, in metres. `high` is a safe height on the way there. `cargo` hangs a new load at the start of the step. */
  | { kind: 'drop'; at: V3; r: number; soft: number; high?: number; cargo?: Cargo; name?: string; /** Each load goes on top of the last one, and all of them stay solid. */ stack?: boolean }
  /** Cover a plot in rows: with photographs (map) or with spray. `strips` is how many different rows must see each spot. */
  | { kind: 'cover'; job: 'map' | 'spray'; area: Rect; y: number; tall: number; gap: number; along: 'ns' | 'ew'; need: number; strips?: 1 | 2; floor: number }
  /** Hold each part in the middle of the picture from a safe distance. */
  | { kind: 'inspect'; parts: Part[]; near: number; far: number; hold: number }
  /** Get every hidden target into the picture. */
  | { kind: 'search'; targets: V3[]; what: 'person' | 'panel' | 'goat' | 'container'; one: string; area: Rect; y: number; tall: number; gap: number; range: number }
  /** Stay with something that moves round a loop. With `film` it must also be in the picture. */
  | { kind: 'follow'; what: 'jeep' | 'firefly'; path: V3[]; speed: number; near: number; far: number; hold: number; film: boolean; y: number }
  | { kind: 'trolley'; speed: number }
  /** Lead the rescue boat through the flooded streets to everybody who waits, and back. It goes where it sees the light of the drone. */
  | { kind: 'lead'; people: V3[]; speed: number }
  | { kind: 'football'; goals: number }
  /** Touch every one, in any order. */
  | { kind: 'collect'; what: 'balloon' | 'coin'; items: V3[]; r: number }
  /** Fly round a point with the nose on it. dir 1 is clockwise from above. */
  | { kind: 'orbit'; at: V3; near: number; far: number; tall: number; turns: number; dir: 1 | -1 }
);

/** Practice airspace. Entering a zone restarts the step. */
export interface Zone { kind: 'yellow' | 'red'; at: [number, number]; r: number }

export interface Lesson {
  id: string;
  title: string;
  /** One line for the list. */
  goal: string;
  /** What to understand before flying. Short paragraphs. */
  brief: string[];
  /** The mistakes nearly everybody makes here. */
  watch?: string[];
  map: MapId;
  mode: FlightMode;
  view: 'fpv' | 'los';
  /** Ground-view position, when the usual place is too far away. */
  eye?: V3;
  /** Motors off: the drone is held on a stand and only shows what each stick does. */
  bench?: boolean;
  /** Which drone, when it is not the trainer. */
  drone?: 'trainer' | 'whoop';
  /** Lesson to do first, as a suggestion only. */
  after?: string;
  /** Camera uptilt in degrees. Negative looks down, as on a camera drone. */
  tilt: number;
  /** Seconds for the third star. */
  par: number;
  time?: 'day' | 'dusk' | 'night';
  wind?: { x: number; z: number; gust: number };
  /** Battery at the start, 0..1. With this the battery runs down, and empty means starting again. */
  battery?: number;
  /** People who wait on their roofs while loads are dropped to them. */
  people?: V3[];
  zones?: Zone[];
  ceiling?: number;
  /** One flight from start to end: after a crash it begins again, with a new clock. Other lessons go on from the last safe place. */
  whole?: boolean;
  /** Matching exercise in the DGCA rotorcraft syllabus, when there is one. */
  dgca?: string;
  steps: Step[];
}
export interface Module { id: string; title: string; about: string; lessons: Lesson[] }
