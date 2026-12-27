// Repeatable pictures and clips of the scenery, for comparing how two versions of the game look. The same camera, clock and light every time.
//   node e2e/film.mjs stills [words]    1280 x 720 pictures
//   node e2e/film.mjs clips [words]     1080 x 1920 films, 30 pictures a second (needs ffmpeg)
//   node e2e/film.mjs pilot taj         the demo pilot flies a lap, 1080 x 1920
//   node e2e/film.mjs measure [words]   milliseconds for one picture, on the real graphics card
// DIST=folder films another build. OUT=folder says where to save. FX=a,b shows only these effects ('none' for no effect at all). QUALITY=low.
// BLUR=8 mixes eight pictures into one, like the open shutter of a film camera. The game itself never does that: it would hide what a learner must see.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from './lib.mjs';

const [what = 'stills', ...words] = process.argv.slice(2);
const out = `${process.env.OUT ?? new URL('../.screenshots/film', import.meta.url).pathname}/`; mkdirSync(out, { recursive: true });
const FPS = 30, blur = Number(process.env.BLUR ?? 1), quality = process.env.QUALITY ?? 'high';
const river = (z) => 26 + 34 * Math.sin(z / 95) + 12 * Math.sin(z / 41);

/** One still: map, camera, what it looks at, lens. Every one is taken by day, at dusk and by night. */
const STILLS = {
  valley: [[4, 10, 6], [30, -4, -90]], river: [[river(-20), -4.2, -20], [river(-95), -4, -95]], peaks: [[-20, 46, 40], [60, 62, -260]],
  harbour: [[-30, 21, 6], [16, 7, -30]], sea: [[-46, 1.4, -62], [30, 2, -46]], flood: [[-25, 13, 6], [2, 0, -32]], street: [[14, 0.4, -12], [13, 0, -90]],
  field: [[-34, 11, -14], [10, 4, 52]], fort: [[-13, 23, 19], [13, 1, -23]], village: [[60, 24, -43], [22, 4, -87]], rooftops: [[-21, 21, 9], [6, 5, -46]], railway: [[-22, 13, 9], [2, 3, -24]],
  forecourt: [[-8.5, 3, 14], [-18, 0.8, 21]], stall: [[9, 2.6, -21], [3, 2, -29]], cart: [[14, 2.8, -24], [20.5, 1.9, -29.5]],
  taj: [[0, 1.7, -9], [0, 15, -100]], tomb: [[34, 30, -78], [0, 18, -132]], garden: [[-46, 24, 18], [6, 8, -90]],
  farm: [[12, 26, 13], [-25, 1, -38]], energy: [[60, 39, -12], [-9, 22, -72]],
};
const MAP = { river: 'valley', peaks: 'valley', sea: 'harbour', street: 'flood', tomb: 'taj', garden: 'taj', forecourt: 'railway', stall: 'railway', cart: 'railway' };
const EXTRA = [['river', 'day', 'rain'], ['harbour', 'day', 'fog'], ['harbour', 'dusk', 'rain'], ['valley', 'dusk', 'fog']];

/** Films: map, light, seconds, places of the camera, places it looks at. Both run through their list smoothly. */
const up = (zs, y, off = 0) => zs.map((z) => [river(z) + off, y, z]);
const CLIPS = {
  'valley-river': ['valley', 'dusk', 6, up([60, 25, -10, -45, -62, -85, -120], -3.6), up([20, -15, -50, -85, -102, -125, -160], -2.5)],
  'valley-peaks': ['valley', 'day', 6, [[-30, 20, 60], [-20, 38, 10], [10, 52, -60], [40, 60, -130]], [[20, 20, -60], [30, 30, -120], [50, 40, -200], [30, 30, -280]]],
  'harbour-sea': ['harbour', 'dusk', 6, [[-46, 6, -100], [-30, 1.2, -78], [-6, 1.6, -62], [30, 6, -58], [62, 14, -62]], [[-10, 3, -50], [10, 4, -40], [36, 8, -36], [52, 9, -34], [40, 8, -20]]],
  'harbour-day': ['harbour', 'day', 6, [[84, 16, -80], [50, 5, -72], [10, 2, -66], [-30, 5, -70], [-48, 14, -96]], [[30, 6, -36], [20, 6, -36], [0, 6, -36], [-40, 5, -50], [-60, 10, -86]]],
  'flood-street': ['flood', 'dusk', 6, [[14, 6, 4], [14, 1.6, -14], [14, 0.6, -40], [14, 2.4, -70], [14, 9, -96]], [[14, 0, -30], [14, 0, -50], [14, 0.4, -80], [14, 1, -110], [-10, 2, -130]]],
  'fort-dusk': ['fort', 'dusk', 6, [[-34, 18, 26], [-10, 11, 16], [0, 4, 4], [0, 3, -14], [0, 3.4, -32]], [[15, 4, -26], [8, 4, -26], [0, 4, -16], [0, 3.4, -36], [10, 5, -60]]],
  'field-night': ['field', 'night', 6, [[-40, 14, 30], [-20, 6, 0], [10, 3, -20], [40, 8, -30]], [[10, 4, -30], [20, 3, -40], [30, 4, 10], [0, 5, 55]]],
};

