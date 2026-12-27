import { bareMap, courseStart, type Course } from '../race/course';
import { RIVER_Y, type MapId } from '../sim/maps';
import { CROWN, headingVec, rad, type Gate, type Prop } from '../sim/world';
import { modelSolids } from '../sim/models';
import { h } from './dom';

/** Metres at the middle of the picture, and pixels for one metre. */
export interface Sight { x: number; z: number; k: number }
interface Shape { x: number; z: number; r: number; pts?: [number, number][]; y0: number; y1: number; kind: 'solid' | 'tree' | 'road' | 'water' }

const shapes = new Map<MapId, Shape[]>(), hills = new Map<MapId, { c: HTMLCanvasElement; from: number; size: number }>();
function shape(p: Prop): Shape {
  if (p.t === 'arch') return shape({ t: 'box', p: [p.p[0], p.p[1] + p.h / 2, p.p[2]], s: [p.w, p.h, p.d], yaw: p.yaw, m: p.m });
  if (p.t === 'model') return shape({ t: 'box', p: [p.p[0], p.p[1] + p.h / 2, p.p[2]], s: [modelSolids(p.id)[0][1][0], p.h, modelSolids(p.id)[0][1][2]], yaw: p.yaw, m: 'metal' });
  if (p.t === 'turned') return { x: p.p[0], z: p.p[2], r: Math.max(...p.ring.map(([r]) => r)), y0: p.p[1], y1: p.p[1] + p.h, kind: 'solid' };
  if (p.t === 'tree') return { x: p.p[0], z: p.p[2], r: p.h * CROWN[p.kind], y0: p.p[1], y1: p.p[1] + p.h * 0.92, kind: 'tree' };
  if (p.t === 'cyl') return { x: p.p[0], z: p.p[2], r: p.r, y0: p.p[1], y1: p.p[1] + p.h, kind: 'solid' };
  const c = Math.cos(rad(p.roll ?? 0)), s = Math.abs(Math.sin(rad(p.roll ?? 0))), hx = (p.s[0] * Math.abs(c) + p.s[1] * s) / 2, hy = (p.s[1] * Math.abs(c) + p.s[0] * s) / 2, a = rad(p.yaw ?? 0), u = Math.cos(a), v = Math.sin(a), hz = p.s[2] / 2;
  const pts = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([i, k]): [number, number] => [p.p[0] + i * u - k * v, p.p[2] + i * v + k * u]);
  return { x: p.p[0], z: p.p[2], r: Math.hypot(hx, hz), pts, y0: p.p[1] - hy, y1: p.p[1] + hy, kind: p.m === 'lake' || p.m === 'sea' ? 'water' : p.ghost ? 'road' : 'solid' };
}
function shapesOf(id: MapId) { let s = shapes.get(id); if (!s) shapes.set(id, (s = bareMap(id).props.map(shape).sort((a, b) => a.y1 - b.y1))); return s; }

/** Hills as light and dark green, water as blue. Drawn once. */
function hillsOf(id: MapId) {
  let v = hills.get(id); if (v) return v;
  const m = bareMap(id), n = 180, size = m.size, from = -size / 2, c = h('canvas', { width: n, height: n }), g = c.getContext('2d')!, img = g.createImageData(n, n);
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const y = m.heightAt(from + ((i + 0.5) * size) / n, from + ((k + 0.5) * size) / n), t = Math.max(0, Math.min(1, (y + 6) / 90));
    img.data.set(y <= RIVER_Y + 0.05 ? [143, 188, 196, 255] : [214 - t * 60, 221 - t * 56, 190 - t * 60, 255], (k * n + i) * 4);
  }
  g.putImageData(img, 0, 0); hills.set(id, (v = { c, from, size })); return v;
}
const GROUND = { grass: '#dbe2c2', dust: '#e9dfc6', asphalt: '#dcdcd6', mountain: '#d6ddbe' };

