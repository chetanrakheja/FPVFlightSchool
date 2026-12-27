// Drives the built app through its real interface. The picture is not drawn here, so this runs anywhere in seconds.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { connect, fakePad, open, RADIO, stunServer } from './lib.mjs';

const { url, browser, close } = await open();
const errors = [];
// Each test closes the pages it opened. Left open, they all keep flying and slow the others down.
const mine = new AsyncLocalStorage(), context = async (o) => { const c = await browser.newContext(o); mine.getStore()?.push(c); return c; };
async function page(opts = {}, pad) {
  const ctx = await context({ viewport: { width: 1280, height: 720 }, ...opts });
  const p = await ctx.newPage(); p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // A real radio plugged into this computer must not join in.
  if (pad) await p.addInitScript(...fakePad(...pad)); else await p.addInitScript(() => { navigator.getGamepads = () => []; });
  await p.goto(`${url}&norender`); await p.waitForSelector('.panel');
  return p;
}
const state = (p) => p.evaluate(() => window.__fpv.state());
const openJob = async (p, name, how = 'Start') => { await p.getByRole('button', { name: 'Jobs and games', exact: true }).click(); await p.locator('.lesson', { has: p.locator('b', { hasText: name }) }).click(); await p.getByRole('button', { name: how, exact: true }).click(); };
/** The demo pilot flies on until a condition is true, much faster than real time. */
const until = (p, test) => p.evaluate((t) => { const ok = new Function('s', 'd', `return ${t}`); for (let i = 0; i < 1500; i++) { if (ok(window.__fpv.state().runner, window.__fpv.drone)) return; window.__fpv.skip(0.2); } throw new Error(`never: ${t}`); }, test);
const openLesson = async (p, name) => { await p.locator('.lesson', { has: p.locator('b', { hasText: name }) }).click(); await p.getByRole('button', { name: 'Start', exact: true }).click(); };

/** Holds a height with nothing but the throttle channel, the way a person would. */
const autopilot = (p) => p.evaluate(() => {
  window.goal = null;
  setInterval(() => {
    const d = window.__fpv.drone, a = window.pad.axes; if (window.goal === null) return;
    const v = Math.max(-0.8, Math.min(1.5, (window.goal - d.pos.y) * 1.2)); a[2] = window.goal <= 0 && d.onGround ? -1 : Math.max(-1, Math.min(1, -0.2 + (v - d.vel.y) * 0.35));
  }, 8);
});

const openMenuFrom = async (p) => { await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click(); };

