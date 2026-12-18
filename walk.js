// Walk through Khokana yourself: a person steered with the arrow keys or W A S D (Shift runs), or with the round pad
// on a touch screen. Same figure and camera as GPS walking in track.js. Homes, temples, ponds and the ward's edge stop you.
const Walk = (() => {
  const WALK = 1.4, RUN = 3.4; // metres per second
  const MOVE = {ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0]};
  const keys = new Set(), pad = {x: 0, y: 0, down: false};
  let on = false, raf = 0, last = 0, solid = null;

  // ---- What you cannot walk through ----
  const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const ponds = Village.water.map(w => ({box: w.box, ring: w.ring}));
  const C = 0.5, cell = (x, z) => Math.floor(x / C) * 100000 + Math.floor(z / C);
  function buildSolid() { // temples and the other hand-made models: every part between knee and head height, seen from above
    solid = new Set();
    const mark = (x, z) => solid.add(cell(x, z));
    for (const o of models.landmarks) {
      const mesh = o.children[0], t = mesh.rotation.y, c = Math.cos(t), s = Math.sin(t), p = mesh.geometry.attributes.position.array;
      const at = k => [p[k] * c + p[k + 2] * s + o.spot[0], p[k + 1], -p[k] * s + p[k + 2] * c + o.spot[1]];
      for (let k = 0; k < p.length; k += 9) {
        const a = at(k), b = at(k + 3), d = at(k + 6);
        if (Math.max(a[1], b[1], d[1]) < 0.3 || Math.min(a[1], b[1], d[1]) > 2) continue;
        for (const [u, v] of [[a, b], [b, d], [d, a]]) { const n = Math.ceil(Math.hypot(v[0] - u[0], v[2] - u[2]) / (C / 2)) + 1; for (let i = 0; i <= n; i++) mark(u[0] + (v[0] - u[0]) * i / n, u[2] + (v[2] - u[2]) * i / n); }
        const area = (b[0] - a[0]) * (d[2] - a[2]) - (d[0] - a[0]) * (b[2] - a[2]); if (Math.abs(area) < 1e-6) continue; // a wall seen edge-on: its edges are enough
        for (let x = Math.min(a[0], b[0], d[0]); x <= Math.max(a[0], b[0], d[0]); x += C) for (let z = Math.min(a[2], b[2], d[2]); z <= Math.max(a[2], b[2], d[2]); z += C) {
          const w1 = ((b[0] - x) * (d[2] - z) - (d[0] - x) * (b[2] - z)) / area, w2 = ((d[0] - x) * (a[2] - z) - (a[0] - x) * (d[2] - z)) / area;
          if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1) mark(x, z);
        }
      }
    }
  }
  // Keep the avatar on mapped streets and footpaths. A generous margin allows
  // walking along the edge of a road without making the controls feel sticky.
  const onRoad = (x, z) => Village.roadDist(x, z) <= 7;
  const free = (x, z) => Village.inside(x, z) && onRoad(x, z) && !Village.homeNear(x, z, 0.25) && !solid.has(cell(x, z)) &&
    !ponds.some(w => x > w.box[0] && x < w.box[2] && z > w.box[1] && z < w.box[3] && inRing(x, z, w.ring));

  // ---- Moving ----
  function input() {
    let x = pad.x, y = pad.y;
    for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
    const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y];
  }
  function tick(now) {
    raf = 0; if (!on || !me) return;
    const dt = Math.min((now - last) / 1000, 0.5); last = now; // real time, so slow phones walk as fast as quick ones
    const [ix, iy] = input(), amount = Math.hypot(ix, iy);
    let moved = 0;
    if (amount > 0.05) {
      if (!me.follow) { me.zoom = clamp(map.getZoom(), 16, 22); follow(true); } // walking again brings the camera back behind the person, at the zoom you chose
      const dir = Math.atan2(ix, iy) + me.view, run = keys.has('ShiftLeft') || keys.has('ShiftRight') || (pad.down && amount > 0.92);
      const dist = (run ? RUN : WALK) * Math.min(1, amount) * dt, n = Math.ceil(dist / 0.3), [x, z] = Village.xz([me.lng, me.lat]), dx = Math.sin(dir) * dist / n, dz = -Math.cos(dir) * dist / n;
      let nx = x, nz = z;
      for (let i = 0; i < n; i++) { // in short steps, so a slow frame cannot jump through a wall
        if (free(nx + dx, nz + dz)) { nx += dx; nz += dz; } else if (free(nx + dx, nz)) nx += dx; else if (free(nx, nz + dz)) nz += dz; else break; // slide along walls
      }
      moved = Math.hypot(nx - x, nz - z);
      if (moved) [me.lng, me.lat] = Village.ll(nx, nz);
      me.aim = dir;
    }
    me.speed = moved / dt;
    me.heading += (turn(me.heading, me.aim) - me.heading) * Math.min(1, dt * 10);
    // Mouse-look owns the camera while pointer lock is active. Otherwise the
    // view gently follows the walking direction, which is friendlier on touch.
    if (!me.look) me.view += (turn(me.view, me.heading) - me.view) * Math.min(1, dt * 1.6);
    me.step = moved ? me.step + Math.min(me.speed, 4) * dt * 3 : 0;
    me.model.legs?.forEach((l, i) => { l.rotation.x = Math.sin(me.step + i * Math.PI) * 0.5; });
    if (me.follow && !touching) map.jumpTo({center: [me.lng, me.lat], bearing: me.view * 180 / Math.PI, pitch: Math.min(60, Quality.level.pitch), zoom: me.zoom});
    else map.triggerRepaint();
    // keep going while keys are held or the camera is still swinging round; otherwise rest
    if (amount > 0.05 || Math.abs(turn(me.view, me.heading) - me.view) > 0.002 || Math.abs(turn(me.heading, me.aim) - me.heading) > 0.002) wake();
  }
  function wake() { if (on && !raf) { if (!last || performance.now() - last > 200) last = performance.now(); raf = requestAnimationFrame(tick); } }

  // ---- Starting and stopping ----
  function start() {
    if (on || !ready) return;
    stopTracking(); // GPS person off
    if (!solid) buildSolid();
    let at = map.getCenter().toArray();
    if (!Village.inside(...Village.xz(at))) at = START.center;
    const road = nearestRoad(at, 80, 'walk', null); if (road) at = road.slice(0, 2);
    let [x, z] = Village.xz(at);
    for (let r = 0.5; !free(x, z) && r < 40; r += 0.5) for (let a = 0; a < 6.28; a += 0.4) if (free(x + Math.cos(a) * r, z + Math.sin(a) * r)) { x += Math.cos(a) * r; z += Math.sin(a) * r; break; }
    const facing = map.getBearing() * Math.PI / 180;
    me = {lng: 0, lat: 0, heading: facing, view: facing, aim: facing, follow: true, speed: 0, step: 0, slow: 0, manual: true};
    [me.lng, me.lat] = Village.ll(x, z);
    setKind('walk');
    on = true; map.keyboard.disable(); // the arrow keys walk now, instead of moving the map
    $('#walk').setAttribute('aria-pressed', true); $('#pad').hidden = false; $('#card').hidden = true;
    toast(matchMedia('(pointer: coarse)').matches ? 'Drag the round pad to walk' : 'Click the map for mouse-look · W A S D to walk · Shift to run', 5000);
    wake();
  }
  function stop() {
    if (!on) return;
    on = false; keys.clear(); resetPad(); stopTracking(); map.keyboard.enable();
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    $('#walk').setAttribute('aria-pressed', false); $('#pad').hidden = true;
  }
  $('#walk').onclick = () => on ? stop() : start();

  // First-person mouse-look. Pointer lock is requested only after a click, as
  // required by browsers. Escape releases it without leaving Walk mode.
  const canvas = map.getCanvas();
  canvas.addEventListener('click', () => {
    if (on && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
  });
  document.addEventListener('pointerlockchange', () => {
    if (on && document.pointerLockElement !== canvas && me) me.look = false;
  });
  document.addEventListener('mousemove', e => {
    if (!on || document.pointerLockElement !== canvas || !me) return;
    me.look = true;
    me.view = turn(me.view, me.view - e.movementX * 0.0028);
    me.heading = me.view;
    me.aim = me.view;
    wake();
  });

  // ---- Keys ----
  addEventListener('keydown', e => {
    if (!on || e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVE[e.code] || e.code.startsWith('Shift')) { keys.add(e.code); if (MOVE[e.code]) e.preventDefault(); wake(); }
  });
  addEventListener('keyup', e => { keys.delete(e.code); });
  addEventListener('blur', () => keys.clear());

  // ---- The round pad ----
  const padEl = $('#pad'), stick = $('#stick');
  function resetPad() { pad.x = pad.y = 0; pad.down = false; stick.style.transform = ''; }
  function aim(e) {
    const r = padEl.getBoundingClientRect(), R = r.width / 2 - 14, dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, l = Math.hypot(dx, dy), k = l > R ? R / l : 1;
    stick.style.transform = `translate(${dx * k}px, ${dy * k}px)`; pad.x = dx * k / R; pad.y = -dy * k / R; wake();
  }
  padEl.addEventListener('pointerdown', e => { e.preventDefault(); padEl.setPointerCapture(e.pointerId); pad.down = true; aim(e); });
  padEl.addEventListener('pointermove', e => { if (pad.down) aim(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) padEl.addEventListener(ev, resetPad);

  return {start, stop, wake, free, get on() { return on; }};
})();
