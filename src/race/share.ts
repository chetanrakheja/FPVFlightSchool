import { cleanCourse, type Course } from './course';

/** The whole course travels in the link, after the #, so it never reaches a server. */
export const MARK = '#course=';
const LONGEST = 4000;
const tens = (v: number) => Math.round(v * 10);

export function courseText(c: Course): string {
  const s = JSON.stringify([1, c.map, c.name, c.drone ?? '', c.gates.map((g) => [...g.at.map(tens), g.heading, tens(g.w), tens(g.h), g.ghost ? 1 : 0])]);
  let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const courseLink = (c: Course, page: string) => page.split('#')[0].split('?')[0] + MARK + courseText(c);

/** Read a course from a link or from the text after the mark. Anybody can write anything in a link, so nothing in it is trusted. */
export function courseFrom(text: string): Course | null {
  const i = text.indexOf(MARK), s = (i < 0 ? text : text.slice(i + MARK.length)).trim();
  if (!s || s.length > LONGEST || !/^[\w-]+$/.test(s)) return null;
  try {
    const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
    if (!Array.isArray(v) || v.length !== 5 || v[0] !== 1 || !Array.isArray(v[4]) || v[4].length > 30) return null;
    const gates = v[4].map((g: unknown) => (Array.isArray(g) && g.length === 7 && g.every((n) => typeof n === 'number') ? { at: [g[0] / 10, g[1] / 10, g[2] / 10], heading: g[3], w: g[4] / 10, h: g[5] / 10, ghost: g[6] === 1 } : null));
    return cleanCourse({ map: v[1], name: v[2], drone: v[3], gates });
  } catch { return null; }
}
