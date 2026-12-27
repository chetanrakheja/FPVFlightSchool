import { BufferAttribute, BufferGeometry, LineSegments, ShaderMaterial, Vector3 } from 'three';
import { covered, WEATHER, type Weather } from '../sim/weather';
import { seeded, type World } from '../sim/world';
import { h } from '../ui/dom';
import type { TimeOfDay, View } from './scene';

const GREY = { rain: { day: '#93a1a9', dusk: '#80737a', night: '#121a28' }, fog: { day: '#c6ced0', dusk: '#b39c92', night: '#1d2632' } } as const;
const REACH = 11;

/** Rain in one draw call. The graphics card moves the drops, and they stay round the camera. */
function drops(n: number) {
  const r = seeded(12), at = new Float32Array(n * 6), end = new Float32Array(n * 2), g = new BufferGeometry();
  for (let i = 0; i < n; i++) { const p = [r(), r(), r()]; at.set([...p, ...p], i * 6); end[i * 2 + 1] = 1; }
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('end', new BufferAttribute(end, 1));
  const m = new LineSegments(g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, eye: { value: new Vector3() }, wind: { value: new Vector3() }, strong: { value: 0.4 } },
    vertexShader: `attribute float end; uniform float time; uniform vec3 eye, wind; varying float fade;
      void main(){
        vec3 fall = vec3(wind.x, -11., wind.z), size = vec3(${(REACH * 2).toFixed(1)});
        vec3 p = mod(position * size + fall * time - eye, size) - size * .5;
        fade = smoothstep(${REACH.toFixed(1)}, 4., length(p)) * smoothstep(.5, 2., length(p)) * (1. - end * .7);
        gl_Position = projectionMatrix * viewMatrix * vec4(p + eye - fall * end * .035, 1.);
      }`,
    fragmentShader: 'uniform float strong; varying float fade; void main(){ gl_FragColor = vec4(.82, .88, .92, fade * strong); }' }));
  m.frustumCulled = false; m.renderOrder = 7; m.visible = false; return m;
}

/** Drops on the camera glass. They are pale, small and slow, and are drawn ten times a second. With reduced motion they stand still. */
class Wet {
  readonly root = h('canvas', { class: 'wet', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D; private readonly list: { x: number; y: number; r: number; age: number; life: number; run: number }[] = []; private clock = 1; private on = false;
  constructor() { this.root.width = 480; this.root.height = 270; this.g = this.root.getContext('2d')!; this.root.style.display = 'none'; }
  private fresh(age = 0) { const r = 2 + Math.random() ** 2 * 6; return { x: Math.random() * 480, y: Math.random() * 270, r, age, life: 3 + Math.random() * 5, run: r > 5 ? 9 + Math.random() * 14 : 0 }; }
  update(dt: number, on: boolean, still: boolean, most: number) {
    if (on !== this.on) { this.on = on; this.root.style.display = on ? '' : 'none'; this.clock = 1; this.list.length = 0; for (let i = 0; on && i < most; i++) this.list.push(this.fresh(Math.random() * 3)); } else if (!on || still || (this.clock += dt) < 0.1) return;
    const step = Math.min(0.2, this.clock); this.clock = 0; const g = this.g; g.clearRect(0, 0, 480, 270);
    this.list.forEach((d, i) => {
      if (!still) { d.age += step; d.y += d.run * step; if (d.age > d.life || d.y > 280) d = this.list[i] = this.fresh(); }
      const a = still ? 1 : Math.min(1, d.age * 2, (d.life - d.age) * 1.5), f = g.createRadialGradient(d.x, d.y - d.r * 0.3, d.r * 0.1, d.x, d.y, d.r);
      f.addColorStop(0, `rgba(235,242,245,${0.05 * a})`); f.addColorStop(0.7, `rgba(215,226,232,${0.16 * a})`); f.addColorStop(0.92, `rgba(40,52,60,${0.28 * a})`); f.addColorStop(1, 'rgba(40,52,60,0)');
      g.fillStyle = f; g.beginPath(); g.ellipse(d.x, d.y, d.r * 0.9, d.r * (d.run ? 1.25 : 1), 0, 0, 7); g.fill(); g.fillStyle = `rgba(255,255,255,${0.4 * a})`; g.beginPath(); g.arc(d.x - d.r * 0.3, d.y - d.r * 0.4, d.r * 0.16, 0, 7); g.fill();
    });
  }
}

/** Fog and rain over the picture. Call `set` after every `setWorld`, which puts the clear sky back. */
export class WeatherView {
  readonly wet = new Wet(); kind: Weather = 'clear';
  private rain: LineSegments<BufferGeometry, ShaderMaterial> | null = null; private low = false; private clock = 1; private roof = false;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)');
  constructor(private readonly view: View) {}
  set(kind: Weather, time: TimeOfDay, low: boolean) {
    this.kind = kind; this.clock = 1; this.roof = false;
    if (this.rain && (kind !== 'rain' || low !== this.low)) { this.view.scene.remove(this.rain); this.rain.geometry.dispose(); this.rain.material.dispose(); this.rain = null; }
    this.low = low; if (kind === 'clear') return;
    this.view.mist(GREY[kind][time], WEATHER[kind].thick, WEATHER[kind].light, kind === 'fog' ? 1 : 0.35);
    if (kind === 'rain' && !this.rain) this.view.scene.add((this.rain = drops(low ? 260 : 800)));
    if (this.rain) this.rain.material.uniforms.strong.value = time === 'night' ? 0.22 : 0.42;
  }
  /** `fpv` is true when the picture comes from the camera on the drone, whose glass gets wet. */
  update(dt: number, world: World, wind: Vector3, fpv: boolean) {
    const r = this.rain; if (!r) return this.wet.update(dt, false, true, 0);
    if ((this.clock += dt) > 0.2) { this.clock = 0; this.roof = covered(world, this.view.camera.position); }
    r.visible = !this.roof && !this.still.matches; this.wet.update(dt, fpv && !this.roof, this.still.matches, this.low ? 14 : 30);
    // The clock starts again after an hour, long before the numbers get too coarse for the graphics card.
    const u = r.material.uniforms; u.time.value = (u.time.value + dt) % 3600; u.eye.value.copy(this.view.camera.position); u.wind.value.copy(wind);
  }
}
