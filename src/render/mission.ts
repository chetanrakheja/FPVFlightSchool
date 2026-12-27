import {
  AdditiveBlending, Color, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, Group, LinearFilter,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, NearestFilter, Object3D, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Quaternion, RGBAFormat, RingGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, type Material, type Scene, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LeadBoat, Collect, Drop, Follow, Football, Inspect, Search, Trolley } from '../lessons/jobs';
import { Cover } from '../lessons/jobs';
import type { LessonRunner } from '../lessons/runner';
import type { Part, Step } from '../lessons/types';
import { RescueView, waiting } from './boat';
import { HALF } from '../lessons/stack';
import { Load, type Cargo, type CargoKind } from '../sim/load';
import type { Drone } from '../sim/drone';
import { headingVec, rad, type V3 } from '../sim/world';
import { crack, door, hotSpot, lostDrone, NilgaiView, oddThing, Searchlight } from './extras';
import { smoke } from './smoke';

const ORANGE = '#ff5a1f', GREEN = '#37b36b', PAPER = '#fffaf0', BLUE = '#58c4ff';
const CARGO: Record<CargoKind, { size: V3; color: string; band: string }> = {
  crate: { size: [0.4, 0.34, 0.4], color: '#a8743c', band: '#6b4520' }, medicine: { size: [0.42, 0.32, 0.34], color: '#fbfaf5', band: '#d8301f' },
  parcel: { size: [0.42, 0.3, 0.34], color: '#c79a63', band: '#2b6fb5' }, relief: { size: [0.46, 0.32, 0.36], color: '#2f79c2', band: '#fffaf0' }, sandbag: { size: [0.4, 0.26, 0.3], color: '#d9b36a', band: '#ff5a1f' },
  jackets: { size: [0.5, 0.26, 0.42], color: '#ff6a1a', band: '#f7e04a' }, block: { size: [2 * HALF, 0.6, 2 * HALF], color: '#e8a13a', band: '#fffaf0' },
  tank: { size: [1, 0.9, 1], color: '#26333a', band: '#58c4ff' }, part: { size: [0.9, 0.8, 0.9], color: '#8e9aa0', band: '#f5b31b' }, container: { size: [1.05, 0.9, 1.05], color: '#c2502f', band: '#fffaf0' },
};
const solid = (color: string, extra: object = {}) => new MeshStandardMaterial({ color, roughness: 0.75, ...extra });
const flat = (color: string, opacity = 1) => new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: DoubleSide });
const BALLOONS = ['#e8352b', '#f5b31b', '#2f8fe0', '#37b36b', '#d94fa3'];

/** Draws everything the practical jobs add to a map. It only reads the runner, so it cannot change how a job goes. */
export class MissionView {
  readonly root = new Group();
  private step: Step | null = null; private job: unknown = null;
  private readonly scene = new Group(); private readonly cargo = new Group();
  private readonly line = new Mesh(new CylinderGeometry(0.012, 0.012, 1, 6).translate(0, -0.5, 0), new MeshBasicMaterial({ color: '#1b2723' }));
  private loads = new Map<Load, Group>();
  private parts: Object3D[] = [];
  private paint: { tex: DataTexture; data: Uint8Array; version: number } | null = null;
  private spot: Mesh | null = null; private drops: Points | null = null; private readonly fall: { p: Vector3; v: Vector3 }[] = [];
  private pops: { o: Object3D; t: number }[] = [];
  private next = 0; private time = 0; private rescue: RescueView | null = null;
  private smoke: ReturnType<typeof smoke> | null = null; private nilgai: NilgaiView | null = null; private light: Searchlight | null = null;
  private readonly v = new Vector3(); private readonly down = new Vector3(0, -1, 0); private readonly level = new Quaternion();

  constructor() { this.root.add(this.scene, this.cargo, this.line); }

  private readonly belly = new PerspectiveCamera(80, 1, 0.05, 200);
  /** A second small picture, looking straight down, as delivery drones have. Box in screen pixels. */
  lookDown(gl: WebGLRenderer, scene: Scene, d: Drone, b: { x: number; y: number; w: number; h: number }) {
    const c = this.belly, y = innerHeight - b.y - b.h; c.aspect = b.w / b.h; c.updateProjectionMatrix();
    c.position.copy(d.pos).addScaledVector(this.down, 0.08); headingVec(d.heading, c.up); c.lookAt(this.v.copy(c.position).add(this.down));
    gl.setScissorTest(true); gl.setViewport(b.x, y, b.w, b.h); gl.setScissor(b.x, y, b.w, b.h); gl.render(scene, c);
    gl.setScissorTest(false); gl.setViewport(0, 0, innerWidth, innerHeight);
  }

