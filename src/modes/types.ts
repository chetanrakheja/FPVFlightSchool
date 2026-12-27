import type { Object3D, PerspectiveCamera } from 'three';
import { FreeFlight, type FreeEvent } from '../race/free';
import type { Lesson } from '../lessons/types';
import type { Drone, FlightMode, Sticks } from '../sim/drone';
import type { MapDef, V3 } from '../sim/world';

/** Where to go now. Drawn as a marker on the screen and on the small round map. */
export interface Goal { at: V3; r: number; tall: number; label?: string; color?: string }
export interface ModeResult { title: string; /** Name and value, one row each. */ rows: [string, string][]; /** A new best score. */ best?: boolean; /** What to do better, one line each. */ notes?: string[] }
/** The lines in the picture of a film camera, in the FPV view. Places are -1..1 of the film picture, y up. */
export interface Finder { /** Seconds filmed, or null before the start. */ rec: number | null; place: [number, number]; box: number; at: { x: number; y: number; front: boolean; side: number; up: number }; ok: boolean; name: string }
/** A small label under the task text, such as an open order. `on` marks the one that is chosen now. */
export interface Chip { mark: string; color: string; text: string; on?: boolean }
export type ModeEvent = 'good' | 'great' | 'bad' | 'tick';

/**
 * A game with its own rules, on a map, without lesson steps. No drawing and no browser code here, so tests can fly it.
 * `update` runs after every physics step (500 a second) until `result` is set. Everything the screen shows is a plain field.
 */
export abstract class ModeFlight extends FreeFlight {
  goal: Goal | null = null;
  /** One line that says what to do now. May hold tokens such as {t+}; see lessons/words.ts. */
  text = '';
  /** Numbers under the text. Three spaces between two of them. */
  status = '';
  /** 0..1 for the bar, or null for no bar. */
  progress: number | null = null;
  /** Things to choose from, or to tick off. Two or three short ones fit on a phone. */
  chips: Chip[] = [];
  /** Show the second picture that looks straight down (FPV view only), as in the delivery missions. */
  lookDown = false;
  /** Set by a mode that films. */
  finder: Finder | null = null;
  result: ModeResult | null = null;
  /** Seconds since the first take-off. The clock waits on the ground until then. */
  clock = 0; started = false; crashes = 0;
  /** Set by the screen: short sounds. */
  sound: (e: ModeEvent) => void = () => {};
  private wasCrashed = false;

  constructor(map: MapDef, drone: Drone, emit: (e: FreeEvent) => void = () => {}) { super(map, null, drone, emit); }
  abstract update(dt: number): void;
  /** The release switch, key or button. Set `canRelease` to show the button on phones. */
  release() {} canRelease = false;
  /** Called once for each crash. The drone goes back to the start by itself after 1.8 s: override `reset` to change that. */
  crashed() {}
  override tick(sticks: Sticks) {
    if (this.result) return;
    super.tick(sticks);
    if (!this.drone.onGround) this.started = true;
    if (this.drone.crashed && !this.wasCrashed) { this.crashes++; this.crashed(); }
    this.wasCrashed = this.drone.crashed;
    const dt = 1 / 500; if (this.started) this.clock += dt;
    this.update(dt);
  }
}

/** Draws what the mode adds to the map. It only reads the flight. */
export interface ModeView { root: Object3D; update(dt: number, camera: PerspectiveCamera): void; dispose(): void }
/** Everything the screen needs to start one game. */
export interface Play {
  title: string; map: MapDef; drone: string; mode: FlightMode; time: 'day' | 'dusk' | 'night'; wind: number;
  /** True makes the battery run down, whatever the settings say. */
  battery?: boolean;
  /** The view to begin with, when the game needs a certain one. */
  camera?: 'fpv' | 'chase' | 'los';
  flight(drone: Drone, emit: (e: FreeEvent) => void): ModeFlight;
  view(f: ModeFlight): ModeView;
  /** Called once when `result` is set: save the best score here. */
  done?(f: ModeFlight): void;
}
type Kid = Node | string | false | null | undefined;
/** A mission flown for somebody, on their terms. The mission and its stars stay as they are; whoever ordered it hears how the flight went. */
export interface Order {
  /** The mission itself, whose stars and best time count. */
  base: Lesson;
  /** Said at the start: what was agreed. */
  ask: string;
  /** Shown before the pilot leaves. */
  leaving: string;
  crashed(): void; restarted(): void;
  /** Called once at the end. Gives what to show under the stars, with the buttons. */
  done(time: number): Kid[];
  /** The pilot left before the end. `flown` is false when only the demo was watched. */
  left(flown: boolean): void;
}
export interface ModeHost {
  /** Fly this mission, as it is or changed, for an order. */
  fly(l: Lesson, o: Order, demo?: boolean): void;
  /** Turns tokens such as {t+} into words for the controls in use. */
  read(t: string): string;
  shell(...kids: Kid[]): void; field(name: string, help: string, control: Node): HTMLElement;
  /** Buttons for one choice. Draw the page again in `pick`. */
  seg<T extends string | number>(value: T, options: [T, string][], pick: (v: T) => void): HTMLElement;
  /** Show this map behind the page. */
  backdrop(map: string, time?: 'day' | 'dusk' | 'night'): void;
  /** Address of the picture of a map. */
  picture(map: string): string;
  start(p: Play): void; home(): void;
}
export interface Mode { id: string; title: string; about: string; /** Map whose picture stands on the card. */ map: string; /** Shown on the card, such as the best score. */ note?(): string; page(host: ModeHost): void }
