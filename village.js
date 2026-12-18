// Builds Khokana house by house from data.js. Units are metres: x = east, y = up, z = south, 0/0 = Rudrayani Temple.
// Footprints and roads are real (OpenStreetMap). Heights are real where mapped; otherwise they, the roofs and the
// wall finishes are chosen per house to fit the photos of the village.
const Village = (() => {
  const O = KHOKANA.origin, M0 = maplibregl.MercatorCoordinate.fromLngLat(O, 0), K = M0.meterInMercatorCoordinateUnits();
  const dec = a => { const q = []; for (let i = 0; i < a.length; i += 2) q.push([O[0] + a[i] / 1e7, O[1] + a[i + 1] / 1e7]); return q; };
  const xz = at => { const m = maplibregl.MercatorCoordinate.fromLngLat(at, 0); return [(m.x - M0.x) / K, (m.y - M0.y) / K]; };
  const ll = (x, z) => new maplibregl.MercatorCoordinate(M0.x + x * K, M0.y + z * K, 0).toLngLat().toArray();
  const rnd = (n, k = 0) => { const s = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  const hit = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  // The same answer as hit(), faster for big outlines tested many times: a grid of S-metre cells knows which
  // cells lie wholly inside or outside; only cells an edge passes through ask hit(). Built on first use.
  const fastHit = (r, S) => {
    let test = (x, z) => {
      const xs = r.map(p => p[0]), zs = r.map(p => p[1]), x0 = Math.min(...xs) - S, z0 = Math.min(...zs) - S, w = Math.ceil((Math.max(...xs) - x0) / S) + 2, h = Math.ceil((Math.max(...zs) - z0) / S) + 2, g = new Uint8Array(w * h);
      r.forEach((p, k) => { const q = r[(k + 1) % r.length]; for (let j = Math.floor((Math.min(p[1], q[1]) - z0) / S); j <= Math.floor((Math.max(p[1], q[1]) - z0) / S); j++) for (let i = Math.floor((Math.min(p[0], q[0]) - x0) / S); i <= Math.floor((Math.max(p[0], q[0]) - x0) / S); i++) g[j * w + i] = 2; });
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!g[j * w + i]) g[j * w + i] = hit(x0 + (i + 0.5) * S, z0 + (j + 0.5) * S, r) ? 1 : 3;
      test = (x, z) => { const i = Math.floor((x - x0) / S), j = Math.floor((z - z0) / S); if (i < 0 || j < 0 || i >= w || j >= h) return false; const v = g[j * w + i]; return v === 2 ? hit(x, z, r) : v === 1; };
      return test(x, z);
    };
    return (x, z) => test(x, z);
  };
  const toSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };

  // Ground height above sea level, from the same pixels the map's hills are made of.
  const D = KHOKANA.dem, world = 2 ** D.z * 256;
  function ground(x, z) {
    const u = Math.max(0, Math.min(D.w - 1.001, (M0.x + x * K) * world - D.x)), v = Math.max(0, Math.min(D.h - 1.001, (M0.y + z * K) * world - D.y));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p, q) => D.v[q * D.w + p] / 10;
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  }

  // ---- Read the data once ----
  const edge = dec(KHOKANA.edge).map(xz);
  const straight = ring => { // the smallest simple rectangle along the longest side
    let best = 0, a = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
    const c = Math.cos(a), s = Math.sin(a), u = ring.map(p => p[0] * c + p[1] * s), v = ring.map(p => p[1] * c - p[0] * s), U = [Math.min(...u), Math.max(...u)], V = [Math.min(...v), Math.max(...v)];
    return [[U[0], V[0]], [U[1], V[0]], [U[1], V[1]], [U[0], V[1]]].map(([x, y]) => [x * c - y * s, x * s + y * c]);
  };
  const homes = KHOKANA.homes.map(([id, lv, kind, old, roof, r, ref]) => {
    const fix = KNOWN[id]; let ring = dec(r).map(xz), a = 0; if (fix?.box) ring = straight(ring); ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; });
    if (a < 0) ring.reverse(); // so that (dz, -dx) always points out of the house
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    return {id, ref, fix, gone: fix?.gone, lv, kind, old, roof, ring, c, area: Math.abs(a) / 2, r: Math.max(...ring.map(p => Math.hypot(p[0] - c[0], p[1] - c[1])))};
  });
  const roads = KHOKANA.roads.map(([cls, old, bridge, name, r]) => ({cls, old, bridge, name, line: dec(r).map(xz)}));
  const WIDTH = {secondary: 8, tertiary: 7, unclassified: 5, residential: 4.6, pedestrian: 5, service: 3.4, track: 2.8, path: 1.6, footway: 1.8, steps: 2, cycleway: 2};
  const widthOf = r => (WIDTH[r.cls] || 4) * (r.old && !/path|footway|steps|track|service/.test(r.cls) ? 1.08 : 1);

  // Quick lookups by 40 m square
  const G = 40, key = (x, z) => Math.floor(x / G) * 1000 + Math.floor(z / G), homeGrid = new Map(), roadGrid = new Map();
  const put = (g, k, v) => { if (!g.has(k)) g.set(k, new Set()); g.get(k).add(v); };
  for (const h of homes) for (let x = h.c[0] - h.r - G; x < h.c[0] + h.r + G; x += G / 2) for (let z = h.c[1] - h.r - G / 2; z < h.c[1] + h.r + G / 2; z += G / 2) put(homeGrid, key(x, z), h);
  for (const r of roads) for (let i = 1; i < r.line.length; i++) { const [a, b] = [r.line[i - 1], r.line[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10) || 1; for (let s = 0; s <= n; s++) for (const dx of [-12, 12]) for (const dz of [-12, 12]) put(roadGrid, key(a[0] + (b[0] - a[0]) * s / n + dx, a[1] + (b[1] - a[1]) * s / n + dz), r); }
  const homeAt = (x, z, not) => { for (const h of homeGrid.get(key(x, z)) || []) if (h !== not && !h.gone && Math.hypot(x - h.c[0], z - h.c[1]) <= h.r && hit(x, z, h.ring)) return h; return null; };
  const homeNear = (x, z, d) => { for (const h of homeGrid.get(key(x, z)) || []) if (!h.gone && Math.hypot(x - h.c[0], z - h.c[1]) < h.r + d && (hit(x, z, h.ring) || h.ring.some((p, i) => toSeg(x, z, p, h.ring[(i + 1) % h.ring.length]) < d))) return h; return null; };
  { // The footprints come from satellite pictures and the streets from OpenStreetMap, so walls sometimes stand in the
    // street or a pond. Move such corners back to the edge of the street; drop a home that stands in the middle of one.
    const open = r => !/track|proposed/.test(r.cls), areaOf = g => g.reduce((t, p, k) => { const q = g[(k + 1) % g.length]; return t + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0), wet = KHOKANA.water.filter(w => w[1]).map(w => { const r = dec(w[2]).map(xz), c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]); return {ring: r.map(p => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1, k = Math.max(0, d - 0.8) / d; return [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]; })}; }); // a little inside the bank
    for (const h of homes) {
      if (wet.some(w => h.ring.some(p => hit(p[0], p[1], w.ring)) || w.ring.some(p => hit(p[0], p[1], h.ring)) || hit(h.c[0], h.c[1], w.ring))) { h.gone = true; continue; }
      const near = new Set(); for (const p of [...h.ring, h.c]) for (const r of roadGrid.get(key(...p)) || []) if (open(r)) near.add(r);
      if (!near.size) continue;
      let ring = h.ring; const area0 = Math.abs(areaOf(ring));
      for (const r of near) for (let i = 1; i < r.line.length && ring.length > 2; i++) { // cut away whatever lies on this piece of street
        const a = r.line[i - 1], c = r.line[i], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) continue;
        const u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], n = [-u[1], u[0]], hw = widthOf(r) / 2 + 0.15, sd = p => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1], al = p => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
        const ts = ring.map(al), ss = ring.map(sd); if (Math.max(...ts) < -hw || Math.min(...ts) > L + hw) continue; // beside, not along, this piece
        if (ss.every(v => v >= hw) || ss.every(v => v <= -hw)) continue;
        const keep = s0 => { const out = []; ring.forEach((p, k) => { const q = ring[(k + 1) % ring.length], f = sd(p) * s0 - hw, g = sd(q) * s0 - hw; if (f >= 0) out.push(p); if (f * g < 0) { const t = f / (f - g); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); return out; };
        const A = keep(1), B = keep(-1); ring = Math.abs(areaOf(A)) >= Math.abs(areaOf(B)) ? A : B; // keep the larger side
      }
      if (ring === h.ring) continue;
      const a = areaOf(ring);
      if (ring.length < 3 || Math.abs(a) < Math.max(6, area0 * 0.45)) { h.gone = true; continue; } // mostly in the street
      h.ring = ring.filter((p, k) => Math.hypot(p[0] - ring[(k + 1) % ring.length][0], p[1] - ring[(k + 1) % ring.length][1]) > 0.05); if (a < 0) h.ring.reverse();
      h.area = Math.abs(a); h.c = h.ring.reduce((s, p) => [s[0] + p[0] / h.ring.length, s[1] + p[1] / h.ring.length], [0, 0]); h.r = Math.max(...h.ring.map(p => Math.hypot(p[0] - h.c[0], p[1] - h.c[1])));
    }
  }
  const roadDist = (x, z) => { let d = 99; for (const r of roadGrid.get(key(x, z)) || []) for (let i = 1; i < r.line.length; i++) d = Math.min(d, toSeg(x, z, r.line[i - 1], r.line[i]) - widthOf(r) / 2); return d; };

  // ---- Geometry, collected in blocks of 110 m so that only what is near and on screen is drawn ----
  // Wall kinds: 0 wall, 1 flat roof, 2 sloped roof, 3 wall without windows, 4 bridge, 5 plain, 6 compound wall, 7 railing, 8 wire, 9 hedge, 10 cable, 11 timber underside.
  // Paint (col.w): 0 by seed, 1 old brick, 2 tin, 3 clay tile, 4 bare brick, 5 own colour col.rgb, 6 by seed towards the street only
  // Prop kinds: 0 concrete, 1 brick, 2 black tank, 3 steel, 4/5 balcony, 6 solar panel, 7 plant, 8 dark timber, 9 straw, 10 chillies, 11 stone, 12 maize, 13 red cloth,
  // 14 plastic sheet, 15 blue tank, 16 rusty steel, 17-21 washing: blue, yellow, white, green, pink
  const BLOCK = 110, blocks = new Map();
  const block = (x, z) => { const k = Math.floor(x / BLOCK) * 1000 + Math.floor(z / BLOCK); if (!blocks.has(k)) blocks.set(k, {x: (Math.floor(x / BLOCK) + 0.5) * BLOCK, z: (Math.floor(z / BLOCK) + 0.5) * BLOCK, pos: [], info: [], nrm: [], col: [], idx: [], boxes: [], drums: [], trees: []}); return blocks.get(k); };
  const NONE = [0, 0, 0, 0];
  function face(b, pts, n, kind, uv, L, H, seed, col = NONE) { // pts: [x, y, z, ground]
    const at = b.pos.length / 4;
    pts.forEach((p, i) => { b.pos.push(...p); b.info.push(Math.min(65535, Math.max(0, uv[i] * 100)), Math.min(65535, L * 100), Math.min(65535, H * 100), seed); b.nrm.push(n[0] * 127, n[1] * 127, n[2] * 127, kind); b.col.push(...col); });
    for (let i = 2; i < pts.length; i++) b.idx.push(at, at + i - 1, at + i);
  }
  const box = (b, x, y, z, g, w, h, d, rot, kind) => b.boxes.push(x, y, z, g, w, h, d, rot, kind);
  const CLAY = [[122, 78, 62], [134, 88, 68], [112, 74, 62], [140, 98, 78], [104, 80, 70]], TIN = [[168, 174, 178], [38, 96, 178], [188, 72, 56], [150, 158, 162]];

  function side(p, q) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], o = [u[1], -u[0]];
    return {p, q, L, u, o, at: (s, out) => [p[0] + u[0] * s + o[0] * out, p[1] + u[1] * s + o[1] * out], rot: Math.atan2(u[1], u[0])};
  }
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  function lid(b, ring, y, e, seed, col) { // flat roof over a ring
    const tri = THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(...p)), []).flat(), at = b.pos.length / 4;
    for (const p of ring) { b.pos.push(p[0], y, p[1], e); b.info.push(0, 0, 0, seed); b.nrm.push(0, 127, 0, 1); b.col.push(...col); }
    for (const t of tri) b.idx.push(at + t);
  }

  function house(h) {
    const {ring, c, old} = h, n = ring.length, seed = h.id % 65521, R = k => rnd(seed, k), b = block(...c), e = ground(...c), fix = h.fix || {};
    const tiny = h.area < 22 && !h.fix, trad = h.fix ? !!fix.trad : (old ? R(1) < 0.26 && !tiny && h.lv < 5 : R(1) < 0.06);
    const shed = !trad && !(h.fix && !fix.tin) && (!!fix.tin && floorsOf(fix) < 2 || h.kind === 'f' || (tiny && !h.lv && !old) || (!old && h.area < 45 && !h.lv && R(2) < 0.5) || h.area > 420 && !h.lv && h.kind !== 's' && R(2) < 0.5), green = h.kind === 'g';
    const brush = fix.paint && [...fix.paint, 5], floors = fix.floors || (h.lv || (shed || green ? 1 : trad ? (R(3) < 0.7 ? 3 : 2) + (h.area > 90 && R(4) < 0.3 ? 1 : 0) : h.kind === 's' ? 3 : old ? (tiny ? 2 : 3) + Math.floor(R(3) * 2.2) : 1 + Math.floor(R(3) * 2.4)));
    const fh = trad ? 2.45 : h.fix || shed || green ? 3 : 2.8 + R(60) * 0.4; // storey height differs from house to house
    const H = h.H = floors * fh + (shed ? -0.3 + R(5) * 0.6 : trad ? 0.1 : 0), type = trad ? [0, 0, 0, 1] : brush ? [0, 0, 0, 5] : old && R(13) < 0.78 ? [0, 0, 0, 4] : NONE; // 4: bare brick, as most homes here; 5: own colour
    if (brush && !trad) type.splice(0, 4, ...brush);
    const back = type === NONE && !h.fix && R(62) < 0.7 ? [0, 0, 0, 6] : type; // 6: painted only towards the street; the shader makes the rest bare brick or grey cement

    // Which sides touch a neighbour? Those get no windows.
    const sides = ring.map((p, i) => {
      const s = side(p, ring[(i + 1) % n]), party = [0.25, 0.5, 0.75].filter(f => homeAt(...s.at(s.L * f, old ? 1.1 : 0.7), h)).length > 1;
      return Object.assign(s, {party, road: party ? 99 : roadDist(...s.at(s.L / 2, 1))});
    });
    const near = Math.min(...sides.map(s => s.road)), shown = s => !s.party && (s.road < 7 || s.road < near + 1.5);
    const quad = n === 4 && sides.every((s, i) => Math.abs(s.u[0] * sides[(i + 1) % 4].u[0] + s.u[1] * sides[(i + 1) % 4].u[1]) < 0.42);
    const sloped = quad && !green && (fix.roof ?? (h.roof === 'g' || (h.roof !== 'f' && (trad || shed || (!old && R(6) < 0.1)))));
    const rim = sloped || shed || green ? 0 : 0.85;
    if (green) return tunnel(h, b, sides, e, R);

    // A top room on part of the roof, with an open terrace towards the street: very common in the scan
    const step = quad && !sloped && !shed && !h.fix && !trad && floors >= 3 && h.area > 50 && R(61) < 0.42;
    const k = step ? sides.reduce((a, s, i) => s.road > sides[a].road ? i : a, 0) : 0, t = 0.42 + 0.3 * R(64), H1 = H - fh;
    const S = i => sides[(k + i) % 4];
    const wall = (s, u0, u1, lo, hi, Hi, kind, paint, top = rim) => { // wall from u0 to u1 along side s; Hi: the height its storeys are counted to
      const P = (u, y, out = 0) => { const [x, z] = s.at(u, out); return [x, y, z, e]; }, N = [s.o[0], 0, s.o[1]];
      face(b, [P(u0, lo), P(u1, lo), P(u1, hi + top), P(u0, hi + top)], N, kind, [u0, u1, u1, u0], s.L, Hi, seed, paint);
      if (!top) return;
      const a = u0 + (u0 ? 0 : 0.15), z = u1 - (u1 < s.L - 0.01 ? 0 : 0.15); // parapet, inside face
      face(b, [P(a, hi, -0.16), P(z, hi, -0.16), P(z, hi + top, -0.16), P(a, hi + top, -0.16)], [-N[0], 0, -N[2]], 5, [a, z, z, a], s.L, top, seed);
    };
    sides.forEach((s, i) => {
      const kind = s.party || shed && s.L < 2 || s.L < 1.4 ? 3 : 0, paint = shown(s) ? type : back;
      if (!step) wall(s, 0, s.L, -2.5, H, H, kind, paint);
      else {
        const j = (i - k + 4) % 4, cut = j === 1 ? t * s.L : j === 3 ? (1 - t) * s.L : 0;
        if (j === 0) wall(s, 0, s.L, -2.5, H, H, kind, paint);
        else if (j === 2) wall(s, 0, s.L, -2.5, H1, H1, kind, paint);
        else if (j === 1) { wall(s, 0, cut, -2.5, H, H, kind, paint); wall(s, cut, s.L, -2.5, H1, H1, kind, paint); }
        else { wall(s, 0, cut, -2.5, H1, H1, kind, paint); wall(s, cut, s.L, -2.5, H, H, kind, paint); }
      }
      if (!kind && s.L > 1.6) trad ? oldFront(h, b, s, e, H, floors, seed, R, i) : newFront(h, b, s, e, step && (i - k + 4) % 4 ? H1 : H, step && (i - k + 4) % 4 ? floors - 1 : floors, fh, seed, R, i);
    });

    if (sloped) { // ridge runs along the street: across the shared walls where there are any, else along the length
      let s = sides[0].L + sides[2].L >= sides[1].L + sides[3].L ? 0 : 1;
      const shared = k => (sides[k].party ? 1 : 0) + (sides[k + 2].party ? 1 : 0);
      if (trad && shared(0) !== shared(1) && Math.min(sides[0].L, sides[1].L) > 3.5) s = shared(0) < shared(1) ? 0 : 1;
      return roof(h, b, sides, s, e, H, seed, trad, shed, R);
    }
    const col = shed ? [...TIN[Math.floor(R(8) * 4)], 2] : NONE;
    if (!step) { lid(b, ring, H + 0.02, e, seed, col); if (!shed) terrace(h, b, sides, ring, h.area, e, H, R, true); return; }
    const A = ring[k], B = ring[(k + 1) % 4], C = ring[(k + 2) % 4], D = ring[(k + 3) % 4], mB = lerp(B, C, t), mA = lerp(A, D, t);
    const inner = side(mB, mA); wall(inner, 0, inner.L, H1, H, H, 0, back); // the room's wall onto the terrace, with its door and windows
    { const [x, z] = inner.at(inner.L * (0.25 + 0.5 * R(66)), 0.45); box(b, x, H1 + fh - 0.45, z, e, Math.min(2.4, inner.L * 0.5), 0.08, 0.9, inner.rot, 0); } // sunshade over the door
    const up = [A, B, mB, mA], low = [mA, mB, C, D], area = r => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % 4][1] - r[(i + 1) % 4][0] * p[1], 0)) / 2;
    lid(b, up, H + 0.02, e, seed, NONE); lid(b, low, H1 + 0.02, e, seed, NONE);
    const ring2 = r => r.map((p, i) => Object.assign(side(p, r[(i + 1) % 4]), {party: false, road: 99}));
    terrace(h, b, ring2(up), up, area(up), e, H, R, true);
    terrace(h, b, ring2(low), low, area(low), e, H1, k => R(k + 100), false);
  }

  const floorsOf = f => f.floors || 1;
  function roof(h, b, sides, s, e, H, seed, trad, shed, R) {
    const fix = h.fix || {};
    const A = sides[s], B = sides[(s + 1) % 4], C = sides[(s + 2) % 4], E = sides[(s + 3) % 4], half = (B.L + E.L) / 4;
    const rise = half * (trad ? 0.56 : shed ? 0.22 : 0.45), over = trad ? 0.85 : 0.4, drop = over * rise / half;
    const midB = [(B.p[0] + B.q[0]) / 2, (B.p[1] + B.q[1]) / 2], midE = [(E.p[0] + E.q[0]) / 2, (E.p[1] + E.q[1]) / 2];
    const side = (w, k) => w.party ? 0.02 : k, go = (p, w1, d1, w2, d2) => [p[0] + w1.o[0] * d1 + w2.o[0] * d2, p[1] + w1.o[1] * d1 + w2.o[1] * d2];
    const r0 = go(midE, E, side(E, 0.35), E, 0), r1 = go(midB, B, side(B, 0.35), B, 0), top = H + rise;
    const base = fix.tile || fix.tin || (shed || (trad && R(9) < 0.12 && !h.fix) ? TIN[trad ? 0 : Math.floor(R(8) * 4)] : CLAY[Math.floor(R(8) * 5)]), tone = 0.88 + R(10) * 0.22, col = [...base.map(v => Math.min(255, Math.round(v * tone))), fix.tile || CLAY.includes(base) ? 3 : 2];
    for (const [w, x, y, p, q] of [[A, E, B, r0, r1], [C, B, E, r1, r0]]) {
      const a = go(w.p, w, side(w, over), x, side(x, 0.35)), d = go(w.q, w, side(w, over), y, side(y, 0.35)), low = H - (w.party ? 0 : drop), len = Math.hypot(half, rise);
      const nr = [w.o[0] * rise / len, half / len, w.o[1] * rise / len], P = (v, yy) => [v[0], yy, v[1], e];
      face(b, [P(a, low), P(d, low), P(q, top), P(p, top)], nr, 2, [0, w.L, w.L, 0], w.L, H, seed, col);
      face(b, [P(a, low - 0.13), P(d, low - 0.13), P(q, top - 0.13), P(p, top - 0.13)], [-nr[0], -nr[1], -nr[2]], trad ? 11 : 5, [0, w.L, w.L, 0], w.L, H, seed); // timber underside
      if (!w.party) {
        box(b, (a[0] + d[0]) / 2, low - 0.15, (a[1] + d[1]) / 2, e, Math.hypot(d[0] - a[0], d[1] - a[1]), 0.17, 0.09, w.rot, trad ? 8 : 3);
        if (trad) for (let k = 0, m = Math.max(2, Math.round(w.L / 1.25)); k <= m; k++) { // rafters and slanting struts under the eaves
          const t = 0.15 + (w.L - 0.3) * k / m, [x1, z1] = w.at(t, over * 0.5), [x2, z2] = w.at(t, 0.2);
          box(b, x1, H - drop * 0.5 - 0.22, z1, e, 0.09, 0.1, over, w.rot, 8); box(b, x2, H - 1, z2, e, 0.11, 0.72, 0.3, w.rot, 8);
        }
      }
    }
    for (const [w, r] of [[B, midB], [E, midE]]) face(b, [[w.p[0], H, w.p[1], e], [w.q[0], H, w.q[1], e], [r[0], top - 0.1, r[1], e]], [w.o[0], 0, w.o[1]], 3, [0, w.L, w.L / 2], w.L, H + rise + 1, seed, trad ? [0, 0, 0, 1] : NONE);
    box(b, (r0[0] + r1[0]) / 2, top - 0.06, (r0[1] + r1[1]) / 2, e, Math.hypot(r1[0] - r0[0], r1[1] - r0[1]), 0.18, 0.3, Math.atan2(r1[1] - r0[1], r1[0] - r0[0]), shed ? 3 : 1);
    if (trad && R(11) < 0.35 && half > 2.4) { // small roof window, as on many old homes here
      const w = A.party ? C : A, [x, z] = w.at(w.L * (0.3 + 0.4 * R(12)), -half * 0.5); box(b, x, H + rise * 0.45, z, e, 1.1, 0.85, 1.3, w.rot, 8); box(b, x, H + rise * 0.45 + 0.85, z, e, 1.6, 0.12, 1.9, w.rot, 1);
    }
  }

  // Old street front: the shader paints bricks and lattice windows, these boxes give them depth. Same spacing as in homes.js.
  function oldFront(h, b, s, e, H, floors, seed, R, side) {
    const n = Math.floor((s.L - 0.5) / 2.1); if (n < 1) return;
    const cw = (s.L - 0.5) / n, fh = H / floors, front = s.road < 9;
    for (let f = 0; f < floors; f++) for (let c = 0; c < n; c++) {
      const u = 0.25 + (c + 0.5) * cw, q = rnd(seed + c * 7 + f * 31, side + 3), P = (du, out) => s.at(u + du, out), y = f * fh;
      const put = (du, yy, out, w, hh, d, kind) => { const [x, z] = P(du, out); box(b, x, y + yy, z, e, w, hh, d, s.rot, kind); };
      const w = Math.min(0.5, cw * 0.3);
      if (f === 0 && (seed + c) % 3 === 0) { // door: heavy frame, lintel with horns, stone step
        put(0, 1.78, 0.07, 1.75, 0.2, 0.2, 8); for (const k of [-0.6, 0.6]) put(k, 0.05, 0.06, 0.16, 1.75, 0.16, 8); put(0, -0.1, 0.35, 1.5, 0.25, 0.6, 11);
      } else if (f === 0) { put(0, 1.66, 0.06, w * 2 + 0.55, 0.14, 0.16, 8); put(0, 0.72, 0.06, w * 2 + 0.4, 0.12, 0.18, 8); }
      else {
        const big = f === floors - 1 && floors > 2 && c === n >> 1 && front; // carved bay window on the top floor
        put(0, 1.92, 0.08, w * 2 + 0.75, 0.16, 0.22, 8); put(0, 0.62, 0.08, w * 2 + 0.6, 0.14, 0.24, 8); for (const k of [-1, 1]) put(k * (w + 0.06), 0.7, 0.05, 0.13, 1.25, 0.13, 8);
        if (big) { put(0, 0.62, 0.3, w * 2 + 0.9, 0.55, 0.5, 8); put(0, 1.9, 0.3, w * 2 + 1.1, 0.12, 0.6, 8); for (const k of [-1, 0, 1]) put(k * (w + 0.3), 1.1, 0.5, 0.09, 0.85, 0.09, 8); }
        if (q < 0.1) for (const k of [-0.2, 0, 0.2]) put(k, 0.95, 0.2, 0.15, 0.8, 0.12, q < 0.05 ? 12 : 10); // maize and chillies drying
        else if (q > 0.95) put(0.1, 0.15, 0.24, 0.75, 0.6, 0.03, 13); // washing on the sill
      }
    }
    for (let f = 1; f < floors; f++) { const [x, z] = s.at(s.L / 2, 0.05); box(b, x, f * fh - 0.04, z, e, s.L, 0.12, 0.12, s.rot, 8); } // timber band between floors
    if (front) {
      const [x, z] = s.at(s.L / 2, 0.45); box(b, x, -0.6, z, e, s.L, 0.82, 0.9, s.rot, 11); // raised stone kerb (peti) along the street
      if (R(20 + side) < 0.22 && s.L > 4) { const [x, z] = s.at(s.L * 0.3, 1.7); if (!homeAt(x, z) && roadDist(x, z) > -1.2) { const g = ground(x, z), k = 0.7 + R(21) * 0.5; b.drums.push(x, 0, z, g, 1.9 * k, 1.1 * k, 1.9 * k, 0, 9, x, 1.1 * k, z, g, 1.25 * k, 0.7 * k, 1.25 * k, 0, 9, x, 1.8 * k, z, g, 0.55 * k, 0.45 * k, 0.55 * k, 0, 9); } } // straw stack
      else if (R(22 + side) < 0.3 && s.L > 4) { const [x, z] = s.at(s.L * 0.6, 2); if (!homeAt(x, z)) box(b, x, 0.02, z, ground(x, z), 2.6, 0.05, 1.7, s.rot, R(23) < 0.08 ? 10 : 9); } // grain or chillies on a mat
    }
  }

  // Balconies, sunshades and washing. fh: storey height
  function newFront(h, b, s, e, H, floors, fh, seed, R, side) {
    if (h.kind === 'f' || H < 3.2 || s.L < 4) return;
    const rot = s.rot, kind = R(30) < 0.5 ? 4 : 5;
    if (R(31 + side) < (s.road < 12 ? 0.75 : 0.25)) for (let f = 1; f < floors; f++) {
      const w = s.L * (0.45 + 0.5 * R(32)), out = homeAt(...s.at(s.L / 2, 1.5), h) ? 0 : 1, [x, z] = s.at(s.L / 2, 0.5 * out), y = f * fh - 0.1;
      if (!out) continue;
      box(b, x, y, z, e, w, 1.05, 1, rot, kind);
      if (!h.fix && rnd(seed + f, side + 70) < 0.45) for (let i = 0, m = 1 + Math.floor(rnd(seed + f, side + 71) * 3); i < m; i++) { // washing over the railing
        const [cx, cz] = s.at(s.L / 2 + (i - (m - 1) / 2) * 0.75 + rnd(seed + i, f + 72) * 0.2, 1.03);
        box(b, cx, y + 0.15 + rnd(seed + i, f + 74) * 0.2, cz, e, 0.5 + rnd(seed + i, f + 73) * 0.25, 0.75, 0.03, rot, 17 + Math.floor(rnd(seed + i, f + side) * 5));
      }
    }
    const n = Math.floor((s.L - 0.5) / 2.5), cw = (s.L - 0.5) / Math.max(1, n);
    for (let f = 0; f < floors; f++) for (let c = 0; c < n; c++) if (f || n > 1) { const [x, z] = s.at(0.25 + (c + 0.5) * cw, 0.2); box(b, x, f * fh + Math.min(2.48, fh - 0.4), z, e, Math.min(1.6, cw * 0.8), 0.08, 0.42, rot, 0); } // concrete sunshade
  }

  // What stands on the flat roofs: stair room, water tanks, solar heater, columns waiting for the next floor, rice, washing.
  // top: the highest roof; the lower terrace in front of a top room gets only what people spread out there.
  function terrace(h, b, sides, ring, area, e, H, R, top) {
    if (area < 20) return;
    const fix = h.fix || {};
    const s = sides.reduce((a, c) => c.L > a.L ? c : a), deep = area / s.L, put = (u, v, y, w, hh, d, kind) => { const [x, z] = s.at(s.L * u, -deep * v); if (hit(x, z, ring)) box(b, x, H + y, z, e, w, hh, d, s.rot, kind); return [x, z]; };
    if (top && area >= 28) {
      const room = R(40) < 0.7; if (room) { put(0.22, 0.3, 0, 2.9, 2.5, Math.min(3.4, deep * 0.5), R(41) < 0.4 ? 1 : 0); put(0.22, 0.3, 2.5, 3.4, 0.14, Math.min(3.9, deep * 0.6), 0); }
      if (R(42) < 0.3) { const [x, z] = s.at(s.L * 0.22, -deep * 0.3), y = H + (room ? 2.64 : 0.1); for (let i = 0; i < (R(43) < 0.4 ? 2 : 1); i++) b.drums.push(x + i * 1.3 - 0.5, y, z, e, 1.15, 1.35, 1.15, 0, R(44) < 0.75 ? 2 : 15); }
      if (R(45) < 0.12) { put(0.7, 0.5, 0.35, 1.9, 0.08, 1.3, 6); const [x, z] = s.at(s.L * 0.7, -deep * 0.5); b.drums.push(x, H, z, e, 0.12, 0.4, 0.12, 0, 3); }
      if (R(46) < 0.4) { // columns for the next floor: concrete stubs or bare rods at the corners, and along long sides
        const stub = R(65) < 0.55, sh = 0.3 + R(67) * 1.1;
        for (const c of sides) for (let u = 0.3, m = c.L > 6.5 ? 2 : 1, i = 0; i < m; i++, u = c.L / 2) {
          const [x, z] = c.at(u, -0.3);
          if (stub) box(b, x, H, z, e, 0.3, sh, 0.3, c.rot, 0);
          for (const k of [-0.1, 0.1]) box(b, x + k, H + (stub ? sh : 0.8), z + k, e, 0.035, 0.9, 0.035, 0, 16);
        }
      }
    }
    if (fix.grain ?? R(48) < 0.68) { const w = s.L * (0.45 + 0.25 * R(52)), d = deep * (0.4 + 0.25 * R(53)), two = R(54) < 0.35; for (let k = 0; k < (two ? 2 : 1); k++) put(two ? 0.38 + k * 0.32 : 0.6, 0.58, 0.03, two ? w * 0.45 : w, 0.04, d, R(49) < 0.97 ? 9 : 10); } // rice spread out to dry: most roofs in the 3D scan
    if (fix.blue ?? R(55) < 0.3) put(0.25 + 0.5 * R(56), 0.2 + 0.6 * R(57), 0.05, Math.min(3.2, s.L * 0.35), 0.03, Math.min(2.6, deep * 0.3), 15); // blue plastic sheet laid flat
    if (top && R(50) < 0.1) put(0.68, 0.7, 1.9, Math.min(4, s.L * 0.45), 0.07, Math.min(3, deep * 0.4), R(51) < 0.5 ? 15 : 3); // blue or tin sheet
    if (R(47) < 0.3) for (let i = 0; i < 4; i++) put(0.5 + i * 0.1, 0.12, 0, 0.45, 0.5, 0.45, i % 2 ? 1 : 7); // flower pots
    if (!h.fix && R(58) < (top ? 0.3 : 0.6) && s.L > 4) { // washing line between two poles
      const v = 0.75 + 0.15 * R(59), len = Math.min(5, s.L * 0.6), u0 = 0.5 - len / s.L / 2, m = Math.floor(len / 0.8);
      for (const u of [u0, 1 - u0]) put(u, v, 0, 0.05, 1.8, 0.05, 3);
      { const [x, z] = s.at(s.L * 0.5, -deep * v); if (hit(x, z, ring)) box(b, x, H + 1.78, z, e, len, 0.02, 0.02, s.rot, 3); }
      for (let i = 0; i < m; i++) if (rnd(h.id + i, 75) < 0.8) { const hh = 0.5 + rnd(h.id + i, 76) * 0.45; put(u0 + (i + 0.5) * 0.8 / s.L, v, 1.78 - hh, 0.45 + rnd(h.id + i, 77) * 0.25, hh, 0.03, 17 + Math.floor(rnd(h.id + i, 78) * 5)); }
    }
  }
  function tunnel(h, b, sides, e, R) { // plastic greenhouse
    const s = sides[0].L >= sides[1].L ? 0 : 1, A = sides[s], W = sides[(s + 1) % sides.length].L, n = 7;
    for (let i = 0; i < n; i++) { const p = k => { const a = Math.PI * k / n; return [-W / 2 + Math.cos(a) * W / 2, Math.sin(a) * Math.min(3, W * 0.45)]; }, [d0, y0] = p(i), [d1, y1] = p(i + 1), P = (u, d, y) => { const [x, z] = A.at(u, d); return [x, y, z, e]; }, a = Math.PI * (i + 0.5) / n;
      face(b, [P(0, d0, y0), P(A.L, d0, y0), P(A.L, d1, y1), P(0, d1, y1)], [A.o[0] * Math.cos(a), Math.sin(a), A.o[1] * Math.cos(a)], 2, [0, A.L, A.L, 0], A.L, 3, h.id % 65521, [205, 214, 212, 2]); }
  }

  // Walls, railings and cables follow the ground. kind as in face()
  function strip(line, kind, y0, y1, seed) {
    let along = 0;
    for (let i = 1; i < line.length; i++) { const [a, c] = [line[i - 1], line[i]], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) continue; const n = Math.ceil(L / 12), N = [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L];
      for (let s = 0; s < n; s++) { const P = (f, y) => { const x = a[0] + (c[0] - a[0]) * f, z = a[1] + (c[1] - a[1]) * f; return [x, y, z, ground(x, z)]; }, f0 = s / n, f1 = (s + 1) / n, u0 = along % 500 + L * f0, u1 = along % 500 + L * f1; face(block(a[0] + (c[0] - a[0]) * f0, a[1] + (c[1] - a[1]) * f0), [P(f0, y0), P(f1, y0), P(f1, y1), P(f0, y1)], N, kind, [u0, u1, u1, u0], L, y1, seed); }
      along += L; }
  }
  function* poles() { // power poles and their cables along the old streets
    const spots = [];
    for (const r of roads) if (r.old && !/path|footway|steps/.test(r.cls)) {
      let left = 8, last = null;
      for (let i = 1; i < r.line.length; i++) { const [a, c] = [r.line[i - 1], r.line[i]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
        while (left < L) { const at = k => [a[0] + u[0] * left - u[1] * k, a[1] + u[1] * left + u[0] * k], side = widthOf(r) / 2 + 0.1, p = [side, -side, side - 1, 1 - side].map(at).find(q => !homeNear(...q, 0.35)); left += 25;
          if (!p || spots.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 12)) { last = null; continue; }
          spots.push(p); const g = ground(...p), b = block(...p); b.drums.push(p[0], -0.5, p[1], g, 0.24, 8.3, 0.24, 0, 11); box(b, p[0], 7.2, p[1], g, 1.5, 0.09, 0.09, Math.atan2(u[0], -u[1]), 3); box(b, p[0], 6.6, p[1], g, 1.1, 0.08, 0.08, Math.atan2(u[0], -u[1]), 3);
          if (last && Math.hypot(last[0] - p[0], last[1] - p[1]) < 40) for (const [k, y] of [[-0.6, 7.3], [0, 7.3], [0.6, 7.3], [-0.4, 6.68], [0.3, 6.5]]) {
            let before; for (let j = 0; j <= 6; j++) { const f = j / 6, x = last[0] + (p[0] - last[0]) * f - u[1] * k, z = last[1] + (p[1] - last[1]) * f + u[0] * k, q = [x, y - Math.sin(f * Math.PI) * 0.7, z, ground(...last) * (1 - f) + g * f]; if (before) { const up = v => [v[0], v[1] + 0.035, v[2], v[3]]; face(b, [before, q, up(q), up(before)], [0, 1, 0], 10, [0, 1, 1, 0], 1, 1, 1); } before = q; } }
          last = p; }
        left -= L; }
      yield;
    }
  }

  // ---- Land: which patch is what ----
  const land = KHOKANA.land.map(([kind, r]) => { const ring = dec(r).map(xz), xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); return {kind, ring, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]}; });
  const water = KHOKANA.water.map(([name, inside, r]) => { const ring = dec(r).map(xz), xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); return {kind: 'water', name, inside, ring, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]}; });
  { // Two ponds known from the photos: Dey Pukhu has its own model; the fish pond is missing in OpenStreetMap, placed by eye
    const dey = water.reduce((a, w) => Math.hypot(w.box[0] - 16, w.box[1] + 28) < Math.hypot(a.box[0] - 16, a.box[1] + 28) ? w : a); dey.fancy = true; water.dey = dey;
    const a = 0.6, p = (u, v) => [-476 + u * Math.cos(a) - v * Math.sin(a), -265 + u * Math.sin(a) + v * Math.cos(a)], ring = [p(-24, -20), p(24, -20), p(24, 20), p(-24, 20)], xs = ring.map(q => q[0]), zs = ring.map(q => q[1]);
    water.fish = {kind: 'water', name: 'Fish pond', inside: 1, fancy: true, ring, turn: a, box: [Math.min(...xs) - 8, Math.min(...zs) - 8, Math.max(...xs) + 8, Math.max(...zs) + 8]}; water.push(water.fish);
  }
  const inside = fastHit(edge, 16);
  const within = (list, x, z) => list.find(l => x > l.box[0] && x < l.box[2] && z > l.box[1] && z < l.box[3] && hit(x, z, l.ring));
  const woods = land.filter(l => l.kind === 'wood').map(l => ({...l, has: fastHit(l.ring, 8)})), notFarm = land.filter(l => l.kind !== 'farm').concat(water), rivers = KHOKANA.rivers.map(([cls, r]) => ({cls, line: dec(r).map(xz)}));
  const riverDist = (x, z) => { let d = 99; for (const r of rivers) if (r.cls === 'river') for (let i = 1; i < r.line.length; i++) d = Math.min(d, toSeg(x, z, r.line[i - 1], r.line[i])); return d; };

  function tree(x, z, i, big = 1) { const s = (0.7 + rnd(i, 1) * 0.7) * big; block(x, z).trees.push(rnd(i, 2) < 0.45 ? 1 : 0, x, 0, z, ground(x, z), s, s * (0.85 + rnd(i, 3) * 0.4), s, rnd(i, 4) * 6); }
  function* plant() {
    let i = 0;
    for (const w of woods) for (let x = w.box[0]; x < w.box[2]; x += 7) { yield; for (let z = w.box[1]; z < w.box[3]; z += 7) { i++; const px = x + rnd(i, 5) * 6, pz = z + rnd(i, 6) * 6; if (w.has(px, pz) && inside(px, pz) && !homeNear(px, pz, 2) && roadDist(px, pz) > 1 && !within(water, px, pz) && riverDist(px, pz) > 14) tree(px, pz, i, 1.15); } }
    for (const t of KHOKANA.trees) { const [p] = dec(t).map(xz); if (inside(...p)) tree(...p, ++i, 1.3); }
    for (const t of KHOKANA.rows) { const l = dec(t).map(xz); for (let k = 1; k < l.length; k++) { const [a, b] = [l[k - 1], l[k]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0; d < L; d += 6) { const x = a[0] + (b[0] - a[0]) * d / L, z = a[1] + (b[1] - a[1]) * d / L; if (inside(x, z)) tree(x, z, ++i); } } }
    for (const h of homes) if (!h.gone && rnd(h.id % 9973, 9) < (h.old ? 0.1 : 0.55)) { const a = rnd(h.id % 9973, 10) * 6.28, d = h.r + 2.5 + rnd(h.id % 9973, 11) * 4, x = h.c[0] + Math.cos(a) * d, z = h.c[1] + Math.sin(a) * d; if (inside(x, z) && !homeNear(x, z, 1.8) && roadDist(x, z) > 1) tree(x, z, ++i, 0.75); }
    for (let x = -260; x < 300; x += 8) { yield; for (let z = -200; z < 230; z += 8) { i++; const px = x + rnd(i, 5) * 7, pz = z + rnd(i, 6) * 7; if (rnd(i, 7) < 0.5 && homeNear(px, pz, 22)?.old && !homeNear(px, pz, 4) && roadDist(px, pz) > 1.5 && homes.filter(h => h.old && Math.hypot(h.c[0] - px, h.c[1] - pz) < 38).length < 7) tree(px, pz, i, 1.2); } } // dark trees along the village edge
  }

  // Edges of the terraces: they follow the hill, so they are lines of equal height.
  // ground.js holds both, worked out once by tools/bake_ground.mjs; computing them here takes seconds. Pass false to compute anyway.
  const baked = use => use !== false && typeof GROUND !== 'undefined';
  function terraces(use) {
    if (baked(use)) return GROUND.terraces.map(lines => ({type: 'Feature', properties: {}, geometry: {type: 'MultiLineString', coordinates: lines.map(dec)}}));
    const S = 12, [x0, z0, x1, z1] = [0, 1].map(k => Math.min(...edge.map(p => p[k]))).concat([0, 1].map(k => Math.max(...edge.map(p => p[k])))), w = Math.ceil((x1 - x0) / S), d = Math.ceil((z1 - z0) / S), h = [], lines = new Map();
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) { let s = 0; for (const a of [-24, 0, 24]) for (const b of [-24, 0, 24]) s += ground(x0 + i * S + a, z0 + j * S + b) / 9; h.push(s); }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const x = x0 + i * S, z = z0 + j * S, v = [h[j * (w + 1) + i], h[j * (w + 1) + i + 1], h[(j + 1) * (w + 1) + i + 1], h[(j + 1) * (w + 1) + i]], P = [[x, z], [x + S, z], [x + S, z + S], [x, z + S]], lo = Math.min(...v), hi = Math.max(...v), step = hi - lo > 4 ? 2 : 0.5;
      if (!inside(x + 6, z + 6) || within(notFarm, x + 6, z + 6) || homeNear(x + 6, z + 6, 8) || riverDist(x, z) < 22) continue;
      for (let l = Math.ceil(lo / step) * step; l < hi; l += step) { const c = []; for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if (a > l !== b > l) { const f = (l - a) / (b - a), p = P[k], q = P[(k + 1) % 4]; c.push(ll(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)); } } const key = Math.round(l * 2); if (!lines.has(key)) lines.set(key, []); for (let k = 1; k < c.length; k += 2) lines.get(key).push([c[k - 1], c[k]]); }
    }
    return [...lines.values()].map(c => ({type: 'Feature', properties: {}, geometry: {type: 'MultiLineString', coordinates: c}}));
  }
  // Terraced fields: long narrow plots that share their edges. Only the pattern is invented, not where the farmland is.
  function fields(use) {
    if (baked(use)) return GROUND.fields.map(([c, ...q]) => { const r = dec(q); return {type: 'Feature', properties: {c}, geometry: {type: 'Polygon', coordinates: [[...r, r[0]]]}}; });
    const out = [], A = 0.42, ca = Math.cos(A), sa = Math.sin(A), U = 34, V = 12, at = (i, j) => { const n = i * 911 + j * 37, u = (i + (j % 2) * 0.4 + rnd(n, 1) * 0.4) * U, v = (j + rnd(n, 2) * 0.35) * V + Math.sin(i * 0.5 + j * 0.05) * 9; return [u * ca - v * sa, u * sa + v * ca]; };
    for (let i = -70; i < 70; i++) for (let j = -260; j < 160; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], x = (q[0][0] + q[2][0]) / 2, z = (q[0][1] + q[2][1]) / 2;
      if (!inside(x, z) || within(notFarm, x, z) || homeNear(x, z, 9) || riverDist(x, z) < 22) continue;
      out.push({type: 'Feature', properties: {c: Math.floor(rnd(i * 53 + j * 7, 3) * 9)}, geometry: {type: 'Polygon', coordinates: [[...q, q[0]].map(p => ll(...p))]}});
    }
    return out;
  }

  // Every step of the build, with a pause point after each home, so it can be spread over many frames.
  function* steps(extra) {
    for (const h of homes) if (!h.gone) { house(h); yield; }
    for (const [kind, r] of KHOKANA.walls) { const l = dec(r).map(xz); if (l.some(p => inside(...p))) strip(l, kind === 'wall' ? 6 : kind === 'hedge' ? 9 : 7, -0.4, kind === 'wall' ? 1.9 : 1.4, l.length * 37 % 999); }
    yield;
    for (const w of water) if (w.inside && w.ring.length < 40 && !w.fancy) { const l = [...w.ring, w.ring[0]]; for (let k = 1; k < l.length; k++) { const [a, c] = [l[k - 1], l[k]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.ceil(L / 4), rot = Math.atan2(c[1] - a[1], c[0] - a[0]); for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, x = a[0] + (c[0] - a[0]) * f, z = a[1] + (c[1] - a[1]) * f; if (roadDist(x, z) < -0.6) continue; const b = block(x, z), g = ground(x, z); box(b, x, -0.6, z, g, L / n + 0.1, 1.35, 0.4, rot, 1); box(b, x, 0.75, z, g, L / n + 0.1, 0.12, 0.55, rot, 11); } } }
    yield* poles(); yield* plant(); extra?.();
  }
  const pack = () => [...blocks.values()].map(b => ({x: b.x, z: b.z, pos: new Float32Array(b.pos), info: new Uint16Array(b.info), nrm: new Int8Array(b.nrm), col: new Uint8Array(b.col), idx: new Uint32Array(b.idx), boxes: new Float32Array(b.boxes), drums: new Float32Array(b.drums), trees: new Float32Array(b.trees)}));
  function build(extra) { for (const _ of steps(extra)); return pack(); }
  // The same build without freezing the page: works ~8 ms at a time, then lets the map draw a frame.
  function buildSlowly(done, extra) {
    const it = steps(extra), run = () => { const end = performance.now() + 8; while (performance.now() < end) if (it.next().done) return done(pack()); setTimeout(run, 0); };
    run();
  }
  return {origin: O, K, M0, dec, xz, ll, ground, edge, homes, roads, widthOf, land, water, rivers, inside, homeAt, homeNear, roadDist, build, buildSlowly, fields, terraces, block, box, strip, face};
})();
