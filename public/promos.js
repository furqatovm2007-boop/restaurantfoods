/*
 * 🏷 "Aksiya va Promokodlar" (server: app/promos.ts, /api/promos).
 *  Management  #/aksiya                 owner / manager: the restaurant's promo codes (create, on/off, delete;
 *                                       % or so'm, minimum order, last day, usage limit with "uses / max")
 *                                       and Sokin soatlar (on/off, 30-minute time window, weekdays, %)
 *              #/aksiya?scope=platform  admin: platform-wide codes (every restaurant)
 *  Client      RFPromo.badge(r)         "-15% Sokin soatlar" on a restaurant card while the window is on now
 *              RFPromo.field(rid, opts) "Promokod bormi?" + "Qo‘llash" for the cart / booking checkout;
 *              RFPromo.bind(root, rid, { subtotal, onChange, booking })  checks it (POST /api/promos check):
 *                                       "✓ -15% qo‘llanildi" in emerald or the reason in red;
 *              RFPromo.code(rid)        the applied code for the order / booking request (the server checks
 *                                       it again and counts the use only when the order / booking is saved).
 */
(() => {
  'use strict';
  const L = {
    uz: { quiet: 'Sokin soatlar', have: 'Promokod bormi?', ph: 'Masalan: SAMARQAND15', apply: 'Qo‘llash', remove: 'Olib tashlash', ok: (t) => `✓ ${t} qo‘llanildi`, checking: 'Tekshirilmoqda…', bill: 'chegirma hisobda qo‘llanadi', quietNote: (p, w) => `🌙 Sokin soatlar: −${p}% (${w}) avtomatik qo‘llanadi`, discount: 'Chegirma', total: 'Jami',
      title: 'Aksiya va Promokodlar', sub: 'Promokodlar va Sokin soatlar chegirmasi', platform: 'Platforma promokodlari', platformSub: 'Barcha restoranlarda ishlaydi', codes: 'Promokodlar', add: '+ Yangi promokod', code: 'PROMOKOD', type: 'TURI', pct: 'Foiz (%)', sum: 'Summa (so‘m)', value: 'CHEGIRMA', min: 'MINIMAL BUYURTMA (SO‘M)', exp: 'AMAL QILISH MUDDATI', max: 'FOYDALANISH CHEGARASI', maxPh: '0 — cheksiz', save: 'Saqlash', cancel: 'Bekor qilish', del: 'O‘chirish', delQ: (c) => `${c} o‘chirilsinmi?`, on: 'Faol', off: 'O‘chirilgan', none: 'Hali promokod yo‘q.', uses: 'Foydalanildi', till: 'gacha', minT: 'dan', saved: 'Saqlandi', deleted: 'O‘chirildi', qT: 'Sokin soatlar', qSub: 'Tanlangan vaqtda bron va buyurtmalarga avtomatik chegirma', qOn: 'Yoqilgan', from: 'BOSHLANISHI', to: 'TUGASHI', qPct: 'CHEGIRMA (%)', days: 'Kunlar', every: 'Har kuni', back: 'Orqaga', noRest: 'Avval restoraningizni qo‘shing.', denied: 'Bu bo‘lim restoran egasi, menejeri yoki administrator uchun.', expired: 'Muddati o‘tgan', full: 'Chegaraga yetgan' },
    ru: { quiet: 'Тихие часы', have: 'Есть промокод?', ph: 'Например: SAMARQAND15', apply: 'Применить', remove: 'Убрать', ok: (t) => `✓ ${t} применено`, checking: 'Проверяем…', bill: 'скидка будет в счёте', quietNote: (p, w) => `🌙 Тихие часы: −${p}% (${w}) применяются автоматически`, discount: 'Скидка', total: 'Итого',
      title: 'Акции и промокоды', sub: 'Промокоды и скидка «Тихие часы»', platform: 'Промокоды платформы', platformSub: 'Работают во всех ресторанах', codes: 'Промокоды', add: '+ Новый промокод', code: 'ПРОМОКОД', type: 'ТИП', pct: 'Процент (%)', sum: 'Сумма (сум)', value: 'СКИДКА', min: 'МИН. ЗАКАЗ (СУМ)', exp: 'СРОК ДЕЙСТВИЯ', max: 'ЛИМИТ ИСПОЛЬЗОВАНИЙ', maxPh: '0 — без лимита', save: 'Сохранить', cancel: 'Отмена', del: 'Удалить', delQ: (c) => `Удалить ${c}?`, on: 'Активен', off: 'Выключен', none: 'Промокодов пока нет.', uses: 'Использовано', till: 'до', minT: 'от', saved: 'Сохранено', deleted: 'Удалено', qT: 'Тихие часы', qSub: 'Автоматическая скидка на брони и заказы в выбранное время', qOn: 'Включено', from: 'НАЧАЛО', to: 'КОНЕЦ', qPct: 'СКИДКА (%)', days: 'Дни', every: 'Ежедневно', back: 'Назад', noRest: 'Сначала добавьте ресторан.', denied: 'Раздел для владельца, менеджера или администратора.', expired: 'Истёк', full: 'Лимит исчерпан' },
    en: { quiet: 'Quiet hours', have: 'Have a promo code?', ph: 'For example: SAMARQAND15', apply: 'Apply', remove: 'Remove', ok: (t) => `✓ ${t} applied`, checking: 'Checking…', bill: 'taken off the bill', quietNote: (p, w) => `🌙 Quiet hours: −${p}% (${w}) applied automatically`, discount: 'Discount', total: 'Total',
      title: 'Offers and promo codes', sub: 'Promo codes and the quiet-hours discount', platform: 'Platform promo codes', platformSub: 'Valid in every restaurant', codes: 'Promo codes', add: '+ New promo code', code: 'PROMO CODE', type: 'TYPE', pct: 'Percent (%)', sum: 'Amount (UZS)', value: 'DISCOUNT', min: 'MINIMUM ORDER (UZS)', exp: 'VALID UNTIL', max: 'USAGE LIMIT', maxPh: '0 — unlimited', save: 'Save', cancel: 'Cancel', del: 'Delete', delQ: (c) => `Delete ${c}?`, on: 'On', off: 'Off', none: 'No promo codes yet.', uses: 'Used', till: 'until', minT: 'from', saved: 'Saved', deleted: 'Deleted', qT: 'Quiet hours', qSub: 'An automatic discount on bookings and orders at the chosen time', qOn: 'On', from: 'STARTS', to: 'ENDS', qPct: 'DISCOUNT (%)', days: 'Days', every: 'Every day', back: 'Back', noRest: 'Add your restaurant first.', denied: 'For the restaurant’s owner, manager or an administrator.', expired: 'Expired', full: 'Limit reached' },
  };
  const DAYS = { uz: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'], ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ' + (lang() === 'ru' ? 'сум' : lang() === 'en' ? 'UZS' : 'so‘m');
  const say = (m, type) => (window.RFToast ? window.RFToast.show(m, type) : alert(m));
  const call = (path, method, body) => (typeof api === 'function' ? api(path, method, body) : fetch(path, { method: method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Xato'); return d; }));
  const ICO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>';

  // ---------- Sokin soatlar on the client (Tashkent time, the same rule as app/promos.ts quietAt) ----------
  function quietAt(q, ms = Date.now()) {
    if (!q) return 0;
    const local = new Date(ms + 5 * 3600000),
      day = (local.getUTCDay() + 6) % 7,
      min = local.getUTCHours() * 60 + local.getUTCMinutes();
    const m = (s) => Number(String(s).slice(0, 2)) * 60 + Number(String(s).slice(3, 5));
    const s = m(q.start),
      e = m(q.end),
      days = q.days || [];
    const inside = s < e ? days.includes(day) && min >= s && min < e : (days.includes(day) && min >= s) || (days.includes((day + 6) % 7) && min < e);
    return inside ? Number(q.percent) || 0 : 0;
  }
  const quietOfR = (rid) => (typeof state !== 'undefined' ? state.catalog?.find((x) => x.id === rid)?.quiet_hours : null) || null;
  /** The pill on a restaurant card: "-15% Sokin soatlar" while the window is on. */
  function badge(r) {
    const p = quietAt(r?.quiet_hours);
    return p ? `<span class="rf-quiet-badge" title="${h(r.quiet_hours.start)}–${h(r.quiet_hours.end)}">−${p}% ${h(w('quiet'))}</span>` : '';
  }

  // ---------- promo field (cart / checkout) ----------
  const applied = new Map(); // rid → { code, type, value, discount }
  const code = (rid) => applied.get(rid)?.code || '';
  function field(rid, opts = {}) {
    const a = applied.get(rid);
    const q = quietOfR(rid),
      qp = q ? quietAt(q, opts.at || Date.now()) : 0;
    return `<div class="rf-promo" data-promo="${h(rid)}">${qp ? `<p class="rf-promo-quiet">${h(w('quietNote')(qp, q.start + '–' + q.end))}</p>` : ''}<details class="rf-promo-box" ${a ? 'open' : ''}><summary>${ICO}<span>${h(w('have'))}</span></summary><div class="rf-promo-row"><input type="text" data-promo-input autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="${h(w('ph'))}" value="${h(a?.code || '')}" ${a ? 'readonly' : ''} aria-label="${h(w('have'))}"><button type="button" class="${a ? 'quiet' : 'primary'}" data-promo-apply>${h(a ? w('remove') : w('apply'))}</button></div><p class="rf-promo-msg${a ? ' ok' : ''}" data-promo-msg role="status">${a ? h(w('ok')(a.type === 'percent' ? `−${a.value}%` : `−${money(a.discount)}`)) + (opts.booking ? ` · ${h(w('bill'))}` : '') : ''}</p></div></details></div>`;
  }
  /** Wires a field drawn by field(): checks the code on "Qo‘llash", Enter or removes it. */
  function bind(root, rid, { subtotal = () => 0, onChange = () => {}, booking = false } = {}) {
    const box = root?.querySelector(`[data-promo="${CSS.escape(rid)}"]`);
    if (!box) return;
    const input = box.querySelector('[data-promo-input]'),
      btn = box.querySelector('[data-promo-apply]'),
      msg = box.querySelector('[data-promo-msg]');
    input.oninput = () => {
      const pos = input.selectionStart;
      input.value = input.value.toUpperCase().replace(/\s+/g, '');
      input.setSelectionRange?.(pos, pos);
      msg.className = 'rf-promo-msg';
      msg.textContent = '';
    };
    const run = async () => {
      if (applied.has(rid)) {
        applied.delete(rid);
        input.readOnly = false;
        input.value = '';
        btn.textContent = w('apply');
        btn.className = 'primary';
        msg.className = 'rf-promo-msg';
        msg.textContent = '';
        return onChange(null);
      }
      const c = input.value.trim().toUpperCase();
      if (!c) return input.focus();
      btn.disabled = true;
      msg.className = 'rf-promo-msg';
      msg.textContent = w('checking');
      try {
        // A booking's fixed-amount code keeps its minimum for the bill; a % code is checked against the dishes.
        const d = await call('/api/promos', 'POST', { action: 'check', restaurantId: rid, code: c, subtotal: booking ? Math.max(subtotal(), 0) || 0 : subtotal() });
        const a = { code: d.code, type: d.type, value: d.value, discount: d.discount, minOrder: d.minOrder };
        applied.set(rid, a);
        input.value = d.code;
        input.readOnly = true;
        btn.textContent = w('remove');
        btn.className = 'quiet';
        msg.className = 'rf-promo-msg ok';
        msg.textContent = w('ok')(a.type === 'percent' ? `−${a.value}%` : `−${money(a.discount || a.value)}`) + (booking ? ` · ${w('bill')}` : '');
        onChange(a);
      } catch (e) {
        msg.className = 'rf-promo-msg err';
        msg.textContent = '✕ ' + (e.message || e);
      }
      btn.disabled = false;
    };
    btn.onclick = run;
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        run();
      }
    };
  }
  /** The discount on this subtotal now: the applied code or Sokin soatlar (whichever is more), as the server does. */
  function discountOn(rid, subtotal) {
    const a = applied.get(rid);
    const byCode = a ? (a.type === 'percent' ? Math.round((subtotal * a.value) / 100) : Math.min(subtotal, a.value)) : 0;
    const qp = quietAt(quietOfR(rid));
    const byQuiet = Math.round((subtotal * qp) / 100);
    return byQuiet > byCode ? { amount: byQuiet, label: `🌙 ${w('quiet')} (−${qp}%)` } : byCode ? { amount: byCode, label: `🏷 ${a.code}${a.type === 'percent' ? ` (−${a.value}%)` : ''}` } : { amount: 0, label: '' };
  }
  const clear = (rid) => applied.delete(rid);

  // ---------- management ----------
  const SLOTS = Array.from({ length: 48 }, (_, i) => String(Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'));
  async function placeOf() {
    const u = typeof state !== 'undefined' ? state.user : null;
    if (!u) return null;
    if (u.role === 'restaurant_owner' || u.role === 'admin') {
      const d = await call('/api/manage').catch(() => null);
      const list = d?.restaurants || [];
      const r = list.find((x) => x.id === state.managedRestaurant) || list[0];
      if (r) return { id: r.id, name: r.name };
    }
    const staff = (u.staff || []).filter((m) => m.role === 'manager');
    let saved = '';
    try {
      saved = localStorage.getItem('rf-staff-restaurant') || '';
    } catch {}
    const m = staff.find((x) => x.restaurantId === saved) || staff[0];
    return m ? { id: m.restaurantId, name: m.name } : null;
  }
  const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  function promoForm(p) {
    const x = p || { code: '', type: 'percent', value: '', minOrder: '', expires: '', maxUses: '' };
    return `<form class="form rf-promo-form" data-promo-form novalidate><input type="hidden" name="original" value="${h(p?.code || '')}"><label>${h(w('code'))}<input name="code" required minlength="3" maxlength="20" autocapitalize="characters" spellcheck="false" placeholder="SAMARQAND15" value="${h(x.code)}"></label><div class="rf-promo-type" role="radiogroup" aria-label="${h(w('type'))}"><label><input type="radio" name="type" value="percent" ${x.type !== 'amount' ? 'checked' : ''}><span>% ${h(w('pct'))}</span></label><label><input type="radio" name="type" value="amount" ${x.type === 'amount' ? 'checked' : ''}><span>${h(w('sum'))}</span></label></div><div class="two"><label>${h(w('value'))}<input name="value" type="number" inputmode="numeric" required min="1" value="${h(x.value)}"></label><label>${h(w('min'))}<input name="minOrder" type="number" inputmode="numeric" min="0" step="1000" value="${h(x.minOrder || '')}"></label></div><div class="two"><label>${h(w('exp'))}<input name="expires" type="date" min="${today()}" value="${h(x.expires)}"></label><label>${h(w('max'))}<input name="maxUses" type="number" inputmode="numeric" min="0" placeholder="${h(w('maxPh'))}" value="${h(x.maxUses || '')}"></label></div><p class="form-message" data-promo-msg role="status"></p><div class="rf-promo-form-act"><button type="button" class="quiet" data-promo-cancel>${h(w('cancel'))}</button><button class="primary">${h(w('save'))}</button></div></form>`;
  }
  function quietForm(q) {
    const x = q || { enabled: false, start: '14:00', end: '17:00', percent: 15, days: [0, 1, 2, 3, 4] };
    const opts = (cur) => SLOTS.map((s) => `<option value="${s}" ${s === cur ? 'selected' : ''}>${s}</option>`).join('');
    const every = x.days.length === 7;
    return `<section class="rf-promo-card rf-quiet" data-quiet><div class="rf-promo-card-h"><div><h2>🌙 ${h(w('qT'))}</h2><p class="muted">${h(w('qSub'))}</p></div><label class="rf-promo-switch"><input type="checkbox" class="rf-switch" data-quiet-on ${x.enabled ? 'checked' : ''}><span>${h(w('qOn'))}</span></label></div><fieldset class="hours-pick"><div class="hours-modes"><button type="button" class="hours-chip" data-quiet-every aria-pressed="${every}">${h(w('every'))}</button></div><div class="hours-days" role="group" aria-label="${h(w('days'))}">${(DAYS[lang()] || DAYS.uz).map((d, i) => `<button type="button" class="hours-day" data-quiet-day="${i}" aria-pressed="${x.days.includes(i)}">${h(d)}</button>`).join('')}</div><div class="two hours-times"><label>${h(w('from'))}<select data-quiet-start>${opts(x.start)}</select></label><label>${h(w('to'))}<select data-quiet-end>${opts(x.end)}</select></label></div><label>${h(w('qPct'))}<input type="number" inputmode="numeric" min="1" max="90" data-quiet-pct value="${h(x.percent)}"></label></fieldset><p class="form-message" data-quiet-msg role="status"></p><button type="button" class="primary" data-quiet-save>${h(w('save'))}</button></section>`;
  }
  async function managePage(seq) {
    if (typeof page !== 'function') return;
    const platform = new URLSearchParams(location.hash.split('?')[1] || '').get('scope') === 'platform';
    page(w('title'), `<div class="adm-root rf-promo-admin"><div class="adm-subhead"><a class="adm-back" href="#/manage">← ${h(w('back'))}</a></div><h1 class="adm-title"><span class="adm-ico amber">${ICO}</span><span>${h(platform ? w('platform') : w('title'))}</span></h1><p class="muted">${h(platform ? w('platformSub') : w('sub'))}</p><div data-promo-root><p class="muted">…</p></div></div>`);
    const root = document.querySelector('[data-promo-root]');
    let q = '',
      place = null;
    if (platform) {
      if (state.user?.role !== 'admin') return (root.innerHTML = `<p class="notice">${h(w('denied'))}</p>`);
      q = 'scope=platform';
    } else {
      place = await placeOf().catch(() => null);
      if (typeof state !== 'undefined' && seq !== state.seq) return;
      if (!place) return (root.innerHTML = `<p class="notice">${h(w('noRest'))}</p>`);
      q = 'restaurantId=' + encodeURIComponent(place.id);
    }
    let data;
    try {
      data = await call('/api/promos?' + q);
    } catch (e) {
      return (root.innerHTML = `<p class="notice">${h(/403|ruxsat/i.test(e.message) ? w('denied') : e.message)}</p>`);
    }
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    const target = platform ? { scope: 'platform' } : { restaurantId: place.id };
    let editing = null;
    const row = (p) => {
      const expired = p.expires && p.expires < today(),
        full = p.maxUses && p.uses >= p.maxUses;
      return `<article class="rf-promo-item${p.active && !expired && !full ? '' : ' off'}" data-code="${h(p.code)}"><div class="rf-promo-item-b"><b class="rf-promo-code">${h(p.code)}</b><span class="rf-promo-val">${p.type === 'percent' ? `−${p.value}%` : `−${money(p.value)}`}</span><small>${[p.minOrder ? `${money(p.minOrder)} ${w('minT')}` : '', p.expires ? `${p.expires} ${w('till')}` : '', `${w('uses')}: ${p.uses}${p.maxUses ? ' / ' + p.maxUses : ''}`, expired ? '⚠ ' + w('expired') : '', full ? '⚠ ' + w('full') : ''].filter(Boolean).map(h).join(' · ')}</small></div><div class="rf-promo-item-act"><label class="rf-promo-switch"><input type="checkbox" class="rf-switch" data-promo-active ${p.active ? 'checked' : ''}><span>${h(p.active ? w('on') : w('off'))}</span></label><button type="button" class="quiet" data-promo-edit>✎</button><button type="button" class="quiet danger" data-promo-del aria-label="${h(w('del'))}">${h(w('del'))}</button></div></article>`;
    };
    const draw = () => {
      root.innerHTML = `${platform ? '' : quietForm(data.quiet)}<section class="rf-promo-card"><div class="rf-promo-card-h"><h2>🏷 ${h(w('codes'))}</h2>${editing ? '' : `<button type="button" class="primary" data-promo-new>${h(w('add'))}</button>`}</div>${editing ? promoForm(editing.code ? editing : null) : ''}<div class="rf-promo-items">${data.promos.length ? data.promos.map(row).join('') : `<p class="muted">${h(w('none'))}</p>`}</div></section>`;
      bindQuiet();
      bindForm();
    };
    function bindQuiet() {
      const s = root.querySelector('[data-quiet]');
      if (!s) return;
      const sync = () => s.querySelector('[data-quiet-every]').setAttribute('aria-pressed', String(s.querySelectorAll('[data-quiet-day][aria-pressed="true"]').length === 7));
      s.onclick = async (e) => {
        const d = e.target.closest('[data-quiet-day]');
        if (d) return d.setAttribute('aria-pressed', String(d.getAttribute('aria-pressed') !== 'true')), sync();
        if (e.target.closest('[data-quiet-every]')) return s.querySelectorAll('[data-quiet-day]').forEach((x) => x.setAttribute('aria-pressed', 'true')), sync();
        if (!e.target.closest('[data-quiet-save]')) return;
        const msg = s.querySelector('[data-quiet-msg]');
        try {
          const quiet = { enabled: s.querySelector('[data-quiet-on]').checked, start: s.querySelector('[data-quiet-start]').value, end: s.querySelector('[data-quiet-end]').value, percent: Number(s.querySelector('[data-quiet-pct]').value), days: [...s.querySelectorAll('[data-quiet-day][aria-pressed="true"]')].map((x) => Number(x.dataset.quietDay)) };
          data.quiet = (await call('/api/promos', 'POST', { action: 'quiet', ...target, quiet })).quiet;
          msg.textContent = '';
          say(w('saved'), 'success');
          if (typeof state !== 'undefined') state.catalogAt = 0;
        } catch (err) {
          msg.textContent = err.message;
        }
      };
    }
    function bindForm() {
      const f = root.querySelector('[data-promo-form]');
      if (!f) return;
      const value = f.elements.value;
      const limits = () => {
        const pct = f.elements.type.value !== 'amount';
        value.max = pct ? 90 : 10000000;
        value.min = pct ? 1 : 1000;
        value.step = pct ? 1 : 1000;
      };
      f.querySelectorAll('[name=type]').forEach((x) => (x.onchange = limits));
      limits();
      f.elements.code.oninput = () => (f.elements.code.value = f.elements.code.value.toUpperCase().replace(/\s+/g, ''));
      f.querySelector('[data-promo-cancel]').onclick = () => ((editing = null), draw());
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!f.reportValidity()) return;
        const b = Object.fromEntries(new FormData(f));
        const btn = f.querySelector('button.primary');
        btn.disabled = true;
        try {
          data.promos = (await call('/api/promos', 'POST', { action: 'save', ...target, promo: { original: b.original || undefined, code: b.code, type: b.type, value: Number(b.value), minOrder: b.minOrder ? Number(b.minOrder) : 0, expires: b.expires || '', maxUses: b.maxUses ? Number(b.maxUses) : 0, active: editing?.code ? editing.active : true } })).promos;
          say(w('saved'), 'success');
          editing = null;
          draw();
        } catch (err) {
          f.querySelector('[data-promo-msg]').textContent = err.message;
          btn.disabled = false;
        }
      };
      f.elements.code.focus({ preventScroll: true });
    }
    root.addEventListener('click', async (e) => {
      if (e.target.closest('[data-promo-new]')) {
        editing = {};
        return draw();
      }
      const it = e.target.closest('[data-code]');
      if (!it) return;
      const p = data.promos.find((x) => x.code === it.dataset.code);
      if (e.target.closest('[data-promo-edit]')) {
        editing = p;
        draw();
        return root.querySelector('[data-promo-form]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      if (e.target.closest('[data-promo-del]')) {
        if (!confirm(w('delQ')(p.code))) return;
        try {
          data.promos = (await call('/api/promos', 'POST', { action: 'delete', ...target, code: p.code })).promos;
          say(w('deleted'), 'success');
        } catch (err) {
          say(err.message, 'error');
        }
        draw();
      }
    });
    root.addEventListener('change', async (e) => {
      const t = e.target.closest('[data-promo-active]');
      if (!t) return;
      t.disabled = true;
      try {
        data.promos = (await call('/api/promos', 'POST', { action: 'toggle', ...target, code: t.closest('[data-code]').dataset.code, active: t.checked })).promos;
      } catch (err) {
        say(err.message, 'error');
      }
      draw();
    });
    draw();
  }

  window.RFPromo = { badge, field, bind, code, discountOn, quietAt, clear, managePage, ICO };
})();