  private empty(g: Group) {
    g.traverse((o) => { if (o instanceof Mesh || o instanceof Points) { (o.geometry as BufferGeometry).dispose(); for (const m of [o.material].flat() as (Material & { map?: { dispose(): void } | null })[]) { m.map?.dispose(); m.dispose(); } } });
    g.clear();
  }
  clear() { this.shine(null); this.empty(this.scene); this.empty(this.cargo); this.loads.clear(); this.step = this.job = null; this.reset(); this.line.visible = false; }
  private reset() { this.parts = []; this.paint = null; this.spot = null; this.drops = null; this.fall.length = 0; this.pops = []; this.smoke = this.nilgai = this.rescue = null; }
  /** The searchlight stays on from step to step. */
  private shine(r: LessonRunner | null) {
    if (!!r?.lesson.searchlight !== !!this.light) { if (this.light) { this.root.remove(this.light.root); this.light.dispose(); this.light = null; } else this.root.add((this.light = new Searchlight()).root); }
    if (r) this.light?.update(r.drone, r.lesson.tilt);
  }
  private add(g: BufferGeometry, m: Material, x = 0, y = 0, z = 0, to: Group = this.scene) { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = m instanceof MeshStandardMaterial; to.add(o); return o; }

  update(r: LessonRunner | null, dt: number) {
    if (!r) { if (this.step) this.clear(); this.line.visible = false; return; }
    this.time += dt; this.shine(r); if (this.smoke) this.smoke.material.uniforms.time.value = this.time;
    if (r.job !== this.job || r.step !== this.step) { this.empty(this.scene); this.reset(); this.step = r.step; this.job = r.job; this.build(r); }
    this.cargoes(r);
    const s = r.step, j = r.job;
    if (j instanceof Cover) this.cover(j, r, dt);
    if (s.kind === 'lead') this.rescue?.update(j as LeadBoat, r.drone, dt);
    if (s.kind === 'trolley') {
      this.parts[0].position.copy((j as Trolley).pos);
      (this.parts[1] as Mesh<RingGeometry, MeshBasicMaterial>).material.color.set(r.ok ? GREEN : ORANGE);
    }
    if (s.kind === 'football') {
      const keeper = this.parts[0]; keeper.position.copy((j as Football).keeper);
      for (const o of keeper.children) if (o.name === 'rotor') o.rotation.y = this.time * 25;
    }
    if (s.kind === 'collect') this.collect(j as Collect, s.what, dt);
    if (s.kind === 'follow') this.follow(j as Follow, s.what);
    if (s.kind === 'search') (j as Search).found.forEach((f, i) => { const m = this.parts[i * 2]; m.visible = f; if (s.herds) { const p = (j as Search).at[i]; m.position.set(...p); } const arm = this.parts[i * 2 + 1]; if (s.what === 'goat') arm.rotation.x = 0.3 + Math.sin(this.time * 2 + i) * 0.45; else if (s.what === 'person') arm.rotation.z = 2.5 + Math.sin(this.time * 7 + i) * 0.45; });
    if (this.nilgai) this.nilgai.update((j as Search).at, this.time);
    if (s.kind === 'inspect') { this.scene.traverse((o) => { if (o.name === 'flame') o.scale.y = 1 + 0.25 * Math.sin(this.time * 4 + o.id); }); const at = (j as Inspect).index; this.parts.forEach((o, i) => { const m = (o as Mesh<TorusGeometry, MeshBasicMaterial>).material; m.color.set(i < at || r.done ? GREEN : i === at ? (r.ok ? GREEN : ORANGE) : PAPER); m.opacity = i === at ? 1 : 0.55; o.scale.setScalar(i === at ? 1 + 0.06 * Math.sin(this.time * 5) : 1); }); }
    if (s.kind === 'drop' || s.kind === 'pickup') this.parts.forEach((o) => { o.position.y = o.userData.y + Math.sin(this.time * 3) * 0.12; o.visible = Math.hypot(o.position.x - r.drone.pos.x, o.position.z - r.drone.pos.z) > 4; });
  }

