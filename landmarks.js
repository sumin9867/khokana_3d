// Khokana's temples and sacred places, modelled by hand after openly licensed photos (Wikimedia Commons) on their
// real positions (OpenStreetMap). Sizes in metres; a model faces +z before it is turned. Load after village.js.
const Landmarks = (() => {
  const mat = c => new THREE.MeshLambertMaterial({color: c, flatShading: true});
  const BRICK = mat('#7d2f26'), DARK = mat('#75402f'), WOOD = mat('#3a2419'), TILE = mat('#8a6250'), CLAY = mat('#a1705a'), SLATE = mat('#4f4a4c'), GOLD = mat('#e3ac32'),
        STEP = mat('#9c7362'), STONE = mat('#b9aa95'), GLASS = mat('#1c1412'), WHITE = mat('#f1ece0'), RED = mat('#a32f25'), WATER = mat('#5d8f9c');
  const add = (g, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const box = (g, w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const around = (g, n, make) => { for (let i = 0; i < n; i++) { const s = new THREE.Group(); make(s, i); s.rotation.y = i * Math.PI * 2 / n; g.add(s); } };

  // A roof of any even shape: w x d at the eaves, narrowing to `top` (0-1), a little flatter near the eaves.
  function roof(g, sides, w, d, y, h, top, m) {
    const turn = Math.PI / sides, R = 0.5 / Math.cos(turn), levels = [[1, 0.12], [0.94, 0], [0.5 + top / 2, h * 0.42], [top, h]], pos = [];
    const at = (i, [k, up]) => { const a = turn + i * turn * 2; return [Math.sin(a) * R * w * k, y + up, Math.cos(a) * R * d * k]; };
    for (let l = 0; l < levels.length - 1; l++) for (let i = 0; i < sides; i++) {
      const a = at(i, levels[l]), b = at(i + 1, levels[l]), c = at(i + 1, levels[l + 1]), e = at(i, levels[l + 1]);
      if (l) pos.push(...a, ...b, ...c, ...a, ...c, ...e); // l = 0 only lifts the eave tips, drawn as the dark edge below
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
    add(g, geo, m, 0, 0, 0);
    const slab = (k, up, t, mm) => { const c = new THREE.CylinderGeometry(R * k, R * k, t, sides); c.rotateY(turn); add(g, c, mm, 0, y + up, 0).scale.set(w, 1, d); };
    slab(0.97, -0.06, 0.2, WOOD); slab(0.93, -0.32, 0.34, RED); // carved edge, then the red cloth below it
    for (let i = 0; i < sides; i++) for (let l = 1; l < 3; l++) { // ridge tiles down the corners
      const p = new THREE.Vector3(...at(i, levels[l])), q = new THREE.Vector3(...at(i, levels[l + 1])), o = box(g, 0.22, 0.22, p.distanceTo(q), m === SLATE ? SLATE : DARK, 0, 0, 0);
      o.position.copy(p).add(q).multiplyScalar(0.5); o.lookAt(q);
    }
  }
  const finial = (g, y, s = 1, x = 0) => {
    add(g, new THREE.CylinderGeometry(0.55 * s, 0.8 * s, 0.5 * s, 8), GOLD, x, y + 0.2 * s, 0); add(g, new THREE.SphereGeometry(0.55 * s, 8, 6), GOLD, x, y + 0.9 * s, 0);
    add(g, new THREE.ConeGeometry(0.3 * s, 2.2 * s, 8), GOLD, x, y + 2.2 * s, 0);
  };
  const pane = (g, x, y, z, w = 1.1, h = 1.4) => { box(g, w + 0.6, h + 0.5, 0.24, WOOD, x, y, z); box(g, w * 0.4, h, 0.3, GLASS, x - w * 0.27, y, z); box(g, w * 0.4, h, 0.3, GLASS, x + w * 0.27, y, z); };

  // A Nepali temple. steps: [[width, depth, top]]; tiers: [{body, roof, y, h}] with sizes as [width, depth] or one number.
  function temple({steps = [], tiers, m = TILE, wall = BRICK, sides = 4, stair, porch, floors, top = 1, spires = 1, band = true}) {
    const g = new THREE.Group(), two = v => Array.isArray(v) ? v : [v, v]; let y = 0, before = -3;
    for (const [w, d, up] of steps) { // the first one reaches into sloping ground
      if (sides === 4) box(g, w, up - before, d, STEP, 0, (up + before) / 2, 0);
      else { const c = new THREE.CylinderGeometry(w * 0.5 / Math.cos(Math.PI / sides), w * 0.5 / Math.cos(Math.PI / sides), up - before, sides); c.rotateY(Math.PI / sides); add(g, c, STEP, 0, (up + before) / 2, 0); }
      before = up - 0.05; y = up;
    }
    if (stair !== undefined && steps.length) { // a flight up the middle of one side, with stone guardians
      const s = new THREE.Group(), out = steps[0][1] / 2, inn = steps.at(-1)[1] / 2, n = Math.max(3, Math.round(y / 0.45)), w = Math.min(5, steps.at(-1)[0] * 0.35);
      for (let i = 0; i < n; i++) { const far = out + 1.2 - (out + 1.2 - inn) * i / n, h = y * (i + 1) / n; box(s, w, h + 2, (out + 1.2 - inn) / n + 0.05, STONE, 0, h / 2 - 1, far - (out + 1.2 - inn) / n / 2); }
      for (const x of [-1, 1]) box(s, 0.7, 1.6, 0.7, STONE, x * (w / 2 + 0.6), y * 0.5 + 0.8, (out + inn) / 2 + 0.4);
      s.rotation.y = stair * Math.PI / 2; g.add(s);
    }
    if (steps.length === 0) y = -3;
    tiers.forEach((t, i) => {
      const [bw, bd] = two(t.body), [rw, rd] = two(t.roof), next = tiers[i + 1], R = 0.5 / Math.cos(Math.PI / sides);
      const body = new THREE.CylinderGeometry(R, R, t.y - y + 0.3, sides); body.rotateY(Math.PI / sides);
      add(g, body, wall, 0, (t.y + y) / 2, 0).scale.set(bw, 1, bd);
      around(g, sides, (s, k) => {
        const across = sides === 4 ? (k % 2 ? bd : bw) : bw * Math.tan(Math.PI / sides), z = (sides === 4 ? (k % 2 ? bw : bd) : bw) / 2, reach = ((sides === 4 ? (k % 2 ? rw : rd) : rw) / 2 - z) * 0.8;
        const ground = i === 0, H = t.y - Math.max(y, 0);
        if (ground && porch) { // open ground floor: carved posts in front of the sanctum
          const span = across + porch * 2, n = Math.max(3, Math.round(span / 2.4)); for (let j = 0; j < n; j++) box(s, 0.35, H, 0.35, WOOD, (j / (n - 1) - 0.5) * span, y + H / 2, z + porch);
          box(s, span + 0.4, 0.4, 0.4, WOOD, 0, t.y - 0.4, z + porch);
        }
        if (floors && ground) for (let f = 0; f < floors; f++) { const n = Math.max(1, Math.floor(across / 2.8)); for (let j = 0; j < n; j++) pane(s, (j - (n - 1) / 2) * 2.8, 1.8 + f * (t.y - 2) / floors, z); }
        else if (ground) { // door with a golden arch
          const w = Math.min(2.2, across * 0.4), h = Math.min(2.6, H * 0.6); box(s, w + 0.7, h + 0.4, 0.3, WOOD, 0, y + h / 2, z); box(s, w * 0.6, h, 0.36, GLASS, 0, y + h / 2, z);
          const arch = add(s, new THREE.CylinderGeometry(w * 0.6, w * 0.6, 0.3, 12, 1, false, -Math.PI / 2, Math.PI), GOLD, 0, y + h + 0.1, z + 0.1); arch.rotation.x = -Math.PI / 2;
          if (across > 6) for (const x of [-1, 1]) pane(s, x * across * 0.34, y + h * 0.6, z, 0.9, 1.3);
        } else { const w = across * 0.7, h = Math.min(1.3, H * 0.35); box(s, w + 0.4, h + 0.4, 0.24, WOOD, 0, t.y - 1.6 - h / 2 + 0.3, z); for (let j = 0; j < 3; j++) box(s, w * 0.24, h, 0.32, GLASS, (j - 1) * w * 0.32, t.y - 1.6 - h / 2 + 0.3, z); }
        box(s, across + 0.2, 0.25, 0.2, WOOD, 0, t.y - 2, z + 0.02); if (i || band) { box(s, across + 0.12, 0.16, 0.16, WHITE, 0, t.y - 2.3 + (i ? 0.1 : 0), z + 0.04); box(s, across + 0.12, 0.12, 0.16, WHITE, 0, Math.max(y + 0.35, t.y - 2.75), z + 0.04); } // white painted bands
        const n = Math.max(2, Math.round(across / 1.7)), len = Math.hypot(reach, 1.7); // slanting struts that carry the eaves
        for (let j = 0; j <= n; j++) { const b = box(s, 0.2, len, 0.2, WOOD, (j / n - 0.5) * across, t.y - 1.05, z + reach / 2); b.rotation.x = Math.atan2(reach, 1.7); }
      });
      const nb = next ? Math.max(0.12, two(next.body)[0] / rw) : rw > rd * 1.2 || rd > rw * 1.2 ? 0.25 : 0.09;
      roof(g, sides, rw, rd, t.y, t.h, nb, m); y = t.y + t.h - 0.2;
    });
    for (let i = 0; i < spires; i++) finial(g, y, top, (i - (spires - 1) / 2) * 1.8 * top);
    return g;
  }


  // White chaitya with a gabled niche and stone lions, in front of Rudrayani
  function chaitya() {
    const g = new THREE.Group();
    box(g, 6, 2.2, 6, STONE, 0, -0.95, 0); box(g, 4, 0.75, 4, RED, 0, 0.5, 0); box(g, 4.2, 0.14, 4.2, STONE, 0, 0.92, 0);
    [[3.1, 0.35], [2.6, 0.3], [2.1, 0.3]].reduce((y, [w, h], i) => { box(g, w, h, w, i % 2 ? RED : STONE, 0, y + h / 2, 0); box(g, w + 0.16, 0.08, w + 0.16, WHITE, 0, y + h, 0); return y + h; }, 1);
    add(g, new THREE.CylinderGeometry(0.85, 0.95, 0.35, 18), WHITE, 0, 2.15, 0); add(g, new THREE.SphereGeometry(0.85, 18, 10), WHITE, 0, 2.75, 0).scale.y = 0.85;
    box(g, 0.5, 0.35, 0.5, WHITE, 0, 3.55, 0); for (let i = 0; i < 9; i++) add(g, new THREE.CylinderGeometry(0.3 - i * 0.026, 0.33 - i * 0.026, 0.1, 12), i % 2 ? GOLD : RED, 0, 3.78 + i * 0.1, 0); add(g, new THREE.ConeGeometry(0.1, 0.5, 8), GOLD, 0, 4.9, 0);
    box(g, 1.5, 1.7, 0.9, WHITE, 0, 1.8, 1.55); box(g, 0.75, 1.2, 0.1, GLASS, 0, 1.65, 2); box(g, 0.3, 0.6, 0.12, RED, 0, 1.5, 2.03);
    for (const k of [-1, 1]) { const r = box(g, 1.15, 0.16, 1.15, WHITE, k * 0.44, 2.85, 1.55); r.rotation.z = -k * 0.75; lion(g, k * 1.5, 2.7); for (const z of [-2.7, 2.7]) box(g, 0.22, 0.9, 0.22, STONE, k * 2.7, 0.45, z); }
    add(g, new THREE.CylinderGeometry(0.6, 0.7, 0.55, 8), STONE, 1.2, 0.4, 3.9); return g; // stone lotus block
  }
  const lion = (g, x, z, s = 1) => { box(g, 0.55 * s, 0.3 * s, 0.75 * s, STONE, x, 0.25 * s, z); box(g, 0.36 * s, 0.75 * s, 0.5 * s, STONE, x, 0.75 * s, z); box(g, 0.4 * s, 0.4 * s, 0.4 * s, STONE, x, 1.25 * s, z + 0.12 * s); };
  function rudrayani() { // three roofs, dark red walls, slanting struts, gilded top
    const g = temple({steps: [[9.2, 9.2, 0.35], [8.2, 8.2, 0.65]], tiers: [{body: 7.4, roof: 12.8, y: 4.1, h: 2.5}, {body: 5, roof: 8.9, y: 8.1, h: 1.75}, {body: 3.3, roof: 5.8, y: 11.6, h: 1.6}], top: 0.55, stair: 0});
    for (const k of [-1, 1]) lion(g, k * 1.7, 4.9, 0.9);
    for (const [y, half, n] of [[3.55, 6.2, 26], [7.6, 4.3, 16], [11.1, 2.75, 12]]) around(g, 4, s => { for (let i = 0; i < n; i++) box(s, 0.16, 0.22, 0.03, i % 2 ? GOLD : RED, (i / (n - 1) - 0.5) * half * 1.9, y, half); }); // little bells and cloth under the eaves
    const bell = new THREE.Group(); for (const k of [-0.6, 0.6]) box(bell, 0.2, 2.3, 0.2, STONE, k, 1.1, 0); box(bell, 1.7, 0.18, 0.4, WOOD, 0, 2.3, 0); add(bell, new THREE.CylinderGeometry(0.16, 0.36, 0.65, 12), GOLD, 0, 1.75, 0); bell.position.set(-3.9, 0, 5.6); g.add(bell);
    return g;
  }
  function shikali() { // two dark roofs, three golden tops, brass ribbon (pataka), guardians at the door
    const g = temple({steps: [[12.5, 9.5, 0.25], [10.5, 7.8, 0.5]], tiers: [{body: [7.6, 5], roof: [10.8, 8.2], y: 3.7, h: 1.9}, {body: [5.2, 2.9], roof: [7.6, 5.2], y: 6.9, h: 1.3}], m: SLATE, top: 0.42, spires: 0});
    box(g, 2.9, 0.75, 1, WHITE, 0, 8.45, 0); for (const k of [-1, 0, 1]) finial(g, 8.8, 0.45, k * 0.95);
    box(g, 0.28, 4.8, 0.05, GOLD, 0, 5.9, 4.05); for (const k of [-1, 1]) { lion(g, k * 2, 3.5, 1.1); box(g, 0.3, 3.2, 0.3, WHITE, k * 4.6, 2, 3.2); } return g;
  }
  const shrine = (w = 3, h = 2.6, m = TILE) => temple({steps: [[w + 1.6, w + 1.6, 0.35]], tiers: [{body: w, roof: w + 1.7, y: h, h: w * 0.42}], m, top: 0.35});
  function arch() { // small brick Ganesh shrine with an arched niche
    const g = new THREE.Group(); box(g, 3, 1, 3, STONE, 0, -0.3, 0); box(g, 2.2, 2.7, 1.9, RED, 0, 1.5, 0); box(g, 2.6, 0.2, 2.3, STONE, 0, 2.95, 0); box(g, 1.1, 1.2, 0.08, GLASS, 0, 1.2, 0.95);
    const c = add(g, new THREE.CylinderGeometry(0.55, 0.55, 0.08, 14), GLASS, 0, 1.8, 0.95); c.rotation.x = Math.PI / 2; box(g, 0.5, 0.8, 0.12, GOLD, 0, 1.15, 0.96); box(g, 0.7, 0.8, 0.7, RED, 0, 0.5, 2.2); return g;
  }
  function hiti() { // stone water tap: paved basin, low walls, carved spout
    const g = new THREE.Group(); box(g, 3.6, 1.1, 3, STONE, 0, -0.45, 0); box(g, 3.6, 1.9, 0.4, BRICK, 0, 0.9, -1.5); box(g, 3.8, 0.14, 0.6, STONE, 0, 1.9, -1.5); for (const k of [-1, 1]) box(g, 0.35, 0.75, 3, BRICK, k * 1.7, 0.4, 0);
    box(g, 0.22, 0.24, 0.8, GOLD, 0, 1.05, -1); box(g, 0.09, 0.9, 0.09, WATER, 0, 0.5, -0.65); box(g, 1.9, 0.06, 1.3, WATER, 0, 0.13, -0.4); box(g, 0.7, 0.9, 0.16, STONE, 0, 1.35, -1.28); return g;
  }
  function pati() { // open resting place (falcha) with carved posts
    const g = new THREE.Group(); box(g, 7.4, 1.6, 4.4, STONE, 0, -0.25, 0); box(g, 7, 2.7, 0.35, RED, 0, 1.9, -1.9);
    for (let i = 0; i < 5; i++) box(g, 0.22, 2.4, 0.22, WOOD, (i / 4 - 0.5) * 6.6, 1.75, 1.8); box(g, 7, 0.28, 0.3, WOOD, 0, 2.95, 1.8); roof(g, 4, 8.6, 5.8, 3.1, 1.7, 0.35, TILE); return g;
  }
  const at = (id, name, ne, note, spot, turn, make, sign, clear = 0) => ({id, name, ne, note, at: spot, turn, make, sign, clear});
  const D = (x, z) => Village.ll(x, z);
  const PLACES = [
    at('rudrayani', 'Rudrayani Temple', 'श्री रुद्रयाणी मन्दिर', 'Three-roofed temple of the village goddess, in the middle of Khokana.', D(1.4, 0.2), 1.08, rudrayani, 'pagoda', 5),
    at('shikali', 'Shikali Temple', 'शिकाली मन्दिर', 'Two-roofed temple on the open meadow above the Bagmati, home of the Shikali Jatra.', [85.28540, 27.64339], 1.25, shikali, 'pagoda', 7),
    at('deypukhu', 'Dey Pukhu', 'द्य: पुखु', 'Old brick-walled pond beside the temple.', [85.298273, 27.636033], 0, null, 'pond'),
    at('khadga', 'Khadga Bhawani', 'श्री खड्ग भवानी', 'Small roadside shrine west of the main square.', [85.2978, 27.635955], Math.PI + 0.5, () => shrine(2.6, 2.6), 'pagoda', 2.5),
    at('karya', 'Karya Binayak Temple', 'कार्य विनायक मन्दिर', 'Ganesh temple in the wood between Khokana and Bungamati.', [85.302273, 27.631899], 0, () => shrine(4.2, 3.4, SLATE), 'pagoda', 4),
    at('museum', 'Khokana Museum', 'खोकना संग्रहालय', 'Village museum in a row of old homes.', [85.298678, 27.635606], 0, null, 'place'),
    at('vihar', 'Jitapur Gandhakuti Vihar', 'जितापुर गन्धकुटी विहार', 'Buddhist monastery in the old village.', [85.299475, 27.635437], 0, null, 'stupa'),
    at('khaapukhu', 'Khaa Pukhu', 'खा पुखु', 'Pond in the east of the old village.', [85.300558, 27.63626], 0, null, 'pond'),
    at('palpukhu', 'Pal Pukhu', 'पाल पुखु', 'Pond at the eastern edge of the old village.', [85.300342, 27.635692], 0, null, 'pond'),
    at('lachhi', 'Lachhi Hiti', 'लाछी हिटी', 'Stone water tap by the main square.', [85.29817, 27.63591], 0.5, hiti, 'tap', 1.5),
    at('kalanani', 'Kalanani Hiti', 'कलननी हिटी', 'Stone water tap among the eastern lanes.', [85.299864, 27.635941], 0.5, hiti, 'tap', 1.5),
    at('tarpa', 'Tarpa Pukhu Hiti', 'तर्पा पुखु हिटी', 'Stone water tap on the western side of the village.', [85.293705, 27.636509], 0.2, hiti, 'tap', 1.5),
    at('school', 'Shree Rudrayani Secondary School', 'श्री रुद्रायणी माध्यमिक विद्यालय', 'The village school.', [85.29566, 27.635647], 0, null, 'place'),
    at('buspark', 'Khokana Bus Park', 'खोकना बस पार्क', 'Buses towards Patan start here.', null, 0, null, 'place')
  ];
  const bus = KHOKANA.named.find(n => n[0] === 'Khokana Bus Park'); PLACES.find(p => p.id === 'buspark').at = [KHOKANA.origin[0] + bus[3] / 1e7, KHOKANA.origin[1] + bus[4] / 1e7];
  const EXTRAS = [ // seen in the photos around the temple; the exact spot of the last one is a guess
    {at: D(1.4 + 0.88 * 10.5, 0.2 + 0.47 * 10.5), turn: 1.08, make: chaitya}, {at: [85.28556, 27.64318], turn: 0.6, make: arch}
  ];
  // Homes known from the photos, by OpenStreetMap number: the row houses on the main street and the red house opposite the temple.
  const KNOWN = {96136: {trad: true, floors: 1, roof: true}, 46637: {trad: true, floors: 1, roof: true}, 13617: {trad: true, floors: 3}, 13662: {trad: true, floors: 3}, 13915: {trad: true, floors: 3}, 50126: {trad: true, floors: 2, roof: true}, 50127: {trad: true, floors: 2, roof: true}, 50128: {trad: true, floors: 2, roof: true}, 26988: {trad: true, floors: 2, roof: true}, 31446: {trad: true, floors: 3}, 50111: {trad: true, floors: 3}};
  for (const h of Village.homes) {
    const k = KNOWN[h.ref]; if (k) h.fix = k;
    for (const p of PLACES) if (p.clear) { const [x, z] = Village.xz(p.at); if (Math.hypot(x - h.c[0], z - h.c[1]) < p.clear || p.clear > 2 && Village.homeAt(x, z) === h) h.gone = true; }
  }
  const models = () => [...PLACES.filter(p => p.make), ...EXTRAS].map(p => { const inner = p.make(), geo = Models.merge(inner), mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide})), g = new THREE.Group(); mesh.rotation.y = p.turn; g.add(mesh); g.at = p.at; g.spot = Village.xz(p.at); g.ground = Village.ground(...g.spot); return g; });
  return {PLACES, models};
})();
