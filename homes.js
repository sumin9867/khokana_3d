// Draws the homes built in village.js. Windows, bricks, doors and shutters are painted by the shader, so a whole
// village stays cheap. Homes rise out of the flat map near the middle of the view. How far is set in quality.js.
const homes = (() => {
  const shared = {sunDir: {value: new THREE.Vector3(0, 1, 0)}, sunCol: {value: new THREE.Color()}, amb: {value: 0.6}, night: {value: 0}, hills: {value: 1}, centre: {value: 0},
    view: {value: new THREE.Vector4()}, cut: {value: new THREE.Vector2(1e9, 1e9)}, metre: {value: 1}, hole: {value: new THREE.Vector4(0, 0, 0, 0)}}; // opening in front of the tracked person: screen x, y, radius, distance
  const riseGlsl = `
    uniform vec4 view; uniform float hills, centre; // view: middle x, z and reach in metres, then 0-1 by zoom
    float stand(float y, float ground, vec2 at) { // homes sink into their footprint towards the edge
      at = (modelMatrix * vec4(at.x, 0., at.y, 1.)).xz;
      return max(y, hills > .5 ? -99. : 0.) * view.w * (1. - smoothstep(view.z * .75, view.z, distance(at, view.xy))) + ground * hills - centre;
    }
    uniform vec2 cut; // homes, trees: drawn when the middle of their 110 m block is this near
    bool away(float blk, float r) { // blk: the 110 m block, as (column + 500) * 1000 + row + 500
      vec2 c = (vec2(floor(blk / 1000.), mod(blk, 1000.)) - 500. + .5) * 110.;
      return distance((modelMatrix * vec4(c.x, 0., c.y, 1.)).xz, view.xy) > r;
    }`;
  const lightGlsl = `
    uniform vec3 sunDir, sunCol; uniform float amb, night; uniform vec4 hole; varying float vW;
    void reveal() { // whatever stands between the camera and the person is cut away, with a dotted rim
      if (hole.z < 1. || vW > hole.w - 1.5) return;
      float d = distance(gl_FragCoord.xy, hole.xy) / hole.z;
      if (d < .75 || (d < 1. && mod(floor(gl_FragCoord.x / 2.) + floor(gl_FragCoord.y / 2.), 2.) < 1.)) discard;
    }
    vec3 shade(vec3 c, vec3 n) { return c * (vec3(amb) * mix(vec3(1.), vec3(.62, .7, 1.), night) + sunCol * max(dot(normalize(n), sunDir), 0.)); }`;

  const wallMat = new THREE.ShaderMaterial({uniforms: shared, side: THREE.DoubleSide, extensions: {derivatives: true}, vertexShader: `${riseGlsl}
    attribute vec4 spot, info, face, roof; attribute float blk; varying float vW;
    varying vec3 vN; varying vec4 vI; varying float vY, vKind; varying vec2 vXZ; varying vec4 vR;
    void main() {
      vR = roof; vN = face.xyz; vKind = face.w; vI = vec4(info.xyz / 100., info.w); vY = spot.y; vXZ = spot.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(spot.x, stand(spot.y, spot.w, spot.xz), spot.z, 1.); vW = gl_Position.w;
      if (away(blk, cut.x)) gl_Position = vec4(0., 0., 2., 1.); // outside the circle of 3D: not drawn
    }`, fragmentShader: `
    varying vec3 vN; varying vec4 vI; varying float vY, vKind; varying vec2 vXZ; varying vec4 vR;
    ${lightGlsl}
    float rnd(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float box(vec2 p, vec2 c, vec2 h, float aa) { vec2 d = abs(p - c) - h; return 1. - smoothstep(-aa, aa, max(d.x, d.y)); }
    vec3 paint(float s) {
      if (s < .34) return vec3(.72, .44, .34); if (s < .52) return vec3(.78, .52, .40); // red-orange brick, as in the photos and drone videos
      if (s < .57) return vec3(.90, .85, .74); if (s < .61) return vec3(.87, .67, .56); // cream, peach
      if (s < .66) return vec3(.89, .79, .52); if (s < .71) return vec3(.65, .76, .83); // yellow, sky blue
      if (s < .76) return vec3(.91, .90, .86); if (s < .80) return vec3(.87, .68, .70); // white, pink
      if (s < .84) return vec3(.71, .82, .73); if (s < .87) return vec3(.76, .71, .82); // mint, lilac
      if (s < .94) return vec3(.69, .67, .63); return vec3(.68, .75, .64); // grey cement, green
    }
    void main() {
      if (vKind < 3.5 || vKind > 5.5) reveal(); // never cut a bridge from under them
      float seed = floor(vI.w + .5), L = vI.y, H = vI.z, s = rnd(vec3(seed, 1., 7.));
      vec3 wall = paint(s), col, glow = vec3(0.);
      float type = floor(vR.w * 255. + .5), trad = vKind < 3.5 ? step(.5, type) * step(type, 1.5) : 0., brick = max(max(step(s, .42), trad), step(3.5, type) * step(type, 4.5));
      if (type > 3.5 && type < 4.5 && vKind < 3.5) wall = mix(vec3(.68, .41, .31), vec3(.79, .52, .40), s);
      vec3 seen = clamp(mix(vec3(dot(vR.rgb, vec3(.33))), vR.rgb, 1.25) * 1.12, 0., .95); // roof colour measured in the drone photo
      if (type > 4.5 && type < 5.5 && vKind < 3.5) { wall = vR.rgb; brick = step(vR.b + .12, vR.r) * step(vR.r, .72); }
      if (type > 5.5 && type < 6.5 && vKind < 3.5 && s >= .42) { // painted towards the street only: bare brick or grey cement on the other sides
        if (rnd(vec3(seed, 12., 1.)) < .65) { brick = 1.; wall = mix(vec3(.68, .41, .31), vec3(.79, .52, .40), rnd(vec3(seed, 12., 2.))); } else wall = vec3(.64, .63, .60);
      }
      if (trad > .5) wall = mix(mix(vec3(.56, .33, .25), vec3(.68, .43, .33), rnd(vec3(seed, 2., 5.))), vec3(.60, .50, .40), .5 * step(.75, rnd(vec3(seed, 6., 5.)))); // old sun-dried or fired brick
      if (vKind > 10.5) col = vec3(.24, .15, .10) * (.8 + .3 * step(.5, fract(vI.x / .5))); // boards and rafters under the eaves
      else if (vKind > 9.5) col = vec3(.09); // cable
      else if (vKind > 5.5) { // compound walls, railings, wire fences, hedges. info = along, length, height
        float u = vI.x, fw = fwidth(u) + fwidth(vY), near = 1. - smoothstep(.04, .2, fw), post = step(fract(u / 2.5), .05);
        if (vKind < 6.5) { // brick, or brick under plaster, with a pale coping
          float row = floor(vY / .12); bool bare = rnd(vec3(seed, 2., 6.)) < .55;
          col = bare ? mix(vec3(.60, .33, .25), vec3(.70, .58, .50), max(step(fract(u / .36 + .5 * mod(row, 2.)), .05), step(fract(vY / .12), .14)) * near * .7) : mix(vec3(.80, .77, .70), vec3(.72, .66, .58), rnd(vec3(seed, 7., 3.)));
          col *= 1. - .12 * post; if (vY > H - .12) col = vec3(.76, .73, .68);
        } else if (vKind < 8.5) { // seen through: bars or mesh near by, a faint screen further off
          bool wire = vKind > 7.5; float rail = wire ? step(H - .05, vY) : max(step(abs(vY - .25), .04), step(abs(vY - H + .2), .04));
          float bars = wire ? max(step(fract((u + vY) / .12), .12), step(fract((u - vY) / .12), .12)) : step(fract(u / .16), .2);
          float solid = max(max(rail, post), near > .5 ? bars : step(mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 3.), .5));
          if (vY > 0. && vY > H * .98 && post < .5 && !wire) discard;
          if (solid < .5 && vY > .12) discard;
          col = vY < .12 ? vec3(.66, .63, .58) : wire ? vec3(.55, .58, .58) : vec3(.20, .24, .23);
        } else col = mix(vec3(.24, .36, .17), vec3(.36, .48, .24), rnd(vec3(floor(u * 4.), floor(vY * 4.), seed)));
      } else if (vKind > 4.5) col = vec3(.72, .70, .66);
      else if (vKind > 3.5) { // bridge: asphalt with lines and kerbs, or a steel walkway. info = along, across, 1 walkway / 2 road, width x 10
        float fw = fwidth(vI.x) + .01;
        col = H < 1.5 ? vec3(.50, .52, .54) * (1. - .2 * step(.9, fract(vI.x * 1.5)) * (1. - smoothstep(.1, .5, fw))) : vec3(.50, .50, .52);
        if (H > 1.5) {
          float wide = seed / 10., edge = min(L, wide - L), aa = fwidth(L) + .01;
          col = mix(vec3(.74, .71, .66), col, smoothstep(1.2 - aa, 1.2 + aa, edge)); // footpaths
          if (wide > 8.) col = mix(col, vec3(.95), (1. - smoothstep(.08, .08 + aa, abs(L - wide * .5))) * step(fract(vI.x / 6.), .45));
        }
      } else if (vKind > 1.5 && vKind < 2.5) {
        float f = fwidth(vI.x) + fwidth(vY), near = 1. - smoothstep(.08, .4, f);
        if (type > 1.5 && type < 2.5) { // tin sheet: ribs down the slope, joints, a little rust
          col = seen * (1. + .16 * sin(vI.x * 21.) * near) * (1. - .22 * step(.96, fract(vI.x / 1.1)) * near);
          col = mix(col, vec3(.45, .28, .20), .25 * step(.82, rnd(vec3(floor(vI.x / 1.1), seed, 4.))));
        } else { // clay tiles in rows
          col = mix(type > 2.5 ? seen : mix(vec3(.60, .38, .28), vec3(.69, .46, .34), rnd(vec3(seed, 3., 3.))), vec3(.46, .41, .38), .3); // weathered grey-brown tiles
          float row = vY * 4., tile = vI.x * 3.2 + .5 * mod(floor(row), 2.);
          col *= mix(1., (.66 + .42 * smoothstep(0., .4, fract(row))) * (.86 + .16 * sin(tile * 6.283)) * (.92 + .16 * rnd(vec3(floor(tile), floor(row), seed))), near);
        }
      } else if (vKind > .5 && vKind < 1.5) {
        float fw = fwidth(vXZ.x) + fwidth(vXZ.y), near = 1. - smoothstep(.08, .5, fw);
        if (type > 1.5 && type < 2.5) col = seen * (1. + .14 * sin(vXZ.x * 21.) * near) * (1. - .2 * step(.97, fract(vXZ.x / 2.4)) * near);
        else { // concrete terrace: screed panels, weather stains
          col = rnd(vec3(seed, 5., 2.)) < .15 ? vec3(.74, .66, .62) : mix(vec3(.72, .71, .68), vec3(.82, .81, .78), rnd(vec3(seed, 5., 3.))); // pale concrete
          vec2 q = fract(vXZ / 3.); col *= 1. - .16 * max(step(q.x, .02), step(q.y, .02)) * near;
          vec2 g = vXZ * .45, i = floor(g), h = fract(g); h = h * h * (3. - 2. * h);
          col *= .88 + .2 * mix(mix(rnd(vec3(i, seed)), rnd(vec3(i + vec2(1., 0.), seed)), h.x), mix(rnd(vec3(i + vec2(0., 1.), seed)), rnd(vec3(i + 1., seed)), h.x), h.y);
        }
      } else {
        float u = vI.x, v = vY, fw = max(fwidth(u), fwidth(v)), aa = fw * .7 + .005;
        float floors = max(1., floor(H / mix(3., 2.45, trad) + .5)), fh = H / floors, f = floor(v / fh), y = v - f * fh;
        float n = vKind > 2.5 ? 0. : floor((L - .5) / mix(2.5, 2.1, trad)), cw = (L - .5) / max(n, 1.), c = clamp(floor((u - .25) / cw), 0., max(n - 1., 0.)), x = u - .25 - (c + .5) * cw;
        vec3 trim = brick > .5 ? (rnd(vec3(seed, 8., 1.)) < .6 ? vec3(.27, .16, .10) : vec3(.86, .83, .77)) : (rnd(vec3(seed, 8., 1.)) < .5 ? vec3(.95, .94, .90) : vec3(.40, .25, .17));
        vec3 avg = wall;
        if (v > H) { col = mix(wall, vec3(.8, .78, .74), .35); col = mix(col, vec3(.85), smoothstep(H + .74, H + .78, v)); avg = col; }
        else if (v < 0.) { col = avg = vec3(.55, .51, .47); }
        else {
          col = wall;
          if (brick > .5) { // brick courses, only where they are large enough to see
            float row = floor(v / .12); vec2 b = vec2(fract(u / .36 + .5 * mod(row, 2.)), fract(v / .12));
            float mortar = max(step(b.x, .05), step(b.y, .14));
            float near = 1. - smoothstep(.02, .06, fw);
            col = mix(col * mix(1., .88 + .24 * rnd(vec3(floor(u / .36 + .5 * mod(row, 2.)), row, seed)), near), vec3(.74, .67, .59), mortar * near * .6);
            if (trad < .5 && rnd(vec3(seed, 13., 1.)) < (type > 3.5 && type < 4.5 ? .4 : .75)) { // concrete frame with brick between: columns and floor beams
              float bay = (L - .5) / max(1., floor((L - .5) / 2.5)) * 2., cu = min(min(u, L - u), abs(mod(u - .25 + bay * .5, bay) - bay * .5));
              float frame = max(step(cu, .15), step(.5, floor(v / fh)) * step(fract(v / fh) * fh, .26));
              col = mix(col, vec3(.70, .68, .64) * (.92 + .1 * rnd(vec3(floor(u * 2.), floor(v * 2.), seed))), frame * step(v, H));
            }
          } else {
            col *= .97 + .05 * rnd(vec3(floor(u * 1.5), floor(v * 1.5), seed));
            float run = rnd(vec3(floor(u * 2.2), seed, 3.)), len = 1. + 4. * rnd(vec3(floor(u * 2.2), seed, 4.)); // rain streaks from the parapet
            col *= 1. - .13 * step(.62, run) * (1. - smoothstep(0., len, H + .8 - v)) * (1. - smoothstep(.03, .12, fw));
          }
          if (trad > .5) { // patches of old lime plaster, and a stone foot
            float patchy = rnd(vec3(floor(u * .9), floor(v * 1.1), seed)); col = mix(col, vec3(.80, .74, .64), .55 * step(.90, patchy) * step(.6, rnd(vec3(seed, 9., 9.))));
            col = mix(col, vec3(.55, .51, .46) * (.85 + .2 * rnd(vec3(floor(u * 1.7), floor(v * 4.), 2.))), step(v, .4));
            if (n > .5) {
              float lit = step(.45, rnd(vec3(seed, f, c + 13.))), w = min(.5, cw * .3), door = f < .5 ? step(mod(seed + c, 3.), .5) : 0.; vec2 p = vec2(x, y); vec3 wood = mix(vec3(.22, .13, .08), vec3(.36, .22, .13), rnd(vec3(seed, 5., 5.)));
              if (door > .5) { float m = box(p, vec2(0., .9), vec2(.52, .9), aa); col = mix(col, mix(wood * 1.35, vec3(.20, .33, .26), step(.8, rnd(vec3(seed, c, 4.)))) * (1. - .45 * step(abs(x), .02)) * (.85 + .15 * step(.12, fract(abs(x) * 4.))), m); }
              else {
                vec2 mid = vec2(0., f < .5 ? 1.22 : 1.32), hs = vec2(w, f < .5 ? .40 : .60); float m = box(p, mid, hs, aa), near = 1. - smoothstep(.02, .07, fw), open = step(.62, rnd(vec3(seed, c, f + 3.)));
                vec2 q = vec2(x + y, x - y) / .13; float lattice = max(step(fract(q.x), .42), step(fract(q.y), .42)); // tikijhya: wooden lattice
                vec3 pane = mix(mix(wood * .75, mix(vec3(.05), wood * 1.25, lattice), near), vec3(.07, .06, .06), open);
                col = mix(col, wood, box(p, mid, hs + vec2(.12), aa)); col = mix(col, pane, m); col = mix(col, wood * 1.2, m * box(p, mid, vec2(.04, 1.), aa)); glow += vec3(1., .66, .30) * m * lit * mix(1. - lattice * .8 * near, 1., open) * .8;
              }
              avg = mix(wall, wood, .27); glow *= 1. - smoothstep(.8, 2.5, fw) * .6;
            }
          } else col = mix(col, vec3(.78, .75, .70), box(vec2(0., y), vec2(0., .06), vec2(1., .11), aa) * step(.5, f)); // floor slab
          if (n > .5 && trad < .5) {
            float lit = step(.5, rnd(vec3(seed, f, c + 13.))), w = min(min(.62, cw * .32) * (.75 + .5 * rnd(vec3(seed, 11., 1.))), cw * .42), shop = step(.5, rnd(vec3(seed, 4., 9.))) * step(1.5, floors) * step(4., L);
            vec2 p = vec2(x, y);
            if (f < .5 && shop > .5) { // street shops: roller shutters under a signboard
              float hw = cw * .5 - .18, open = step(.45, rnd(vec3(seed, c, 21.)));
              vec3 sh = mix(vec3(.45, .55, .62), vec3(.62, .60, .56), rnd(vec3(seed, c, 2.))) * mix(1., .82 + .18 * sin(y * 45.), 1. - smoothstep(.02, .08, fw));
              vec3 inner = vec3(.20, .17, .15);
              float m = box(p, vec2(0., 1.15), vec2(hw, 1.12), aa);
              col = mix(col, mix(sh, inner, open), m); glow += vec3(1., .78, .46) * m * open * .9;
              vec3 sign = .35 + .5 * vec3(rnd(vec3(seed, c, 5.)), rnd(vec3(seed, c, 6.)), rnd(vec3(seed, c, 7.)));
              col = mix(col, sign, box(p, vec2(0., 2.5), vec2(hw + .08, .2), aa));
            } else if (f < .5 && c == floor(n * .5)) { // front door
              col = mix(col, trim, box(p, vec2(0., 1.08), vec2(.62, 1.1), aa));
              col = mix(col, vec3(.36, .21, .13) * (x > -.03 && x < .03 ? .6 : 1.), box(p, vec2(0., 1.04), vec2(.5, 1.), aa));
            } else if (f > .5 && rnd(vec3(seed, f, c + 40.)) < .1) { // a blank bay
            } else {
              float hh = mix(.5, .72, rnd(vec3(seed, 11., 2.))); vec2 mid = vec2(0., min(1.6, fh * .55)); float near = 1. - smoothstep(.02, .07, fw);
              float pick = rnd(vec3(seed, 8., 2.)); if (brick < .5) trim = pick < .3 ? vec3(.95, .94, .90) : pick < .55 ? vec3(.40, .25, .17) : pick < .7 ? vec3(.24, .42, .33) : pick < .85 ? vec3(.26, .38, .56) : vec3(.70, .72, .72);
              col = mix(col, trim, box(p, mid, vec2(w + .12, hh + .12), aa));
              float g = box(p, mid, vec2(w, hh), aa);
              vec3 glass = mix(vec3(.16, .21, .26), vec3(.46, .58, .66), clamp((y - .9) * .55 + .25 * rnd(vec3(seed, c, f)), 0., 1.));
              float cur = rnd(vec3(seed, c, f + 50.)); vec3 cloth = .35 + .5 * vec3(rnd(vec3(seed, c, f + 51.)), rnd(vec3(seed, c, f + 52.)), rnd(vec3(seed, c, f + 53.)));
              if (cur < .45) glass = mix(glass, cloth * .8, .75 * step(cur < .22 ? -x : x, w * .2)); // curtain drawn to one side
              col = mix(col, glass, g);
              float bar = max(box(p, mid, vec2(.035, hh), aa), box(p, mid + vec2(0., hh * .42), vec2(w, .03), aa));
              if (rnd(vec3(seed, 11., 3.)) < .35) bar = max(bar, step(fract(x / .13), .18) * near); // steel grille
              col = mix(col, trim * .85, bar * g); glow += vec3(1., .74, .38) * g * lit * (1. - bar);
              col = mix(col, col * .7, box(p, mid + vec2(0., -hh - .18), vec2(w + .16, .05), aa)); // sill shadow
            }
            avg = mix(wall, vec3(.34, .36, .38), .24); glow *= 1. - smoothstep(.8, 2.5, fw) * .6;
          }
          col *= mix(.78, 1., smoothstep(0., 2.5, v));
        }
        col = mix(col, avg, smoothstep(.5, 1.6, fw));
      }
      gl_FragColor = vec4(shade(col, vN) + glow * night * .85, 1.);
    }`});

  // The same homes for weak graphics chips: plain colours, and windows only close by.
  const liteMat = new THREE.ShaderMaterial({uniforms: shared, side: THREE.DoubleSide, vertexShader: `${riseGlsl}
    attribute vec4 spot, info, face, roof; attribute float blk; varying float vW; varying vec3 vC, vI; varying float vY, vKind;
    uniform vec3 sunDir, sunCol; uniform float amb, night;
    void main() {
      vKind = face.w; vY = spot.y; vI = info.xyz / 100.;
      float s = fract(info.w * .6180), type = roof.w * 255.;
      vC = s < .34 ? vec3(.70, .43, .33) : s < .52 ? vec3(.76, .50, .39) : s < .58 ? vec3(.90, .85, .74) : s < .63 ? vec3(.86, .68, .58) : s < .68 ? vec3(.89, .79, .52) : s < .74 ? vec3(.65, .76, .83) : s < .80 ? vec3(.89, .88, .84) : s < .84 ? vec3(.87, .68, .70) : s < .88 ? vec3(.71, .82, .73) : vec3(.69, .67, .63);
      if (vKind > .5 && vKind < 1.5) vC = s < .15 ? vec3(.74, .66, .62) : vec3(.77, .76, .73);
      else if (vKind > 1.5 && vKind < 2.5) vC = roof.rgb;
      else if (vKind > 9.5) vC = vec3(.2, .13, .1);
      else if (type > 5.5 && vKind < 3.5) { if (s >= .52) vC = mix(vec3(.68, .41, .31), vec3(.79, .52, .40), fract(s * 7.)); }
      else if (type > 4.5 && vKind < 3.5) vC = roof.rgb;
      else if (type > 3.5 && vKind < 3.5) vC = mix(vec3(.68, .41, .31), vec3(.79, .52, .40), s);
      else if (type > .5 && type < 1.5 && vKind < 3.5) vC = mix(vec3(.56, .33, .25), vec3(.68, .43, .33), s);
      else if (vKind > 8.5) vC = vec3(.30, .42, .20);
      else if (vKind > 5.5) vC = vec3(.68, .58, .50);
      else if (vKind > 3.5) vC = vec3(.60, .59, .58);
      vC *= vec3(amb) * mix(vec3(1.), vec3(.62, .7, 1.), night) + sunCol * max(dot(normalize(face.xyz), sunDir), 0.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(spot.x, stand(spot.y, spot.w, spot.xz), spot.z, 1.); vW = gl_Position.w;
      if (away(blk, cut.x)) gl_Position = vec4(0., 0., 2., 1.);
    }`, fragmentShader: `
    varying vec3 vC, vI; varying float vY, vKind; uniform float metre; ${lightGlsl} // metre: metres per unit of depth
    void main() {
      if (vKind < 3.5 || vKind > 5.5) reveal();
      vec3 c = vC;
      if (vKind < .5 && vY > 0. && vY < vI.z && vI.y > 2. && vW * metre < 450.) {
        float n = max(1., floor((vI.y - .5) / 2.5)), floors = max(1., floor(vI.z / 3. + .5));
        vec2 p = abs(fract(vec2((vI.x - .25) / (vI.y - .5) * n, vY / vI.z * floors)) - vec2(.5, .55));
        c = mix(c, mix(vec3(.25, .29, .33), vec3(.95, .76, .45), night), step(p.x, .22) * step(p.y, .23) * (1. - smoothstep(250., 450., vW * metre)));
      }
      gl_FragColor = vec4(c, 1.);
    }`});

  // stair rooms, balconies and water tanks, drawn as instances
  const propMat = new THREE.ShaderMaterial({uniforms: shared, side: THREE.DoubleSide, vertexShader: `${riseGlsl}
    attribute vec4 iSpot, iSize; attribute float iKind; varying float vW; varying vec3 vN, vC, vP;
    void main() {
      float c = cos(iSize.w), s = sin(iSize.w); mat2 r = mat2(c, s, -s, c);
      vec3 p = position * iSize.xyz; p.xz = r * p.xz; vN = normal; vN.xz = r * vN.xz; vP = position;
      vC = iKind < .5 ? vec3(.82, .78, .70) : iKind < 1.5 ? vec3(.66, .38, .29) : iKind < 2.5 ? vec3(.13, .14, .16) : iKind < 3.5 ? vec3(.75, .79, .82) : iKind < 4.5 ? vec3(.33, .20, .13) : iKind < 5.5 ? vec3(.86, .84, .79) : iKind < 6.5 ? vec3(.10, .16, .30) : iKind < 7.5 ? vec3(.25, .42, .17) : iKind < 8.5 ? vec3(.27, .165, .105) : iKind < 9.5 ? vec3(.80, .73, .55) : iKind < 10.5 ? vec3(.66, .13, .09) : iKind < 11.5 ? vec3(.60, .56, .50) : iKind < 12.5 ? vec3(.86, .62, .20) : iKind < 13.5 ? vec3(.72, .20, .24) : iKind < 14.5 ? vec3(.85, .88, .87) : iKind < 15.5 ? vec3(.16, .36, .62) : iKind < 16.5 ? vec3(.42, .26, .18)
        : iKind < 17.5 ? vec3(.20, .36, .70) : iKind < 18.5 ? vec3(.90, .76, .25) : iKind < 19.5 ? vec3(.90, .90, .88) : iKind < 20.5 ? vec3(.30, .58, .40) : vec3(.86, .45, .60); // washing
      if (iKind > 3.5 && iKind < 5.5) vP.z += 10.;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x + iSpot.x, stand(p.y + iSpot.y, iSpot.w, iSpot.xz), p.z + iSpot.z, 1.); vW = gl_Position.w;
    }`, fragmentShader: `
    varying vec3 vN, vC, vP; ${lightGlsl}
    void main() {
      reveal();
      vec3 c = vC;
      if (vP.z > 5.) c *= vP.y < .14 || vP.y > .92 ? 1. : .72; // balcony: slab, railing, hand rail
      gl_FragColor = vec4(shade(c, vN), 1.);
    }`});
  const modelMat = lamp => new THREE.ShaderMaterial({uniforms: shared, side: THREE.DoubleSide, vertexShader: `${riseGlsl}
    attribute vec3 tint; attribute vec4 iSpot, iSize; attribute float iKind; varying float vW; varying vec3 vN, vC; varying float vY;
    void main() {
      float c = cos(iSize.w), s = sin(iSize.w); mat2 r = mat2(c, s, -s, c);
      vec3 p = position * iSize.xyz; p.xz = r * p.xz; vN = normal; vN.xz = r * vN.xz; vC = tint; vY = position.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x + iSpot.x, stand(p.y + iSpot.y, iSpot.w, iSpot.xz), p.z + iSpot.z, 1.); vW = gl_Position.w;
      if (away(iKind, cut.y)) gl_Position = vec4(0., 0., 2., 1.); // iKind holds the tree's 110 m block
    }`, fragmentShader: `
    varying vec3 vN, vC; varying float vY; ${lightGlsl}
    void main() { reveal(); gl_FragColor = vec4(shade(vC, vN) + vec3(1., .62, .25) * night * ${lamp} * smoothstep(16., 0., vY), 1.); }`});
  const treeMat = modelMat('.0'), TREES = [0, 1].map(k => Models.merge(Models.tree(k)));
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), drum = new THREE.CylinderGeometry(0.46, 0.5, 1, 7).translate(0, 0.5, 0);

  function props(shape, data, material = propMat) {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(data, 9);
    g.index = shape.index; g.attributes.position = shape.attributes.position; g.attributes.normal = shape.attributes.normal;
    g.setAttribute('iSpot', new THREE.InterleavedBufferAttribute(b, 4, 0));
    g.setAttribute('iSize', new THREE.InterleavedBufferAttribute(b, 4, 4));
    g.setAttribute('iKind', new THREE.InterleavedBufferAttribute(b, 1, 8));
    g.instanceCount = data.length / 9;
    return new THREE.Mesh(g, material);
  }
  const buffer = (d, names) => { const out = {}; for (const [n, a, size, norm] of names) out[n] = new THREE.BufferAttribute(d[a], size, norm); return out; };
  // A mesh covers a square of `size` metres round `d`; it is drawn when that square reaches into the circle of 3D.
  const spot = (mesh, d, size = 110) => { mesh.userData.at = [d.x, d.z]; mesh.userData.half = size * 0.71; mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.x, 0, d.z), size + 120); return mesh; }; // 120: hills
  // Walls and trees are joined into squares of CELL metres: the same triangles, in a quarter of the draw calls.
  // Props keep their 110 m blocks, so where they show does not change.
  const CELL = 220, cellOf = d => Math.floor(d.x / CELL) * 1000 + Math.floor(d.z / CELL);
  const blockOf = d => (Math.round(d.x / 110 - 0.5) + 500) * 1000 + Math.round(d.z / 110 - 0.5) + 500; // the shaders hide each block as before
  function join(list, names) { // typed arrays of the same name, one after another
    const out = {};
    for (const n of names) { const total = list.reduce((s, d) => s + d[n].length, 0), a = new list[0][n].constructor(total); let o = 0; for (const d of list) { a.set(d[n], o); o += d[n].length; } out[n] = a; }
    return out;
  }

  return {
    id: 'homes', type: 'custom', renderingMode: '3d', visible: true, scene: new THREE.Scene(), camera: new THREE.Camera(), walls: [], details: [],
    onAdd(map, gl) {
      this.map = map; this.o = Village.M0; this.k = Village.K;
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl, antialias: true}); this.renderer.autoClear = false;
      Village.buildSlowly(blocks => { this.add(blocks); this.reset(); }); // a few ms per frame, so the map moves while homes are built
    },
    add(blocks) {
      const more = (shape, data, mat, d, size) => { if (!data.length) return; const m = spot(props(shape, data, mat), d, size); if (shape.attributes.color) m.geometry.setAttribute('tint', shape.attributes.color); this.scene.add(m); (mat === treeMat ? m.tree = true : 0); this.details.push(m); };
      const cells = new Map();
      for (const d of blocks) {
        more(cube, d.boxes, propMat, d); more(drum, d.drums, propMat, d);
        if (!cells.has(cellOf(d))) cells.set(cellOf(d), []); cells.get(cellOf(d)).push(d);
      }
      for (const list of cells.values()) {
        const at = {x: (Math.floor(list[0].x / CELL) + 0.5) * CELL, z: (Math.floor(list[0].z / CELL) + 0.5) * CELL}, walls = list.filter(d => d.idx.length);
        if (walls.length) {
          const d = join(walls, ['pos', 'info', 'nrm', 'col', 'idx']); let v = 0, k = 0; d.blk = new Float32Array(d.pos.length / 4);
          for (const w of walls) { for (let i = 0; i < w.idx.length; i++) d.idx[k++] += v; d.blk.fill(blockOf(w), v, v + w.pos.length / 4); v += w.pos.length / 4; } // indices count from each block's first vertex
          const g = new THREE.BufferGeometry(), a = buffer(d, [['spot', 'pos', 4], ['info', 'info', 4], ['face', 'nrm', 4], ['roof', 'col', 4, true], ['blk', 'blk', 1]]);
          for (const n in a) g.setAttribute(n, a[n]); g.setIndex(new THREE.BufferAttribute(d.idx, 1));
          const mesh = spot(new THREE.Mesh(g, wallMat), at, CELL); this.walls.push(mesh); this.scene.add(mesh);
        }
        TREES.forEach((shape, kind) => { const rows = []; for (const d of list) for (let i = 0; i < d.trees.length; i += 9) if (d.trees[i] === kind) rows.push(...d.trees.subarray(i + 1, i + 9), blockOf(d)); more(shape, new Float32Array(rows), treeMat, at, CELL); });
      }
    },
    light(color, day, arc, night) {
      shared.sunCol.value.set(color).multiplyScalar(0.2 + 0.4 * day); shared.amb.value = 0.36 + 0.26 * day; shared.night.value = night;
      shared.sunDir.value.set(80 - 160 * arc, 80, 60).normalize();
    },
    reset() { for (const m of this.walls) m.material = Quality.level.lite ? liteMat : wallMat; this.map?.triggerRepaint(); },
    // Where 3D is drawn: scene metres of the middle and the reach, and 0-1 for how far homes have risen at this zoom.
    // A circle round the middle of the view, a little larger when tilted, so that turning the map changes nothing.
    focus() {
      const c = maplibregl.MercatorCoordinate.fromLngLat(this.map.getCenter(), 0), reach = Quality.level.reach * (1 + 0.25 * Math.sin(this.map.getPitch() * Math.PI / 180));
      const up = Math.min(1, Math.max(0, (this.map.getZoom() - 14.6) / 0.6));
      return {x: (c.x - this.o.x) / this.k, z: (c.y - this.o.y) / this.k, reach, up: reach ? up * up * (3 - 2 * up) : 0};
    },
    render(gl, matrix) {
      const f = this.focus(), {details, trees} = Quality.level; if (!this.visible || !f.up) return;
      shared.hills.value = this.map.getTerrain() ? 1 : 0; shared.centre.value = this.map.transform.elevation || 0; shared.view.value.set(f.x, f.z, f.reach, f.up); shared.cut.value.set(f.reach + 78, trees + 78); shared.metre.value = 1 / (this.k * this.map.transform.worldSize);
      const show = (m, r) => { m.visible = Math.hypot(m.userData.at[0] - f.x, m.userData.at[1] - f.z) < r + m.userData.half; };
      const close = this.map.getZoom() > 16; for (const m of this.walls) show(m, f.reach); for (const m of this.details) show(m, m.tree ? trees : close ? details : -99);
      this.camera.projectionMatrix = modelMatrix(matrix, this.o, this.k);
      const hole = shared.hole.value.set(0, 0, 0, 0);
      if (me?.model.position.lengthSq() > 0) {
        const p = me.model.position, at = new THREE.Vector4(p.x, p.y + 1, p.z, 1).applyMatrix4(this.camera.projectionMatrix), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        if (at.w > 0) hole.set((at.x / at.w + 1) / 2 * w, (at.y / at.w + 1) / 2 * h, Math.min(w, h) * 0.15, at.w);
      }
      this.renderer.resetState(); this.renderer.render(this.scene, this.camera);
    }
  };
})();
// Scene metres (x east, y up, z south, from `o`) to the screen.
function modelMatrix(matrix, o, k) {
  return new THREE.Matrix4().fromArray(matrix).multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0)
    .scale(new THREE.Vector3(k, -k, k)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
}
