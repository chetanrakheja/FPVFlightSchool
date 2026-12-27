/** Strings in the source that look like English but that no player reads as text: for the browser, or painted on a wall in the world. */
export const NOT_TEXT: (string | RegExp)[] = [
  /^\(?(pointer|display-mode|prefers-reduced-motion): /, /sans-serif$|monospace$/, /void main\(/, /^\s*(#ifdef|uniform|vec[234]|float|#include|outgoingLight|varying) /, /^(Key|Arrow)[A-Z][a-z]*$/, 'Shift', 'YXZ', 'NFC', 'take over', /^plan (side|big)$/, /^note \{1\}$/, /^\{1\}px/,
  // Connection data between browsers, and names of channel orders as radios print them.
  /^[a-z]=/, /^candidate:/, /^srflx /, /^FPV-/, /^[AT]?AET?R$|^TAER$/,
  // Signs in the world.
  'SKY JUNCTION', /^CRICKET /, /^OVERS /,
  // Names of models, as their maker wrote them, and the name of a licence.
  /^Mumbai /, 'CC BY 4.0',
  // The same in every language.
  /^REC /, '{1} a few times',
];
/**
 * Files whose texts may still wait for their Hindi: their list is printed, and the test stays green. Paths inside src.
 * Empty when everything is translated.
 */
export const LATER: string[] = [];