  private build(r: LessonRunner) {
    const s = r.step, ground = r.world.heightAt.bind(r.world);
    const arrow = (x: number, y: number, z: number, k = 1) => { const o = this.add(new ConeGeometry(0.32 * k, 0.8 * k, 4).rotateX(Math.PI), flat(ORANGE), x, y, z); o.userData.y = y; this.parts.push(o); };
    if (s.kind === 'pickup') {
      this.add(new RingGeometry(0.9, 1.02, 40).rotateX(-Math.PI / 2), flat(ORANGE, 0.9), s.at[0], s.at[1] + 0.05, s.at[2]); arrow(s.at[0], s.at[1] + 2.9, s.at[2], 0.7);
    } else if (s.kind === 'drop') {
      const { at } = (r.job as Drop).s;
      for (const [k, c] of [[1, ORANGE], [0.62, PAPER], [0.28, ORANGE]] as const) this.add(new RingGeometry(s.r * k - 0.16 * Math.min(1, s.r / 2.5), s.r * k, 48).rotateX(-Math.PI / 2), flat(c, 0.95), at[0], at[1] + 0.06, at[2]);
      this.add(new CircleGeometry(s.r, 48).rotateX(-Math.PI / 2), flat('#1b2723', 0.35), at[0], at[1] + 0.04, at[2]); arrow(at[0], at[1] + 5.5, at[2]);
      r.lesson.people?.forEach((p, i) => this.scene.add(waiting(p, i)));
    } else if (s.kind === 'lead') this.scene.add((this.rescue = new RescueView(r.job as LeadBoat)).root);
    else if (s.kind === 'trolley') this.trolley();
    else if (s.kind === 'football') this.keeper();
    else if (s.kind === 'cover' && r.job instanceof Cover) this.plot(r.job);
    else if (s.kind === 'inspect') for (const p of s.parts) {
      const near = (s.near + s.far) / 2, f = headingVec(p.side), o = this.add(new TorusGeometry(near * 0.1, near * 0.008, 8, 40), new MeshBasicMaterial({ color: PAPER, transparent: true, depthTest: false }), p.at[0] + f.x * 0.06, p.at[1], p.at[2] + f.z * 0.06);
      if (s.mark) this.seen(s.mark, p, s.parts.indexOf(p), ground);
      const lean = s.tilt ?? r.lesson.tilt; o.rotation.set(lean < 0 ? rad(lean) : 0, Math.PI - rad(p.side), 0, 'YXZ'); o.renderOrder = 4; this.parts.push(o);
      if (r.drone.spec.small) { const card = this.add(new PlaneGeometry(0.36, 0.24), flat('#ffffff'), p.at[0] + f.x * 0.02, p.at[1], p.at[2] + f.z * 0.02); card.rotation.y = -rad(p.side) + Math.PI; for (let i = 0; i < 9; i++) { const b = this.add(new PlaneGeometry(0.008 + (i % 3) * 0.006, 0.13), flat('#111111')); card.add(b); b.position.set(-0.13 + i * 0.032, 0, 0.004); } }
    } else if (s.kind === 'search') s.targets.forEach((t, i) => this.hidden(s.what, t, i, ground(t[0], t[2])));
    else if (s.kind === 'collect') s.items.forEach((p, i) => this.parts.push(s.what === 'balloon' ? this.balloon(p, i) : this.coin(p, Math.min(1, s.r / 1.4))));
    else if (s.kind === 'follow') this.parts.push(s.what === 'jeep' ? this.jeep() : this.firefly());
    else if (s.kind === 'orbit') {
      this.add(new SphereGeometry(1.1, 24, 16), solid('#f2c01d', { emissive: '#f2c01d', emissiveIntensity: 0.25 }), ...s.at); this.add(new CylinderGeometry(0.08, 0.08, s.at[1], 8), solid('#f4f1e8'), s.at[0], s.at[1] / 2, s.at[2]);
      for (const q of [s.near, s.far]) this.add(new RingGeometry(q - 0.08, q + 0.08, 72).rotateX(-Math.PI / 2), flat(PAPER, 0.7), s.at[0], 0.05, s.at[2]);
    }
  }

