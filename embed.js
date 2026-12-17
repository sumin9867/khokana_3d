// Lets another app control the map: a Flutter/React Native WebView, or a web page through an <iframe>.
//   call in:   Khokana3D.send({type: 'camera', center: [lng, lat], zoom: 17, duration: 1500})
//              or, from a parent page, iframe.contentWindow.postMessage({khokana3d: {...}}, '*')
//   comes out: {type: 'ready' | 'tap' | 'markerTap' | 'camera' | 'locate' | 'follow' | 'quality' | 'photo' | 'error', ...}
const host = {
  emit(msg) {
    const text = JSON.stringify(msg);
    if (window.Khokana3DHost) window.Khokana3DHost.postMessage(text); // Flutter
    else if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
    else if (parent !== window) parent.postMessage({khokana3d: msg}, '*');
  },
  get inApp() { return !!(window.Khokana3DHost || window.ReactNativeWebView); },
  photo(canvas) { if (this.inApp) this.emit({type: 'photo', data: canvas.toDataURL('image/png')}); return this.inApp; }
};
const Khokana3D = window.Khokana3D = (() => {
  let pins = [];
  const camera = () => ({center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing()});
  const shapes = () => map.getSource('host') || (map.addSource('host', {type: 'geojson', data: {type: 'FeatureCollection', features: []}}),
    map.addLayer({id: 'host-fill', type: 'fill', source: 'host', filter: ['==', ['geometry-type'], 'Polygon'], paint: {'fill-color': ['get', 'color'], 'fill-opacity': 0.35}}, 'building'),
    map.addLayer({id: 'host-line', type: 'line', source: 'host', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': ['get', 'color'], 'line-width': ['get', 'width']}}, 'building'),
    map.getSource('host'));
  const actions = {
    controls: m => document.body.classList.toggle('bare', !m.visible),
    camera: ({type, duration = 0, ...to}) => { follow(false); duration ? map.flyTo({...to, duration}) : map.jumpTo(to); },
    hour: m => { pickedHour = m.value ?? null; applyTime(); },
    position: m => updatePosition(m), // a real GPS fix: {at: [lng, lat], heading?, speed?, accuracy?, time?, mode?: 'walk' | 'drive'}
    follow: m => follow(!!m.value),
    stopTracking: () => stopTracking(),
    layers: ({type, ...on}) => { for (const n in on) { const box = $(`[data-layer=${CSS.escape(n)}]`); if (box) box.checked = !!on[n]; } applyLayers(); },
    base: m => { const r = $(`[name=base][value=${CSS.escape(m.value)}]`); if (!r) throw new Error('Unknown base map: ' + m.value); r.checked = true; applyLayers(); }, // 'mini' | 'osm'
    quality: m => { Quality.set(m.value); const r = $(`[name=quality][value="${m.value}"]`); r.checked = true; }, // 'auto' | 'high' | 'medium' | 'low' | '2d'
    season: m => { setSeason(m.value); $(`[name=season][value="${m.value}"]`).checked = true; }, // 'green' | 'planting' | 'harvest'
    markers: m => {
      pins.forEach(p => p.remove());
      pins = m.items.map(({id, at, color = '#a6422f', label}) => {
        const box = document.createElement('div'), pin = document.createElement('div'); box.className = 'pin-box'; pin.className = 'pin'; pin.style.background = color; box.append(pin);
        if (label) { const l = document.createElement('span'); l.className = 'pin-label'; l.textContent = label; box.append(l); }
        box.onclick = e => { e.stopPropagation(); host.emit({type: 'markerTap', id}); };
        return new maplibregl.Marker({element: box, anchor: 'bottom'}).setLngLat(at).addTo(map);
      });
    },
    shapes: m => shapes().setData({type: 'FeatureCollection', features: m.items.map(({points, color = '#a6422f', width = 5, fill}) =>
      ({type: 'Feature', properties: {color, width}, geometry: fill ? {type: 'Polygon', coordinates: [points]} : {type: 'LineString', coordinates: points}}))}),
    photo: async () => host.photo(await takePhoto())
  };
  function send(msg) {
    if (!ready) return void map.once('load', () => send(msg));
    try { if (!Object.hasOwn(actions, msg.type)) throw new Error('Unknown message: ' + msg.type); actions[msg.type](msg); }
    catch (e) { host.emit({type: 'error', message: String(e)}); }
  }
  map.on('click', e => host.emit({type: 'tap', at: e.lngLat.toArray()}));
  map.on('moveend', () => { if (!me?.follow) host.emit({type: 'camera', ...camera()}); });
  map.on('load', () => host.emit({type: 'ready', ...camera()}));
  addEventListener('message', e => { if (parent !== window && e.source === parent && e.data?.khokana3d) send(e.data.khokana3d); });
  if (new URLSearchParams(location.search).get('controls') === '0') document.body.classList.add('bare');
  return {send, camera};
})();
