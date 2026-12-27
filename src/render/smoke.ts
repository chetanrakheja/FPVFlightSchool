import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { V3 } from '../sim/world';

const PUFFS = 26, TALL = 58;
/** Smoke columns in one draw call. The puffs rise and turn to the camera on the graphics card, so it is just as thick, and as cheap, on Low graphics. */
export function smoke(feet: V3[]): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const quad = new PlaneGeometry(1, 1), g = new InstancedBufferGeometry(), n = feet.length * PUFFS, foot = new Float32Array(n * 3), seed = new Float32Array(n);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  // Old puffs are the highest. Drawing them first is right from below, and hardly wrong from above.
  feet.forEach((f, i) => { for (let k = 0; k < PUFFS; k++) { foot.set(f, (i * PUFFS + k) * 3); seed[i * PUFFS + k] = 1 - k / PUFFS; } });
  g.setAttribute('foot', new InstancedBufferAttribute(foot, 3)); g.setAttribute('seed', new InstancedBufferAttribute(seed, 1)); g.instanceCount = n;
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 } },
    vertexShader: `attribute vec3 foot; attribute float seed; uniform float time; varying vec2 at; varying float age; varying float odd;
      void main(){
        age = fract(seed + time * .035); odd = fract(seed * 57.3); at = uv * 2. - 1.;
        float up = age * ${TALL.toFixed(1)}, sway = seed * 40. + time * .4;
        vec3 p = foot + vec3(up * .22 + sin(sway) * (1. + age * 2.), up + .5, up * .1 + cos(sway * 1.3) * (1. + age * 2.));
        vec4 m = modelViewMatrix * vec4(p, 1.); m.xy += position.xy * (4. + age * 15.); gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `varying vec2 at; varying float age; varying float odd;
      void main(){
        float r = length(at), a = smoothstep(1., .25, r) * .8 * smoothstep(0., .06, age) * smoothstep(1., .55, age); if (a < .01) discard;
        vec3 c = mix(vec3(.16, .15, .15), vec3(.78, .78, .8), smoothstep(.05, .65, age)) * (.9 + .12 * odd + .1 * at.y);
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6; return mesh;
}
