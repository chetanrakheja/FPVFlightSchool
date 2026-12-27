import { TAJ } from './sites';
import type { Drone } from './drone';
import type { V3 } from './world';

/** A flat pad that fills the battery of a drone standing on it with its motors off. Nothing to hit. */
export interface Charger { at: V3; r: number; /** Stands on water, so it is drawn on a wooden raft. */ raft?: boolean }
/** Radius of the helipad at the start of every map. It charges too. */
export const HOME_R = 1.5;
/** Seconds from empty to full. Much faster than a real charger, so that waiting is a choice and not a punishment. */
export const CHARGE_TIME = 12;

const at = (...p: [number, number][]): Charger[] => p.map(([x, z]) => ({ at: [x, 0, z], r: 1.3 }));
/** Clear ground on each map. A test checks that nothing stands on or over a pad. */
export const CHARGERS: Record<string, Charger[]> = {
  field: at([-60, -60], [60, 20]), race: at([-10, -40], [50, 50]), bando: at([30, -10], [-50, -20]), valley: at([10, -30], [-10, -110]).map((c) => ({ ...c, raft: true })),
  farm: at([0, -30], [70, -50]), village: at([40, 0], [60, -80]), energy: at([-30, -80], [100, -80]), warehouse: at([0, -30]),
  house: [{ at: [1, 0, -10], r: 0.4 }], quake: at([20, -90], [60, -50]), arena: at([30, 0], [-30, -60]), stadium: at([0, -60], [-40, -30]),
  flood: at([20, 4], [33.5, -30]),
  rooftops: at([-18, -40], [8, -2]),
  taj: at(...TAJ.pads),
  fort: at([-30, -40], [50, -60]), railway: at([-20, 40], [40, -40]),
  harbour: at([-14, 14], [-60, -64], [8, 22]),
};

/** The pad the drone stands on, if any. */
export function chargerAt(pads: Charger[], d: Drone): Charger | null {
  return d.onGround ? pads.find((c) => Math.hypot(d.pos.x - c.at[0], d.pos.z - c.at[2]) <= c.r && Math.abs(d.pos.y - c.at[1]) < 0.4) ?? null : null;
}
/** Fill the battery while the drone stands on a pad with its motors off. Also sets `drone.charging`. */
export function recharge(pads: Charger[], d: Drone, dt: number) {
  d.charging = d.batteryOn && !d.armed && !d.crashed && d.charge < 1 && !!chargerAt(pads, d);
  if (d.charging) d.charge = Math.min(1, d.charge + dt / CHARGE_TIME);
}
