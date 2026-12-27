// The game in Hindi. After a build: node e2e/hindi.mjs [name ...]
// Pictures go to .screenshots/round3/hi-*.jpg. `pages` opens every menu page and says what is still English, and what does not fit at 320 px.
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';
const out = new URL('../.screenshots/round3/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const desk = { viewport: { width: 1100, height: 620 } }, phone = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }, small = { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, wide = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
/** The steps below use the English names, and look for the Hindi ones on the page. */
const hi = (p, name) => p.evaluate((n) => window.__fpv.say(n), name);
const tab = async (p, name) => p.getByRole('button', { name: await hi(p, name), exact: true }).first().click();
const pick = async (p, where, name) => p.locator(where, { hasText: await hi(p, name) }).first().click();
const lesson = (name) => async (p) => pick(p, '.lesson', name);
const job = (name) => async (p) => { await tab(p, 'Jobs and games'); await pick(p, '.lesson', name); };
const fly = (go, seconds) => async (p) => { await go(p); await tab(p, 'Start'); await p.evaluate((s) => window.__fpv.skip(s), seconds); await p.waitForTimeout(200); };
const mode = (name, start) => async (p) => { await tab(p, 'Challenges'); await pick(p, '.map', name); if (start) { await tab(p, 'Start'); await p.waitForTimeout(300); } };
const crash = async (p) => {
  await fly(lesson('Hold a hover'), 9)(p);
  await p.evaluate(() => { const f = window.__fpv, d = f.drone; d.freeze = 0; d.vel.set(3, 1, -5); f.input.poll = () => {}; Object.assign(f.input.sticks, { roll: 0.3, pitch: 0.5, yaw: 0, throttle: 0.15 }); for (let i = 0; i < 9000 && !d.crashed; i++) f.fly(); }); await p.locator('.offer').waitFor();
};
/** The Career at some moment. `steps` are clicks on from there. */
const YOUNG = { money: 500, rep: 0 }, BUSY = { money: 6200, rep: 50, flights: 14, finished: 12, owned: ['whoop', 'camera'], damage: { camera: 1 }, offers: ['medicine-fast', 'tank-roof', 'jeep-film'] };
const career = (data, ...steps) => async (p) => { await p.evaluate((c) => { const k = 'fpv-school-v1', s = JSON.parse(localStorage.getItem(k)); s.modes = { career: { v: 1, seed: 5, ...c } }; localStorage.setItem(k, JSON.stringify(s)); }, data); await p.reload(); await p.waitForSelector('.panel'); await tab(p, 'Challenges'); await pick(p, '.map', 'Career'); for (const s of steps) await s(p); };
const deal = (name) => (p) => pick(p, '.offer-card', name), go = (seconds) => async (p) => { await tab(p, 'Fly this contract'); await p.evaluate((s) => window.__fpv.skip(s), seconds); await p.waitForTimeout(300); }, down = (y) => (p) => p.evaluate((y) => document.querySelector('.scroll').scrollTo(0, y), y);
/** One crash before the demo pilot goes on. */
const slip = async (p) => { await tab(p, 'Fly this contract'); await p.evaluate(() => { const f = window.__fpv, d = f.drone, poll = f.input.poll; d.freeze = 0; d.arm(0); d.pos.y += 9; d.vel.set(0, -14, 0); f.input.poll = () => {}; for (let i = 0; i < 9000 && !d.crashed; i++) f.fly(); f.input.poll = poll; f.skip(120); }); await p.waitForTimeout(300); };
const S = {
  career: [career(YOUNG), desk], 'career-small': [career(BUSY), small], 'career-shop': [career(BUSY, down(900)), small], 'career-contract': [career(BUSY, deal('Medicine to the health post')), desk], 'career-contract-small': [career(BUSY, deal('Medicine to the health post')), small],
  'career-need': [career(BUSY, deal('Water tank to the roof')), small], 'career-end': [career(BUSY, deal('Medicine to the health post'), go(100)), desk], 'career-end-small': [career(BUSY, deal('Medicine to the health post'), slip), small],
  'career-leave': [career(BUSY, deal('Medicine to the health post'), go(3), async (p) => { await p.evaluate(() => window.__fpv.input.onAction('pause')); await p.locator('.card').waitFor(); }), small],
  start: [async () => {}, desk], 'start-small': [async () => {}, small], lesson: [lesson('Point the nose'), desk], 'lesson-phone': [lesson('Take off and land'), phone],
  flight: [fly(lesson('Take off and land'), 4), desk], 'flight-phone': [fly(lesson('Pitch and roll'), 8), phone], 'flight-small': [fly(lesson('Take off and land'), 4), small], 'flight-wide': [fly(job('Your first pick-up'), 7), wide],
  quiz: [async (p) => { await lesson('Pre-flight checks and the law')(p); await tab(p, 'Start'); await p.locator('.answers button').nth(1).click(); await p.waitForTimeout(200); }, phone],
  done: [async (p) => { await fly(lesson('Take off and land'), 60)(p); await p.locator('.card').waitFor(); }, desk], crash: [crash, desk],
  jobs: [(p) => tab(p, 'Jobs and games'), desk], job: [job('Spray a crop'), phone], 'job-flight': [fly(job('Map a field'), 25), desk],
  challenges: [(p) => tab(p, 'Challenges'), desk], kites: [mode('Kite festival'), phone], delivery: [mode('Delivery rush', true), desk], cinematic: [async (p) => { await mode('Cinematic')(p); await pick(p, '.map', 'Village morning'); await p.waitForTimeout(400); }, desk],
  race: [(p) => tab(p, 'Race'), desk], cup: [async (p) => { await tab(p, 'Race'); await p.getByRole('button', { name: await hi(p, 'Knock-out cup') }).click().catch(() => {}); }, phone],
  free: [(p) => tab(p, 'Free flight'), desk], 'free-small': [(p) => tab(p, 'Free flight'), small], controller: [(p) => tab(p, 'Controller'), desk], settings: [(p) => tab(p, 'Settings'), desk], 'settings-small': [(p) => tab(p, 'Settings'), small],
  rules: [(p) => tab(p, 'India rules'), desk], 'rules-small': [async (p) => { await tab(p, 'India rules'); await p.evaluate(() => document.querySelector('.scroll').scrollTo(0, 620)); }, small],
  friends: [async (p) => { await tab(p, 'Race'); await tab(p, 'Fly with friends'); }, phone],
  builder: [async (p) => { await tab(p, 'Race'); await tab(p, 'Build a course'); await pick(p, '.map', 'School ground'); await p.waitForTimeout(300); await tab(p, 'Add a gate'); await p.waitForTimeout(200); }, small],
  'mission-builder': [async (p) => { await tab(p, 'Jobs and games'); await tab(p, 'Build a mission'); await pick(p, '.map', 'School ground'); await p.waitForTimeout(200); await tab(p, 'Bring a parcel'); await p.waitForTimeout(300); }, desk],
  pause: [async (p) => { await fly(lesson('Hold a hover'), 4)(p); await p.keyboard.press('Escape'); await p.locator('.card').waitFor(); }, desk], offer: ['offer', { ...phone, locale: 'hi-IN' }],
};
const only = process.argv.slice(2), queue = Object.entries({ ...S, pages: null }).filter(([n]) => !only.length || only.includes(n)); let bad = 0;
const { url, browser, close } = await open();
const start = async (opts, settings = { lang: 'hi', view: 'chase' }) => { const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.setDefaultTimeout(8000); if (settings) await p.addInitScript((s) => { if (!localStorage.getItem('fpv-school-v1')) localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: s })); }, settings); await p.goto(`${url}&norender`); await p.waitForSelector('.panel'); return { ctx, p }; };

