/** Betaflight "Actual" rates, same maths as applyActualRates() in betaflight/src/main/fc/rc.c. */
export interface RateAxis {
  /** deg/s per unit of stick around centre */
  center: number;
  /** deg/s at full stick */
  max: number;
  /** 0..1 */
  expo: number;
}
export interface Rates { roll: RateAxis; pitch: RateAxis; yaw: RateAxis }

export const RATE_PRESETS: Record<string, { label: string; rates: Rates }> = {
  gentle: {
    label: 'Gentle (learning)',
    rates: {
      roll: { center: 70, max: 400, expo: 0.2 },
      pitch: { center: 70, max: 400, expo: 0.2 },
      yaw: { center: 70, max: 300, expo: 0.1 },
    },
  },
  betaflight: {
    label: 'Betaflight default (70 / 670)',
    rates: {
      roll: { center: 70, max: 670, expo: 0 },
      pitch: { center: 70, max: 670, expo: 0 },
      yaw: { center: 70, max: 670, expo: 0 },
    },
  },
  freestyle: {
    label: 'Freestyle (fast)',
    rates: {
      roll: { center: 120, max: 850, expo: 0.4 },
      pitch: { center: 120, max: 850, expo: 0.4 },
      yaw: { center: 100, max: 650, expo: 0.3 },
    },
  },
};

/** Stick (-1..1) to deg/s. */
export function actualRate(stick: number, r: RateAxis): number {
  const abs = Math.abs(stick);
  const expof = abs * (stick ** 5 * r.expo + stick * (1 - r.expo));
  return stick * r.center + Math.max(0, r.max - r.center) * expof;
}

/** Inverse of actualRate: which stick position gives this many deg/s? Used by the demo pilot. */
export function stickForRate(rate: number, r: RateAxis): number {
  const goal = Math.abs(rate);
  if (goal >= r.max) return Math.sign(rate);
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (actualRate(mid, r) < goal) lo = mid; else hi = mid;
  }
  return Math.sign(rate) * lo;
}
