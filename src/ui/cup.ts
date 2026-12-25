import { Quaternion, Sprite, Vector3, type Camera, type Scene } from 'three';
import { builtIns } from '../race/course';
import { droneFor, firstRound, laps, LEVELS, nextRound, pilots, prepare, roundName, type Cup, type CupFlight, type Level } from '../race/cup';
import { ghostAt } from '../race/ghost';
import { courses, seconds, today } from '../race/records';
import { GhostDrone } from '../render/ghost';
import { save, store } from '../store';
import { badgeNotice } from './log';
import { h } from './dom';
import { coursePicture } from './plan';
import type { Host } from './race';

const place = ['', '1st', '2nd', '3rd', '4th'];

export class CupPages {
  private level: Level = 'Easy';
  constructor(private readonly host: Host) {}
  card() {
    return h('section', { class: 'module' }, h('h3', {}, 'Knock-out cup'),
      h('p', { class: 'muted' }, 'Race three computer pilots. The last pilot in each round is out.'),
      h('button', { class: 'btn go', onclick: () => this.open() }, 'Knock-out cup'));
  }
  open(c = builtIns()[0]) {
    const list = [...builtIns(), today(), ...courses()], best = store.cup[this.level];
    const select = h('select', { class: 'name', 'aria-label': 'Cup course', onchange: () => this.open(list[select.selectedIndex]) },
      list.map((v) => h('option', { selected: c.id === v.id }, (v.id.startsWith('day-') ? 'Today: ' : v.id.startsWith('c-') ? 'My courses: ' : '') + v.name)));
    const cup = firstRound(c, this.level);
    this.host.shell(h('section', { class: 'today cup-intro' }, h('div', {}, h('h2', {}, 'Knock-out cup'),
      h('p', {}, 'Four pilots. Last is out. Fly one lap in rounds 1 and 2. Win the two-lap final to take the cup.'),
      h('p', { class: 'small muted' }, 'Start your motors. Wait for GO. A crash takes you back to your last gate. The clock keeps running.')), coursePicture(c, 240, 180, 'plan side')),
      this.host.field('Course', `${c.gates.length} gates. All pilots fly the ${droneFor(cup).name}.`, select),
      this.host.field('Mode', store.free.mode === 'angle' ? 'The drone levels itself. Easiest for your first cup.' : store.free.mode === 'horizon' ? 'Levels itself, but full stick flips.' : 'Acro: no levelling at all.',
        h('div', { class: 'seg' }, ([['angle', 'Self-level'], ['horizon', 'Horizon'], ['acro', 'Acro']] as const).map(([v, name]) => h('button', { 'aria-pressed': String(store.free.mode === v), onclick: () => { store.free.mode = v; save(); this.open(c); } }, name)))),
      this.host.field('Level', best ? `Best on ${this.level}: ${place[best]}.` : 'Try Easy first.', h('div', { class: 'seg' }, LEVELS.map((v) => h('button', { 'aria-pressed': String(this.level === v), onclick: () => { this.level = v; this.open(c); } }, v)))),
      h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => this.start(cup) }, 'Start cup'), h('button', { class: 'btn', onclick: () => this.host.home() }, 'Back')));
  }
  start(c: Cup) {
    this.host.land();
    const wait = h('p', { class: 'wait mt', role: 'status' }, h('i', { class: 'spin' }), 'Getting the other pilots ready');
    const back = h('button', { class: 'btn', onclick: () => this.open(c.course) }, 'Back');
    this.host.shell(h('h2', {}, c.course.name), h('p', {}, roundName(c) + ', ' + c.level), wait, back);
    const run = prepare(c);
    const slice = () => {
      if (!wait.isConnected) return;
      const until = performance.now() + 6;
      do {
        const r = run.next();
        if (!r.done) continue;
        if (!r.value) return this.host.shell(h('h2', {}, 'Try another course'), h('p', {}, 'The other pilots could not get round this course. Try wider gates or more space between turns.'), back);
        return this.host.cup(c, r.value);
      } while (performance.now() < until);
      window.setTimeout(slice, 0);
    };
    requestAnimationFrame(() => window.setTimeout(slice, 0));
  }
  results(f: CupFlight) {
    const c = f.cup, rows = f.result!, next = nextRound(c, rows), out = rows.at(-1)!.id, won = !next && !!out;
    const best = out ? c.rivals.length : c.rivals.length + 1;
    store.cup[c.level] = Math.min(store.cup[c.level] ?? 4, best); save();
    const tip = f.crashes ? `${f.crashes} ${f.crashes === 1 ? 'crash' : 'crashes'}. Slow down before each turn.` :
      `No crashes. ${f.passes} of ${c.course.gates.length * laps(c) + 1} gates passed. Aim for the middle of the green side.`;
    this.host.modal(h('h2', {}, won ? 'You won the cup!' : next ? 'You are through!' : 'Good try. You are out.'),
      h('p', {}, `${roundName(c)}, ${c.level}. ${out ? pilots[out].name + ' is out.' : tip}`),
      badgeNotice(), h('ol', { class: 'places cup-places' }, rows.map(({ id, time }, i) => h('li', { class: id === 0 ? 'you' : '' },
        h('b', {}, place[i + 1]), h('i', { style: 'background:' + pilots[id].color }), h('span', {}, pilots[id].name, id === out && ' (out)'), h('em', {}, time === null ? 'Unfinished' : seconds(time))))),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.start(next ?? firstRound(c.course, c.level)) }, next ? 'Next round' : won ? 'Race again' : 'Try again'),
        h('button', { class: 'btn', onclick: () => { this.host.land(); this.open(c.course); } }, 'Back')));
  }
}

