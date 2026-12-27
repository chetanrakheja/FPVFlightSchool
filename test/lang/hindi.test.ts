import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Book } from '../../src/lang/book';
import hi from '../../src/lang/hi';
import { lang, missing, setLang, t } from '../../src/lang';
import { CONTRACTS, terms } from '../../src/career/contracts';
import { begin, finish, LEVELS } from '../../src/career/rules';
import { canChoose } from '../../src/lessons/acro';
import { ACTIVITIES, ACTIVITY_MODULES } from '../../src/lessons/activities';
import { LESSONS, MODULES } from '../../src/lessons/curriculum';
import { LessonRunner } from '../../src/lessons/runner';
import type { Lesson } from '../../src/lessons/types';
import { speak, type Hands } from '../../src/lessons/words';
import { FIRST_WORDS } from './days';
import { TRICKS } from '../../src/race/tricks';
import { Drone, DRONES, STEP } from '../../src/sim/drone';
import { getMap, MAP_IDS } from '../../src/sim/maps';
import { seeded } from '../../src/sim/world';
import { LATER, NOT_TEXT } from './not-text';
import { scan, scanAll } from './scan';

const texts: Record<string, string> = hi;
const tokens = (s: string) => [...s.matchAll(/\{([a-zA-Z]+[+-]?)[~.]?\}/g)].map((m) => m[1].toLowerCase()).sort();
const holes = (s: string) => new Set([...s.matchAll(/\{(\d+)/g)].map((m) => m[1]));
beforeAll(() => setLang('hi'));

describe('the list of what is not translated', () => {
  it('is empty: every text in the source has its Hindi', () => {
    const left = scanAll().filter((f) => !(f.text in texts) && !NOT_TEXT.some((n) => (typeof n === 'string' ? n === f.text : n.test(f.text))));
    const line = (f: (typeof left)[number]) => `${f.file}:${f.line}\t${f.text}`, later = left.filter((f) => LATER.some((d) => f.file.startsWith(d)));
    if (later.length) console.log(`No Hindi yet (${later.length}):\n${later.map(line).join('\n')}`);
    expect(left.filter((f) => !later.includes(f)).map(line), 'Texts without Hindi. See docs/languages.md.').toEqual([]);
  });
  it('would show a new text', () => {
    const found = scan('a.ts', "const a = h('p', { class: 'small muted' }, 'A new line.'), b = `Pay ${n} rupees${x ? ' now, please' : ''}`; if (k === 'Not me') go();").map((f) => f.text);
    expect(found).toEqual(['A new line.', 'Pay {1} rupees{2}', 'now, please']);
  });
});

describe('each line', () => {
  const all = Object.entries(texts);
  it('keeps every control word of the English line', () => { expect(all.filter(([en, to]) => tokens(en).join() !== tokens(to).join())).toEqual([]); });
  it('keeps the bold marks', () => { expect(all.filter(([en, to]) => en.split('**').length !== to.split('**').length)).toEqual([]); });
  it('keeps every hole, and invents none', () => {
    // "has" and "have" are one word in Hindi.
    const known = ['{1} {2} an older version, without tag. Reload the page there, or choose something else.'];
    expect(all.filter(([en, to]) => [...holes(en)].sort().join() !== [...holes(to)].sort().join()).map(([en]) => en)).toEqual(known);
  });
  it('is Hindi, and not empty', () => { expect(all.filter(([, to]) => !to.trim())).toEqual([]); expect(all.filter(([en, to]) => en.replace(/\{[^}]*\}\W*/g, '').split(' ').length > 3 && !/\p{Script=Devanagari}/u.test(to)).map(([en]) => en)).toEqual([]); });
});

