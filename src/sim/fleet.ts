import { MathUtils } from 'three';

/** How a drone is drawn and heard. Everything that depends on which drone it is lives here, not in the code that uses it. */
export interface DroneLook {
  shape: 'quad' | 'camera' | 'lifter';
  /** Size of the drawing, against the model of its shape. */
  scale: number;
  /** Size of the level ring and the shadow. 1 fits a 5-inch drone. */
  ring: number;
  /** Metres between the drone and the camera behind it, and the same with a load on the line. */
  back: number; loadBack: number;
  /** How much larger than life it is drawn in the ground view. */
  far: number;
  /** Pitch of the motor sound. */
  tone: number;
}
export interface DroneSpec {
  id: string; name: string; note: string;
  grams: number;
  /** Full-throttle thrust divided by weight. */
  twr: number;
  radius: number;
  drag: number;
  motorLag: number;
  cells: number; mah: number;
  /** Rough minutes of hover on a full pack. */
  hoverMinutes: number;
  look: DroneLook;
  /** Small enough for rooms and narrow aisles. */
  small?: boolean;
  /** A working drone: it always levels itself, and is not offered for races. */
  work?: boolean;
  /** How fast it answers the sticks. 1 is a 5-inch drone. */
  quick?: number;
  /** The steepest lean in self-level mode, in degrees, when it is not the usual one. */
  lean?: number;
  /** Length of the cargo line in metres, when it is not the usual one. */
  line?: number;
  /** The sticks ask for a speed (m/s, and degrees a second for turning). Let go, and it stays where it is. */
  hold?: { speed: number; up: number; down: number; turn: number };
  /** A camera that stays level and that the pilot can tilt: its limits, start and speed in degrees, and its lens. */
  gimbal?: { min: number; max: number; start: number; speed: number; fov: number };
}

const quad: DroneLook = { shape: 'quad', scale: 1, ring: 1, back: 1.25, loadBack: 2.5, far: 2.2, tone: 1 };
/** Game models, tuned by feel. The numbers are not measured from real drones. */
export const DRONES: Record<string, DroneSpec> = {
  trainer: { id: 'trainer', name: '5-inch trainer', note: 'Calm and forgiving. Used in the lessons.', grams: 620, twr: 4.5, radius: 0.16, drag: 0.022, motorLag: 0.045, cells: 4, mah: 1500, hoverMinutes: 8, look: quad },
  whoop: { id: 'whoop', name: 'Tiny whoop', note: 'Small, light and pushed about by wind.', grams: 32, twr: 3, radius: 0.06, drag: 0.06, motorLag: 0.035, cells: 1, mah: 300, hoverMinutes: 4, small: true, look: { ...quad, scale: 0.45, ring: 0.5, back: 0.75, tone: 1.9 } },
  racer: { id: 'racer', name: '5-inch racer', note: 'Very powerful. For when acro feels easy.', grams: 560, twr: 9, radius: 0.15, drag: 0.016, motorLag: 0.03, cells: 6, mah: 1100, hoverMinutes: 6, look: quad },
  camera: {
    id: 'camera', name: 'Camera drone', note: 'Slow and steady. Let go of the sticks and it stays where it is. You can tilt its camera while you fly.',
    grams: 900, twr: 2.6, radius: 0.19, drag: 0.03, motorLag: 0.05, cells: 4, mah: 5000, hoverMinutes: 25, work: true, lean: 25,
    hold: { speed: 8, up: 3, down: 2, turn: 70 }, gimbal: { min: -90, max: 20, start: 0, speed: 35, fov: 52 },
    look: { shape: 'camera', scale: 1, ring: 1.25, back: 1.5, loadBack: 2.8, far: 2, tone: 1.3 },
  },
  lifter: {
    id: 'lifter', name: 'Heavy lifter', note: 'Big and strong, but slow to start and slow to stop. Think ahead.',
    grams: 9000, twr: 2.7, radius: 0.5, drag: 0.02, motorLag: 0.14, cells: 12, mah: 16000, hoverMinutes: 14, work: true, quick: 0.35, lean: 24, line: 2.4,
    look: { shape: 'lifter', scale: 1, ring: 3.6, back: 3.6, loadBack: 6, far: 1.2, tone: 0.48 },
  },
};
/** The drones offered for races and lap times. */
export const RACERS = Object.values(DRONES).filter((d) => !d.work);
/** Working drones have no horizon or acro mode. */
export const droneMode = <T extends string>(spec: DroneSpec, mode: T): T | 'angle' => (spec.work ? 'angle' : mode);

export const thrustCurve = (t: number) => 0.35 * t + 0.65 * t * t;
export const throttleForThrust = (f: number) =>
  MathUtils.clamp((-0.35 + Math.sqrt(0.1225 + 2.6 * MathUtils.clamp(f, 0, 1))) / 1.3, 0, 1);
