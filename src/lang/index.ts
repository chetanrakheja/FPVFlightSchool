import { Book, type Texts } from './book';

/** To add a language: its folder with an index.ts, and one line here. See docs/languages.md. */
export const LANGS = { en: 'English', hi: 'हिन्दी' } as const;
export type Lang = keyof typeof LANGS;
const FILES: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Texts }>> = { hi: () => import('./hi') };

let book: Book | null = null, now: Lang = 'en';
export const lang = () => now;
/** This English line in the language of the player. English when there is no translation. */
export const t = (text: string) => (book ? book.say(text) : text);
/** A line that is finished in the language of the player, so that `t` leaves it alone. */
export const done = (text: string) => { book?.keep(text); return text; };
/** Lines that were asked for and not found, for the tests. */
export const missing = () => [...(book?.missing ?? [])];

/** Texts come in a file of their own, so that nobody loads a language they do not read. False when that file cannot be had. */
export async function setLang(l: Lang): Promise<boolean> {
  try { book = l === 'en' ? null : new Book((await FILES[l]()).default); } catch { return false; }
  now = l; return true;
}
export const langOf = (s: unknown): Lang => (typeof s === 'string' && Object.hasOwn(LANGS, s) ? (s as Lang) : 'en');
