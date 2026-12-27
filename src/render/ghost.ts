import { CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, Sprite, SpriteMaterial, Vector3, type BufferGeometry, type Camera } from 'three';
import { t } from '../lang';
import { DRONES } from '../sim/fleet';
import { ghostShape } from './drones';

/** A see-through drone that is only a picture: nothing can hit it. For a recorded lap now, and for other people later. */
export class GhostDrone {
  readonly root = new Group();
  private readonly body: Mesh<BufferGeometry, MeshBasicMaterial>;
  private label: Sprite | null = null;
  private readonly size: number;
  /** A large drone needs less help to be seen far away. */
  private readonly wide: number;
  constructor(o: { color?: string; name?: string; drone?: string } = {}) {
    const look = (DRONES[o.drone ?? ''] ?? DRONES.trainer).look; this.size = look.scale; this.wide = Math.max(1, look.ring);
    this.body = new Mesh(ghostShape(look.shape), new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false }));
    this.root.add(this.body); this.root.visible = false; this.style(o.color ?? '#ff2fa8', o.name ?? '');
  }
  style(color: string, en: string) {
    const name = t(en);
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
    this.root.position.copy(pos); this.body.quaternion.copy(q); this.body.scale.setScalar(this.size * Math.min(7, Math.max(1.15, (far * 0.2) / this.wide))); this.body.material.opacity = 0.75 * solid;
    if (this.label) { const h = Math.max(0.12, far * 0.06 * Math.max(1, 640 / innerHeight)); this.label.scale.set(h * this.label.userData.wide, h, 1); this.label.position.y = this.body.scale.x * 0.12 + h; this.label.material.opacity = solid; }
  }
  private dropLabel() { if (!this.label) return; this.root.remove(this.label); this.label.material.map?.dispose(); this.label.material.dispose(); this.label = null; }
  dispose() { this.dropLabel(); this.body.material.dispose(); this.root.removeFromParent(); }
}
