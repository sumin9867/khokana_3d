// Khokana in 3D. All map data is local (data.js); only hill heights, letters and the weather come from the web.
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const PLACES = Landmarks.PLACES, byId = id => PLACES.find(p => p.id === id);
const START = {center: PLACES[0].at, zoom: 18.4, pitch: 60, bearing: -150};
const metres = (m, min = 0) => ['interpolate', ['exponential', 2], ['zoom'], 10, ['max', min, ['/', m, 67.7]], 14, ['max', min, ['/', m, 4.23]], 22, ['*', m, 60.5]];
const round = {'line-cap': 'round', 'line-join': 'round'};
const text = (size, extra = {}) => ({'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': size, 'text-max-width': 8, ...extra});

// ---- Local map data as layers ----
const feature = (type, coordinates, properties = {}) => ({type: 'Feature', properties, geometry: {type, coordinates}});
const geo = features => ({type: 'geojson', data: {type: 'FeatureCollection', features}, tolerance: 0.2, maxzoom: 17});
const ringOf = list => [list.map(p => Village.ll(...p))], lineOf = list => list.map(p => Village.ll(...p));
const edgeLL = [...Village.edge, Village.edge[0]].map(p => Village.ll(...p));
const FOOT = ['path', 'footway', 'steps', 'cycleway'], shown = new Set(PLACES.map(p => p.name));
const same = (o, p) => (o.name + ' ' + o.ne).toLowerCase().split(/[\s,()]+/).some(w => w.length > 4 && (p.name + ' ' + p.ne).toLowerCase().includes(w)) && Math.hypot((o.at[0] - p.at[0]) * 98620, (o.at[1] - p.at[1]) * 110850) < 80;
const other = KHOKANA.named.map(([name, ne, kind, x, y]) => ({name, ne: ne === name ? '' : ne, kind, at: [KHOKANA.origin[0] + x / 1e7, KHOKANA.origin[1] + y / 1e7]})).filter(o => !PLACES.some(p => p.at && same(o, p))) // one name per place: ours stands on the model
  .filter(o => !PLACES.some(p => Math.hypot(...Village.xz(p.at).map((v, i) => v - Village.xz(o.at)[i])) < 14) && !['place', 'atm'].includes(o.kind));
