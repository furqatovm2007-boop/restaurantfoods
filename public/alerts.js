/*
 * New booking / order alerts for the restaurant's owner and staff (hostess, waiter, manager): GET
 * /api/manage/feed every 15 s (the data is in D1, so this poll is the realtime channel; it pauses while the tab is
 * hidden and catches up on return). Each new one: a short two-note chime made with the Web Audio API (no sound
 * file; the audio is unlocked by the first tap on the page) and a high-priority toast — "Yangi bron: Stol #4 ·
 * 19:00" / "Yangi buyurtma" — that opens Zakazlar when tapped. A bell button in the top bar mutes / unmutes the
 * sound (remembered on this device); the toasts always show.
 */
(() => {
  'use strict';
  const T = {
    uz: { bk: (t, s) => `Yangi bron${t ? `: Stol #${t}` : ''}${s ? ` · ${s}` : ''}`, od: (k, n) => (k === 'delivery' ? 'Yangi buyurtma: yetkazib berish' : k === 'table' ? `Yangi buyurtma: ${n || 'stoldan'}` : 'Yangi buyurtma'), on: 'Ovozli bildirishnoma yoqilgan', off: 'Ovozli bildirishnoma o‘chirilgan' },
    ru: { bk: (t, s) => `Новая бронь${t ? `: стол #${t}` : ''}${s ? ` · ${s}` : ''}`, od: (k, n) => (k === 'delivery' ? 'Новый заказ: доставка' : k === 'table' ? `Новый заказ: ${n ? n.replace('Stol', 'стол') : 'со стола'}` : 'Новый заказ'), on: 'Звук уведомлений включён', off: 'Звук уведомлений выключен' },
    en: { bk: (t, s) => `New booking${t ? `: table #${t}` : ''}${s ? ` · ${s}` : ''}`, od: (k, n) => (k === 'delivery' ? 'New order: delivery' : k === 'table' ? `New order: ${n ? n.replace('Stol', 'table') : 'from a table'}` : 'New order'), on: 'Alert sound on', off: 'Alert sound off' },
  };
  const w = () => T[(document.documentElement.lang || 'uz').slice(0, 2)] || T.uz;
  const KEY = 'rf-alerts-muted';
  const muted = () => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  };
  const BELL = '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>';
  const BELL_OFF = '<path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7M10.3 21a1.94 1.94 0 0 0 3.4 0M2 2l20 20"/>';
  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  // ---- the chime (Web Audio; unlocked by the first tap) ----
  let ctx = null;
  const unlock = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx ||= new AC();
    ctx.resume?.().catch(() => {});
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, unlock, { once: true, passive: true }));
  function chime() {
    if (muted() || !ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.02;
    // Two soft bell tones (E6 then A6), each with a quick attack and a gentle decay.
    [
      [1318.5, 0],
      [1760, 0.16],
    ].forEach(([f, at]) => {
      const o = ctx.createOscillator(),
        o2 = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = 'sine';
      o2.type = 'triangle';
      o.frequency.value = f;
      o2.frequency.value = f * 2;
      const mix = ctx.createGain();
      mix.gain.value = 0.18;
      o2.connect(mix).connect(g);
      o.connect(g).connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.28, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.9);
      o.start(t0 + at);
      o2.start(t0 + at);
      o.stop(t0 + at + 0.95);
      o2.stop(t0 + at + 0.95);
    });
  }

  // ---- who gets alerts ----
  const eligible = () => {
    if (typeof state === 'undefined' || !state.user) return false;
    const owner = typeof isOwnerUser === 'function' && isOwnerUser();
    const staff = typeof staffRole === 'function' && !!staffRole();
    return owner || staff;
  };

  // ---- the bell button in the top bar ----
  function bell() {
    const bar = document.getElementById('topbar');
    let b = document.getElementById('rfAlertBell');
    if (!eligible()) return b?.remove();
    if (!bar) return;
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'rfAlertBell';
      b.className = 'rf-alert-bell';
      b.onclick = () => {
        unlock();
        const next = !muted();
        try {
          localStorage.setItem(KEY, next ? '1' : '0');
        } catch {}
        draw();
        window.RFToast?.show(next ? w().off : w().on, 'info');
        if (!next) chime();
      };
      const theme = bar.querySelector('.mvp-theme');
      theme ? theme.before(b) : bar.append(b);
    }
    const draw = () => {
      const m = muted();
      b.innerHTML = svg(m ? BELL_OFF : BELL);
      b.setAttribute('aria-pressed', String(!m));
      b.setAttribute('aria-label', m ? w().off : w().on);
      b.title = m ? w().off : w().on;
    };
    draw();
  }

  // ---- the poll ----
  let since = null,
    timer = 0,
    seen = new Set();
  const go = () => (location.hash = '#/zakazlar');
  async function poll() {
    timer = 0;
    if (!eligible()) return;
    if (document.hidden) return (timer = setTimeout(poll, 15000));
    try {
      const d = await api('/api/manage/feed' + (since ? '?since=' + encodeURIComponent(since) : ''));
      const first = since === null;
      since = d.now;
      if (!first) {
        const news = [];
        for (const b of d.bookings || []) if (!seen.has('b' + b.id)) news.push(['b', b]);
        for (const o of d.orders || []) if (!seen.has('o' + o.id)) news.push(['o', o]);
        for (const q of d.requests || []) if (!seen.has('q' + q.id)) news.push(['q', q]);
        for (const q of d.banquets || []) if (!seen.has('k' + q.id)) news.push(['k', q]);
        for (const [k, x] of news) {
          seen.add(k + x.id);
          const text = k === 'k' ? banquetText(x) : k === 'q' ? callText(x) : k === 'b' ? w().bk(x.table_number, String(x.slot || '').slice(0, 5)) : w().od(x.fulfillment, (String(x.delivery_address || '').match(/^Stol #\d+/) || [''])[0]);
          window.RFToast?.show(text, 'info', { onClick: go, priority: true, duration: 8000 });
        }
        if (news.length) chime();
        // 🍽 "Tayyor — Stol #5": a second ring, so the waiter hears it over the hall.
        if (news.some(([k, x]) => k === 'q' && x.kind === 'food_ready')) setTimeout(chime, 450);
        if (news.some(([k]) => k !== 'q') && typeof render === 'function' && /^#\/(zakazlar|manage)\b/.test(location.hash) && !document.querySelector('dialog[open],input:focus,textarea:focus,select:focus')) render();
      } else for (const x of [...(d.bookings || []).map((b) => 'b' + b.id), ...(d.orders || []).map((o) => 'o' + o.id), ...(d.requests || []).map((q) => 'q' + q.id)]) seen.add(x);
      // Open table calls at the top of Zakazlar with "Bajarildi ✓" (public/table-service.js).
      window.RFTableService?.update(d.requests || []);
      if ((d.banquets || []).length) window.RFBanquet?.refresh?.();
    } catch {}
    timer = setTimeout(poll, 10000);
  }
  // A table calling (public/table-service.js, app/api/table-service): "🔔 Stol #5 ofitsiant chaqiryapti".
  const CALL = {
    uz: { food_ready: (n) => (n ? `🍽 Stol #${n}: taom tayyor — olib boring` : '🍽 Taom tayyor — olib boring'), waiter: (n) => `🔔 Stol #${n} ofitsiant chaqiryapti`, bill: (n) => `🧾 Stol #${n} hisob so‘rayapti`, bill_cash: (n) => `💵 Stol #${n} hisob so‘rayapti (Naqd)`, bill_card: (n) => `💳 Stol #${n} hisob so‘rayapti (Karta)` },
    ru: { food_ready: (n) => (n ? `🍽 Стол #${n}: блюда готовы — отнесите` : '🍽 Блюда готовы — отнесите'), waiter: (n) => `🔔 Стол #${n} зовёт официанта`, bill: (n) => `🧾 Стол #${n} просит счёт`, bill_cash: (n) => `💵 Стол #${n} просит счёт (наличные)`, bill_card: (n) => `💳 Стол #${n} просит счёт (карта)` },
    en: { food_ready: (n) => (n ? `🍽 Table #${n}: food is ready — serve it` : '🍽 Food is ready — serve it'), waiter: (n) => `🔔 Table #${n} is calling the waiter`, bill: (n) => `🧾 Table #${n} asks for the bill`, bill_cash: (n) => `💵 Table #${n} asks for the bill (cash)`, bill_card: (n) => `💳 Table #${n} asks for the bill (card)` },
  };
  const BANQ = { uz: (q) => `🎉 Banket so‘rovi: ${q.guests} kishi · ${q.date} ${q.time}`, ru: (q) => `🎉 Заявка на банкет: ${q.guests} гостей · ${q.date} ${q.time}`, en: (q) => `🎉 Banquet inquiry: ${q.guests} guests · ${q.date} ${q.time}` };
  const banquetText = (q) => (BANQ[(document.documentElement.lang || 'uz').slice(0, 2)] || BANQ.uz)(q);
  const callText = (q) => ((CALL[(document.documentElement.lang || 'uz').slice(0, 2)] || CALL.uz)[q.kind] || CALL.uz.waiter)(q.table_number);
  function check() {
    bell();
    if (eligible() && !timer) timer = setTimeout(poll, 1500);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && eligible() && timer) {
      clearTimeout(timer);
      poll();
    }
  });
  window.addEventListener('hashchange', () => setTimeout(check, 300));
  const start = () => setTimeout(check, 1200);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.RFAlerts = { chime, check, callText };
})();
