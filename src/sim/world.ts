import { Vector3 } from 'three';
import type { Charger } from './chargers';

export type V3 = [number, number, number];
export type Material =
  | 'concrete' | 'plaster' | 'brick' | 'metal' | 'wood' | 'white' | 'orange' | 'dark'
  | 'glass' | 'roof' | 'containerA' | 'containerB' | 'stone' | 'led'
  | 'mint' | 'rose' | 'gold' | 'blue' | 'lake' | 'road' | 'solar' | 'wheat' | 'leaf' | 'carton' | 'ceiling'
  | 'board' | 'sandstone' | 'score' | 'tile' | 'rug' | 'teak' | 'pinkLight' | 'blueLight' | 'amberLight' | 'sea' | 'containerC' | 'containerD' | 'limewash' | 'ochre' | 'flood';

/** Everything in a map is one of these. Colliders and meshes are both built from this list, so they can never disagree. */
export type Prop =
  | { t: 'box'; p: V3; s: V3; yaw?: number; roll?: number; m: Material; ghost?: boolean; round?: boolean; /** Draw one side only: 0 east, 1 west, 2 top, 3 bottom, 4 south, 5 north. For flat things on a wall, whose other sides nobody sees. */ face?: number }
  | { t: 'cyl'; p: V3; r: number; h: number; m: Material; ghost?: boolean }
  | { t: 'tree'; p: V3; h: number; kind: 'broad' | 'pine' };

/** An opening to fly through. `at` is the centre of the opening, `heading` the compass direction of travel. */
export interface Gate {
  at: V3;
  heading: number;
  w: number;
  h: number;
  /** A floating marker with nothing to hit. */
  ghost?: boolean;
}

export interface MapDef {
  id: string;
  name: string;
  blurb: string;
  drone?: string;
  size: number;
  ground: 'grass' | 'dust' | 'mountain' | 'asphalt';
  props: Prop[];
  /** A hole in the flat ground. Solid props form its sides and floor. */
  cutout?: { x0: number; x1: number; z0: number; z1: number };
  /** The ground is level everywhere, in steps: roofs, streets, water. A landing beside a wall is then a level landing. */
  steps?: boolean;
  /** Laps are timed in free flight when a map has a circuit. */
  circuit?: Gate[];
  start: { at: V3; heading: number };
  /** Pads that fill the battery. The first one is the helipad at the start. */
  chargers?: Charger[];
  pilot: V3;
  heightAt(x: number, z: number): number;
}

export const rad = (d: number) => (d * Math.PI) / 180;
/** Compass heading (0 = north = -Z, 90 = east = +X) to a direction vector. */
export const headingVec = (deg: number, out = new Vector3()) => out.set(Math.sin(rad(deg)), 0, -Math.cos(rad(deg)));

type Collider =
  | { t: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; c: number; s: number; cr: number; sr: number }
  | { t: 'cyl'; x: number; y0: number; y1: number; z: number; r: number; tree?: boolean };

/** How far the skids are below the middle of a drone on the ground. */
export const FOOT = 0.05;
/** The top of a solid thing at one place on the map, or null beside it. */
function topOf(c: Collider, x: number, z: number): number | null {
  const dx = x - c.x, dz = z - c.z;
  if (c.t === 'cyl') return Math.hypot(dx, dz) <= c.r ? c.y1 : null;
  const u = c.c * dx - c.s * dz; if (Math.abs(c.s * dx + c.c * dz) > c.hz) return null;
  if (Math.abs(c.sr) < 1e-6) return Math.abs(u) <= c.hx ? c.y + c.hy : null;
  // A leaning box: where a plumb line leaves it, between its ends and between its faces.
  const span = (mid: number, k: number, half: number): [number, number] => { if (Math.abs(k) < 1e-6) return Math.abs(mid) <= half ? [-Infinity, Infinity] : [1, 0]; const a = (-half - mid) / k, b = (half - mid) / k; return [Math.min(a, b), Math.max(a, b)]; };
  const [a0, a1] = span(c.cr * u, c.sr, c.hx), [b0, b1] = span(-c.sr * u, c.cr, c.hy), low = Math.max(a0, b0), high = Math.min(a1, b1);
  return low <= high ? c.y + high : null;
}

