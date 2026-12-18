// Works out the rice fields and terrace edges once, with the map's own code, and writes them to ground.js.
// They take seconds to compute, so the page reads them from ground.js instead of working them out on every visit.
// Run after changing data.js, known.js, village.js or landmarks.js:   node tools/bake_ground.mjs
// (node build.mjs runs it by itself when ground.js is out of date.)
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';

const ROOT = new URL('..', import.meta.url), read = f => readFileSync(new URL(f, ROOT), 'utf8');
export const INPUTS = ['data.js', 'known.js', 'village.js', 'models.js', 'landmarks.js'];
export const fingerprint = () => createHash('sha1').update(INPUTS.map(read).join('\0')).digest('hex').slice(0, 12);

// MapLibre's MercatorCoordinate: the only part of maplibregl the map code needs here
const CIRC = 2 * Math.PI * 6371008.8;
class MercatorCoordinate {
  constructor(x, y, z = 0) { this.x = x; this.y = y; this.z = z; }
  static fromLngLat([lng, lat], alt = 0) { return new MercatorCoordinate((180 + lng) / 360, (180 - 180 / Math.PI * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))) / 360, alt / (CIRC * Math.cos(lat * Math.PI / 180))); }
  toLngLat() { const ll = [this.x * 360 - 180, 360 / Math.PI * Math.atan(Math.exp((180 - this.y * 360) * Math.PI / 180)) - 90]; return {toArray: () => ll}; }
  meterInMercatorCoordinateUnits() { return 1 / CIRC / Math.cos(this.toLngLat().toArray()[1] * Math.PI / 180); }
}

export function bake() {
  const ctx = vm.createContext({console, Math, maplibregl: {MercatorCoordinate}});
  ctx.window = ctx; ctx.self = ctx;
  for (const f of ['vendor/three.min.js', ...INPUTS]) vm.runInContext(read(f), ctx, {filename: f});
  const {Village, KHOKANA} = vm.runInContext('({Village, KHOKANA})', ctx);
  const [ox, oy] = KHOKANA.origin, enc = ([lng, lat]) => [Math.round((lng - ox) * 1e7), Math.round((lat - oy) * 1e7)];

  // Fields: [colour, then 4 corners] per plot
  const fields = Village.fields(false).map(f => [f.properties.c, ...f.geometry.coordinates[0].slice(0, 4).flatMap(enc)]);

  // Terrace edges: the 12 m cells give two-point pieces; join the pieces of each height into long lines
  const raw = Village.terraces(false), terraces = raw.map(f => {
    const segs = f.geometry.coordinates.map(s => s.map(enc)), key = p => p[0] + ',' + p[1], ends = new Map(), used = new Array(segs.length).fill(false);
    segs.forEach((s, i) => { for (const p of s) { const k = key(p); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
    const next = (p, from) => (ends.get(key(p)) || []).find(i => !used[i] && i !== from);
    const lines = [];
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue;
      used[i] = true; const line = [...segs[i]];
      for (const atEnd of [true, false]) for (let j; (j = next(atEnd ? line.at(-1) : line[0])) !== undefined;) {
        used[j] = true; const s = segs[j], tip = atEnd ? line.at(-1) : line[0], far = key(s[0]) === key(tip) ? s[1] : s[0];
        atEnd ? line.push(far) : line.unshift(far);
      }
      lines.push(line.flat());
    }
    return lines;
  });
  return {fields, terraces, pieces: raw.reduce((n, f) => n + f.geometry.coordinates.length, 0)};
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), {fields, terraces, pieces} = bake(), print = fingerprint();
  const text = `// Rice fields and terrace edges, worked out once from the map data by tools/bake_ground.mjs (inputs ${print}). Do not edit.\n` +
    `// Coordinates: 1e-7 degrees from KHOKANA.origin. fields: [colour, 4 corners]; terraces: lines of equal height, by height.\n` +
    `const GROUND = ${JSON.stringify({inputs: print, fields, terraces})};\n`;
  writeFileSync(new URL('ground.js', ROOT), text);
  console.log(`ground.js: ${(text.length / 1e3).toFixed(0)} kB, ${fields.length} fields, ${pieces} terrace pieces joined into ${terraces.reduce((n, l) => n + l.length, 0)} lines, in ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
