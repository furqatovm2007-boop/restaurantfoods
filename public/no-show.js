/*
 * ⏰ Late guests — "Kelmadi — Stolni bo‘shatish" (server: app/no-show.ts, /api/manage/grace).
 * For the restaurant's owner, manager, hostess and waiter on Zakazlar (#/zakazlar), Zal xaritasi (#/stollar) and
 * the owner's dashboard (#/manage with the hall): every 30 s the confirmed bookings for today that are 20+ minutes
 * past their start (Asia/Tashkent) with no QR check-in are shown on top — an amber pulsing "20+ daq kechikdi"
 * badge, "⚠️ N marta kelmagan" when the guest missed before, and the release button with a 1-click confirmation
 * (the first tap asks, the second releases; it resets after 4 s). The server marks the no-show, frees the table,
 * counts it (7-day restriction from the 3rd), tells the waitlists and sends the guest a polite Telegram notice.
 * The Kassa hall panel (public/hall-pos.js) has the same release in its own "Onlayn bron mehmonlari" block.
 */
(() => {
  'use strict';
  const L = {
    uz: { title: 'Kechikkan bronlar', late: (m) => `${m}+ daq kechikdi`, release: 'Kelmadi — Stolni bo‘shatish', sure: 'Tasdiqlang: stolni bo‘shatish', guests: (n) => `${n} kishi`, table: (n) => `${n}-stol`, missed: (n) => `⚠️ ${n} marta kelmagan`, call: '📞 Call AI: kelishini tasdiqlagan', done: 'Stol bo‘shatildi. Mijoz va navbatdagilar xabardor qilindi.', banned: 'Mijoz 3 marta kelmadi — 7 kun bron qila olmaydi.', guest: 'Mehmon', callQ: 'Mijoz Call AI orqali kelishini tasdiqlagan. Baribir stolni bo‘shatasizmi?' },
    ru: { title: 'Опаздывающие брони', late: (m) => `Опоздание ${m}+ мин`, release: 'Не пришёл — освободить стол', sure: 'Подтвердите: освободить стол', guests: (n) => `${n} гостей`, table: (n) => `Стол ${n}`, missed: (n) => `⚠️ Не пришёл ${n} раз`, call: '📞 Call AI: обещал прийти', done: 'Стол освобождён. Гость и очередь уведомлены.', banned: 'Гость не пришёл 3 раза — 7 дней без брони.', guest: 'Гость', callQ: 'Гость подтвердил приход через Call AI. Всё равно освободить стол?' },
    en: { title: 'Late bookings', late: (m) => `${m}+ min late`, release: 'No-show — release table', sure: 'Confirm: release the table', guests: (n) => `${n} guests`, table: (n) => `Table ${n}`, missed: (n) => `⚠️ Missed ${n} time(s)`, call: '📞 Call AI: said they are coming', done: 'Table released. The guest and the waitlist were notified.', banned: 'Third no-show — the guest cannot book for 7 days.', guest: 'Guest', callQ: 'The guest confirmed through Call AI. Release the table anyway?' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : typeof notify === 'function' && notify(m));
  const ROUTES = /^#\/(zakazlar|stollar|manage)\b/;
  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  // Owner dashboard: only where the hall / bookings live (the cabinet page), not the hubs.
  const here = () => ROUTES.test(location.hash) && (route() !== 'manage' || !!document.querySelector('#content .cabinet-page'));
  const staffRoles = ['manager', 'hostess', 'waiter'];
  let rid = '',
    late = [],
    minutes = 20,
    timer = 0;

  async function place() {
    const u = typeof state !== 'undefined' ? state.user : null;
    if (!u) return '';
    if (u.role === 'restaurant_owner' || u.role === 'admin') {
      if (typeof state !== 'undefined' && state.managedRestaurant) return state.managedRestaurant;
      const sel = document.getElementById('managedRestaurant')?.value;
      if (sel) return sel;
      const d = await api('/api/manage').catch(() => null);
      return d?.restaurants?.[0]?.id || '';
    }
    const staff = (u.staff || []).filter((m) => staffRoles.includes(m.role));
    let saved = '';
    try {
      saved = localStorage.getItem('rf-staff-restaurant') || '';
    } catch {}
    return (staff.find((m) => m.restaurantId === saved) || staff[0])?.restaurantId || '';
  }
  const card = (b) => `<article class="ns-card" data-ns="${h(b.id)}"><div class="ns-card-b"><div class="ns-top"><b>${h(w('table')(b.table))}${b.mergedTable ? '+' + Number(b.mergedTable) : ''} · ${h(b.slot)}</b><span class="ns-late-badge">${h(w('late')(minutes))}</span></div><span class="ns-who">${h(b.name || w('guest'))} · ${h(w('guests')(b.guests))}${b.phone ? ` · <a href="tel:${h(b.phone)}">${h(b.phone)}</a>` : ''}</span><span class="ns-chips">${b.noShows > 0 ? `<span class="ns-chip warn">${h(w('missed')(b.noShows))}</span>` : ''}${b.callConfirmed ? `<span class="ns-chip">${h(w('call'))}</span>` : ''}</span></div><button type="button" class="ns-release" data-ns-release>🔓 ${h(w('release'))}</button></article>`;
  function paint() {
    const content = document.getElementById('content');
    if (!content) return;
    let box = content.querySelector(':scope > .ns-late');
    if (!here() || !late.length) return box?.remove();
    const html = `<div class="ns-late-h"><span class="ns-dot" aria-hidden="true"></span>${h(w('title'))} <b>${late.length}</b></div><div class="ns-cards">${late.map(card).join('')}</div>`;
    if (!box) {
      box = document.createElement('section');
      box.className = 'ns-late';
      box.setAttribute('role', 'region');
      box.setAttribute('aria-label', w('title'));
      content.prepend(box);
    }
    if (box.dataset.sig !== html) {
      box.innerHTML = html;
      box.dataset.sig = html;
    }
  }
  async function poll() {
    clearTimeout(timer);
    if (!here() || !(typeof state !== 'undefined' && state.user)) {
      late = [];
      paint();
      timer = setTimeout(poll, 30000);
      return;
    }
    try {
      rid = await place();
      if (rid) {
        const d = await api('/api/manage/grace?restaurantId=' + encodeURIComponent(rid));
        late = d.late || [];
        minutes = d.minutes || 20;
      } else late = [];
    } catch {
      late = [];
    }
    paint();
    timer = setTimeout(poll, 30000);
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest?.('.ns-late [data-ns-release]');
    if (!b || b.disabled) return;
    // 1-click confirmation: the first tap asks, the second releases.
    if (!b.classList.contains('confirm')) {
      b.classList.add('confirm');
      b.textContent = '✓ ' + w('sure');
      clearTimeout(b._t);
      b._t = setTimeout(() => {
        b.classList.remove('confirm');
        b.textContent = '🔓 ' + w('release');
      }, 4000);
      return;
    }
    clearTimeout(b._t);
    const id = b.closest('[data-ns]').dataset.ns;
    b.disabled = true;
    const send = (force) => api('/api/manage/grace', 'POST', { action: 'release', restaurantId: rid, bookingId: id, ...(force ? { force: true } : {}) });
    try {
      let r;
      try {
        r = await send(false);
      } catch (err) {
        if (err.status !== 428 || !confirm(w('callQ'))) throw err;
        r = await send(true);
      }
      late = late.filter((x) => x.id !== id);
      paint();
      toast(w('done') + (r?.restrictedUntil ? ' ' + w('banned') : ''), 'success');
      window.dispatchEvent(new CustomEvent('rf-no-show'));
      if (typeof render === 'function') render();
    } catch (err) {
      b.disabled = false;
      b.classList.remove('confirm');
      b.textContent = '🔓 ' + w('release');
      toast(err.message, 'error');
    }
  });
  // The page under it is redrawn often: keep the strip on top.
  const watch = () => {
    const content = document.getElementById('content');
    if (!content) return setTimeout(watch, 500);
    new MutationObserver(() => {
      if (here() && late.length && !content.querySelector(':scope > .ns-late')) paint();
    }).observe(content, { childList: true });
  };
  watch();
  window.addEventListener('hashchange', () => setTimeout(poll, 300));
  window.addEventListener('rf-no-show', () => setTimeout(poll, 800));
  setTimeout(poll, 1500);
  window.RFNoShow = { poll, paint };
})();