export interface Hit { normal: Vector3; depth: number }

/** The posts and bars of a solid gate. Gates close to the ground have no bottom bar. */
export function gateProps(g: Gate): Prop[] {
  if (g.ghost) return [];
  const b = 0.14, [x, y, z] = g.at;
  const right = headingVec(g.heading + 90);
  const bottom = y - g.h / 2;
  const raised = bottom > 0.5;
  const legBase = raised ? 0 : bottom;
  const top = y + g.h / 2;
  const out: Prop[] = [];
  for (const s of [-1, 1]) {
    const o = (s * (g.w + b)) / 2;
    out.push({ t: 'box', p: [x + right.x * o, (legBase + top) / 2, z + right.z * o], s: [b, top - legBase, b], yaw: g.heading, m: 'white' });
  }
  out.push({ t: 'box', p: [x, top + b / 2, z], s: [g.w + 3 * b, b, b], yaw: g.heading, m: 'white' });
  if (raised) out.push({ t: 'box', p: [x, bottom - b / 2, z], s: [g.w + 3 * b, b, b], yaw: g.heading, m: 'white' });
  return out;
}

const CELL = 12;

export class World {
  private grid = new Map<string, Collider[]>();
  readonly map: MapDef;

  constructor(map: MapDef, extraGates: Gate[] = []) {
    this.map = map;
    for (const p of map.props) this.add(p);
    const gates = [...(map.circuit ?? []), ...extraGates];
    for (const g of gates) for (const p of gateProps(g)) this.add(p);
  }

  heightAt(x: number, z: number) { return this.map.heightAt(x, z); }

  normalAt(x: number, z: number, out = new Vector3()) {
    if (this.map.cutout || this.map.steps) return out.set(0, 1, 0);
    const e = 0.4;
    return out.set(
      this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e,
      this.heightAt(x, z - e) - this.heightAt(x, z + e),
    ).normalize();
  }

  private add(p: Prop) {
    if (p.t === 'box') {
      if (p.ghost) return;
      const a = -rad(p.yaw ?? 0);
      const c = Math.cos(a), s = Math.sin(a);
      const [hx, hy, hz] = p.s.map((v) => v / 2);
      const cr = Math.cos(rad(p.roll ?? 0)), sr = Math.sin(rad(p.roll ?? 0));
      const span = Math.abs(cr) * hx + Math.abs(sr) * hy;
      const ex = Math.abs(c) * span + Math.abs(s) * hz, ez = Math.abs(s) * span + Math.abs(c) * hz;
      this.insert({ t: 'box', x: p.p[0], y: p.p[1], z: p.p[2], hx, hy, hz, c, s, cr, sr }, p.p[0], p.p[2], ex, ez);
    } else if (p.t === 'cyl') {
      if (p.ghost) return;
      this.insert({ t: 'cyl', x: p.p[0], z: p.p[2], y0: p.p[1], y1: p.p[1] + p.h, r: p.r }, p.p[0], p.p[2], p.r, p.r);
    } else {
      const [x, y, z] = p.p;
      const crown = p.h * (p.kind === 'pine' ? 0.15 : 0.26);
      this.insert({ t: 'cyl', x, z, y0: y - 1, y1: y + p.h * 0.4, r: 0.2, tree: true }, x, z, 0.2, 0.2);
      this.insert({ t: 'cyl', x, z, y0: y + p.h * 0.36, y1: y + p.h * 0.92, r: crown, tree: true }, x, z, crown, crown);
    }
  }