/** What is on the page in English letters, apart from names that stay, and buttons whose words stick out. */
const look = (p) => p.evaluate(() => {
  const keep = /\b(stun\.cloudflare\.com|Polyfork|CC BY|Mumbai [A-Z][A-Za-z -]*|FPV|Flight|School|DGCA|Digital|Sky|Drone|Rules|English|Language|Stay|in|Space|Shift|Esc|Mode|USB|Joystick|HID|RadioMaster|EdgeTX|RF|RC|Xbox|PlayStation|Bluetooth|Chrome|Edge|https|localhost|Wi-Fi|STUN|stun|IP|address|VPN|Betaflight|GO|it|Rs|UIN|km|kg|ft|Civil|Bill|first|person|view|iPhone|Share|Add|to|Home|Screen|Install|WebGL|Firefox|CH5|Mixes|AETR|TAER|ARM|RESET|CAMERA|TILT|stun.cloudflare.com|Survey|of|India|Forest|SVAMITVA|h|R1)\b/g;
  const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode()); ) { const e = n.parentElement; if (!e.offsetParent || ['SCRIPT', 'NOSCRIPT', 'STYLE'].includes(e.tagName)) continue; if (/[A-Za-z]{2}/.test(n.nodeValue.replace(keep, ''))) out.push(`english: ${n.nodeValue.trim().slice(0, 90)}`); }
  for (const e of document.querySelectorAll('[title],[aria-label],[placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) { const v = e.getAttribute(a); if (v && /[A-Za-z]{2}/.test(v.replace(keep, ''))) out.push(`english ${a}: ${v.slice(0, 90)}`); }
  for (const e of document.querySelectorAll('button, .btn, h1, h2, h3, th, .field, .card, .launch')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'auto') out.push(`too wide: ${e.className || e.tagName} ${e.textContent.slice(0, 50)} ${e.scrollWidth}>${e.clientWidth}`);
  for (const e of document.querySelectorAll('.scroll, .panel, .builder, .task')) if (e.offsetParent !== null && e.scrollWidth > e.clientWidth + 2) out.push(`page too wide: ${e.className} ${e.scrollWidth}>${e.clientWidth}`);
  return out;
});
/** Every page of the menu, and one step into each list. */
async function pages(opts, size) {
  const { ctx, p } = await start(opts), all = new Map(), see = async (where) => { for (const l of await look(p)) if (!all.has(l)) all.set(l, where); };
  await see('start');
  for (const t of ['Lessons', 'Jobs and games', 'Challenges', 'Race', 'Free flight', 'Controller', 'Settings', 'India rules']) {
    await tab(p, t); await see(t); const list = '.lesson, .scroll .map, .course', n = t === 'Free flight' ? 0 : await p.locator(list).count();
    for (let i = 0; i < n; i++) { await p.locator(list).nth(i).evaluate((e) => e.click()); await see(`${t} ${i + 1}`); await tab(p, t); }
  }
  for (const [t, ...steps] of [['Lessons', 'Pilot log'], ['Free flight', 'see the tricks'], ['Race', 'Fly with friends'], ['Race', 'Build a course'], ['Race', 'Knock-out cup'], ['Jobs and games', 'Build a mission']]) { await tab(p, t); for (const s of steps) await p.getByRole('button', { name: await hi(p, s) }).first().click({ timeout: 2500 }).catch(() => all.set(`no button: ${s}`, t)); await see(steps.join()); }
  for (const l of await p.evaluate(() => window.__fpv.missing())) if (!/^stun/.test(l)) if (!all.has(`english: ${l}`)) all.set(`asked for: ${l}`, '');
  for (const [l, where] of all) { bad++; console.log(`${size} ${where}: ${l}`); }
  if (!all.size) console.log(`ok    every page at ${size}`); await ctx.close();
}
await Promise.all([0, 1, 2].map(async () => {
  for (let s; (s = queue.shift()); ) {
    const [name, shot] = s; if (!shot) { await Promise.all([pages(small, '320'), pages(desk, 'desk')]).catch((e) => { bad++; console.log('FAILED pages', e.message.split('\n')[0]); }); continue; }
    const [go, opts] = shot, errors = []; let ctx;
    try {
      const page = await start(opts, go === 'offer' ? { view: 'chase' } : undefined), { p } = page; ctx = page.ctx; p.on('pageerror', (e) => errors.push(e.message));
      if (go !== 'offer') await go(p); await p.waitForTimeout(500); await p.evaluate(() => { window.requestAnimationFrame = () => 0; window.__fpv.behind(); window.__fpv.draw(); }); if (go !== 'offer') for (const l of await look(p)) { bad++; console.log(`${name}: ${l}`); }
      await p.screenshot({ path: `${out}hi-${name}.jpg`, type: 'jpeg', quality: 80 }); if (errors.length) throw new Error(errors.join('; ')); console.log('saved', name);
    } catch (e) { bad++; console.log('FAILED', name, e.message.split('\n').slice(0, 2).join(' ')); }
    await ctx?.close();
  }
}));
await close(); process.exitCode = bad ? 1 : 0;
