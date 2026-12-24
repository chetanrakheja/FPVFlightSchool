// Walks through the app as a new user on a phone or computer and saves what they see. node e2e/walk.mjs [names]
import { fakePad, open, RADIO, SHOTS } from './lib.mjs';
const only = process.argv.slice(2);
const land = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, port = { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true }, desk = { viewport: { width: 1100, height: 620 } };
const start = async (p, name) => { await p.locator('.lesson', { has: p.locator('b', { hasText: name }) }).click(); await p.getByRole('button', { name: 'Start', exact: true }).click(); };
const show = async (p, name) => { await p.locator('.lesson', { has: p.locator('b', { hasText: name }) }).click(); await p.getByRole('button', { name: 'Show me first' }).click(); };
const turn = (p) => p.waitForFunction(() => window.__fpv.state().runner.index === 2 && window.__fpv.drone.heading > 20, null, { timeout: 20000, polling: 40 });
const S = {
  l_home: [land, async () => {}], l_sticks: [land, (p) => start(p, 'What each stick')], l_quiz: [land, (p) => start(p, 'Pre-flight')],
  l_takeoff: [land, (p) => start(p, 'Take off and land')], l_pause: [land, async (p) => { await start(p, 'Take off and land'); await p.getByRole('button', { name: 'Menu' }).click(); }],
  p_brief: [port, (p) => p.locator('.lesson', { hasText: 'Take off and land' }).click()], p_free: [port, (p) => p.getByRole('button', { name: 'Free flight', exact: true }).click()],
  p_quiz: [port, (p) => start(p, 'Pre-flight')],
  n_fpv: [desk, async (p) => { await show(p, 'Point the nose'); await p.getByRole('button', { name: 'FPV', exact: true }).click(); await turn(p); }],
  n_behind: [desk, async (p) => { await show(p, 'Point the nose'); await p.getByRole('button', { name: 'Behind' }).click(); await turn(p); }],
  n_ground: [desk, async (p) => { await show(p, 'Point the nose'); await turn(p); }],
  l_target: [land, async (p) => { await show(p, 'Point the nose'); await p.evaluate(() => window.__fpv.input.onAction('camera')); await turn(p); }],
  p_target: [port, async (p) => { await show(p, 'Point the nose'); await turn(p); }],
  p_sticks: [port, (p) => start(p, 'What each stick')],
  d_quiz: [desk, (p) => start(p, 'Pre-flight')],
  d_sticks: [desk, (p) => start(p, 'What each stick'), true],
};
const queue = Object.entries(S).filter(([n]) => !only.length || only.includes(n));
const { url, browser, close } = await open();
await Promise.all([0, 1, 2].map(async () => {
  for (let s; (s = queue.shift()); ) {
    const [name, [opts, go, pad]] = s;
    try {
      const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.setDefaultTimeout(9000);
      p.on('pageerror', (e) => console.log(name, 'page error', e.message));
      if (pad) await p.addInitScript(...fakePad(...RADIO));
      await p.addInitScript(() => { if (!localStorage.length) localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { quality: 'low' } })); });
      await p.goto(`${url}&norender`);
      await go(p); await p.waitForTimeout(250);
      await p.evaluate(() => { window.requestAnimationFrame = () => 0; window.__fpv.view.render(); });
      await p.screenshot({ path: `${SHOTS}${name}.jpg`, type: 'jpeg', quality: 80 }); await ctx.close();
    } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); }
  }
}));
await close();
