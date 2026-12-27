import { HalfFloatType, Matrix4, MeshStandardMaterial, PerspectiveCamera, Plane, Vector2, Vector3, Vector4, WebGLRenderTarget, type Object3D, type Scene, type Texture, type WebGLRenderer } from 'three';
import { SKY_GLSL, type SkyUniforms } from './haze';

/** What the shaders of all water share. */
export class Water {
  /** Height of the water that gets a true mirror picture. Other water mirrors the sky only. */
  level: number | null = null; mirrored = true;
  /** Left out of the mirror picture: the water itself, grass, and things nobody would miss. */
  readonly hidden: Object3D[] = [];
  readonly u = { clock: { value: 0 }, mirror: { value: null as Texture | null }, mirrorOn: { value: 0 }, mirrorY: { value: 0 }, mirrorAt: { value: new Matrix4() }, ripples: { value: null as Texture | null } };
  private target: WebGLRenderTarget | null = null;
  private readonly cam = new PerspectiveCamera(); private readonly plane = new Plane(); private readonly clip = new Vector4(); private readonly q = new Vector4(); private readonly size = new Vector2(); private readonly to = new Vector3();

  constructor(private readonly sky: SkyUniforms, ripples: () => Texture) { this.make = () => (this.u.ripples.value ??= ripples()); }
  private readonly make: () => Texture;

  /**
   * Moving ripples on flat water. Nothing moves up or down: water is solid in the physics, and its height must stay easy to see.
   * The strokes painted in `map` stay visible through the reflection for the same reason.
   */
  material(o: { map: Texture; roughness: number; calm: number; deep: number; strokes: number; river?: string; tile: number }) {
    this.make(); const m = new MeshStandardMaterial({ map: o.map, roughness: o.roughness });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, { top: this.sky.top, mid: this.sky.mid, low: this.sky.low, sun: this.sky.sun, dir: this.sky.dir, stars: this.sky.stars, veil: this.sky.veil });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader
        // The air of the fog piece is needed by the sky, so the sky comes right behind it.
        .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${SKY_GLSL}\nvarying vec3 vSea; uniform float clock, mirrorOn, mirrorY; uniform sampler2D mirror, ripples; uniform mat4 mirrorAt;`)
        .replace('#include <map_fragment>', `
          vec2 seaAt = vSea.xz; float away = length(cameraPosition - vSea);
          vec4 w1 = texture2D(ripples, seaAt / 23. + clock * vec2(.011, .017)), w2 = texture2D(ripples, seaAt.yx / 7.3 + clock * vec2(-.031, .023)), w3 = texture2D(ripples, seaAt / 2.1 + clock * vec2(.06, -.045));
          vec2 ripple = ((w1.xy - .5) * 1.1 + (w2.xy - .5) + (w3.xy - .5) * .7) * ${o.calm.toFixed(3)} * (.35 + .65 / (1. + away * .03));
          vec4 painted = texture2D(map, seaAt / ${o.tile.toFixed(1)} + (w1.xy - .5) * .02 + clock * vec2(.0016, .0008)); float stroke = dot(painted.rgb - texture2D(map, seaAt / ${o.tile.toFixed(1)}, 7.).rgb, vec3(.333));
          diffuseColor.rgb *= painted.rgb * ${o.deep.toFixed(2)};
          ${o.river ? `float deep = 1.6 - .2 * abs(seaAt.x - (${o.river})) + (w1.b - .5) * .5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .3, .2), smoothstep(1.1, -.1, deep) * .75);` : ''}`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(ripple.x, 1., ripple.y, 0.)).xyz);')
        .replace('#include <opaque_fragment>', `
          vec3 eyeWay = normalize(vSea - cameraPosition), up = normalize(vec3(ripple.x, 1., ripple.y)); float facing = clamp(dot(-eyeWay, up), 0., 1.), shine = .03 + .97 * pow(1. - facing, 5.); shine = min(shine, .82);
          vec3 back = reflect(eyeWay, up); back.y = abs(back.y); vec3 seen;
          if (mirrorOn > .5 && abs(vSea.y - mirrorY) < .1) { vec4 k = mirrorAt * vec4(vSea, 1.); seen = texture2D(mirror, k.xy / k.w + ripple * vec2(.16, .3) / (1. + away * .006)).rgb; }
          else seen = skyColor(back, 0.);
          outgoingLight = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * (1. - shine) + min(reflectedLight.directSpecular, vec3(1.6)) + seen * shine + stroke * ${o.strokes.toFixed(2)} * (.25 + .75 * dot(reflectedLight.indirectDiffuse + reflectedLight.directDiffuse, vec3(1.)));
          ${o.river ? 'outgoingLight += smoothstep(.12, .0, abs(deep - .12 - .1 * sin(clock * .9 + w2.b * 9.))) * .22 * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + .1) * smoothstep(.35, .6, w3.b);' : ''}
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `water${JSON.stringify({ ...o, map: 0 })}`;
    return m;
  }

  /** Draws the world upside down into a small picture, for the water to show. Call it just before the real picture. */
  reflect(gl: WebGLRenderer, scene: Scene, eye: PerspectiveCamera, before: () => void, after: () => void) {
    this.u.mirrorOn.value = 0; this.u.mirrorY.value = this.level ?? 0; if (this.level === null || !this.mirrored || eye.position.y < this.level + 0.02) return;
    const size = gl.getDrawingBufferSize(this.size), k = Math.min(0.5, 900 / Math.max(size.x, size.y)), w = Math.max(64, Math.round(size.x * k)), hh = Math.max(64, Math.round(size.y * k));
    this.target ??= new WebGLRenderTarget(w, hh, { type: HalfFloatType, samples: 0 }); this.target.setSize(w, hh); this.u.mirror.value = null;
    const c = this.cam, e = eye.matrixWorld.elements, y = 2 * this.level;
    // The camera below the water: same place, up and direction with the height turned round.
    c.position.set(eye.position.x, y - eye.position.y, eye.position.z); c.up.set(e[4], -e[5], e[6]);
    c.lookAt(this.to.set(eye.position.x - e[8], c.position.y + e[9], eye.position.z - e[10])); c.far = eye.far; c.updateMatrixWorld();
    const p = c.projectionMatrix.copy(eye.projectionMatrix).elements; p[8] *= -1; p[12] *= -1;
    this.u.mirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // Nothing below the water may show: the near side of the view is laid along its surface.
    this.plane.setComponents(0, 1, 0, -this.level + 0.05).applyMatrix4(c.matrixWorldInverse); const { normal: n, constant } = this.plane, clip = this.clip.set(n.x, n.y, n.z, constant);
    this.q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); clip.multiplyScalar(2 / clip.dot(this.q)); p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const seen = this.hidden.map((o) => o.visible), shadows = gl.shadowMap.autoUpdate; for (const o of this.hidden) o.visible = false; before(); gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(this.target); gl.clear(); gl.render(scene, c); gl.setRenderTarget(null);
    gl.shadowMap.autoUpdate = shadows; after(); this.hidden.forEach((o, i) => { o.visible = seen[i]; }); this.u.mirror.value = this.target.texture; this.u.mirrorOn.value = 1;
  }
  forget() { this.level = null; this.hidden.length = 0; this.u.mirrorOn.value = 0; }
}
