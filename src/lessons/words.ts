import { done, lang, t as tr } from '../lang';

/** What the pilot is holding. Lesson text uses tokens like {y+} so it can name the real stick, key or button. */
export interface Hands { source: 'controller' | 'keyboard' | 'touch'; radio: boolean; mode: 1 | 2; armSwitch: boolean; releaseSwitch?: boolean; /** What tilts the camera of a camera drone. */ tilt?: 'dial' | 'pair' | 'step' }

const KEYS: Record<string, string> = { 't+': 'hold W', 't-': 'hold S', 'y+': 'hold D', 'y-': 'hold A', 'p+': 'hold the Up arrow', 'p-': 'hold the Down arrow', 'r+': 'hold the Right arrow', 'r-': 'hold the Left arrow' };

function phrase(token: string, h: Hands): string {
  const [axis, sign] = [token[0], token[1]];
  if (token === 'arm') {
    if (h.source === 'keyboard') return 'press Space to start the motors';
    if (h.source === 'touch') return 'tap Start motors';
    if (!h.radio) return 'press the A or Cross button to start the motors';
    const down = h.mode === 2 ? 'left stick' : 'right stick';
    return h.armSwitch ? `hold the ${down} fully down, then flip your arm switch on` : h.mode === 2 ? 'hold the left stick down and to the right for one second' : 'hold the right stick down and the left stick right for one second';
  }
  if (token === 'disarm') {
    if (h.source === 'keyboard') return 'press Space to stop the motors';
    if (h.source === 'touch') return 'tap Stop';
    if (!h.radio) return 'press A or Cross to stop the motors';
    return h.armSwitch ? 'flip your arm switch off' : h.mode === 2 ? 'hold the left stick down and to the left for one second' : 'hold the right stick down and the left stick left for one second';
  }
  if (token === 'release') {
    if (h.source === 'keyboard') return 'press E to let go';
    if (h.source === 'touch') return 'tap Let go';
    if (!h.releaseSwitch) return 'hold steady, and it lets go by itself';
    return h.radio ? 'use your release switch' : 'press B or Circle to let go';
  }
  if (token === 'replay') {
    if (h.source === 'keyboard') return 'press V to watch it';
    return h.source === 'touch' ? 'tap to watch it' : 'let go of the right stick, then hold it to the right to watch it';
  }
  if (axis === 'c') {
    const way = sign === '+' ? 'up' : 'down';
    if (h.source === 'touch') return `hold the Camera ${way} button`;
    if (h.source === 'keyboard' || !h.tilt) return `hold ${sign === '+' ? 'Q' : 'Z'} on the keyboard`;
    return h.tilt === 'pair' ? `hold ${way} on the direction pad` : h.tilt === 'dial' ? `turn the camera ${way} with your knob or switch` : 'press your camera button';
  }
  if (h.source === 'keyboard') return KEYS[token];
  const left = axis === 'y' || (axis === 't') === (h.mode === 2) && axis !== 'r';
  const dir = axis === 'y' || axis === 'r' ? (sign === '+' ? 'right' : 'left') : sign === '+' ? 'up' : 'down';
  return `push the ${left ? 'left' : 'right'} stick ${dir}`;
}

/** The same control word in another language. {t+~} is a gentle push and {t+.} a small one, see lang/book.ts. */
function phraseIn(token: string, how: string, h: Hands) {
  const w = phrase(token[0].toLowerCase() + token.slice(1), h); if (!how) return tr(w);
  return tr(how === '.' ? `${w} a little` : h.source === 'keyboard' ? `${w.replace(/^hold/, 'tap')} a few times` : `${w} gently`);
}

/** Replace {t+} {y-} {arm} ... with words for these hands. A capital first letter, {T+}, starts a sentence. */
export function speak(text: string, h: Hands) {
  const other = lang() === 'en' ? text : tr(text);
  // A line without a translation is spoken in English as a whole. One that is only a control word is the same in both.
  if (other !== text || lang() !== 'en' && !/[A-Za-z]/.test(text.replace(/\{[^}]*\}/g, ''))) return done(other.replace(/\{([a-zA-Z]+[+-]?)([~.]?)\}/g, (_, t: string, how: string) => phraseIn(t, how, h)));
  return text.replace(/\{([a-zA-Z]+[+-]?)\}( slowly| gently)?/g, (_, t: string, how = '') => {
  // A key is down or up. Several short taps are the gentle way.
  const w = phrase(t[0].toLowerCase() + t.slice(1), h), s = how && h.source === 'keyboard' ? `${w.replace(/^hold/, 'tap')} a few times` : w + how;
  return t[0] === t[0].toUpperCase() ? s[0].toUpperCase() + s.slice(1) : s;
});
}
