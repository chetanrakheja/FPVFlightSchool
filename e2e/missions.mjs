// Pictures of every job and game as the pilot sees it, into .screenshots/missions. node e2e/missions.mjs [ids] [--phone|--desk|--tall] [--view=chase]
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';

const OUT = new URL('../.screenshots/missions/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--')), view = args.find((a) => a.startsWith('--view='))?.slice(7);
/** Seconds into the flight at which each one is most telling. */
const AT = { spot: [4, 17], orbit: [12], pickup: [4.5, 9, 13], medicine: [3, 20, 40], roof: [11, 32], mapfield: [30], spray: [28], spraywind: [30], mapvillage: [40, 95], turbine: [6, 19], insulators: [8, 38], solar: [22], stock: [7, 30], search: [9, 60], relief: [22, 60], jeep: [15, 33], balloons: [1.9, 4.3, 12], coins: [8], bullseye: [4.5, 20], firefly: [10], river: [9, 5.5], slalom: [5.7], limbo: [18.5], trolley: [4, 7.7], football: [4.8, 9], relay: [14, 23], tracks: [4, 17.6, 39, 59.6], goats: [4], stepwell: [13.8, 20],
  crane: [9, 24], hull: [8, 40], containers: [6, 66], tower: [9, 60, 88],
  longhaul: [20, 58, 125], powercut: [14, 38, 60], firewatch: [4, 70], wildlife: [2.5, 20], lostsignal: [12, 16, 30], bridge: [4, 30], patrol: [4.5, 33], sweets: [4, 20, 60], floodrescue: [10, 40, 56, 90, 120],
  watertank: [6, 28, 38], turbinepart: [6, 24, 40], shipcrate: [6, 18, 26] };
const titles = {
  crane: 'Inspect the harbour crane',
  hull: 'Check the hull of a ship',
  containers: 'Find the marked containers',
  tower: 'Tower stack',
  sweets: 'Sweets over the roofs',
  floodrescue: 'Flood rescue',
  football: 'Drone football',
  longhaul: 'Long haul',
  powercut: 'Power cut',
  firewatch: 'Fire watch',
  wildlife: 'Wildlife count',
  lostsignal: 'Lost signal',
  bridge: 'Bridge check',
  patrol: 'Night patrol',
  watertank: 'Water tank to the roof',
  turbinepart: 'Spare part for the turbine',
  shipcrate: 'Last box for the ship',
  trolley: 'Land on a moving trolley',
  relay: 'Parcel relay',
  tracks: 'Railway inspection',
  goats: 'Find the lost goats',
  stepwell: 'Down into the stepwell',
  spot: 'Spot landings',
  orbit: 'Circle round a point',
  pickup: 'Your first pick-up',
  medicine: 'Medicine to the health post',
  roof: 'Parcel onto the school roof',
  mapfield: 'Map a field',
  spray: 'Spray a crop',
  spraywind: 'Spray in wind',
  mapvillage: 'Map a village',
  turbine: 'Inspect the wind turbine',
  insulators: 'Inspect line insulators',
  solar: 'Find the hot solar panels',
  stock: 'Stock check with the tiny whoop',
  search: 'Search the earthquake zone',
  relief: 'Drop supplies',
  jeep: 'Follow the jeep',
  balloons: 'Pop the balloons',
  coins: 'Coin rush',
  bullseye: 'Bullseye',
  firefly: 'Catch the firefly light',
  river: 'River gold',
  slalom: 'Slalom',
  limbo: 'Limbo',
};
const SIZES = { desk: { viewport: { width: 1280, height: 720 } }, phone: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, tall: { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true } };
SIZES.small = { ...SIZES.tall, viewport: { width: 320, height: 568 } };
SIZES.short = { ...SIZES.phone, viewport: { width: 568, height: 320 } };
const quality = args.includes('--high') ? 'high' : 'low';
const sizes = Object.keys(SIZES).filter((s) => args.includes(`--${s}`)), jobs = [];
for (const size of sizes.length ? sizes : ['desk', 'phone']) for (const [id, at] of Object.entries(AT)) if (!only.length || only.includes(id)) jobs.push([size, id, at]);

for (const id of only) if (!Object.hasOwn(AT, id)) throw Error(`Unknown job ${id}`);
const { url, browser, close } = await open();
try {
  await Promise.all([0, 1].map(async () => {
    for (let job; (job = jobs.shift()); ) {
      const [size, id, at] = job, ctx = await browser.newContext(SIZES[size]), p = await ctx.newPage(); p.setDefaultTimeout(15000);
      p.on('pageerror', (e) => { process.exitCode = 1; console.log(id, 'page error', e.message); });
      try {
        await p.addInitScript(([v, quality]) => { navigator.getGamepads = () => []; if (!localStorage.length) localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { quality, ...(v ? { view: v } : {}) } })); }, [view, quality]);
        await p.goto(`${url}&norender`); await p.getByRole('button', { name: 'Jobs and games', exact: true }).click();
        await p.locator('.lesson').getByText(titles[id], { exact: true }).click(); await p.getByRole('button', { name: 'Start', exact: true }).click();
        let was = 0;
        for (const [n, t] of [...at].sort((a, b) => a - b).entries()) {
          await p.evaluate((s) => { window.__fpv.skip(s); window.__fpv.view.chaseReady = false; }, t - was); was = t;
          await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { window.__fpv.draw(); r(); }))));
          const info = await p.evaluate(() => window.__fpv.view.renderer.info.render);
          console.log(id, size, quality, info.calls, info.triangles);
          await p.screenshot({ path: `${OUT}${id}-${n + 1}-${size}${view ? `-${view}` : ''}.jpg`, type: 'jpeg', quality: 82 });
        }
        console.log('saved', id, size);
      } catch (e) { process.exitCode = 1; console.log('FAILED', id, size, e.message.split('\n')[0]); }
      await ctx.close();
    }
  }));
} finally { await close(); }
