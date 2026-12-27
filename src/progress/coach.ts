import type { Cause } from '../race/replay';
import type { FlightMode } from '../sim/drone';
import type { LessonRunner } from '../lessons/runner';

/** Small counts of what goes wrong, kept in the save. */
export interface Habits {
  /** How often, with old flights counting less and less. */
  n: Partial<Record<Skill, number>>;
  /** The count needed before it is mentioned again, after somebody said no. */
  need: Partial<Record<Skill, number>>;
  /** Missions without any suggestion after somebody said no. */
  quiet: number;
  /** The one already shown after a mission. It is not shown there twice. */
  told: string;
}
export type Skill = 'descent' | 'height' | 'landing' | 'side' | 'stop' | 'low' | 'gates' | 'acrogates' | 'tilt' | 'flip' | 'battery';
export interface Advice { skill: Skill; lesson: string; why: string }
export const noHabits = (): Habits => ({ n: {}, need: {}, quiet: 0, told: '' });

/** One lesson for each weak skill, and the reason in one sentence. */
export const SKILLS: Record<Skill, { lesson: string; why: string }> = {
  descent: { lesson: 'ladder', why: 'You often come down too fast.' },
  height: { lesson: 'ladder', why: 'You often drift away from the right height.' },
  landing: { lesson: 'spot', why: 'You often miss the pad or slide when you land.' },
  side: { lesson: 'slide', why: 'You often slide into things beside or behind you.' },
  stop: { lesson: 'forward', why: 'You often fly into things in front of you.' },
  low: { lesson: 'square', why: 'You often touch the ground at speed.' },
  gates: { lesson: 'turns', why: 'You often miss rings and gates.' },
  acrogates: { lesson: 'acroturns', why: 'You often miss gates in acro.' },
  tilt: { lesson: 'acrohover', why: 'You often lean too far in acro.' },
  flip: { lesson: 'recovery', why: 'You often hit the ground upside down.' },
  battery: { lesson: 'lowbattery', why: 'Your battery often runs empty.' },
};
const OF: Partial<Record<Cause, Skill>> = { sink: 'descent', cut: 'descent', flipped: 'flip', upside: 'flip', lean: 'tilt', tilt: 'tilt', fast: 'low', hill: 'low', front: 'stop', side: 'side', clip: 'side', back: 'side', above: 'height' };
/** Seen this often, it is a pattern. One flight can add two at most, so one bad flight never makes one. */
const CLEAR = 3, MOST = 2, FADE = 0.8, MAX = 24;

/** Counts what goes wrong in one flight. */
export class Watcher {
  private readonly seen: Partial<Record<Skill, number>> = {};
  private index = -1; private down = true; private wait = 0; private steady = false; private errors = 0;
  constructor(private readonly h: Habits) {}
  private count(s: Skill) { const k = this.seen[s] ?? 0; if (k >= MOST) return; this.seen[s] = k + 1; this.h.n[s] = Math.min(MAX, (this.h.n[s] ?? 0) + 1); }
  crash(c: Cause, mode: FlightMode) { const s = OF[c]; if (s && !((s === 'tilt' || s === 'flip') && mode === 'angle')) this.count(s); }
  missed(mode: FlightMode) { this.count(mode === 'acro' ? 'acrogates' : 'gates'); }
  empty() { this.count('battery'); }

  /** After every physics step of a mission. */
  see(r: LessonRunner, dt: number) {
    const d = r.drone, s = r.step;
    if (r.index !== this.index) { this.index = r.index; this.down = true; this.steady = false; }
    if (d.crashed || d.freeze > 0) { this.down = true; this.steady = false; return; }
    if (d.onGround && !this.down && (s.kind === 'land' || s.kind === 'charge') && (Math.hypot(d.pos.x - s.at[0], d.pos.z - s.at[1]) > s.r || Math.hypot(d.vel.x, d.vel.z) > 1.5)) this.count('landing');
    this.down = d.onGround;
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.1;
    // Only a height that was right and then lost counts, not the climb to it.
    if (s.kind !== 'hover' && s.kind !== 'cover' && s.kind !== 'search' && s.kind !== 'orbit') return;
    const off = d.onGround || Math.abs(d.pos.y - (s.kind === 'cover' || s.kind === 'search' ? s.y : s.at[1])) > s.tall;
    if (this.steady && off && ++this.errors % 2 === 0) this.count('height');
    this.steady = !off;
  }

  /** A mission was finished: what did not go wrong this time fades, and the lesson for a skill clears it. */
  done(lesson: string) {
    const { n, need } = this.h;
    for (const s of Object.keys(n) as Skill[]) {
      if (SKILLS[s]?.lesson === lesson) { delete n[s]; delete need[s]; continue; }
      if (!this.seen[s]) n[s] = Math.round(n[s]! * FADE * 100) / 100;
      if (n[s]! < 0.3) delete n[s];
    }
    this.h.quiet = Math.max(0, this.h.quiet - 1);
  }
}

/** The one thing worth practising now, or null. Never the lesson that was just flown. */
export function advice(h: Habits, flown = ''): Advice | null {
  if (h.quiet > 0) return null;
  const s = (Object.keys(h.n) as Skill[]).filter((k) => SKILLS[k] && SKILLS[k].lesson !== flown && h.n[k]! >= (h.need[k] ?? CLEAR)).sort((a, b) => h.n[b]! - h.n[a]!)[0];
  return s ? { skill: s, ...SKILLS[s] } : null;
}
/** "Not now": this one needs twice as much before it comes back, and there is nothing at all for three missions. */
export function dismiss(h: Habits, s: Skill) { h.need[s] = Math.min(MAX, Math.max(CLEAR, h.n[s] ?? 0) * 2); h.quiet = 3; }
