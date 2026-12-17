"""Turns data/osm-raw.json (OpenStreetMap) and public height tiles into data.js, the only map data the page needs.
Run: python3 tools/bake.py      Coordinates in data.js are whole numbers: 1e-7 degrees from ORIGIN."""
import json, math, os, io, urllib.request
from collections import defaultdict
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGIN = (85.29811, 27.63578)  # Rudrayani Temple
WARD = 16123071                # Lalitpur-21, the ward that is Khokana
KX, KY = 111320 * math.cos(math.radians(ORIGIN[1])), 110850.0
raw = json.load(open(ROOT + '/data/osm-raw.json'))
N = {x['id']: (x['lon'], x['lat']) for x in raw if x['type'] == 'node'}
W = {x['id']: x for x in raw if x['type'] == 'way'}
R = {x['id']: x for x in raw if x['type'] == 'relation'}
pts = lambda w: [N[n] for n in w['nodes'] if n in N]
enc = lambda q: [v for x, y in q for v in (round((x - ORIGIN[0]) * 1e7), round((y - ORIGIN[1]) * 1e7))]
m = lambda p: ((p[0] - ORIGIN[0]) * KX, (p[1] - ORIGIN[1]) * KY)

def join(ways):
    segs = [W[i]['nodes'][:] for i in ways if i in W]; rings = []
    while segs:
        r = segs.pop(0); go = True
        while go and r[0] != r[-1]:
            go = False
            for s in segs:
                if s[0] == r[-1]: r += s[1:]
                elif s[-1] == r[-1]: r += s[::-1][1:]
                elif s[-1] == r[0]: r = s[:-1] + r
                elif s[0] == r[0]: r = s[::-1][:-1] + r
                else: continue
                segs.remove(s); go = True; break
        rings.append([N[n] for n in r if n in N])
    return rings
def inside(p, r):
    c = False; j = len(r) - 1
    for i in range(len(r)):
        (a, b), (x, y) = r[i], r[j]
        if (b > p[1]) != (y > p[1]) and p[0] < (x - a) * (p[1] - b) / (y - b) + a: c = not c
        j = i
    return c
def centre(q): return (sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q))
def area(q):
    q = [m(p) for p in q]; return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1]))) / 2

edge = max(join([x['ref'] for x in R[WARD]['members'] if x['type'] == 'way' and x['role'] == 'outer']), key=len)

# Buildings: ring, floors (0 = unknown), kind, old town or not
homes, flat = [], []
for w in W.values():
    t = w.get('tags', {})
    if 'building' not in t or len(w['nodes']) < 4: continue
    q = pts(w); q = q[:-1] if q[0] == q[-1] else q
    if len(q) < 3 or area(q) < 3: continue
    c = centre(q)
    if not inside(c, edge): flat.append(enc(q)); continue
    try: lv = int(float(t.get('building:levels', 0)))
    except ValueError: lv = 0
    b = t['building']; k = {'greenhouse': 'g', 'farm_auxiliary': 'f', 'shed': 'f', 'school': 's', 'temple': 't', 'church': 'c'}.get(b, 'h')
    homes.append({'id': w['id'], 'q': q, 'c': m(c), 'lv': lv, 'k': k, 'roof': t.get('roof:shape', ''), 'a': area(q)})
# OpenStreetMap misses most homes of the old village, so the open footprints found in satellite pictures lead
# (tools/footprints.py). OpenStreetMap adds floors, uses, and the homes that only it knows.
def poly_hit(p, r): return inside(p, r)
def grid_pts(r, n=5):
    xs, ys = [p[0] for p in r], [p[1] for p in r]; g = [(min(xs) + (max(xs) - min(xs)) * (i + .5) / n, min(ys) + (max(ys) - min(ys)) * (k + .5) / n) for i in range(n) for k in range(n)]
    return [p for p in g if inside(p, r)] or [centre(r)]