// One long flight up the river that shows every effect, for cutting from one effect to the next. FROM and TO are seconds.
CLIPS.upgrades = ['valley', 'dusk', 24, up([95, 70, 45, 20, 0, -20, -40, -58, -76, -95, -115], -3).map(([x, y, z], i) => [x, y + [1, 0, 0, 1, 3, 2, 0, 0, 2, 6, 12][i], z]), up([40, 20, -5, -35, -60, -80, -100, -120, -140, -165, -190], 2).map(([x, y, z], i) => [x, y + i * 0.6, z])];
CLIPS.taj = ['taj', 'day', 12, [[0, 3, 62], [0, 6, 42], [0, 3, 14], [0, 1.6, -20], [0, 1.9, -46], [0, 5, -66], [9, 16, -84], [27, 26, -100], [40, 34, -132]], [[0, 14, -100], [0, 13, -100], [0, 12, -120], [0, 12, -120], [0, 14, -120], [0, 18, -125], [0, 24, -132], [0, 28, -132], [0, 28, -132]]];
CLIPS['taj-dusk'] = ['taj', 'dusk', 8, [[60, 12, -70], [34, 18, -78], [6, 24, -82], [-24, 30, -84]], [[0, 18, -132], [0, 22, -132], [0, 25, -132], [0, 26, -132]]];
CLIPS.station = ['railway', 'day', 5, [[-10, 2.2, 32], [-13.5, 2, 24], [-13, 2.4, 17], [-9, 4, 10]], [[-18, 0.9, 24], [-18, 0.9, 20], [-18, 0.9, 17], [-18, 1.2, 16]]];
const FROM = Number(process.env.FROM ?? 0), TO = Number(process.env.TO ?? 999);

const at = (list, t) => { // Catmull-Rom through the list, t from 0 to 1
  const n = list.length - 1, k = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(k), f = k - i, p = (j) => list[Math.max(0, Math.min(n, j))];
  return [0, 1, 2].map((a) => { const [A, B, C, D] = [p(i - 1)[a], p(i)[a], p(i + 1)[a], p(i + 2)[a]]; return 0.5 * (2 * B + (C - A) * f + (2 * A - 5 * B + 4 * C - D) * f * f + (3 * B - A - 3 * C + D) * f ** 3); });
};
const { url, browser, close } = await open();
const wanted = (name) => !words.length || words.some((w) => name.includes(w));

/** Opens a map with its own clock: nothing moves until `step` says so. */
async function stage(map, time, weather, viewport, q = quality, dpr = 1) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr }), p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('page error', map, e.message));
  await p.addInitScript(([map, time, weather, quality]) => {
    navigator.getGamepads = () => []; let next = null, now = 0;
    window.requestAnimationFrame = (f) => { next = f; return 1; };
    window.step = (ms) => { now ||= performance.now(); now += ms; const f = next; next = null; f?.(now); };
    localStorage.setItem('fpv-school-v1', JSON.stringify({ settings: { quality, langAsked: true }, free: { map, time, weather } }));
  }, [map, time, weather, q]);
  await p.goto(url + (process.env.FX ? `&fx=${process.env.FX}` : ''));
  await p.waitForFunction(() => window.__fpv);
  await p.getByRole('button', { name: 'Free flight', exact: true }).click(); await p.getByRole('button', { name: 'Fly', exact: true }).click();
  await p.addStyleTag({ content: '#hud,#osd,#ui,.wet{display:none!important}' });
  await p.evaluate(() => {
    const v = window.__fpv.view, real = v.render; v.easeOff = () => false; window.shot = null;
    v.render = function () {
      const s = window.shot;
      if (s) { const c = v.camera; c.clearViewOffset(); c.fov = s.fov; c.up.set(0, 1, 0); c.position.set(...s.eye); c.lookAt(...s.look); c.updateProjectionMatrix(); v.streaks.visible = v.lesson.visible = v.target.visible = false; if (s.show) { v.drone.visible = true; v.drone.scale.setScalar(s.show); }
        v.sky.position.copy(c.position); v.sun.position.sub(v.sun.target.position).add(c.position); v.sun.target.position.copy(c.position); }
      real.call(v);
    };
  });
  return p;
}
async function each(list, many, run) { const q = [...list]; await Promise.all(Array.from({ length: many }, async () => { for (let x; (x = q.shift()); ) try { await run(x); } catch (e) { console.log('FAILED', JSON.stringify(x).slice(0, 80), e.message.split('\n')[0]); process.exitCode = 1; } })); }

