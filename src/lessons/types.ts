import type { MapId } from '../sim/maps';
import type { FlightMode, Spawn } from '../sim/drone';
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
}
/** Something in the world to point the nose at. Means the same thing in every camera view. */
export interface Look { at: [number, number, number]; name: string; color: string; person?: boolean }
export type Step = StepBase & (
  | { kind: 'stick'; axis: Axis; dir: 1 | -1 }
  | { kind: 'quiz'; options: string[]; answer: number; why: string }
  | { kind: 'arm' }
  | { kind: 'disarm'; shake?: number }
  | { kind: 'hover'; at: V3; r: number; tall: number; hold: number; look?: Look }
  | { kind: 'gates'; gates: Gate[] }
  | { kind: 'altitude'; above?: number; below?: number }
  | { kind: 'recover'; hold: number }
  | { kind: 'trick'; trick: Trick }
  | { kind: 'land'; at: [number, number]; r: number }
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
  /** Camera uptilt in degrees. */
  tilt: number;
  /** Seconds for the third star. */
  par: number;
  time?: 'day' | 'dusk' | 'night';
  wind?: { x: number; z: number; gust: number };
  zones?: Zone[];
  ceiling?: number;
  /** Matching exercise in the DGCA rotorcraft syllabus, when there is one. */
  dgca?: string;
  steps: Step[];
}
export interface Module { id: string; title: string; about: string; lessons: Lesson[] }
