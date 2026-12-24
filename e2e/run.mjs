// Drives the built app through its real interface. The picture is not drawn here, so this runs anywhere in seconds.
import assert from 'node:assert/strict';
import { fakePad, open, RADIO } from './lib.mjs';

const { url, browser, close } = await open();
const errors = [];
async function page(opts = {}, pad) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts });
  const p = await ctx.newPage(); p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (pad) await p.addInitScript(...fakePad(...pad));
  await p.goto(`${url}&norender`); await p.waitForSelector('.panel');
  return p;
}
const state = (p) => p.evaluate(() => window.__fpv.state());
const openLesson = async (p, name) => { await p.locator('.lesson', { has: p.locator('b', { hasText: name }) }).click(); await p.getByRole('button', { name: 'Start', exact: true }).click(); };

/** Holds a height with nothing but the throttle channel, the way a person would. */
const autopilot = (p) => p.evaluate(() => {
  window.goal = null;
  setInterval(() => {
    const d = window.__fpv.drone, a = window.pad.axes; if (window.goal === null) return;
    const v = Math.max(-0.8, Math.min(1.5, (window.goal - d.pos.y) * 1.2)); a[2] = window.goal <= 0 && d.onGround ? -1 : Math.max(-1, Math.min(1, -0.2 + (v - d.vel.y) * 0.35));
  }, 8);
});

const sweep = async (from, to) => {
  const p = await page(); assert.equal(await p.locator('.lesson').count(), 30);
  for (let i = from; i < to; i++) { await p.locator('.lesson').nth(i).click(); await p.getByRole('button', { name: 'Start', exact: true }).click(); await p.waitForTimeout(40); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click(); }
};
const fits = async (viewport) => {
      const p = await page({ viewport, hasTouch: true, isMobile: true }), size = `${viewport.width}x${viewport.height}`;
      for (const t of ['Free flight', 'Controller', 'Settings', 'India rules', 'Lessons']) { await p.getByRole('button', { name: t, exact: true }).click(); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.scroll').scrollWidth <= innerWidth), `${t} ${size}`); }
      for (const name of ['What each stick does', 'Point the nose', 'Emergencies']) {
        await openLesson(p, name); await p.waitForTimeout(120);
        const bad = await p.evaluate(() => {
          const seen = [...document.querySelectorAll('.task, .stick, .touchbar button, .osd, .demo-tag')].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none');
          const box = seen.map((e) => [e.className || e.textContent, e.getBoundingClientRect()]), out = [];
          box.forEach(([n, a], i) => { if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(`${n} off screen`); box.slice(i + 1).forEach(([m, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`${n} over ${m}`); }); });
          return out;
        });
        assert.deepEqual(bad, [], `${name} ${size}`);
        await p.locator('.touchbar').getByRole('button', { name: 'Menu' }).tap(); await p.getByRole('button', { name: 'Leave' }).tap();
      }
};
// Longest first, so that the parallel workers finish together.
const tests = {
  'Phone 375x667: every page fits and nothing overlaps': () => fits({ width: 375, height: 667 }),
  'Phone 390x780: every page fits and nothing overlaps': () => fits({ width: 390, height: 780 }),
  'Phone 667x375: every page fits and nothing overlaps': () => fits({ width: 667, height: 375 }),
  'Phone 844x390: every page fits and nothing overlaps': () => fits({ width: 844, height: 390 }),
  'Lessons 1 to 15 open without an error': () => sweep(0, 15),
  'Lessons 16 to 30 open without an error': () => sweep(15, 30),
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
    await p.locator('.wiz h3', { hasText: 'flight mode' }).waitFor(); await p.getByRole('button', { name: 'Skip' }).click(); await p.getByRole('button', { name: 'Skip' }).click();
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
  async 'Every map opens in free flight'() {
    const p = await page();
    for (const m of ['School ground', 'Race track', 'Unfinished building', 'Mountain valley']) { await p.getByRole('button', { name: 'Free flight', exact: true }).click(); await p.locator('.map', { hasText: m }).click(); await p.getByRole('button', { name: 'Fly', exact: true }).click(); await p.waitForTimeout(60); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click(); }
  },
};
// Three at a time keeps a small laptop responsive.
// Words separated by | pick the tests to run.
const only = process.argv.slice(2).join(' ').split('|');
const queue = Object.entries(tests).filter(([n]) => only.some((w) => n.includes(w))); let failed = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let t; (t = queue.shift()); ) { const at = Date.now(); try { await t[1](); console.log(`ok    ${t[0]} (${((Date.now() - at) / 1000).toFixed(1)}s)`); } catch (e) { failed++; console.log(`FAIL  ${t[0]}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`); } }
}));
for (const e of new Set(errors)) { failed++; console.log(`page error: ${e}`); }
await close();
process.exit(failed ? 1 : 0);
