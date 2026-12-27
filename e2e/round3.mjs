// Pictures of the start screen, mission pages and challenges, in .screenshots/round3/. After a build: node e2e/round3.mjs [name ...]
// Drawing is off until the moment of each picture, because software rendering is slow.
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';
const out = new URL('../.screenshots/round3/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const phone = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true };
const tab = (p, name) => p.getByRole('button', { name, exact: true }).click();
const mission = (name) => async (p) => { await tab(p, 'Jobs and games'); await p.locator('.lesson', { hasText: name }).click(); };
const mode = (name) => async (p) => { await tab(p, 'Challenges'); await p.locator('.map', { hasText: name }).click(); await tab(p, 'Start'); await p.waitForTimeout(400); };
const small = { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true };
const card = (name, what) => async (p) => { await tab(p, 'Challenges'); await p.locator('.map', { hasText: name }).click(); if (what) { await p.locator('.map', { hasText: what }).click(); await p.waitForTimeout(400); } };
/** Hold the drone at a place, looking along a heading, and let the rules run for a moment. */
const hold = (at, heading = 0, view = 'chase', extra = '') => (p) => p.evaluate(([at, heading, view, extra]) => { const { drone: d, fly, mode } = window.__fpv, f = mode(); while (window.__fpv.state().camera !== view) window.__fpv.input.onAction('camera'); d.spawn({ at, heading, air: true }, f.world); for (let i = 0; i < 40; i++) { d.freeze = 9; fly(); } if (extra) new Function('f', 'd', extra)(f, d); for (let i = 0; i < 40; i++) { d.freeze = 9; fly(); } }, [at, heading, view, extra]);
const then = (...steps) => async (p) => { for (const s of steps) await s(p); };
const carry = "const o = f.orders[0], P = d.pos.clone(); d.pos.set(o.at[0], o.at[1] + 1, o.at[2]); f.chosen = o; for (let i = 0; i < 400 && !f.carrying; i++) f.fetch(0.002); d.pos.copy(P); f.load.pos.copy(P); f.load.pos.y -= 1.2;";
const FPV = { view: 'fpv', quality: 'low' };
/** A mission after some seconds of flight by the demo pilot. */
const fly = (name, seconds) => async (p) => {
  await mission(name)(p); await tab(p, 'Start'); await p.evaluate((s) => window.__fpv.skip(s), seconds); await p.waitForTimeout(150);
};
const wide = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
/** Fly on with the demo pilot, then fall out of the sky. `play` opens the replay at this many seconds before the crash. */
const fall = (name, play) => async (p) => {
  await mission(name)(p); await tab(p, 'Start'); await p.waitForTimeout(300);
  await p.evaluate(() => { const f = window.__fpv, d = f.drone; d.freeze = 0; d.vel.set(3, 1, -5); f.input.poll = () => {}; Object.assign(f.input.sticks, { roll: 0.3, pitch: 0.5, yaw: 0, throttle: 0.15 }); for (let i = 0; i < 9000 && !d.crashed; i++) f.fly(); });
  if (play === undefined) return; await p.getByRole('button', { name: 'Watch the replay' }).click(); await p.waitForTimeout(play);
};
const drill = (name, seconds) => async (p) => { await mission(name)(p); await tab(p, 'Start'); await p.evaluate((s) => window.__fpv.skip(s), seconds); };
const chosen = (name, mode) => async (p) => { await mission(name)(p); await tab(p, mode); };
const film = "const k = f.kites.all[f.target].pos; d.pos.set(k.x + 4.6, k.y + 1, k.z + 2.6); d.spawn({ at: d.pos.toArray(), heading: 300, air: true }, f.world); f.started = true;";
const string = "const m = f.kites.all[3].line[5]; d.spawn({ at: [m.x + 2.6, m.y + 0.4, m.z + 0.4], heading: 280, air: true }, f.world); f.started = true;";
/** Watch a flight of Copy the pilot for some seconds, then fly behind it for some more. */
const copyFly = (name, watch, fly = 0) => async (p) => { await p.locator('.copy', { has: p.locator('b', { hasText: new RegExp(`^${name}$`) }) }).click(); await p.waitForTimeout(200); await p.evaluate(([w, n]) => { const { mode, fly, drone: d } = window.__fpv, f = mode(); for (let i = 0; i < w * 500 && f.phase === 'watch'; i++) fly(); if (!n) return; d.armed = true; d.onGround = false; f.started = true; for (let i = 0; i < n * 500 && !f.result; i++) { const q = f.track.path[Math.min(f.track.path.length - 1, Math.max(0, Math.round(f.clock * 10 - 8)))]; d.pos.set(q.x + 0.5, Math.max(0.6, q.y), q.z + 0.6); d.vel.set(0, 0, 0); d.onGround = false; fly(); } }, [watch, fly]); await p.waitForTimeout(200); };
/** Build a mission on a map from these kinds of task. */
const own2 = (map, ...kinds) => async (p) => { await tab(p, 'Jobs and games'); await tab(p, 'Build a mission'); await p.locator('.map', { hasText: map }).click(); await p.waitForTimeout(150); for (const [i, k] of kinds.entries()) { if (i) await tab(p, 'Add a task'); await tab(p, k); } await tab(p, 'All'); await p.waitForTimeout(400); };
const own = (...kinds) => own2('School ground', ...kinds);
const S = {
  delivery: [then(mode('Delivery rush'), hold([-9, 9, 14], 5))], 'delivery-page': [card('Delivery rush')], 'delivery-fpv': [then(mode('Delivery rush'), hold([-9, 2.6, 4], 0, 'fpv'))],
  'delivery-carry': [then(mode('Delivery rush'), hold([20, 14, -20], 0, 'chase', carry))], 'delivery-phone': [then(mode('Delivery rush'), hold([-9, 9, 14], 5)), small],
  survival: [then(mode('Battery run'), hold([0, 4, -4], 0))], 'survival-star': [then(mode('Battery run'), hold([0, 5, -8], 0, 'chase', "f.tasks = 9; f.task = { kind: 'collect', at: [0, 5, -22], items: [[-4, 4, -22], [3, 6, -24], [1, 5, -18]], got: [false, false, false] }; d.charge = 0.2;"))],
  'survival-land': [then(mode('Battery run'), hold([0, 4, -8], 0, 'chase', "f.task = { kind: 'land', at: [0, 0, -18] };")), small], 'survival-end': [async (p) => { await mode('Battery run')(p); await p.evaluate(() => { const m = window.__fpv.mode(); m.started = true; m.tasks = 7; m.crashes = 3; }); await p.getByText('Third crash').waitFor(); }],
  explore: [card('Explore')], 'explore-phone': [card('Explore'), small], 'explore-tank': [then(card('Explore', 'School ground'), hold([52, 7.5, 47], 0))], 'explore-hall': [then(card('Explore', 'Hill fort'), hold([0, 3, -15], 0, 'fpv')), small], 'explore-house': [then(card('Explore', 'House and garden'), hold([4.5, 0.6, -5], 0))],
  precision: [card('Precision')], 'precision-pipes': [then(card('Precision', 'Pipe yard'), hold([0, 2.6, -2], 0))], 'precision-windows': [then(card('Precision', 'Four windows'), hold([0, 2.5, -22], 0))], 'precision-train': [then(card('Precision', 'Empty carriages'), hold([7, 4, -4], 10))],
  'precision-inside': [then(card('Precision', 'Empty carriages'), hold([9, 2.2, -16], 0, 'fpv')), small], 'precision-house': [then(card('Precision', 'Through the house'), hold([0, 1.2, -4], 0))],
  longhaul: [fly('Long haul', 58), {}, { view: 'chase' }], 'longhaul-top': [fly('Long haul', 125), {}, FPV], powercut: [fly('Power cut', 14), {}, FPV], 'powercut-pads': [fly('Power cut', 60), {}, FPV],
  fire: [fly('Fire watch', 4), {}, FPV], 'fire-high': [fly('Fire watch', 4), {}, { ...FPV, quality: 'high' }], hotspot: [fly('Fire watch', 70), {}, FPV], wildlife: [fly('Wildlife count', 2.5), {}, FPV],
  'signal-bad': [fly('Lost signal', 14.5), {}, FPV], 'signal-good': [fly('Lost signal', 30), {}, FPV], bridge: [fly('Bridge check', 4), {}, FPV], patrol: [fly('Night patrol', 4.5), {}, FPV], 'patrol-door': [fly('Night patrol', 33), {}, FPV],
  'patrol-phone': [fly('Night patrol', 4.5), phone, FPV], 'signal-small': [fly('Lost signal', 14.5), { ...phone, viewport: { width: 320, height: 568 } }, FPV],
  'crash-offer': [fall('balloons')], 'crash-offer-small': [fall('balloons'), small], 'crash-offer-wide': [fall('balloons'), wide], replay: [fall('balloons', 2600)], 'replay-small': [fall('balloons', 2600), small], 'replay-wide': [fall('balloons', 2600), wide],
  'acro-page': [chosen('Slalom', 'Acro')], 'acro-page-small': [chosen('Slalom', 'Acro'), small], 'acro-flight': [async (p) => { await chosen('Slalom', 'Acro')(p); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(4)); }], 'acro-flight-wide': [async (p) => { await chosen('Slalom', 'Acro')(p); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(4)); }, wide],
  drills: [async (p) => { await tab(p, 'Jobs and games'); await p.getByRole('heading', { name: 'Emergency drills' }).scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('.scroll').scrollBy(0, 420)); }],
  'drill-motor': [drill('Weak motor', 15)], 'drill-gust': [drill('Sudden gust', 6)], 'drill-battery': [drill('Low battery', 6)], 'drill-picture': [drill('Lost picture', 11)], 'drill-picture-wide': [drill('Lost picture', 11), wide],
  coach: [async (p) => { await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { hover: 2 }, coach: { n: { gates: 5 } } }))); await p.reload(); }, { keep: true }], 'coach-small': [async (p) => { await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { hover: 2 }, coach: { n: { gates: 5 } } }))); await p.reload(); }, { ...small, keep: true }],
  'coach-after': [async (p) => { await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ coach: { n: { gates: 5 } } }))); await p.reload(); await p.locator('.lesson', { hasText: 'Take off and land' }).click(); await tab(p, 'Start'); await p.evaluate(() => window.__fpv.skip(40)); await p.locator('.card').waitFor(); }, { keep: true }],
  kites: [card('Kite festival')], 'kites-phone': [card('Kite festival'), small], 'kites-fly': [then(mode('Kite festival'), hold([10, 26, -40], 300))], 'kites-film': [then(mode('Kite festival'), hold([0, 25, 0], 0, 'fpv', film))], 'kites-string': [then(mode('Kite festival'), hold([0, 25, 0], 0, 'fpv', string)), small],
  'kites-many': [async (p) => { await card('Kite festival')(p); await tab(p, '26 kites'); await tab(p, 'Start'); await p.waitForTimeout(400); await hold([-70, 34, 20], 60)(p); }],
  'kites-sky': [async (p) => { await card('Kite festival')(p); await tab(p, '26 kites'); await tab(p, 'Start'); await p.waitForTimeout(400); await hold([-30, 15, -30], 80, 'fpv')(p); }],
  sweets: [mission('Sweets over the roofs')], floodrescue: [mission('Flood rescue')], 'floodrescue-phone': [mission('Flood rescue'), small],
  copy: [card('Copy the pilot')], 'copy-small': [card('Copy the pilot'), small], 'copy-watch': [then(card('Copy the pilot'), copyFly('Square', 11))], 'copy-watch-small': [then(card('Copy the pilot'), copyFly('Figure eight', 9)), small], 'copy-turn-small': [then(card('Copy the pilot'), copyFly('Square', 60)), small],
  'copy-help': [then(card('Copy the pilot'), copyFly('Square', 60, 6))], 'copy-words-small': [then(card('Copy the pilot'), copyFly('Corners', 60, 6)), small, FPV], 'copy-end-small': [then(card('Copy the pilot'), copyFly('Out and back', 60, 60)), small],
  'own-empty': [own()], 'own-build': [own('Fly to a point', 'Bring a parcel', 'Take a photo', 'Collect coins', 'Charge', 'Land on a pad')], 'own-build-small': [own('Fly to a point', 'Bring a parcel', 'Take a photo'), small], 'own-coins-small': [own('Fly to a point', 'Collect coins'), small], 'own-kinds-small': [own(), small], 'own-wide': [own('Fly to a point', 'Take a photo'), { ...small, viewport: { width: 568, height: 320 } }],
  'own-bad': [then(own('Fly to a point', 'Land on a pad'), (p) => p.evaluate(() => { const b = window.__fpv.missions.builder; b.edit.mark(); b.edit.move(0, 62); }))], 'own-valley': [then(own2('Mountain valley', 'Fly to a point', 'Collect coins', 'Land on a pad'))], 'own-house': [own2('House and garden', 'Fly to a point', 'Collect coins', 'Take a photo'), small],
  'own-page': [then(own('Fly to a point', 'Bring a parcel', 'Land on a pad'), (p) => tab(p, 'Save'), (p) => tab(p, 'Back'), async (p) => { await p.locator('.course', { hasText: 'My mission' }).click(); })], 'own-page-small': [then(own('Fly to a point', 'Bring a parcel', 'Land on a pad'), (p) => tab(p, 'Save'), (p) => tab(p, 'Back'), async (p) => { await p.locator('.course', { hasText: 'My mission' }).click(); }), small],
  'own-list': [then(own('Fly to a point', 'Bring a parcel', 'Land on a pad'), (p) => tab(p, 'Save'), (p) => tab(p, 'Back'), async (p) => p.locator('.own').scrollIntoViewIfNeeded())], 'own-share-small': [then(own('Collect coins'), (p) => tab(p, 'Share')), small],
  'own-fly': [then(own('Collect coins', 'Land on a pad'), (p) => tab(p, 'Fly'), (p) => p.evaluate(() => window.__fpv.skip(9)))], 'own-photo': [then(own('Take a photo'), (p) => tab(p, 'Fly'), (p) => p.evaluate(() => window.__fpv.skip(10))), small, FPV], 'own-done-small': [then(own('Fly to a point', 'Land on a pad'), (p) => tab(p, 'Fly'), (p) => p.evaluate(() => window.__fpv.skip(90))), small],
  home: [async () => {}], search: [mission('Search the earthquake')], coins: [mission('Coin rush')], stock: [mission('Stock check')], phone: [mission('Coin rush'), phone],
  valley: [async (p) => { await tab(p, 'Free flight'); await p.locator('.map', { hasText: 'Mountain valley' }).click(); }],
  night: [async (p) => { await tab(p, 'Free flight'); await tab(p, 'Night'); }],
  crane: [mission('Inspect the harbour crane')], hull: [mission('Check the hull')], containers: [mission('Find the marked containers'), phone], tower: [mission('Tower stack')],
  harbour: [async (p) => { await tab(p, 'Free flight'); await p.locator('.map', { hasText: 'Harbour' }).click(); }],
  challenges: [(p) => tab(p, 'Challenges')], roulette: [mode('Landing roulette')],
  'roulette-end': [async (p) => { await mode('Landing roulette')(p); await p.evaluate(() => { const m = window.__fpv.mode(); m.started = true; m.left = 0.01; }); await p.getByText('Time is up').waitFor(); }],
};
const only = process.argv.slice(2), queue = Object.entries(S).filter(([n]) => !only.length || only.includes(n));
const { url, browser, close } = await open(); let bad = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let s; (s = queue.shift()); ) {
    const [name, [go, { keep, ...opts } = {}, settings = { view: 'chase' }]] = s, ctx = await browser.newContext({ viewport: { width: 1100, height: 620 }, ...opts }), errors = [];
    try {
      const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => errors.push(e.message));
      if (!keep) await p.addInitScript((settings) => localStorage.setItem('fpv-school-v1', JSON.stringify({ settings })), settings);
      await p.goto(`${url}&norender`); await go(p); await p.waitForTimeout(1200);
      const key = await p.evaluate(() => { window.requestAnimationFrame = () => 0; const b = window.__fpv.behind(); window.__fpv.draw(); return b.key; });
      await p.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 80 }); if (errors.length) throw new Error(errors.join('; ')); console.log('saved', name, key);
    } catch (e) { bad++; console.log('FAILED', name, e.message.split('\n')[0]); }
    await ctx.close();
  }
}));
await close(); process.exitCode = bad ? 1 : 0;