  /**
   * Metres of free air under a drone at `p`: down to the ground, or to a roof, deck or crate straight below. `r` is its radius.
   * Zero when it stands on either. Trees, wires and posts count only just before it touches them, or the reading would jump about.
   */
  clearance(p: Vector3, r: number) {
    let gap = p.y - FOOT - this.heightAt(p.x, p.z);
    for (const c of this.grid.get(`${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`) ?? []) {
      const top = topOf(c, p.x, p.z); if (top === null || top > p.y + 0.02) continue;
      const free = p.y - r - top, thin = c.t === 'cyl' ? c.tree || c.r < 0.3 : Math.min(c.hx, c.hz) < 0.3;
      if (free < gap && (!thin || free < 0.5)) gap = free;
    }
    return Math.max(0, gap);
  }

  private loose: Collider[] = []; private fresh: Collider[] | null = null;
  /** Solid things put down during a flight, such as stacked crates. Each call replaces the ones before. */
  setLoose(props: Prop[]) {
    if (this.loose.length) for (const list of this.grid.values()) for (const c of this.loose) { const i = list.indexOf(c); if (i >= 0) list.splice(i, 1); }
    this.fresh = this.loose = []; for (const p of props) this.add(p); this.fresh = null;
  }

  private insert(c: Collider, x: number, z: number, ex: number, ez: number) {
    const pad = 0.5; this.fresh?.push(c);
    for (let i = Math.floor((x - ex - pad) / CELL); i <= Math.floor((x + ex + pad) / CELL); i++)
      for (let k = Math.floor((z - ez - pad) / CELL); k <= Math.floor((z + ez + pad) / CELL); k++) {
        const key = `${i},${k}`;
        const list = this.grid.get(key);
        if (list) list.push(c); else this.grid.set(key, [c]);
      }
  }

  /** Sphere against every nearby collider. Calls `hit` for each overlap. */
  collide(p: Vector3, r: number, hit: (h: Hit) => void) {
    const list = this.grid.get(`${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`);
    if (!list) return;
    for (const c of list) {
      const dx = p.x - c.x, dz = p.z - c.z;
      if (c.t === 'box') {
        // Undo yaw, then roll. Rotate the contact normal back in reverse order.
        const u = c.c * dx - c.s * dz, lz = c.s * dx + c.c * dz, dy = p.y - c.y;
        const lx = c.cr * u + c.sr * dy, ly = c.cr * dy - c.sr * u;
        const qx = Math.max(-c.hx, Math.min(c.hx, lx));
        const qy = Math.max(-c.hy, Math.min(c.hy, ly));
        const qz = Math.max(-c.hz, Math.min(c.hz, lz));
        let nx = lx - qx, ny = ly - qy, nz = lz - qz;
        const d = Math.hypot(nx, ny, nz);
        if (d >= r) continue;
        let depth = r - d;
        if (d > 1e-6) { nx /= d; ny /= d; nz /= d; } else {
          const px = c.hx - Math.abs(lx), py = c.hy - Math.abs(ly), pz = c.hz - Math.abs(lz);
          nx = ny = nz = 0;
          if (px <= py && px <= pz) { nx = Math.sign(lx) || 1; depth = px + r; }
          else if (py <= pz) { ny = Math.sign(ly) || 1; depth = py + r; }
          else { nz = Math.sign(lz) || 1; depth = pz + r; }
        }
        // A roof included in the terrain already supports the skids. Keep its walls solid.
        if (ny === 1 && c.sr === 0 && p.y > c.y + c.hy && this.heightAt(p.x, p.z) === c.y + c.hy) continue;
        const nu = c.cr * nx - c.sr * ny;
        hit({ normal: new Vector3(c.c * nu + c.s * nz, c.sr * nx + c.cr * ny, -c.s * nu + c.c * nz), depth });
      } else {
        const d = Math.hypot(dx, dz);
        if (d >= c.r + r || p.y > c.y1 + r || p.y < c.y0 - r) continue;
        const side = c.r + r - d, top = c.y1 + r - p.y;
        if (top < side) hit({ normal: new Vector3(0, 1, 0), depth: top });
        else hit({ normal: d > 1e-6 ? new Vector3(dx / d, 0, dz / d) : new Vector3(1, 0, 0), depth: side });
      }
    }
  }
}

/** Repeatable random numbers, so a map looks the same for everybody. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