/** Replay only. The other pilots cannot hit us or change their speed. */
export class CupView {
  private readonly drones: GhostDrone[];
  private readonly p = new Vector3(); private readonly q = new Quaternion();
  private readonly place = h('b'); private readonly lap = h('span'); private readonly gate = h('span');
  private readonly big = h('b'); private readonly tip = h('span');
  readonly root = h('div', { class: 'flybar cup-bar' }, h('div', { class: 'lap' }, this.place, this.lap, this.gate));
  readonly count = h('div', { class: 'count cup-count', role: 'status' }, this.big, this.tip);
  constructor(readonly flight: CupFlight, scene: Scene, private readonly beep: (n: number[]) => void) {
    this.drones = flight.rivals.map(({ id }) => {
      const ghost = new GhostDrone({ ...pilots[id], small: flight.drone.spec.id === 'whoop' }); scene.add(ghost.root); return ghost;
    });
  }
  draw(camera: Camera, arm: string) {
    const f = this.flight, t = f.time, n = f.cup.course.gates.length;
    if (f.result) { this.root.remove(); this.count.remove(); return; }
    // Separate the name tags when the drones fly in a line.
    camera.updateMatrixWorld();
    const labels: { x: number; y: number; w: number; h: number }[] = [{ x: 0, y: 0, w: 44 / innerWidth, h: 44 / innerHeight }];
    f.rivals.forEach(({ flight }, i) => {
      if (ghostAt(flight, Math.max(t, 0), this.p, this.q)) this.drones[i].show(this.p, this.q, camera);
      else this.drones[i].hide();
      const root = this.drones[i].root, tag = root.children.find((v) => v instanceof Sprite);
      if (!root.visible || !tag) return;
      const p = this.p.add(tag.position).applyMatrix4(camera.matrixWorldInverse);
      if (p.z >= 0) return;
      const w = -tag.scale.x * camera.projectionMatrix.elements[0] / p.z, h = -tag.scale.y * camera.projectionMatrix.elements[5] / p.z;
      const { x, y } = p.applyMatrix4(camera.projectionMatrix);
      let at = x;
      for (const candidate of [x, x - w * 1.25, x + w * 1.25, x - w * 2.5, x + w * 2.5]) {
        if (Math.abs(candidate) + w / 2 < 1 && labels.every((l) => Math.abs(l.y - y) > (l.h + h) / 2 || Math.abs(l.x - candidate) > (l.w + w) * 0.53)) { at = candidate; break; }
      }
      tag.center.x = 0.5 + (x - at) / w;
      labels.push({ x: at, y, w, h });
    });
    const set = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
    const big = t < 0 ? String(Math.ceil(-t)) : t < 1 ? 'GO' : '';
    if (this.big.textContent !== big && big) this.beep([t < 0 ? 520 : 1040]);
    set(this.big, big); set(this.tip, t < 0 ? f.drone.armed ? 'Get ready. Wait for GO.' : arm : '');
    const at = f.standings().findIndex((p) => !p.id) + 1;
    set(this.place, `${place[at]} of ${f.rivals.length + 1}`); set(this.lap, `Lap ${f.lap}/${laps(f.cup)}`); set(this.gate, `Gate ${f.laps!.gate + 1}/${n}`);
  }
  dispose() { for (const d of this.drones) d.dispose(); }
}
