// Shows a person moving in the real world. Each GPS position glides the figure from where it is to where
// the person now is; it walks or drives depending on their real speed. Nothing moves by itself.
const KINDS = {
  walk:  {make: Models.walker, zoom: 20.6, pitch: 48, arrow: 0.8},
  drive: {make: Models.car, zoom: 19.4, pitch: 58, arrow: 1.8}
};
const M_LAT = 111320, mLng = lat => M_LAT * Math.cos(lat * Math.PI / 180);
const gap = (a, b) => Math.hypot((b[0] - a[0]) * mLng(a[1]), (b[1] - a[1]) * M_LAT); // metres
const inArea = at => Village.inside(...Village.xz(at)) || gap(at, START.center) < 3000;

function setKind(kind) {
  if (me.kind === kind) return;
  if (me.model) models.scene.remove(me.model, me.arrow);
  Object.assign(me, {kind, model: KINDS[kind].make(), arrow: Models.pointer(), zoom: KINDS[kind].zoom});
  me.arrow.scale.setScalar(KINDS[kind].arrow);
  models.scene.add(me.model, me.arrow);
}

const roadsLL = Village.roads.map(r => [r.line.map(p => Village.ll(...p)), FOOT.includes(r.cls) ? 'path' : r.cls]);
// Closest point on a mapped street, as [lng, lat, direction], within `max` metres. GPS wanders, so prefer
// streets that run the way the person is heading.
function nearestRoad(at, max, kind, heading) {
  const kx = mLng(at[1]); let best = max, found = null;
  for (const [l, type] of roadsLL) {
    if (kind === 'drive' && (type === 'path' || type === 'track')) continue;
    for (let i = 1; i < l.length; i++) {
      const ax = (l[i - 1][0] - at[0]) * kx, ay = (l[i - 1][1] - at[1]) * M_LAT, bx = (l[i][0] - at[0]) * kx, by = (l[i][1] - at[1]) * M_LAT;
      const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      if (!len) continue;
      const t = clamp(-(ax * dx + ay * dy) / len, 0, 1), x = ax + t * dx, y = ay + t * dy; let dir = Math.atan2(dx, dy);
      const along = heading === null ? 1 : Math.cos(dir - heading), d = Math.hypot(x, y) + (1 - Math.abs(along)) * 12;
      if (d < best) { if (along < 0) dir += Math.PI; best = d; found = [at[0] + x / kx, at[1] + y / M_LAT, dir]; }
    }
  }
  return found;
}
const inBuilding = at => !!Village.homeAt(...Village.xz(at));

/** A new real position. at: [lng, lat]; heading: degrees from north; speed: m/s; accuracy: metres; time: when it was measured, in ms; mode: 'walk' | 'drive' to override. */
function updatePosition({at, heading, speed, accuracy, time, mode}) {
  if (!ready) return void map.once('load', () => updatePosition({at, heading, speed, accuracy, time, mode}));
  if (!Array.isArray(at) || !at.every(Number.isFinite)) throw new Error('position needs at: [lng, lat]');
  if (me?.manual) Walk.stop(); // a real position ends walking by hand
  if (!inArea(at)) { stopTracking(); return toast('You are too far from Khokana to show on this map'); }
  // Judge speed by when positions were measured: a busy phone can deliver several at once.
  const now = performance.now(), stamp = Number.isFinite(time) ? time : Date.now(), first = !me;
  if (first) me = {lng: at[0], lat: at[1], raw: at, stamp, heading: 0, view: map.getBearing() * Math.PI / 180, follow: true, speed: 0, step: 0, slow: 0};
  const since = first ? 1 : Math.max(0.2, (stamp - me.stamp) / 1000), moved = gap(me.raw, at);
  // Reported speed can be zero or far too low while moving, so also measure the distance covered in the last
  // 5 s. Ignore the few metres a standing phone seems to wander, and single jumps: driving needs 3 fast steps.
  me.trail = [...(me.trail || []).filter(p => stamp - p.t < 5500 && p.t < stamp), {at, t: stamp}];
  const old = me.trail[0], span = (stamp - old.t) / 1000, went = gap(old.at, at);
  const quick = me.trail.filter((p, i, all) => i && gap(all[i - 1].at, p.at) / (p.t - all[i - 1].t) * 1000 > 2.5).length;
  const covered = span > 2.5 && went > Math.max(4, Math.min(accuracy || 0, 15)) ? Math.min(quick < 3 ? 2 : 60, went / span) : 0;
  const pace = Math.max(speed > 0 ? speed : 0, covered);

  // Car above 4 m/s. Back to walking only after 10 s at walking pace, so a stop in traffic stays a car.
  me.slow = pace > 0.4 && pace < 2.2 ? me.slow + since : pace >= 2.2 ? 0 : me.slow;
  setKind(KINDS[mode] ? mode : pace > 4 ? 'drive' : !me.kind || me.slow > 10 ? 'walk' : me.kind);

  let dir = moved > 1.5 && pace > 0.4 && !first ? Math.atan2((at[0] - me.raw[0]) * mLng(at[1]), (at[1] - me.raw[1]) * M_LAT)
    : Number.isFinite(heading) && heading >= 0 ? heading * Math.PI / 180 : null;
  let to = at;
  const facing = dir ?? (first ? null : me.aim); // a stopped car stays on its own street
  const road = me.kind === 'drive' ? nearestRoad(at, 25, 'drive', facing) : inBuilding(at) ? nearestRoad(at, 25, 'walk', facing) : null;
  if (road) { to = road.slice(0, 2); if (me.kind === 'drive' && pace > 1 && moved > 1.5) dir = road[2]; }

  const far = gap([me.lng, me.lat], to), jump = first || far > 300;
  if (jump) [me.lng, me.lat] = to;
  Object.assign(me, {raw: at, stamp, from: [me.lng, me.lat], to, start: now, time: jump ? 1 : clamp(since * 1.1, 0.3, 4) * 1000});
  me.speed = jump ? 0 : gap(me.from, to) / (me.time / 1000);
  me.aim = dir ?? me.heading; if (first) me.heading = me.view = me.aim;
  drawAccuracy(at, accuracy);
  if (first) { follow(true); }
  if (!me.running) { me.running = true; me.last = now; requestAnimationFrame(glide); }
}
function drawAccuracy(at, r) {
  const ring = Number.isFinite(r) && r > 3 && r < 500 ? Array.from({length: 49}, (_, i) => [at[0] + Math.cos(i * Math.PI / 24) * r / mLng(at[1]), at[1] + Math.sin(i * Math.PI / 24) * r / M_LAT]) : null;
  const data = {type: 'FeatureCollection', features: ring ? [{type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates: [ring]}}] : []};
  if (map.getSource('accuracy')) map.getSource('accuracy').setData(data);
  else { map.addSource('accuracy', {type: 'geojson', data}); map.addLayer({id: 'accuracy', type: 'fill', source: 'accuracy', paint: {'fill-color': '#e2492f', 'fill-opacity': 0.14}}, 'building'); }
}

