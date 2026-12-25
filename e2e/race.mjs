// Pictures of the Race tab, courses, ghost, tricks and builder on three screens, in .screenshots/race. Pass names to take only some.
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';
const only = process.argv.slice(2), dir = new URL('../.screenshots/race/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
const { url, browser, close } = await open();
const SCREENS = { desktop: { viewport: { width: 1280, height: 720 } }, land: { viewport: { width: 568, height: 320 }, isMobile: true, hasTouch: true }, port: { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } };
const tab = (p, name) => p.getByRole('button', { name, exact: true }).click();
const course = async (p, name) => { await tab(p, 'Race'); await p.locator('.course', { hasText: name }).click(); };
const fly = async (p, name) => { await course(p, name); await tab(p, 'Fly'); await p.waitForTimeout(150); };
const skipTo = (p, test, pace) => p.evaluate(([t, pace]) => { const ok = new Function('s', `return ${t}`); for (let i = 0; i < 3000 && !ok(window.__fpv.state().race); i++) window.__fpv.skip(0.1, pace); }, [test, pace]);
const S = {
  empty: async (p) => { await tab(p, 'Race'); await tab(p, 'Build a course'); await p.locator('.map', { hasText: 'School ground' }).click(); },
  paused: async (p) => { await tab(p, 'Free flight'); await tab(p, 'Fly'); await p.keyboard.press('Escape'); },
  guide: async (p) => { await S.paused(p); await tab(p, 'See the tricks'); },
  job: (p) => tab(p, 'Jobs and games'),
  jobdone: async (p) => { await S.job(p); await p.locator('.job-day button').click(); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(300)); await tab(p, 'All jobs and games'); },
  lessons: async (p) => p.locator('.log-card').scrollIntoViewIfNeeded(),
  log: async (p) => { await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { takeoff: 3, hover: 2, pickup: 3 }, laps: { race: 42 } }))); await p.reload(); await p.locator('.log-card').click(); },
  badge: async (p) => { await p.locator('.lesson', { hasText: 'Take off and land' }).click(); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(90)); },
  cup: async (p) => { await tab(p, 'Race'); await tab(p, 'Knock-out cup'); },
  ready: async (p) => { await S.cup(p); await tab(p, 'Start cup'); await p.locator('.wait').waitFor(); },
  blocked: async (p) => {
    await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ courses: [{ map: 'field', name: 'Blocked', gates: [-12, 62].map((z) => ({ at: [0, 2, z], heading: 0, w: 3, h: 3 })) }] })));
    await p.reload(); await S.cup(p); await p.getByLabel('Cup course').selectOption({ label: 'My courses: Blocked' }); await tab(p, 'Start cup'); await p.getByText('Try another course').waitFor();
  },
  count: async (p) => { await S.cup(p); await tab(p, 'Start cup'); await p.locator('.cup-count b').waitFor(); },
  racing: async (p) => { await S.count(p); await p.evaluate(() => { window.__fpv.drone.armed = true; for (let i = 0; i < 4400; i++) window.__fpv.fly(); }); },
  through: async (p) => { await S.count(p); await p.evaluate(() => window.__fpv.skip(180)); },
  winner: async (p) => { await S.through(p); for (let n = 0; n < 2; n++) { await tab(p, 'Next round'); await p.locator('.cup-count b').waitFor(); await p.evaluate(() => window.__fpv.skip(180)); } },
  out: async (p) => { await S.count(p); await p.evaluate(() => { for (let i = 0; i < 100000 && !window.__fpv.state().paused; i++) window.__fpv.fly(); }); },
  home: (p) => tab(p, 'Race'),
  daily: async (p) => { await tab(p, 'Race'); await tab(p, 'Open course'); },
  dailyfly: async (p) => { await tab(p, 'Race'); await tab(p, 'Open course'); await tab(p, 'Fly'); await skipTo(p, 's.gate === 2'); },
  course: (p) => course(p, 'Race track'),
  medal: async (p) => { await fly(p, 'Race track'); await skipTo(p, 's.last > 0'); },
  earned: async (p) => { await S.medal(p); await p.keyboard.press('Escape'); await tab(p, 'Leave'); await p.locator('.targets').scrollIntoViewIfNeeded(); },
  start: (p) => fly(p, 'Race track'),
  lap: async (p) => { await fly(p, 'Race track'); await skipTo(p, 's.gate === 3'); },
  ghost: async (p) => { await fly(p, 'Race track'); await skipTo(p, 's.last > 0'); await skipTo(p, 's.gate === 3', 4.2); },
  build: async (p) => { await tab(p, 'Race'); await tab(p, 'Build a course'); await p.locator('.map', { hasText: 'School ground' }).click(); for (let i = 0; i < 6; i++) await tab(p, 'Add a gate'); await tab(p, 'All'); await p.waitForTimeout(100); },
  buildhouse: async (p) => { await tab(p, 'Race'); await tab(p, 'Build a course'); await p.locator('.map', { hasText: 'House and garden' }).click(); for (let i = 0; i < 4; i++) await tab(p, 'Add a gate'); await tab(p, 'All'); await p.waitForTimeout(100); },
  share: async (p) => { await S.build(p); await tab(p, 'Share'); },
  mine: async (p) => { await S.build(p); await tab(p, 'Save'); await tab(p, 'Back'); await p.locator('.paste').scrollIntoViewIfNeeded(); },
  own: async (p) => { await S.mine(p); await p.locator('.course', { hasText: 'My course' }).click(); },
  tricks: async (p) => { await tab(p, 'Free flight'); await tab(p, 'see the tricks'); },
  combo: async (p) => { await tab(p, 'Free flight'); await tab(p, 'see the tricks'); await tab(p, 'Fly in Horizon mode'); await p.evaluate(() => { const { drone: d, input, fly } = window.__fpv; d.armed = true; d.onGround = false; d.pos.y = 45; const hold = (s, n) => { for (let i = 0; i < n; i++) { Object.assign(input.sticks, { roll: 0, pitch: 0, yaw: 0, throttle: 0.42 }, s); fly(); } }; hold({}, 100); for (const o of [{ roll: 1 }, { pitch: -1 }]) { hold({ ...o, throttle: 0.05 }, 450); hold({}, 200); } }); await p.waitForTimeout(60); },
  free: (p) => tab(p, 'Free flight'),
};
for (const [name, go] of Object.entries(S)) for (const [size, opts] of Object.entries(SCREENS)) {
  if (only.length && !only.includes(name) && !only.includes(`${name}-${size}`)) continue;
  const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.setDefaultTimeout(10000);
  try {
    // Nothing is drawn until the moment we want: software rendering is slow.
    await p.addInitScript(() => { navigator.getGamepads = () => []; });
    await p.goto(`${url}&norender`); await go(p); if (name !== 'ready') await p.waitForTimeout(120);
    if (name === 'ready') await p.evaluate(() => { window.setTimeout = () => 0; });
    await p.evaluate(() => { window.requestAnimationFrame = () => 0; }); await p.waitForTimeout(40); await p.evaluate(() => window.__fpv.draw());
    await p.screenshot({ path: `${dir}${name}-${size}.jpg`, type: 'jpeg', quality: 80 }); console.log('saved', name, size);
  } catch (e) { console.log('FAILED', name, size, e.message.split('\n')[0]); }
  await ctx.close();
}
await close();
