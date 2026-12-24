// Renders the four map pictures used on the Free flight page.
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';
const out = new URL('../public/maps/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const cams = { field: [[-34, 11, -14], [10, 4, 52]], race: [[-14, 9, 10], [22, 2, -36]], bando: [[-22, 9, -8], [2, 7, -42]], valley: [[4, 10, 6], [30, -4, -90]] };
const { url, browser, close } = await open();
await Promise.all(Object.entries(cams).map(async ([id, [eye, at]]) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.addInitScript((m) => localStorage.setItem('fpv-school-v1', JSON.stringify({ free: { map: m, time: m === 'race' ? 'dusk' : 'day' } })), id);
  await page.goto(url); await page.evaluate(() => { const v = window.__fpv.view; v.realRender = v.render; v.render = () => {}; v.easeOff = () => false; }); await page.click('text=Free flight'); await page.getByRole('button', { name: 'Fly', exact: true }).click();
  await page.evaluate(([e, a]) => { const v = window.__fpv.view; v.update = () => {}; v.camera.fov = 58; v.camera.position.set(...e); v.camera.lookAt(...a); v.camera.updateProjectionMatrix(); }, [eye, at]);
  await page.waitForTimeout(150); await page.addStyleTag({ content: '#hud,#osd,#ui{display:none!important}' }); await page.evaluate(() => { window.requestAnimationFrame = () => 0; const v = window.__fpv.view; v.realRender.call(v); });
  await page.screenshot({ path: `${out}${id}.jpg`, type: 'jpeg', quality: 82 });
}));
await close();
