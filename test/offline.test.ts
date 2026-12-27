import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { listFiles, workerText } from '../src/offline/build';

const dir = mkdtempSync(join(tmpdir(), 'fpv-list-')); afterAll(() => rmSync(dir, { recursive: true }));
const put = (name: string, text = name) => { mkdirSync(join(dir, name, '..'), { recursive: true }); writeFileSync(join(dir, name), text); };

describe('the list of files for flying without internet', () => {
  it('has everything the game needs and nothing else', () => {
    for (const f of ['index.html', 'sw.js', 'preview.jpg', '.nojekyll', 'maps/a.jpg', 'maps/b c.jpg', 'assets/index-abcdefgh.js', 'assets/one-400-abc-efgh.woff', 'assets/one-400-12345678.woff2', 'assets/two-400-abcdefgh.woff']) put(f);
    expect(Object.keys(listFiles(dir)).sort()).toEqual(['', 'assets/index-abcdefgh.js', 'assets/one-400-12345678.woff2', 'assets/two-400-abcdefgh.woff', 'maps/a.jpg', 'maps/b%20c.jpg']);
  });
  it('gives another worker when a file changes, and the same one when nothing did', () => {
    const before = workerText(listFiles(dir), 'x'); expect(workerText(listFiles(dir), 'x')).toBe(before);
    put('sw.js', 'other'); expect(workerText(listFiles(dir), 'x')).toBe(before);
    // The start page is inside the worker, because Cloudflare changes it on the way.
    expect(workerText({}, 'x', '<p>"`${1}</p>')).toContain('PAGE = "<p>\\"`${1}</p>"'); expect(workerText({}, 'x', 'a')).not.toBe(workerText({}, 'x', 'b'));
    put('maps/a.jpg', 'new picture'); expect(workerText(listFiles(dir), 'x')).not.toBe(before);
  });
});