/** The map from above, north up. Things as high as `level` are dark: those are the ones a gate at that height could touch. */
export function drawMap(c: CanvasRenderingContext2D, W: number, H: number, s: Sight, id: MapId, level: [number, number]) {
  const m = bareMap(id), X = (x: number) => W / 2 + (x - s.x) * s.k, Y = (z: number) => H / 2 + (z - s.z) * s.k;
  c.fillStyle = GROUND[m.ground]; c.fillRect(0, 0, W, H);
  if (m.ground === 'mountain') { const v = hillsOf(id); c.imageSmoothingEnabled = true; c.drawImage(v.c, X(v.from), Y(v.from), v.size * s.k, v.size * s.k); }
  for (const p of shapesOf(id)) {
    const x = X(p.x), y = Y(p.z), r = p.r * s.k; if (x + r < 0 || y + r < 0 || x - r > W || y - r > H || r < 0.35) continue;
    const at = p.y1 > level[0] && p.y0 < level[1], over = p.y0 >= level[1], flat = p.kind === 'water' || p.kind === 'road';
    c.beginPath(); if (p.pts) { p.pts.forEach(([a, b], i) => (i ? c.lineTo(X(a), Y(b)) : c.moveTo(X(a), Y(b)))); c.closePath(); } else c.arc(x, y, r, 0, 7);
    if (over && !flat) { if (r > 3) { c.strokeStyle = 'rgba(70,72,64,.22)'; c.lineWidth = 1; c.stroke(); } continue; }
    c.fillStyle = p.kind === 'water' ? '#8fbcc4' : p.kind === 'road' ? 'rgba(120,116,108,.25)' : p.kind === 'tree' ? (at ? '#5d8a4a' : '#a9c092') : at ? '#6b675c' : '#bdb7a4'; c.fill();
  }
}
/** Lines from gate to gate, then the gates with their numbers and the way through. */
export function drawGates(c: CanvasRenderingContext2D, W: number, H: number, s: Sight, gates: Gate[], o: { chosen?: number; bad?: Set<number>; small?: boolean; plain?: boolean } = {}) {
  const X = (x: number) => W / 2 + (x - s.x) * s.k, Y = (z: number) => H / 2 + (z - s.z) * s.k, small = !!o.small;
  if (gates.length > 1) {
    c.beginPath(); c.strokeStyle = 'rgba(201,65,15,.75)'; c.lineWidth = small ? 1.5 : 2; c.setLineDash([6, 5]);
    gates.forEach((a, i) => {
      const b = gates[(i + 1) % gates.length], u = headingVec(a.heading), v = headingVec(b.heading), l = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]) / 3;
      if (!i) c.moveTo(X(a.at[0]), Y(a.at[2]));
      c.bezierCurveTo(X(a.at[0] + u.x * l), Y(a.at[2] + u.z * l), X(b.at[0] - v.x * l), Y(b.at[2] - v.z * l), X(b.at[0]), Y(b.at[2]));
    });
    c.stroke(); c.setLineDash([]);
  }
  gates.forEach((g, i) => {
    const on = o.chosen === i, bad = o.bad?.has(i), w = Math.max(o.plain ? 6 : small ? 7 : 14, g.w * s.k) / 2, tip = o.plain ? 0 : small ? 5 : 10;
    c.save(); c.translate(X(g.at[0]), Y(g.at[2])); c.rotate(rad(g.heading));
    c.strokeStyle = bad ? '#b3261e' : on ? '#c9410f' : '#1b2723'; c.fillStyle = c.strokeStyle; c.lineCap = 'round'; c.lineWidth = o.plain ? 2.5 : small ? 3 : on ? 6 : 5;
    c.beginPath(); c.moveTo(-w, 0); c.lineTo(w, 0); c.stroke();
    c.beginPath(); c.moveTo(0, -tip * 1.7); c.lineTo(tip * 0.75, -tip * 0.4); c.lineTo(-tip * 0.75, -tip * 0.4); c.closePath(); c.fill(); c.restore();
    if (o.plain || (small && gates.length > 12 && i)) return;
    // The number sits behind the gate, away from the line of flight.
    const f = headingVec(g.heading), off = small ? 11 : 20, x = X(g.at[0]) - f.x * off, y = Y(g.at[2]) - f.z * off, r = small ? 7.5 : 11;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = bad ? '#b3261e' : i ? '#1b2723' : '#21784a'; c.fill();
    c.fillStyle = '#fffaf0'; c.font = `600 ${small ? 10.5 : 14}px Barlow, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), x, y + 0.5); c.textBaseline = 'alphabetic';
  });
}
/** Show all the gates, with some space round them. */
export function fit(points: [number, number][], W: number, H: number, edge = 26, most = 12): Sight {
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, k: Math.min(most, (W - edge * 2) / Math.max(8, x1 - x0), (H - edge * 2) / Math.max(8, z1 - z0)) };
}
export function sharp(c: HTMLCanvasElement, W: number, H: number) { const r = Math.min(devicePixelRatio || 1, 2); c.width = W * r; c.height = H * r; const g = c.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0); return g; }

/** A picture of a course from above. */
export function coursePicture(c: Course, W: number, H: number, cls = 'plan') {
  const el = h('canvas', { class: cls, role: 'img', 'aria-label': `${c.name} from above, ${c.gates.length} gates` }), g = sharp(el, W, H), ys = c.gates.map((x) => x.at[1]), start = c.id === c.map ? null : courseStart(c);
  const s = fit([...c.gates.map((x): [number, number] => [x.at[0], x.at[2]]), ...(start ? [[start.at[0], start.at[2]] as [number, number]] : [])], W, H, W < 200 ? 10 : 26);
  drawMap(g, W, H, s, c.map, [Math.min(...ys) - 1, Math.max(...ys) + 1]); drawGates(g, W, H, s, c.gates, { small: true, plain: W < 200 });
  return el;
}
