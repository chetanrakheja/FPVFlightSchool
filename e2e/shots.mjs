// Screenshots of the real app, saved in .screenshots/app. Pass names to take only some of them.
import { fakePad, open, RADIO, SHOTS } from './lib.mjs';
const only = process.argv.slice(2);
const { url, browser, close } = await open();
const demo = async (p, name, until, view) => {
  await p.locator('.lesson', { has: p.locator('b', { hasText: name }) }).click(); await p.getByRole('button', { name: 'Show me first' }).click();
  await p.waitForFunction(until, null, { timeout: 40000, polling: 50 });
  if (view) for (let i = 0; i < view; i++) await p.keyboard.press('c');
};
const S = {
  home: [async () => {}, {}], brief: [async (p) => p.locator('.lesson', { hasText: 'What each stick' }).click(), {}],
  free: [async (p) => p.getByRole('button', { name: 'Free flight', exact: true }).click(), {}],
  controller: [async (p) => { await p.getByRole('button', { name: 'Controller', exact: true }).click(); await p.evaluate(() => { window.pad.axes = [0.4, 0.6, 0.1, -0.3, 1, -1, 0, 0]; }); await p.waitForTimeout(400); }, { pad: true }],
  rules: [async (p) => p.getByRole('button', { name: 'India rules' }).click(), {}],
  los: [(p) => demo(p, 'Take off and land', () => window.__fpv.state().runner.index === 1 && window.__fpv.drone.pos.y > 1.2), {}],
  gates: [(p) => demo(p, 'Real gates', () => window.__fpv.state().runner.gate === 1), {}],
  eight: [(p) => demo(p, 'Figure of eight', () => window.__fpv.state().runner.gate === 2), {}],
  night: [(p) => demo(p, 'Night circuit', () => window.__fpv.state().runner.gate === 1), {}],
  zones: [(p) => demo(p, 'Green, yellow', () => window.__fpv.state().runner.index === 2 && window.__fpv.drone.pos.z < -2), {}],
  race: [(p) => demo(p, 'Race lap', () => window.__fpv.state().runner.gate === 1), {}],
  gaps: [(p) => demo(p, 'Building gaps', () => window.__fpv.drone.pos.z < -23), {}],
  phone: [async () => {}, { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }],
  phonefly: [async (p) => { await p.locator('.lesson', { hasText: 'Take off and land' }).click(); await p.getByRole('button', { name: 'Start', exact: true }).click(); await p.waitForTimeout(600); }, { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }],
};
const queue = Object.entries(S).filter(([n]) => !only.length || only.includes(n));
await Promise.all([0, 1].map(async () => {
  for (let s; (s = queue.shift()); ) {
    const [name, [go, { pad, ...opts }]] = s;
    try {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 620 }, ...opts }), p = await ctx.newPage();
      if (pad) await p.addInitScript(...fakePad(...RADIO));
      // Skip drawing until the moment we want: software rendering is slow.
      await p.goto(url); await p.evaluate(() => { const v = window.__fpv.view; v.realRender = v.render; v.render = () => {}; v.easeOff = () => false; });
      await go(p);
      await p.evaluate(() => { window.requestAnimationFrame = () => 0; const v = window.__fpv.view; v.realRender.call(v); });
      await p.screenshot({ path: `${SHOTS}${name}.jpg`, type: 'jpeg', quality: 80 }); await ctx.close(); console.log('saved', name);
    } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); }
  }
}));
await close();
