import { coinsOf, missionWorld, pads, stand, type Mission, type Task } from '../lessons/own/mission';
import { getMap, type MapId } from '../sim/maps';
import { headingVec } from '../sim/world';
import { h } from './dom';
import { drawMap, fit, sharp, type Sight } from './plan';

const INK = '#1b2723', PAPER = '#fffaf0', HOT = '#c9410f', RED = '#b3261e';
/** Every place a task needs, to fit them all into a picture. */
export const extent = (t: Task): [number, number][] => [[t.at[0], t.at[2]], ...(t.kind === 'parcel' ? [[t.to[0], t.to[2]] as [number, number]] : t.kind === 'photo' ? [[stand(t)[0], stand(t)[2]] as [number, number]] : t.kind === 'coins' ? coinsOf(t).map((c): [number, number] => [c[0], c[2]]) : [])];

/** The tasks on the map: the way from one to the next, a drawing for each kind, and its number. */
export function drawTasks(c: CanvasRenderingContext2D, W: number, H: number, s: Sight, map: MapId, tasks: Task[], o: { chosen?: { task: number; part: 0 | 1 }; bad?: Set<number>; small?: boolean; plain?: boolean } = {}) {
  const X = (x: number) => W / 2 + (x - s.x) * s.k, Y = (z: number) => H / 2 + (z - s.z) * s.k, small = !!o.small, start = getMap(map).start.at, k = small ? 0.7 : 1;
  const dot = (x: number, y: number, r: number, fill: string, line = INK) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = 2 * k; c.stroke(); };
  // Gates that always stand on this map can be hit, so the builder must see them.
  const solid = missionWorld(map).map.circuit?.filter((g) => !g.ghost) ?? [];
  c.strokeStyle = INK; c.lineWidth = 3 * k; for (const g of solid) { const r = headingVec(g.heading + 90); c.beginPath(); c.moveTo(X(g.at[0] - (r.x * g.w) / 2), Y(g.at[2] - (r.z * g.w) / 2)); c.lineTo(X(g.at[0] + (r.x * g.w) / 2), Y(g.at[2] + (r.z * g.w) / 2)); c.stroke(); }
  c.beginPath(); c.strokeStyle = 'rgba(201,65,15,.75)'; c.lineWidth = small ? 1.5 : 2; c.setLineDash([6, 5]); c.moveTo(X(start[0]), Y(start[2]));
  for (const t of tasks) { const p = t.kind === 'photo' ? stand(t) : t.at; c.lineTo(X(p[0]), Y(p[2])); if (t.kind === 'parcel') c.lineTo(X(t.to[0]), Y(t.to[2])); }
  c.stroke(); c.setLineDash([]);
  tasks.forEach((t, i) => {
    const x = X(t.at[0]), y = Y(t.at[2]), r = t.size * s.k, bad = o.bad?.has(i), on = o.chosen?.task === i, line = bad ? RED : on ? HOT : INK;
    if (t.kind === 'fly') { c.beginPath(); c.arc(x, y, Math.max(8 * k, r), 0, 7); c.fillStyle = 'rgba(255,90,31,.18)'; c.fill(); c.strokeStyle = line; c.lineWidth = 2 * k; c.stroke(); dot(x, y, 3 * k, line, line); }
    if (t.kind === 'land') { dot(x, y, Math.max(9 * k, r), '#ff8a4d', line); c.fillStyle = INK; c.font = `600 ${13 * k}px Barlow, sans-serif`; c.textAlign = 'center'; c.fillText('H', x, y + 4.5 * k); }
    if (t.kind === 'parcel') {
      const u = X(t.to[0]), v = Y(t.to[2]), R = Math.max(9 * k, r); dot(u, v, R, PAPER, line); dot(u, v, R * 0.55, '#ff8a4d', line);
      const b = 8 * k; c.fillStyle = '#c79a63'; c.fillRect(x - b, y - b, 2 * b, 2 * b); c.strokeStyle = line; c.lineWidth = 2 * k; c.strokeRect(x - b, y - b, 2 * b, 2 * b); c.beginPath(); c.moveTo(x, y - b); c.lineTo(x, y + b); c.stroke();
      if (on && o.chosen) { c.strokeStyle = HOT; c.lineWidth = 2; c.beginPath(); c.arc(o.chosen.part ? u : x, o.chosen.part ? v : y, (o.chosen.part ? R : 11) + 5, 0, 7); c.stroke(); }
    }
    if (t.kind === 'coins') { for (const p of coinsOf(t)) dot(X(p[0]), Y(p[2]), Math.max(4 * k, Math.min(9, s.k * 0.7)), '#ffc52e', line); dot(x, y, 3 * k, line, line); }
    if (t.kind === 'photo') {
      const [a, , b] = stand(t), u = X(a), v = Y(b), f = headingVec(t.turn), q = headingVec(t.turn + 90), wide = 0.35 * r;
      c.beginPath(); c.moveTo(u, v); c.lineTo(x + q.x * wide, y + q.z * wide); c.lineTo(x - q.x * wide, y - q.z * wide); c.closePath(); c.fillStyle = 'rgba(88,196,255,.35)'; c.fill();
      dot(u, v, 5 * k, '#58c4ff', line); c.strokeStyle = line; c.lineWidth = 3 * k; const e = 9 * k; c.beginPath(); c.moveTo(x + q.x * e, y + q.z * e); c.lineTo(x - q.x * e, y - q.z * e); c.stroke(); dot(x - f.x, y - f.z, 3 * k, line, line);
    }
    if (t.kind === 'charge') { dot(x, y, Math.max(9 * k, pads(map)[t.n].r * s.k), '#8ff0b0', line); c.fillStyle = INK; c.beginPath(); for (const [a, b] of [[1, -7], [-4, 1], [0, 1], [-1, 7], [4, -1], [0, -1]]) c.lineTo(x + a * k, y + b * k); c.closePath(); c.fill(); }
    if (o.plain) return;
    const nx = x - 17 * k, ny = y - 17 * k; c.beginPath(); c.arc(nx, ny, 10 * k, 0, 7); c.fillStyle = bad ? RED : on ? HOT : INK; c.fill();
    c.fillStyle = PAPER; c.font = `600 ${13.5 * k}px Barlow, sans-serif`; c.textAlign = 'center'; c.fillText(String(i + 1), nx, ny + 4.6 * k);
  });
}
/** A picture of a mission from above. */
export function missionPicture(m: Mission, W: number, H: number, cls = 'plan') {
  const el = h('canvas', { class: cls, role: 'img', 'aria-label': `The mission from above, ${m.tasks.length} ${m.tasks.length === 1 ? 'task' : 'tasks'}` }), g = sharp(el, W, H), at = getMap(m.map).start.at;
  const s = fit([[at[0], at[2]], ...m.tasks.flatMap(extent)], W, H, W < 200 ? 14 : 34), ys = m.tasks.map((t) => t.at[1]);
  drawMap(g, W, H, s, m.map, [Math.min(...ys) + 0.5, Math.max(...ys) + 2]); drawTasks(g, W, H, s, m.map, m.tasks, { small: true, plain: W < 200 }); return el;
}
