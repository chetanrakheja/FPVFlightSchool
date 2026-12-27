import { BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, Sprite, SpriteMaterial, TorusGeometry, type BufferGeometry, type Camera, type Object3D } from 'three';
import { t } from '../lang';
import type { Gate, V3 } from '../sim/world';

/* Small shapes that several challenges share. Only drawing: nothing here can be hit. */
export const flat = (color: string, opacity = 1) => new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: DoubleSide });

/** A pillar of light. Its foot is at the origin of the object. */
export const beamOf = (color: string, r: number, tall: number, opacity = 0.3) => new Mesh(new CylinderGeometry(r, r, tall, 28, 1, true).translate(0, tall / 2, 0), flat(color, opacity));
/** A ring that lies on the ground. */
export const ringOf = (color: string, r: number, wide = 0.16) => new Mesh(new RingGeometry(r - wide, r, 48).rotateX(-Math.PI / 2), flat(color, 0.95));
/** An upright hoop, facing along z. */
export const hoopOf = (color: string, r: number, thick = 0.09) => new Mesh(new TorusGeometry(r, thick, 10, 48), new MeshBasicMaterial({ color }));

export function parcel(color: string) {
  const g = new Group(), box = (w: number, h: number, d: number, c: string) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color: c, roughness: 0.75 })); m.castShadow = true; g.add(m); };
  box(0.42, 0.3, 0.34, '#c79a63'); box(0.08, 0.31, 0.35, color); box(0.43, 0.31, 0.07, color); return g;
}

/** The outline of an opening. */
export function frameOf(g: Gate, color: string) {
  const o = new Group(), m = flat(color, 0.95), b = 0.06;
  for (const s of [-1, 1]) {
    const side = new Mesh(new BoxGeometry(b, g.h, b), m), bar = new Mesh(new BoxGeometry(g.w, b, b), m);
    side.position.x = (s * (g.w - b)) / 2; bar.position.y = (s * (g.h - b)) / 2; o.add(side, bar);
  }
  o.position.set(...g.at); o.rotation.y = (-g.heading * Math.PI) / 180; return o;
}

/** A short word that always faces the camera and keeps its size on the screen. Call `size` for every picture. */
export class Tag {
  readonly root: Sprite; private readonly wide: number;
  constructor(en: string, color: string) {
    const text = t(en), c = document.createElement('canvas'), g = c.getContext('2d')!, font = '600 44px Barlow, sans-serif'; g.font = font;
    c.width = Math.max(64, Math.ceil(g.measureText(text).width) + 32); c.height = 64; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color; g.beginPath(); g.roundRect(0, 0, c.width, 64, 14); g.fill(); g.fillStyle = '#101512'; g.fillText(text, c.width / 2, 34);
    this.root = new Sprite(new SpriteMaterial({ map: new CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); this.root.renderOrder = 6; this.wide = c.width / 64;
  }
  size(camera: Camera, k = 0.05) { const h = Math.max(0.2, this.root.position.distanceTo(camera.position) * k * Math.max(1, 640 / innerHeight)); this.root.scale.set(h * this.wide, h, 1); }
}

export const put = (o: Object3D, [x, y, z]: V3, up = 0) => { o.position.set(x, y + up, z); return o; };
/** Free everything under a group. */
export function dispose(root: Object3D) {
  root.traverse((o) => {
    if (o instanceof Sprite) { o.material.map?.dispose(); o.material.dispose(); }
    if (o instanceof Mesh) { (o.geometry as BufferGeometry).dispose(); for (const m of [o.material].flat()) m.dispose(); }
  });
  root.clear();
}
