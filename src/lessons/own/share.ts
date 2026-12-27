import { packText, unpackText } from '../../race/share';
import { cleanMission, KINDS, type Mission } from './mission';

/** The whole mission travels in the link, after the #, so it never reaches a server. */
export const MISSION = '#mission=';
const tens = (v: number) => Math.round(v * 10);

export const missionText = (m: Mission) => packText([1, m.map, m.name, m.par, m.tasks.map((t) => [KINDS.indexOf(t.kind), ...t.at.map(tens), ...(t.kind === 'parcel' ? t.to : t.at).map(tens), t.turn, tens(t.size), t.n])]);
export const missionLink = (m: Mission, page: string) => page.split('#')[0].split('?')[0] + MISSION + missionText(m);

/** Read a mission from a link or from the text after the mark. Anybody can write anything in a link, so nothing in it is trusted. */
export function missionFrom(text: string): Mission | null {
  const v = unpackText(text, MISSION);
  if (!Array.isArray(v) || v.length !== 5 || v[0] !== 1 || !Array.isArray(v[4]) || v[4].length > 40) return null;
  const tasks = v[4].map((t: unknown) => (Array.isArray(t) && t.length === 10 && t.every((n) => typeof n === 'number' && Number.isInteger(n)) ? { kind: KINDS[t[0]], at: [t[1] / 10, t[2] / 10, t[3] / 10], to: [t[4] / 10, t[5] / 10, t[6] / 10], turn: t[7], size: t[8] / 10, n: t[9] } : null));
  return cleanMission({ map: v[1], name: v[2], par: v[3], tasks });
}