const src = (id, type, source, rest = {}) => ({id, type, source, ...rest});
const is = (k, ...v) => ['in', ['get', k], ['literal', v]];
const style = {
  version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', transition: {duration: 0},
  sources: {
    dem: {type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 13},
    land: geo(Village.land.map(l => feature('Polygon', ringOf([...l.ring, l.ring[0]]), {kind: l.kind}))),
    fields: geo(Village.fields()), terraces: geo(Village.terraces()),
    water: geo(Village.water.map(w => feature('Polygon', ringOf([...w.ring, w.ring[0]])))),
    rivers: geo(Village.rivers.map(r => feature('LineString', lineOf(r.line), {w: r.cls === 'river' ? 24 : r.cls === 'stream' ? 4 : 1.5}))),
    roads: geo(Village.roads.map(r => feature('LineString', lineOf(r.line), {cls: r.cls, w: Village.widthOf(r), old: r.old, name: r.name, foot: FOOT.includes(r.cls)}))),
    homes: geo(Village.homes.filter(h => !h.gone).map(h => feature('Polygon', ringOf([...h.ring, h.ring[0]]), {old: h.old, n: h.id % 5}))),
    near: geo(KHOKANA.flat.map(r => { const q = Village.dec(r); return feature('Polygon', [[...q, q[0]]]); })),
    square: geo(Village.homes.filter(h => h.old).map(h => feature('Polygon', ringOf(Array.from({length: 13}, (_, i) => [h.c[0] + Math.cos(i * Math.PI / 6) * (h.r + 6), h.c[1] + Math.sin(i * Math.PI / 6) * (h.r + 6)]))))),
    outside: geo([feature('Polygon', [[[84, 27], [87, 27], [87, 28.5], [84, 28.5], [84, 27]], edgeLL])]), edge: geo([feature('LineString', edgeLL)]),
    places: geo(PLACES.map((p, i) => feature('Point', p.at, {id: p.id, name: p.name, icon: p.sign, big: i}))),
    other: geo(other.map((o, i) => feature('Point', o.at, {i, name: o.name})))
  },
  layers: [
    {id: 'bg', type: 'background'}, src('land', 'fill', 'land'), src('fields', 'fill', 'fields', {paint: {'fill-antialias': false}}),
    src('terraces', 'line', 'terraces', {minzoom: 14, layout: round, paint: {'line-width': metres(0.55, 0.4), 'line-opacity': 0.6}}),
    src('wood', 'fill', 'land', {filter: is('kind', 'wood')}), src('earth', 'fill', 'square', {paint: {'fill-antialias': false}}),
    src('river', 'line', 'rivers', {layout: round, paint: {'line-width': metres(['get', 'w'], 1)}}), src('water', 'fill', 'water'),
    src('casing', 'line', 'roads', {filter: ['!', ['get', 'foot']], layout: round, paint: {'line-width': metres(['+', ['get', 'w'], 0.7], 0.8)}}),
    src('path', 'line', 'roads', {filter: ['get', 'foot'], minzoom: 14, layout: round, paint: {'line-width': metres(['get', 'w'], 0.5)}}),
    src('road', 'line', 'roads', {filter: ['!', ['get', 'foot']], layout: round, paint: {'line-width': metres(['get', 'w'], 0.6)}}),
    src('brick', 'line', 'roads', {filter: ['all', ['==', ['get', 'old'], 1], ['!', is('cls', 'track', 'service', 'path')]], minzoom: 15.5, paint: {'line-width': metres(['get', 'w']), 'line-pattern': 'brick'}}),
    src('near', 'fill', 'near'), src('building', 'fill', 'homes'), src('outside', 'fill', 'outside'),
    src('edge', 'line', 'edge', {layout: round, paint: {'line-color': '#c4402f', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.5, 17, 3.5], 'line-dasharray': [2, 1.6]}}),
    src('road-name', 'symbol', 'roads', {minzoom: 16, filter: ['!=', ['get', 'name'], ''], layout: {...text(11), 'symbol-placement': 'line'}}),
    src('other-name', 'symbol', 'other', {minzoom: 16.6, layout: text(11, {'text-optional': true})}),
    src('place-icon', 'symbol', 'places', {minzoom: 13, layout: {'icon-image': ['get', 'icon'], 'icon-size': 0.85, 'icon-anchor': 'bottom', 'icon-offset': [0, -6], 'symbol-sort-key': ['get', 'big'], ...text(12.5, {'text-anchor': 'top', 'text-offset': [0, -0.2]}), 'text-optional': true}})
  ]
};

// ---- Day, golden hour and night ----
const PALETTE = { // [day, sunrise/sunset, night]
  ground:  ['#b9c08a', '#c3ac7c', '#1c2530'], farm: ['#7fa650', '#9c9c52', '#17291f'], grass: ['#93b566', '#a9a663', '#1a2d22'], wood: ['#4f7a3d', '#667244', '#12221a'], town: ['#cfc1a0', '#d3b48b', '#2a2c38'], sand: ['#d6c79f', '#dcb98a', '#33343c'],
  f0: ['#6f9f42', '#8c9448', '#162a1d'], f1: ['#79a849', '#96994c', '#182d1f'], f2: ['#659639', '#858d42', '#14271b'], f3: ['#86b152', '#a2a253', '#1b3022'], f4: ['#9dbb58', '#b3aa58', '#213224'],
  bund:    ['#47702c', '#656a33', '#0e1c14'], earth: ['#b0a394', '#b99c82', '#29262c'], water: ['#6f9d8c', '#b09a80', '#16303e'], road: ['#cbc3b3', '#d3b796', '#45444e'], casing: ['#a09684', '#ab8a66', '#22232c'], path: ['#cdb98f', '#cfa97c', '#3a3840'],
  near:    ['#c9bda6', '#cbae8e', '#2c2f3c'], home: ['#b07a60', '#b5744f', '#463840'], home2: ['#c9bba2', '#cfae88', '#474a5c'], outside: ['#efe6d2', '#eecfa8', '#10131f'],
  sky: ['#79b4d8', '#6f7fae', '#0e1430'], horizon: ['#e6eee8', '#ffb789', '#2c355a'], ink: ['#4a382b', '#4a2f26', '#f5e8d0'], halo: ['#fff8ea', '#ffe6cb', '#1b2038'], sun: ['#fff4dc', '#ffb070', '#b9c0e0']
};
// The rice fields through the year, as in the drone photos: flooded for planting, green, and ripe.
const SEASONS = {green: {}, planting: {f0: ['#cdb692', '#cfae80', '#2b2c30'], f1: ['#c2ad8e', '#c8a67c', '#292a2f'], f2: ['#d6c09c', '#d8b78a', '#303036'], f3: ['#b4a78f', '#bb9d7c', '#26292e'], f4: ['#8db35a', '#a3a159', '#1c3023'], farm: ['#c4b08e', '#c6a67c', '#282a2e'], bund: ['#5d7a3c', '#73753f', '#16241a']},
  harvest: {f0: ['#c2a945', '#cb9f45', '#2c2a1c'], f1: ['#ccb552', '#d3a84c', '#302d1e'], f2: ['#b59f45', '#be9444', '#29271b'], f3: ['#a3a34c', '#b09849', '#26281b'], f4: ['#d8c468', '#dcb55c', '#34301f'], farm: ['#bda74c', '#c69c48', '#2a281c'], bund: ['#7c7a34', '#857137', '#1c1d13']}};