if (what === 'stills') {
  const all = [...Object.keys(STILLS).flatMap((s) => ['day', 'dusk', 'night'].map((t) => [s, t, 'clear'])), ...EXTRA].map((s) => [s.filter((x) => x !== 'clear').join('-'), ...s]).filter(([n]) => wanted(n));
  await each(all, 4, async ([name, s, time, weather]) => {
    const [eye, look] = STILLS[s], p = await stage(MAP[s] ?? s, time, weather, { width: 1280, height: 720 });
    const data = await p.evaluate(([eye, look]) => { window.shot = { eye, look, fov: 62 }; for (let i = 0; i < 30; i++) window.step(33); return document.getElementById('scene').toDataURL('image/jpeg', 0.92); }, [eye, look]);
    writeFileSync(`${out}${name}.jpg`, Buffer.from(data.split(',')[1], 'base64')); await p.context().close(); console.log('saved', name);
  });
}
if (what === 'clips') await each(Object.entries(CLIPS).filter(([n]) => wanted(n)), 3, async ([name, [map, time, seconds, eyes, looks]]) => {
  const p = await stage(map, time, 'clear', { width: 1080, height: 1920 }), n = seconds * FPS;
  const film = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-pix_fmt', 'yuv420p', `${out}${name}${process.env.AS ?? ''}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok) => film.on('close', ok));
  if (FROM) await p.evaluate(([n]) => { const v = window.__fpv.view, r = v.render; v.render = () => {}; for (let i = 0; i < n; i++) window.step(1000 / 30); v.render = r; }, [Math.round(FROM * FPS)]);
  for (let i = Math.round(FROM * FPS); i < Math.min(n, Math.round(TO * FPS)); i++) {
    // With a shutter of half a picture, the mixed pictures cover half the time to the next one.
    const shots = Array.from({ length: blur }, (_, k) => { const t = (i + (k / blur) * 0.5) / (n - 1); return { eye: at(eyes, t), look: at(looks, t), fov: 75, ms: blur === 1 ? 1000 / FPS : k ? 500 / FPS / blur : 1000 / FPS - (500 / FPS / blur) * (blur - 1) }; });
    const data = await p.evaluate((shots) => {
      const el = document.getElementById('scene'); if (shots.length === 1) { window.shot = shots[0]; window.step(shots[0].ms); return el.toDataURL('image/jpeg', 0.95); }
      const mix = (window.mix ??= Object.assign(document.createElement('canvas'), { width: el.width, height: el.height })), c = mix.getContext('2d');
      shots.forEach((s, k) => { window.shot = s; window.step(s.ms); c.globalAlpha = 1 / (k + 1); c.drawImage(el, 0, 0); }); return mix.toDataURL('image/jpeg', 0.95);
    }, shots);
    if (!film.stdin.write(Buffer.from(data.split(',')[1], 'base64'))) await new Promise((ok) => film.stdin.once('drain', ok));
  }
  film.stdin.end(); await done; await p.context().close(); console.log('filmed', name);
});
if (what === 'pilot') {
  // The demo pilot flies a lap of a map with a circuit. FAST=2 shows it at twice the speed. It is seen from behind, then from the camera of the drone.
  const map = words[0] ?? 'taj', fast = Number(process.env.FAST ?? 2), behind = Number(process.env.BEHIND ?? 9), p = await stage(map, process.env.TIME ?? 'day', 'clear', { width: 1080, height: 1920 }), sub = Math.max(1, blur);
  const film = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-pix_fmt', 'yuv420p', `${out}pilot-${map}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((ok) => film.on('close', ok));
  await p.evaluate(() => { const f = window.__fpv; f.view.render = ((r) => function () { if (window.quiet) return; r.call(this); })(f.view.render); window.quiet = true; for (let i = 0; i < 40 && f.drone.pos.y < 1.6; i++) f.skip(0.1, 7); });
  for (let i = 0, last = null; i < 70 * FPS; i++) {
    const r = await p.evaluate(([step, sub, chase, i]) => {
      const f = window.__fpv, v = f.view, d = f.drone, el = document.getElementById('scene'), mix = (window.mix ??= Object.assign(document.createElement('canvas'), { width: el.width, height: el.height })), c = mix.getContext('2d');
      for (let k = 0; k < sub; k++) {
        const dt = step / sub; f.skip(dt, 7); const h = (d.heading * Math.PI) / 180, w = (window.eye ??= { x: d.pos.x, y: d.pos.y + 1, z: d.pos.z + 3 }), q = Math.min(1, dt * 3.2), far = 2.5;
        w.x += (d.pos.x - Math.sin(h) * far - w.x) * q; w.y += (d.pos.y + 0.75 - w.y) * q; w.z += (d.pos.z + Math.cos(h) * far - w.z) * q; v.water.u.clock.value += dt;
        // Half of the pictures of a step are mixed: a shutter that is open half of the time.
        if (k < sub / 2 && sub > 1) continue; window.shot = chase ? { eye: [w.x, w.y, w.z], look: [d.pos.x + Math.sin(h) * 3, d.pos.y + 0.4, d.pos.z - Math.cos(h) * 3], fov: 78, show: 1.5 } : null; window.quiet = false; window.step(0); window.quiet = true;
        const n = sub > 1 ? k - Math.ceil(sub / 2) : 0; c.globalAlpha = 1 / (n + 1); c.drawImage(el, 0, 0);
      }
      const s = f.state().race; return { data: mix.toDataURL('image/jpeg', 0.95), last: s.last, crashed: d.crashed };
    }, [fast / FPS, sub, i < behind * FPS, i]);
    if (!film.stdin.write(Buffer.from(r.data.split(',')[1], 'base64'))) await new Promise((ok) => film.stdin.once('drain', ok));
    if (r.crashed) { console.log('CRASHED'); process.exitCode = 1; break; } if (r.last) { last = r.last; console.log('lap', last.toFixed(1), 's, film', (i / FPS).toFixed(1), 's'); break; }
  }
  film.stdin.end(); await done; await p.context().close();
}
if (what === 'measure') {
  // One at a time, and reading a pixel back makes the browser wait until the card has really finished.
  const screens = { desktop: [{ width: 1920, height: 1080 }, 1], phone: [{ width: 844, height: 390 }, 3], retina: [{ width: 1710, height: 1000 }, 2] };
  for (const s of ['valley', 'river', 'harbour', 'sea', 'flood', 'field', 'rooftops', 'taj'].filter((s) => STILLS[s] && wanted(s))) for (const [screen, [viewport, dpr]] of Object.entries(screens)) for (const q of ['high', 'low']) {
    const p = await stage(MAP[s] ?? s, 'day', 'clear', viewport, q, dpr), [eye, look] = STILLS[s];
    const r = await p.evaluate(([eye, look]) => {
      const v = window.__fpv.view, g = v.renderer.getContext(), px = new Uint8Array(4), list = []; window.shot = { eye, look, fov: 75 };
      // Twelve pictures for each reading, so that waiting for the reading itself hardly counts.
      for (let i = 0; i < 25; i++) { window.step(16.7); const t = performance.now(); for (let k = 0; k < 12; k++) v.render(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); if (i >= 5) list.push((performance.now() - t) / 12); }
      list.sort((a, b) => a - b); const { calls, triangles } = v.renderer.info.render, e = g.getExtension('WEBGL_debug_renderer_info');
      return { ms: +list[10].toFixed(2), slow: +list[18].toFixed(2), calls, triangles, card: g.getParameter(e.UNMASKED_RENDERER_WEBGL) };
    }, [eye, look]);
    console.log([s, screen, q, r.ms, r.slow, r.calls, r.triangles, r.card].join('\t')); await p.context().close();
  }
}
await close();
