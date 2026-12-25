import { block, box } from './build';
import { ARENA, ENERGY, FARM, QUAKE, VILLAGE, WAREHOUSE } from './sites';
import type { MapDef, Prop } from './world';

const base = (id: string, name: string, blurb: string, ground: MapDef['ground'], props: Prop[], size = 600): MapDef =>
  ({ id, name, blurb, ground, props, size, start: { at: [0, 0, 0], heading: 0 }, pilot: [0, 1.7, 7], heightAt: () => 0 });

export function farm(): MapDef {
  const props: Prop[] = [];
  for (let x = -120; x <= 120; x += 40) props.push(block(x, FARM.wireZ, 0.3, FARM.wireY + 0.5, 0.3, 'concrete'));
  props.push(box([0, FARM.wireY, FARM.wireZ], [240, 0.06, 0.06], 'dark'));
  return base('farm', 'Farm', 'Wheat, vegetables and a canal. Spray a crop or map a field.', 'grass', props);
}
export function village(): MapDef {
  const [rx, ry, rz] = VILLAGE.roof, [tx, , tz] = VILLAGE.tower;
  return base('village', 'Village', 'Lanes, rooftops and two health centres. Deliver what people need.', 'dust',
    [block(rx, rz, 24, ry, 12, 'plaster'), block(tx, tz, 1, VILLAGE.towerH, 1, 'metal')]);
}
export function energy(): MapDef {
  const { turbine: [x, , z], hubY, pylons, pylonH } = ENERGY;
  return base('energy', 'Power station', 'A wind turbine, a power line and a solar farm to inspect.', 'grass',
    [{ t: 'cyl', p: [x, 0, z], r: 1.6, h: hubY, m: 'white' }, ...pylons.map(([a, b]) => block(a, b, 1.2, pylonH, 1.2, 'metal'))]);
}
export function warehouse(): MapDef {
  const { room: r, ceiling, racks, rackW, rackH, rackZ0, rackZ1 } = WAREHOUSE, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0;
  return base('warehouse', 'Warehouse', 'Indoors, between tall racks. Best with the tiny whoop.', 'asphalt', [
    block(cx, r.z0, w, ceiling, 0.4, 'metal'), block(cx, r.z1, w, ceiling, 0.4, 'metal'), block(r.x0, cz, 0.4, ceiling, d, 'metal'), block(r.x1, cz, 0.4, ceiling, d, 'metal'),
    block(cx, cz, w, 0.4, d, 'metal', ceiling), ...racks.map((x) => block(x, (rackZ0 + rackZ1) / 2, rackW, rackH, rackZ1 - rackZ0, 'orange'))], 300);
}
export function quake(): MapDef {
  return base('quake', 'Earthquake zone', 'Fallen buildings and people waiting. Find them and bring help.', 'dust', [block(QUAKE.drop[0] + 14, QUAKE.drop[2], 10, 5, 8, 'concrete')]);
}
export function arena(): MapDef {
  return base('arena', 'Fairground', 'Lights, arches and open air for games.', 'grass', [block(0, ARENA.clear.z0 - 14, 20, 3, 2, 'containerA')]);
}
