#!/usr/bin/env python3
"""
Builds public/roads/samarkand-<release>.bin: the drivable road network of Samarkand and its surroundings, used by
public/nearby.js to show the distance by road (as a map does) without sending the visitor's location anywhere.
Data: Overture Maps transportation theme, (c) OpenStreetMap contributors, ODbL (credited under the list).
  pip install pyarrow shapely numpy scipy
  python3 scripts/build-roads.py 2026-12-16.0 [segments.parquet]     (then update ROADS in public/nearby.js)
Format (varints; z = zigzag): 'RFR1', node count, edge count; nodes: z dlat, z dlng (1e-5 deg, from the previous node);
edges: d from, z(to - from), class | oneway << 4, length in m, inner points, their z dlat, z dlng.
"""
import math, os, sys
from collections import defaultdict
from urllib.parse import urlparse
import numpy as np, pyarrow.parquet as pq, shapely
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

REL = sys.argv[1]
BOX = (66.70, 39.45, 67.25, 39.85)
CLASS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'track']


def fetch(path):
    import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
    kw = {}
    if os.environ.get('HTTPS_PROXY'):
        u = urlparse(os.environ['HTTPS_PROXY'])
        kw['proxy_options'] = {k: v for k, v in dict(scheme='http', host=u.hostname, port=u.port, username=u.username, password=u.password).items() if v}
    if os.environ.get('SSL_CERT_FILE'):
        kw['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **kw)
    d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=transportation/type=segment/', filesystem=s3, format='parquet')
    f = pc.field
    t = d.to_table(columns=['id', 'subtype', 'class', 'geometry', 'connectors', 'access_restrictions'],
                   filter=(f('bbox', 'xmin') < BOX[2]) & (f('bbox', 'xmax') > BOX[0]) & (f('bbox', 'ymin') < BOX[3]) & (f('bbox', 'ymax') > BOX[1]))
    pq.write_table(t, path)


def metres(a, b):
    p = math.pi / 180
    x = math.sin((b[1] - a[1]) * p / 2) ** 2 + math.cos(a[1] * p) * math.cos(b[1] * p) * math.sin((b[0] - a[0]) * p / 2) ** 2
    return 12742000 * math.asin(min(1, math.sqrt(x)))


CAR = {'vehicle', 'motor_vehicle', 'car'}


def access(rules):
    """(forward, backward) for a private car."""
    fwd = back = True
    for r in rules or []:
        w = r.get('when') or {}
        if w.get('during') or w.get('vehicle') or w.get('using') or w.get('recognized') or r.get('between'):
            continue
        if w.get('mode') and not CAR & set(w['mode']):
            continue
        ok = r['access_type'] != 'denied'
        if w.get('heading') in (None, 'forward'): fwd = ok
        if w.get('heading') in (None, 'backward'): back = ok
    return fwd, back


def main():
    src = sys.argv[2] if len(sys.argv) > 2 else 'segments.parquet'
    if not os.path.exists(src): fetch(src)
    xy, edges = {}, []  # node id -> lng/lat; [from, to, class, oneway, metres, points]
    for s in pq.read_table(src).to_pylist():
        if s['subtype'] != 'road' or s['class'] not in CLASS: continue
        f, b = access(s['access_restrictions'])
        if not (f or b): continue
        line = shapely.from_wkb(s['geometry'])
        pts = list(line.coords)
        cum = [0]
        for p, q in zip(pts, pts[1:]): cum.append(cum[-1] + metres(p, q))
        total = cum[-1]
        if not total: continue
        cs = sorted(((c['at'] * total, c['connector_id']) for c in s['connectors']))
        def at(d):
            for i in range(1, len(cum)):
                if d <= cum[i] or i == len(cum) - 1:
                    k = 0 if cum[i] == cum[i - 1] else min(1, (d - cum[i - 1]) / (cum[i] - cum[i - 1]))
                    return tuple(pts[i - 1][j] + (pts[i][j] - pts[i - 1][j]) * k for j in (0, 1))
        for (d0, c0), (d1, c1) in zip(cs, cs[1:]):
            if d1 - d0 < 0.01 and c0 == c1: continue
            a = xy.setdefault(c0, at(d0)); z = xy.setdefault(c1, at(d1))
            mid = [p for p, d in zip(pts, cum) if d0 + 0.05 < d < d1 - 0.05]
            e = [c0, c1, CLASS.index(s['class']), 0 if f and b else 1, d1 - d0, [a, *mid, z]]
            if not f: e[0], e[1], e[5] = c1, c0, e[5][::-1]
            edges.append(e)
    # The largest strongly connected part: no snapping to an isolated yard or a dead one-way stub.
    ids = {n: i for i, n in enumerate(xy)}
    r = [ids[e[0]] for e in edges] + [ids[e[1]] for e in edges if not e[3]]
    c = [ids[e[1]] for e in edges] + [ids[e[0]] for e in edges if not e[3]]
    _, lab = connected_components(csr_matrix((np.ones(len(r)), (r, c)), shape=(len(ids),) * 2), directed=True, connection='strong')
    big = np.bincount(lab).argmax()
    edges = [e for e in edges if lab[ids[e[0]]] == big and lab[ids[e[1]]] == big]
    # Joints between two pieces of one road disappear.
    alive, touch = dict(enumerate(edges)), defaultdict(set)
    for i, e in alive.items(): touch[e[0]].add(i); touch[e[1]].add(i)
    for n in list(touch):
        t = list(touch[n])
        if len(t) != 2: continue
        x, y = alive[t[0]], alive[t[1]]
        if x[0] == x[1] or y[0] == y[1] or x[2] != y[2] or x[3] != y[3]: continue
        rev = lambda e: [e[1], e[0], e[2], e[3], e[4], e[5][::-1]]
        if x[3]:
            if x[1] != n: x, y = y, x
            if x[1] != n or y[0] != n: continue
        else:
            if x[1] != n: x = rev(x)
            if y[0] != n: y = rev(y)
        if x[0] == y[1]: continue
        alive[t[0]] = [x[0], y[1], x[2], x[3], x[4] + y[4], x[5] + y[5][1:]]
        del alive[t[1]], touch[n]
        touch[y[1]].discard(t[1]); touch[y[1]].add(t[0]); touch[x[0]].discard(t[1]); touch[x[0]].add(t[0])
    edges = list(alive.values())
    used = {n for e in edges for n in e[:2]}
    order = sorted(used, key=lambda n: (round(xy[n][1] * 200), xy[n][0]))
    idx = {n: i for i, n in enumerate(order)}
    q = lambda p: (round(p[1] * 1e5), round(p[0] * 1e5))
    out = bytearray(b'RFR1')
    def u(v):
        while v > 127: out.append(v & 127 | 128); v >>= 7
        out.append(v)
    z = lambda v: u(v * 2 if v >= 0 else -v * 2 - 1)
    u(len(order)); u(len(edges))
    pa = pb = 0
    for n in order:
        a, b = q(xy[n]); z(a - pa); z(b - pb); pa, pb = a, b
    last = 0
    for e in sorted(edges, key=lambda e: (idx[e[0]], idx[e[1]])):
        i, j = idx[e[0]], idx[e[1]]
        u(i - last); last = i; z(j - i); out.append(e[2] | e[3] << 4); u(max(1, round(e[4])))
        k = list(shapely.simplify(shapely.LineString(e[5]), 0.00005).coords)[1:-1]
        u(len(k)); pa, pb = q(e[5][0])
        for p in k: a, b = q(p); z(a - pa); z(b - pb); pa, pb = a, b
    os.makedirs('public/roads', exist_ok=True)
    name = f'public/roads/samarkand-{REL[:10]}.bin'
    open(name, 'wb').write(out)
    import gzip
    print(name, len(order), 'nodes', len(edges), 'edges', len(out), 'bytes, gzip', len(gzip.compress(out)))


main()
