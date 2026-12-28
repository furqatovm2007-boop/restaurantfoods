/*
 * "Yaqin restoranlar" (catalogue): asks for the visitor's location only after a tap, then sorts by distance.
 * The position stays in this page's memory: it is never sent to the server or stored.
 *   RFNear.locate(onFix)  -> Promise<{lat,lng,acc}>; the first fix is shown at once, better ones follow through onFix
 *                            for up to 8 s. Rejects with .code 'denied' | 'off' | 'none'.
 *   RFNear.roads(a, list) measures the way by car to every restaurant, on this device: the road network is a file of
 *                         ours (scripts/build-roads.py), so the position goes to no map service
 *   RFNear.km(a, r)       distance to a restaurant (null without its coordinates): by road once measured, otherwise in
 *                         a straight line; RFNear.byRoad(a, r) tells which. RFNear.label(km) "350 m" / "1,2 km"
 *   RFNear.sort(list, a)  nearest first, restaurants without coordinates last
 */
(() => {
  'use strict';
  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const byRoad = (a, r) => !!a?.road?.has(r?.id);
  function km(a, r) {
    if (byRoad(a, r)) return a.road.get(r.id);
    const lat = num(r?.latitude),
      lng = num(r?.longitude);
    if (!a || lat === null || lng === null || (lat === 0 && lng === 0)) return null;
    const p = Math.PI / 180,
      x = Math.sin(((lat - a.lat) * p) / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(lat * p) * Math.sin(((lng - a.lng) * p) / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  const label = (d) => (d < 1 ? Math.max(10, Math.round(d * 100) * 10) + ' m' : (d < 10 ? d.toFixed(1).replace('.', ',') : String(Math.round(d))) + ' km').replace(/^1000 m$/, '1,0 km');
  const sort = (list, a) =>
    list
      .map((r, i) => ({ r, i, d: km(a, r) }))
      .sort((x, y) => (x.d === null) - (y.d === null) || x.d - y.d || x.i - y.i)
      .map((x) => x.r);
  const fail = (code) => Object.assign(new Error(code), { code });

  // Telegram Mini App (Bot API 8.0): Telegram's own permission window; many Telegram webviews have no browser GPS.
  function telegram() {
    const w = window.Telegram?.WebApp,
      m = w?.LocationManager;
    if (!m || !w.initData || !w.isVersionAtLeast?.('8.0')) return null;
    return new Promise((ok, no) => {
      const timer = setTimeout(() => no(fail('off')), 20000);
      const ask = () => {
        if (!m.isLocationAvailable) return clearTimeout(timer), no(fail('none'));
        m.getLocation((p) => {
          clearTimeout(timer);
          if (p) return ok({ lat: p.latitude, lng: p.longitude, acc: num(p.horizontal_accuracy) });
          no(fail(m.isAccessRequested && !m.isAccessGranted ? 'denied' : 'off'));
        });
      };
      if (m.isInited) ask();
      else m.init(ask);
    });
  }
  function browser(onFix) {
    const g = navigator.geolocation;
    if (!g) return Promise.reject(fail('none'));
    return new Promise((ok, no) => {
      let best = null,
        id = null,
        done = false;
      const stop = () => {
        if (done) return;
        done = true;
        clearTimeout(end);
        if (id !== null) g.clearWatch(id);
      };
      const end = setTimeout(() => best && stop(), 8000);
      id = g.watchPosition(
        (p) => {
          const fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: num(p.coords.accuracy) };
          if (done || (best && fix.acc >= best.acc)) return;
          const first = !best;
          best = fix;
          if (first) ok(fix);
          else onFix?.(fix);
          if (fix.acc <= 30) stop();
        },
        (e) => {
          if (best) return stop();
          stop();
          no(fail(e.code === 1 ? 'denied' : 'off'));
        },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
      );
      if (done) g.clearWatch(id);
    });
  }
  const locate = (onFix) => {
    const t = telegram();
    return t ? t.catch((e) => (e.code === 'none' ? browser(onFix) : Promise.reject(e))) : browser(onFix);
  };
  // ---------- By road ----------
  const ROADS = '/roads/samarkand-2026-12-16.bin';
  // Usual city speeds, km/h, in the order of CLASS in scripts/build-roads.py: the quickest way is chosen, as maps do.
  const SPEED = [90, 70, 50, 45, 40, 32, 22, 12, 12, 12];
  const FAR = 1000; // metres to the closest road; beyond it (or outside the mapped area) the straight line stays
  let net = null;
  function parse(buf) {
    const b = new Uint8Array(buf);
    if (String.fromCharCode(...b.subarray(0, 4)) !== 'RFR1') throw new Error('roads');
    let i = 4;
    const u = () => {
      let v = 0,
        m = 1,
        x;
      do {
        x = b[i++];
        v += (x & 127) * m;
        m *= 128;
      } while (x > 127);
      return v;
    };
    const z = () => {
      const v = u();
      return v % 2 ? -(v + 1) / 2 : v / 2;
    };
    const n = u(),
      m = u(),
      lat = new Int32Array(n),
      lng = new Int32Array(n);
    for (let k = 0, a = 0, o = 0; k < n; k++) {
      lat[k] = a += z();
      lng[k] = o += z();
    }
    const from = new Int32Array(m),
      to = new Int32Array(m),
      len = new Float64Array(m),
      cost = new Float64Array(m), // seconds for the whole edge
      one = new Uint8Array(m),
      shape = new Array(m),
      out = Array.from({ length: n }, () => []);
    for (let e = 0, f = 0; e < m; e++) {
      f += u();
      from[e] = f;
      to[e] = f + z();
      const c = b[i++];
      one[e] = c >> 4;
      len[e] = u();
      cost[e] = (len[e] * 3.6) / SPEED[c & 15];
      const pts = [lat[f], lng[f]];
      for (let k = u(), a = lat[f], o = lng[f]; k > 0; k--) pts.push((a += z()), (o += z()));
      pts.push(lat[to[e]], lng[to[e]]);
      shape[e] = pts;
      out[f].push(e);
      if (!one[e]) out[to[e]].push(e);
    }
    return { from, to, len, cost, one, shape, out, n };
  }
  /** The closest point of the closest road: { e, t (share of the edge from its start), off (metres away) }. */
  function snap(g, lat, lng) {
    const y = lat * 1e5,
      x = lng * 1e5,
      ky = 1.11195,
      kx = ky * Math.cos((lat * Math.PI) / 180);
    let best = Infinity,
      edge = -1,
      seg = 0,
      part = 0;
    for (let e = 0; e < g.shape.length; e++) {
      const p = g.shape[e];
      for (let k = 0; k + 3 < p.length; k += 2) {
        const ay = (p[k] - y) * ky,
          ax = (p[k + 1] - x) * kx,
          dy = (p[k + 2] - p[k]) * ky,
          dx = (p[k + 3] - p[k + 1]) * kx,
          l = dx * dx + dy * dy,
          t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0,
          d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
        if (d < best) (best = d), (edge = e), (seg = k), (part = t);
      }
    }
    const p = g.shape[edge];
    let all = 0,
      upTo = 0;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const l = Math.hypot((p[k + 2] - p[k]) * ky, (p[k + 3] - p[k + 1]) * kx);
      if (k < seg) upTo += l;
      if (k === seg) upTo += l * part;
      all += l;
    }
    return { e: edge, t: all ? upTo / all : 0, off: Math.sqrt(best) };
  }
  /** Quickest way from one point to every node (Dijkstra): seconds and the metres of that way. */
  function spread(g, s) {
    const time = new Float64Array(g.n).fill(Infinity),
      dist = new Float64Array(g.n),
      heap = [];
    const push = (node, t, d) => {
      if (t >= time[node]) return;
      time[node] = t;
      dist[node] = d;
      let i = heap.push([t, node]) - 1;
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (heap[up][0] <= heap[i][0]) break;
        [heap[up], heap[i]] = [heap[i], heap[up]];
        i = up;
      }
    };
    push(g.to[s.e], g.cost[s.e] * (1 - s.t), g.len[s.e] * (1 - s.t));
    if (!g.one[s.e]) push(g.from[s.e], g.cost[s.e] * s.t, g.len[s.e] * s.t);
    while (heap.length) {
      const [t, node] = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[i], heap[c]] = [heap[c], heap[i]];
          i = c;
        }
      }
      if (t > time[node]) continue;
      for (const e of g.out[node]) push(g.from[e] === node ? g.to[e] : g.from[e], t + g.cost[e], dist[node] + g.len[e]);
    }
    return { time, dist };
  }
  function measure(g, a, list) {
    const road = new Map(),
      s = snap(g, a.lat, a.lng);
    if (s.off > FAR) return road;
    const w = spread(g, s);
    for (const r of list) {
      const lat = num(r.latitude),
        lng = num(r.longitude);
      if (lat === null || lng === null || (lat === 0 && lng === 0)) continue;
      const q = snap(g, lat, lng);
      if (q.off > FAR) continue;
      const ways = [[w.time[g.from[q.e]] + g.cost[q.e] * q.t, w.dist[g.from[q.e]] + g.len[q.e] * q.t]];
      if (!g.one[q.e]) ways.push([w.time[g.to[q.e]] + g.cost[q.e] * (1 - q.t), w.dist[g.to[q.e]] + g.len[q.e] * (1 - q.t)]);
      if (q.e === s.e && (!g.one[q.e] || q.t >= s.t)) ways.push([g.cost[q.e] * Math.abs(q.t - s.t), g.len[q.e] * Math.abs(q.t - s.t)]);
      ways.sort((x, y) => x[0] - y[0]);
      if (Number.isFinite(ways[0][0])) road.set(r.id, (ways[0][1] + s.off + q.off) / 1000);
    }
    return road;
  }
  /** Never rejects: without the road file (offline, slow network) the straight line stays. */
  async function roads(a, list) {
    try {
      net ||= fetch(ROADS, { signal: AbortSignal.timeout?.(15000) }).then(async (r) => {
        if (!r.ok) throw new Error('roads');
        return parse(await r.arrayBuffer());
      });
      a.road = measure(await net, a, list);
    } catch {
      net = null;
    }
    return a;
  }
  window.RFNear = { km, byRoad, label, sort, locate, roads };
})();
