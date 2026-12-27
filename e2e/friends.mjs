// Pictures of flying with friends on three screens, in .screenshots/friends: two pages in one browser, really connected. Names pick a screen, or `tag` for the game of tag.
import { mkdirSync } from 'node:fs';
import { connect, open } from './lib.mjs';
const only = process.argv.slice(2), dir = new URL('../.screenshots/friends/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
const { url: base, browser, close } = await open(), url = `${base}&norender`;
const SCREENS = { desktop: { viewport: { width: 1280, height: 720 } }, land: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, port: { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true } };
const tab = (p, name) => p.getByRole('button', { name, exact: true }).last().click();
const race = (p, n) => p.evaluate((k) => { for (let i = 0; i < 3000 && window.__fpv.friends.room.passes < k; i++) window.__fpv.skip(0.1); }, n);
for (const [size, opts] of Object.entries(SCREENS)) {
  if (only.length && !only.includes(size)) continue;
  const a = await (await browser.newContext(opts)).newPage(), b = await (await browser.newContext(opts)).newPage(); for (const p of [a, b]) { p.setDefaultTimeout(15000); await p.goto(url); }
  // The picture is drawn only for the photograph, after the page has caught up with its friends.
  const shot = async (p, name, top = false) => { if (top) await p.evaluate(() => { document.querySelector('.scroll').scrollTop = 0; }); await p.waitForTimeout(150); await p.evaluate(() => window.__fpv.draw()); await p.screenshot({ path: `${dir}${name}-${size}.jpg`, type: 'jpeg', quality: 80 }); };
  try {
    await tab(a, 'Race'); await a.locator('h3', { hasText: 'Fly with friends' }).scrollIntoViewIfNeeded(); await shot(a, '1-race-tab'); await tab(a, 'Fly with friends'); await shot(a, '2-start'); await a.locator('.privacy').scrollIntoViewIfNeeded(); await shot(a, '2-start-more');
    await a.getByLabel('Your name in the room').fill('Asha'); await tab(a, 'Host a room'); const link = await a.getByLabel('Invite link', { exact: true }).inputValue(); await shot(a, '3-host', true); await a.getByLabel('Reply code from your friend').scrollIntoViewIfNeeded(); await shot(a, '3-host-more');
    await b.goto('about:blank'); await b.goto(`${url}#${link.split('#')[1]}`); await b.getByLabel('Your name in the room').fill('Ravi'); await shot(b, '4-invited'); await tab(b, 'Join'); const code = await b.getByLabel('Your reply code').inputValue(); await shot(b, '5-reply');
    await a.getByLabel('Reply code from your friend').fill(code); await b.getByRole('heading', { name: "Asha's room" }).waitFor(); await tab(a, 'Race'); await a.getByLabel('Course').selectOption({ label: 'Race track' }); await b.getByText('A race: Race track').waitFor(); await shot(a, '6-room-host', true); await shot(b, '6-room-friend', true);
    await tab(b, 'Ready'); await tab(a, 'Start'); await b.locator('.count b').waitFor(); await b.waitForTimeout(900); await shot(b, '7-countdown'); await b.waitForFunction(() => window.__fpv.friends.room.goAt < performance.now() - 1500);
    await race(a, 3); await race(b, 2); await b.waitForTimeout(500); await shot(b, '8-race');
    await race(a, 11); await b.waitForTimeout(300); await shot(b, '9-first-finished'); await race(b, 11); await a.getByRole('heading', { name: 'Results' }).waitFor(); await b.waitForTimeout(200); await shot(a, '10-results-host'); await shot(b, '10-results-friend');
    await tab(b, 'To the room'); await tab(a, 'To the room'); await tab(a, 'Fly freely'); await b.getByText('Free flight together').waitFor(); await tab(b, 'Ready'); await tab(a, 'Start'); await b.waitForFunction(() => window.__fpv.friends.room.seen.has(0));
    // Asha hovers in front of Ravi.
    const hover = (p, x, y, z) => p.evaluate(([x, y, z]) => { const d = window.__fpv.drone; d.armed = true; d.onGround = false; d.mode = 'angle'; window.held = setInterval(() => { d.pos.set(x, y, z); d.vel.set(0, 0, 0); }, 5); }, [x, y, z]); await hover(a, 0.9, 3.4, -9); await hover(b, 0, 2.6, -5); await b.waitForTimeout(700); await shot(b, '12-together');
    if (opts.hasTouch) await tab(b, 'Menu'); else await b.keyboard.press('Escape'); await tab(b, 'Leave'); await tab(b, 'Leave the room'); await a.waitForTimeout(300); await shot(a, '11-left'); console.log('saved', size);
  } catch (e) { console.log('FAILED', size, e.message.split('\n').slice(0, 3).join(' ')); }
  await a.context().close(); await b.context().close();
}
if (!only.length || only.includes('tag')) await Promise.all(['desktop', 'port'].map(async (size) => {
  const page = async () => { const p = await (await browser.newContext(SCREENS[size])).newPage(); p.setDefaultTimeout(15000); await p.goto(url); return p; }, a = await page(), b = await page();
  const shot = async (p, name) => { await p.evaluate(() => window.__fpv.draw()); await p.screenshot({ path: `${dir}${name}-${size}.jpg`, type: 'jpeg', quality: 80 }); };
  const hover = (p, x, y, z) => p.evaluate(([x, y, z]) => { const d = window.__fpv.drone; d.armed = true; d.onGround = false; d.mode = 'angle'; setInterval(() => { d.pos.set(x, y, z); d.vel.set(0, 0, 0); }, 5); }, [x, y, z]);
  try {
    await connect(a, b, url); await tab(a, 'Tag'); await b.getByText('Tag at School ground').waitFor(); await a.getByRole('heading', { name: 'What you fly' }).scrollIntoViewIfNeeded(); await shot(a, 'tag-1-room'); await tab(b, 'Ready'); await tab(a, 'Start'); await b.locator('.count span', { hasText: 'first' }).waitFor(); await shot(b, 'tag-2-count');
    await b.waitForFunction(() => window.__fpv.friends.room.goAt < performance.now() - 1300); await hover(a, 2.6, 4, -14); await hover(b, 0, 2.6, -5); await b.waitForTimeout(1200); await shot(a, 'tag-3-host'); await shot(b, 'tag-3-friend');
    await a.evaluate(() => { window.__fpv.friends.room.closesAt = performance.now(); }); await b.getByRole('heading', { name: 'Results' }).waitFor(); await shot(b, 'tag-4-results'); console.log('saved tag', size);
  } catch (e) { console.log('FAILED tag', size, e.message.split('\n').slice(0, 3).join(' ')); process.exitCode = 1; }
  await a.context().close(); await b.context().close();
}));
await close();
