/*
 * 🔔 Table service from a table's QR menu, and the staff's queue.
 * Client (only with #/restaurant/<id>?table=<n>, inside the "Stol #n — Menyu" badge of public/mvp.js):
 *   RFTableService.clientBar(rid, n)  "Ofitsiant" (sends 'waiter' at once) and "Hisob" (a tiny popover: "Naqd" →
 *   'bill_cash', "Karta / Terminal" → 'bill_card'); POST /api/table-service; then "Chaqirildi ✓" and a 2-minute
 *   cooldown per button (this browser), toast "Ofitsiantga xabar yuborildi".
 * Staff (owner, manager, waiter, hostess): public/alerts.js polls /api/manage/feed every 10 s, rings and toasts new
 *   calls, and hands the open ones here — RFTableService.update(list) — shown at the top of Zakazlar as compact
 *   cards with "Bajarildi ✓" (POST /api/manage/growth request_resolve). Data: service_requests (no migration).
 */
(() => {
  'use strict';
  const L = {
    uz: { ready: (n) => (n ? `Tayyor — Stol #${n}` : 'Tayyor — olib chiqing'), served: 'Olib chiqildi ✓', servedOk: 'Stolga olib chiqildi', waiter: 'Ofitsiant', bill: 'Hisob', cash: 'Naqd', card: 'Karta / Terminal', done: 'Chaqirildi ✓', sent: 'Ofitsiantga xabar yuborildi', billSent: 'Hisob so‘raldi — ofitsiant keladi', title: 'Stollar chaqiryapti', resolve: 'Bajarildi', resolved: 'Bajarildi', ago: (m) => (m < 1 ? 'hozir' : `${m} daq oldin`), k: { food_ready: 'Taom tayyor — olib boring', waiter: 'Ofitsiant chaqiryapti', bill: 'Hisob so‘rayapti', bill_cash: 'Hisob — Naqd', bill_card: 'Hisob — Karta' } },
    ru: { ready: (n) => (n ? `Готово — Стол #${n}` : 'Готово — отнесите'), served: 'Отнесли ✓', servedOk: 'Отнесено к столу', waiter: 'Официант', bill: 'Счёт', cash: 'Наличные', card: 'Карта / терминал', done: 'Вызван ✓', sent: 'Официант получил сообщение', billSent: 'Счёт запрошен — официант подойдёт', title: 'Столы зовут', resolve: 'Готово', resolved: 'Готово', ago: (m) => (m < 1 ? 'сейчас' : `${m} мин назад`), k: { food_ready: 'Блюда готовы — отнесите', waiter: 'Зовёт официанта', bill: 'Просит счёт', bill_cash: 'Счёт — наличные', bill_card: 'Счёт — карта' } },
    en: { ready: (n) => (n ? `Ready — Table #${n}` : 'Ready — serve it'), served: 'Served ✓', servedOk: 'Served to the table', waiter: 'Waiter', bill: 'Bill', cash: 'Cash', card: 'Card / terminal', done: 'Called ✓', sent: 'The waiter got your message', billSent: 'Bill requested — the waiter is coming', title: 'Tables calling', resolve: 'Done', resolved: 'Done', ago: (m) => (m < 1 ? 'now' : `${m} min ago`), k: { food_ready: 'Food is ready — serve it', waiter: 'Calling the waiter', bill: 'Asking for the bill', bill_cash: 'Bill — cash', bill_card: 'Bill — card' } },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : null);
  const call = (path, method, b) => (typeof api === 'function' ? api(path, method, b) : fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Xato'); return d; }));
  const ICO = (d, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const BELL = ICO('<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/>');
  const RECEIPT = ICO('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>');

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
      wl = coolLeft(rid, n, 'waiter'),
      bl = coolLeft(rid, n, 'bill');
    return `<div class="ts-bar" data-ts="${h(rid)}" data-ts-n="${Number(n)}"><button type="button" class="ts-pill${wl ? ' done' : ''}" data-ts-waiter ${wl ? 'disabled' : ''}>${BELL}<span>${h(wl ? t.done : t.waiter)}</span></button><span class="ts-bill-wrap"><button type="button" class="ts-pill${bl ? ' done' : ''}" data-ts-bill aria-expanded="false" ${bl ? 'disabled' : ''}>${RECEIPT}<span>${h(bl ? t.done : t.bill)}</span></button><span class="ts-pop" role="menu" hidden><button type="button" role="menuitem" data-ts-type="bill_cash">💵 ${h(t.cash)}</button><button type="button" role="menuitem" data-ts-type="bill_card">💳 ${h(t.card)}</button></span></span></div>`;
  }
  // Buttons come back by themselves when the cooldown ends (the badge may be redrawn meanwhile).
  function rearm(bar, btn, ms) {
    setTimeout(() => {
      const b = bar.isConnected ? bar.querySelector(btn === 'waiter' ? '[data-ts-waiter]' : '[data-ts-bill]') : null;
      if (!b) return;
      b.disabled = false;
      b.classList.remove('done');
      b.querySelector('span').textContent = btn === 'waiter' ? w().waiter : w().bill;
    }, ms + 50);
  }
  async function send(bar, type) {
    const rid = bar.dataset.ts,
      n = Number(bar.dataset.tsN),
      btnName = type === 'waiter' ? 'waiter' : 'bill',
      b = bar.querySelector(btnName === 'waiter' ? '[data-ts-waiter]' : '[data-ts-bill]');
    if (coolLeft(rid, n, btnName)) return;
    b.disabled = true;
    try {
      await call('/api/table-service', 'POST', { restaurantId: rid, table: n, type });
      try {
        sessionStorage.setItem(coolKey(rid, n, btnName), String(Date.now()));
      } catch {}
      b.classList.add('done');
      b.querySelector('span').textContent = w().done;
      toast(type === 'waiter' ? w().sent : w().billSent, 'success');
      rearm(bar, btnName, COOL);
    } catch (e) {
      b.disabled = false;
      toast(e.message, 'error');
    }
  }
  const closePops = (except) => document.querySelectorAll('.ts-pop:not([hidden])').forEach((p) => p !== except && ((p.hidden = true), p.previousElementSibling?.setAttribute('aria-expanded', 'false')));
  document.addEventListener('click', (e) => {
    const bar = e.target.closest?.('.ts-bar');
    if (!bar) return closePops();
    if (e.target.closest('[data-ts-waiter]')) return send(bar, 'waiter');
    const opt = e.target.closest('[data-ts-type]');
    if (opt) {
      closePops();
      return send(bar, opt.dataset.tsType);
    }
    const bill = e.target.closest('[data-ts-bill]');
    if (bill) {
      const pop = bill.nextElementSibling;
      closePops(pop);
      pop.hidden = !pop.hidden;
      bill.setAttribute('aria-expanded', String(!pop.hidden));
      if (!pop.hidden) pop.querySelector('button')?.focus();
    }
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closePops());

  // ---------- staff queue on Zakazlar ----------
  let open = [];
  const hidden = new Set(); // resolved here, until the next poll drops them
  const onZakazlar = () => /^#\/zakazlar\b/.test(location.hash);
  function paint() {
    const content = document.getElementById('content');
    if (!content) return;
    let q = content.querySelector(':scope > .ts-queue');
    // 🍽 Ready food first (it gets cold), then the calls, oldest first.
    const list = open.filter((x) => !hidden.has(x.id)).sort((a, b) => (b.kind === 'food_ready') - (a.kind === 'food_ready'));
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
      const ico = x.kind === 'food_ready' ? '🍽' : x.kind === 'waiter' ? '🔔' : x.kind === 'bill_card' ? '💳' : x.kind === 'bill_cash' ? '💵' : '🧾';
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