const sweep = async (from, to) => {
  const p = await page(); assert.equal(await p.locator('.lesson').count(), 30);
  for (let i = from; i < to; i++) { await p.locator('.lesson').nth(i).click(); await p.getByRole('button', { name: 'Start', exact: true }).click(); await p.waitForTimeout(40); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click(); }
};
/** One part of the jobs out of `of`, so that the parts can run side by side. */
const jobs = async (part, of) => {
  // Every job is drawn many times. A small window keeps software rendering from starving the other tests.
  const p = await page({ viewport: { width: 480, height: 300 } });
  // Low graphics draw every object of a job three times as fast. The picture scripts cover High.
  await p.getByRole('button', { name: 'Settings', exact: true }).click(); await p.getByRole('button', { name: 'Low', exact: true }).click();
  await p.getByRole('button', { name: 'Jobs and games', exact: true }).click(); const names = await p.locator('.lesson b').allTextContents();
  assert.deepEqual(names, await p.evaluate(() => window.__fpv.jobs));
  for (let i = part; i < names.length; i += of) {
    const name = await p.locator('.lesson b').nth(i).textContent();
    await p.locator('.lesson').nth(i).click(); await p.getByRole('button', { name: 'Start', exact: true }).click(); await p.waitForTimeout(60);
    // Each step builds its own things, so each step is drawn once, soon after it begins.
    await p.evaluate(() => { const f = window.__fpv, g = f.view.renderer.getContext(); let seen = -1; for (let k = 0; k < 400 && !f.state().runner.done; k++) { f.skip(0.5); const i = f.state().runner.index; if (i !== seen) { seen = i; f.draw(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); } } });
    await p.locator('.card h2', { hasText: name }).waitFor(); const { stars, time, par } = (await state(p)).runner; assert.equal(stars, 3, name);
    if (process.env.MEASURE) console.log(name, time.toFixed(2), '/', par);
    await p.getByRole('button', { name: 'All jobs and games' }).click(); assert.equal(await p.locator('.lesson').nth(i).locator('i.on').count(), 3, name);
  }
};
/** Nothing on the flight screen may leave the screen or cover anything else. */
const overlaps = (p) => p.evaluate(() => {
  const seen = [...document.querySelectorAll('.task, .stick, .touchbar button, .osd, .demo-tag, .flybar > *, .mates > *, .cup-count > *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width && getComputedStyle(e).display !== 'none');
  const box = seen.map((e) => [e.className || e.textContent, e.getBoundingClientRect()]), out = [];
  box.forEach(([n, a], i) => { if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(`${n} off screen`); box.slice(i + 1).forEach(([m, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`${n} over ${m}`); }); });
  return out;
});
const openCourse = async (p, name) => { await p.getByRole('button', { name: 'Race', exact: true }).click(); await p.locator('.course', { has: p.locator('b', { hasText: name }) }).click(); await p.getByRole('button', { name: 'Fly', exact: true }).click(); };
const build = async (p, map = 'School ground') => { await p.getByRole('button', { name: 'Race', exact: true }).click(); await p.getByRole('button', { name: 'Build a course' }).click(); await p.locator('.map', { hasText: map }).click(); await p.locator('.builder').waitFor(); await p.waitForTimeout(80); };
const gates = async (p) => (await saved(p)).draft.gates;
/** Where a gate is on the screen of the builder. */
const gateAt = (p, i) => p.evaluate((n) => { const b = window.__fpv.builder(), [x, y] = b.where(n), c = document.querySelector('.sheet').getBoundingClientRect(); return [c.left + x, c.top + y]; }, i);
/** Build a mission on the school ground from these kinds of task. */
const makeMission = async (p, ...kinds) => { await p.getByRole('button', { name: 'Jobs and games', exact: true }).click(); await p.getByRole('button', { name: 'Build a mission' }).click(); await p.locator('.map', { hasText: 'School ground' }).click(); await p.locator('.builder').waitFor(); await p.waitForTimeout(80); for (const [i, k] of kinds.entries()) { if (i) await p.getByRole('button', { name: 'Add a task' }).click(); await p.getByRole('button', { name: k, exact: true }).click(); } await p.getByRole('button', { name: 'All', exact: true }).click(); await p.waitForTimeout(60); };
/** Where a task is on the screen. */
const taskAt = (p, i) => p.evaluate((n) => { const b = window.__fpv.missions.builder, [x, y] = b.where(n), c = document.querySelector('.sheet').getBoundingClientRect(); return [c.left + x, c.top + y]; }, i);
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('fpv-school-v1') ?? '{}'));
/** The demo pilot flies laps of the course until a condition is true. */
const race = (p, test, pace = 5) => p.evaluate(([t, pace]) => { const ok = new Function('s', `return ${t}`); for (let i = 0; i < 1500; i++) { if (ok(window.__fpv.state().race)) return; window.__fpv.skip(0.2, pace); } throw new Error(`never: ${t}`); }, [test, pace]);
/** One full turn on one stick, high above the ground, then hands off. */
const stunt = (p, stick) => p.evaluate((o) => {
  const { drone: d, input, fly } = window.__fpv, axis = o.roll ? 'z' : 'x', hold = (s) => { Object.assign(input.sticks, { roll: 0, pitch: 0, yaw: 0, throttle: 0.42 }, s); fly(); };
  d.armed = true; d.onGround = false; d.pos.y = 60; d.vel.set(0, 0, 0); for (let i = 0; i < 100; i++) hold({}); let n = 0; while (n < 335) { hold({ ...o, throttle: 0.05 }); n += Math.abs(d.omega[axis]) * 57.3 / 500; } for (let i = 0; i < 150; i++) hold({});
}, stick);
const button = (p, name) => p.getByRole('button', { name, exact: true }).click();
const enterCup = async (p) => {
  await button(p, 'Race'); await button(p, 'Knock-out cup'); await p.getByLabel('Cup course').selectOption({ label: 'Race track' });
  await button(p, 'Start cup'); await p.locator('.cup-count b', { hasText: '3' }).waitFor();
};
const fits = async (viewport) => {
      const p = await page({ viewport, hasTouch: true, isMobile: true }), size = `${viewport.width}x${viewport.height}`;
      for (const t of ['Race', 'Free flight', 'Jobs and games', 'Controller', 'Settings', 'India rules', 'Lessons']) { await p.getByRole('button', { name: t, exact: true }).click(); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.scroll').scrollWidth <= innerWidth), `${t} ${size}`); }
      for (const [name, go] of [['What each stick does', openLesson], ['Point the nose', openLesson], ['Emergencies', openLesson], ['Map a village', openJob], ['Inspect line insulators', openJob], ['Parcel onto the school roof', openJob], ['Search the earthquake zone', openJob]]) {
        if (go === openLesson) await p.getByRole('button', { name: 'Lessons', exact: true }).click();
        await go(p, name); await p.waitForTimeout(120);
        const bad = await overlaps(p);
        assert.deepEqual(bad, [], `${name} ${size}`);
        await p.locator('.touchbar').getByRole('button', { name: 'Menu' }).tap(); await p.getByRole('button', { name: 'Leave' }).tap();
      }
      await openCourse(p, 'Race track'); await p.waitForTimeout(120); assert.deepEqual(await overlaps(p), [], `race ${size}`);
      await race(p, 's.last > 0'); await p.locator('.award').waitFor(); assert.deepEqual(await overlaps(p), [], `medal ${size}`);
      await openMenuFrom(p); await enterCup(p); assert.deepEqual(await overlaps(p), [], `countdown ${size}`);
      await button(p, 'Start motors'); await race(p, 's.passes >= 2'); await p.waitForTimeout(80);
      assert.deepEqual(await overlaps(p), [], `cup ${size}`);
};
/** Drop the drone hard on the ground, or against what is ahead of it. */
const smash = (p) => p.evaluate(() => { const { drone: d, fly } = window.__fpv; d.freeze = 0; d.armed = true; d.onGround = false; d.crashed = false; d.pos.y += 6; for (let i = 0; i < 100; i++) fly(); d.vel.set(0, -14, 0); for (let i = 0; i < 1500 && !d.crashed; i++) fly(); if (!d.crashed) throw new Error('no crash'); });
/** The replay offer and the replay itself stay on the screen, and off the sticks and buttons. */
const clear = (p, what) => p.evaluate((q) => { const a = document.querySelector(q).getBoundingClientRect(), out = []; if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) out.push('off screen'); for (const e of document.querySelectorAll('.task, .stick, .touchbar button, .osd, .views')) { const b = e.getBoundingClientRect(); if (b.width && getComputedStyle(e).display !== 'none' && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(e.className || e.textContent); } return out; }, what);
const career = async (p) => { await button(p, 'Challenges'); await p.locator('.map', { hasText: 'Career' }).click(); await p.getByRole('heading', { name: 'Career', exact: true }).waitFor(); };
// Longest first, so that the parallel workers finish together.
const tests = {
  'Phone 375x667: every page fits and nothing overlaps': () => fits({ width: 375, height: 667 }),
  'Phone 390x780: every page fits and nothing overlaps': () => fits({ width: 390, height: 780 }),
  'Phone 667x375: every page fits and nothing overlaps': () => fits({ width: 667, height: 375 }),
  'Phone 844x390: every page fits and nothing overlaps': () => fits({ width: 844, height: 390 }),
  'Lessons 1 to 15 open without an error': () => sweep(0, 15),
  'Lessons 16 to 30 open without an error': () => sweep(15, 30),
  // Reading one pixel makes the page wait for its own drawing, so no frames pile up.
  'Jobs all finish and save their stars, part 1': () => jobs(0, 4),
  'Jobs all finish and save their stars, part 2': () => jobs(1, 4),
  'Jobs all finish and save their stars, part 3': () => jobs(2, 4),
  'Jobs all finish and save their stars, part 4': () => jobs(3, 4),
  'Phone 320x568: every page fits and nothing overlaps': () => fits({ width: 320, height: 568 }),
  'Phone 568x320: every page fits and nothing overlaps': () => fits({ width: 568, height: 320 }),
  async 'Keyboard stick labels follow the vertical axes and the tricks list keeps the flight paused'() {
    const p = await page();
    for (const mode of [2, 1]) {
      await p.getByText('Settings', { exact: true }).click(); await p.getByText('Mode ' + mode, { exact: true }).click();
      await p.getByText('Free flight', { exact: true }).first().click(); await p.locator('.launch button').click();
      const keys = await p.evaluate(async () => {
        const c = document.querySelector('#hud').getContext('2d'), draw = c.fillText, points = {};
        c.fillText = function (t, x, y) { points[t] = [x, y]; draw.call(this, t, x, y); };
        await new Promise(requestAnimationFrame); c.fillText = draw; return points;
      });
      assert.ok(keys.A[0] < keys.D[0] && keys.D[0] < keys['←'][0] && keys['←'][0] < keys['→'][0]);
      assert.equal(keys.W[0] < keys['↑'][0], mode === 2); assert.ok(keys.W[1] < keys.S[1] && keys['↑'][1] < keys['↓'][1]);
      await p.keyboard.press('Escape'); const t = await p.evaluate(() => window.__fpv.drone.time);
      await p.getByText('See the tricks').click(); await p.locator('.card .trick').first().waitFor(); await p.getByText('Back', { exact: true }).click();
      assert.ok((await state(p)).paused); assert.equal(await p.evaluate(() => window.__fpv.drone.time), t);
      await p.getByText('Continue', { exact: true }).click(); await p.waitForFunction((t) => window.__fpv.drone.time > t, t); await openMenuFrom(p);
    }
  },
  async 'Job of the day: mark only a solo finish, once a day, and earn the badge'() {
    const p = await page(); let last = '';
    for (const day of ['24', '25', '26']) {
      await p.clock.setFixedTime(new Date('2026-12-' + day + 'T12:00:00')); await button(p, 'Jobs and games');
      const card = p.locator('.job-day'), title = await card.locator('b').textContent(); assert.notEqual(title, last); last = title;
      await card.locator('button').click(); assert.equal(await p.locator('.scroll h2').textContent(), title);
      if (day === '24') {
        await button(p, 'Show me first'); await until(p, 's.done'); assert.equal((await saved(p)).jobDays?.length ?? 0, 0);
        await p.getByRole('dialog').getByRole('button', { name: 'Fly it myself' }).click();
      } else await button(p, 'Start');
      await until(p, 's.done');
      if (day === '26') await p.locator('.award', { hasText: 'On duty' }).waitFor();
      await button(p, 'All jobs and games'); await card.getByText('✓ Done today').waitFor();
      await card.locator('button').click(); await button(p, 'Start'); await until(p, 's.done'); await button(p, 'All jobs and games');
    }
    assert.deepEqual((await saved(p)).jobDays, ['2026-12-24', '2026-12-25', '2026-12-26']);
  },
  async 'Pilot log: badges on finish, old laps, all three links and delete progress'() {
    const p = await page();
    await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ laps: { race: 24 }, cup: { Easy: 1 }, jobDays: ['2026-10-12'] })));
    await p.reload(); await openLesson(p, 'Take off and land'); await until(p, 's.done'); await p.locator('.award', { hasText: 'Lift off' }).waitFor();
    await button(p, 'All lessons'); await p.locator('.log-card').click(); assert.equal(await p.locator('.badge.earned').count(), 4);
    await button(p, 'Back');
    for (const tab of ['Jobs and games', 'Race']) { await button(p, tab); await button(p, 'Pilot log'); await p.locator('.rank').waitFor(); await button(p, 'Back'); }
    await button(p, 'Settings'); p.once('dialog', (d) => { assert.match(d.message(), /medals, cup results, pilot log and job days/); return d.accept(); });
    await button(p, 'Delete my stars and times'); await p.reload(); await p.locator('.log-card').click();
    const s = await saved(p); assert.deepEqual([s.badges, s.medals, s.cup, s.jobDays, s.deliveries], [[], {}, {}, [], 0]); assert.equal(await p.locator('.badge.earned').count(), 0);
  },
  async 'Old progress is kept, and jobs add to it'() {
    const p = await page(); await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { stickMode: 1 }, stars: { takeoff: 3, hover: 2 }, best: { takeoff: 20 } }))); await p.reload();
    await p.getByText('2 of 30 lessons done').waitFor(); await openJob(p, 'Bullseye'); await until(p, 's.done');
    const s = await p.evaluate(() => JSON.parse(localStorage.getItem('fpv-school-v1'))); assert.deepEqual([s.stars.takeoff, s.stars.hover, s.stars.bullseye, s.settings.stickMode, s.best.takeoff], [3, 2, 3, 1, 20]);
  },
  async 'Letting go: the E key, locked until the target'() {
    const p = await page(); await openJob(p, 'Your first pick-up'); await until(p, "s.index === 3 && d.load.held");
    await p.locator('.task .do', { hasText: 'press E to let go' }).waitFor(); await p.keyboard.press('e'); await p.waitForFunction(() => !window.__fpv.drone.load.held);
    await openMenuFrom(p); await openJob(p, 'Medicine to the health post'); await until(p, 's.index === 1'); await p.keyboard.press('e'); await p.getByText('hook is locked').waitFor(); assert.equal(await p.evaluate(() => window.__fpv.drone.load.held), true);
  },
  async 'Letting go: a game controller button, and a radio needs no switch'() {
    const p = await page({}, ['Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', [0, 0, 0, 0], 17, 'standard']);
    await openJob(p, 'Bullseye'); await p.locator('.task .do', { hasText: 'press B or Circle' }).waitFor(); await until(p, 'd.freeze === 0'); await p.waitForTimeout(100);
    await p.evaluate(() => { window.pad.buttons[1].value = 1; }); await p.waitForFunction(() => !window.__fpv.drone.load.held);
    const q = await page({}, RADIO); await openJob(q, 'Bullseye'); await q.locator('.task .do', { hasText: 'it lets go by itself' }).waitFor();
  },
  async 'Letting go: the button on a phone, only when there is something to drop'() {
    const p = await page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), b = p.getByRole('button', { name: 'Let go', exact: true });
    await openJob(p, 'Your first pick-up'); assert.equal(await b.isVisible(), false); await until(p, 's.index === 3'); await b.tap(); await p.waitForFunction(() => !window.__fpv.drone.load.held);
  },
  async 'RadioMaster: found at once, flies a lesson, saves stars'() {
    const p = await page({}, RADIO);
    await p.getByText('RadioMaster Pocket Joystick is ready.').waitFor();
    await openLesson(p, 'Take off and land'); await autopilot(p);
    await p.waitForTimeout(300); await p.evaluate(() => { window.pad.axes[4] = 1; });
    await p.waitForFunction(() => window.__fpv.drone.armed); await p.evaluate(() => { window.goal = 2.5; });
    await p.waitForFunction(() => window.__fpv.state().runner.index === 2); await p.evaluate(() => { window.goal = -1; });
    await p.waitForFunction(() => window.__fpv.drone.onGround); await p.waitForTimeout(250); await p.evaluate(() => { window.pad.axes[4] = -1; });
    await p.locator('.card h2', { hasText: 'Take off and land' }).waitFor();
    assert.equal((await state(p)).runner.stars, 3);
    await p.reload(); await p.locator('.lesson', { hasText: 'Take off and land' }).locator('i.on').nth(2).waitFor();
  },
  async 'RadioMaster: arm switch already on does not arm; high throttle refuses'() {
    const p = await page({}, [RADIO[0], [0, 0, 1, 0, 1, -1, 0, 0]]);
    await openLesson(p, 'Take off and land'); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => window.__fpv.drone.armed), false);
    await p.evaluate(() => { window.pad.axes[4] = -1; }); await p.waitForTimeout(150); await p.evaluate(() => { window.pad.axes[4] = 1; });
    await p.locator('.osd-warn', { hasText: 'Throttle not low' }).waitFor(); assert.equal(await p.evaluate(() => window.__fpv.drone.armed), false);
  },
  async 'Stick arming works without any switch, and mode switch works in free flight'() {
    const p = await page({}, RADIO);
    await p.click('text=Free flight'); await p.getByRole('button', { name: 'Fly', exact: true }).click(); await p.waitForTimeout(200);
    await p.evaluate(() => { window.pad.axes[3] = 1; }); await p.waitForFunction(() => window.__fpv.drone.armed);
    await p.evaluate(() => { window.pad.axes[3] = 0; window.pad.axes[5] = 1; }); await p.waitForFunction(() => window.__fpv.drone.mode === 'acro');
  },
  async 'Unplugging in flight pauses the game'() {
    const p = await page({}, RADIO); await openLesson(p, 'Hold a hover');
    await p.evaluate(() => { navigator.getGamepads = () => []; }); await p.getByText('Controller lost').waitFor(); assert.equal((await state(p)).paused, true);
  },
  async 'Unknown controller: setup wizard learns reversed, scrambled sticks'() {
    const p = await page({}, ['Mystery Stick (Vendor: abcd Product: 0001)', [0, 0, 0, 0, 0, 1, 0, -1], 4]);
    await p.getByText('Run the setup once').waitFor(); await p.getByRole('button', { name: 'Set up', exact: true }).click(); await p.getByRole('button', { name: 'Set up my controller' }).click();
    await p.getByRole('button', { name: 'Next' }).click();
    // throttle = axis 5 reversed, yaw = 0, pitch = 3 reversed, roll = 2
    for (const [title, axis, rest, go] of [['Throttle', 5, 1, -1], ['Yaw', 0, 0, 1], ['Pitch', 3, 0, -1], ['Roll', 2, 0, 1]]) {
      await p.locator('.wiz h3', { hasText: title }).waitFor(); await p.evaluate(([a, v]) => { window.pad.axes[a] = v; }, [axis, go]);
      await p.locator('.wiz h3', { hasText: 'let go' }).waitFor(); await p.evaluate(([a, v]) => { window.pad.axes[a] = v; }, [axis, rest]);
    }
    await p.locator('.wiz h3', { hasText: 'every corner' }).waitFor();
    for (const v of [-1, 1]) { await p.evaluate((x) => { for (const a of [0, 2, 3, 5]) window.pad.axes[a] = x; }, v); await p.waitForTimeout(80); }
    await p.evaluate(() => { for (const a of [0, 2, 3]) window.pad.axes[a] = 0; }); await p.getByRole('button', { name: 'Next' }).click();
    await p.locator('.wiz h3', { hasText: 'ARM' }).waitFor(); await p.evaluate(() => { window.pad.axes[7] = 1; });
    await p.locator('.wiz h3', { hasText: 'flight mode' }).waitFor(); for (let i = 0; i < 4; i++) await p.getByRole('button', { name: 'Skip' }).click();
    await p.locator('.wiz h3', { hasText: 'Ready' }).waitFor();
    await p.evaluate(() => { window.pad.axes[5] = -1; window.pad.axes[3] = -1; }); await p.waitForTimeout(100);
    const s = await p.evaluate(() => ({ ...window.__fpv.input.sticks })); assert.ok(s.throttle > 0.98 && s.pitch > 0.98, JSON.stringify(s));
    await p.reload(); await p.getByText('Mystery Stick is ready.').waitFor();
  },
  async 'Xbox pad: arms with A and hovers with the stick centred'() {
    const p = await page({}, ['Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', [0, 0, 0, 0], 17, 'standard']);
    await openLesson(p, 'Take off and land'); await p.waitForTimeout(200); await p.evaluate(() => { window.pad.buttons[0].value = 1; }); await p.waitForFunction(() => window.__fpv.drone.armed);
    await p.evaluate(() => { window.pad.buttons[0].value = 0; window.pad.axes[1] = -0.35; }); await p.waitForFunction(() => window.__fpv.drone.pos.y > 1.5); await p.evaluate(() => { window.pad.axes[1] = 0; });
    await p.waitForTimeout(1200); const v = await p.evaluate(() => window.__fpv.drone.vel.y); assert.ok(Math.abs(v) < 2, `still moving at ${v}`);
  },
  async 'Keyboard: arm, climb, pause, and the quiz'() {
    const p = await page(); await openLesson(p, 'Take off and land');
    await p.keyboard.press('Space'); await p.waitForFunction(() => window.__fpv.drone.armed); await p.keyboard.down('w'); await p.waitForFunction(() => window.__fpv.drone.pos.y > 1); await p.keyboard.up('w');
    await p.keyboard.press('Escape'); await p.getByRole('heading', { name: 'Paused' }).waitFor(); await p.getByRole('button', { name: 'Leave' }).click();
    await openLesson(p, 'Pre-flight checks'); await p.getByRole('button', { name: '400 m' }).click(); await p.getByText('Not that one').waitFor();
    for (const a of ['120 m', '60 m', 'It is a micro', 'Before every flight', 'Get down', 'From the moment']) { await p.locator('.answers button', { hasText: a }).first().click(); await p.getByRole('button', { name: 'Continue' }).click(); }
    await p.locator('.card .stars').waitFor(); assert.equal((await state(p)).runner.stars, 2);
  },
  async 'Demo: the pilot flies, then hands over'() {
    const p = await page(); await p.locator('.lesson', { hasText: 'Split-S' }).click(); await p.getByRole('button', { name: 'Show me first' }).click();
    await p.getByRole('heading', { name: 'Your turn' }).waitFor(); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('fpv-school-v1') ?? '{}').stars?.splits), undefined);
  },
  async 'Phone: a whole flight with two thumbs, and no zooming or scrolling'() {
    const p = await page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), cdp = await p.context().newCDPSession(p);
    const thumbs = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
    await openLesson(p, 'Take off and land'); await p.getByText('Tap Start motors').first().waitFor();
    await p.getByRole('button', { name: 'Start motors' }).tap(); await p.waitForFunction(() => window.__fpv.drone.armed);
    // Left thumb lands away from the drawn stick; the stick must come to it.
    await thumbs('touchStart', [220, 250, 1]); await thumbs('touchMove', [220, 215, 1]); await p.waitForFunction(() => window.__fpv.drone.pos.y > 1.8);
    // Second thumb rolls while the first still climbs.
    await thumbs('touchStart', [220, 215, 1], [600, 250, 2]); await thumbs('touchMove', [220, 215, 1], [640, 250, 2]); await p.waitForFunction(() => window.__fpv.input.sticks.roll > 0.15 && window.__fpv.input.sticks.throttle > 0.4);
    await thumbs('touchEnd'); await p.waitForTimeout(50); assert.deepEqual(await p.evaluate(() => [window.__fpv.input.touch.l, window.__fpv.input.touch.r]), [[0, 0], [0, 0]]);
    assert.ok(await p.evaluate(() => visualViewport.scale === 1 && scrollY === 0));
    await p.getByRole('button', { name: 'Stop' }).tap(); await p.waitForFunction(() => !window.__fpv.drone.armed);
  },
  async 'First lesson: the drone reacts to keys, and the words match the keys'() {
    const p = await page(); await openLesson(p, 'What each stick does');
    for (const [key, text] of [['w', 'Hold W'], ['s', 'Hold S'], ['d', 'Hold D'], ['a', 'Hold A'], ['ArrowUp', 'Up arrow'], ['ArrowDown', 'Down arrow'], ['ArrowRight', 'Right arrow'], ['ArrowLeft', 'Left arrow']]) {
      await p.locator('.task .do', { hasText: text }).waitFor(); await p.keyboard.down(key);
      await p.waitForFunction((t) => !document.querySelector('.task .do')?.textContent.includes(t) || document.querySelector('.modal'), text); await p.keyboard.up(key); await p.waitForTimeout(250);
    }
    await p.locator('.card .stars').waitFor();
  },
  async 'Camera: first flight is FPV, the camera moves with the drone, and the choice is kept'() {
    const p = await page({}, RADIO); await openLesson(p, 'Take off and land'); assert.equal((await state(p)).camera, 'fpv');
    await autopilot(p); await p.waitForTimeout(200); await p.evaluate(() => { window.pad.axes[4] = 1; }); await p.waitForFunction(() => window.__fpv.drone.armed); await p.evaluate(() => { window.goal = 2.5; });
    await p.waitForFunction(() => window.__fpv.drone.pos.y > 1.5);
    assert.ok(await p.evaluate(() => window.__fpv.view.camera.position.distanceTo(window.__fpv.drone.pos)) < 0.3);
    await p.getByRole('button', { name: 'Behind' }).click(); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click();
    await openLesson(p, 'Fly out and stop'); assert.equal((await state(p)).camera, 'chase'); await p.keyboard.press('c'); await p.keyboard.press('c'); assert.equal((await state(p)).camera, 'fpv');
    await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click(); await openLesson(p, 'Point the nose'); assert.equal((await state(p)).camera, 'los');
  },
  async 'Cup: course choices, blocked gates and radio arming'() {
    const p = await page({}, RADIO);
    await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({
      courses: [{ map: 'field', name: 'Blocked', gates: [-12, 62].map((z) => ({ at: [0, 2, z], heading: 0, w: 3, h: 3 })) }],
    }))); await p.reload(); await button(p, 'Race'); await button(p, 'Knock-out cup');
    const pick = p.getByLabel('Cup course'), options = await pick.locator('option').allTextContents();
    assert.ok(options.some((t) => t.startsWith('Today: ')));
    for (const name of await p.evaluate(() => window.__fpv.tracks)) assert.ok(options.includes(name));
    await pick.selectOption({ label: 'My courses: Blocked' }); await button(p, 'Start cup'); await p.getByText('Try another course').waitFor(); await button(p, 'Back');
    await pick.selectOption({ label: 'Race track' }); await button(p, 'Hard'); await button(p, 'Start cup');
    await p.locator('.cup-count', { hasText: 'arm switch' }).waitFor();
    await p.evaluate(() => { window.pad.axes[4] = 1; }); await p.getByText('Get ready. Wait for GO.').waitFor();
    assert.equal(await p.evaluate(() => window.__fpv.input.sticks.throttle), 0);
  },
  async 'Cup: fly a whole Easy cup, pause the clock and keep the win after a loss'() {
    const p = await page(); await enterCup(p); await p.keyboard.press('Space');
    await p.getByText('Get ready. Wait for GO.').waitFor(); await p.keyboard.press('Escape');
    const t = (await state(p)).race.cup; await p.waitForTimeout(150); assert.equal((await state(p)).race.cup, t); await button(p, 'Continue');
    for (const n of [4, 3, 2]) {
      await p.locator('.cup-bar', { hasText: 'of ' + n }).waitFor();
      await p.evaluate(() => window.__fpv.skip(180, 5));
      assert.equal(await p.locator('.cup-places li').count(), n);
      assert.equal(await p.locator('.cup-places .you b').textContent(), '1st');
      const { passes, gates } = (await state(p)).race;
      assert.equal(passes, (n === 2 ? 2 : 1) * gates + 1);
      await p.keyboard.press('Escape'); assert.ok((await state(p)).paused);
      if (n > 2) await button(p, 'Next round');
    }
    await p.getByText('You won the cup!').waitFor(); await button(p, 'Race again'); await p.locator('.cup-count').waitFor();
    await p.evaluate(() => { for (let i = 0; i < 100000 && !window.__fpv.state().paused; i++) window.__fpv.fly(); });
    await p.getByText('Good try. You are out.').waitFor(); await button(p, 'Try again'); await p.locator('.cup-count').waitFor();
    await openMenuFrom(p); await p.getByText('Best on Easy: 1st.').waitFor(); assert.equal((await saved(p)).cup.Easy, 1);
  },
  async 'Race: an old lap is kept, a better one replaces it, and each course has its own'() {
    const p = await page(); await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ laps: { race: 12.5 } }))); await p.reload();
    await p.getByRole('button', { name: 'Race', exact: true }).click(); await p.locator('.course', { hasText: 'Race track' }).getByText('Best lap: 12.50 s').waitFor();
    await p.locator('.course .medal', { hasText: 'Gold' }).waitFor();
    await openCourse(p, 'Race track'); await p.getByText('Fly through gate 1 to start the clock').waitFor(); await race(p, 's.last > 0'); assert.equal((await saved(p)).laps.race, 12.5);
    await p.evaluate(() => { localStorage.setItem('fpv-school-v1', JSON.stringify({ laps: { race: 999 } })); }); await p.reload();
    await openCourse(p, 'Race track'); await race(p, 's.last > 0'); await p.locator('.osd-warn', { hasText: 'Best lap' }).waitFor(); const { laps } = await saved(p); assert.ok(laps.race > 10 && laps.race < 200, JSON.stringify(laps)); assert.equal(laps.house, undefined);
    await p.locator('.osd-warn', { hasText: 'Silver medal!' }).waitFor();
    await openMenuFrom(p); assert.equal(await p.locator('.targets > *').count(), 3); await p.locator('.medals').getByText('Next: Gold').waitFor();
    await p.getByRole('heading', { name: 'Race track' }).waitFor(); await p.getByText('Your best lap:').waitFor();
  },
  async 'Ghost: appears on the second lap, shows the gap, can be switched off and survives a reload'() {
    const p = await page(); await openCourse(p, 'Race track'); await race(p, 's.going && s.gate === 3'); assert.equal((await state(p)).race.seen, false);
    await race(p, 's.last > 0'); const best = (await state(p)).race.last; await race(p, 's.gate === 4', 3.5); await p.locator('.flybar .late', { hasText: 'behind' }).waitFor(); await p.waitForFunction(() => window.__fpv.state().race.seen);
    await openMenuFrom(p); await p.reload(); await openCourse(p, 'Race track'); assert.ok(Math.abs((await state(p)).race.ghost - best) < 0.01); await race(p, 's.gate === 2'); await p.waitForFunction(() => window.__fpv.state().race.seen);
    await openMenuFrom(p); await p.locator('.field', { hasText: 'Ghost' }).getByRole('button', { name: 'Off' }).click(); await p.getByRole('button', { name: 'Fly', exact: true }).click(); await race(p, 's.gate === 2'); await p.waitForTimeout(80); assert.equal((await state(p)).race.seen, false);
  },
  async 'Ghost: a full browser never costs a best time'() {
    const p = await page(); await p.evaluate(() => { let s = 'x'.repeat(1 << 20), n = 0; while (s.length > 200) { try { localStorage.setItem(`fill${n++}`, s); } catch { s = s.slice(0, s.length >> 1); } } });
    await openCourse(p, 'Race track'); await race(p, 's.last > 0'); await p.locator('.osd-warn', { hasText: 'Best lap' }).waitFor(); await p.evaluate(() => localStorage.removeItem('fill0')); await race(p, 's.gate === 5'); assert.ok((await state(p)).race.ghost > 0);
  },
  async 'Tricks: a roll is named, counted and scored, a crash loses the score, and the list shows what is next'() {
    const p = await page(); await p.getByRole('button', { name: 'Free flight', exact: true }).click(); await p.getByRole('button', { name: 'see the tricks' }).click(); await p.locator('.trick.try', { hasText: 'Spin' }).waitFor(); assert.equal(await p.locator('.trick').count(), 13);
    await p.getByRole('button', { name: 'Fly in Horizon mode' }).click(); await stunt(p, { roll: 1 }); await p.locator('.flybar .combo.on', { hasText: 'Roll' }).getByText('100 points').waitFor(); await p.locator('.combo.on', { hasText: 'Best score!' }).waitFor();
    let t = (await saved(p)).tricks; assert.deepEqual([t.count, t.best, t.of], [{ roll: 1 }, 100, ['roll']]);
    await stunt(p, { pitch: -1 }); await p.evaluate(() => { const d = window.__fpv.drone; d.pos.y = 0.4; d.vel.y = -12; }); await p.locator('.combo.on', { hasText: 'Score lost' }).waitFor(); t = (await saved(p)).tricks; assert.deepEqual([t.count, t.best], [{ roll: 1, flipb: 1 }, 100]);
    await openMenuFrom(p); await p.getByText('Best trick score: 100').waitFor(); await p.getByRole('button', { name: 'see the tricks' }).click(); await p.locator('.trick.done', { hasText: 'Back flip' }).getByText('Done 1 time').waitFor();
    await p.getByRole('button', { name: 'Lesson: The roll' }).first().click(); await p.getByRole('heading', { name: 'The roll' }).waitFor();
  },
  async 'Daily course: the same for two people, a new one tomorrow, and days in a row are counted'() {
    const at = async (when, store) => { const ctx = await context({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => errors.push(e.message)); await p.clock.setFixedTime(new Date(when)); if (store) await p.addInitScript((s) => { if (!localStorage.getItem('fpv-school-v1')) localStorage.setItem('fpv-school-v1', JSON.stringify(s)); }, store); await p.goto(`${url}&norender`); await p.getByRole('button', { name: 'Race', exact: true }).click(); return p; };
    const name = (p) => p.locator('.today h2').textContent(), a = await at('2027-01-05T09:00:00', { streak: { last: '2027-01-04', run: 2, best: 2 }, laps: { race: 40, 'day-2027-01-04': 33 } }), b = await at('2027-01-05T21:00:00'), c = await at('2027-01-06T09:00:00');
    assert.equal(await name(a), await name(b)); assert.notEqual(await name(a), await name(c));
    await a.getByText('2 days in a row').waitFor(); await a.getByRole('button', { name: 'Open course' }).click(); await a.getByText('your times stay on this device').waitFor(); await a.getByRole('button', { name: 'Fly', exact: true }).click();
    await race(a, 's.last > 0'); const s = await saved(a); assert.equal(s.streak.run, 3); assert.deepEqual(Object.keys(s.laps).sort(), ['day-2027-01-05', 'race']);
  },
  async 'Friends: connect, fly and see each other, race to the result, race again, one leaves'() {
    const a = await page(), b = await page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), before = await a.evaluate(() => JSON.stringify(localStorage)); await connect(a, b, `${url}&norender`);
    await a.getByText('Waiting for Ravi to press Ready').waitFor(); await b.getByRole('button', { name: 'Ready', exact: true }).tap(); await a.getByRole('button', { name: 'Start', exact: true }).click();
    for (const p of [a, b]) await p.waitForFunction(() => window.__fpv.state().kind === 'free'); await a.evaluate(() => { const d = window.__fpv.drone; d.armed = true; d.onGround = false; d.pos.set(3, 9, -12); });
    const seen = (p, id) => p.evaluate((i) => { const v = window.__fpv, r = v.friends.room, s = r.seen.get(i), P = v.drone.pos.clone(), Q = v.drone.q.clone(); return s && s.path.at(performance.now(), P, Q) ? P.toArray() : null; }, id);
    await b.waitForFunction(() => window.__fpv.friends.room.seen.has(0)); await b.waitForTimeout(400); const at = await seen(b, 0); assert.ok(at && Math.hypot(at[0] - 3, at[2] + 12) < 2, JSON.stringify(at)); assert.ok(await seen(a, 1)); await b.locator('.mates', { hasText: 'Asha' }).waitFor(); assert.deepEqual(await overlaps(b), []);
    await a.keyboard.press('Escape'); await a.getByText('Your friends keep flying').waitFor(); await a.getByRole('button', { name: 'Leave' }).click(); await a.getByRole('button', { name: 'End', exact: true }).click(); await b.getByText('The host brought everybody back').waitFor();
    await a.getByRole('button', { name: 'Race', exact: true }).last().click(); await a.getByLabel('Course').selectOption({ label: 'Race track' }); await b.getByText('A race: Race track, 10 gates, 1 lap').waitFor(); await b.getByRole('button', { name: 'Ready', exact: true }).tap(); await a.getByRole('button', { name: 'Start', exact: true }).click();
    for (const p of [a, b]) { await p.locator('.count b').waitFor(); assert.equal((await state(p)).race.going, false); await p.waitForFunction(() => window.__fpv.friends.room.goAt < performance.now()); }
    await race(b, 's.passes === 4'); await a.locator('.mates div', { hasText: 'Ravi' }).getByText('gate 5').waitFor(); assert.match(await a.locator('.mates div').first().textContent(), /Ravi/); await race(a, 's.passes === 6'); await b.waitForFunction(() => /Asha/.test(document.querySelector('.mates div').textContent)); assert.deepEqual(await overlaps(b), []);
    await race(a, 's.passes === 11'); await a.locator('.osd-warn', { hasText: 'Finished! Place 1' }).waitFor(); await race(b, 's.passes === 11'); for (const p of [a, b]) { await p.getByRole('heading', { name: 'Results' }).waitFor(); assert.match(await p.locator('.places li').first().textContent(), /1st.*Asha.*0:\d\d\.\d\d/); }
    assert.equal(await a.getByRole('button', { name: 'Race again' }).isEnabled(), false); await b.locator('.modal').getByRole('button', { name: 'Ready' }).tap(); await a.getByRole('button', { name: 'Race again' }).click(); await b.locator('.count b').waitFor(); await a.waitForFunction(() => window.__fpv.friends.room.goAt < performance.now());
    await b.locator('.touchbar').getByRole('button', { name: 'Menu' }).tap(); await b.getByText('you give up this race').waitFor(); await b.getByRole('button', { name: 'Leave' }).tap(); await b.getByText('A race is on').waitFor(); await b.getByRole('button', { name: 'Leave the room' }).tap(); await a.locator('.osd-warn', { hasText: 'Ravi left' }).waitFor(); await race(a, 's.passes === 11'); await a.getByText('Everybody else has left').waitFor(); await a.getByRole('button', { name: 'To the room' }).click(); await a.getByRole('button', { name: 'Make an invite link' }).waitFor();
    // Flying with friends leaves no trace in the saved progress.
    const now = JSON.parse(await a.evaluate(() => JSON.stringify(localStorage))), was = JSON.parse(before)['fpv-school-v1']; for (const k of ['laps', 'stars', 'best', 'tricks', 'streak']) assert.deepEqual(JSON.parse(now['fpv-school-v1'] ?? '{}')[k] ?? null, JSON.parse(was ?? 'null')?.[k] ?? JSON.parse(now['fpv-school-v1'] ?? '{}')[k] ?? null); assert.equal(Object.keys(now).filter((k) => k.includes('ghost:')).length, 0);
  },
  async 'Friends: the host goes away, the friend is told and flies on alone'() {
    const a = await page(), b = await page(); await connect(a, b, `${url}&norender`); await b.getByRole('button', { name: 'Ready', exact: true }).click(); await a.getByRole('button', { name: 'Start', exact: true }).click(); await b.waitForFunction(() => window.__fpv.friends.room.seen.has(0)); await a.close({ runBeforeUnload: false });
    await b.locator('.osd-warn', { hasText: 'You can fly on alone' }).waitFor({ timeout: 20000 }); await b.evaluate(() => { const d = window.__fpv.drone; d.armed = true; d.onGround = false; d.pos.y = 20; d.vel.x = 4; window.was = d.pos.x; }); await b.waitForFunction(() => window.__fpv.drone.pos.x > window.was + 0.5); assert.equal((await state(b)).paused, false);
    await openMenuFrom(b); await b.locator('.warnbox', { hasText: /closed the room|is lost/ }).waitFor(); await b.getByRole('button', { name: 'Lessons', exact: true }).click(); await openLesson(b, 'Take off and land'); assert.equal((await state(b)).kind, 'lesson');
  },
  async 'Friends: three pilots through one host, and a shared course of their own'() {
    const a = await page(), b = await page(), c = await page(); await build(a); for (let i = 0; i < 4; i++) await a.getByRole('button', { name: 'Add a gate' }).click(); await a.getByLabel('Name of the course').fill('<i>Mine</i>'); await a.getByRole('button', { name: 'Save', exact: true }).click(); await a.getByRole('button', { name: 'Back' }).click();
    await connect(a, b, `${url}&norender`); await connect(a, c, `${url}&norender`, { nameB: 'Ravi', again: true }); await b.locator('.person', { hasText: 'Ravi 2' }).waitFor(); await a.getByRole('button', { name: 'Race', exact: true }).last().click(); await a.getByLabel('Course').selectOption({ label: '<i>Mine</i>, School ground' }); await c.getByText('A race: <i>Mine</i>, 5 gates').waitFor(); assert.equal(await c.locator('.scroll i i').count(), 0);
    for (const p of [b, c]) await p.getByRole('button', { name: 'Ready', exact: true }).click(); await a.getByRole('button', { name: 'Start', exact: true }).click(); await c.waitForFunction(() => window.__fpv.friends.room.seen.has(0) && window.__fpv.friends.room.seen.has(1)); await b.waitForFunction(() => window.__fpv.friends.room.goAt < performance.now()); for (const p of [c, b, a]) await race(p, 's.passes === 6'); await b.getByRole('heading', { name: 'Results' }).waitFor(); assert.equal(await b.locator('.places li').count(), 3);
  },
  async 'Friends: nothing is asked on the network before Host or Join, and a slow reply still works'() {
    const stun = await stunServer(); try {
      const count = () => { const R = window.RTCPeerConnection; window.made = 0; window.RTCPeerConnection = class extends R { constructor(...x) { super(...x); window.made++; } }; }, a = await page(), b = await page(); for (const p of [a, b]) await p.addInitScript(count); await a.goto(`${url}&norender&stun=${stun.at}`); await a.getByRole('button', { name: 'Race', exact: true }).click(); await a.getByRole('button', { name: 'Fly with friends', exact: true }).click(); await a.getByText('STUN server').waitFor(); await a.waitForTimeout(300); assert.deepEqual([await a.evaluate(() => window.made), stun.seen.count], [0, 0]);
      await a.goto(`${url}&norender&stun=${stun.at}`); const { link, code } = await connect(a, b, `${url}&norender&stun=${stun.at}`, { wait: 22000 }); assert.ok(stun.seen.count > 0); assert.ok(link.length < 330 && code.length < 270, `${link.length} ${code.length}`);
    } finally { stun.close(); }
  },
  async 'Friends: time limits and a friend who is gone are explained, and a new link can be made'() {
    const a = await page(), b = await page(); await a.clock.install(); await a.reload(); await a.getByRole('button', { name: 'Race', exact: true }).click(); await a.getByRole('button', { name: 'Fly with friends', exact: true }).click(); await a.getByLabel('Your name in the room').fill('Asha'); await a.getByRole('button', { name: 'Host a room' }).click(); await a.getByLabel('Invite link', { exact: true }).waitFor();
    await a.clock.fastForward('10:05'); await a.getByText('Time is up').waitFor(); await a.getByRole('button', { name: 'Make a new link' }).click(); const link = await a.getByLabel('Invite link', { exact: true }).inputValue(); await b.goto('about:blank'); await b.goto(`${url}&norender#${link.split('#')[1]}`); await b.getByLabel('Your name in the room').fill('Ravi'); await b.getByRole('button', { name: 'Join', exact: true }).click(); const code = await b.getByLabel('Your reply code').inputValue(); await b.getByRole('button', { name: 'Stop', exact: true }).click(); await b.getByRole('button', { name: 'Host a room' }).waitFor(); await b.waitForTimeout(300);
    await a.getByLabel('Reply code from your friend').fill(code); await a.getByText('Connecting to Ravi').waitFor(); await a.clock.fastForward('00:31'); await a.getByText('No connection to Ravi').waitFor(); await a.getByRole('button', { name: 'Make a new link' }).waitFor();
  },
  async 'Friends: wrong, old and broken codes are explained'() {
    const a = await page(), b = await page(); await a.getByRole('button', { name: 'Race', exact: true }).click(); await a.getByRole('button', { name: 'Fly with friends', exact: true }).click(); await a.getByRole('button', { name: 'Host a room' }).click(); assert.equal(await a.locator('input.missing').count(), 1); await a.getByLabel('Your name in the room').fill('Asha'); await a.getByRole('button', { name: 'Host a room' }).click();
    const link = await a.getByLabel('Invite link', { exact: true }).inputValue(), code = a.getByLabel('Reply code from your friend'), go = a.getByRole('button', { name: 'Connect' }); await code.fill('hello'); await go.click(); await a.getByText('not a complete reply code').waitFor(); await code.fill(link); await a.getByText('That is an invite link').waitFor();
    await b.goto('about:blank'); await b.goto(`${url}&norender#${link.split('#')[1]}`); await b.getByLabel('Your name in the room').fill('Ravi'); await b.getByRole('button', { name: 'Join', exact: true }).click(); const reply = await b.getByLabel('Your reply code').inputValue(); await a.getByRole('button', { name: 'Stop this invite' }).click(); await a.getByRole('button', { name: 'Make an invite link' }).click(); await a.getByLabel('Invite link', { exact: true }).waitFor(); await a.getByLabel('Reply code from your friend').fill(reply); await a.getByText('belongs to an older invite').waitFor();
    await b.goto('about:blank'); await b.goto(`${url}&norender#join=AAAA`); await b.getByText('invite link is not complete').waitFor();
  },
  async 'Builder: build with the mouse, undo, get a warning, save, reload, fly and change'() {
    const p = await page(); await build(p); await p.getByText('Drag gate 1').waitFor();
    for (const k of ['Earlier', 'Later']) assert.equal(await p.getByText(k, { exact: true }).getAttribute('title'), 'Fly this gate ' + k.toLowerCase() + ' in the order');
    await p.getByText('Gate 1 of 1').waitFor(); for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Add a gate' }).click(); await p.getByText('Gate 6 of 6').waitFor();
    const before = (await gates(p))[5], b = await gateAt(p, 5); await p.mouse.move(...b); await p.mouse.down(); await p.mouse.move(b[0] + 30, b[1] + 25, { steps: 4 }); await p.mouse.up(); const moved = (await gates(p))[5]; assert.ok(moved.at[0] > before.at[0] && moved.at[2] > before.at[2]);
    await p.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual((await gates(p))[5], before);
    await p.getByRole('button', { name: 'Turn right' }).click(); assert.equal((await gates(p))[5].heading, (before.heading + 15) % 360); await p.getByRole('button', { name: 'Higher' }).click(); await p.getByRole('button', { name: 'Bigger' }).click(); await p.getByRole('button', { name: 'Fly this gate earlier' }).click(); await p.getByText('Gate 5 of 6').waitFor(); for (let i = 0; i < 4; i++) await p.getByRole('button', { name: 'Undo' }).click();
    const [x, y] = await gateAt(p, 5), [u, v] = await gateAt(p, 4); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(u + 4, v + 4, { steps: 5 }); await p.mouse.up(); await p.locator('.note.bad', { hasText: 'too close' }).waitFor(); await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForFunction(() => !document.querySelector('.note.bad'));
    await p.getByLabel('Name of the course').fill('<img src=x onerror=alert(1)>'); await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('Saved in My courses').waitFor(); await p.reload();
    await p.getByRole('button', { name: 'Race', exact: true }).click(); await p.locator('.course', { hasText: '<img src=x' }).click(); assert.equal(await p.locator('.scroll img').count(), 0);
    await p.getByRole('button', { name: 'Fly', exact: true }).click(); await race(p, 's.last > 0'); await openMenuFrom(p); await p.getByText('Your best lap:').waitFor(); await p.getByRole('button', { name: 'Change', exact: true }).click(); await p.getByRole('button', { name: 'Add a gate' }).click(); await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('lap times start again').waitFor();
    const s = await saved(p); assert.equal(s.courses.length, 1); assert.equal(s.courses[0].gates.length, 7);
    await p.getByRole('button', { name: 'Back' }).click(); await p.locator('.course', { hasText: '<img src=x' }).click(); p.on('dialog', (d) => d.accept()); await p.getByRole('button', { name: 'Delete' }).click(); await p.getByRole('heading', { name: 'My courses' }).waitFor(); assert.equal((await saved(p)).courses.length, 0);
  },
  async 'Builder on a phone: drag, turn and pinch with fingers, then fly it'() {
    const p = await page({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), cdp = await p.context().newCDPSession(p), touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await build(p); for (let i = 0; i < 3; i++) await p.getByRole('button', { name: 'Add a gate' }).tap(); await p.getByText('Gate 4 of 4').waitFor(); await p.getByRole('button', { name: 'All', exact: true }).tap(); await p.waitForTimeout(60);
    const slide = async (from, dx, dy) => { await touch('touchStart', from); for (let i = 1; i < 5; i++) await touch('touchMove', [from[0] + (dx * i) / 4, from[1] + (dy * i) / 4]); await touch('touchEnd'); };
    const old = (await gates(p))[3]; await slide(await gateAt(p, 3), 25, -20); const now = (await gates(p))[3]; assert.notDeepEqual(now.at, old.at); assert.equal(now.heading, old.heading);
    const [x, y] = await gateAt(p, 3), a = now.heading * Math.PI / 180, knob = [x + Math.sin(a) * 52, y - Math.cos(a) * 52]; await slide(knob, x - knob[0] + 50, y - knob[1]); assert.ok(Math.abs((await gates(p))[3].heading - 90) <= 5);
    const gap = async () => { const [m, n] = [await gateAt(p, 0), await gateAt(p, 1)]; return Math.hypot(m[0] - n[0], m[1] - n[1]); }, wide = await gap(), list = await gates(p); await touch('touchStart', [100, 330], [260, 330]); await touch('touchMove', [60, 330], [320, 330]); await touch('touchEnd'); await p.waitForTimeout(40); assert.ok((await gap()) > wide * 1.3); assert.deepEqual(await gates(p), list);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.builder button, .builder input')].every((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; })));
    await p.getByRole('button', { name: 'Fly', exact: true }).tap(); await race(p, 's.going'); await p.locator('.touchbar').getByRole('button', { name: 'Menu' }).tap(); await p.getByRole('button', { name: 'Leave' }).tap(); await p.getByText('Drag the ground to look round').or(p.locator('.tool.pick')).first().waitFor(); assert.deepEqual(await gates(p), await gates(p));
  },
  async 'Share: a link opens the same course for somebody else, and a bad link does no harm'() {
    const p = await page(); await build(p); for (let i = 0; i < 4; i++) await p.getByRole('button', { name: 'Add a gate' }).click(); await p.getByLabel('Name of the course').fill('<b>Loop</b> मेरा'); await p.getByRole('button', { name: 'Share' }).click(); const link = await p.getByLabel('Link', { exact: true }).inputValue(), made = await gates(p); assert.ok(link.includes('#course='));
    const q = await page(); await q.evaluate((l) => { location.hash = l.split('#')[1]; }, link); await q.getByText('A course from a link').waitFor(); await q.locator('h2', { hasText: '<b>Loop</b> मेरा' }).waitFor(); assert.equal(await q.locator('h2 b').count(), 0); assert.equal(await q.evaluate(() => location.hash), ''); assert.equal((await saved(q)).courses?.length ?? 0, 0);
    await q.getByRole('button', { name: 'Keep it' }).click(); await q.getByRole('button', { name: 'Change', exact: true }).waitFor(); assert.deepEqual((await saved(q)).courses[0].gates, made);
    await q.getByRole('button', { name: 'Back' }).click(); await q.getByLabel('Link to a course').fill('https://example.org/#course=AAAA'); await q.getByRole('button', { name: 'Open', exact: true }).click(); await q.getByText('No course in this link').waitFor(); await q.getByRole('button', { name: 'OK' }).click();
    const r = await page(); await r.goto('about:blank'); await r.goto(`${url}&norender#${link.split('#')[1]}`); await r.getByText('A course from a link').waitFor(); await r.getByRole('button', { name: 'Fly', exact: true }).click(); await race(r, 's.last > 0');
    await p.evaluate(() => { localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { hover: 2 }, courses: [{ id: 'x', map: 'nowhere', gates: 5 }, null, 7], draft: { map: 'field', gates: 'no' } })); }); await p.reload(); await p.getByRole('button', { name: 'Race', exact: true }).click(); await p.getByRole('button', { name: 'Build a course' }).waitFor(); assert.deepEqual(await p.locator('.course b').allTextContents(), await p.evaluate(() => window.__fpv.tracks));
  },
  async 'Missions: build with the mouse and the keyboard, get a warning, save, fly, and change'() {
    const p = await page(); await makeMission(p, 'Fly to a point', 'Bring a parcel', 'Land on a pad'); const tasks = async () => (await saved(p)).missionDraft.tasks; assert.deepEqual((await tasks()).map((t) => t.kind), ['fly', 'parcel', 'land']);
    const old = (await tasks())[0].at, a = await taskAt(p, 0); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(a[0] + 40, a[1] + 10, { steps: 4 }); await p.mouse.up(); await p.getByText('1. Fly to a point').waitFor(); assert.ok((await tasks())[0].at[0] > old[0]);
    await p.locator('.sheet').focus(); await p.keyboard.press('ArrowLeft'); const x = (await tasks())[0].at[0]; await p.keyboard.press('Control+z'); assert.ok(Math.abs((await tasks())[0].at[0] - x - 0.5) < 0.01); await p.keyboard.press('Control+z'); assert.deepEqual((await tasks())[0].at, old);
    await p.getByRole('button', { name: 'Task after' }).click(); await p.getByRole('button', { name: 'Do this task earlier' }).click(); assert.deepEqual((await tasks()).map((t) => t.kind), ['parcel', 'fly', 'land']); await button(p, 'Undo'); await p.getByRole('button', { name: 'More time for the third star' }).click(); assert.ok((await saved(p)).missionDraft.par > 0);
    await p.evaluate(() => { const e = window.__fpv.missions.builder.edit; e.pick(2); e.mark(); e.move(0, 62); }); await p.locator('.note.bad', { hasText: 'Task 3 stands inside something solid' }).waitFor(); await button(p, 'Undo'); await p.waitForFunction(() => !document.querySelector('.note.bad'));
    await p.getByLabel('Name of the mission').fill('<img src=x onerror=alert(1)>'); await button(p, 'Save'); await p.getByText('Saved in My missions').waitFor(); await button(p, 'Back'); await p.reload(); await button(p, 'Jobs and games'); await p.locator('.own .course').click(); assert.equal(await p.locator('.scroll img').count(), 0); await p.locator('h2', { hasText: '<img src=x' }).waitFor();
    const before = await saved(p); await button(p, 'Fly'); assert.equal((await state(p)).runner.step, 'arm'); await p.evaluate(() => window.__fpv.skip(150)); await p.getByRole('button', { name: 'Fly it again' }).waitFor(); assert.equal(await p.locator('.card .stars .on').count(), 3); assert.equal(await p.locator('.card img').count(), 0);
    const now = await saved(p); for (const k of ['stars', 'best', 'badges', 'deliveries', 'jobDays', 'coach']) assert.deepEqual(now[k], before[k], k); assert.equal(Object.values(now.missionBest)[0].stars, 3);
    await p.locator('.card').getByRole('button', { name: 'Back' }).click(); await p.getByText('Your best time').waitFor(); await button(p, 'Change'); await p.locator('.builder').waitFor(); await button(p, 'Add a task'); await button(p, 'Collect coins'); await button(p, 'Fly'); await p.keyboard.press('Escape'); assert.equal(await p.getByText('Watch the demo').filter({ visible: true }).count(), 0); await button(p, 'Leave'); await p.locator('.builder').waitFor(); assert.equal((await tasks()).length, 4);
    await button(p, 'Back'); p.on('dialog', (d) => d.accept()); await p.locator('.own .course').click(); await button(p, 'Delete'); await p.getByRole('heading', { name: 'My missions' }).waitFor(); assert.equal((await saved(p)).missions.length, 0);
  },
  async 'Missions on a small phone: add with taps, drag with a finger, everything on the screen'() {
    for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
      const p = await page({ viewport, hasTouch: true, isMobile: true }), cdp = await p.context().newCDPSession(p), touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); await makeMission(p, 'Fly to a point', 'Collect coins', 'Take a photo');
      const at = async (i) => (await saved(p)).missionDraft.tasks[i].at, old = await at(2), from = await taskAt(p, 2); await touch('touchStart', from); for (let i = 1; i < 5; i++) await touch('touchMove', [from[0] - 8 * i, from[1] + 3 * i]); await touch('touchEnd'); assert.ok((await at(2))[0] < old[0]);
      const out = await p.evaluate(() => [...document.querySelectorAll('.builder header button, .builder header input, .tools .row button, .zoom button')].filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth + 0.5 || b.top < 0 || b.bottom > innerHeight + 0.5; }).map((e) => e.textContent)); assert.deepEqual(out, []); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await p.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().height > 160)); await button(p, 'Fly'); await p.locator('.task', { hasText: '1/' }).waitFor(); assert.deepEqual(await overlaps(p), []);
    }
  },
  async 'Missions: a link opens for somebody else, and broken or hostile links do no harm'() {
    const p = await page(); await makeMission(p, 'Fly to a point', 'Charge', 'Take a photo'); await p.getByLabel('Name of the mission').fill('<b>Trip</b> मेरा'); await button(p, 'Share'); const link = await p.getByLabel('Link', { exact: true }).inputValue(); assert.ok(link.includes('#mission='));
    const q = await page(); await q.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { hover: 2 }, badges: ['x'] }))); await q.reload(); const before = await saved(q); await q.evaluate((l) => { location.hash = l.split('#')[1]; }, link); await q.getByText('A mission from a link').waitFor(); await q.locator('h2', { hasText: '<b>Trip</b> मेरा' }).waitFor(); assert.equal(await q.locator('h2 b').count(), 0); assert.equal(await q.evaluate(() => location.hash), '');
    await button(q, 'Fly'); await q.evaluate(() => window.__fpv.skip(150)); await q.getByRole('button', { name: 'Fly it again' }).waitFor(); const after = await saved(q); assert.deepEqual([after.stars, after.badges, after.missions ?? [], after.missionBest ?? {}], [before.stars, before.badges, [], {}]);
    await q.locator('.card').getByRole('button', { name: 'Back' }).click(); await button(q, 'Keep it'); await q.getByRole('button', { name: 'Change', exact: true }).waitFor(); assert.equal((await saved(q)).missions.length, 1);
    const pack = (v) => Buffer.from(JSON.stringify(v)).toString('base64url'), task = [0, 0, 40, -200, 0, 40, -200, 0, 20, 0];
    for (const bad of ['AAAA', '%3Cscript%3Ealert(1)%3C/script%3E', pack([1, '__proto__', 'x', 90, [task]]), pack([1, 'field', 'x', 1e9, [task]]), pack([1, 'field', 'x', 90, [[0, 1e300, 40, 0, 0, 40, 0, 0, 20, 0]]]), pack([1, 'field', 'x', 90, Array(500).fill(0)]), 'A'.repeat(200000)]) { await q.evaluate((b) => { location.hash = `mission=${b}`; }, bad); await q.getByText('No mission in this link').waitFor(); await button(q, 'OK'); }
    // Right in every number, but inside the school: it opens, with a warning, and flies without an error.
    const wall = pack([1, 'field', '"><script>alert(1)</script>'.slice(0, 30), 90, [[0, 0, 30, 620, 0, 30, 620, 0, 20, 0]]]); await q.evaluate((b) => { location.hash = `mission=${b}`; }, wall); await q.locator('.warnbox', { hasText: 'stands inside something solid' }).waitFor(); await button(q, 'Fly'); await q.evaluate(() => window.__fpv.skip(20)); assert.equal((await state(q)).kind, 'lesson');
    await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ missions: [{ id: 'x', map: 'nowhere', tasks: 5 }, null, 7], missionDraft: { map: 'field', tasks: 'no' }, missionBest: 4 }))); await p.reload(); await button(p, 'Jobs and games'); await p.getByRole('button', { name: 'Build a mission' }).waitFor(); assert.equal(await p.locator('.own .course').count(), 0);
  },
  async 'Copy the pilot: watch, fly, and keep the best points'() {
    const p = await page(); await button(p, 'Challenges'); await p.locator('.map', { hasText: 'Copy the pilot' }).click(); await p.locator('.copy', { hasText: 'Out and back' }).click(); await p.locator('.task', { hasText: 'Watch' }).waitFor(); await p.evaluate(() => { const f = window.__fpv.mode(); while (f.phase === 'watch') window.__fpv.fly(); }); await p.locator('.task', { hasText: 'Your turn' }).waitFor();
    await p.keyboard.press('r'); await p.waitForFunction(() => window.__fpv.mode().phase === 'watch'); await p.keyboard.press('r'); await p.waitForFunction(() => window.__fpv.mode().phase === 'fly');
    await p.evaluate(() => { const { mode, drone: d, fly } = window.__fpv, f = mode(); d.armed = true; f.started = true; for (let i = 0; i < 60000 && !f.result; i++) { d.pos.copy(f.track.path[Math.min(f.track.path.length - 1, Math.round(f.clock * 10))]); d.vel.set(0, 0, 0); d.onGround = false; fly(); } });
    await p.getByText('Just like the pilot').waitFor(); assert.ok((await saved(p)).scores['copy-out-help'] > 85); await button(p, 'All challenges'); await p.locator('.map', { hasText: 'Flown: 1 of 6' }).waitFor();
  },
  async 'Friends: tag on two screens, passed on, and a pilot who leaves'() {
    const a = await page(), b = await page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); await connect(a, b, `${url}&norender`); await button(a, 'Tag'); await b.getByText('Tag at School ground, 3 minutes').waitFor(); await b.getByRole('button', { name: 'Ready', exact: true }).tap(); await button(a, 'Start');
    const tag = (p) => p.evaluate(() => window.__fpv.friends.room.tag), hold = (p, x) => p.evaluate((x) => { const d = window.__fpv.drone; d.armed = true; d.onGround = false; clearInterval(window.held); window.held = setInterval(() => { d.pos.set(x, 6, -10); d.vel.set(0, 0, 0); d.crashed = false; }, 5); }, x);
    await b.locator('.count span', { hasText: '"it" first' }).waitFor(); assert.deepEqual(await overlaps(b), []); await a.waitForFunction(() => window.__fpv.friends.room.goAt < performance.now()); await hold(a, 0); await hold(b, 30); const first = (await tag(a)).it; assert.equal((await tag(b)).it, first);
    await a.waitForTimeout(8200); assert.equal((await tag(a)).it, first); await hold(b, 1); for (const p of [a, b]) await p.waitForFunction((f) => window.__fpv.friends.room.tag.it !== f, first); await hold(b, 30); assert.equal((await tag(a)).it, (await tag(b)).it); await b.locator('.mates .it').waitFor(); assert.deepEqual(await overlaps(b), []);
    await b.locator('.touchbar').getByRole('button', { name: 'Menu' }).tap(); await b.getByText('you are out of this game').waitFor(); await b.getByRole('button', { name: 'Leave' }).tap(); await a.getByRole('heading', { name: 'Results' }).waitFor(); assert.match(await a.locator('.places li').first().textContent(), /1st.*Asha.*"it" for/); assert.match(await a.locator('.places li').last().textContent(), /Ravi.*Left early/);
  },
  async 'Free flight: Fly is on the screen at once and names the map and the drone'() {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 780 }, { width: 667, height: 375 }]) {
      const p = await page({ viewport }); await p.getByRole('button', { name: 'Free flight', exact: true }).click(); await p.locator('.map', { hasText: 'House and garden' }).click(); await p.locator('.launch', { hasText: 'House and garden' }).getByText('Tiny whoop').waitFor();
      const b = await p.locator('.launch .btn').boundingBox(); assert.ok(b.y + b.height <= viewport.height && b.x + b.width <= viewport.width); await p.locator('.launch .btn').click(); assert.equal((await state(p)).race.map, 'house');
    }
  },
  async 'A map can suggest a drone, and the pilot can change it'() {
    const p = await page(), map = (n) => p.locator('.map', { has: p.locator('b', { hasText: new RegExp(`^${n}$`) }) }).click(), on = () => p.locator('.field', { hasText: 'Drone' }).locator('button[aria-pressed=true]').textContent();
    await p.getByRole('button', { name: 'Free flight', exact: true }).click(); assert.equal(await on(), '5-inch trainer'); await map('House and garden'); assert.equal(await on(), 'Tiny whoop'); await p.getByText('tiny whoop suits this place').waitFor();
    await map('Farm'); assert.equal(await on(), '5-inch trainer'); await map('House and garden'); await p.getByRole('button', { name: '5-inch racer' }).click(); assert.equal(await on(), '5-inch racer'); await map('Farm'); assert.equal(await on(), '5-inch racer');
  },
  async 'Crash: a race lap starts again from the beginning, and Menu can be clicked'() {
    const p = await page(); await openLesson(p, 'Race lap'); await until(p, 's.gate >= 3');
    await p.evaluate(() => { const d = window.__fpv.drone; d.crashed = true; d.armed = false; window.__fpv.skip(2); });
    await p.getByText('From the start again').waitFor(); assert.equal((await state(p)).runner.gate, 0);
    await p.locator('.views .menu').click(); await p.getByRole('button', { name: 'Leave' }).click(); await p.locator('.lesson', { hasText: 'Race lap' }).click(); await p.getByText('after a crash it starts again').waitFor();
  },
  async 'Behind: the camera stays close at speed, and the guides can be switched off'() {
    const p = await page(); await p.getByRole('button', { name: 'Free flight', exact: true }).click(); await p.locator('.launch .btn').click(); await p.getByRole('button', { name: 'Behind', exact: true }).click();
    const look = () => p.evaluate(async () => { const f = window.__fpv, d = f.drone; d.armed = true; for (let i = 0; i < 25; i++) { d.onGround = false; d.pos.y = 20; d.vel.set(0, 0, -15); await new Promise(requestAnimationFrame); } return { far: f.view.camera.position.distanceTo(d.pos), ring: f.view.level.visible, line: f.view.drop.visible }; });
    const a = await look(); assert.ok(a.far > 0.8 && a.far < 2.4, `camera ${a.far} m away`); assert.ok(a.ring && a.line);
    // A quick turn: the camera goes round the drone, not over it.
    const near = await p.evaluate(async () => { const f = window.__fpv, d = f.drone; let n = 9; for (let i = 0; i < 30; i++) { d.onGround = false; d.pos.y = 20; d.vel.set(0, 0, 0); d.pose(0, Math.PI, 0); await new Promise(requestAnimationFrame); const c = f.view.camera.position; n = Math.min(n, Math.hypot(c.x - d.pos.x, c.z - d.pos.z)); } return n; }); assert.ok(near > 0.8, `passed ${near} m from the drone`);
    await p.getByRole('button', { name: 'FPV', exact: true }).click(); assert.equal((await look()).ring, false);
    await openMenuFrom(p); await p.getByRole('button', { name: 'Settings', exact: true }).click(); await p.locator('.field', { hasText: 'Flight guides' }).getByRole('button', { name: 'Off' }).click();
    await p.getByRole('button', { name: 'Free flight', exact: true }).click(); await p.locator('.launch .btn').click(); await p.getByRole('button', { name: 'Behind', exact: true }).click(); assert.equal((await look()).ring, false);
  },
  async 'Gates: green in front, red behind, and the wrong side is explained'() {
    const p = await page(); await openCourse(p, 'Race track');
    const fly = (from, to) => p.evaluate(async ([from, to]) => { const f = window.__fpv, d = f.drone; d.armed = true; for (const [x, z] of [[25, from], [0, from], [0, to]]) { d.onGround = false; d.crashed = false; d.pos.set(x, 1.6, z); d.vel.set(0, 0, 0); f.fly(); } }, [from, to]);
    await fly(-15, -13); await p.locator('.osd-warn', { hasText: 'red side' }).waitFor(); assert.equal((await state(p)).race.gate, 0);
    await fly(-13, -15); assert.equal((await state(p)).race.gate, 1);
  },
  async 'Small phone: the instructions shrink by themselves, and a tap brings them back'() {
    for (const viewport of [{ width: 568, height: 320 }, { width: 360, height: 640 }]) {
      const p = await page({ viewport, hasTouch: true, isMobile: true }); await openJob(p, 'Map a field'); await p.waitForTimeout(100); await p.evaluate(() => window.__fpv.skip(4)); const card = p.locator('.task'), part = async () => (await card.boundingBox()).height / viewport.height;
      await card.locator('.do').waitFor(); assert.ok(await part() < 0.42, `full card ${await part()}`); await p.locator('.task.mini').waitFor(); assert.ok(await part() < 0.2, `small card ${await part()}`); assert.equal(await card.locator('.do').isVisible(), false);
      await card.tap(); await card.locator('.do').waitFor(); assert.deepEqual(await overlaps(p), []);
    }
  },
  async 'Crosshair: the colour can be changed while flying, and is kept'() {
    const p = await page(); await p.getByRole('button', { name: 'Free flight', exact: true }).click(); await p.locator('.launch .btn').click();
    // The colour of the middle of the screen, where nothing else is drawn on this layer.
    const middle = () => p.evaluate(async () => { await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); const c = document.getElementById('hud'), k = c.width / innerWidth; return [...c.getContext('2d').getImageData(Math.round(innerWidth / 2 * k), Math.round(innerHeight / 2 * k), 1, 1).data].slice(0, 3); });
    assert.deepEqual(await middle(), [255, 250, 240]); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'pink', exact: true }).click(); await p.getByRole('button', { name: 'Continue' }).click(); assert.deepEqual(await middle(), [255, 95, 210]);
    await p.reload(); await p.getByRole('button', { name: 'Settings', exact: true }).click(); assert.equal(await p.getByRole('button', { name: 'pink', exact: true }).getAttribute('aria-pressed'), 'true');
  },
  async 'Replay: offered after a crash, never in the way, watched with a key, and it ends by itself'() {
    const p = await page(); await button(p, 'Free flight'); await p.locator('.launch .btn').click(); await smash(p);
    await p.locator('.offer', { hasText: 'It came down too fast' }).getByText('Press V').waitFor(); assert.equal((await state(p)).paused, false);
    // Nobody touches anything: the flight starts again as always, and flying takes the offer away.
    await p.waitForFunction(() => !window.__fpv.drone.crashed); assert.equal(await p.locator('.offer').count(), 1); await p.keyboard.press('Space'); await p.locator('.offer').waitFor({ state: 'detached' });
    await p.keyboard.press('v'); assert.equal(await p.locator('.replay').count(), 0);
    await smash(p); await p.keyboard.press('v'); await p.locator('.replay', { hasText: 'Slow motion' }).waitFor(); assert.equal((await state(p)).paused, true); assert.equal(await p.locator('.views').isVisible(), false);
    await p.locator('.replay').waitFor({ state: 'detached', timeout: 20000 }); assert.equal((await state(p)).paused, false); await p.waitForFunction(() => !window.__fpv.drone.crashed);
    // Later it is still in the menu, and goes back there.
    await p.keyboard.press('Escape'); await button(p, 'Watch the last crash'); await p.locator('.replay').getByRole('button', { name: 'Back' }).click(); await p.getByRole('heading', { name: 'Paused' }).waitFor(); assert.equal((await state(p)).paused, true);
    await button(p, 'Leave'); assert.equal((await saved(p)).coach.n.descent, 2);
  },
  async 'Replay: a radio pilot watches it with the stick, and holding on during the crash does not count'() {
    const p = await page({}, RADIO), roll = (v) => p.evaluate((x) => { window.pad.axes[0] = x; }, v); await openLesson(p, 'Hold a hover'); await roll(1); await p.waitForTimeout(100);
    await smash(p); await p.locator('.offer', { hasText: 'let go of the right stick' }).or(p.locator('.offer', { hasText: 'Let go of the right stick' })).waitFor(); await p.waitForTimeout(900); assert.equal(await p.locator('.replay').count(), 0);
    await roll(0); await p.waitForTimeout(250); await roll(1); await p.locator('.replay').waitFor(); await roll(0);
    await p.evaluate(() => { window.pad.axes[4] = 1; }); await p.locator('.replay').waitFor({ state: 'detached' }); assert.equal((await state(p)).paused, false);
  },
  async 'Replay: not in a demo, a cup or a challenge'() {
    const p = await page(); await p.locator('.lesson', { has: p.locator('b', { hasText: 'Hold a hover' }) }).click(); await button(p, 'Show me first'); await smash(p); assert.equal(await p.locator('.offer').count(), 0); await openMenuFrom(p);
    await button(p, 'Challenges'); await p.locator('.map', { hasText: 'Landing roulette' }).click(); await button(p, 'Start'); await smash(p); assert.equal(await p.locator('.offer').count(), 0); await openMenuFrom(p);
    await enterCup(p);
    // The drone is held still until the countdown is over.
    await p.waitForFunction(() => window.__fpv.state().race.cup > 0); await smash(p); assert.equal(await p.locator('.offer').count(), 0);
  },
  async 'Phone: the replay, its offer and the flight mode fit every screen'() {
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 780 }, { width: 568, height: 320 }, { width: 844, height: 390 }]) {
      const p = await page({ viewport, hasTouch: true, isMobile: true }), size = `${viewport.width}x${viewport.height}`; await openJob(p, 'Slalom'); await smash(p);
      await p.locator('.offer').waitFor(); assert.deepEqual(await clear(p, '.offer'), [], `offer ${size}`); assert.ok(await p.locator('.osd .mode').isVisible()); await p.getByRole('button', { name: 'Watch the replay' }).tap();
      await p.locator('.replay').waitFor(); assert.deepEqual(await clear(p, '.replay'), [], `replay ${size}`); await p.getByRole('button', { name: 'Fly on' }).tap(); await p.locator('.replay').waitFor({ state: 'detached' });
    }
  },
  async 'Coach: one suggestion with a reason, on the Lessons page and once after a mission, and it can be dismissed'() {
    const p = await page(); assert.equal(await p.locator('.advice').count(), 0);
    await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { hover: 2 }, coach: { n: { gates: 5, side: 4 } } }))); await p.reload();
    assert.equal(await p.locator('.advice').count(), 1); await p.locator('.advice', { hasText: 'You often miss rings and gates.' }).getByText('Smooth turns').waitFor();
    for (const n of [1, 0]) { await openLesson(p, 'Take off and land'); await until(p, 's.done'); assert.equal(await p.locator('.card .advice').count(), n); await button(p, 'All lessons'); assert.equal(await p.locator('.advice').count(), 1); }
    await p.locator('.advice').getByRole('button', { name: 'Not now' }).click(); assert.equal(await p.locator('.advice').count(), 0); await p.reload(); assert.equal(await p.locator('.advice').count(), 0);
  },
  async 'Acro: named on the start page, chosen for a game, shown in flight, and with its own best time'() {
    const p = await page(); await button(p, 'Acro: hold it level'); await p.getByRole('heading', { name: 'Acro: hold it level' }).waitFor(); assert.equal(await p.locator('.seg').count(), 0);
    await openJob(p, 'Coin rush'); await p.locator('.osd .mode', { hasText: 'Self-level' }).waitFor(); await until(p, 's.done'); await button(p, 'All jobs and games');
    await p.locator('.lesson', { hasText: 'Coin rush' }).click(); await button(p, 'Acro'); await p.getByText('Acro: you level the drone').waitFor(); assert.equal(await p.getByText('Your best').count(), 0);
    await button(p, 'Start'); await p.locator('.osd .mode[data-mode=acro]', { hasText: 'Acro' }).waitFor(); await until(p, 's.done'); await button(p, 'All jobs and games'); const s = await saved(p); assert.ok(s.best.coins > 0 && s.best['coins:acro'] > 0 && s.best.coins !== s.best['coins:acro']);
    await p.reload(); await button(p, 'Jobs and games'); await p.locator('.lesson', { hasText: 'Coin rush' }).click(); await p.getByText('Your best in acro').waitFor(); await button(p, 'Back'); await p.locator('.lesson', { hasText: 'Bullseye' }).click(); assert.equal(await p.locator('.seg').count(), 0);
  },
  async 'Drill: the picture goes, the height stays, and the ground view still works'() {
    const p = await page(); await openJob(p, 'Lost picture'); await until(p, 's.index === 1 && s.hold > 0'); await p.evaluate(() => { const f = window.__fpv; for (let i = 0; i < 99 && !document.body.dataset.x; i++) { f.skip(0.1); if (f.state().runner.blind) document.body.dataset.x = 1; } });
    await p.waitForFunction(() => document.body.classList.contains('blind')); assert.ok(await p.locator('.osd.bl').isVisible()); await p.keyboard.press('c'); await p.keyboard.press('c'); await p.waitForFunction(() => !document.body.classList.contains('blind'));
  },
  async 'Camera tilt: keys, direction pad, screen buttons and an untouched knob'() {
    const free = async (p) => { await button(p, 'Free flight'); await button(p, 'Camera drone'); await button(p, 'Fly'); }, tilt = (p) => p.evaluate(() => window.__fpv.drone.camera);
    const k = await page(); await free(k); assert.equal(await tilt(k), 0); await k.keyboard.down('z'); await k.waitForFunction(() => window.__fpv.drone.camera < -15); await k.keyboard.up('z'); await k.keyboard.down('q'); await k.waitForFunction(() => window.__fpv.drone.camera > 5); await k.keyboard.up('q');
    await k.keyboard.press('m'); await k.getByText('always levels itself').waitFor(); assert.equal(await k.evaluate(() => window.__fpv.drone.mode), 'angle');
    const x = await page({}, ['Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', [0, 0, 0, 0], 17, 'standard']); await free(x); await x.evaluate(() => { window.pad.buttons[13].value = 1; }); await x.waitForFunction(() => window.__fpv.drone.camera < -15);
    const t = await page({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }); await free(t); const down = t.getByRole('button', { name: 'Camera down' }); await down.waitFor(); const b = await down.boundingBox(); await t.mouse.move(b.x + 20, b.y + 20); await t.mouse.down(); await t.waitForFunction(() => window.__fpv.drone.camera < -10); await t.mouse.up(); await t.waitForTimeout(600); const at = await tilt(t); await t.waitForTimeout(300); assert.ok(Math.abs(await tilt(t) - at) < 0.5);
    const r = await page({}, RADIO); await r.evaluate(() => { const i = window.__fpv.input; i.useMap({ ...i.map, tilt: { kind: 'dial', src: { k: 'a', i: 6 }, down: 1, up: -1 } }); }); await free(r); await r.waitForTimeout(400); assert.equal(await tilt(r), 0); await r.evaluate(() => { window.pad.axes[6] = 1; }); await r.waitForFunction(() => window.__fpv.drone.camera < -80);
  },
  async 'Cinematic: opens in FPV, a film ends with reasons in words, and the score is kept'() {
    const p = await page(); await button(p, 'Challenges'); await p.locator('.map', { hasText: 'Cinematic' }).click(); await p.locator('.map', { hasText: 'Village morning' }).click(); assert.equal((await state(p)).camera, 'fpv');
    await p.evaluate(() => { const { fly, drone: d, mode, input } = window.__fpv, f = mode(); f.started = true; f.reset(); d.freeze = 0; input.sticks.throttle = 0.5; for (let i = 0; i < 3000 && f.stage !== 'film'; i++) { d.camera = -7; fly(); } const r = f.reel; if (!r) throw new Error(f.text); for (let i = 0; i < 2500; i++) fly(); f.reels.push(r, r, r); f.reel = null; f.finish(); fly(); });
    await p.getByText('What cost points').waitFor(); await p.getByText('Too slow').waitFor(); await button(p, 'All challenges'); await p.locator('.map', { hasText: 'Cinematic' }).getByText('Finished: 1 of 3 films').waitFor();
  },
  async 'Weather and traffic: free flight has them, races do not'() {
    const p = await page(); await button(p, 'Free flight'); await p.locator('.map').getByText('Railway station', { exact: true }).click(); await button(p, 'Rain'); await button(p, 'Fly');
    const seen = () => p.evaluate(() => { const v = window.__fpv.view; return { fog: v.scene.fog.density, wet: document.querySelector('.wet').style.display !== 'none', wind: window.__fpv.drone.wind.length() }; });
    await p.waitForTimeout(400); const rain = await seen(); assert.ok(rain.wet && rain.wind > 1 && rain.fog > 0.005);
    await p.evaluate(() => { const { drone: d, fly } = window.__fpv; d.pos.set(15, 2.6, 8); d.vel.set(0, 0, 0); for (let i = 0; i < 6750; i++) { d.freeze = 9; fly(); } }); await p.getByText('Look out: train!').waitFor();
    await openMenuFrom(p); await p.reload(); await button(p, 'Free flight'); assert.equal(await p.getByRole('button', { name: 'Rain', exact: true }).getAttribute('aria-pressed'), 'true');
    await button(p, 'Race'); await p.waitForTimeout(100); await button(p, 'Lessons'); await openLesson(p, 'Take off and land'); await p.waitForTimeout(300); const lesson = await seen(); assert.ok(!lesson.wet && lesson.wind === 0 && lesson.fog < 0.003);
  },
  async 'Career: a contract pays, a crash needs a repair, leaving costs reputation, and the mission itself stays free'() {
    const p = await page(), saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('fpv-school-v1')).modes.career), at = async (offers, more = {}) => { await p.evaluate(([offers, more]) => { const k = 'fpv-school-v1', s = JSON.parse(localStorage.getItem(k) ?? '{}'); s.modes = { ...s.modes, career: { v: 1, seed: 5, money: 500, rep: 30, offers, ...more } }; localStorage.setItem(k, JSON.stringify(s)); }, [offers, more]); await p.reload(); await career(p); };
    await career(p); await p.getByText('What to do now').waitFor(); assert.equal(await p.locator('.offer-card').count(), 3); await at(['medicine-fast', 'spot-show', 'tank-roof']);
    // Watching costs nothing.
    await p.locator('.offer-card', { hasText: 'Medicine' }).click(); await p.getByText('Under 90 seconds').waitFor(); await button(p, 'Show me first'); await openMenuFrom(p); assert.equal((await saved()).flights, 0);
    await p.locator('.offer-card', { hasText: 'Medicine' }).click(); await button(p, 'Fly this contract'); await p.evaluate(() => window.__fpv.skip(100)); await p.getByText('Very good work').waitFor(); assert.equal(await p.locator('.card .stars i.on').count(), 3);
    await button(p, 'Back to my business'); let s = await saved(); assert.deepEqual([s.money, s.rep, s.flights, s.offers.length], [1100, 33, 1, 3]); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('fpv-school-v1')).stars.medicine), 3);
    // A crash is written down at once, also when the page is closed.
    await at(['medicine-fast', 'spot-show', 'tank-roof']); await p.locator('.offer-card', { hasText: 'Medicine' }).click(); await button(p, 'Fly this contract'); await smash(p); assert.equal((await saved()).damage.trainer, 1);
    await openMenuFrom(p); s = await saved(); assert.deepEqual([s.money, s.rep, s.flights], [500, 28, 1]); await p.getByRole('heading', { name: 'Repair the trainer' }).waitFor(); await button(p, 'Repair for Rs 120'); await p.getByText('is repaired').waitFor(); assert.equal((await saved()).money, 380);
    // Without money there is still a way on, and a drone that is missing is explained.
    await at(['spot-show', 'medicine-post', 'tank-roof'], { money: 0, damage: { trainer: 3 } }); await button(p, 'Repair for free'); await p.locator('.offer-card', { hasText: 'Water tank' }).click(); await p.getByText('You need the heavy lifter', { exact: true }).waitFor(); assert.equal(await p.getByRole('button', { name: 'Fly this contract' }).count(), 0);
    await openJob(p, 'Water tank to the roof'); assert.equal((await state(p)).kind, 'lesson'); await openMenuFrom(p); assert.equal((await saved()).flights, 0);
  },
  async 'Career: damaged data, starting again, and delete progress'() {
    const p = await page(), put = async (modes) => { await p.evaluate((m) => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { spot: 2 }, modes: m })), modes); await p.reload(); await career(p); }, saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('fpv-school-v1')));
    for (const bad of [null, 5, { career: 'x' }, { career: { v: 1, money: 'a', offers: [1, 'no'], owned: 3, damage: null } }]) { await put(bad); assert.equal(await p.locator('.offer-card').count(), 3); }
    await put({ career: { v: 1, seed: 3, money: 9000, rep: 50, flights: 12, owned: ['whoop'] } }); await p.getByRole('button', { name: 'Buy the camera drone' }).last().click(); await p.getByText('You bought the camera drone').waitFor(); assert.equal((await saved()).modes.career.money, 2000);
    p.once('dialog', (d) => d.accept()); await button(p, 'Start the career again'); await p.getByText('A new career begins').waitFor(); let s = await saved(); assert.deepEqual([s.modes.career.money, s.modes.career.owned, s.stars.spot], [500, [], 2]);
    await put({ career: { v: 1, seed: 3, money: 9000, rep: 50, flights: 12 } }); await button(p, 'Settings'); p.once('dialog', (d) => { assert.match(d.message(), /your career/); return d.accept(); }); await button(p, 'Delete my stars and times'); s = await saved(); assert.deepEqual([s.modes, s.stars], [{}, {}]);
  },
  async 'Career: the pages and a flight fit small phones'() {
    for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
      const p = await page({ viewport, hasTouch: true, isMobile: true }), fits = async (what) => assert.ok(await p.evaluate(() => { const s = document.querySelector('.scroll'); return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), `${what} ${viewport.width}`);
      await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ modes: { career: { v: 1, seed: 5, money: 104500, rep: 60, flights: 30, owned: ['whoop', 'camera'], damage: { camera: 2 }, offers: ['medicine-fast', 'jeep-film', 'village-map'] } } }))); await p.reload(); await career(p); await fits('home');
      await p.locator('.offer-card', { hasText: 'Map a village' }).click(); await fits('contract'); await button(p, 'Back'); await p.locator('.offer-card', { hasText: 'Medicine' }).click(); await button(p, 'Fly this contract'); await p.waitForTimeout(150); assert.deepEqual(await overlaps(p), []);
      await p.evaluate(() => window.__fpv.skip(100)); await p.getByRole('button', { name: 'Back to my business' }).waitFor(); assert.ok(await p.evaluate(() => document.querySelector('.card').scrollWidth <= innerWidth));
    }
  },
  async 'Hindi changes the page as it stands, and is kept'() {
    const p = await page(), root = () => p.evaluate(() => document.documentElement.lang); assert.equal(await root(), 'en'); assert.equal(await p.locator('.offer-lang').count(), 0);
    await p.locator('.lesson', { hasText: 'Take off and land' }).click(); await p.evaluate(() => { window.stayed = true; });
    await p.locator('.lang button').click(); await p.getByRole('heading', { name: 'उड़ान भरें और उतरें' }).waitFor(); assert.equal(await root(), 'hi'); assert.ok(await p.evaluate(() => window.stayed));
    await button(p, 'शुरू करें'); await p.locator('.task .do', { hasText: 'Space दबाकर मोटर चालू करें' }).waitFor();
    // The rules still speak English: the coach line turns green on "Good".
    await p.evaluate(() => { while (!/^Good/.test(window.__fpv.state().runner.coach)) window.__fpv.skip(0.1); }); await p.locator('.coach.good', { hasText: 'बढ़िया' }).waitFor();
    await p.reload(); await p.getByRole('button', { name: 'पाठ', exact: true }).waitFor(); assert.equal(await root(), 'hi');
    await button(p, 'सेटिंग्स'); await p.locator('.seg').getByRole('button', { name: 'English' }).click(); await p.getByRole('heading', { name: 'Settings' }).waitFor(); assert.equal(await root(), 'en');
  },
  async 'A browser in Hindi is offered Hindi once'() {
    const p = await page({ locale: 'hi-IN' }); await p.locator('.offer-lang').waitFor(); await p.getByRole('heading', { name: 'What each stick does' }).waitFor();
    await p.reload(); await p.waitForSelector('.panel'); assert.equal(await p.locator('.offer-lang').count(), 0);
    const q = await page({ locale: 'hi-IN' }); await q.locator('.offer-lang button').first().click(); await q.getByRole('heading', { name: 'कौन सी स्टिक क्या करती है' }).waitFor(); assert.equal(await q.locator('.offer-lang').count(), 0);
  },
  async 'Every map opens in free flight'() {
    const p = await page();
    await p.getByRole('button', { name: 'Free flight', exact: true }).click();
    const maps = await p.locator('.map b').allTextContents(); assert.ok(maps.length);
    for (const quality of process.env.MEASURE ? ['High', 'Low'].filter((q) => !['High', 'Low'].includes(process.env.MEASURE) || q === process.env.MEASURE) : ['High']) {
      if (quality === 'Low') { await button(p, 'Settings'); await button(p, quality); await button(p, 'Free flight'); }
      for (const m of maps) {
        await p.locator('.map').getByText(m, { exact: true }).click(); await button(p, 'Fly'); await p.waitForTimeout(60);
        if (process.env.MEASURE) {
          const { calls, triangles } = await p.evaluate(() => { window.__fpv.draw(); return window.__fpv.view.renderer.info.render; });
          console.log(quality, m, calls, triangles);
        }
        await openMenuFrom(p);
      }
    }
  },
};
// Three at a time keeps a small laptop responsive.
// Words separated by | pick the tests to run.
const only = process.argv.slice(2).join(' ').split('|');
const queue = Object.entries(tests).filter(([n]) => only.some((w) => n.includes(w))); let failed = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let t; (t = queue.shift()); ) { const at = Date.now(), pages = []; try { await mine.run(pages, t[1]); console.log(`ok    ${t[0]} (${((Date.now() - at) / 1000).toFixed(1)}s)`); } catch (e) { failed++; console.log(`FAIL  ${t[0]}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`); } await Promise.all(pages.map((c) => c.close().catch(() => {}))); }
}));
for (const e of new Set(errors)) { failed++; console.log(`page error: ${e}`); }
await close();
process.exit(failed ? 1 : 0);
