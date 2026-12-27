import {
  ACESFilmicToneMapping, AdditiveBlending, Box3, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry,
  CylinderGeometry, DirectionalLight, DodecahedronGeometry, ExtrudeGeometry, DoubleSide, EdgesGeometry, FogExp2, GridHelper, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh,
  LineBasicMaterial, LineSegments, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Ray, RingGeometry, Scene, Shape, SphereGeometry, Vector2, Vector3, WebGLRenderer, type Material as ThreeMaterial, type Texture, type WebGLRenderTarget,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Drone } from '../sim/drone';
import { FLOOD, FORT, HARBOUR, TAJ } from '../sim/sites';
import { RIVER_GLSL, RIVER_Y, TERRAIN } from '../sim/maps';
import { archTop, gateProps, headingVec, rad, seeded, type Gate, type MapDef, type Material, type Prop } from '../sim/world';
import type { Lesson, Look, Step, Zone } from '../lessons/types';
import { lensOf, lookFrom } from '../sim/gimbal';
import { buildDrone, type DroneModel } from './drones';
import { buildPads, powerPads } from './pads';
import { textures } from './textures';
import { Clouds } from './clouds';
import { effectsFor } from './effects';
import { AIR, lightDome, put, skyDome, skyUniforms } from './haze';
import { hollow, mountainMaterial, peaks } from './mountains';
import { addModels } from './models';
import { modelSolids } from '../sim/models';
import { Water } from './water';

export type TimeOfDay = 'day' | 'dusk' | 'night';
export type ViewMode = 'fpv' | 'los' | 'chase';

const SKY = {
  day: { top: '#3f7fbd', low: '#cfe0e6', sun: '#fff1d6', light: 3, sky: '#bcd8ee', ground: '#8a8a60', amb: 1.5, dir: [0.45, 0.75, 0.35], fog: 0.0022, stars: 0, expo: 0.95 },
  dusk: { top: '#34466f', low: '#eea876', sun: '#ffb877', light: 3, sky: '#c9bcd0', ground: '#8a6f60', amb: 2.6, dir: [-0.7, 0.42, -0.5], fog: 0.0026, stars: 0.25, expo: 1 },
  night: { top: '#060b18', low: '#17233a', sun: '#9db8e6', light: 0.55, sky: '#4a628e', ground: '#1c2622', amb: 0.75, dir: [0.4, 0.7, -0.5], fog: 0.0035, stars: 1, expo: 1.1 },
} as const;
/** The same sky with the haze effect: a warm glow round a low sun, and cooler air behind the pilot. `env` is the strength of the light from the sky, `hemi` what is left of the plain lamp. */
const HAZE = {
  day: { top: '#2f70b8', mid: '#8dbbdd', low: '#cbdde6', glow: '#efe6d4', dir: [0.45, 0.75, 0.35], env: 0.62, hemi: 0.3, dark: [0, 0.004, 0.014], bright: [0.014, 0.008, -0.006], more: 0.2 },
  dusk: { top: '#33548a', mid: '#b98a86', low: '#d9a88f', glow: '#ffb765', dir: [-0.7, 0.32, -0.5], env: 1.05, hemi: 0.35, dark: [0.002, 0.004, 0.018], bright: [0.022, 0.012, -0.018], more: 0.2 },
  night: { top: '#060b18', mid: '#101b33', low: '#17233a', glow: '#22324f', dir: [0.4, 0.7, -0.5], env: 1.1, hemi: 0.6, dark: [0, 0.003, 0.012], bright: [0.012, 0.008, 0], more: 0 },
} as const;
const PUFF = { day: ['#ffffff', '#a9bccb', 0.62], dusk: ['#ffd0a4', '#8c6f8a', 0.6], night: ['#33415f', '#141d30', 0.5] } as const;
/** Water that gets a true mirror picture, by map. */
const MIRROR: Record<string, number> = { valley: RIVER_Y, harbour: HARBOUR.sea, flood: FLOOD.water, taj: TAJ.pool.y };
const TINT: Record<Material, string> = {
  marble: '#f4eee2', board: '#ffffff', sandstone: '#ffffff', score: '#ffffff', tile: '#ffffff', rug: '#ffffff', teak: '#683d2b',
  mint: '#70c6ac', rose: '#e88279', gold: '#ffbf3a', blue: '#3272af', lake: '#388c94', road: '#777372', solar: '#ffffff',
  wheat: '#ffd15c', leaf: '#7cba3e', carton: '#ffffff', ceiling: '#dce4e8', pinkLight: '#ff397d', blueLight: '#36efff', amberLight: '#ffb323',
  concrete: '#c9c6be', plaster: '#efe6d2', brick: '#ffffff', metal: '#a9b2b6', wood: '#8a6238', white: '#f3f1ea', orange: '#e4521b', dark: '#2a2f31',
  glass: '#4c6a78', roof: '#a5553a', containerA: '#c2502f', containerB: '#2f6f73', containerC: '#2f5fa8', containerD: '#d99a2b', limewash: '#8db7d6', ochre: '#dfae6a', sea: '#ffffff', flood: '#ffffff', stone: '#a29c90', led: '#fff6da',
};
const ORANGE = 0xff5a1f, WHITE = 0xfffaf0, GREEN = 0x37b36b;

function boxGeometry(p: Extract<Prop, { t: 'box' }>) {
  if (p.round) {
    // Boulders: a rough ball that fills the same space as its box collider.
    const g = new DodecahedronGeometry(0.62, 1), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const k = 1 + 0.12 * Math.sin(a.getX(i) * 9 + p.p[0]) * Math.cos(a.getZ(i) * 7 + p.p[2]); a.setXYZ(i, a.getX(i) * k * p.s[0], a.getY(i) * k * p.s[1], a.getZ(i) * k * p.s[2]); }
    g.computeVertexNormals(); const list = Array.from({ length: a.count }, (_, i) => i); g.setIndex(list);
    return g.rotateY(-rad(p.yaw ?? 0)).translate(...p.p);
  }
  const [w, h, d] = p.s, g = new BoxGeometry(w, h, d), uv = g.attributes.uv as BufferAttribute;
  // Scale the texture to real size (2 m per tile) so walls give a true sense of distance.
  const tile = p.m === 'sea' || p.m === 'flood' ? 24 : 2, f: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  if (p.m !== 'carton' && p.m !== 'score' && p.m !== 'board') for (let i = 0; i < 24; i++) { const [a, b] = f[(i / 4) | 0]; uv.setXY(i, (uv.getX(i) * a) / tile, (uv.getY(i) * b) / tile); }
  if (p.face !== undefined) g.setIndex(Array.from(g.index!.array).slice(p.face * 6, p.face * 6 + 6));
  if (p.roll) g.rotateZ(rad(p.roll));
  if (p.yaw) g.rotateY(-rad(p.yaw));
  return g.translate(...p.p);
}

