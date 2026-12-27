/**
 * Finds the text of another language for an English line. The game makes all its text in English, and only the places that
 * show text ask here. So the rules of a mission, and everything that reads the English lines, never see a translation.
 *
 * A key is the English line as it stands in the source. A line with holes, `Found ${a} of ${b}`, has the key
 * 'Found {1} of {2}', and its translation may use the holes in any order. What was in a hole is translated too.
 *   {1:left=x,right=y}  other words for this place only
 *   {1~} {1.}           pass on to a control word in the hole that the push is gentle, or small
 * Control words such as {t+} stay in the text for `speak`. In a translation {t+~} means gently and {t+.} a little,
 * because these words stand in another place in other languages.
 */
export type Texts = Record<string, string>;

interface Form { re: RegExp; must: string; holes: number[]; /** The fixed text round the holes. */ round: string[]; to: string }
const HOLE = /\{(\d+)\}/g;
/** Nothing to translate: numbers, signs, control words, units. */
const PLAIN = /^(?:\{[a-zA-Z]+[+-]?[~.]?\}|[^A-Za-z]|\b(?:[A-Z]|m|s|x|V|km\/h|m\/s|FPV|DGCA|GPS|VPN|UIN|R1\.[A-Z]+\.\d+)\b)*$/;
const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** A hole never holds the end of one sentence and the start of another: "3" and not "Lap done. 3" in "{1} days". Whole sentences may stand alone in one. */
const whole = (raw: string, before: string, after: string) => !/[.!?] \S/.test(raw.trim()) || ((!before || /[.!?:] ?$/.test(before)) && (!after || /[.!?]\s*$/.test(raw)));

export class Book {
  private readonly exact = new Map<string, string>();
  private readonly small = new Map<string, string>();
  private readonly forms: Form[] = [];
  private readonly made = new Map<string, string>();
  /** What came out of here. It may be handed in again, whole or as a part of a line, and must stay as it is. */
  private readonly done = new Set<string>();
  private readonly shapes = new Map<string, Form | null>();
  /** Lines that were shown in English because nothing was found. The tests read it. */
  readonly missing = new Set<string>();

  constructor(texts: Texts) {
    for (const [en, to] of Object.entries(texts)) {
      if (!/\{\d+\}/.test(en)) { this.exact.set(en, to); this.small.set(en.toLowerCase(), to); continue; }
      const parts = en.split(HOLE), holes: number[] = [];
      const re = parts.map((p, i) => { if (i % 2 === 0) return quote(p); holes.push(Number(p)); return '(.*?)'; }).join('');
      this.forms.push({ re: new RegExp(`^${re}$`, 's'), must: parts.filter((_, i) => i % 2 === 0).sort((a, b) => b.length - a.length)[0], holes, round: parts.filter((_, i) => i % 2 === 0), to });
    }
    // The form that says most comes first: "Lap: {1}" before "{1}: {2}".
    const said = (f: Form) => f.re.source.replaceAll('(.*?)', '').length;
    this.forms.sort((a, b) => said(b) - said(a));
  }

  say(text: string): string {
    if (this.done.has(text)) return text;
    const old = this.made.get(text); if (old !== undefined) return old;
    const core = text.trim(); let out = text;
    if (core && (this.exact.has(core) || !PLAIN.test(core))) {
      const found = this.find(core, 0) ?? this.byForm(core, 0, true);
      if (found === null) this.miss(core); else out = text.replace(core, () => found);
    }
    // Lines with numbers change all the time.
    if (this.made.size > 3000) this.made.clear();
    this.made.set(text, out); if (out !== text) this.keep(out); return out;
  }
  /** A finished line, also one that `speak` has made. */
  keep(text: string) { if (this.done.size > 3000) this.done.clear(); this.done.add(text); }

  /** A line in other letters was translated before it came here. */
  private miss(s: string) { if (!/[^\p{Script=Latin}\P{L}]/u.test(s)) this.missing.add(s); }

  /** Every word of it known, or null. */
  private find(s: string, deep: number): string | null {
    const same = this.exact.get(s) ?? this.small.get(s.toLowerCase()); if (same !== undefined) return same;
    if (PLAIN.test(s) || this.done.has(s)) return s;
    if (deep > 4) return null;
    return this.byForm(s, deep, false) ?? this.split(s, deep, /\s{2,}/g) ?? this.split(s, deep, /(?<=[.!?:]) (?=\S)/g) ?? this.split(s, deep, / \+ |, /g) ?? this.stop(s, deep) ?? this.sign(s, deep);
  }

  /** `loose`: a hole may hold a name that nobody can translate. */
  private byForm(s: string, deep: number, loose: boolean): string | null {
    // Lines in flight differ only in their numbers, so remember which form a line had.
    const shape = `${loose}${s.replace(/\d+/g, '0')}`, known = this.shapes.get(shape); if (known === null) return null;
    if (this.shapes.size > 3000) this.shapes.clear();
    forms: for (const f of known ? [known] : this.forms) {
      if (!s.includes(f.must)) continue;
      const m = f.re.exec(s); if (!m) continue;
      const got: Record<number, [string, string]> = {};
      for (const [i, hole] of f.holes.entries()) {
        const raw = m[i + 1], core = raw.trim(); if (!this.exact.has(core) && !whole(raw, f.round[i], f.round[i + 1])) continue forms;
        let to: string | null = core;
        if (core && !PLAIN.test(core)) { to = this.find(core, deep + 1); if (to === null) { if (!loose) continue forms; to = this.byForm(core, deep + 1, true) ?? core; this.miss(core); } }
        got[hole] = [core, raw.replace(core, () => to!)];
      }
      this.shapes.set(shape, f);
      return f.to.replace(/\{(\d+)([~.])?(?::([^}]*))?\}/g, (_, n: string, how: string | undefined, other: string | undefined) => {
        const [raw, to] = got[Number(n)] ?? ['', ''];
        const own = other?.split(',').map((o) => o.split('=')).find(([k]) => k === raw)?.[1];
        const w = own ?? to; return how ? w.replace(/\{([a-zA-Z]+[+-]?)\}/g, `{$1${how}}`) : w;
      });
    }
    this.shapes.set(shape, null); return null;
  }

  /** A star or a tick in front of the words. */
  private sign(s: string, deep: number): string | null {
    const m = /^([★☆✓•…]\s*)(.+)$/s.exec(s), to = m && this.find(m[2], deep + 1); return m && to !== null ? m[1] + to : null;
  }
  /** The words are known, but not with the full stop behind them. */
  private stop(s: string, deep: number): string | null {
    const to = s.endsWith('.') ? this.find(s.slice(0, -1), deep + 1) : null; return to === null ? null : to + (this.exact.get('.') ?? '.');
  }

  private split(s: string, deep: number, at: RegExp): string | null {
    const gaps = [...s.matchAll(at)]; if (!gaps.length || gaps.length > 12) return null;
    // The longest known beginning first, then the rest in the same way.
    for (const g of gaps.reverse()) {
      const a = this.find(s.slice(0, g.index), deep + 1); if (a === null) continue;
      const b = this.find(s.slice(g.index + g[0].length), deep + 1); if (b !== null) return a + g[0] + b;
    }
    return null;
  }
}
