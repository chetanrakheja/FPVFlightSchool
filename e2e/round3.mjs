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
/** Start one film, go to the start of a shot, and film for a moment. */
const film = (name, shot = 0, point = 0, view = 'fpv', extra = '') => then(card('Cinematic', name), (p) => p.evaluate(([shot, point, view, extra]) => {
  const { drone: d, fly, mode, input } = window.__fpv, f = mode(); while (window.__fpv.state().camera !== view) input.onAction('camera');
  f.started = true; f.index = shot; f.reset(); const aim = () => { d.camera = Math.max(-90, Math.min(20, Math.atan2(f.shot.subject[1] - d.pos.y, Math.hypot(f.shot.subject[0] - d.pos.x, f.shot.subject[2] - d.pos.z)) * 57.3)); };
  d.freeze = 0; aim(); input.sticks.throttle = 0.5; for (let i = 0; i < 700; i++) { aim(); fly(); }
  for (let k = 1; k <= point; k++) { const at = f.shot.path[k], s = f.shot.subject; d.spawn({ at, heading: Math.atan2(s[0] - at[0], at[2] - s[2]) * 57.3, air: true }, f.world); d.freeze = 0; aim(); for (let i = 0; i < 60; i++) { aim(); fly(); } }
  if (extra) new Function('f', 'd', 'fly', extra)(f, d, fly); d.freeze = 99;
}, [shot, point, view, extra]));
/** Free flight with one of the drones. */
const free = (drone, at, view = 'chase', heading = 0) => async (p) => { await tab(p, 'Free flight'); await p.getByRole('button', { name: drone, exact: true }).click(); await tab(p, 'Fly'); await p.evaluate(([at, view, heading]) => { const { drone: d, input, fly } = window.__fpv; while (window.__fpv.state().camera !== view) input.onAction('camera'); if (at[1]) d.spawn({ at, heading, air: true }, { heightAt: () => 0 }); for (let i = 0; i < 20; i++) { d.freeze = 9; fly(); } d.camera = -25; }, [at, view, heading]); };
const S = {
  cinematic: [card('Cinematic')], 'cinematic-small': [card('Cinematic'), small], 'film-start': [film('Village morning', 0, 0, 'chase')], 'film-reveal': [film('Village morning', 0, 20), {}, FPV], 'film-tower': [film('Village morning', 2, 12), {}, FPV],
  'film-turbine': [film('Power of the wind', 1, 14), {}, FPV], 'film-ship': [film('Ships and light', 1, 18), {}, { ...FPV, quality: 'high' }], 'film-light': [film('Ships and light', 2, 20, 'chase')],
  'film-lost': [film('Ships and light', 2, 10, 'fpv', "d.spawn({ at: d.pos.toArray(), heading: d.heading + 70, air: true }, f.world); d.freeze = 0; fly();"), {}, FPV],
  'film-phone': [film('Ships and light', 2, 10), small, FPV], 'film-side': [film('Village morning', 1, 14), { ...phone, viewport: { width: 568, height: 320 } }, FPV],
  'film-end': [async (p) => { await film('Village morning', 0, 4)(p); await p.evaluate(() => { const f = window.__fpv.mode(), r = f.reel; f.reels.push(r, r, r); f.reel = null; f.finish(); window.__fpv.fly(); }); await p.getByText('What cost points').waitFor(); }],
  'drone-camera': [free('Camera drone', [0, 2, -4])], 'drone-lifter': [free('Heavy lifter', [0, 3, -4])], 'drone-lifter-ground': [free('Heavy lifter', [0, 0, 0])], 'drone-camera-los': [free('Camera drone', [0, 3, -4], 'los')], 'drone-camera-phone': [free('Camera drone', [0, 3, -4], 'fpv'), small, FPV],
  'free-drones': [async (p) => { await tab(p, 'Free flight'); await p.getByRole('button', { name: 'Heavy lifter', exact: true }).click(); await p.getByRole('button', { name: 'Heavy lifter', exact: true }).scrollIntoViewIfNeeded(); }, small],
  watertank: [fly('Water tank to the roof', 7)], 'watertank-roof': [fly('Water tank to the roof', 34), {}, FPV], turbinepart: [fly('Spare part', 40)], 'turbinepart-fpv': [fly('Spare part', 36), {}, FPV], shipcrate: [fly('Last box', 26)], 'shipcrate-phone': [fly('Last box', 22), phone, FPV],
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
    const [name, [go, opts, settings = { view: 'chase' }]] = s, ctx = await browser.newContext({ viewport: { width: 1100, height: 620 }, ...opts }), errors = [];
    try {
      const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => errors.push(e.message));
      await p.addInitScript((settings) => localStorage.setItem('fpv-school-v1', JSON.stringify({ settings })), settings);
      await p.goto(`${url}&norender`); await go(p); await p.waitForTimeout(1200);
      const key = await p.evaluate(() => { window.requestAnimationFrame = () => 0; const b = window.__fpv.behind(); window.__fpv.draw(); return b.key; });
      await p.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 80 }); if (errors.length) throw new Error(errors.join('; ')); console.log('saved', name, key);
    } catch (e) { bad++; console.log('FAILED', name, e.message.split('\n')[0]); }
    await ctx.close();
  }
}));
await close(); process.exitCode = bad ? 1 : 0;
