/*
 * 🔔 Table service from a table's QR menu, and the staff's queue.
 * Client (only with #/restaurant/<id>?table=<n>, inside the "Stol #n — Menyu" badge of public/mvp.js):
 *   RFTableService.clientBar(rid, n)  one "Ofitsiant chaqirish" pill (sends 'waiter'; no "Hisob" — guests pay at
 *   the cashier); POST /api/table-service; then "Chaqirildi ✓", a 2-minute cooldown (this browser) and the toast
 *   "Ofitsiantga xabar yuborildi".
 * Staff (owner, manager, waiter, hostess): public/alerts.js polls /api/manage/feed every 10 s, rings and toasts new
 *   calls, and hands the open ones here — RFTableService.update(list) — shown at the top of Zakazlar as compact
 *   cards with "Bajarildi ✓" (POST /api/manage/growth request_resolve). Data: service_requests (no migration).
 */
(() => {
  'use strict';
  const L = {
    uz: { ready: (n) => (n ? `Tayyor — Stol #${n}` : 'Tayyor — olib chiqing'), served: 'Olib chiqildi ✓', servedOk: 'Stolga olib chiqildi', waiter: 'Ofitsiant chaqirish', done: 'Chaqirildi ✓', sent: 'Ofitsiantga xabar yuborildi', title: 'Stollar chaqiryapti', resolve: 'Bajarildi', resolved: 'Bajarildi', ago: (m) => (m < 1 ? 'hozir' : `${m} daq oldin`), k: { food_ready: 'Taom tayyor — olib boring', waiter: 'Ofitsiant chaqiryapti' } },
    ru: { ready: (n) => (n ? `Готово — Стол #${n}` : 'Готово — отнесите'), served: 'Отнесли ✓', servedOk: 'Отнесено к столу', waiter: 'Позвать официанта', done: 'Вызван ✓', sent: 'Официант получил сообщение', title: 'Столы зовут', resolve: 'Готово', resolved: 'Готово', ago: (m) => (m < 1 ? 'сейчас' : `${m} мин назад`), k: { food_ready: 'Блюда готовы — отнесите', waiter: 'Зовёт официанта' } },
    en: { ready: (n) => (n ? `Ready — Table #${n}` : 'Ready — serve it'), served: 'Served ✓', servedOk: 'Served to the table', waiter: 'Call the waiter', done: 'Called ✓', sent: 'The waiter got your message', title: 'Tables calling', resolve: 'Done', resolved: 'Done', ago: (m) => (m < 1 ? 'now' : `${m} min ago`), k: { food_ready: 'Food is ready — serve it', waiter: 'Calling the waiter' } },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : null);
  const call = (path, method, b) => (typeof api === 'function' ? api(path, method, b) : fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Xato'); return d; }));
  const ICO = (d, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const BELL = ICO('<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/>');

  // ---------- client ----------
  const COOL = 120000;
  const coolKey = (rid, n, btn) => `rf-tsvc:${rid}:${n}:${btn}`;
  const coolLeft = (rid, n, btn) => {
    try {
      return Math.max(0, Number(sessionStorage.getItem(coolKey(rid, n, btn)) || 0) + COOL - Date.now());
    } catch {
      return 0;
    }
  };
  function clientBar(rid, n) {
    const t = w(),
      wl = coolLeft(rid, n, 'waiter');
    return `<div class="ts-bar" data-ts="${h(rid)}" data-ts-n="${Number(n)}"><button type="button" class="ts-pill${wl ? ' done' : ''}" data-ts-waiter ${wl ? 'disabled' : ''}>${BELL}<span>${h(wl ? t.done : t.waiter)}</span></button></div>`;
  }
  // Buttons come back by themselves when the cooldown ends (the badge may be redrawn meanwhile).
  function rearm(bar, btn, ms) {
    setTimeout(() => {
      const b = bar.isConnected ? bar.querySelector('[data-ts-waiter]') : null;
      if (!b) return;
      b.disabled = false;
      b.classList.remove('done');
      b.querySelector('span').textContent = w().waiter;
    }, ms + 50);
  }
  async function send(bar, type) {
    const rid = bar.dataset.ts,
      n = Number(bar.dataset.tsN),
      btnName = 'waiter',
      b = bar.querySelector('[data-ts-waiter]');
    if (coolLeft(rid, n, btnName)) return;
    b.disabled = true;
    try {
      await call('/api/table-service', 'POST', { restaurantId: rid, table: n, type });
      try {
        sessionStorage.setItem(coolKey(rid, n, btnName), String(Date.now()));
      } catch {}
      b.classList.add('done');
      b.querySelector('span').textContent = w().done;
      toast(w().sent, 'success');
      rearm(bar, btnName, COOL);
    } catch (e) {
      b.disabled = false;
      toast(e.message, 'error');
    }
  }
  document.addEventListener('click', (e) => {
    const bar = e.target.closest?.('.ts-bar');
    if (bar && e.target.closest('[data-ts-waiter]')) send(bar, 'waiter');
  });

  // ---------- staff queue on Zakazlar ----------
  let open = [];
  const hidden = new Set(); // resolved here, until the next poll drops them
  const onZakazlar = () => /^#\/zakazlar\b/.test(location.hash);
  function paint() {
    const content = document.getElementById('content');
    if (!content) return;
    let q = content.querySelector(':scope > .ts-queue');
    // 🍽 Ready food first (it gets cold), then the calls, oldest first.
    const list = open.filter((x) => !hidden.has(x.id) && (x.kind === 'waiter' || x.kind === 'food_ready')).sort((a, b) => (b.kind === 'food_ready') - (a.kind === 'food_ready'));
    if (!onZakazlar() || !list.length) return q?.remove();
    const t = w();
    const ready = (x) => {
      const mins = Math.floor((Date.now() - Date.parse(x.created_at)) / 60000);
      const items = Array.isArray(x.items) ? x.items : [];
      return `<article class="ts-card ts-ready k-food_ready" data-ts-req="${h(x.id)}" data-rid="${h(x.restaurant_id)}"><div class="ts-ready-h"><span class="ts-ready-badge">✅ ${h(t.ready(Number(x.table_number) || 0))}</span><small>${h(t.ago(mins))}</small></div>${items.length ? `<ul class="ts-ready-items">${items.map((i) => `<li><b>${Number(i.qty) || 1}×</b> <span>${h(i.name)}</span>${i.note ? `<em>${h(i.note)}</em>` : ''}</li>`).join('')}</ul>` : ''}<button type="button" class="ts-served" data-ts-resolve data-served>${h(t.served)}</button></article>`;
    };
    const card = (x) => {
      if (x.kind === 'food_ready') return ready(x);
      const mins = Math.floor((Date.now() - Date.parse(x.created_at)) / 60000);
      const ico = x.kind === 'food_ready' ? '🍽' : '🔔';
      return `<article class="ts-card k-${h(x.kind)}" data-ts-req="${h(x.id)}" data-rid="${h(x.restaurant_id)}"><span class="ts-card-ico" aria-hidden="true">${ico}</span><div class="ts-card-b"><b>${Number(x.table_number) ? 'Stol #' + Number(x.table_number) : '🍽'}</b><span>${h(t.k[x.kind] || t.k.waiter)}</span><small>${h(t.ago(mins))}</small></div><button type="button" class="primary ts-resolve" data-ts-resolve>${h(t.resolve)}</button></article>`;
    };
    const html = `<div class="ts-queue-h"><span class="ts-dot" aria-hidden="true"></span>${h(t.title)} <b>${list.length}</b></div><div class="ts-cards">${list.map(card).join('')}</div>`;
    if (!q) {
      q = document.createElement('section');
      q.className = 'ts-queue';
      q.setAttribute('role', 'region');
      q.setAttribute('aria-label', t.title);
      content.prepend(q);
    }
    if (q.dataset.sig !== html) {
      q.innerHTML = html;
      q.dataset.sig = html;
    }
  }
  function update(list) {
    open = Array.isArray(list) ? list : [];
    for (const id of [...hidden]) if (!open.some((x) => x.id === id)) hidden.delete(id);
    paint();
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest?.('.ts-queue [data-ts-resolve]');
    if (!b) return;
    const c = b.closest('[data-ts-req]');
    b.disabled = true;
    hidden.add(c.dataset.tsReq);
    paint();
    try {
      await call('/api/manage/growth', 'POST', { action: 'request_resolve', restaurantId: c.dataset.rid, id: c.dataset.tsReq });
      toast(b.hasAttribute('data-served') ? w().servedOk : w().resolved, 'success');
    } catch (err) {
      hidden.delete(c.dataset.tsReq);
      paint();
      toast(err.message, 'error');
    }
  });
  // The page under it is redrawn often (render()): keep the queue on top.
  const watch = () => {
    const content = document.getElementById('content');
    if (!content) return setTimeout(watch, 500);
    new MutationObserver(() => {
      if (onZakazlar() && open.length && !content.querySelector(':scope > .ts-queue')) paint();
    }).observe(content, { childList: true });
  };
  watch();
  window.addEventListener('hashchange', () => setTimeout(paint, 60));
  window.RFTableService = { clientBar, update, paint };
})();
