import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Every file of a finished build that the game needs, with its checksum. The start page is '', the way it is opened. */
export function listFiles(dir: string): Record<string, string> {
  const all = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(resolve(dir).length + 1).replaceAll('\\', '/')).sort();
  // Not needed: the worker itself, hidden files, the picture for shared links, and old fonts that also exist as woff2.
  // A font is called name-CHECKSUM.woff, with eight letters in the checksum.
  const family = (f: string) => f.replace(/.{9}\.woff2?$/, ''), modern = new Set(all.filter((f) => f.endsWith('.woff2')).map(family));
  const skip = (f: string) => f === 'sw.js' || f === 'preview.jpg' || /(^|\/)\./.test(f) || (f.endsWith('.woff') && modern.has(family(f)));
  return Object.fromEntries(all.filter((f) => !skip(f)).map((f) => [f === 'index.html' ? '' : f.split('/').map(encodeURIComponent).join('/'), createHash('sha256').update(readFileSync(join(dir, f))).digest('base64')]));
}
/** The text of sw.js. It changes when any file changes, and only then: that is how browsers notice a new version. */
export function workerText(files: Record<string, string>, code: string, page = '') {
  const list = JSON.stringify(files, null, 1), version = createHash('sha256').update(list + page + code).digest('hex').slice(0, 12);
  return `const VERSION = '${version}', PAGE = ${JSON.stringify(page)}, FILES = ${list};\n${code}`;
}

/** Writes sw.js after a build. With `on` false it writes the worker that removes itself, and the game asks for none. */
export function offline(on: boolean): Plugin {
  let dir = '';
  const code = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');
  return {
    name: 'offline', apply: 'build',
    config: () => ({ define: { 'import.meta.env.OFFLINE': JSON.stringify(on) } }),
    configResolved(c) { dir = resolve(c.root, c.build.outDir); },
    // Read from the folder itself, after everything else is written, so that public files are in the list too.
    closeBundle: { order: 'post', sequential: true, handler() { writeFileSync(join(dir, 'sw.js'), on ? workerText(listFiles(dir), code('./worker.js'), readFileSync(join(dir, 'index.html'), 'utf8')) : code('./remove.js')); } },
  };
}
