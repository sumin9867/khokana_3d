// How much is drawn. Detailed 3D homes stand only near the middle of the view; everything further away is a
// flat map. A level is chosen for the device, and lowered by itself when the map cannot keep up.
//   reach: metres of 3D around the view, details: metres with carved windows, balconies, tanks and straw,
//   trees: metres with trees, ratio: pixels per point, pitch: largest tilt, lite: simple walls for weak graphics chips
const Quality = (() => {
  const LEVELS = {
    high: {reach: 1100, details: 280, trees: 800, ratio: 2, pitch: 80, hills: true, lite: false},
    medium: {reach: 650, details: 150, trees: 400, ratio: 1.5, pitch: 72, hills: true, lite: false},
    low: {reach: 380, details: 0, trees: 120, ratio: 1.25, pitch: 60, hills: false, lite: true},
    '2d': {reach: 0, details: 0, trees: 0, ratio: 1.25, pitch: 60, hills: false, lite: true}
  };
  const names = Object.keys(LEVELS), SLOW = {high: 50, medium: 60, low: 110}; // ms per frame that is too slow
  const wanted = new URLSearchParams(location.search).get('quality');
  const guess = () => {
    const memory = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4; // GB; iPhones do not tell
    if (memory <= 2 || cores <= 2 || !window.WebGL2RenderingContext) return 'low';
    return memory >= 8 && cores >= 8 ? 'high' : 'medium';
  };
  let choice = LEVELS[wanted] ? wanted : 'auto', name = choice === 'auto' ? guess() : choice, map;

  function use(next) {
    if (next === name) return;
    name = next; apply();
  }
  function apply() {
    map.setPixelRatio(ratio()); map.setMaxPitch(LEVELS[name].pitch);
    homes.reset(); applyLayers();
    host.emit({type: 'quality', value: name});
  }
  const ratio = () => Math.min(window.devicePixelRatio || 1, LEVELS[name].ratio);

  // Times the frames drawn back to back while the map moves. The middle one of 30 decides, so a few slow ones
  // while homes load do not count.
  let last = 0, times = [];
  function frame() {
    const now = performance.now(), ms = now - last; last = now;
    if (choice !== 'auto' || document.hidden || ms > 1200) { times = []; return; }
    if (!map.isMoving() && !me?.running) return;
    times.push(ms);
    if (times.length < 30) return;
    const middle = times.sort((a, b) => a - b)[15]; times = [];
    if (middle > SLOW[name]) setTimeout(() => use(names[names.indexOf(name) + 1]));
  }
  return {
    get level() { return LEVELS[name]; }, get name() { return name; }, get choice() { return choice; }, get ratio() { return ratio(); },
    watch(m) { map = m; map.on('render', frame); },
    /** 'auto', 'high', 'medium', 'low' or '2d'. */
    set(value) {
      if (value !== 'auto' && !LEVELS[value]) throw new Error('Unknown quality: ' + value);
      choice = value; times = []; use(value === 'auto' ? guess() : value);
    }
  };
})();