/** Domes and round towers. The picture is laid round them in real size, like on walls. */
function turnedGeometry(p: Extract<Prop, { t: 'turned' }>, sides: number) {
  const g = new LatheGeometry(p.ring.map(([r, y]) => new Vector2(r, y)), sides), uv = g.attributes.uv as BufferAttribute, round = Math.max(1, Math.round(Math.PI * Math.max(...p.ring.map(([r]) => r)))), at = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, at.getY(i) / 2); return g.translate(...p.p);
}
/** A wall with a pointed arch, cut out of one piece. */
function archGeometry(p: Extract<Prop, { t: 'arch' }>, fine: number) {
  const [half] = p.open, s = new Shape(), w = p.w / 2; s.moveTo(-w, 0); s.lineTo(-half, 0); for (let i = 0; i <= fine; i++) { const x = -half * Math.cos((i / fine) * Math.PI); s.lineTo(x, archTop(p.open, x)); } s.lineTo(half, 0); s.lineTo(w, 0); s.lineTo(w, p.h); s.lineTo(-w, p.h);
  const g = new ExtrudeGeometry(s, { depth: p.d, bevelEnabled: false }).translate(0, 0, -p.d / 2), uv = g.attributes.uv as BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
  g.setIndex(Array.from({ length: uv.count }, (_, i) => i)); if (p.yaw) g.rotateY(-rad(p.yaw)); return g.translate(...p.p);
}

