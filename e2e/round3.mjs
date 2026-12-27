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
const kiteFilm = "const k = f.kites.all[f.target].pos; d.pos.set(k.x + 4.6, k.y + 1, k.z + 2.6); d.spawn({ at: d.pos.toArray(), heading: 300, air: true }, f.world); f.started = true;";
const kiteString = "const m = f.kites.all[3].line[5]; d.spawn({ at: [m.x + 2.6, m.y + 0.4, m.z + 0.4], heading: 280, air: true }, f.world); f.started = true;";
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
/** Free flight, some seconds later, with the drone held at a place. */
const place = (map, buttons, at, heading, view, seconds = 0) => async (p) => {
  await tab(p, 'Free flight'); await p.locator('.map').getByText(map, { exact: true }).click(); for (const b of buttons) await tab(p, b); await tab(p, 'Fly');
  await p.evaluate(([at, heading, view, seconds]) => { const { drone: d, fly, input } = window.__fpv; while (window.__fpv.state().camera !== view) input.onAction('camera'); d.pos.set(...at); d.q.set(0, Math.sin(-heading * Math.PI / 360), 0, Math.cos(heading * Math.PI / 360)); d.up.set(0, 1, 0); d.forward.set(Math.sin(heading * Math.PI / 180), 0, -Math.cos(heading * Math.PI / 180)); d.vel.set(0, 0, 0); for (let i = 0; i < seconds * 500; i++) { d.freeze = 9; fly(); } d.freeze = 999; }, [at, heading, view, seconds]);
};
/** The Settings page with the game kept on the device. `more` runs before the page is opened. */
const kept = (more) => async (p) => { if (more) await p.addInitScript(more); await p.goto(`${url}&norender&offline`); await tab(p, 'Settings'); await p.getByText('Ready. You can fly without internet.').waitFor(); await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); if (innerWidth > 720) dispatchEvent(e); }); await p.getByText('Without internet', { exact: true }).scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('.scroll').scrollBy(0, 200)); };
const newer = () => { const w = { postMessage: (_, [port]) => port.postMessage(true), addEventListener() {} }; navigator.serviceWorker.register = async () => ({ active: w, waiting: w, installing: null, addEventListener() {} }); };
/** Watch a flight of Copy the pilot for some seconds, then fly behind it for some more. */
const copyFly = (name, watch, fly = 0) => async (p) => { await p.locator('.copy', { has: p.locator('b', { hasText: new RegExp(`^${name}$`) }) }).click(); await p.waitForTimeout(200); await p.evaluate(([w, n]) => { const { mode, fly, drone: d } = window.__fpv, f = mode(); for (let i = 0; i < w * 500 && f.phase === 'watch'; i++) fly(); if (!n) return; d.armed = true; d.onGround = false; f.started = true; for (let i = 0; i < n * 500 && !f.result; i++) { const q = f.track.path[Math.min(f.track.path.length - 1, Math.max(0, Math.round(f.clock * 10 - 8)))]; d.pos.set(q.x + 0.5, Math.max(0.6, q.y), q.z + 0.6); d.vel.set(0, 0, 0); d.onGround = false; fly(); } }, [watch, fly]); await p.waitForTimeout(200); };
/** Build a mission on a map from these kinds of task. */
const own2 = (map, ...kinds) => async (p) => { await tab(p, 'Jobs and games'); await tab(p, 'Build a mission'); await p.locator('.map', { hasText: map }).click(); await p.waitForTimeout(150); for (const [i, k] of kinds.entries()) { if (i) await tab(p, 'Add a task'); await tab(p, k); } await tab(p, 'All'); await p.waitForTimeout(400); };
const own = (...kinds) => own2('School ground', ...kinds);
/** The career at some moment. `then` clicks on from there. */
const career = (data, ...then) => async (p) => { await p.evaluate((c) => { const k = 'fpv-school-v1', s = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...s, settings: { ...s.settings, view: 'fpv', quality: 'low' }, modes: { career: { v: 1, seed: 5, ...c } } })); }, data); await p.reload(); await card('Career')(p); for (const t of then) typeof t === 'string' ? await p.locator('.offer-card, .btn').getByText(t, { exact: true }).first().click() : await t(p); };
const skip = (s) => async (p) => { await p.evaluate((n) => window.__fpv.skip(n), s); await p.waitForTimeout(150); }, down = (y) => (p) => p.evaluate((n) => document.querySelector('.scroll').scrollTo(0, n), y);
const YOUNG = { money: 500, rep: 0, offers: ['crate-shop', 'party-balloons', 'spot-show'] }, BUSY = { money: 5230, rep: 52, flights: 21, owned: ['whoop', 'battery', 'camera'], damage: { camera: 1 }, done: { medicine: 2 }, offers: ['medicine-fast', 'jeep-film', 'tank-roof'] };
/** Fly a mission for some seconds, crash with the load on the line, and stop the replay half way. */
const cargoCrash = (name, seconds, play) => async (p) => {
  await mission(name)(p); await tab(p, 'Start'); await p.evaluate((s) => window.__fpv.skip(s), seconds);
  await p.evaluate(() => { const f = window.__fpv, d = f.drone; f.input.poll = () => {}; Object.assign(f.input.sticks, { roll: 0.1, pitch: 0.3, yaw: 0, throttle: 0 }); for (let i = 0; i < 9000 && !d.crashed; i++) f.fly(); });
  await p.getByRole('button', { name: 'Watch the replay' }).click(); await p.waitForTimeout(play);
};
const S = {
  'replay-cargo': [cargoCrash('Medicine to the health post', 22, 100)],
  offline: [kept()], 'offline-small': [kept(), small], 'offline-update': [kept(newer)], 'offline-update-small': [kept(newer), small],
  'offline-friends': [async (p) => { await tab(p, 'Race'); await p.getByRole('button', { name: 'Fly with friends', exact: true }).click(); await p.context().setOffline(true); await p.getByText('You are offline').waitFor(); }, small],
  career: [career(YOUNG), { keep: true }], 'career-small': [career(YOUNG), { ...small, keep: true }], 'career-busy': [career(BUSY), { ...small, keep: true }], 'career-shop': [career(BUSY, down(900)), { ...small, keep: true }], 'career-side': [career(BUSY), { ...wide, keep: true }],
  'career-broke': [career({ ...YOUNG, money: 60, flights: 3, damage: { trainer: 2 } }), { ...small, keep: true }], 'career-contract': [career(BUSY, 'Medicine to the health post'), { ...small, keep: true }], 'career-need': [career(BUSY, 'Water tank to the roof'), { ...small, keep: true }], 'career-contract-wide': [career(BUSY, 'Medicine to the health post'), { keep: true }],
  'career-fly': [career(BUSY, 'Medicine to the health post', 'Fly this contract', skip(1)), { ...wide, keep: true }], 'career-camera': [career({ ...BUSY, damage: {} }, 'Follow the jeep', 'Fly this contract', skip(14)), { keep: true }], 'career-evening': [career({ ...BUSY, rep: 80, offers: ['hull-evening', 'spot-show', 'medicine-night'], damage: {} }, 'Check the hull of a ship', 'Fly this contract', skip(9)), { keep: true }],
  'career-night': [career({ ...BUSY, rep: 80, offers: ['medicine-night', 'spot-show', 'tank-roof'], damage: {} }, 'Medicine to the health post', 'Fly this contract', skip(18)), { keep: true }], 'career-rain': [career({ ...BUSY, offers: ['container-hunt', 'spot-show', 'tank-roof'], damage: {} }, 'Find the marked containers', 'Fly this contract', skip(6)), { keep: true }],
  'career-end': [career(BUSY, 'Medicine to the health post', 'Fly this contract', skip(100)), { ...small, keep: true }], 'career-leave': [career(BUSY, 'Medicine to the health post', 'Fly this contract', skip(3), (p) => p.evaluate(() => window.__fpv.input.onAction('pause'))), { ...small, keep: true }],
  cinematic: [card('Cinematic')], 'cinematic-small': [card('Cinematic'), small], 'film-start': [film('Village morning', 0, 0, 'chase')], 'film-reveal': [film('Village morning', 0, 20), {}, FPV], 'film-tower': [film('Village morning', 2, 12), {}, FPV],
  'film-turbine': [film('Power of the wind', 1, 14), {}, FPV], 'film-ship': [film('Ships and light', 1, 18), {}, { ...FPV, quality: 'high' }], 'film-light': [film('Ships and light', 2, 20, 'chase')],
  'film-lost': [film('Ships and light', 2, 10, 'fpv', "d.spawn({ at: d.pos.toArray(), heading: d.heading + 70, air: true }, f.world); d.freeze = 0; fly();"), {}, FPV],
  'film-phone': [film('Ships and light', 2, 10), small, FPV], 'film-side': [film('Village morning', 1, 14), { ...phone, viewport: { width: 568, height: 320 } }, FPV],
  'film-end': [async (p) => { await film('Village morning', 0, 4)(p); await p.evaluate(() => { const f = window.__fpv.mode(), r = f.reel; f.reels.push(r, r, r); f.reel = null; f.finish(); window.__fpv.fly(); }); await p.getByText('What cost points').waitFor(); }],
  'drone-camera': [free('Camera drone', [0, 2, -4])], 'drone-lifter': [free('Heavy lifter', [0, 3, -4])], 'drone-lifter-ground': [free('Heavy lifter', [0, 0, 0])], 'drone-camera-los': [free('Camera drone', [0, 3, -4], 'los')], 'drone-camera-phone': [free('Camera drone', [0, 3, -4], 'fpv'), small, FPV],
  'free-drones': [async (p) => { await tab(p, 'Free flight'); await p.getByRole('button', { name: 'Heavy lifter', exact: true }).click(); await p.getByRole('button', { name: 'Heavy lifter', exact: true }).scrollIntoViewIfNeeded(); }, small],
  watertank: [fly('Water tank to the roof', 7)], 'watertank-roof': [fly('Water tank to the roof', 34), {}, FPV], turbinepart: [fly('Spare part', 40)], 'turbinepart-fpv': [fly('Spare part', 36), {}, FPV], shipcrate: [fly('Last box', 26)], 'shipcrate-phone': [fly('Last box', 22), phone, FPV],
  train: [place('Railway station', [], [2, 7, -28], 75, 'fpv', 3), {}, FPV], 'train-night': [place('Railway station', ['Night'], [13, 3.2, -84], 185, 'fpv', 3), {}, FPV], 'train-warn': [place('Railway station', [], [15, 2.6, 8], 0, 'chase', 13.5)], cars: [place('Village', [], [-6, 6, -20], 310, 'fpv', 8), {}, { ...FPV, quality: 'high' }],
  tractor: [place('Farm', [], [34, 4, -8], 335, 'fpv', 1), {}, FPV], boat: [place('Harbour', [], [-24, 5, -60], 20, 'fpv', 6), {}, FPV], cart: [place('Warehouse', [], [8, 2, -4], 0, 'fpv', 5), {}, FPV], 'birds-fort': [place('Hill fort', [], [0, 20, -8], 25, 'fpv', 4), {}, { ...FPV, quality: 'high' }], 'birds-valley': [place('Mountain valley', [], [0, 36, -60], 10, 'fpv', 4), {}, FPV],
  rain: [place('Village', ['Rain'], [-20, 5, -24], 330, 'fpv', 8), {}, { ...FPV, quality: 'high' }], 'rain-chase': [place('School ground', ['Rain'], [0, 3, -8], 0, 'chase')], 'rain-night': [place('Harbour', ['Rain', 'Night'], [-10, 6, -6], 60, 'fpv'), {}, FPV], 'rain-phone': [place('School ground', ['Rain'], [0, 3, -8], 0, 'fpv'), small, FPV], fog: [place('Village', ['Fog'], [-20, 5, -24], 330, 'fpv', 8), {}, FPV], 'fog-night': [place('Harbour', ['Fog', 'Night'], [-10, 6, -6], 60, 'fpv'), {}, FPV],
  weather: [async (p) => { await tab(p, 'Free flight'); await tab(p, 'Fog'); await p.locator('.field', { hasText: 'Weather' }).scrollIntoViewIfNeeded(); }], 'weather-phone': [async (p) => { await tab(p, 'Free flight'); await tab(p, 'Rain'); await p.locator('.field', { hasText: 'Weather' }).scrollIntoViewIfNeeded(); }, small],
  mist: [fly('Train in the mist', 12), {}, FPV], 'mist-home': [fly('Train in the mist', 40), {}, FPV], 'mist-phone': [fly('Train in the mist', 12), small, FPV],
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
  kites: [card('Kite festival')], 'kites-phone': [card('Kite festival'), small], 'kites-fly': [then(mode('Kite festival'), hold([10, 26, -40], 300))], 'kites-film': [then(mode('Kite festival'), hold([0, 25, 0], 0, 'fpv', kiteFilm))], 'kites-string': [then(mode('Kite festival'), hold([0, 25, 0], 0, 'fpv', kiteString)), small],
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
