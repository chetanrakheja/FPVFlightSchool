import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';

/** A piece of English in the source that a player can read. */
export interface Found { text: string; file: string; line: number }

interface Node { type: string; start: number; [k: string]: unknown }
const isNode = (x: unknown): x is Node => !!x && typeof x === 'object' && typeof (x as Node).type === 'string';

/** Attributes, fields and calls whose strings are for the computer and not for the player. */
const FIELDS = new Set(['class', 'style', 'src', 'href', 'type', 'id', 'role', 'loading', 'kind', 'autocomplete', 'inputmode', 'color', 'map', 'drone', 'navigationUI', 'look', 'after', 'mark']);
const CALLS = new Set(['querySelector', 'querySelectorAll', 'getElementById', 'closest', 'addEventListener', 'removeEventListener', 'createElement', 'getContext', 'startsWith', 'endsWith', 'includes', 'split', 'join', 'indexOf', 'replace', 'replaceAll', 'add', 'remove', 'toggle', 'has', 'get', 'matchMedia', 'setProperty', 'setAttribute', 'removeAttribute', 'Error', 'dispatchEvent', 'postMessage', 'encode', 'mesh']);
const COMPARE = new Set(['==', '===', '!=', '!==', 'in']);

/** `a ${x} b` and 'a ' + x + ' b' are both written "a {1} b": the holes are numbered from the left. */
function pattern(n: Node): string | null {
  let hole = 0;
  if (n.type === 'TemplateLiteral') return (n.quasis as Node[]).map((q, i) => (i ? `{${++hole}}` : '') + (q.value as { cooked: string }).cooked).join('');
  const flat = (x: Node): Node[] => (x.type === 'BinaryExpression' && x.operator === '+' ? [...flat(x.left as Node), ...flat(x.right as Node)] : [x]);
  const all = flat(n); if (!all.some((x) => x.type === 'Literal' && typeof x.value === 'string')) return null;
  return all.map((x) => (x.type === 'Literal' ? String(x.value) : `{${++hole}}`)).join('');
}
/** Prose: two words, or a word that starts with a capital letter. Single small words are in EXTRA below, or in the game as names. */
const prose = (s: string) => { const t = s.replace(/\{\d+\}/g, ''); return /[A-Za-z]{2}/.test(t) && (/[A-Za-z][^ ]* +[^ ]*[A-Za-z]/.test(s.replace(/\{\d+\}/g, 'x')) || /^\W*[A-Z][a-z]/.test(t) || /^[A-Z]{3,}/.test(t)); };

export function scan(file: string, code: string): Found[] {
  const out: Found[] = [], seen = new Set<Node>();
  const put = (n: Node, s: string) => { const text = s.trim(); if (prose(text)) out.push({ text, file, line: code.slice(0, n.start).split('\n').length }); };
  const visit = (n: Node) => {
    if (seen.has(n) || n.type.startsWith('TS') && !['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression'].includes(n.type)) return;
    seen.add(n);
    if (/^(Import|Export(All|Named)).*Declaration$/.test(n.type) && !n.declaration) return;
    if (n.type === 'Literal') { if (typeof n.value === 'string') put(n, n.value); return; }
    if (n.type === 'TemplateLiteral') { put(n, pattern(n)!); (n.expressions as Node[]).forEach(visit); return; }
    if (n.type === 'TaggedTemplateExpression') return;
    if (n.type === 'BinaryExpression') {
      if (COMPARE.has(n.operator as string)) return;
      const p = n.operator === '+' ? pattern(n) : null;
      if (p !== null) { put(n, p); const skip = (x: Node) => { if (x.type === 'BinaryExpression' && x.operator === '+') { skip(x.left as Node); skip(x.right as Node); } else if (x.type !== 'Literal') visit(x); }; skip(n); return; }
    }
    if (n.type === 'Property') {
      const k = n.key as Node, name = String(k.name ?? k.value);
      if ((FIELDS.has(name) || name.startsWith('data-')) && !['ObjectExpression', 'ArrayExpression', 'TSAsExpression'].includes((n.value as Node).type)) return;
      return visit(n.value as Node);
    }
    if (n.type === 'MemberExpression') { visit(n.object as Node); return; }
    if (n.type === 'SwitchCase') { (n.consequent as Node[]).forEach(visit); return; }
    if (n.type === 'CallExpression' || n.type === 'NewExpression') {
      const c = n.callee as Node, name = String(c.type === 'MemberExpression' ? (c.property as Node).name : c.name);
      visit(c); if (CALLS.has(name) && (c.type === 'MemberExpression' || /^[A-Z]/.test(name))) { (n.arguments as Node[]).filter((a) => a.type !== 'Literal' && a.type !== 'TemplateLiteral').forEach(visit); return; }
      (n.arguments as Node[]).forEach(visit); return;
    }
    for (const v of Object.values(n)) for (const x of Array.isArray(v) ? v : [v]) if (isNode(x)) visit(x);
  };
  visit(parseSync(file, code).program as unknown as Node);
  return out;
}

/** Folders with nothing to read in them. */
const SKIP = /^(lang|offline\/(build|worker|remove))/;
export function scanAll(dir = 'src'): Found[] {
  return (readdirSync(dir, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.ts') && !SKIP.test(f)).sort()
    .flatMap((f) => scan(f, readFileSync(join(dir, f), 'utf8')));
}