export class View {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(90, 1, 0.03, 1400);
  private readonly sun = new DirectionalLight();
  private readonly hemi = new HemisphereLight();
  private readonly air = skyUniforms(); private readonly sky = skyDome(this.air);
  /** Which extra effects are on. Low graphics keep only the cheap ones. */
  fx = effectsFor(true); /** For tests: names of effects from the address, or null for all. */ only: string | null = null;
  private readonly soil = { value: new Color() }; private readonly dome = new Scene().add(lightDome(this.air, this.soil)); private pmrem: PMREMGenerator | null = null; private envMap: WebGLRenderTarget | null = null; private stale = false;
  private readonly water = new Water(this.air, () => this.texture('ripples')); private clouds: Clouds | null = null; private thick = 0;
  private world = new Group();
  private lesson = new Group();
  private gates: { group: Group; mats: (MeshBasicMaterial | MeshStandardMaterial)[]; sides: Group }[] = [];
  /** Streaks that blow past when there is wind. */
  private readonly streaks = new InstancedMesh(new BoxGeometry(0.014, 0.014, 1), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }), 70); private readonly specks: Vector3[] = [];
  private readonly target = new Group();
  private readonly hoverBox: Group;
  private readonly pad: Mesh;
  private readonly arrow: Group;
  private readonly drone = new Group();
  private model: (DroneModel & { shape: string }) | null = null;
  private tex: Partial<Record<keyof typeof textures, Texture>> = {};
  private losFov = 60;
  /** White: where the nose points. Coloured: where it should point. */
  private readonly nose = this.pointer('#ffffff'); private readonly aim = this.pointer('#ff5a1f');
  private look: Look | null = null;
  private person: Group | null = null;
  private shown: Step | null = null;
  private readonly v = new Vector3(); private readonly q = new Quaternion(); private readonly chase = new Vector3(); /** Where the camera behind the drone is: its compass direction and distance. */ private swing = 0; private back = 1.5;
  private tufts: InstancedMesh | null = null; private grade = 0; private outside = true; private lastWorld = {}; private dark = false;
  private well = false;
  /** Charging pads, and the lit windows by night. A lesson may switch some of them off. */
  private pads = new Group(); private panes: MeshStandardMaterial | null = null;
  private obstacles: Box3[] = [];
  private readonly sight = new Ray();
  private chaseReady = false;
  /** Level ring with an arrow at the nose, and a line down to the ground. Only in the view from behind. */
  guides = true;
  private readonly level = new Group(); private readonly drop = new Group();
  /** Stands in for the real shadow in low quality. Without a shadow, height is very hard to judge. */
  private readonly blob = new Mesh(new CircleGeometry(0.2, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#0c1411', transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  /** Below 1 the picture is drawn smaller and stretched, for slow computers. */
  private scale = 1; private high = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera; cam.left = cam.bottom = -45; cam.right = cam.top = 45; cam.near = 1; cam.far = 260;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sky, this.hemi, this.sun, this.sun.target, this.world, this.lesson, this.target, this.drone, this.blob, this.nose, this.aim);

    this.hoverBox = new Group();
    this.target.add(this.hoverBox);
    this.pad = new Mesh(new CircleGeometry(1, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: this.texture('pad'), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.target.add(this.pad);
    this.arrow = new Group();
    const cone = new Mesh(new ConeGeometry(0.5, 1.1, 4).rotateX(Math.PI), new MeshBasicMaterial({ color: ORANGE }));
    this.arrow.add(cone); this.target.add(this.arrow);
    this.buildGuides(); this.scene.add(this.streaks);
    this.resize();
  }

  private pointer(color: string) {
    const m = new MeshBasicMaterial({ color, depthTest: false, transparent: true }), g = new Group();
    const bar = new Mesh(new BoxGeometry(0.05, 0.02, 1), m), tip = new Mesh(new ConeGeometry(0.16, 0.46, 20).rotateX(-Math.PI / 2), m);
    bar.position.z = -0.85; tip.position.z = -1.5; bar.renderOrder = tip.renderOrder = 5; g.add(bar, tip); return g;
  }

  private buildGuides() {
    const mat = (color: string, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false }), flat = (g: BufferGeometry) => g.rotateX(-Math.PI / 2);
    const ring = new Mesh(flat(new RingGeometry(0.262, 0.272, 64)), mat('#ffffff', 0.85)), tip = new Mesh(flat(new CircleGeometry(0.055, 3, Math.PI / 2)), mat('#ff5a1f', 1)); tip.position.z = -0.36; tip.scale.z = 2.4;
    this.level.add(ring, tip);
    for (const s of [-1, 1]) { const m = new Mesh(flat(new PlaneGeometry(0.06, 0.01)), mat('#ffffff', 0.85)); m.position.x = s * 0.3; this.level.add(m); }
    const line = new Mesh(new CylinderGeometry(0.004, 0.004, 1, 6), mat('#ffffff', 0.55)), spot = new Mesh(flat(new RingGeometry(0.2, 0.235, 40)), mat('#ffffff', 0.8)), dot = new Mesh(flat(new CircleGeometry(0.035, 16)), mat('#ffffff', 0.8));
    this.drop.add(line, spot, dot); this.scene.add(this.level, this.drop);
  }

  /** The pilot, standing where the ground view is. */
  private buildPerson(at: [number, number, number], floor: number) {
    const g = new Group(), add = (geo: BufferGeometry, color: string, y: number, x = 0) => { const o = new Mesh(geo, new MeshStandardMaterial({ color, roughness: 0.8 })); o.position.set(x, y, 0); o.castShadow = true; g.add(o); };
    for (const s of [-1, 1]) { add(new CylinderGeometry(0.09, 0.08, 0.85, 8), '#2c3a45', 0.42, s * 0.12); add(new CylinderGeometry(0.06, 0.05, 0.55, 8), '#ff5a1f', 1.1, s * 0.29); }
    add(new CylinderGeometry(0.24, 0.19, 0.65, 10), '#ff5a1f', 1.15); add(new CylinderGeometry(0.245, 0.235, 0.07, 10), '#f6f1c8', 1.2);
    add(new SphereGeometry(0.14, 14, 10), '#a8744f', 1.65); add(new SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#1b2723', 1.68);
    g.position.set(at[0], floor, at[2]); this.world.add(g); return g;
  }

  private addLook(l: Look) {
    if (l.person) return;
    const ball = new Mesh(new SphereGeometry(1.3, 24, 16), new MeshStandardMaterial({ color: l.color, roughness: 0.5, emissive: l.color, emissiveIntensity: 0.25 })); ball.position.set(...l.at); ball.castShadow = true;
    const pole = new Mesh(new CylinderGeometry(0.08, 0.08, l.at[1], 8), new MeshStandardMaterial({ color: '#f4f1e8' })); pole.position.set(l.at[0], l.at[1] / 2, l.at[2]);
    this.lesson.add(ball, pole);
  }

  private texture(k: keyof typeof textures) { return (this.tex[k] ??= textures[k]()); }

  /** Another drone needs another model. */
  private dress(d: Drone) {
    const { shape } = d.spec.look; if (this.model?.shape === shape) return;
    if (this.model) { this.drone.remove(this.model.root); this.clear(this.model.root); }
    this.model = { shape, ...buildDrone(shape) }; this.drone.add(this.model.root);
  }

  private clear(g: Group) {
    g.traverse((o) => { if (o instanceof Mesh || o instanceof LineSegments) { o.geometry.dispose(); for (const m of [o.material].flat() as ThreeMaterial[]) m.dispose(); } });
    g.clear();
  }

  setWorld(map: MapDef, time: TimeOfDay, quality: 'high' | 'low') {
    this.clear(this.world); this.tufts = this.panes = null; this.clouds = null; this.water.forget(); this.water.mirrored = true;
    const env = SKY[time], high = (this.high = quality === 'high'), fx = (this.fx = effectsFor(high, this.only)), air = HAZE[time], haze = fx.has('haze'), inside = map.id === 'house' || map.id === 'warehouse';
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 2 : 1) * this.scale);
    this.renderer.shadowMap.enabled = high; this.sun.castShadow = high;
    this.renderer.toneMappingExposure = env.expo;
    this.sun.shadow.mapSize.setScalar(2048);
    const u = this.air, look = haze ? air : { ...env, mid: env.low, glow: env.low }, dir = this.v.set(look.dir[0], look.dir[1], look.dir[2]).normalize();
    u.top.value.set(look.top); u.mid.value.set(look.mid); u.low.value.set(look.low); u.sun.value.set(env.sun); Object.assign(u.dir.value, { x: dir.x, y: dir.y, z: dir.z }); u.stars.value = env.stars; u.veil.value = 0;
    const level = Math.hypot(dir.x, dir.z); Object.assign(AIR.hazeDir.value, { x: dir.x / level, y: 0, z: dir.z / level }); put(AIR.hazeLow, look.low); put(AIR.hazeGlow, look.glow); AIR.hazeOn.value = haze ? 1 : 0; AIR.hazeFair.value = 1;
    const v = (to: { value: { x: number; y: number; z: number } }, [x, y, z]: readonly number[]) => Object.assign(to.value, { x, y, z });
    this.grade = fx.has('grade') ? 1 : 0; AIR.gradeMore.value = air.more; v(AIR.gradeDark, air.dark); v(AIR.gradeLight, air.bright);
    this.thick = env.fog * (map.id === 'valley' ? 0.75 : 1); this.scene.fog = new FogExp2(look.low, this.thick);
    this.sun.color.set(env.sun); this.sun.intensity = env.light * (haze && time === 'dusk' ? 1.25 : 1);
    this.hemi.color.set(env.sky); this.hemi.groundColor.set(env.ground); this.hemi.intensity = env.amb;
    if (map.id === 'warehouse') { this.hemi.color.set(0xffffff); this.hemi.groundColor.set(0xddddee); this.hemi.intensity = 2.2; }
    if (map.id === 'stadium' && time !== 'day') {
      this.hemi.color.set(0xe1f2ff); this.hemi.groundColor.set(0x849a77); this.hemi.intensity = 2;
    }
    if (map.steps && time === 'night') { this.hemi.color.set(0xb7c4e6); this.hemi.groundColor.set(0x6b5238); this.hemi.intensity = 1.7; }
    if (map.id === 'harbour' && time === 'night') { this.hemi.color.set(0x9db4dc); this.hemi.intensity = 1.3; }
    if (map.id === 'arena' && time === 'night') { this.hemi.color.set(0xc5cbff); this.hemi.intensity = 1.2; }

    this.well = map.id === 'fort';
    this.obstacles = [];
    this.chaseReady = false;
    if (map.id === 'house' || map.id === 'warehouse' || map.cutout || map.steps) {
      for (const p of map.props) if (p.t === 'box' && !p.ghost && !p.yaw && !p.roll) {
        this.obstacles.push(new Box3().setFromCenterAndSize(new Vector3(...p.p), new Vector3(...p.s)).expandByScalar(0.045));
      }
    }
    if (map.id === 'house') {
      this.hemi.color.set(time === 'day' ? 0xfffafa : 0xffdab6);
      this.hemi.groundColor.set(time === 'day' ? 0xefe0d1 : 0xb08062);
      this.hemi.intensity = time === 'day' ? 2.3 : 0.85;
      if (time !== 'day') for (const p of map.props) if (p.t === 'cyl' && p.m === 'amberLight') {
        const light = new PointLight(0xffb968, 7, 4.5);
        light.position.set(...p.p); light.position.y -= 0.15; this.world.add(light);
      }
    }
    // The sky lights everything, and the plain lamp steps back by as much, so that scenes do not turn pale. Rooms keep their lamp.
    this.scene.environment = null; this.stale = fx.has('light');
    if (this.stale) { this.soil.value.set(env.ground).multiplyScalar(time === 'night' ? 0.2 : 0.55); this.scene.environmentIntensity = inside ? 0.25 : air.env; this.hemi.intensity *= inside ? 0.85 : time === 'night' && (map.steps || map.id === 'harbour' || map.id === 'arena') ? 1 : map.id === 'stadium' && time !== 'day' ? 0.8 : air.hemi; }
    if (fx.has('water')) this.water.level = MIRROR[map.id] ?? null;
    if (fx.has('clouds') && !inside) { const [light, shade, strong] = PUFF[time]; this.clouds = new Clouds(map, this.texture('puff'), light, shade, strong); this.world.add(this.clouds.mesh); }
    this.outside = !inside; this.dark = time === 'night'; this.ground(map, high);
    if ((map.id === 'arena' || map.id === 'harbour' || map.steps) && time !== 'day') this.fairLights(map);
    this.solids(map.props, time, map.id === 'house' && !high ? 8 : 20, map.steps);
    const group = this.lastWorld = {}; addModels(map.props, this.world, (p) => mergeGeometries(modelSolids(p.id).map(([at, size]) => new BoxGeometry(...size).translate(...at)))!, () => this.lastWorld === group);
    this.trees(map.props.filter((p) => p.t === 'tree'), high);
    this.world.add(this.pads = buildPads(map.chargers ?? [], (k) => this.texture(k), this.texture('glow'), time !== 'day'));
    this.person = this.buildPerson(map.pilot, map.heightAt(map.pilot[0], map.pilot[2]));
    this.setLesson(null, map.circuit ?? []);
    this.resize();
  }

  /** Grey weather: one colour for the sky and the fog, and less light. `veil` hides the clouds, 0..1. */
  mist(color: string, thick: number, light: number, veil: number) {
    const u = this.air; u.low.value.set(color); u.mid.value.set(color); u.top.value.set(color).multiplyScalar(0.9); u.sun.value.set(0); u.stars.value = 0; u.veil.value = veil;
    // Nothing glows in grey weather, and no cloud hangs in front of it.
    put(AIR.hazeLow, color); put(AIR.hazeGlow, color); AIR.hazeFair.value = 0; this.stale = this.fx.has('light'); if (this.clouds) this.clouds.mesh.visible = false;
    this.thick = thick; this.scene.fog = new FogExp2(color, thick); this.sun.intensity *= light;
  }

  private ground(map: MapDef, high: boolean) {
    const r = seeded(9);
    if (map.ground === 'mountain') {
      const { cell, n, x0, z0 } = TERRAIN, w = n + 1, pos = new Float32Array(w * w * 3), col = new Float32Array(w * w * 3), idx: number[] = [];
      const carved = this.fx.has('mountain'), grass = new Color('#6d8a48'), dry = new Color('#9b9560'), rock = new Color('#8b8175'), snow = new Color('#f1f4f7'), bank = new Color('#b5a88c'), c = new Color();
      for (let k = 0; k < w; k++) for (let i = 0; i < w; i++) {
        const o = (k * w + i) * 3, x = x0 + i * cell, z = z0 + k * cell, y = map.heightAt(x, z);
        const slope = Math.hypot(map.heightAt(x + 2, z) - y, map.heightAt(x, z + 2) - y) / 2, v = r();
        pos.set([x, y <= RIVER_Y + 0.02 ? y - 0.7 : y, z], o);
        c.copy(grass).lerp(dry, (carved ? 0.3 : v * 0.6) + Math.min(0.4, Math.max(0, y) / 120)); if (!carved) c.lerp(rock, Math.min(1, Math.max(0, slope - 0.55) * 2.6));
        if (y < RIVER_Y + 1.2) c.lerp(bank, 0.8);
        if (carved) c.multiplyScalar(hollow(map.heightAt, x, z, y)); else if (y > 78) c.lerp(snow, Math.min(1, (y - 78 + v * 8) / 16));
        col.set([c.r, c.g, c.b], o);
        if (i < n && k < n) { const a = k * w + i, b = a + w, d = a + 1; idx.push(a, b, d, b, b + 1, d); }
      }
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('color', new BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new Mesh(g, carved ? mountainMaterial(this.texture('rough')) : new MeshStandardMaterial({ vertexColors: true, roughness: 1 })); m.receiveShadow = true; this.world.add(m);
      if (carved) {
        const far = peaks(map.heightAt), count = far.attributes.position.count, tint = new Float32Array(count * 3); for (let i = 0; i < count; i++) tint.set([0.12, 0.2, 0.09], i * 3);
        far.setAttribute('color', new BufferAttribute(tint, 3)); this.world.add(new Mesh(far, m.material));
      }
      const wet = this.fx.has('water'), water = new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2), wet ? this.waterOf('river') : new MeshStandardMaterial({ color: '#3f8f95', roughness: 0.15, metalness: 0.1 }));
      water.position.set(0, RIVER_Y, -100); water.receiveShadow = true; this.world.add(water); if (wet) this.water.hidden.push(water);
    } else {
      // Large soft patches of lighter and darker ground hide the repeating texture.
      const n = map.steps ? 60 : high ? 200 : 80;
      let g: BufferGeometry = new PlaneGeometry(1600, 1600, n, n).rotateX(-Math.PI / 2);
      if (map.cutout) {
        const { x0, x1, z0, z1 } = map.cutout;
        const strip = (x0: number, z0: number, x1: number, z1: number) =>
          new PlaneGeometry(x1 - x0, z1 - z0, Math.ceil(n * (x1 - x0) / 1600), Math.ceil(n * (z1 - z0) / 1600))
            .rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
        g = mergeGeometries([strip(-800, -800, 800, z0), strip(-800, z1, 800, 800),
          strip(-800, z0, x0, z1), strip(x1, z0, 800, z1)])!;
      }
      const p = g.attributes.position, col = new Float32Array(p.count * 3), uv = g.attributes.uv as BufferAttribute;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), v = 0.9 + 0.09 * Math.sin(x * 0.05 + 2 * Math.sin(z * 0.031)) + 0.07 * Math.sin(z * 0.083 + x * 0.02) + r() * 0.05;
        const shade = map.id === 'stadium' && Math.abs(x) < 55 && Math.abs(z + 24) < 64 ? 0.9 + 0.14 * Math.cos(x * Math.PI / 20) : 1;
        col.set([v * shade, v * shade, v * 0.97 * shade], i * 3); uv.setXY(i, x / 5, z / 5); }
      g.setAttribute('color', new BufferAttribute(col, 3));
      const m = new Mesh(g, new MeshStandardMaterial({ map: this.texture(map.ground), vertexColors: true, roughness: 1 })); m.receiveShadow = true; this.world.add(m);
      if (map.id === 'field') this.fieldLines();
    }
    const lawn = map.id === 'taj';
    // Tufts of grass close to the ground are what make low flight feel fast.
    if (map.ground === 'asphalt' || map.id === 'stadium' || (map.steps && !lawn) || !high) return;
    // Both faces are listed, with normals pointing up, so a blade is lit like the ground from every side.
    const tri = [[-0.045, 0, 0], [0.045, 0, 0], [0.03, 0.26, 0.05], [0, 0, -0.045], [0, 0, 0.045], [-0.06, 0.2, 0]];
    const verts = [0, 1, 2, 2, 1, 0, 3, 4, 5, 5, 4, 3].flatMap((i) => tri[i]);
    const blade = new BufferGeometry(); blade.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3)); blade.setAttribute('normal', new BufferAttribute(new Float32Array(verts.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
    const paths = map.props.filter((p) => p.t === 'box' && p.ghost);
    const count = map.ground === 'dust' ? 2500 : 12000, tufts = new InstancedMesh(blade, new MeshStandardMaterial({ roughness: 1 }), count), o = new Object3D(), c = new Color();
    let used = 0;
    for (let i = 0; i < count; i++) {
      const x = r() * 170 - 85, z = r() * 170 - 115, y = map.heightAt(x, z);
      const cut = map.cutout;
      if (map.chargers?.some((c) => Math.hypot(x - c.at[0], z - c.at[2]) < c.r + 0.15)) continue;
      if (cut && (y !== 0 || (x > cut.x0 - 0.1 && x < cut.x1 + 0.1 && z > cut.z0 - 0.1 && z < cut.z1 + 0.1))) continue;
      if (((map.id === 'village' || lawn) && y > 0) || paths.some((p) => p.t === 'box' && Math.abs(x - p.p[0]) <= p.s[0] / 2 && Math.abs(z - p.p[2]) <= p.s[2] / 2)) continue;
      o.position.set(x, y <= RIVER_Y ? -99 : y, z); o.rotation.y = r() * 6.3; o.scale.setScalar(0.5 + r() * 1.1); o.updateMatrix(); tufts.setMatrixAt(used, o.matrix);
      tufts.setColorAt(used++, c.set(map.ground === 'dust' ? '#98905a' : r() < 0.12 ? '#c5b873' : '#86a855').multiplyScalar(0.8 + r() * 0.4));
    }
    tufts.count = used; this.tufts = tufts; tufts.receiveShadow = true; this.world.add(tufts); this.water.hidden.push(tufts);
  }

  private fairLights({ id, props, heightAt, steps }: MapDef) {
    // On the harbour the lamps hang high, and shine on the quay or on the water below them.
    const lamps = props.filter((p) => p.t === 'box' && (id === 'harbour' || steps ? p.m === 'led' && p.p[1] > 4 : (p.m.endsWith('Light') || p.m === 'led') && p.p[1] < 6 && p.s[1] > 0.2));
    const mat = new MeshBasicMaterial({ map: this.texture('glow'), transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending });
    const glow = new InstancedMesh(new PlaneGeometry(15, 15).rotateX(-Math.PI / 2), mat, lamps.length);
    lamps.forEach((p, i) => {
      if (p.t !== 'box') return;
      glow.setMatrixAt(i, new Matrix4().makeTranslation(p.p[0], heightAt(p.p[0], p.p[2]) + 0.03, p.p[2])); glow.setColorAt(i, new Color(TINT[p.m]));
    });
    this.world.add(glow);
  }

  private fieldLines() {
    // A cricket pitch and boundary rope painted on the grass
    const flat = (g: BufferGeometry, color: string, y: number, opacity = 1) => { const m = new Mesh(g, new MeshStandardMaterial({ color, roughness: 1, transparent: opacity < 1, opacity })); m.position.y = y; m.receiveShadow = true; this.world.add(m); return m; };
    flat(new PlaneGeometry(3, 20).rotateX(-Math.PI / 2), '#c8ac7a', 0.015).position.set(-34, 0.015, -30);
    for (const z of [-21.5, -38.5]) flat(new PlaneGeometry(2.6, 0.08).rotateX(-Math.PI / 2), '#ffffff', 0.02).position.set(-34, 0.02, z);
    const pts: number[] = []; for (let i = 0; i <= 96; i++) for (const r of [72, 72.35]) { const a = (i / 96) * Math.PI * 2; pts.push(Math.cos(a) * r, 0, Math.sin(a) * r * 0.86 - 18); }
    const g = new BufferGeometry(), idx: number[] = []; for (let i = 0; i < 96; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3)); g.setIndex(idx); g.computeVertexNormals();
    (flat(g, '#f4f1e8', 0.02, 0.8).material as MeshStandardMaterial).side = DoubleSide;
  }

  /** Muddy water that takes on the colour of the sky where you look along it. */
  private floodWater() {
    const m = new MeshStandardMaterial({ map: this.texture('flood'), roughness: 0.3 });
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .72 * pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5));\n#include <fog_fragment>'); };
    return m;
  }

  private waterOf(kind: 'river' | 'sea' | 'flood' | 'lake') {
    const w = this.water, map = this.texture(kind === 'lake' ? 'sea' : kind), night = this.dark ? 1.9 : 1; // By night the strokes and the colour carry more of the picture, so that height stays easy to see.
    if (kind === 'river') return w.material({ map, roughness: 0.22, calm: 0.2, deep: 0.62 * night, strokes: 0.5, tile: 24, river: RIVER_GLSL });
    if (kind === 'sea') return w.material({ map, roughness: 0.2, calm: 0.3, deep: 0.62 * night, strokes: 0.55, tile: 24 });
    if (kind === 'flood') return w.material({ map, roughness: 0.3, calm: 0.14, deep: 0.9 * night, strokes: 0.7, tile: 24 });
    return w.material({ map, roughness: 0.2, calm: 0.09, deep: 0.5 * night, strokes: 0.4, tile: 14 });
  }

  private material(m: Material, night: boolean): ThreeMaterial {
    if (m === 'score' || m === 'board') return new MeshBasicMaterial({ map: this.texture(m), toneMapped: false });
    if (this.fx.has('water') && (m === 'sea' || m === 'flood' || (m === 'lake' && this.outside))) return this.waterOf(m);
    if (m === 'flood') return this.floodWater();
    if (m === 'led' || m.endsWith('Light')) return new MeshBasicMaterial({ color: TINT[m], toneMapped: false, polygonOffset: m === 'led', polygonOffsetUnits: -2, polygonOffsetFactor: -1 });
    const fine = this.fx.has('surface'), shiny = fine && this.fx.has('light'), box = m.startsWith('container');
    const map = m === 'sandstone' || m === 'tile' || m === 'rug' || m === 'sea' ? m : m === 'wheat' || m === 'leaf' ? 'crop' : m === 'carton' || m === 'solar' || m === 'brick' ? m
      : fine && (m === 'roof' ? 'pantile' : m === 'stone' ? 'rock' : m === 'wood' || m === 'teak' ? 'plank' : null) || (m === 'marble' ? 'marble' : m === 'concrete' || m === 'plaster' || m === 'stone' || m === 'roof' || m === 'limewash' || m === 'ochre' ? 'concrete' : m === 'metal' || box ? 'metal' : null);
    const out = new MeshStandardMaterial({ color: TINT[m], map: map && this.texture(map), roughness: m === 'glass' ? 0.2 : m === 'sea' ? 0.35 : 0.85, metalness: m === 'metal' ? 0.3 : 0, ...(m === 'glass' && night ? { emissive: new Color('#c98f3f'), emissiveIntensity: 0.5 } : {}) });
    // The colour picture also serves as a height picture: joints and cracks catch the light at no extra download.
    const deep = fine && map ? ({ sandstone: 5, brick: 4, rock: 7, pantile: 6, plank: 3, concrete: 0.4, metal: 2.5, tile: 1.2, marble: 0.5 } as Record<string, number>)[map] : 0; if (deep) { out.bumpMap = out.map; out.bumpScale = deep; }
    if (shiny) { const [rough, metal] = ({ glass: [0.06, 0.35], metal: [0.42, 0.75], solar: [0.16, 0.2], tile: [0.35, 0], marble: [0.4, 0], gold: [0.4, 0.35], dark: [0.55, 0.1] } as Record<string, [number, number]>)[m] ?? (box ? [0.48, 0.15] : [out.roughness, 0]); out.roughness = rough; out.metalness = metal; }
    if (m === 'glass' && night) this.panes = out;
    return out;
  }

  private solids(props: Prop[], time: TimeOfDay, sides: number, city = false) {
    const by = new Map<Material, BufferGeometry[]>(), deep = new Set<Material>();
    for (const p of props) {
      if (p.t === 'tree' || p.t === 'model') continue;
      if (p.t !== 'box' || p.face === undefined) deep.add(p.m);
      const g = p.t === 'box' ? boxGeometry(p) : p.t === 'turned' ? turnedGeometry(p, this.high ? (p.ring.some(([r]) => r > 2) ? 40 : 14) : p.ring.some(([r]) => r > 2) ? 20 : 7) : p.t === 'arch' ? archGeometry(p, this.high ? 24 : 12) : new CylinderGeometry(p.r, p.r, p.h, city && (p.r < 1 || !this.high) ? (this.high ? 12 : 7) : sides).translate(p.p[0], p.p[1] + p.h / 2, p.p[2]);
      if (p.t === 'cyl' && p.m === 'sandstone') {
        const uv = g.attributes.uv as BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(Math.PI * p.r), uv.getY(i) * p.h / 2);
      }
      const list = by.get(p.m); if (list) list.push(g); else by.set(p.m, [g]);
    }
    for (const [m, list] of by) {
      const mesh = new Mesh(mergeGeometries(list)!, this.material(m, time !== 'day')); mesh.castShadow = deep.has(m) && m !== 'led' && !m.endsWith('Light') && m !== 'ceiling'; mesh.receiveShadow = true; this.world.add(mesh); if (this.fx.has('water') && (m === 'sea' || m === 'flood' || m === 'lake')) this.water.hidden.push(mesh);
      for (const g of list) g.dispose();
    }
  }

  private trees(list: Extract<Prop, { t: 'tree' }>[], high: boolean) {
    const r = seeded(4), o = new Object3D(), c = new Color();
    const inst = (g: BufferGeometry, items: typeof list, color: string[], place: (t: (typeof list)[number]) => void, rough = 1) => {
      if (!items.length) return;
      const m = new InstancedMesh(g, new MeshStandardMaterial({ roughness: rough, flatShading: true }), items.length);
      items.forEach((t, i) => { o.rotation.set(0, r() * 6.3, 0); place(t); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(color[(r() * color.length) | 0]).multiplyScalar(0.85 + r() * 0.3)); });
      m.castShadow = high; m.receiveShadow = true; m.computeBoundingSphere(); this.world.add(m);
    };
    inst(new CylinderGeometry(0.6, 1, 1, 6).translate(0, 0.5, 0), list, ['#6d5540', '#7b624a'], (t) => { o.position.set(...t.p); o.scale.set(t.h * 0.03, t.h * 0.5, t.h * 0.03); });
    // Broad crowns are one lumpy shape made of four overlapping balls; pines are three stacked cones.
    const ball = (x: number, y: number, z: number, s: number) => { const g = new IcosahedronGeometry(s, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.13 * Math.sin(p.getX(i) * 23 + p.getY(i) * 17) * Math.cos(p.getZ(i) * 19); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } return g.translate(x, y, z); };
    const crown = mergeGeometries([ball(0, 0.68, 0, 0.23), ball(0.13, 0.6, 0.07, 0.17), ball(-0.13, 0.6, -0.05, 0.18), ball(0.01, 0.57, -0.13, 0.16)])!; crown.computeVertexNormals();
    inst(crown, list.filter((t) => t.kind === 'broad'), ['#4f7336', '#5d8040', '#6a8a45', '#46683a', '#7b8f4a'], (t) => { o.position.set(...t.p); o.scale.set(t.h, t.h, t.h); });
    // Cypresses are slim, and a little uneven like real ones.
    const slim = new SphereGeometry(0.5, 9, 10), sp = slim.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i) + 0.5, k = 0.19 * (1.25 - 0.5 * y) * (1 + 0.1 * Math.sin(y * 31 + sp.getX(i) * 9)); sp.setXYZ(i, sp.getX(i) * k, 0.06 + y * 0.92, sp.getZ(i) * k); }
    inst(slim, list.filter((t) => t.kind === 'cypress'), ['#2f4d2c', '#375832', '#2a4529'], (t) => { o.position.set(...t.p); o.scale.set(t.h, t.h, t.h); });
    const pine = mergeGeometries([0, 1, 2].map((i) => new ConeGeometry(0.2 - i * 0.05, 0.42, 8).translate(0, 0.42 + i * 0.22, 0)))!;
    inst(pine, list.filter((t) => t.kind === 'pine'), ['#35573a', '#2f4f3a', '#416343', '#4a6b45'], (t) => { o.position.set(...t.p); o.scale.set(t.h, t.h, t.h); });
  }

  /** Gates, zones and markers for a lesson, or the gates of a race circuit. */
  setLesson(l: Lesson | null, gates: Gate[]) {
    this.clear(this.lesson); this.gates = []; this.shown = null; this.hoverBox.visible = this.pad.visible = this.arrow.visible = false;
    powerPads(this.pads, l?.pads); if (this.panes) this.panes.emissiveIntensity = l?.dark ? 0 : 0.5;
    // Clear all the landing and cargo circles before take-off, including later ones.
    const grass = this.tufts;
    if (grass && l) {
      const holes = l.steps.flatMap(s => s.kind === 'land' ? [[...s.at, s.r]]
        : s.kind === 'drop' || s.kind === 'pickup' ? [[s.at[0], s.at[2], s.kind === 'drop' ? s.r : 1.02]] : []);
      const m = new Matrix4();
      if (holes.length) for (let i = grass.count - 1; i >= 0; i--) {
        grass.getMatrixAt(i, m);
        if (!holes.some(([x, z, r]) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < r + 0.16)) continue;
        grass.getMatrixAt(--grass.count, m); grass.setMatrixAt(i, m);
        grass.instanceMatrix.needsUpdate = true;
      }
    }
    for (const g of gates) this.addGate(g);
    for (const k of new Set(l?.steps.flatMap((s) => (s.kind === 'hover' && s.look ? [s.look] : [])) ?? [])) this.addLook(k);
    for (const z of l?.zones ?? []) this.addZone(z);
    if (l?.ceiling) { const m = new GridHelper(160, 16, '#f1b81c', '#f1b81c'); (m.material as LineBasicMaterial).transparent = true; (m.material as LineBasicMaterial).opacity = 0.45; m.position.set(0, l.ceiling, -35); this.lesson.add(m); }
  }

  private addGate(g: Gate) {
    const group = new Group(), mats: MeshBasicMaterial[] = [], bar = g.ghost ? (g.w < 1.5 ? 0.05 : 0.16) : 0.2;
    const frame = new MeshBasicMaterial({ color: WHITE, transparent: true }); mats.push(frame);
    const piece = (w: number, h: number, x: number, y: number) => { const m = new Mesh(new BoxGeometry(w, h, bar), frame); m.position.set(x, y, 0); group.add(m); };
    const W = g.w, H = g.h;
    if (g.ghost) {
      piece(W + bar, bar, 0, H / 2); piece(W + bar, bar, 0, -H / 2); piece(bar, H, W / 2, 0); piece(bar, H, -W / 2, 0);
    } else {
      for (const p of gateProps(g)) if (p.t === 'box') { const m = new Mesh(boxGeometry(p), new MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.7 })); m.castShadow = true; this.lesson.add(m); }
      // A banner above and light strips on the inside edge
      piece(W + 0.42, 0.5, 0, H / 2 + 0.4); piece(0.05, H, W / 2 + 0.02, 0); piece(0.05, H, -W / 2 - 0.02, 0);
    }
    // Chevrons on the top bar point the way through.
    const tip = new Mesh(new ConeGeometry(0.22, 0.6, 4).rotateX(-Math.PI / 2), frame); const scale = g.ghost ? bar / 0.16 : 1;
    tip.scale.setScalar(scale); tip.position.set(0, H / 2 + (g.ghost ? 0.35 * scale : 0.85), 0); group.add(tip);
    group.position.set(...g.at); group.rotation.y = -rad(g.heading);
    const sides = this.gateSides(g, bar); group.add(sides);
    this.lesson.add(group); this.gates.push({ group, mats, sides });
  }

  /** Two faces, each seen only from its own side: green with an arrow where the drone goes in, red with a cross at the back. */
  private gateSides(g: Gate, bar: number) {
    const both = new Group(), W = g.w, H = g.h, edge = g.ghost ? bar : 0.2, size = Math.min(W, H);
    for (const good of [true, false]) {
      const face = new Group(), color = good ? '#19b45c' : '#e0261b', full = new MeshBasicMaterial({ color }), film = new MeshBasicMaterial({ color, transparent: true, opacity: good ? 0.1 : 0.22, depthWrite: false });
      const put = (w: number, h: number, x: number, y: number, m = full, turn = 0, z = 0) => { const o = new Mesh(new PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.z = turn; face.add(o); };
      const top = g.ghost ? H / 2 : H / 2 + 0.4, tall = g.ghost ? edge : 0.5;
      put(W + 2 * edge, tall, 0, top); for (const s of [-1, 1]) put(edge, H + edge, s * (W / 2 + edge / 2), 0); if (g.ghost) put(W + 2 * edge, edge, 0, -H / 2);
      put(W, H, 0, 0, film, 0, -0.02);
      // Shapes as well as colours, for people who cannot tell red from green.
      if (good) { const m = new MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }); for (const s of [-1, 1]) for (const k of [-1, 1]) put(size * 0.17, size * 0.035, s * W * 0.36, k * size * 0.055, m, s * k * 0.75); }
      else for (const s of [-1, 1]) put(size * 0.95, size * 0.09, 0, 0, full, (s * Math.PI) / 4);
      face.position.z = (good ? 1 : -1) * (bar / 2 + 0.03); if (!good) face.rotation.y = Math.PI;
      both.add(face);
    }
    both.visible = false; return both;
  }

  private blow(d: Drone, dt: number) {
    const cam = this.camera.position, now = d.windNow(this.v), speed = Math.hypot(now.x, now.z), n = 70, R = 9; this.streaks.visible = this.guides && speed > 0.6 && !d.crashed;
    if (!this.streaks.visible) return;
    if (!this.specks.length) { const r = seeded(5); for (let i = 0; i < n; i++) this.specks.push(new Vector3((r() * 2 - 1) * R, (r() * 2 - 1) * R * 0.6, (r() * 2 - 1) * R)); this.streaks.frustumCulled = false; }
    const m = new Matrix4(), turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(now.x, now.z)), size = new Vector3(1, 1, 1), wrap = (v: number, c: number, r: number) => c + ((((v - c + r) % (2 * r)) + 2 * r) % (2 * r)) - r;
    this.specks.forEach((p, i) => {
      p.x = wrap(p.x + now.x * 1.6 * dt, cam.x, R); p.y = wrap(p.y, cam.y, R * 0.6); p.z = wrap(p.z + now.z * 1.6 * dt, cam.z, R);
      size.z = speed * (0.12 + 0.06 * (i % 4)); this.streaks.setMatrixAt(i, m.compose(p, turn, size));
    });
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  private addZone(z: Zone) {
    const color = z.kind === 'red' ? '#d92b1c' : '#f1b81c';
    const wall = new Mesh(new CylinderGeometry(z.r, z.r, 40, 48, 1, true), new MeshBasicMaterial({ color, transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false }));
    wall.position.set(z.at[0], 20, z.at[1]);
    const floor = new Mesh(new CircleGeometry(z.r, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false })); floor.position.set(z.at[0], 0.04, z.at[1]);
    this.lesson.add(wall, floor);
  }

  /** Colour the gates and move the target box or pad. `first` is the index of this step's first gate. */
  showStep(step: Step | null, first: number, active: number, groundAt: (x: number, z: number) => number) {
    const n = step?.kind === 'gates' ? step.gates.length : 0;
    this.gates.forEach((g, i) => {
      const k = i - first, on = k >= 0 && k < n, solid = g.group.children.length === 5;
      g.group.visible = solid || (on && k >= active && k < active + 4);
      g.sides.visible = on && k === active;
      for (const m of g.mats) { m.color.set(WHITE); (m as MeshBasicMaterial).opacity = k === active ? 1 : k === active + 1 ? 0.75 : 0.35; }
    });
    if (step === this.shown) return;
    this.shown = step;
    this.look = step?.kind === 'hover' ? step.look ?? null : null;
    this.clear(this.hoverBox); this.hoverBox.visible = step?.kind === 'hover'; this.pad.visible = step?.kind === 'land'; this.arrow.visible = step?.kind === 'land' || step?.kind === 'charge';
    if (step?.kind === 'hover') {
      const g = new CylinderGeometry(step.r, step.r, step.tall * 2, 8, 1);
      this.hoverBox.add(new LineSegments(new EdgesGeometry(g, 20), new LineBasicMaterial({ color: ORANGE })), new Mesh(g, new MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.05, side: DoubleSide, depthWrite: false })));
      this.hoverBox.position.set(...step.at);
      // A ring on the grass under the box, so its place is clear from inside it too.
      const y = groundAt(step.at[0], step.at[2]) - step.at[1] + 0.04;
      const floor = new Mesh(new RingGeometry(step.r - 0.18, step.r, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.8 })); floor.position.y = y; this.hoverBox.add(floor);
    }
    if (step?.kind === 'land' || step?.kind === 'charge') { const y = groundAt(...step.at); this.pad.scale.setScalar(step.r); this.pad.position.set(step.at[0], y + 0.03, step.at[1]); this.arrow.position.set(step.at[0], y + 2.6, step.at[1]); }
  }
  setHoverOk(ok: boolean) { const line = this.hoverBox.children[0] as LineSegments | undefined; if (line) (line.material as LineBasicMaterial).color.set(ok ? GREEN : ORANGE); (this.nose.children[0] as Mesh<BoxGeometry, MeshBasicMaterial>).material.color.set(ok ? GREEN : WHITE); }

  /** Draw less when the computer cannot keep up. Returns false when there is nothing left to give up. */
  easeOff() {
    // First the extras that need more drawing, then sharpness and shadows as ever.
    if (this.high && (this.water.level !== null || this.clouds) && this.water.mirrored) { this.water.mirrored = false; if (this.clouds) this.clouds.mesh.visible = false; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * this.scale); }
    else if (this.high) { this.high = false; this.water.mirrored = false; this.renderer.shadowMap.enabled = false; this.sun.castShadow = false; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1)); }
    else if (this.scale > 0.5) { this.scale -= 0.25; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1) * this.scale); }
    else return false;
    this.resize(); return true;
  }

  update(d: Drone, mode: ViewMode, pilot: [number, number, number], tilt: number, fov: number, dt: number, floor: number) {
    const cam = this.camera;
    const above = d.pos.y - floor, look = d.spec.look; this.dress(d);
    if (this.shown?.kind === 'land' || this.shown?.kind === 'charge') this.arrow.visible = Math.hypot(d.pos.x - this.arrow.position.x, d.pos.z - this.arrow.position.z) > 4;
    this.blob.visible = !this.high && above < 30 && !(mode === 'fpv' && above < 0.5); this.blob.position.set(d.pos.x, floor + 0.03, d.pos.z);
    this.blob.scale.setScalar((1 + above * 0.05) * (look.shape === 'quad' ? 1 : look.ring)); this.blob.material.opacity = 0.45 / (1 + above * 0.12);
    this.drone.position.copy(d.pos); this.drone.quaternion.copy(d.q);
    // From the ground the drone is drawn larger than life: a screen shows far less detail than an eye.
    this.drone.scale.setScalar(look.scale * (mode === 'los' ? look.far : 1));
    this.drone.visible = mode !== 'fpv';
    for (const p of this.model!.discs) p.material.opacity = d.power > 0.01 ? 0.25 + d.power * 0.2 : 0.08;
    this.model!.lamp.visible = d.armed; if (this.model!.eye) this.model!.eye.rotation.x = rad(d.camera);
    const small = look.ring, help = this.guides && mode === 'chase' && !d.crashed;
    this.level.visible = help; this.drop.visible = help && above > 0.25 && above < 60;
    if (help) {
      this.level.position.copy(d.pos); this.level.rotation.y = -rad(d.heading); this.level.scale.setScalar(small);
      const [line, spot, dot] = this.drop.children; this.drop.position.set(d.pos.x, floor, d.pos.z);
      line.position.y = above / 2; line.scale.set(small, above, small); spot.position.y = dot.position.y = 0.04; spot.scale.setScalar(small * (1 + above * 0.05)); dot.scale.setScalar(small * (1 + above * 0.05));
    }
    if (this.person) this.person.visible = mode !== 'los';
    const turning = !!this.look && mode !== 'fpv' && !d.onGround;
    this.nose.visible = this.aim.visible = turning;
    if (this.look && turning) {
      this.nose.position.copy(d.pos); this.aim.position.copy(d.pos);
      this.nose.scale.setScalar(mode === 'chase' ? 0.6 : 1); this.aim.scale.setScalar(mode === 'chase' ? 0.6 : 1);
      this.nose.rotation.y = -rad(d.heading); this.aim.rotation.y = Math.atan2(d.pos.x - this.look.at[0], d.pos.z - this.look.at[2]);
      (this.aim.children[0] as Mesh<BoxGeometry, MeshBasicMaterial>).material.color.set(this.look.color);
    }
    // On a tall phone screen a fixed vertical angle would leave a keyhole; keep a useful width instead.
    let f = mode === 'fpv' && cam.aspect < 1 ? Math.max(fov, Math.min(112, (Math.atan(Math.tan(rad(34)) / cam.aspect) * 360) / Math.PI)) : fov;
    if (mode === 'fpv') {
      cam.position.copy(d.up).multiplyScalar(0.035).addScaledVector(d.forward, 0.08).add(d.pos);
      if (d.spec.gimbal) { lookFrom(d, cam.quaternion); f = lensOf(d.spec, cam.aspect); }
      else cam.quaternion.copy(d.q).multiply(this.q.setFromAxisAngle(this.v.set(1, 0, 0), rad(tilt)));
      this.chaseReady = false;
    } else if (mode === 'los') {
      cam.position.set(...pilot); this.v.copy(d.pos); this.v.y = Math.max(this.v.y, (this.well ? floor : 0) + 0.8);
      // From the rim, look down into the well once the steps hide the drone.
      if (this.well && floor < 0 && pilot[1] < 2) cam.position.set(FORT.well.x - 2, 4, FORT.well.z + 2);
      const dist = this.v.distanceTo(cam.position);
      // The eye concentrates on a distant drone; narrowing the lens does the same job.
      f = this.losFov += (Math.max(12, Math.min(58, 560 / (dist + 4))) - this.losFov) * Math.min(1, dt * 3);
      cam.up.set(0, 1, 0); cam.lookAt(this.v);
      this.chaseReady = false;
    } else {
      // Close enough to read the tilt. The camera swings round smoothly but never falls behind; with a load it stands back to show it.
      const far = d.load ? look.loadBack : look.back + Math.min(0.6, d.speed * 0.03) * Math.max(1, look.back / 1.5), k = this.chaseReady ? Math.min(1, dt * 5) : 1;
      this.swing += (((d.heading - this.swing + 540) % 360 + 360) % 360 - 180) * k; this.back += (far - this.back) * k; this.chaseReady = true;
      headingVec(this.swing, this.chase).multiplyScalar(-this.back).setY(this.back * 0.5).add(d.pos);
      cam.position.copy(this.chase);
      if (this.obstacles.length) {
        this.sight.set(d.pos, this.v.subVectors(this.chase, d.pos).normalize());
        let length = d.pos.distanceTo(this.chase);
        for (const b of this.obstacles) {
          if (b.containsPoint(d.pos)) { length = 0; break; }
          if (this.sight.intersectBox(b, this.v)) length = Math.min(length, d.pos.distanceTo(this.v));
        }
        this.sight.at(length, cam.position);
        if (length < 0.15) {
          this.drone.visible = false;
          this.sight.at(0.001, cam.position);
        }
      }
      cam.up.set(0, 1, 0); cam.lookAt(this.v.copy(d.pos).setY(d.pos.y + (d.load ? -0.18 * far : 0.1 * far))); f = 66;
    }
    if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    this.blow(d, dt);
    this.sky.position.copy(cam.position);
    const to = this.air.dir.value as unknown as Vector3; this.sun.target.position.copy(d.pos); this.sun.position.copy(d.pos).addScaledVector(to, 120);
    // The clock starts again after an hour, before the numbers get too coarse for the graphics card.
    this.water.u.clock.value = (this.water.u.clock.value + dt) % 3600;
    if (this.clouds?.mesh.visible) { const inside = this.clouds.update(dt, cam.position); (this.scene.fog as FogExp2).density = this.thick + inside * inside * 0.05; }
  }

  /** World point to screen pixels. `front` is false when it is behind the camera. */
  project(x: number, y: number, z: number) {
    const m = new Matrix4().copy(this.camera.matrixWorld).invert(), p = new Vector3(x, y, z).applyMatrix4(m);
    const front = p.z < -0.05, t = Math.tan(rad(this.camera.fov) / 2), k = Math.max(0.05, Math.abs(p.z));
    return { x: innerWidth * (0.5 + p.x / k / t / this.camera.aspect / 2), y: innerHeight * (0.5 - p.y / k / t / 2), front, dx: p.x, dy: p.y };
  }
  /** Light from the sky, made from the sky itself. Once for each map or change of weather. */
  private lightFromSky() {
    this.stale = false; this.pmrem ??= new PMREMGenerator(this.renderer); const old = this.envMap;
    this.envMap = this.pmrem.fromScene(this.dome, 0, 0.1, 100, { size: 128 }); this.scene.environment = this.envMap.texture; old?.dispose();
  }
  render() {
    this.camera.updateMatrixWorld(); AIR.gradeOn.value = 0; if (this.stale) this.lightFromSky();
    // The mirror picture is not a finished one: colours are graded once, when the water is drawn.
    const sky = this.sky.position; if (this.water.level !== null) { const y = sky.y; this.water.reflect(this.renderer, this.scene, this.camera, () => { sky.y = 2 * this.water.level! - this.camera.position.y; this.sky.updateMatrixWorld(); }, () => { sky.y = y; this.sky.updateMatrixWorld(); }); }
    AIR.gradeOn.value = this.grade; this.renderer.render(this.scene, this.camera); this.water.u.mirrorOn.value = 0;
  }
  resize() { this.renderer.setSize(innerWidth, innerHeight, false); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
}
