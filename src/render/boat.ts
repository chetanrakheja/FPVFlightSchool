import { AdditiveBlending, BoxGeometry, CapsuleGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry, type BufferGeometry, type Material } from 'three';
import type { LeadBoat } from '../lessons/jobs';
import type { Drone } from '../sim/drone';
import { FLOOD } from '../sim/sites';
import { rad, type V3 } from '../sim/world';

const solid = (color: string) => new MeshStandardMaterial({ color, roughness: 0.75 });
const put = (to: Group, g: BufferGeometry, m: Material, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = m instanceof MeshStandardMaterial; to.add(o); return o; };
const CLOTHES = ['#e23b6d', '#f1b81c', '#29a3d9', '#7a4fd0'];

/** Somebody on a roof, on a bright sheet, with both arms up. */
export function waiting([x, y, z]: V3, i: number) {
  const g = new Group(), c = solid(CLOTHES[i % 4]);
  const sheet = put(g, new BoxGeometry(2.4, 0.04, 1.8), solid(i % 2 ? '#ff8a1e' : '#f7e04a'), 0, 0.04); sheet.castShadow = false;
  body(g, c, true); g.position.set(x, y, z); return g;
}
function body(g: Group, c: Material, up: boolean) {
  if (up) for (const s of [-1, 1]) { put(g, new CylinderGeometry(0.08, 0.07, 0.8, 8), solid('#37424b'), s * 0.11, 0.42); put(g, new CylinderGeometry(0.05, 0.05, 0.6, 8), c, s * 0.3, 1.62).rotation.z = -s * 0.35; }
  const y = up ? 1.12 : 0.45; put(g, new CapsuleGeometry(0.2, 0.42, 4, 10), c, 0, y); put(g, new SphereGeometry(0.14, 12, 10), solid('#8d5c3c'), 0, y + 0.5);
  if (!up) put(g, new BoxGeometry(0.44, 0.4, 0.4), solid('#ff6a1a'), 0, y + 0.05);
}

/** The rescue boat, the people who still wait, and the light of the drone on the water. */
export class RescueView {
  readonly root = new Group();
  private readonly boat = new Group(); private readonly people: Group[]; private readonly seats: Group[]; private readonly beam: Mesh; private readonly pool: Mesh; private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private time = 0;
  constructor(j: LeadBoat) {
    const b = this.boat, rubber = solid('#ff5a1f'), dark = solid('#2a2f31');
    for (const s of [-1, 1]) put(b, new CapsuleGeometry(0.32, 3.4, 4, 12).rotateX(Math.PI / 2), rubber, s * 0.85, 0.2, 0.2);
    put(b, new CapsuleGeometry(0.32, 1.3, 4, 12).rotateZ(Math.PI / 2), rubber, 0, 0.26, -1.75); put(b, new BoxGeometry(1.5, 0.12, 3.6), dark, 0, 0.06, 0.1); put(b, new BoxGeometry(0.4, 0.8, 0.45), dark, 0, 0.45, 2.05); put(b, new BoxGeometry(1.5, 0.12, 0.3), solid('#fffaf0'), 0, 0.42, 0.9);
    const crew = new Group(); body(crew, solid('#2f7d4f'), false); crew.position.set(0, 0.1, 1.45); b.add(crew);
    this.seats = j.s.people.map((_, i) => { const g = new Group(); body(g, solid(CLOTHES[i % 4]), false); g.position.set(i % 2 ? 0.35 : -0.35, 0.05, 0.4 - i * 0.55); b.add(g); return g; });
    this.people = j.s.people.map((p, i) => { const g = waiting(p, i); this.root.add(g); return g; });
    const glow = (opacity: number) => new MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity, side: DoubleSide, depthWrite: false, blending: AdditiveBlending });
    this.beam = put(this.root, new ConeGeometry(1, 1, 28, 1, true).translate(0, -0.5, 0), glow(0.1)); this.pool = put(this.root, new CircleGeometry(1, 36).rotateX(-Math.PI / 2), glow(0.2));
    // Green when the crew sees the light.
    this.ring = put(this.root, new RingGeometry(2.7, 2.95, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#37b36b', transparent: true, opacity: 0.9, side: DoubleSide, depthWrite: false })) as unknown as Mesh<RingGeometry, MeshBasicMaterial>;
    this.root.add(b);
  }
  update(j: LeadBoat, d: Drone, dt: number) {
    this.time += dt; const b = this.boat, t = this.time;
    b.position.copy(j.pos); b.position.y += 0.05 * Math.sin(t * 2); b.rotation.set(0.02 * Math.sin(t * 1.7), -rad(j.heading), 0.03 * Math.sin(t * 1.3));
    j.aboard.forEach((on, i) => { this.people[i].visible = !on; this.seats[i].visible = on; });
    const high = Math.max(0.3, d.pos.y - FLOOD.water), wide = 0.5 + high * 0.27;
    this.beam.position.copy(d.pos); this.beam.scale.set(wide, high, wide); this.pool.position.set(d.pos.x, FLOOD.water + 0.05, d.pos.z); this.pool.scale.setScalar(wide); this.beam.visible = this.pool.visible = !d.onGround;
    this.ring.position.set(j.pos.x, FLOOD.water + 0.07, j.pos.z); this.ring.material.color.set(j.sees ? '#37b36b' : '#ff5a1f'); this.ring.scale.setScalar(1 + (j.sees ? 0 : 0.12 * Math.sin(t * 6)));
  }
}
