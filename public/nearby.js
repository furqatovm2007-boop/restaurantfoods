/*
 * "Yaqin restoranlar" (catalogue): asks for the visitor's location only after a tap, then sorts by distance.
 * The position stays in this page's memory: it is never sent to the server or stored.
 *   RFNear.locate(onFix)  -> Promise<{lat,lng,acc}>; the first fix is shown at once, better ones follow through onFix
 *                            for up to 8 s. Rejects with .code 'denied' | 'off' | 'none'.
 *   RFNear.km(a, r)       distance to a restaurant (null without its coordinates); RFNear.label(km) "350 m" / "1,2 km"
 *   RFNear.sort(list, a)  nearest first, restaurants without coordinates last
 */
(() => {
  'use strict';
  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  function km(a, r) {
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
  window.RFNear = { km, label, sort, locate };
})();
