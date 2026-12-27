import { BufferAttribute, BufferGeometry, MeshStandardMaterial, type Texture } from 'three';
import { RIVER_Y, TERRAIN } from '../sim/maps';

/** Soft random height, 0..1, and its slopes. */
const hash = (x: number, z: number) => { const s = Math.sin(x * 41.3 + z * 289.1) * 15731.743; return s - Math.floor(s); };
function soft(x: number, z: number): [number, number, number] {
  const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1), e = a - b - c + d;
  return [a + (b - a) * U + (c - a) * V + e * U * V, 6 * u * (1 - u) * (b - a + e * V), 6 * v * (1 - v) * (c - a + e * U)];
}
/** A ridge that rain has worked on: where it is already steep, small bumps are washed away, so sharp crests and smooth gullies appear. */
function eroded(x: number, z: number) {
  let sum = 0, size = 1, all = 0, sx = 0, sz = 0;
  for (let o = 0; o < 6; o++) { const [h, dx, dz] = soft(x, z), up = 1 - Math.abs(h * 2 - 1), sign = h > 0.5 ? -2 : 2; sx += dx * sign * size; sz += dz * sign * size; sum += (size * up) / (1 + 0.45 * (sx * sx + sz * sz)); all += size; size *= 0.5; [x, z] = [x * 1.6 - z * 1.2 + 7.1, x * 1.2 + z * 1.6 + 3.7]; }
  return sum / all;
}

/**
 * Peaks behind the edge of the valley. Nobody can fly there: free flight ends before the edge. So they are drawn only, and the physics never hears of them.
 * They start exactly at the edge of the real ground.
 */
export function peaks(heightAt: (x: number, z: number) => number): BufferGeometry {
  const { cell, n, x0, z0 } = TERRAIN, half = (cell * n) / 2, cx = x0 + half, cz = z0 + half, round = 400, out = 40, pos = new Float32Array((round + 1) * (out + 1) * 3), idx: number[] = [];
  for (let k = 0; k <= out; k++) for (let i = 0; i <= round; i++) {
    const side = Math.floor((i % round) / (round / 4)), t = ((i % round) / (round / 4)) % 1 * 2 - 1, [dx, dz] = [[t, -1], [1, t], [-t, 1], [-1, -t]][side], f = (k / out) ** 1.25, far = half + f * 520;
    const x = cx + dx * far, z = cz + dz * far, edge = heightAt(cx + dx * (half - 0.01), cz + dz * (half - 0.01)), blend = Math.min(1, f * 3.2), rise = blend * blend * (3 - 2 * blend);
    const y = edge * (1 - rise) + rise * (30 + 400 * eroded(x / 230, z / 230) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, f * 1.1))));
    pos.set([x, y <= RIVER_Y + 0.02 ? y - 0.7 : y, z], (k * (round + 1) + i) * 3);
    if (k < out && i < round) { const a = k * (round + 1) + i, b = a + 1, c = a + round + 1; idx.push(a, b, c, b, c + 1, c); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Turn the triangles if they face down.
  if (g.attributes.normal.getY(Math.floor(g.attributes.normal.count / 2)) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

/** How much a place lies in a hollow (below 1) or on a crest (above 1), from the ground around it. */
export function hollow(heightAt: (x: number, z: number) => number, x: number, z: number, y: number) {
  let k = 0; for (const [d, w] of [[7, 0.05], [22, 0.022]] as const) k += (y - (heightAt(x + d, z) + heightAt(x - d, z) + heightAt(x, z + d) + heightAt(x, z - d)) / 4) * w;
  return Math.max(0.55, Math.min(1.25, 1 + k));
}

/**
 * Rock with layers, stones, grass and broken snow, all painted by the graphics card on the same triangles as before.
 * The ground of the physics does not change by a millimetre: only its colour and the way it catches light do.
 */
export function mountainMaterial(noise: Texture) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.noise = { value: noise };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock, vUpN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = position; vUpN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock, vUpN; uniform sampler2D noise;')
      .replace('#include <color_fragment>', `
        vec3 rockN = normalize(vUpN); float slope = 1. - rockN.y, awayR = length(vViewPosition), close = smoothstep(130., 20., awayR);
        vec4 a1 = texture2D(noise, vRock.xz / 210.), a2 = texture2D(noise, vRock.zx / 47.), a3 = texture2D(noise, vRock.xz / 9.7);
        vec2 wall = abs(rockN.x) > abs(rockN.z) ? vRock.zy : vRock.xy; vec4 a4 = texture2D(noise, wall / vec2(64., 23.)), a5 = texture2D(noise, wall / vec2(11., 6.)); float distant = smoothstep(220., 520., awayR);
        a4 = mix(a4, texture2D(noise, wall.yx / vec2(170., 410.) + .3), distant);
        float rocky = smoothstep(.17, .3, slope + (a1.b - .5) * .16 + (a2.b - .5) * .16 + (a3.b - .5) * .07 * close);
        float layer = a4.b * .55 + mix(a5.b, a1.a, distant) * .3 + .15 * sin(vRock.y * .55 + a2.b * 9.) * (1. - distant);
        vec3 stone = mix(vec3(.13, .115, .1), vec3(.44, .4, .35), smoothstep(.22, .82, layer)); stone = mix(stone, vec3(.36, .27, .19), smoothstep(.55, .8, a2.a) * .45);
        vec3 meadow = vColor.rgb * (.62 + .5 * a2.b + .32 * a3.b * close + .16 * a1.a); meadow = mix(meadow, vec3(.3, .25, .1), smoothstep(.58, .82, a1.a) * .4);
        // Loose stones gather below the rock.
        meadow = mix(meadow, stone * 1.15, smoothstep(.1, .17, slope) * smoothstep(.5, .62, a3.a) * .55);
        float bank = smoothstep(-5.6, -6.4, vRock.y); vec3 earth = mix(mix(meadow, stone, rocky * (1. - bank)), vColor.rgb * (.8 + .4 * a3.b), bank);
        float line = vRock.y + (a1.b - .5) * 34. + (a2.b - .5) * 14. - slope * 46., cold = smoothstep(70., 82., line);
        // Steep faces shake their snow off.
        cold *= 1. - smoothstep(.3, .46, slope + (a2.b - .5) * .2 + (a4.b - .5) * .35);
        earth = mix(earth, vec3(.86, .9, .96), cold); diffuseColor.rgb *= earth; float bumpy = mix(.25 + .5 * rocky, .12, cold);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .55, cold);')
      .replace('#include <normal_fragment_maps>', `{
        vec2 flat2 = (a2.xy - .5) * 1.1 + (a3.xy - .5) * close; vec2 steep = (a4.xy - .5) * 1.3 + (a5.xy - .5) * smoothstep(260., 40., awayR);
        vec3 side = abs(rockN.x) > abs(rockN.z) ? vec3(0., steep.y, steep.x) : vec3(steep.x, steep.y, 0.);
        normal = normalize(normal - (viewMatrix * vec4(mix(vec3(flat2.x, 0., flat2.y), side * 1.6, rocky) * bumpy * 1.7, 0.)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'mountain'; return m;
}