  /** Something to search for: a mark that shows once it is found, and the thing itself. */
  private hidden(what: Extract<Step, { kind: 'search' }>['what'], t: V3, i: number, y: number) {
    if (what === 'goat') return this.goat(t, i);
    if (what === 'person') return this.person(t, i, y);
    if (what === 'panel') return this.panel(t);
    if (what === 'container') return this.roofMark(t);
    const [x, foot, z] = t; this.mark(x, foot, z, what === 'smoke' ? 24 : 9);
    if (what === 'thing' || what === 'drone') { const o = what === 'thing' ? oddThing(i) : lostDrone(); o.position.set(x, foot, z); if (what === 'thing') o.rotation.y = i * 1.3; this.scene.add(o); this.parts.push(o); return; }
    const s = this.step as Extract<Step, { kind: 'search' }>, only = new Group(); this.scene.add(only); this.parts.push(only); if (i) return;
    if (what === 'smoke') this.scene.add((this.smoke = smoke(s.targets))); else { this.nilgai = new NilgaiView((this.job as Search).herds!); this.scene.add(this.nilgai.mesh); }
  }
  private seen(mark: 'hot' | 'crack' | 'door', p: Part, i: number, ground: (x: number, z: number) => number) {
    if (mark === 'hot') { const g = hotSpot(p.at[0], p.at[2], ground, p.at[1]); g.position.set(...p.at); this.scene.add(g); if (!i) this.scene.add((this.smoke = smoke((this.step as Extract<Step, { kind: 'inspect' }>).parts.map((q) => q.at)))); return; }
    // The face of the wall, not the place of the camera: the nearest straight side.
    const o = mark === 'crack' ? crack(i) : door(), side = Math.round(p.side / 90) * 90, f = headingVec(side); o.position.set(p.at[0] + f.x * 0.02, p.at[1], p.at[2] + f.z * 0.02); o.rotation.y = Math.PI - rad(side); this.scene.add(o);
  }

  private trolley() {
    const g = new Group(), steel = solid('#313b43'), yellow = solid('#ffcd38');
    this.add(new BoxGeometry(2.7, 0.22, 4.3), yellow, 0, -0.2, 0, g);
    this.add(new BoxGeometry(2.5, 0.1, 4.1), steel, 0, -0.05, 0, g);
    for (const s of [-1, 1]) for (const k of [-1, 1]) {
      this.add(new CylinderGeometry(0.24, 0.24, 0.25, 14).rotateZ(Math.PI / 2), steel, s * 0.85, -0.49, k * 1.45, g);
      this.add(new BoxGeometry(0.42, 0.08, 0.2), flat(PAPER), s, -0.18, k * 2.15, g);
    }
    const ring = this.add(new RingGeometry(0.9, 1.08, 48).rotateX(-Math.PI / 2), flat(ORANGE), 0, 0.02, 0, g);
    for (const s of [-1, 1]) this.add(new BoxGeometry(0.14, 0.03, 1), flat(PAPER), s * 0.3, 0.01, 0, g);
    this.add(new BoxGeometry(0.6, 0.03, 0.14), flat(PAPER), 0, 0.01, 0, g);
    this.scene.add(g); this.parts.push(g, ring);
  }

  private keeper() {
    const g = new Group(), frame = solid('#152136'), red = flat('#ff3048');
    this.add(new SphereGeometry(0.34, 14, 10).scale(1, 0.72, 1), red, 0, 0, 0, g);
    this.add(new BoxGeometry(0.5, 0.2, 0.2), frame, 0, 0, 0.24, g);
    for (const s of [-1, 1]) {
      this.add(new BoxGeometry(0.12, 0.055, 0.03), flat(PAPER), s * 0.11, 0, 0.35, g);
      this.add(new BoxGeometry(1.4, 0.09, 0.1).rotateY(s * 0.58), frame, 0, 0, 0, g);
      for (const k of [-1, 1]) {
        this.add(new TorusGeometry(0.26, 0.035, 6, 20).rotateX(Math.PI / 2), red, s * 0.55, 0.06, k * 0.36, g);
        this.add(new BoxGeometry(0.47, 0.025, 0.07), flat(PAPER, 0.7), s * 0.55, 0.08, k * 0.36, g).name = 'rotor';
      }
    }
    this.add(new TorusGeometry(0.8, 0.024, 6, 32), red, 0, 0, 0, g);
    this.scene.add(g); this.parts.push(g);
  }