for (const k of ['f0', 'f1', 'f2', 'f3', 'f4', 'farm', 'bund']) SEASONS.green[k] = PALETTE[k];
function setSeason(name) { if (!SEASONS[name]) throw new Error('Unknown season: ' + name); Object.assign(PALETTE, SEASONS[name]); applyTime(); }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const ramp = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
let sunrise = 6.2, sunset = 18.1, pickedHour = null;
const nepalHour = () => (Date.now() / 3600000 + 5.75) % 24; // UTC+5:45, no daylight saving

function applyTime() {
  const h = pickedHour ?? nepalHour();
  const day = ramp((h - sunrise + 0.6) / 1.2) * ramp((sunset + 0.6 - h) / 1.2);
  const gold = 0.85 * ramp(1 - Math.min(Math.abs(h - sunrise), Math.abs(h - sunset)) / 1.4);
  const c = {};
  for (const k in PALETTE) {
    const [d, g, n] = PALETTE[k].map(rgb);
    c[k] = 'rgb(' + d.map((x, i) => Math.round(mix(mix(n[i], x, day), g[i], gold))).join(',') + ')';
  }
  const min = Math.floor(h * 60), hh = Math.floor(min / 60);
  $('#t').textContent = `${hh % 12 || 12}:${String(min % 60).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
  const isDay = h > sunrise && h < sunset;
  $('#sun').style.display = isDay ? '' : 'none';
  $('#moon').style.display = isDay ? 'none' : '';
  if (pickedHour === null) $('#time').value = h;
  if (!ready) return;

  const set = (id, p, val) => map.setPaintProperty(id, p, val);
  for (const [id, p, k] of [['bg', 'background-color', 'ground'], ['wood', 'fill-color', 'wood'], ['earth', 'fill-color', 'earth'], ['water', 'fill-color', 'water'], ['river', 'line-color', 'water'], ['terraces', 'line-color', 'bund'],
    ['road', 'line-color', 'road'], ['casing', 'line-color', 'casing'], ['path', 'line-color', 'path'], ['near', 'fill-color', 'near'], ['outside', 'fill-color', 'outside']]) set(id, p, c[k]);
  set('outside', 'fill-opacity', 0.55); set('brick', 'line-opacity', 0.25 + 0.75 * Math.max(day, gold));
  set('land', 'fill-color', ['match', ['get', 'kind'], 'farm', c.farm, 'grass', c.grass, 'wood', c.wood, 'town', c.town, 'sand', c.sand, c.ground]);
  set('fields', 'fill-color', ['match', ['get', 'c'], 0, c.f1, 1, c.f2, 2, c.f3, 3, c.f4, 4, c.f1, 5, c.f2, c.f0]);
  set('building', 'fill-color', ['case', ['==', ['get', 'old'], 1], c.home, c.home2]);
  for (const id of ['road-name', 'other-name', 'place-icon']) { set(id, 'text-color', c.ink); set(id, 'text-halo-color', c.halo); set(id, 'text-halo-width', 1.4); }
  map.setSky({'sky-color': c.sky, 'horizon-color': c.horizon, 'fog-color': c.horizon, 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75, 'atmosphere-blend': 0});
  const arc = clamp((h - sunrise) / (sunset - sunrise), 0, 1); // sun moves east to west
  map.setLight({anchor: 'map', color: c.sun, intensity: 0.4, position: [1.3, mix(90, 270, arc), mix(75, 35, Math.sin(arc * Math.PI))]});
  homes.light(c.sun, Math.max(day, gold * 0.8), arc, 1 - day);
  models.light(c.sun, Math.max(day, gold * 0.8), arc);
}

// ---- 3D models: landmarks and the tracked person ----
const models = {
  id: 'models', type: 'custom', renderingMode: '3d',
  scene: new THREE.Scene(), camera: new THREE.Camera(), landmarks: [], showLandmarks: true,
  origin: Village.M0,
  ambient: new THREE.AmbientLight('#ffffff', 0.65), sun: new THREE.DirectionalLight('#fff0d0', 0.7),
  onAdd(map, gl) {
    this.k = this.origin.meterInMercatorCoordinateUnits();
    this.scene.add(this.ambient, this.sun);
    for (const o of Landmarks.models()) { this.landmarks.push(o); this.scene.add(o); }
    this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl, antialias: true});
    this.renderer.autoClear = false;
  },
  light(color, day, arc) {
    this.sun.color.set(color); this.sun.intensity = mix(0.3, 0.75, day); this.ambient.intensity = mix(0.35, 0.65, day);
    this.sun.position.set(mix(80, -80, arc), 80, 60);
  },
  // Elevation comes back relative to the map centre, which is also the frame of the render matrix.
  put(o, at, up = 0) {
    const m = maplibregl.MercatorCoordinate.fromLngLat(at, 0);
    o.position.set((m.x - this.origin.x) / this.k, (map.queryTerrainElevation(at) || 0) + up, (m.y - this.origin.y) / this.k);
  },
  render(gl, matrix) {
    const f = homes.focus(), t = map.getTerrain(); let any = !!me;
    for (const o of this.landmarks) {
      const d = Math.hypot(o.spot[0] - f.x, o.spot[1] - f.z), up = f.up * Math.min(1, Math.max(0, (f.reach * 1.5 + 60 - d) / 60));
      o.visible = this.showLandmarks && up > 0.01;
      if (o.visible) { any = true; o.position.set(o.spot[0], t ? o.ground - map.transform.elevation : 0, o.spot[1]); o.scale.y = up; }
    }
    if (!any) return;
    if (me) {
      this.put(me.model, [me.lng, me.lat]);
      me.model.rotation.y = -me.heading;
      this.put(me.arrow, [me.lng, me.lat], 0.3);
      me.arrow.rotation.set(-Math.PI / 2, 0, -me.heading);
    }
    this.camera.projectionMatrix = modelMatrix(matrix, this.origin, this.k);
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
  }
};

// Our own map signs, drawn once as small images.
const DRAW = {
  pagoda: 'M16 4v4M16 8l5 4H11zM13 12h6v3h-6zM16 14l8 5H8zM11 19h10v5H11zM8 25h16',
  stupa: 'M16 4v4M14 8h4v5h-4zM8 22a8 8 0 0 1 16 0zM6 25h20',
  pond: 'M6 13q3-3 5 0t5 0 5 0 5 0M6 19q3-3 5 0t5 0 5 0 5 0',
  tap: 'M8 12h11q4 0 4 5M12 12V8M9 8h6M23 20v4',
  place: 'M8 25V13l8-6 8 6v12zM14 25v-6h4v6'
};
function signImage(name) {
  const c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true}); c.width = c.height = name === 'brick' ? 128 : 64; x.scale(2, 2);
  if (name === 'brick') { // stone slabs in staggered rows with dark joints, a kerb of long stones at each edge (as in Street View, 2024)
    const n = 128; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#8c7f72'; x.fillRect(0, 0, n, n);
    const tone = ['#b3a597', '#a99b8e', '#bcae9f', '#a1958a', '#b6a291', '#ae9d90', '#c0b3a3'], r = k => (Math.sin(k * 127.1) * 43758.5) % 1;
    for (let j = 0, y = 10; j < 9; j++) { const h = 11 + Math.floor(Math.abs(r(j + 1)) * 3), y1 = Math.min(y + h, n - 10); for (let i = 0, x0 = -Math.floor(Math.abs(r(j + 9)) * 14); x0 < n; i++) { const w = 13 + Math.floor(Math.abs(r(j * 31 + i)) * 12); x.fillStyle = tone[Math.floor(Math.abs(r(j * 17 + i * 5)) * tone.length)]; x.fillRect(x0 + 1, y + 1, w - 1.5, y1 - y - 1.5); x0 += w; } y = y1; if (y >= n - 10) break; }
    for (const y of [0, n - 9]) { x.fillStyle = '#9a8f84'; x.fillRect(0, y, n, 9); x.fillStyle = '#7d7268'; for (let i = 0; i < n; i += 32) x.fillRect(i, y, 1.5, 9); }
    return x.getImageData(0, 0, n, n);
  } else if (DRAW[name]) {
    x.fillStyle = {pagoda: '#a6422f', stupa: '#c08a1e', pond: '#3f7f96', tap: '#3f7f96'}[name] || '#5d6f7d'; x.strokeStyle = '#fff6e6'; x.lineWidth = 2;
    x.beginPath(); x.arc(16, 16, 14.8, 0, 7); x.fill(); x.stroke();
    const p = new Path2D(DRAW[name]); x.translate(3.5, 3); x.scale(0.78, 0.82); x.fillStyle = '#fff6e6'; x.lineCap = x.lineJoin = 'round'; x.fill(p); x.lineWidth = 1.5; x.stroke(p);
  } else return null;
  return x.getImageData(0, 0, 64, 64);
}

let ready = false, me = null; // me: the person being tracked, see track.js
// A phone can take the graphics away (low memory, another app). The 3D layers cannot be rebuilt in place, so the page
// starts again at the same view. The view is kept in the tab's session storage, never in the address.
const SAVED = (() => { try { const v = JSON.parse(sessionStorage.getItem('khokana3d-view')); sessionStorage.removeItem('khokana3d-view'); return v?.center?.length === 2 ? v : null; } catch { return null; } })();
const map = new maplibregl.Map({container: 'map', style, ...START, ...SAVED, hash: false, maxPitch: Quality.level.pitch, pixelRatio: Quality.ratio, fadeDuration: Quality.level.lite ? 0 : 300, minZoom: 13, maxZoom: 22.5,
  maxBounds: [[85.262, 27.612], [85.326, 27.675]], attributionControl: false});
Quality.watch(map);
// MapLibre 4.7 keeps the ground height frozen after every flyTo/easeTo, which would leave the camera
// underground when hills are toggled and off-centre when walking. Release it when a movement ends.
map.on('moveend', () => { map._elevationFreeze = false; });
map.on('webglcontextlost', () => toast('Graphics paused by the device, starting again…', 10000));
map.on('webglcontextrestored', () => {
  try { sessionStorage.setItem('khokana3d-view', JSON.stringify({center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing()})); } catch {}
  location.reload();
});
if (new URLSearchParams(location.search).get('controls') === '0') document.body.classList.add('bare'); // map only, for a picture frame on another site
map.on('styleimagemissing', e => { const img = signImage(e.id); if (img && !map.hasImage(e.id)) map.addImage(e.id, img, {pixelRatio: 2}); });
map.on('load', () => {
  ready = true;
  map.addLayer(homes, 'road-name');
  map.addLayer(models, 'road-name');
  applyLayers();
  applyTime();
});

// ---- Toast and cards ----
let toastTimer;
function toast(msg, ms = 3500) {
  $('#toast').textContent = msg; $('#toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; }, ms);
}
function item(title, sub, onClick) {
  const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small');
  b.textContent = title; s.textContent = sub; b.append(s); b.onclick = onClick; li.append(b); return li;
}
function showCard(p) {
  $('#card h2').textContent = p.name; $('#card .ne').textContent = p.ne; $('#card .note').textContent = p.note;
  $('#card').hidden = false;
}
function goTo(p) {
  follow(false);
  map.flyTo({center: p.at, zoom: p.make ? 19.2 : 18.4, pitch: Math.min(64, Quality.level.pitch), bearing: map.getBearing() + 40, duration: 4500});
  showCard(p);
}
$('#card .close').onclick = () => { $('#card').hidden = true; };
map.on('click', 'place-icon', e => goTo(byId(e.features[0].properties.id)));
map.on('click', 'other-name', e => { const o = other[e.features[0].properties.i]; showCard({name: o.name, ne: o.ne, note: o.kind.replaceAll('_', ' ')}); });
for (const id of ['place-icon', 'other-name']) { map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; }); }

// ---- Search: everything that is named inside Khokana, without using the internet ----
function closeSearch() { $('#results').hidden = true; $('#q').value = ''; $('#q').blur(); }
$('#q').oninput = () => {
  const q = $('#q').value.trim().toLowerCase(), box = $('#results'); if (!q) { box.hidden = true; return; }
  const found = [...PLACES, ...other].filter(p => (p.name + ' ' + p.ne).toLowerCase().includes(q)).slice(0, 8).map(p => item(p.name, p.ne, () => { closeSearch(); goTo({note: (p.kind || '').replaceAll('_', ' '), ...p}); }));
  if (!found.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Nothing with that name in Khokana'; found.push(li); }
  box.replaceChildren(...found); box.hidden = false;
};
$('#q').onkeydown = e => {
  if (e.key === 'Enter') $('#results button')?.click();
  if (e.key === 'Escape') closeSearch();
};
document.addEventListener('pointerdown', e => { if (!$('#search').contains(e.target)) $('#results').hidden = true; });

// ---- Panels, layers, photo, compass ----
const PANELS = {layers: '#btn-layers', timebox: '#btn-time'};
function openPanel(id) {
  for (const p in PANELS) {
    const show = p === id && $('#' + p).hidden;
    $('#' + p).hidden = !show; $(PANELS[p]).setAttribute('aria-expanded', show);
  }
}
for (const p in PANELS) $(PANELS[p]).onclick = () => openPanel(p);

const GROUPS = {buildings: ['building', 'near'], roads: ['casing', 'road', 'path', 'brick'], labels: ['road-name', 'other-name', 'place-icon']};
const isOn = n => $(`[data-layer=${n}]`).checked;
function applyLayers() {
  if (!ready) return;
  const show = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  for (const g in GROUPS) for (const id of GROUPS[g]) show(id, isOn(g));
  models.showLandmarks = isOn('landmarks');
  homes.visible = isOn('buildings');
  const hills = isOn('terrain') && Quality.level.hills; $('[data-layer=terrain]').disabled = !Quality.level.hills;
  if (!!map.getTerrain() !== hills) map.setTerrain(hills ? {source: 'dem', exaggeration: 1} : null);
  if (hills) map.terrain.meshSize = Quality.name === 'high' ? 64 : 32; // MapLibre's 128 is finer than the height data
  map.setPaintProperty('building', 'fill-antialias', !Quality.level.lite);
  map.triggerRepaint();
}
$('#layers').onchange = e => { if (e.target.name === 'quality') Quality.set(e.target.value); else if (e.target.name === 'season') setSeason(e.target.value); else applyLayers(); };

const takePhoto = () => new Promise(done => {
  map.once('render', () => { // the drawing buffer is only readable during a frame
    const src = map.getCanvas(), c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = src.width; c.height = src.height; x.drawImage(src, 0, 0);
    const s = Math.round(c.width / 90); x.font = `600 ${s}px sans-serif`; x.textAlign = 'right';
    x.lineWidth = s / 4; x.strokeStyle = '#fff8'; x.fillStyle = '#3b3027';
    for (const f of ['strokeText', 'fillText']) x[f]('© OpenStreetMap contributors', c.width - s, c.height - s);
    done(c);
  });
  map.triggerRepaint();
});
$('#btn-photo').onclick = async () => {
  const c = await takePhoto();
  c.toBlob(b => {
    if (!b) return toast('The picture could not be saved');
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'khokana-3d.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Picture saved');
  });
};
map.on('rotate', () => { $('#compass svg').style.transform = `rotate(${-map.getBearing()}deg)`; });
$('#compass svg').style.transform = `rotate(${-map.getBearing()}deg)`;
$('#compass').onclick = () => { follow(false); map.easeTo({bearing: 0}); };
$('#zin').onclick = () => zoomBy(1);
$('#zout').onclick = () => zoomBy(-1);
function zoomBy(d) { if (me?.follow) me.zoom = clamp(me.zoom + d * 0.5, 15, 22); else map.zoomTo(map.getZoom() + d); }
$('#home').onclick = () => { follow(false); map.flyTo({...START, duration: 4000}); };

// ---- Clock and weather ----
$('#time').oninput = e => { pickedHour = +e.target.value; applyTime(); };
$('#now').onclick = () => { pickedHour = null; applyTime(); };
setInterval(() => { if (pickedHour === null) applyTime(); }, 60000);
async function weather() {
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=27.636&longitude=85.298&current=temperature_2m&daily=sunrise,sunset&timezone=Asia%2FKathmandu&forecast_days=1');
    if (!r.ok) throw new Error(r.status);
    const w = await r.json(), hour = s => +s.slice(11, 13) + s.slice(14, 16) / 60;
    sunrise = hour(w.daily.sunrise[0]); sunset = hour(w.daily.sunset[0]);
    $('#temp').textContent = Math.round(w.current.temperature_2m) + '°'; $('#temp').hidden = false;
    applyTime();
  } catch (e) { console.warn('Weather unavailable', e); }
}
weather(); setInterval(weather, 15 * 60000);

applyTime();
