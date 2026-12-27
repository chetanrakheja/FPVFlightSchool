// Pictures of the start screen, mission pages and challenges, in .screenshots/round3/. After a build: node e2e/round3.mjs [name ...]
// Drawing is off until the moment of each picture, because software rendering is slow.
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';
const out = new URL('../.screenshots/round3/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const phone = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true };
const tab = (p, name) => p.getByRole('button', { name, exact: true }).click();
const mission = (name) => async (p) => { await tab(p, 'Jobs and games'); await p.locator('.lesson', { hasText: name }).click(); };
const mode = (name) => async (p) => { await tab(p, 'Challenges'); await p.locator('.map', { hasText: name }).click(); await tab(p, 'Start'); await p.waitForTimeout(400); };
/** A mission after some seconds of flight by the demo pilot. */
const fly = (name, seconds, view = 'fpv', quality = 'low') => async (p) => {
  await p.evaluate(([view, quality]) => { localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { view, quality } })); }, [view, quality]); await p.reload();
  await mission(name)(p); await tab(p, 'Start'); await p.evaluate((s) => window.__fpv.skip(s), seconds); await p.waitForTimeout(150);
};
const S = {
  longhaul: [fly('Long haul', 58, 'chase')], 'longhaul-top': [fly('Long haul', 125)], powercut: [fly('Power cut', 14)], 'powercut-pads': [fly('Power cut', 60)],
  fire: [fly('Fire watch', 4)], 'fire-high': [fly('Fire watch', 4, 'fpv', 'high')], hotspot: [fly('Fire watch', 70)], wildlife: [fly('Wildlife count', 2.5)],
  'signal-bad': [fly('Lost signal', 14.5)], 'signal-good': [fly('Lost signal', 30)], bridge: [fly('Bridge check', 4)], patrol: [fly('Night patrol', 4.5)], 'patrol-door': [fly('Night patrol', 33)],
  'patrol-phone': [fly('Night patrol', 4.5), phone], 'signal-small': [fly('Lost signal', 14.5), { ...phone, viewport: { width: 320, height: 568 } }],
  home: [async () => {}], search: [mission('Search the earthquake')], coins: [mission('Coin rush')], stock: [mission('Stock check')], phone: [mission('Coin rush'), phone],
  valley: [async (p) => { await tab(p, 'Free flight'); await p.locator('.map', { hasText: 'Mountain valley' }).click(); }],
  night: [async (p) => { await tab(p, 'Free flight'); await tab(p, 'Night'); }],
  challenges: [(p) => tab(p, 'Challenges')], roulette: [mode('Landing roulette')],
  'roulette-end': [async (p) => { await mode('Landing roulette')(p); await p.evaluate(() => { const m = window.__fpv.mode(); m.started = true; m.left = 0.01; }); await p.getByText('Time is up').waitFor(); }],
};
const only = process.argv.slice(2), queue = Object.entries(S).filter(([n]) => !only.length || only.includes(n));
const { url, browser, close } = await open(); let bad = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let s; (s = queue.shift()); ) {
    const [name, [go, opts]] = s, ctx = await browser.newContext({ viewport: { width: 1100, height: 620 }, ...opts }), errors = [];
    try {
      const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => errors.push(e.message));
      await p.addInitScript(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { view: 'chase' } })));
      await p.goto(`${url}&norender`); await go(p); await p.waitForTimeout(1200);
      const key = await p.evaluate(() => { window.requestAnimationFrame = () => 0; const b = window.__fpv.behind(); window.__fpv.view.render(); return b.key; });
      await p.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 80 }); if (errors.length) throw new Error(errors.join('; ')); console.log('saved', name, key);
    } catch (e) { bad++; console.log('FAILED', name, e.message.split('\n')[0]); }
    await ctx.close();
  }
}));
await close(); process.exitCode = bad ? 1 : 0;