  /* cargo */
  private box({ what: k, color: own }: Cargo) {
    const g = new Group(), { size: [w, h, d], color: usual, band } = CARGO[k], color = own ?? usual;
    this.add(new BoxGeometry(w, h, d), solid(color), 0, 0, 0, g); this.add(new BoxGeometry(w * 0.16, h + 0.01, d + 0.01), solid(band), 0, 0, 0, g);
    if (k === 'medicine') this.add(new BoxGeometry(w * 0.5, h + 0.012, d * 0.16), solid(band), 0, 0, 0, g); else this.add(new BoxGeometry(w + 0.01, h + 0.01, d * 0.16), solid(band), 0, 0, 0, g);
    this.add(new TorusGeometry(0.05, 0.012, 6, 16), solid('#33393b'), 0, h / 2 + 0.04, 0, g);
    this.cargo.add(g); return g;
  }
  /** A big crate on the line would hide the place it must go to, so it is see-through until it is let go. */
  private glassy(g: Group, on: boolean) {
    for (const o of g.children) { const m = (o as Mesh<BufferGeometry, MeshStandardMaterial>).material; if (m.transparent !== on) { m.transparent = on; m.opacity = on ? 0.3 : 1; m.depthWrite = !on; m.needsUpdate = true; } }
  }
  /** While a crash is shown again: where the drone and its load were then. */
  past: { pos: Vector3; load: Vector3; held: boolean } | null = null;
  private cargoes(r: LessonRunner) {
    // A later pick-up is already waiting on the ground, so the pilot can see where to go.
    const now = new Set([...r.placed, ...(r.load ? [r.load] : [])]);
    for (const [l, g] of this.loads) if (!now.has(l)) { this.empty(g); this.cargo.remove(g); this.loads.delete(l); }
    for (const l of now) { let g = this.loads.get(l); if (!g) this.loads.set(l, (g = this.box(l.cargo))); const held = this.past && l === r.load ? this.past.held : l.held; g.position.copy(this.past && l === r.load ? this.past.load : l.pos); if (!held) g.quaternion.slerp(this.level, 0.25); if (l.cargo.what === 'block') this.glassy(g, held); }
    const l = r.load, from = this.past?.pos ?? r.drone.pos, to = this.past?.load ?? l?.pos; this.line.visible = !!l && (this.past ? this.past.held : l.held);
    if (l && to && this.line.visible) {
      const g = this.loads.get(l)!, dir = this.v.copy(to).sub(from), n = Math.max(0.05, dir.length() - l.r);
      this.line.position.copy(from); this.line.scale.y = n; dir.normalize(); this.line.quaternion.setFromUnitVectors(this.down, dir); g.quaternion.copy(this.line.quaternion);
    }
  }

