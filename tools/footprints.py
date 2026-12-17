"""Reads open building outlines (Google Open Buildings, Microsoft and OpenStreetMap, joined by VIDA; ODbL) around Khokana
out of the country file on source.coop, fetching only the few pieces that are needed. Writes data/footprints.json."""
import gzip, json, math, os, struct, urllib.request
URL = 'https://data.source.coop/vida/google-microsoft-osm-open-buildings/pmtiles/by_country/country_iso=NPL/NPL.pmtiles'
BOX = (85.2815, 27.6305, 85.3058, 27.6560)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def get(a, n):
    r = urllib.request.Request(URL, headers={'Range': f'bytes={a}-{a+n-1}', 'User-Agent': 'map-check'}); return urllib.request.urlopen(r, timeout=40).read()
def var(b, i):
    s = v = 0
    while True:
        c = b[i]; i += 1; v |= (c & 127) << s; s += 7
        if c < 128: return v, i
h = get(0, 127); f = struct.unpack('<11Q', h[8:96]); root, meta, leaf, data = (f[0], f[1]), f[2:4], f[4:6], f[6:8]; zmax = h[101]; print('zoom', h[100], zmax)
def directory(b):
    b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b; n, i = var(b, 0); cols = []
    for k in range(4):
        c = []
        for _ in range(n): v, i = var(b, i); c.append(v)
        cols.append(c)
    ids = []; t = 0
    for v in cols[0]: t += v; ids.append(t)
    off = []
    for k, v in enumerate(cols[3]): off.append(off[-1] + cols[2][k-1] if v == 0 and k else v - 1)
    return list(zip(ids, cols[1], cols[2], off))
def tile_id(z, x, y):
    a = (4 ** z - 1) // 3; n = 2 ** z; d = 0; s = n // 2
    while s:
        rx = 1 if x & s else 0; ry = 1 if y & s else 0; d += s * s * ((3 * rx) ^ ry)
        if ry == 0:
            if rx: x, y = s - 1 - (x & (s - 1)), s - 1 - (y & (s - 1))
            else: x, y = x & (s - 1), y & (s - 1)
            x, y = y, x
        s //= 2
    return a + d
def tile(z, x, y):
    t = tile_id(z, x, y); d = directory(get(*root))
    for _ in range(4):
        e = None
        for r in d:
            if r[0] <= t: e = r
            else: break
        if not e: return None
        if e[1] == 0: d = directory(get(leaf[0] + e[3], e[2])); continue
        return get(data[0] + e[3], e[2]) if t < e[0] + e[1] else None
def fields(b):
    i = 0
    while i < len(b):
        k, i = var(b, i); w = k & 7
        if w == 0: v, i = var(b, i)
        elif w == 2: n, i = var(b, i); v = b[i:i+n]; i += n
        else: n = 4 if w == 5 else 8; v = b[i:i+n]; i += n
        yield k >> 3, v
def ints(b):
    i = 0; o = []
    while i < len(b): v, i = var(b, i); o.append(v)
    return o
out = {}; Z = zmax; n = 2 ** Z
X = lambda lon: (lon + 180) / 360 * n
Y = lambda lat: (0.5 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / 2 / math.pi) * n
for x in range(int(X(BOX[0])), int(X(BOX[2])) + 1):
    for y in range(int(Y(BOX[3])), int(Y(BOX[1])) + 1):
        b = tile(Z, x, y)
        if not b: print('none', x, y); continue
        b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
        for k, layer in fields(b):
            L = list(fields(layer)); ext = next((v for k, v in L if k == 5), 4096); keys = [v.decode() for k, v in L if k == 3]; vals = [next(iter(fields(v)), (0, b''))for k, v in L if k == 4]
            for k2, ft in L:
                if k2 != 2: continue
                F = dict(fields(ft)); tg = ints(F.get(2, b'')); p = {keys[tg[i]]: vals[tg[i+1]] for i in range(0, len(tg), 2)}
                g = ints(F.get(4, b'')); i = cx = cy = 0; ring = []
                while i < len(g):
                    c = g[i]; i += 1
                    if c & 7 == 7: continue
                    if c & 7 == 1 and ring: break
                    for _ in range(c >> 3): cx += (g[i] >> 1) ^ -(g[i] & 1); cy += (g[i+1] >> 1) ^ -(g[i+1] & 1); i += 2; ring.append((cx, cy))
                if len(ring) < 3: continue
                ll = [((x + a / ext) / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + c / ext) / n))))) for a, c in ring]
                s = p.get('bf_source', (0, b''))[1]; s = s.decode() if isinstance(s, bytes) else str(s)
                m = (sum(q[0] for q in ll) / len(ll), sum(q[1] for q in ll) / len(ll))
                if BOX[0] < m[0] < BOX[2] and BOX[1] < m[1] < BOX[3]: out[round(m[0], 5), round(m[1], 5)] = [s, [[round(v, 7) for v in q] for q in ll]]
from collections import Counter
print(len(out), Counter(v[0] for v in out.values()), 'old village', sum(abs(m[0] - 85.2985) < .0022 and abs(m[1] - 27.6359) < .0012 for m in out), keys)
json.dump(list(out.values()), open(ROOT + '/data/footprints.json', 'w'))
