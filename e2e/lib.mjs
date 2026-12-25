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
/** A tiny STUN server for the tests, so that they never ask a public one. It says everybody is at 203.0.113.9. */
export async function stunServer() {
  const { createSocket } = await import('node:dgram'), s = createSocket('udp4'), seen = { count: 0 };
  s.on('message', (m, from) => { if (m.length < 20 || m.readUInt16BE(0) !== 1) return; seen.count++; const r = Buffer.alloc(32); r.writeUInt16BE(0x101, 0); r.writeUInt16BE(12, 2); m.copy(r, 4, 4, 20); r.writeUInt16BE(0x20, 20); r.writeUInt16BE(8, 22); r[25] = 1; r.writeUInt16BE(40009 ^ 0x2112, 26); [203, 0, 113, 9].forEach((x, i) => { r[28 + i] = x ^ m[4 + i]; }); s.send(r, from.port, from.address); });
  await new Promise((ok) => s.bind(0, '127.0.0.1', ok)); return { at: `127.0.0.1:${s.address().port}`, seen, close: () => s.close() };
}
/** Two pages, one room: the host invites, the friend answers, the host pastes the reply. */
export async function connect(host, guest, url, { nameA = 'Asha', nameB = 'Ravi', wait = 0, again = false } = {}) {
  if (!again) { await host.getByRole('button', { name: 'Race', exact: true }).click(); await host.getByRole('button', { name: 'Fly with friends', exact: true }).click(); await host.getByLabel('Your name in the room').fill(nameA); await host.getByRole('button', { name: 'Host a room' }).click(); }
  else await host.getByRole('button', { name: 'Invite one more friend' }).click();
  const link = await host.getByLabel('Invite link', { exact: true }).inputValue(); await guest.goto('about:blank'); await guest.goto(`${url}#${link.split('#')[1]}`);
  await guest.getByText(`${nameA} invites you to fly`).waitFor(); await guest.getByLabel('Your name in the room').fill(nameB); await guest.getByRole('button', { name: 'Join', exact: true }).click(); const code = await guest.getByLabel('Your reply code').inputValue(); if (wait) await guest.waitForTimeout(wait);
  await host.getByLabel('Reply code from your friend').fill(code); await guest.getByRole('heading', { name: `${nameA}'s room` }).waitFor({ timeout: 25000 }); await host.locator('.person', { hasText: nameB }).last().waitFor(); return { link, code };
}
