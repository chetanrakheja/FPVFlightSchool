import { Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, type Texture, type Vector3 } from 'three';
import { seeded, type MapDef } from '../sim/world';
import { AIR } from './haze';

interface Cloud { x: number; y: number; z: number; r: number }
/** Clouds that can be flown through: soft round pictures in groups, all in one draw call. They hang above every job, so they never hide one. */
export class Clouds {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly list: Cloud[] = []; private drift = 0;
  constructor(map: MapDef, puff: Texture, light: string, shade: string, strong: number) {
    const r = seeded(77), at: number[] = [], look: number[] = [], valley = map.ground === 'mountain';
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4 + r(), d = 70 + (i / 15) * 330, c = { x: Math.sin(a) * d, y: (valley ? 92 : 84) + r() * 34, z: Math.cos(a) * d - 60, r: 15 + r() * 14 }; this.list.push(c);
      // A flat bottom and a round top.
      for (let k = 0; k < 11; k++) { const b = r() * 6.283, far = Math.sqrt(r()) * c.r, up = r() ** 1.6 * c.r * 0.55 * (1 - far / c.r / 1.4), s = c.r * (0.55 + r() * 0.5) * (1 - 0.35 * far / c.r); at.push(c.x + Math.cos(b) * far * 1.5, c.y + up, c.z + Math.sin(b) * far); look.push(s, r() * 6.283, up / (c.r * 0.55), r()); }
    }
    const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(2, 2); g.index = quad.index; g.attributes.position = quad.attributes.position;
    g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('look', new InstancedBufferAttribute(new Float32Array(look), 4)); g.instanceCount = at.length / 3;
    this.mesh = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, fog: true,
      uniforms: { ...AIR, fogColor: { value: new Color() }, fogDensity: { value: 0 }, puff: { value: puff }, light: { value: new Color(light) }, shade: { value: new Color(shade) }, strong: { value: strong }, drift: { value: 0 } },
      vertexShader: `attribute vec3 at; attribute vec4 look; uniform float drift; varying vec2 uvs; varying float high, fade;
        #include <fog_pars_vertex>
        void main(){
          vec3 p = at; p.x = mod(p.x + drift + 420., 840.) - 420.;
          vec4 mvPosition = viewMatrix * vec4(p, 1.); float far = length(mvPosition.xyz), c = cos(look.y), s = sin(look.y);
          // A picture just in front of the lens would cut the view in two, so it melts away in time.
          fade = smoothstep(look.x * .12, look.x * .9, far) * smoothstep(420., 330., abs(p.x));
          mvPosition.xy += position.xy * look.x; uvs = mat2(c, s, -s, c) * position.xy * .5 + .5; high = clamp(look.z * .6 + position.y * .35 + .3, 0., 1.);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D puff; uniform vec3 light, shade; uniform float strong; varying vec2 uvs; varying float high, fade;
        #include <common>
        #include <fog_pars_fragment>
        void main(){
          float a = texture2D(puff, uvs).a * fade * strong; if (a < .004) discard;
          gl_FragColor = vec4(mix(shade, light, high), a);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    Object.assign(this.mesh.material.uniforms, { fogNear: UniformsLib.fog.fogNear, fogFar: UniformsLib.fog.fogFar });
  }
  /** Moves the clouds with a slow wind. Returns how deep inside one the camera is, 0..1. */
  update(dt: number, eye: Vector3) {
    this.drift = (this.drift + dt * 1.1) % 840; this.mesh.material.uniforms.drift.value = this.drift; let deep = 0;
    for (const c of this.list) { const x = ((c.x + this.drift + 420) % 840 + 840) % 840 - 420, d = Math.hypot((eye.x - x) / 1.5, (eye.y - c.y - c.r * 0.2) / 0.55, eye.z - c.z) / c.r; deep = Math.max(deep, 1 - d); }
    return Math.max(0, Math.min(1, deep * 1.8));
  }
}