describe('what the game says while it runs', () => {
  const HANDS: Hands[] = (['keyboard', 'touch', 'controller'] as const).flatMap((source) => ([1, 2] as const).flatMap((mode) => (['dial', 'pair', 'step'] as const).map((tilt, i) => ({ source, mode, radio: source === 'controller' && i < 2, armSwitch: i === 0, releaseSwitch: i !== 1, tilt }))));
  /** Words that stay as they are printed on keys and products. */
  const KEEP = /\b(Space|Shift|Cross|Circle|[A-Z]|FPV|DGCA|GPS|Digital|Sky|Drone|Rules|Survey|of|India|Forest|SVAMITVA|km|kg|m|s|h|g|V|Rs|Behind|x|GO|R1\.S\.T|Free|flight)\b/g;
  const clean = (s: string) => !/[{}]/.test(s) && !/[A-Za-z]{2}/.test(s.replace(KEEP, ''));
  const said = (l: Lesson) => [l.title, l.goal, ...l.brief, ...(l.watch ?? []), ...l.steps.flatMap((s) => [s.text, s.tip ?? '', s.alarm ?? '', s.trouble?.say ?? '', ...Object.values(s.tipIn ?? {}), ...(s.kind === 'quiz' ? [...s.options, s.why] : []), ...(s.kind === 'inspect' ? s.parts.map((p) => p.name) : []), ...(s.kind === 'hover' && s.look ? [s.look.name] : []), ...(s.kind === 'search' ? [s.one] : [])])];

  it('every lesson and job, for every kind of controls', () => {
    const bad: string[] = [];
    for (const m of [...MODULES, ...ACTIVITY_MODULES]) for (const line of [m.title, m.about, ...m.lessons.flatMap(said)]) for (const w of HANDS) { const to = speak(line, w); if (!clean(to)) bad.push(to); }
    expect([...new Set(bad)]).toEqual([]);
  });
  it('maps, drones, tricks and names of the day', () => {
    for (const id of MAP_IDS) { t(getMap(id).name); t(getMap(id).blurb); } for (const d of Object.values(DRONES)) { t(d.name); t(d.note); } for (const k of TRICKS) t(k.name);
    for (const d of FIRST_WORDS) t(d); expect(missing()).toEqual([]);
  });
  it('the career: every customer, what they ask for, and every receipt', () => {
    const bad: string[] = [], hear = (line: string) => { const to = t(line); if (!clean(to)) bad.push(`${line} => ${to}`); };
    for (const c of CONTRACTS) {
      const s = begin(3), ask = terms(c); [c.who, c.why, `${c.who}: `, `Fly for: ${c.who}`, `Your customer: ${c.who}. Take your time.`, `Your customer wants: ${ask.join('. ')}.`, `${c.who}: “Not what we agreed.” `].forEach((l) => l !== 'Your customer wants: .' && hear(l));
      const r = finish(s, c, { time: 500, crashes: 1, restarts: 0 }); [...ask, ...r.missed.map((m) => `${m} `), ...r.rows.map(([a]) => a)].forEach(hear);
    }
    for (const l of LEVELS) hear(l.name);
    for (const id of ['trainer', 'racer', 'tiny whoop', 'camera drone', 'heavy lifter', 'big battery']) for (const l of ['You need the #', 'You need the #.', 'Repair the # first.', 'You bought the #.', 'Buy the #', 'The # needs a repair.', 'Better customers will also ask for: #, racer.']) hear(l.replace('#', id));
    for (const l of ['−Rs 40', 'Buy for Rs 14,000', 'Rs 6,200, reputation 50', 'It costs Rs 14,000, and you have Rs 6,200. Choose another contract for now.']) hear(l);
    expect(bad).toEqual([]); expect(t('−Rs 40')).toBe('−Rs 40'); expect(t('Your customer wants: Under 90 seconds. No crash or restart.')).toBe('आपके ग्राहक की शर्तें: 90 सेकंड से कम। कोई क्रैश या दोबारा शुरुआत नहीं।');
  });
  // A pilot who is thrown to random places hears nearly every coaching line there is.
  it('coaching from everywhere, in self-level and acro', () => {
    const lines = new Map<string, string>(), r = seeded(7);
    for (const l of [...LESSONS, ...ACTIVITIES]) for (const mode of canChoose(l) ? [l.mode, 'acro' as const] : [l.mode]) {
      const drone = new Drone(), run = new LessonRunner(l, drone); drone.mode = mode;
      const hear = () => { for (const s of [run.coach, run.notice, run.status, run.job?.guide?.label ?? '']) if (s) lines.set(s.replace(/\d+/g, '7'), s); };
      for (let i = 0; i < l.steps.length; i++) {
        for (let k = 0; k < 24 && !run.done; k++) {
          const s = run.step, g = run.job?.guide?.at, at = g ?? ('at' in s && s.at.length === 3 ? s.at : 'at' in s ? [s.at[0], 2, s.at[1]] : s.kind === 'gates' ? s.gates[run.gateIndex]?.at : undefined) ?? [0, 3, 0], wide = k % 3 ? 3 : 14;
          drone.spawn({ at: [at[0] + (r() - 0.5) * wide, Math.max(0.3, at[1] + (r() - 0.5) * wide * 0.6), at[2] + (r() - 0.5) * wide], heading: r() * 360, air: k % 8 > 0 }, run.world); drone.freeze = 0; drone.mode = mode;
          if (k % 2) drone.vel.set((r() - 0.5) * 9, (r() - 0.5) * 3, (r() - 0.5) * 9);
          run.update(STEP, { roll: r() * 2 - 1, pitch: r() * 2 - 1, yaw: r() * 2 - 1, throttle: r() }); hear();
        }
        if (run.done) break; run.index = Math.min(run.index + 1, l.steps.length - 1); (run as unknown as { enter(): void }).enter();
      }
    }
    expect(lines.size).toBeGreaterThan(300);
    expect([...lines.values()].filter((s) => !clean(speak(s, HANDS[0]))).map((s) => `${s} => ${speak(s, HANDS[0])}`)).toEqual([]);
  }, 60000);
});

