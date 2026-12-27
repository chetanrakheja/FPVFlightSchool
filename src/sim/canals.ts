import { FLOOD } from './sites';

export type Spot = [x: number, z: number];
const { xs, zs } = FLOOD, near = (list: number[], v: number) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const within = (list: number[], v: number) => Math.max(Math.min(...list), Math.min(Math.max(...list), v));
const on = (list: number[], v: number) => list.some((a) => Math.abs(a - v) < 1e-6);

/** The place on the water of a street that is nearest to a point. */
export function onStreet(x: number, z: number): Spot {
  const a: Spot = [near(xs, x), within(zs, z)], b: Spot = [within(xs, x), near(zs, z)];
  return Math.hypot(a[0] - x, a[1] - z) <= Math.hypot(b[0] - x, b[1] - z) ? a : b;
}
export const long = (way: Spot[]) => way.slice(1).reduce((n, p, i) => n + Math.abs(p[0] - way[i][0]) + Math.abs(p[1] - way[i][1]), 0);
/** The shortest way between two places on the streets, with its corners. */
export function route(a: Spot, b: Spot): Spot[] {
  if ((a[0] === b[0] && on(xs, a[0])) || (a[1] === b[1] && on(zs, a[1]))) return [a, b];
  const ways: Spot[][] = [];
  if (on(xs, a[0]) && on(zs, b[1])) ways.push([a, [a[0], b[1]], b]);
  if (on(zs, a[1]) && on(xs, b[0])) ways.push([a, [b[0], a[1]], b]);
  if (on(xs, a[0]) && on(xs, b[0])) for (const z of zs) ways.push([a, [a[0], z], [b[0], z], b]);
  if (on(zs, a[1]) && on(zs, b[1])) for (const x of xs) ways.push([a, [x, a[1]], [x, b[1]], b]);
  return ways.sort((p, q) => long(p) - long(q))[0];
}
/** A point some metres along a way. */
export function along(way: Spot[], far: number): Spot {
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]], n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (n >= far && n > 0) return [a[0] + ((b[0] - a[0]) * far) / n, a[1] + ((b[1] - a[1]) * far) / n];
    far -= n;
  }
  return way[way.length - 1];
}