  /* covering a plot */
  private plot(j: Cover) {
    const a = j.s.area, w = a.x1 - a.x0, d = a.z1 - a.z0, y = j.s.floor + 0.12, cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2;
    const data = new Uint8Array(j.nx * j.nz * 4), tex = new DataTexture(data, j.nx, j.nz, RGBAFormat); tex.colorSpace = SRGBColorSpace; tex.magFilter = j.s.job === 'map' ? NearestFilter : LinearFilter; tex.needsUpdate = true;
    this.paint = { tex, data, version: -1 };
    const over = this.add(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), cx, y, cz);
    // The first row of the texture is the south edge of a flat plane; ours starts in the north.
    over.scale.z = -1; (over.material as MeshBasicMaterial).side = DoubleSide; over.renderOrder = 1;
    for (const [x, z, p, q] of [[cx, a.z0, w, 0.25], [cx, a.z1, w, 0.25], [a.x0, cz, 0.25, d], [a.x1, cz, 0.25, d]] as const) this.add(new BoxGeometry(p, 0.1, q), flat(PAPER), x, y, z);
    for (let i = 0; i < j.way.length; i += 2) {
      const [p, q] = [j.way[i], j.way[i + 1]], len = Math.hypot(q[0] - p[0], q[1] - p[1]), o = this.add(new PlaneGeometry(j.s.job === 'map' ? 0.5 : 0.22, len).rotateX(-Math.PI / 2), flat(PAPER, 0.8), (p[0] + q[0]) / 2, y + 0.06, (p[1] + q[1]) / 2);
      o.rotation.y = Math.atan2(p[0] - q[0], p[1] - q[1]); o.renderOrder = 2; this.parts.push(o);
      for (let k = 1; k < 5; k++) { const t = this.add(new ConeGeometry(j.s.job === 'map' ? 1 : 0.5, j.s.job === 'map' ? 2.4 : 1.2, 3).rotateX(-Math.PI / 2).scale(1, 0.02, 1), flat(PAPER, 0.8)); o.add(t); t.position.set(0, 0.02, len * (0.5 - k / 5)); t.renderOrder = 2; }
    }
    if (j.s.job === 'map') { const g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.spot = this.add(g, flat(BLUE, 0.16), 0, y + 0.1, 0); this.spot.renderOrder = 3; return; }
    this.spot = this.add(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flat(BLUE, 0.55), 0, y + 0.12, 0); this.spot.renderOrder = 3;
    for (let i = 0; i < 160; i++) this.fall.push({ p: new Vector3(0, -50, 0), v: new Vector3() });
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(480).fill(-50), 3));
    this.drops = new Points(g, new PointsMaterial({ color: '#dff3ff', size: 0.07, transparent: true, opacity: 0.8 })); this.drops.frustumCulled = false; this.scene.add(this.drops);
  }
  private cover(j: Cover, r: LessonRunner, dt: number) {
    const p = this.paint, d = r.drone, ns = j.s.along === 'ns';
    if (p && p.version !== j.version) {
      p.version = j.version;
      for (let i = 0; i < j.n.length; i++) { const o = i * 4, g = j.good[i], part = j.n[i] > 0; p.data[o] = g ? 38 : 255; p.data[o + 1] = g ? 190 : 140; p.data[o + 2] = g ? 98 : 30; p.data[o + 3] = g ? 135 : part ? 105 : 0; }
      p.tex.needsUpdate = true;
    }
    const row = Math.min(this.parts.length - 1, j.leg >> 1);
    this.parts.forEach((o, i) => { for (const m of [o, ...o.children]) { const c = (m as Mesh<BufferGeometry, MeshBasicMaterial>).material; c.color.set(i === row ? ORANGE : PAPER); c.opacity = i === row ? 1 : 0.4; } });
    if (this.spot) {
      const [w, l] = j.s.job === 'map' ? j.shot : [5.6, 2]; this.spot.scale.set(ns ? w : l, 1, ns ? l : w); this.spot.position.x = j.spot.x; this.spot.position.z = j.spot.z; this.spot.visible = !d.onGround;
      if (j.s.job === 'spray') (this.spot.material as MeshBasicMaterial).opacity = j.spraying ? 0.6 : 0.25;
    }
    if (!this.drops) return;
    const pos = this.drops.geometry.attributes.position as BufferAttribute;
    if (j.spraying) for (let i = 0; i < 4; i++) {
      const q = this.fall[this.next++ % this.fall.length], a = (Math.random() - 0.5) * 2, b = headingVec(d.heading + 90, this.v);
      q.p.copy(d.pos).addScaledVector(b, a * 0.35); q.p.y -= 0.1; q.v.set(b.x * a * 2 + d.wind.x, -2, b.z * a * 2 + d.wind.z);
    }
    this.fall.forEach((q, i) => { if (q.p.y > -10) { q.p.addScaledVector(q.v, dt); if (q.p.y < j.s.floor) q.p.y = -50; } pos.setXYZ(i, q.p.x, q.p.y, q.p.z); });
    pos.needsUpdate = true;
  }

  /* things to find, follow and collect */
  private goat([x, , z]: V3, i: number) {
    const coat = '#fff6dc', brown = '#663c21', group = new Group(), pieces: BufferGeometry[] = [];
    // Join the coloured pieces in two batches so the head can nod independently.
    const piece = (geo: BufferGeometry, tint: string, x: number, y: number, z: number) => {
      const color = new Color(tint), n = geo.attributes.position.count, rgb = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) color.toArray(rgb, 3 * i);
      geo.setAttribute('color', new BufferAttribute(rgb, 3)); pieces.push(geo.translate(x, y, z));
    };
    const join = (y: number, z: number) => this.add(mergeGeometries(pieces.splice(0))!, solid('#ffffff', { vertexColors: true, flatShading: true }), 0, y, z, group);
    piece(new SphereGeometry(1, 9, 7).scale(0.34, 0.37, 0.63), coat, 0, 0.72, 0);
    for (const s of [-1, 1]) for (const k of [-1, 1]) {
      piece(new CylinderGeometry(0.1, 0.06, 0.55, 6), coat, s * 0.19, 0.35, k * 0.36);
      piece(new CylinderGeometry(0.065, 0.08, 0.14, 6), brown, s * 0.19, 0.07, k * 0.36);
    }
    piece(new ConeGeometry(0.11, 0.35, 6).rotateX(-0.6), coat, 0, 0.97, -0.58);
    piece(new CylinderGeometry(0.23, 0.25, 0.22, 8), BALLOONS[i], 0, 0.95, 0.43);
    piece(new SphereGeometry(0.095, 6, 5), '#ffd035', 0, 0.84, 0.68);
    join(0, 0);
    piece(new SphereGeometry(0.25, 9, 7).scale(0.96, 1.14, 1.18), coat, 0, 0.2, 0.12);
    piece(new SphereGeometry(0.13, 8, 6), brown, 0, 0.11, 0.36);
    for (const s of [-1, 1]) {
      piece(new ConeGeometry(0.07, 0.3, 6).rotateX(-0.5), brown, s * 0.12, 0.52, 0);
      piece(new SphereGeometry(0.047, 6, 5), '#171b22', s * 0.15, 0.24, 0.33);
      piece(new SphereGeometry(0.09, 6, 5).scale(2, 0.75, 1).rotateZ(-s * 0.35), brown, s * 0.27, 0.31, 0.08);
    }
    group.position.set(x, 0, z); group.scale.setScalar(1.3); group.rotation.y = 1 + i * 2; this.scene.add(group);
    this.mark(x, 0, z); this.parts.push(join(0.98, 0.43));
  }

  private person(t: V3, i: number, y: number) {
    const g = new Group(), color = ['#e23b6d', '#f1b81c', '#29a3d9', '#7a4fd0', '#f0642c'][i % 5];
    this.add(new PlaneGeometry(2.4, 1.8).rotateX(-Math.PI / 2), solid(i % 2 ? '#ff8a1e' : '#f7e04a'), 0, 0.03, 0, g);
    for (const s of [-1, 1]) this.add(new CylinderGeometry(0.08, 0.07, 0.8, 8), solid('#37424b'), s * 0.11, 0.42, 0, g);
    this.add(new CapsuleGeometry(0.2, 0.42, 4, 10), solid(color), 0, 1.12, 0, g); this.add(new SphereGeometry(0.14, 12, 10), solid('#8d5c3c'), 0, 1.62, 0, g);
    this.add(new CylinderGeometry(0.05, 0.05, 0.6, 8).translate(0, -0.28, 0), solid(color), 0.24, 1.36, 0, g);
    const arm = this.add(new CylinderGeometry(0.05, 0.05, 0.6, 8).translate(0, -0.28, 0), solid(color), -0.24, 1.36, 0, g);
    g.position.set(t[0], y, t[2]); this.scene.add(g); this.mark(t[0], y, t[2]); this.parts.push(arm);
  }
  /** A pillar of light over something that has been found. */
  private mark(x: number, y: number, z: number, tall = 9) {
    const g = new Group(); this.add(new CylinderGeometry(tall / 6, tall / 6, tall, 24, 1, true), flat(GREEN, 0.3), 0, tall / 2, 0, g); this.add(new RingGeometry(1.5, 1.8, 32).rotateX(-Math.PI / 2), flat(GREEN), 0, 0.08, 0, g);
    g.position.set(x, y, z); g.visible = false; this.scene.add(g); this.parts.push(g);
  }
  private panel(t: V3) {
    this.mark(t[0], 1.8, t[2], 3);
    // Lies on the tilted glass: high edge to the north, as the map builds it.
    const o = this.add(new PlaneGeometry(5.6, 3.5), new MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.92, side: DoubleSide }), t[0], t[1] + 0.14, t[2]); o.rotation.x = -Math.PI / 2 + Math.atan2(1.2, 3.6);
    const hot = this.add(new CircleGeometry(0.8, 24), flat('#fff1a8', 0.9)); o.add(hot); hot.position.set(0.8, -0.3, 0.02); this.parts.push(o);
  }
  /** An orange roof with a white cross. The search looks for the shape as well as the colour. */
  private roofMark(t: V3) {
    this.mark(t[0], t[1], t[2], 5);
    const g = new Group(); this.add(new PlaneGeometry(2.3, 11.9).rotateX(-Math.PI / 2), flat('#ff7a1a'), 0, 0, 0, g);
    for (const s of [-1, 1]) this.add(new PlaneGeometry(0.42, 4.2).rotateX(-Math.PI / 2).rotateY(s * 0.5), flat(PAPER), 0, 0.02, 0, g);
    g.position.set(t[0], t[1] + 0.05, t[2]); this.scene.add(g); this.parts.push(g);
  }
  private balloon(p: V3, i: number) {
    const g = new Group(), color = BALLOONS[i % BALLOONS.length], b = this.add(new SphereGeometry(0.85, 24, 18), solid(color, { roughness: 0.25, emissive: color, emissiveIntensity: 0.15 }), 0, 0, 0, g); b.scale.y = 1.2;
    this.add(new ConeGeometry(0.12, 0.18, 10), solid(color), 0, -1.08, 0, g); this.add(new CylinderGeometry(0.012, 0.012, 2.2, 5), solid('#f4f1e8'), 0, -2.2, 0, g);
    g.position.set(...p); this.scene.add(g); return g;
  }
  private coin(p: V3, size = 1) {
    const g = new Group(), gold = solid('#ffc52e', { metalness: 0.35, roughness: 0.3, emissive: '#c98a00', emissiveIntensity: 0.55 });
    this.add(new CylinderGeometry(0.75 * size, 0.75 * size, 0.14 * size, 28).rotateX(Math.PI / 2), gold, 0, 0, 0, g); this.add(new TorusGeometry(0.75 * size, 0.08 * size, 8, 28), gold, 0, 0, 0, g);
    g.position.set(...p); this.scene.add(g); return g;
  }
  private collect(j: Collect, what: string, dt: number) {
    j.got.forEach((got, i) => {
      const o = this.parts[i], p = j.s.items[i];
      if (got && o.visible && !this.pops.some((q) => q.o === o)) {
        if (what === 'balloon') {
          // Switch to small screen-sized flecks. A growing sphere can swallow the FPV camera.
          o.visible = false;
          const points = new BufferGeometry().setFromPoints(Array.from({ length: 12 }, (_, k) =>
            new Vector3(Math.sin(k * 2.4), Math.cos(k * 2.4), Math.sin(k * 5) * 0.35)));
          const burst = new Points(points, new PointsMaterial({ color: BALLOONS[i % BALLOONS.length], size: 5, sizeAttenuation: false }));
          burst.position.copy(o.position); this.scene.add(burst); this.pops.push({ o: burst, t: 0 });
        } else this.pops.push({ o, t: 0 });
      }
      if (what === 'coin') o.rotation.y = this.time * 2.4 + i * 0.4;
      if (!got) { o.scale.setScalar(i === j.cur ? 1.12 + 0.08 * Math.sin(this.time * 6) : 1); o.position.y = p[1] + 0.12 * Math.sin(this.time * 1.4 + i); }
    });
    for (const q of this.pops) { q.t += dt; q.o.scale.setScalar(q.o instanceof Points ? 0.6 + 3 * q.t : Math.max(0.01, 1 + q.t * 5 - q.t * q.t * 40)); if (q.t > 0.28) q.o.visible = false; }
    this.pops = this.pops.filter((q) => q.o.visible);
  }
  private jeep() {
    const g = new Group(), body = solid('#2f7d4f'), dark = solid('#20272a'), lamp = new MeshBasicMaterial({ color: '#fff3c4' });
    this.add(new BoxGeometry(1.8, 0.6, 3.8), body, 0, -0.1, 0, g); this.add(new BoxGeometry(1.7, 0.3, 1.2), body, 0, 0.3, -1.25, g); this.add(new BoxGeometry(1.6, 0.55, 0.08), solid('#9fc3cf', { transparent: true, opacity: 0.6 }), 0, 0.65, -0.65, g);
    for (const x of [-0.75, 0.75]) for (const z of [-0.6, 0.75, 1.75]) this.add(new BoxGeometry(0.07, 1, 0.07), dark, x, 0.65, z, g);
    this.add(new BoxGeometry(1.7, 0.08, 2.5), solid('#f1b81c'), 0, 1.18, 0.55, g);
    for (const x of [-0.92, 0.92]) for (const z of [-1.25, 1.25]) this.add(new CylinderGeometry(0.42, 0.42, 0.3, 16).rotateZ(Math.PI / 2), dark, x, -0.45, z, g);
    for (const x of [-0.6, 0.6]) this.add(new CircleGeometry(0.14, 14).rotateY(Math.PI), lamp, x, 0.05, -1.92, g);
    this.scene.add(g); return g;
  }
  private firefly() {
    const g = new Group(); this.add(new SphereGeometry(0.22, 16, 12), new MeshBasicMaterial({ color: '#f6ff9a' }), 0, 0, 0, g);
    for (const [r, o] of [[0.36, 0.35], [0.62, 0.14]] as const) this.add(new SphereGeometry(r, 20, 14), new MeshBasicMaterial({ color: '#d9ff4a', transparent: true, opacity: o, blending: AdditiveBlending, depthWrite: false }), 0, 0, 0, g);
    for (const s of [-1, 1]) { const w = this.add(new CircleGeometry(0.24, 14).scale(1, 0.5, 1).translate(0.26 * s, 0, 0), flat('#ffffff', 0.6), 0, 0.14, 0, g); w.name = 'wing'; }
    this.scene.add(g); return g;
  }
  private follow(j: Follow, what: string) {
    const o = this.parts[0]; o.position.copy(j.pos); const a = j.loop.point(j.gone + 1, this.v).sub(j.pos); o.rotation.y = Math.atan2(-a.x, -a.z);
    if (what === 'firefly') o.children.filter((c) => c.name === 'wing').forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(this.time * 40) * 0.6; });
  }
}