class Near:
    def __init__(s, items): s.g = defaultdict(list); [s.g[int(h['c'][0] // 30), int(h['c'][1] // 30)].append(h) for h in items]
    def __call__(s, c): return [h for a in (-1, 0, 1) for b in (-1, 0, 1) for h in s.g.get((int(c[0] // 30) + a, int(c[1] // 30) + b), [])]
back = lambda p: (ORIGIN[0] + p[0] / KX, ORIGIN[1] + p[1] / KY)
osm = homes
for h in osm: h['r'] = [m(p) for p in h['q']]
found = []
for src, q in json.load(open(ROOT + '/data/footprints.json')):
    q = q[:-1] if q[0] == q[-1] else q
    if len(q) < 3 or area(q) < 7 or src == 'osm' or not inside(centre(q), edge): continue
    r = [m(p) for p in q]; found.append({'r': r, 'c': centre(r), 'a': area(q)})
on = Near(osm); best = (0, 0, 0)
for dx in range(-5, 6):  # the two sources are drawn from different pictures: find the shift that fits best
    for dy in range(-5, 6):
        n = 0
        for f in found[::3]:
            c = (f['c'][0] + dx, f['c'][1] + dy); n += any(inside(c, h['r']) for h in on(c))
        best = max(best, (n, dx, dy))
_, DX, DY = best; print('shift', DX, DY, 'hits', best[0], 'of', len(found) // 3)
for f in found: f['r'] = [(x + DX, y + DY) for x, y in f['r']]; f['c'] = centre(f['r'])
found.sort(key=lambda f: -f['a']); kept = []; seen = defaultdict(list)
for f in found:  # homes cut at the edge of a data tile come twice
    k = (int(f['c'][0] // 40), int(f['c'][1] // 40)); around = [o for a in (-1, 0, 1) for b in (-1, 0, 1) for o in seen[k[0] + a, k[1] + b]]
    if any(sum(inside(p, o['r']) for p in grid_pts(f['r'])) > .5 * len(grid_pts(f['r'])) for o in around): continue
    seen[k].append(f); kept.append(f)
lanes = []
for w in W.values():
    t = w.get('tags', {})
    if t.get('highway') in ('secondary', 'tertiary', 'unclassified', 'residential', 'pedestrian', 'service'):
        q = [m(p) for p in pts(w)]; lanes += [(a, b) for a, b in zip(q, q[1:]) if a != b]
lane_at = defaultdict(list)
for a, b in lanes:
    n = int(math.hypot(b[0] - a[0], b[1] - a[1]) // 8) + 1
    for k in {(int((a[0] + (b[0] - a[0]) * i / n) // 20), int((a[1] + (b[1] - a[1]) * i / n) // 20)) for i in range(n + 1)}: lane_at[k].append((a, b))
def off_road(r, half=2.5, most=3.2):  # nudge a home that stands on the street
    for _ in range(2):
        c = centre(r); near = {l for a in (-1, 0, 1) for b in (-1, 0, 1) for l in lane_at.get((int(c[0] // 20) + a, int(c[1] // 20) + b), [])}; push = (0, 0, 0)
        for a, b in near:
            L = math.hypot(b[0] - a[0], b[1] - a[1]); ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; s = (c[0] - a[0]) * -uy + (c[1] - a[1]) * ux; sg = 1 if s >= 0 else -1
            for x, y in r:
                t = (x - a[0]) * ux + (y - a[1]) * uy; d = ((x - a[0]) * -uy + (y - a[1]) * ux) * sg
                if -1 < t < L + 1 and half - d > push[0]: push = (half - d, -uy * sg, ux * sg)
        if push[0] <= 0.05: return r
        if push[0] > most: return r if abs(push[0]) < most + 1.5 else None
        r = [(x + push[1] * push[0], y + push[2] * push[0]) for x, y in r]
    return r
homes = []; taken = set()
for n, f in enumerate(kept):
    over = max(on(f['c']), key=lambda h: sum(inside(p, h['r']) for p in grid_pts(f['r'])), default=None); hit = over and sum(inside(p, over['r']) for p in grid_pts(f['r'])) / len(grid_pts(f['r'])) > .3
    homes.append({'id': 100000 + n * 7, 'r': f['r'], 'c': f['c'], 'lv': over['lv'] if hit else 0, 'k': over['k'] if hit else 'h', 'roof': over['roof'] if hit else '', 'a': f['a'], 'ref': over['id'] % 100000 if hit else 0})
kn = Near(homes)
for h in osm:
    g = grid_pts(h['r']); cover = sum(any(inside(p, o['r']) for o in kn(h['c'])) for p in g) / len(g)
    if cover < .15: homes.append({**{k: h[k] for k in ('id', 'r', 'c', 'lv', 'k', 'roof', 'a')}, 'ref': h['id'] % 100000})
kn = Near(homes)
for h in homes:
    near = sum(math.hypot(o['c'][0] - h['c'][0], o['c'][1] - h['c'][1]) < 30 for o in kn(h['c'])); h['old'] = 1 if near >= 11 and -235 < h['c'][0] < 275 and -205 < h['c'][1] < 175 else 0
def grow(r, d):  # closes the thin gaps between neighbours
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(r, r[1:] + r[:1])); sg = 1 if a > 0 else -1; o = []
    for i in range(len(r)):
        p, c, q = r[i - 1], r[i], r[(i + 1) % len(r)]; n1 = (c[1] - p[1], p[0] - c[0]); n2 = (q[1] - c[1], c[0] - q[0]); l1, l2 = math.hypot(*n1) or 1, math.hypot(*n2) or 1
        n1, n2 = (n1[0] / l1, n1[1] / l1), (n2[0] / l2, n2[1] / l2); k = max(.4, 1 + n1[0] * n2[0] + n1[1] * n2[1]); o.append((c[0] + sg * d * (n1[0] + n2[0]) / k, c[1] + sg * d * (n1[1] + n2[1]) / k))
    return o
final = []
for h in homes:
    r = h['r']
    if h['old']: r = grow(r, .35)
    r = off_road(r)
    if not r: continue
    parts = [r]
    if h['old'] and len(r) == 4 and h['k'] == 'h':  # a long block is a row of narrow homes
        L = [math.hypot(r[i][0] - r[(i + 1) % 4][0], r[i][1] - r[(i + 1) % 4][1]) for i in range(4)]; s = 0 if L[0] + L[2] >= L[1] + L[3] else 1; long = (L[s] + L[s + 2]) / 2
        if long > 9.5:
            n = max(2, round(long / 5.8)); a, b, c, d = r[s], r[(s + 1) % 4], r[(s + 2) % 4], r[(s + 3) % 4]; mid = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            parts = [[mid(a, b, i / n), mid(a, b, (i + 1) / n), mid(d, c, (i + 1) / n), mid(d, c, i / n)] for i in range(n)]
    for i, p in enumerate(parts): final.append({**h, 'id': h['id'] + i * 131, 'r': p, 'q': [back(v) for v in p], 'c': centre(p)})
print('open footprints', len(kept), '+ only in OpenStreetMap', len(homes) - len(kept)); homes = final

roads = []
for w in W.values():
    t = w.get('tags', {})
    if 'highway' not in t or t['highway'] in ('proposed', 'construction'): continue
    q = pts(w); mid = m(q[len(q) // 2]); core = sum(1 for h in homes if h['old'] and math.hypot(h['c'][0] - mid[0], h['c'][1] - mid[1]) < 45) >= 5
    roads.append([t['highway'], 1 if core else 0, 1 if t.get('bridge') == 'yes' else 0, t.get('name:en') or t.get('name') or '', enc(q)])

land, water, rivers, walls, trees, rows = [], [], [], [], [], []
def add_land(t, q):
    k = {'farmland': 'farm', 'meadow': 'grass', 'grass': 'grass', 'forest': 'wood', 'residential': 'town', 'farmyard': 'farm', 'cemetery': 'grass', 'religious': 'grass'}.get(t.get('landuse')) or \
        {'wood': 'wood', 'scrub': 'wood', 'sand': 'sand', 'shingle': 'sand'}.get(t.get('natural')) or {'park': 'grass', 'pitch': 'grass', 'common': 'grass'}.get(t.get('leisure'))
    if t.get('natural') == 'water' or t.get('waterway') == 'riverbank': water.append([t.get('name:en') or t.get('name') or '', 1 if inside(centre(q), edge) else 0, enc(q)])
    elif k: land.append([k, enc(q)])
for w in W.values():
    t = w.get('tags', {}); q = pts(w)
    if len(q) < 2: continue
    if w['nodes'][0] == w['nodes'][-1] and len(q) > 3 and 'building' not in t: add_land(t, q)
    if t.get('waterway') in ('river', 'stream', 'drain') : rivers.append([t['waterway'], enc(q)])
    if t.get('barrier') in ('wall', 'fence', 'hedge'): walls.append([t['barrier'], enc(q)])
    if t.get('natural') == 'tree_row': rows.append(enc(q))
for r in R.values():
    t = r.get('tags', {})
    if t.get('type') == 'multipolygon' and 'building' not in t:
        for q in join([x['ref'] for x in r['members'] if x['type'] == 'way' and x['role'] != 'inner']):
            if len(q) > 3: add_land(t, q)

named = []
for x in raw:
    t = x.get('tags', {}); n = t.get('name:en') or t.get('name')
    if x['type'] == 'node' and t.get('natural') == 'tree': trees.append(enc([(x['lon'], x['lat'])]))
    if not n or 'highway' in t or 'boundary' in t or x['type'] == 'relation' or 'waterway' in t or 'place' in t: continue
    q = [(x['lon'], x['lat'])] if x['type'] == 'node' else pts(x)
    if not q: continue
    c = centre(q[:-1] if len(q) > 1 and q[0] == q[-1] else q)
    if inside(c, edge):
        kind = t.get('amenity') or t.get('shop') and 'shop' or t.get('tourism') or t.get('historic') or t.get('leisure') or t.get('office') and 'office' or 'place'
        if kind != 'atm' and not any(o[0] == n and abs(o[3] - enc([c])[0]) < 5000 for o in named): named.append([n, t.get('name', ''), kind, *enc([c])])

# Height of the ground: the pixels of the same public height tiles that the map uses for its hills.
Z = 13; xs, ys = [p[0] for p in edge], [p[1] for p in edge]
px = lambda lon: (lon + 180) / 360 * 2 ** Z * 256
py = lambda lat: (0.5 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / 2 / math.pi) * 2 ** Z * 256
x0, x1, y0, y1 = int(px(min(xs))) - 6, int(px(max(xs))) + 6, int(py(max(ys))) - 6, int(py(min(ys))) + 6
tiles = {}
def height(x, y):
    k = (x // 256, y // 256)
    if k not in tiles:
        u = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png'
        tiles[k] = Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=40).read())).convert('RGB')
    r, g, b = tiles[k].getpixel((x % 256, y % 256)); return r * 256 + g + b / 256 - 32768
grid = [round(height(x, y) * 10) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]

out = {'origin': ORIGIN, 'edge': enc(edge), 'homes': [[h['id'], h['lv'], h['k'], h['old'], h['roof'][:1], enc(h['q']), h['ref']] for h in homes], 'flat': flat, 'roads': roads, 'land': land, 'water': water,
       'rivers': rivers, 'walls': walls, 'trees': trees, 'rows': rows, 'named': named, 'dem': {'z': Z, 'x': x0, 'y': y0, 'w': x1 - x0 + 1, 'h': y1 - y0 + 1, 'v': grid}}
with open(ROOT + '/data.js', 'w') as f:
    f.write('// Khokana (Lalitpur-21). Made by tools/bake.py. Map data © OpenStreetMap contributors, ODbL. Homes also from Google Open Buildings and Microsoft footprints, joined by VIDA, ODbL. Heights: Mapzen/AWS terrain tiles.\nconst KHOKANA = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('homes', len(homes), 'old', sum(h['old'] for h in homes), 'kinds', {k: sum(h['k'] == k for h in homes) for k in 'hgfstc'}, 'neighbours', len(flat), 'roads', len(roads), 'land', len(land), 'water', len(water), 'named', len(named))
print('heights', min(grid) / 10, max(grid) / 10, 'bytes', os.path.getsize(ROOT + '/data.js'))
im = Image.new('RGB', (1200, 1200), 'white')
from PIL import ImageDraw
d = ImageDraw.Draw(im); f = lambda p: (m(p)[0] * 1.3 + 480, 600 - m(p)[1] * 1.3)
for h in homes: d.polygon([f(p) for p in h['q']], fill='#b5523a' if h['old'] else '#999')
im.save('/tmp/claude-1000/s/338478146819/scratchpad/old.png') if os.path.isdir('/tmp/claude-1000/s/338478146819/scratchpad') else None
