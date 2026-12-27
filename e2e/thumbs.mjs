// Renders the map pictures used on the Free flight page.
import { mkdirSync } from 'node:fs';
import { open } from './lib.mjs';
const out = new URL('../public/maps/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const measure = process.argv.includes('--measure'), only = process.argv.slice(2).filter(id => id !== '--measure');
const cams = {
  taj: [[1.6, 2.6, -24], [0, 14, -100]],
  harbour: [[-30, 21, 6], [16, 7, -30]],
  flood: [[-25, 13, 6], [2, 0, -32]],
  rooftops: [[-21, 21, 9], [6, 5, -46]],
  fort: [[-13, 23, 19], [13, 1, -23]],
  railway: [[-22, 13, 9], [2, 3, -24]],
  stadium: [[-28, 23, 22], [0, 2, -32]],
  field: [[-34, 11, -14], [10, 4, 52]], race: [[-14, 9, 10], [22, 2, -36]], bando: [[-22, 9, -8], [2, 7, -42]], valley: [[4, 10, 6], [30, -4, -90]],
  farm: [[12, 26, 13], [-25, 1, -38]], village: [[60, 24, -43], [22, 4, -87]], energy: [[60, 39, -12], [-9, 22, -72]],
  house: [[5, 4.8, 4], [0, 1.8, -7]], warehouse: [[2, 7.8, -4], [-3, 2, -28]], quake: [[24, 25, 5], [-8, 2, -41]], arena: [[32, 20, -27], [0, 13, -74]],
};
const { url, browser, close } = await open();
try {
  for (const [id, [eye, at]] of Object.entries(cams)) {
    if (only.length && !only.includes(id)) continue;
    for (const quality of measure ? ['high', 'low'] : ['high']) {
      const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
      await page.addInitScript(() => { navigator.getGamepads = () => []; });
      await page.addInitScript(([m, quality]) => localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { quality }, free: { map: m, time: m === 'race' ? 'dusk' : m === 'arena' ? 'night' : 'day' } })), [id, quality]);
      await page.goto(url); await page.evaluate(() => { const v = window.__fpv.view; v.realRender = v.render; v.render = () => {}; v.easeOff = () => false; }); await page.click('text=Free flight'); await page.getByRole('button', { name: 'Fly', exact: true }).click();
      await page.evaluate(([e, a, map]) => { const v = window.__fpv.view; if (map === 'house') v.lesson.visible = false; v.update = () => {}; v.camera.fov = 58; v.camera.position.set(...e); v.camera.lookAt(...a); v.camera.updateProjectionMatrix();
        v.sky.position.copy(v.camera.position); v.sun.position.sub(v.sun.target.position).add(v.camera.position); v.sun.target.position.copy(v.camera.position); }, [eye, at, id]);
      await page.waitForTimeout(150); await page.addStyleTag({ content: '#hud,#osd,#ui{display:none!important}' }); await page.evaluate(() => { window.requestAnimationFrame = () => 0; const v = window.__fpv.view; v.realRender.call(v); });
      console.log(id, quality, await page.evaluate(() => window.__fpv.view.renderer.info.render));
      if (!measure) await page.screenshot({ path: `${out}${id}.jpg`, type: 'jpeg', quality: 90 });
      await page.close();
    }
  }
} finally { await close(); }
