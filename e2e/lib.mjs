import { chromium } from 'playwright';
import { preview } from 'vite';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';

export const SHOTS = new URL('../.screenshots/app/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

/** Any Chromium that Playwright has already downloaded will do. */
function browserPath() {
  if (existsSync(chromium.executablePath())) return undefined;
  for (const base of [`${homedir()}/.cache/ms-playwright`, `${homedir()}/Library/Caches/ms-playwright`]) {
    if (!existsSync(base)) continue;
    const dir = readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
    const mac = ['chrome-mac-arm64', 'chrome-mac', 'chrome-mac-x64'].flatMap((d) => ['Google Chrome for Testing', 'Chromium'].map((n) => `${d}/${n}.app/Contents/MacOS/${n}`));
    for (const p of ['chrome-linux64/chrome', 'chrome-linux/chrome', ...mac]) if (dir && existsSync(`${base}/${dir}/${p}`)) return `${base}/${dir}/${p}`;
  }
}
export async function open() {
  // DIST tests a build in another folder.
  const server = await preview({ build: { outDir: process.env.DIST ?? 'dist' }, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/?test`;
  const browser = await chromium.launch({ executablePath: browserPath(), args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  return { url, browser, close: async () => { await browser.close(); await server.close(); } };
}
/** A pretend controller. `window.pad` can be changed at any time. */
export const fakePad = (id, axes, buttons = 24, mapping = '') => [({ id, axes, buttons, mapping }) => {
  window.pad = { id, index: 0, connected: true, mapping, axes: [...axes], buttons: Array.from({ length: buttons }, () => ({ value: 0, pressed: false })) };
  navigator.getGamepads = () => [window.pad];
}, { id, axes, buttons, mapping }];
export const RADIO = ['RadioMaster Pocket Joystick (Vendor: 1209 Product: 4f54)', [0, 0, -1, 0, -1, -1, 0, 0]];
