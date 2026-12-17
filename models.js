// Small low-poly models. Sizes in metres; x = east, y = up, z = south.
const Models = (() => {
  const mat = c => new THREE.MeshLambertMaterial({color: c, flatShading: true});
  const BRICK = mat('#a64b35'), WOOD = mat('#3f2418'), TILE = mat('#96543c'), GOLD = mat('#e3ac32'),
        STONE = mat('#b9aa95'), GLASS = mat('#1c1412'), WHITE = mat('#f4efe2'), RED = mat('#c23b2c'),
        BLUE = mat('#35507c'), SKIN = mat('#b9825b');

  function add(g, geo, m, x, y, z) {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o;
  }
  const box = (g, w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (g, top, bottom, h, m, y, sides = 20) =>
    add(g, new THREE.CylinderGeometry(top, bottom, h, sides), m, 0, y + h / 2, 0);

  function tree(kind) {
    const g = new THREE.Group(), leaf = mat(kind ? '#4c6b34' : '#5d7a3a'), dark = mat(kind ? '#3d5a2c' : '#4b6831');
    add(g, new THREE.CylinderGeometry(0.16, 0.26, 3, 5), WOOD, 0, 1.5, 0);
    for (const [x, y, z, r, m] of kind ? [[0, 4.2, 0, 1.7, dark], [0, 5.9, 0, 1.3, leaf], [0, 7.2, 0, 0.8, leaf]] : [[0, 4.4, 0, 2.1, leaf], [1.2, 3.8, 0.5, 1.4, dark], [-1, 4, -0.8, 1.5, dark]])
      add(g, new THREE.IcosahedronGeometry(r, 0), m, x, y, z);
    return g;
  }
  // One geometry with vertex colours, so hundreds of temples can be drawn as instances.
  function merge(group) {
    const pos = [], nor = [], col = []; group.updateMatrixWorld(true);
    group.traverse(o => {
      if (!o.isMesh) return;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld), c = o.material.color; g.computeVertexNormals();
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    });
    const out = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries({position: pos, normal: nor, color: col})) out.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
    return out;
  }

  // Person and car face north (-z).
  function walker() {
    const g = new THREE.Group(); g.legs = [];
    for (const x of [-0.13, 0.13]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.8, 0);
      box(hip, 0.18, 0.8, 0.2, BLUE, 0, -0.4, 0); g.add(hip); g.legs.push(hip);
    }
    box(g, 0.52, 0.62, 0.3, RED, 0, 1.1, 0);
    for (const x of [-0.32, 0.32]) box(g, 0.12, 0.55, 0.16, RED, x, 1.1, 0);
    add(g, new THREE.SphereGeometry(0.17, 10, 8), SKIN, 0, 1.58, 0);
    const topi = add(g, new THREE.CylinderGeometry(0.13, 0.18, 0.17, 10), mat('#d98c9a'), 0, 1.75, 0); topi.rotation.z = 0.12;
    g.scale.setScalar(1.5); return g;
  }
  function car() {
    const g = new THREE.Group();
    box(g, 1.7, 0.6, 3.6, RED, 0, 0.7, 0); box(g, 1.5, 0.6, 1.9, GLASS, 0, 1.25, 0.2); box(g, 1.52, 0.1, 1.9, WHITE, 0, 1.58, 0.2);
    for (const x of [-0.8, 0.8]) for (const z of [-1.1, 1.1]) {
      const w = add(g, new THREE.CylinderGeometry(0.36, 0.36, 0.25, 12), GLASS, x, 0.36, z); w.rotation.z = Math.PI / 2;
    }
    for (const x of [-0.55, 0.55]) box(g, 0.3, 0.2, 0.1, GOLD, x, 0.75, -1.8);
    g.scale.setScalar(1.25); return g;
  }
  // Arrow under the person that stays visible through buildings.
  function pointer() {
    const s = new THREE.Shape(); s.moveTo(0, 2.4); s.lineTo(1.3, -1.2); s.lineTo(0, -0.5); s.lineTo(-1.3, -1.2);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s),
      new THREE.MeshBasicMaterial({color: '#e2492f', transparent: true, opacity: 0.75, depthTest: false, side: THREE.DoubleSide}));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.2; m.renderOrder = 9; return m;
  }
  return {tree, merge, walker, car, pointer};
})();
