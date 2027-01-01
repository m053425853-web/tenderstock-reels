import "server-only";
import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";

// [longitude, latitude] of a central point in each country on the map
const AT: Record<string, [number, number]> = { IL: [34.9, 31.4], GB: [-1.8, 52.8], DE: [10.3, 51.1], FR: [2.4, 46.6], IT: [12.4, 42.9], ES: [-3.6, 40.2], PT: [-8.1, 39.6], NL: [5.5, 52.4], BE: [4.5, 50.6], LU: [6.1, 49.5], AT: [14.2, 47.5], CH: [8.1, 46.7], IE: [-8, 53.2], PL: [19.3, 52.1], CZ: [15.4, 49.8], SK: [19.6, 48.7], HU: [19.4, 47.1], RO: [25, 45.9], BG: [25.3, 42.7], GR: [22.3, 39.4], CY: [33.2, 35], HR: [15.8, 45.3], SI: [14.8, 46.1], RS: [20.8, 44.1], BA: [17.8, 44.2], ME: [19.3, 42.8], MK: [21.7, 41.6], AL: [20, 41.1], SE: [15.5, 60.5], NO: [9, 61], DK: [9.4, 56], FI: [26, 62.5], IS: [-18.6, 64.9], EE: [25.6, 58.7], LV: [25, 56.9], LT: [23.9, 55.3], MT: [14.4, 35.9], UA: [31.3, 49], MD: [28.5, 47.2], TR: [35, 39], GE: [43.5, 42.1], LI: [9.5, 47.1], JO: [36.5, 31.2], EG: [30, 28.5], MA: [-6.5, 32.5] };
const W = 800, H = 720;
const projection = geoMercator().fitExtent([[0, 0], [W, H]], { type: "MultiPoint", coordinates: [[-22, 29], [45, 29], [45, 66], [-22, 66]] }).clipExtent([[0, 0], [W, H]]);
type Topo = Parameters<typeof feature>[0];
const topo = land as unknown as Topo;
export const landPath = geoPath(projection).digits(0)(feature(topo, topo.objects.land)) ?? "";
export const points = Object.fromEntries(Object.entries(AT).map(([c, p]) => { const [x, y] = projection(p)!; return [c, [Math.round((x / W) * 1000) / 10, Math.round((y / H) * 1000) / 10]]; })) as Record<string, [number, number]>;
export const mapBox = `0 0 ${W} ${H}`;