describe('how a line is found', () => {
  const b = new Book({ '.': '।', 'Lap': 'लैप', 'Found {1} of {2}': '{2} में से {1}', 'The {1} is {2}.': '{2} है {1}।', ring: 'रिंग', 'to the left': 'बाईं ओर', '{1} days in a row!': 'लगातार {1} दिन!', 'Turn {1}': '{1:left=बाएँ} घूमें', left: 'बाईं ओर', 'Push. {1} gently.': 'धक्का। {1~}।' });
  it('puts the pieces where the other language wants them', () => {
    expect(b.say('Found 2 of 5')).toBe('5 में से 2'); expect(b.say('The ring is to the left.')).toBe('बाईं ओर है रिंग।'); expect(b.say('RING  8 m')).toBe('रिंग  8 m');
    expect(b.say('Turn left')).toBe('बाएँ घूमें'); expect(b.say('Push. {T-} gently.')).toBe('धक्का। {T-~}।');
  });
  it('never puts two sentences into one hole', () => { expect(b.say('Lap. 3 days in a row!')).toBe('लैप। लगातार 3 दिन!'); });
  it('shows English when there is no translation, and remembers it', () => { expect(b.say('Nobody wrote this.')).toBe('Nobody wrote this.'); expect([...b.missing]).toEqual(['Nobody wrote this.']); expect(b.say('')).toBe(''); });
  it('leaves the name of a friend alone', () => { expect(b.say('The Asha is to the left.')).toBe('बाईं ओर है Asha।'); });
});

describe('the rules never see a translation', () => {
  it('only the places that show text ask for one', () => {
    const files = ['lessons', 'sim', 'race', 'progress', 'friends', 'modes', 'input'].flatMap((d) => (readdirSync(`src/${d}`, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));
    expect(files.filter((f) => /from '[./]*\/lang'/.test(readFileSync(`src/${f}`, 'utf8')))).toEqual(['lessons/words.ts', 'modes/career-page.ts', 'modes/draw.ts']);
  });
  it('and going back to English gives the English line', async () => {
    const h: Hands = { source: 'keyboard', radio: false, mode: 2, armSwitch: false };
    expect(speak('{T+} gently.', h)).toBe('W कुछ बार हल्के से दबाएँ।'); await setLang('en'); expect(lang()).toBe('en'); expect(speak('{T+} gently.', h)).toBe('Tap W a few times.'); expect(t('Lessons')).toBe('Lessons'); await setLang('hi');
  });
});
