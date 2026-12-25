import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, Sprite, SpriteMaterial, Vector3, type BufferGeometry, type Camera } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let shape: BufferGeometry | null = null;
/** One light mesh, shared by every ghost: a frame and four rings, with the front marked by its shape. */
function ghostShape() {
  if (shape) return shape;
  const parts: BufferGeometry[] = [new BoxGeometry(0.06, 0.045, 0.17), new BoxGeometry(0.03, 0.03, 0.06).translate(0, 0.03, -0.09)];
  for (const s of [-1, 1]) parts.push(new BoxGeometry(0.024, 0.012, 0.32).rotateY((s * Math.PI) / 4));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(new CylinderGeometry(0.066, 0.066, 0.014, 18).translate(x * 0.112, 0.026, z * 0.112));
  return (shape = mergeGeometries(parts)!);
}

/** A see-through drone that is only a picture: nothing can hit it. For a recorded lap now, and for other people later. */
export class GhostDrone {
  readonly root = new Group();
  private readonly body: Mesh<BufferGeometry, MeshBasicMaterial>;
  private label: Sprite | null = null;
  private readonly size: number;
  constructor(o: { color?: string; name?: string; small?: boolean } = {}) {
    this.size = o.small ? 0.45 : 1;
    this.body = new Mesh(ghostShape(), new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false }));
    this.root.add(this.body); this.root.visible = false; this.style(o.color ?? '#ff2fa8', o.name ?? '');
  }
  style(color: string, name: string) {
    this.body.material.color = new Color(color); this.dropLabel(); if (!name) return;
    const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '600 40px Barlow, sans-serif'; g.font = font;
    c.width = Math.min(512, Math.ceil(g.measureText(name).width) + 36); c.height = 60; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(12,20,17,.62)'; g.beginPath(); g.roundRect(0, 0, c.width, 60, 12); g.fill(); g.fillStyle = color; g.fillText(name, c.width / 2, 32, c.width - 20);
    this.label = new Sprite(new SpriteMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, fog: false, toneMapped: false })); this.label.userData.wide = c.width / 60; this.root.add(this.label);
  }
  hide() { this.root.visible = false; }
  show(pos: Vector3, q: Quaternion, camera: Camera) {
    const far = pos.distanceTo(camera.position);
    // Close up it fades, so that it never blocks the view. Far away it is drawn larger, or nobody would see it.
    const solid = Math.min(1, Math.max(0, (far - 0.5) / 2)); this.root.visible = solid > 0.02; if (!this.root.visible) return;
    this.root.position.copy(pos); this.body.quaternion.copy(q); this.body.scale.setScalar(this.size * Math.min(7, Math.max(1.15, far * 0.2))); this.body.material.opacity = 0.75 * solid;
    if (this.label) { const h = Math.max(0.12, far * 0.06 * Math.max(1, 640 / innerHeight)); this.label.scale.set(h * this.label.userData.wide, h, 1); this.label.position.y = this.body.scale.x * 0.12 + h; this.label.material.opacity = solid; }
  }
  private dropLabel() { if (!this.label) return; this.root.remove(this.label); this.label.material.map?.dispose(); this.label.material.dispose(); this.label = null; }
  dispose() { this.dropLabel(); this.body.material.dispose(); this.root.removeFromParent(); }
}
