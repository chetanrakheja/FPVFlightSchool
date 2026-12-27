import { BackSide, Color, Mesh, ShaderChunk, ShaderLib, ShaderMaterial, SphereGeometry } from 'three';

/**
 * The colour of the air. The sky, the haze in front of far things, and what water mirrors all use the same few lines,
 * so a far hill fades into exactly the sky behind it. The values are plain objects: three.js then shares them between all materials.
 */
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const AIR = {
  /** 1 with the haze effect, 0 for one flat colour. */
  hazeOn: { value: 0 }, /** 1 in clear weather: distance counts, and air is thinner higher up. 0 in rain and fog, which hide things exactly as they always did. */ hazeFair: { value: 1 },
  /** Level direction to the sun, the colour of far air away from the sun, and towards it. */
  hazeDir: { value: v3(1, 0, 0) }, hazeLow: { value: v3() }, hazeGlow: { value: v3() },
  /** Colour grading: strength (0 = off), contrast, and what is added to dark and to bright parts. */
  gradeOn: { value: 0 }, gradeMore: { value: 0 }, gradeDark: { value: v3() }, gradeLight: { value: v3() },
};
const c = new Color();
export const put = (to: { value: { x: number; y: number; z: number } }, color: string | number) => { c.set(color); to.value.x = c.r; to.value.y = c.g; to.value.z = c.b; };

export const AIR_GLSL = /* glsl */`
  uniform vec3 hazeDir, hazeLow, hazeGlow, gradeDark, gradeLight; uniform float hazeOn, hazeFair, gradeOn, gradeMore;
  /** Colour of far air in a direction. Air towards a low sun is warmer. */
  vec3 farAir(vec3 d){ float a = .5 + .5 * dot(normalize(d.xz + vec2(1e-5)), hazeDir.xz); return mix(hazeLow, hazeGlow, hazeOn * a * a * a); }
  /** A little more colour and contrast, cool shadows and warm light. Works on finished screen colours, so it needs no extra pass. */
  vec3 graded(vec3 c){
    float l = dot(c, vec3(.3, .59, .11)), k = 1. - l; c = clamp(mix(vec3(l), c, 1.1), 0., 1.); c = mix(c, c * c * (3. - 2. * c), gradeMore);
    return clamp(c + gradeDark * k * k + gradeLight * l * l, 0., 1.);
  }`;

// Every material of three.js with fog takes part. This runs once, before the first one is made.
ShaderChunk.fog_pars_vertex = ShaderChunk.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vHaze;');
ShaderChunk.fog_vertex = ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vHaze = mvPosition.xyz;');
ShaderChunk.fog_pars_fragment = ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', `varying float vFogDepth; varying vec3 vHaze; ${AIR_GLSL}`);
ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  {
    // Near things have hardly any air in front of them. Skipping the rest for those makes up for most of the cost.
    float far = mix(vFogDepth, length(vHaze), hazeOn * hazeFair), fogFactor = 1. - exp(-fogDensity * fogDensity * far * far); vec3 c = gl_FragColor.rgb;
    if (fogFactor > .003) {
      if (hazeOn > .5) {
        vec3 way = (vec4(vHaze, 0.) * viewMatrix).xyz;
        // Air is thinner higher up, so peaks stay clear above a hazy valley.
        fogFactor *= mix(1., exp(-max(0., cameraPosition.y + way.y * .6) / 260.), hazeFair);
        c = mix(c, linearToOutputTexel(vec4(farAir(way), 1.)).rgb, fogFactor);
      } else c = mix(c, fogColor, fogFactor);
    }
    gl_FragColor.rgb = gradeOn > .5 ? graded(c) : c;
  }
#endif`;
for (const kind of ['basic', 'lambert', 'phong', 'standard', 'points', 'dashed', 'sprite', 'physical'] as const) Object.assign(ShaderLib[kind].uniforms, AIR);

/** The sky as a function of direction, in linear light. `disc` is 0 where the sun itself must not show, because a lamp already stands for it. */
export const SKY_GLSL = /* glsl */`
  uniform vec3 top, mid, low, sun, dir; uniform float stars, veil;
  float h(vec2 c){ return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 c){ vec2 i = floor(c), f = fract(c); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  vec3 skyColor(vec3 d, float disc){
    float y = max(d.y, 0.), s = max(dot(d, dir), 0.);
    vec3 air = hazeOn > .5 ? farAir(d) : low;
    vec3 c = mix(low, top, pow(smoothstep(0., .75, y), .6));
    if (hazeOn > .5) c = mix(mix(air, mid, smoothstep(0., .34, y)), top, smoothstep(.1, .8, y));
    c += sun * (pow(s, 700.) * 3. * (1. - stars) * disc + pow(s, 9.) * .22 + hazeOn * (1. - stars) * pow(s, 60.) * .3);
    vec2 u = d.xz / (y + .16) * 1.5; float f = n(u)*.5 + n(u*2.1)*.27 + n(u*4.3)*.15 + n(u*8.7)*.08;
    // Thin edges of a cloud near the sun shine, thick middles are darker.
    vec3 lit = mix(mix(low, sun, .55), mix(mid, sun, .35 + .5 * pow(s, 3.)) * (1.12 - .5 * smoothstep(.6, .85, f)), hazeOn * .75);
    c = mix(c, lit, smoothstep(.52, .8, f) * smoothstep(.02, .3, y) * (.75 - stars * .6));
    vec2 g = d.xz / (y + .3) * 90.; float t = h(floor(g));
    c += stars * step(.9965, t) * smoothstep(.45, 0., length(fract(g) - .5)) * smoothstep(.02, .3, y);
    return mix(c, air, veil);
  }`;

export const skyUniforms = () => ({ ...AIR, top: { value: new Color() }, mid: { value: new Color() }, low: { value: new Color() }, sun: { value: new Color() }, dir: { value: v3() as never }, stars: { value: 0 }, veil: { value: 0 } });
export type SkyUniforms = ReturnType<typeof skyUniforms>;

const vertexShader = 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
export function skyDome(uniforms: SkyUniforms) {
  const m = new Mesh(new SphereGeometry(1000, 32, 20), new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false, uniforms, vertexShader,
    fragmentShader: `varying vec3 p; ${AIR_GLSL} ${SKY_GLSL}
      void main(){ gl_FragColor = vec4(skyColor(normalize(p), 1.), 1.);
        #include <colorspace_fragment>
        if (gradeOn > .5) gl_FragColor.rgb = graded(gl_FragColor.rgb); }` }));
  m.frustumCulled = false; m.renderOrder = -1; return m;
}
/** The same sky as a source of light: without the disc of the sun, and with the colour of the ground below. */
export function lightDome(uniforms: SkyUniforms, ground: { value: Color }) {
  return new Mesh(new SphereGeometry(10, 32, 20), new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false, uniforms: { ...uniforms, soil: ground }, vertexShader,
    fragmentShader: `varying vec3 p; uniform vec3 soil; ${AIR_GLSL} ${SKY_GLSL}
      void main(){ vec3 d = normalize(p); gl_FragColor = vec4(mix(skyColor(d, 0.), soil, smoothstep(.02, -.12, d.y)), 1.); }` }));
}
