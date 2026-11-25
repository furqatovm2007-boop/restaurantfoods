/*
 * 🛵 Courier shift and earnings (server: /api/delivery, app/courier-dispatch.ts, app/courier-earnings.ts).
 *   RFCourierShift.mount(host, { online, active })   the courier home (#/courier):
 *     - the shift card: Oflayn (muted) + "Smenani boshlash (Onlayn)", or Onlayn ("Ishdasiz · Zakazlar
 *       kutilmoqda") + "Smenani tugatish". Going online asks for GPS (nearest-courier dispatch) and starts
 *       navigator.geolocation.watchPosition with a position ping every ~60 s; going offline stops the watch at
 *       once (battery) and the server stops the offers / Telegram alerts. Offline is refused while a delivery is
 *       in progress ("Avval faol buyurtmani yakunlang"); a session silent for 45 min gets no orders.
 *     - the earnings strip: Bugun / Hafta / Oy — "Bugungi zakazlar" and "Bugungi daromad" (delivery fees of
 *       delivered orders, Tashkent time) and the list: time, restaurant, km, payout.
 *   RFCourierShift.toggle(online)   the same switch for the profile screen.
 */
(() => {
  'use strict';
  const L = {
    uz: { off: 'Oflayn', offSub: 'Smena boshlanmagan — yangi zakazlar kelmaydi', on: 'Onlayn', onSub: 'Ishdasiz · Zakazlar kutilmoqda', start: 'Smenani boshlash (Onlayn)', stop: 'Smenani tugatish', locating: 'GPS aniqlanmoqda…', gpsNo: 'Smenani boshlash uchun joylashuvga (GPS) ruxsat bering.', busy: 'Avval faol buyurtmani yakunlang', started: 'Smena boshlandi — eng yaqin zakazlar sizga keladi', ended: 'Smena tugadi. Dam oling!', gpsOn: 'GPS yoqilgan', day: 'Bugun', week: 'Hafta', month: 'Oy', orders: { day: 'Bugungi zakazlar', week: 'Haftalik zakazlar', month: 'Oylik zakazlar' }, income: { day: 'Bugungi daromad', week: 'Haftalik daromad', month: 'Oylik daromad' }, n: (k) => `${k} ta`, none: 'Hali yetkazilgan zakaz yo‘q.', list: 'Yetkazilganlar', sum: 'so‘m' },
    ru: { off: 'Офлайн', offSub: 'Смена не начата — новые заказы не приходят', on: 'Онлайн', onSub: 'На смене · Ждём заказы', start: 'Начать смену (Онлайн)', stop: 'Завершить смену', locating: 'Определяем GPS…', gpsNo: 'Чтобы начать смену, разрешите доступ к геолокации (GPS).', busy: 'Сначала завершите активный заказ', started: 'Смена началась — ближайшие заказы будут приходить вам', ended: 'Смена завершена. Отдыхайте!', gpsOn: 'GPS включён', day: 'Сегодня', week: 'Неделя', month: 'Месяц', orders: { day: 'Заказы сегодня', week: 'Заказы за неделю', month: 'Заказы за месяц' }, income: { day: 'Доход сегодня', week: 'Доход за неделю', month: 'Доход за месяц' }, n: (k) => `${k} шт`, none: 'Доставленных заказов пока нет.', list: 'Доставлено', sum: 'сум' },
    en: { off: 'Offline', offSub: 'Shift not started — no new orders come in', on: 'Online', onSub: 'On shift · Waiting for orders', start: 'Start shift (Online)', stop: 'End shift', locating: 'Getting GPS…', gpsNo: 'Allow location (GPS) access to start your shift.', busy: 'Finish your active order first', started: 'Shift started — the nearest orders will come to you', ended: 'Shift ended. Have a rest!', gpsOn: 'GPS on', day: 'Today', week: 'Week', month: 'Month', orders: { day: 'Orders today', week: 'Orders this week', month: 'Orders this month' }, income: { day: 'Earned today', week: 'Earned this week', month: 'Earned this month' }, n: (k) => `${k}`, none: 'No delivered orders yet.', list: 'Delivered', sum: 'UZS' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : typeof notify === 'function' && notify(m));
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('en-US') + ' ' + w('sum');
  const hm = (iso, withDay) => {
    const d = new Date(Date.parse(iso) + 5 * 3600000).toISOString();
    return (withDay ? d.slice(8, 10) + '.' + d.slice(5, 7) + ' ' : '') + d.slice(11, 16);
  };
  let watchId = null,
    lastPing = 0,
    online = false;

  // ---------- GPS ----------
  const fix = () =>
    new Promise((ok, no) => {
      if (!navigator.geolocation) return no(new Error('GPS'));
      navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
  function startWatch() {
    if (watchId !== null || !navigator.geolocation) return;
    watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        if (Date.now() - lastPing < 60000) return;
        lastPing = Date.now();
        try {
          const r = await api('/api/delivery', 'POST', { action: 'shift_ping', latitude: pos.coords.latitude, longitude: pos.coords.longitude });
          if (r && r.online === false) stopWatch(), (online = false), repaint();
        } catch {}
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 30000 },
    );
  }
  function stopWatch() {
    if (watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }

  // ---------- switch ----------
  let host = null,
    active = 0,
    period = 'day';
  async function toggle(next) {
    if (!next) {
      if (active > 0) {
        toast(w('busy'), 'error');
        return online;
      }
      try {
        await api('/api/delivery', 'POST', { action: 'online', online: false });
        online = false;
        stopWatch();
        toast(w('ended'), 'info');
      } catch (e) {
        toast(/ACTIVE_DELIVERY/.test(e.message) ? w('busy') : e.message, 'error');
      }
      repaint();
      return online;
    }
    const b = host?.querySelector('[data-shift-btn]');
    if (b) (b.disabled = true), (b.textContent = w('locating'));
    try {
      const pos = await fix().catch(() => {
        throw new Error('GPS_DENIED');
      });
      await api('/api/delivery', 'POST', { action: 'online', online: true, latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      online = true;
      lastPing = Date.now();
      startWatch();
      toast(w('started'), 'success');
    } catch (e) {
      toast(/GPS_DENIED|GPS_REQUIRED/.test(e.message) ? w('gpsNo') : e.message, 'error');
    }
    repaint();
    return online;
  }

  // ---------- view ----------
  const card = () =>
    online
      ? `<section class="cs-shift on" aria-live="polite"><div class="cs-state"><span class="cs-dot" aria-hidden="true"></span><div><b>${h(w('on'))}</b><small>${h(w('onSub'))}</small></div><span class="cs-gps">📍 ${h(w('gpsOn'))}</span></div><button type="button" class="cs-btn stop" data-shift-btn data-go="0">${h(w('stop'))}</button></section>`
      : `<section class="cs-shift off" aria-live="polite"><div class="cs-state"><span class="cs-dot" aria-hidden="true"></span><div><b>${h(w('off'))}</b><small>${h(w('offSub'))}</small></div></div><button type="button" class="cs-btn start" data-shift-btn data-go="1">🟢 ${h(w('start'))}</button></section>`;
  const strip = (d) => `<section class="cs-earn"><div class="cs-seg" role="tablist">${['day', 'week', 'month'].map((p) => `<button type="button" role="tab" data-period="${p}" aria-selected="${period === p}">${h(w(p))}</button>`).join('')}</div><div class="cs-metrics"><div><small>${h(w('orders')[period])}</small><b>${d ? h(w('n')(d.count)) : '…'}</b></div><div><small>${h(w('income')[period])}</small><b>${d ? h(money(d.total)) : '…'}</b></div></div>${d ? (d.deliveries.length ? `<h3 class="cs-list-h">${h(w('list'))}</h3><ul class="cs-list">${d.deliveries.map((x) => `<li><time>${h(hm(x.at, period !== 'day'))}</time><span class="cs-r">${h(x.restaurant)}</span><span class="cs-km">${x.km != null ? h(x.km.toFixed(1)) + ' km' : '—'}</span><b>+${h(money(x.payout))}</b></li>`).join('')}</ul>` : `<p class="muted cs-none">${h(w('none'))}</p>`) : ''}</section>`;
  let data = null;
  function repaint() {
    if (!host || !host.isConnected) return;
    host.innerHTML = card() + strip(data);
  }
  async function load() {
    try {
      data = await api('/api/delivery?earnings=' + period);
    } catch {
      data = { count: 0, total: 0, deliveries: [] };
    }
    repaint();
  }
  function mount(el, opts = {}) {
    if (!el) return;
    host = el;
    host.className = 'cs-root';
    online = !!opts.online;
    active = Number(opts.active) || 0;
    if (online) startWatch();
    else stopWatch();
    data = null;
    repaint();
    load();
    host.onclick = (e) => {
      const b = e.target.closest('[data-shift-btn]');
      if (b && !b.disabled) return toggle(b.dataset.go === '1');
      const p = e.target.closest('[data-period]');
      if (p && p.dataset.period !== period) {
        period = p.dataset.period;
        data = null;
        repaint();
        load();
      }
    };
  }
  window.RFCourierShift = { mount, toggle, stopWatch, get online() { return online; } };
})();
