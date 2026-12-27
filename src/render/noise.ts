import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { seeded } from '../sim/world';

/**
 * A small bumpy tile that repeats without a seam: slope in red and green, height in blue, another height in alpha.
 * One look-up gives the shape and its slope together. It is a sum of waves, `rough` says how strong the short ones are.
 */
export function bumps(seed: number, rough: number, n = 128, waves = 40) {
  const r = seeded(seed), data = new Uint8Array(n * n * 4), list: number[][] = [];
  for (let i = 0; i < waves * 2; i++) { const k = 1 + r() ** 2 * 15, a = r() * 6.283, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k), len = Math.hypot(x, y); if (len) list.push([x, y, len ** -rough, r() * 6.283]); }
  const raw = new Float32Array(n * n * 4), top = [0, 0, 0, 0], sin = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((i / 4096) * 6.283185));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (y * n + x) * 4;
    list.forEach(([u, v, a, p], i) => {
      const at = Math.round(((u * x + v * y) / n + p / 6.283185) * 4096); if (i % 2) { raw[o + 3] += a * sin[at & 4095]; return; }
      const slope = a * sin[(at + 1024) & 4095]; raw[o] += slope * u; raw[o + 1] += slope * v; raw[o + 2] += a * sin[at & 4095];
    });
    for (let k = 0; k < 4; k++) top[k] = Math.max(top[k], Math.abs(raw[o + k]));
  }
  top[0] = top[1] = Math.max(top[0], top[1]); for (let i = 0; i < raw.length; i++) data[i] = Math.round(127.5 + (raw[i] / top[i % 4]) * 127.5);
  const t = new DataTexture(data, n, n, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
