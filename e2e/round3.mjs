// Pictures of the start screen, mission pages and challenges, in .screenshots/round3/. After a build: node e2e/round3.mjs [name ...]
// Drawing is off until the moment of each picture, because software rendering is slow.
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';
const out = new URL('../.screenshots/round3/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const phone = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true };
const tab = (p, name) => p.getByRole('button', { name, exact: true }).click();
const mission = (name) => async (p) => { await tab(p, 'Jobs and games'); await p.locator('.lesson', { hasText: name }).click(); };
const mode = (name) => async (p) => { await tab(p, 'Challenges'); await p.locator('.map', { hasText: name }).click(); await tab(p, 'Start'); await p.waitForTimeout(400); };
const wide = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, small = { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true };
/** Fly on with the demo pilot, then fall out of the sky. `play` opens the replay at this many seconds before the crash. */
const fall = (name, play) => async (p) => {
  await mission(name)(p); await tab(p, 'Start'); await p.waitForTimeout(300);
  await p.evaluate(() => { const f = window.__fpv, d = f.drone; d.freeze = 0; d.vel.set(3, 1, -5); f.input.poll = () => {}; Object.assign(f.input.sticks, { roll: 0.3, pitch: 0.5, yaw: 0, throttle: 0.15 }); for (let i = 0; i < 9000 && !d.crashed; i++) f.fly(); });
  if (play === undefined) return; await p.getByRole('button', { name: 'Watch the replay' }).click(); await p.waitForTimeout(play);
};
const drill = (name, seconds) => async (p) => { await mission(name)(p); await tab(p, 'Start'); await p.evaluate((s) => window.__fpv.skip(s), seconds); };
const chosen = (name, mode) => async (p) => { await mission(name)(p); await tab(p, mode); };
const S = {
  'crash-offer': [fall('balloons')], 'crash-offer-small': [fall('balloons'), small], 'crash-offer-wide': [fall('balloons'), wide], replay: [fall('balloons', 2600)], 'replay-small': [fall('balloons', 2600), small], 'replay-wide': [fall('balloons', 2600), wide],
  'acro-page': [chosen('Slalom', 'Acro')], 'acro-page-small': [chosen('Slalom', 'Acro'), small], 'acro-flight': [async (p) => { await chosen('Slalom', 'Acro')(p); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(4)); }], 'acro-flight-wide': [async (p) => { await chosen('Slalom', 'Acro')(p); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(4)); }, wide],
  drills: [async (p) => { await tab(p, 'Jobs and games'); await p.getByRole('heading', { name: 'Emergency drills' }).scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('.scroll').scrollBy(0, 420)); }],
  'drill-motor': [drill('Weak motor', 15)], 'drill-gust': [drill('Sudden gust', 6)], 'drill-battery': [drill('Low battery', 6)], 'drill-picture': [drill('Lost picture', 11)], 'drill-picture-wide': [drill('Lost picture', 11), wide],
  coach: [async (p) => { await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { hover: 2 }, coach: { n: { gates: 5 } } }))); await p.reload(); }, { keep: true }], 'coach-small': [async (p) => { await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { hover: 2 }, coach: { n: { gates: 5 } } }))); await p.reload(); }, { ...small, keep: true }],
  'coach-after': [async (p) => { await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ coach: { n: { gates: 5 } } }))); await p.reload(); await p.locator('.lesson', { hasText: 'Take off and land' }).click(); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(40)); await p.locator('.card').waitFor(); }, { keep: true }],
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
    const [name, [go, { keep, ...opts } = {}]] = s, ctx = await browser.newContext({ viewport: { width: 1100, height: 620 }, ...opts }), errors = [];
    try {
      const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => errors.push(e.message));
      await p.addInitScript((keep) => { if (!keep) localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { view: 'chase' } })); }, keep);
      await p.goto(`${url}&norender`); await go(p); await p.waitForTimeout(1200);
      const key = await p.evaluate(() => { window.requestAnimationFrame = () => 0; const b = window.__fpv.behind(); window.__fpv.view.render(); return b.key; });
      await p.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 80 }); if (errors.length) throw new Error(errors.join('; ')); console.log('saved', name, key);
    } catch (e) { bad++; console.log('FAILED', name, e.message.split('\n')[0]); }
    await ctx.close();
  }
}));
await close(); process.exitCode = bad ? 1 : 0;