const turn = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)); // b, reached from a the short way round
let touching = false;
function glide(now) {
  if (!me) return;
  const dt = Math.min((now - me.last) / 1000, 0.1), t = clamp((now - me.start) / me.time, 0, 1); me.last = now;
  me.lng = mix(me.from[0], me.to[0], t); me.lat = mix(me.from[1], me.to[1], t);
  me.heading += (turn(me.heading, me.aim) - me.heading) * Math.min(1, dt * 6);
  me.view += (turn(me.view, me.heading) - me.view) * Math.min(1, dt * 2.5);
  const moving = t < 1 && me.speed > 0.2;
  if (me.model.legs) {
    me.step = moving ? me.step + Math.min(me.speed, 4) * dt * 3 : 0;
    me.model.legs.forEach((l, i) => { l.rotation.x = Math.sin(me.step + i * Math.PI) * 0.5; });
  }
  if (me.follow && !touching) map.jumpTo({center: [me.lng, me.lat], bearing: me.view * 180 / Math.PI, pitch: KINDS[me.kind].pitch, zoom: me.zoom});
  else map.triggerRepaint();
  // rest until the next position, to save battery
  if (t < 1 || Math.abs(turn(me.view, me.aim) - me.view) > 0.01) requestAnimationFrame(glide); else me.running = false;
}
function follow(on) {
  if (!me) return;
  me.follow = on; $('#locate').setAttribute('aria-pressed', on && !me.manual);
  if (on && me.manual) { map.stop(); Walk.wake(); }
  else if (on) { map.stop(); $('#card').hidden = true; if (!me.running) { me.running = true; me.last = performance.now(); requestAnimationFrame(glide); } }
}
function stopTracking() {
  if (watch !== null) { navigator.geolocation.clearWatch(watch); watch = null; }
  if (!me) return;
  models.scene.remove(me.model, me.arrow); map.getSource('accuracy')?.setData({type: 'FeatureCollection', features: []});
  me = null; $('#locate').setAttribute('aria-pressed', false); map.triggerRepaint();
}

// Dragging the map looks around without losing the person; the locate button goes back to them.
let press = null;
const area = map.getCanvasContainer();
area.addEventListener('pointerdown', e => { touching = true; press = [e.clientX, e.clientY]; }, true);
addEventListener('pointermove', e => { if (press && me?.follow && Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 8) follow(false); }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { touching = false; press = null; if (me?.follow) follow(true); }, true);
area.addEventListener('wheel', () => follow(false), {capture: true, passive: true});

let watch = null;
$('#locate').onclick = () => {
  if (me?.manual) Walk.stop(); // GPS instead of walking by hand
  else if (me) return follow(!me.follow);
  if (!navigator.geolocation) return toast('This browser cannot share your position');
  if (watch !== null) return;
  toast('Finding your position…');
  watch = navigator.geolocation.watchPosition(
    ({coords: c, timestamp}) => updatePosition({time: timestamp, at: [c.longitude, c.latitude], heading: c.heading, speed: c.speed, accuracy: c.accuracy}),
    e => { if (e.code === 1) stopTracking(); toast(e.code === 1 ? 'Allow location access to see yourself on the map' : 'Your position is not available right now'); },
    {enableHighAccuracy: true, maximumAge: 1000});
};
addEventListener('keydown', e => {
  if (e.target.matches('input')) return;
  if (e.key === '/') { e.preventDefault(); $('#q').focus(); }
  if (e.key === 'Escape') { openPanel(null); $('#card').hidden = true; }
});
