import { cleanCourse, type Course } from './course';

/** The whole course travels in the link, after the #, so it never reaches a server. */
export const MARK = '#course=';
const LONGEST = 4000;
const tens = (v: number) => Math.round(v * 10);

/** Any plain value as text that is safe in a link. */
export function packText(v: unknown): string {
  let b = ''; for (const x of new TextEncoder().encode(JSON.stringify(v))) b += String.fromCharCode(x);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** The value in a link, or in the text after the mark. Null when it is broken or too long. Nothing in it is checked yet. */
export function unpackText(text: string, mark: string): unknown {
  const i = text.indexOf(mark), s = (i < 0 ? text : text.slice(i + mark.length)).trim();
  if (!s || s.length > LONGEST || !/^[\w-]+$/.test(s)) return null;
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch { return null; }
}

export const courseText = (c: Course) => packText([1, c.map, c.name, c.drone ?? '', c.gates.map((g) => [...g.at.map(tens), g.heading, tens(g.w), tens(g.h), g.ghost ? 1 : 0])]);
export const courseLink = (c: Course, page: string) => page.split('#')[0].split('?')[0] + MARK + courseText(c);

/** Read a course from a link or from the text after the mark. Anybody can write anything in a link, so nothing in it is trusted. */
export function courseFrom(text: string): Course | null {
  const v = unpackText(text, MARK);
  if (!Array.isArray(v) || v.length !== 5 || v[0] !== 1 || !Array.isArray(v[4]) || v[4].length > 30) return null;
  const gates = v[4].map((g: unknown) => (Array.isArray(g) && g.length === 7 && g.every((n) => typeof n === 'number') ? { at: [g[0] / 10, g[1] / 10, g[2] / 10], heading: g[3], w: g[4] / 10, h: g[5] / 10, ghost: g[6] === 1 } : null));
  return cleanCourse({ map: v[1], name: v[2], drone: v[3], gates });
}
