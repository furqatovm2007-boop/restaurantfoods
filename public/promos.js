/*
 * 🏷 Promo codes — platform-funded, marketplace model (server: app/promos.ts, /api/promos).
 *  Admin       #/aksiya?scope=platform  RFPromo.managePage: create / edit / on-off / delete; % with "Maksimal
 *                                       chegirma" or so'm, minimum order, all or chosen restaurants, 1 use per
 *                                       customer (Telegram ID), first order only, usage limit, budget, last day;
 *                                       live "Ishlatildi: 14 / 100 · Sarflangan byudjet: …" and auto-stop state
 *  Owner       #/sokin                  RFPromo.quietPage: only the restaurant's own Sokin soatlar
 *              RFPromo.ownerMoney(o)    Zakazlar: "Restoran summasi" + "Chegirma RestaurantFoods hisobidan (−…)"
 *  Client      RFPromo.badge(r)         "-15% Sokin soatlar" on a restaurant card while the window is on now
 *              RFPromo.field(rid, opts) "Promokod bormi?" + "Qo‘llash" in the order checkout (a booking shows
 *                                       only Sokin soatlar); RFPromo.bind checks it (POST /api/promos check):
 *                                       "✓ Promokod (FIRST20): −25 000 so‘m" or the reason; a once-per-customer
 *                                       code opens the Telegram sign-in first (public/tg-auth.js);
 *              RFPromo.code(rid)        the applied code for the order (the server checks it again and claims
 *                                       the use, the spend and the customer's redemption when it is saved).
 */
(() => {
  'use strict';
  const L = {
    uz: { ownSum: 'Restoran summasi', ownPays: 'Mijoz to‘laydi', line: (c) => `Promokod (${c})`, tg: 'Bu promokod har bir mijozga bir marta — Telegram orqali kiring.', quiet: 'Sokin soatlar', have: 'Promokod bormi?', ph: 'Masalan: SAMARQAND15', apply: 'Qo‘llash', remove: 'Olib tashlash', ok: (t) => `✓ ${t} qo‘llanildi`, checking: 'Tekshirilmoqda…', bill: 'chegirma hisobda qo‘llanadi', quietNote: (p, w) => `🌙 Sokin soatlar: −${p}% (${w}) avtomatik qo‘llanadi`, discount: 'Chegirma', total: 'Jami',
      title: 'Aksiya va Promokodlar', sub: 'Promokodlar va Sokin soatlar chegirmasi', platform: 'Platforma promokodlari', platformSub: 'Barcha restoranlarda ishlaydi', codes: 'Promokodlar', add: '+ Yangi promokod', code: 'PROMOKOD', type: 'TURI', pct: 'Foiz (%)', sum: 'Summa (so‘m)', value: 'CHEGIRMA', min: 'MINIMAL BUYURTMA (SO‘M)', exp: 'AMAL QILISH MUDDATI', max: 'FOYDALANISH CHEGARASI', maxPh: '0 — cheksiz', save: 'Saqlash', cancel: 'Bekor qilish', del: 'O‘chirish', delQ: (c) => `${c} o‘chirilsinmi?`, on: 'Faol', off: 'O‘chirilgan', none: 'Hali promokod yo‘q.', uses: 'Foydalanildi', till: 'gacha', minT: 'dan', saved: 'Saqlandi', deleted: 'O‘chirildi', qT: 'Sokin soatlar', qSub: 'Tanlangan vaqtda bron va buyurtmalarga avtomatik chegirma', qOn: 'Yoqilgan', from: 'BOSHLANISHI', to: 'TUGASHI', qPct: 'CHEGIRMA (%)', days: 'Kunlar', every: 'Har kuni', back: 'Orqaga', noRest: 'Avval restoraningizni qo‘shing.', denied: 'Bu bo‘lim restoran egasi, menejeri yoki administrator uchun.', expired: 'Muddati o‘tgan', full: 'Chegaraga yetgan' },
    ru: { ownSum: 'Сумма ресторана', ownPays: 'Клиент платит', line: (c) => `Промокод (${c})`, tg: 'Промокод — один раз на клиента: войдите через Telegram.', quiet: 'Тихие часы', have: 'Есть промокод?', ph: 'Например: SAMARQAND15', apply: 'Применить', remove: 'Убрать', ok: (t) => `✓ ${t} применено`, checking: 'Проверяем…', bill: 'скидка будет в счёте', quietNote: (p, w) => `🌙 Тихие часы: −${p}% (${w}) применяются автоматически`, discount: 'Скидка', total: 'Итого',
      title: 'Акции и промокоды', sub: 'Промокоды и скидка «Тихие часы»', platform: 'Промокоды платформы', platformSub: 'Работают во всех ресторанах', codes: 'Промокоды', add: '+ Новый промокод', code: 'ПРОМОКОД', type: 'ТИП', pct: 'Процент (%)', sum: 'Сумма (сум)', value: 'СКИДКА', min: 'МИН. ЗАКАЗ (СУМ)', exp: 'СРОК ДЕЙСТВИЯ', max: 'ЛИМИТ ИСПОЛЬЗОВАНИЙ', maxPh: '0 — без лимита', save: 'Сохранить', cancel: 'Отмена', del: 'Удалить', delQ: (c) => `Удалить ${c}?`, on: 'Активен', off: 'Выключен', none: 'Промокодов пока нет.', uses: 'Использовано', till: 'до', minT: 'от', saved: 'Сохранено', deleted: 'Удалено', qT: 'Тихие часы', qSub: 'Автоматическая скидка на брони и заказы в выбранное время', qOn: 'Включено', from: 'НАЧАЛО', to: 'КОНЕЦ', qPct: 'СКИДКА (%)', days: 'Дни', every: 'Ежедневно', back: 'Назад', noRest: 'Сначала добавьте ресторан.', denied: 'Раздел для владельца, менеджера или администратора.', expired: 'Истёк', full: 'Лимит исчерпан' },
    en: { ownSum: 'Restaurant sum', ownPays: 'The guest pays', line: (c) => `Promo code (${c})`, tg: 'This code is once per customer — sign in with Telegram.', quiet: 'Quiet hours', have: 'Have a promo code?', ph: 'For example: SAMARQAND15', apply: 'Apply', remove: 'Remove', ok: (t) => `✓ ${t} applied`, checking: 'Checking…', bill: 'taken off the bill', quietNote: (p, w) => `🌙 Quiet hours: −${p}% (${w}) applied automatically`, discount: 'Discount', total: 'Total',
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
    const quietNote = qp ? `<p class="rf-promo-quiet">${h(w('quietNote')(qp, q.start + '–' + q.end))}</p>` : '';
    // Platform promo codes are for online orders only (app/promos.ts): a booking shows just Sokin soatlar.
    if (opts.booking) return quietNote ? `<div class="rf-promo">${quietNote}</div>` : '';
    return `<div class="rf-promo" data-promo="${h(rid)}">${quietNote}<details class="rf-promo-box" ${a ? 'open' : ''}><summary>${ICO}<span>${h(w('have'))}</span></summary><div class="rf-promo-row"><input type="text" data-promo-input autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="${h(w('ph'))}" value="${h(a?.code || '')}" ${a ? 'readonly' : ''} aria-label="${h(w('have'))}"><button type="button" class="${a ? 'quiet' : 'primary'}" data-promo-apply>${h(a ? w('remove') : w('apply'))}</button></div><p class="rf-promo-msg${a ? ' ok' : ''}" data-promo-msg role="status">${a ? h(w('ok')(`${w('line')(a.code)}: −${money(a.discount)}`)) : ''}</p></div></details></div>`;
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
        const ask = () => call('/api/promos', 'POST', { action: 'check', restaurantId: rid, code: c, subtotal: subtotal() });
        let d;
        try {
          d = await ask();
        } catch (err) {
          // "Har bir mijozga 1 marta": the code needs the guest's verified Telegram ID — sign in, then check again.
          if (!/PROMO_TELEGRAM_REQUIRED/.test(err.message)) throw err;
          if (!window.RFTgAuth || !(await window.RFTgAuth.open())) throw new Error(w('tg'));
          d = await ask();
        }
        const a = { code: d.code, type: d.type, value: d.value, maxDiscount: d.maxDiscount || 0, discount: d.discount, minOrder: d.minOrder };
        applied.set(rid, a);
        input.value = d.code;
        input.readOnly = true;
        btn.textContent = w('remove');
        btn.className = 'quiet';
        msg.className = 'rf-promo-msg ok';
        msg.textContent = w('ok')(`${w('line')(a.code)}: −${money(a.discount)}`);
        onChange(a);
      } catch (e) {
        msg.className = 'rf-promo-msg err';
        msg.textContent = '✕ ' + (/PROMO_TELEGRAM_REQUIRED/.test(e.message) ? w('tg') : e.message || e);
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
    // The server's rule (app/promos.ts promoDiscount): a percent capped by maxDiscount, never above the dishes.
    const byCode = a ? Math.min(subtotal, a.type === 'percent' ? Math.min(Math.round((subtotal * a.value) / 100), a.maxDiscount || Infinity) : a.value) : 0;
    const qp = quietAt(quietOfR(rid));
    const byQuiet = Math.round((subtotal * qp) / 100);
    return byQuiet > byCode ? { amount: byQuiet, label: `🌙 ${w('quiet')} (−${qp}%)` } : byCode ? { amount: byCode, label: `🏷 ${w('line')(a.code)}` } : { amount: 0, label: '' };
  }
  const clear = (rid) => applied.delete(rid);

  // ---------- management ----------
  // Platform codes (admin, #/aksiya?scope=platform) — RestaurantFoods pays the discount; the owner's own
  // Sokin soatlar live on #/sokin (quietPage).
  const M = {
    uz: { title: 'Promokodlar', sub: 'Platforma hisobidan chegirmalar: restoran summasi 100% saqlanadi', add: '+ Yangi promokod', code: 'PROMOKOD', type: 'CHEGIRMA TURI', pct: 'Foiz (%)', sum: 'Summa (so‘m)', value: 'CHEGIRMA', cap: 'MAKSIMAL CHEGIRMA, SO‘M', capHint: 'Foizli promokod uchun majburiy', min: 'MINIMAL BUYURTMA, SO‘M', scope: 'QAYSI RESTORANLAR', all: 'Barcha restoranlar', chosen: 'Tanlangan restoranlar', rules: 'SUIISTE’MOLGA QARSHI', once: 'Har bir mijozga 1 marta', onceHint: 'Tasdiqlangan Telegram ID bo‘yicha', first: 'Faqat birinchi buyurtma uchun', limits: 'BYUDJET VA MUDDAT', maxUses: 'UMUMIY FOYDALANISH LIMITI', budget: 'PLATFORMA BYUDJETI, SO‘M', unlimited: '0 — cheksiz', exp: 'AMAL QILISH MUDDATI', autoStop: 'Limit yoki byudjet tugashi bilan promokod avtomatik to‘xtaydi.', save: 'Saqlash', cancel: 'Bekor qilish', del: 'O‘chirish', delQ: (c) => `${c} o‘chirilsinmi?`, on: 'Faol', off: 'O‘chirilgan', stopB: 'Byudjet tugadi', stopU: 'Limit tugadi', expired: 'Muddati o‘tgan', none: 'Hali promokod yo‘q.', used: 'Ishlatildi', spent: 'Sarflangan byudjet', upTo: 'max', minT: 'dan', till: 'gacha', rest: (n) => `${n} ta restoran`, saved: 'Saqlandi', deleted: 'O‘chirildi', back: 'Orqaga', denied: 'Promokodlarni faqat RestaurantFoods administratori boshqaradi.', tot: 'Jami sarflangan', totUses: 'Jami ishlatilgan', activeN: 'Faol promokodlar', funded: 'Chegirma RestaurantFoods hisobidan', qTitle: 'Sokin soatlar', qPage: 'Bo‘sh soatlarda restoraningizning o‘z chegirmasi. Promokodlarni RestaurantFoods o‘zi boshqaradi va ularning chegirmasi platforma hisobidan.', noRest: 'Avval restoraningizni qo‘shing.', qDenied: 'Bu bo‘lim restoran egasi yoki menejeri uchun.' },
    ru: { title: 'Промокоды', sub: 'Скидки за счёт платформы: сумма ресторана сохраняется 100%', add: '+ Новый промокод', code: 'ПРОМОКОД', type: 'ТИП СКИДКИ', pct: 'Процент (%)', sum: 'Сумма (сум)', value: 'СКИДКА', cap: 'МАКС. СКИДКА, СУМ', capHint: 'Обязательно для процентного промокода', min: 'МИН. ЗАКАЗ, СУМ', scope: 'РЕСТОРАНЫ', all: 'Все рестораны', chosen: 'Выбранные рестораны', rules: 'ЗАЩИТА ОТ ЗЛОУПОТРЕБЛЕНИЙ', once: '1 раз на клиента', onceHint: 'По подтверждённому Telegram ID', first: 'Только для первого заказа', limits: 'БЮДЖЕТ И СРОК', maxUses: 'ОБЩИЙ ЛИМИТ ИСПОЛЬЗОВАНИЙ', budget: 'БЮДЖЕТ ПЛАТФОРМЫ, СУМ', unlimited: '0 — без лимита', exp: 'СРОК ДЕЙСТВИЯ', autoStop: 'Промокод автоматически останавливается, когда исчерпан лимит или бюджет.', save: 'Сохранить', cancel: 'Отмена', del: 'Удалить', delQ: (c) => `Удалить ${c}?`, on: 'Активен', off: 'Выключен', stopB: 'Бюджет исчерпан', stopU: 'Лимит исчерпан', expired: 'Истёк', none: 'Промокодов пока нет.', used: 'Использовано', spent: 'Потрачено из бюджета', upTo: 'макс.', minT: 'от', till: 'до', rest: (n) => `ресторанов: ${n}`, saved: 'Сохранено', deleted: 'Удалено', back: 'Назад', denied: 'Промокодами управляет только администратор RestaurantFoods.', tot: 'Всего потрачено', totUses: 'Всего использований', activeN: 'Активные промокоды', funded: 'Скидка за счёт RestaurantFoods', qTitle: 'Тихие часы', qPage: 'Собственная скидка ресторана в спокойные часы. Промокодами управляет RestaurantFoods, их скидку оплачивает платформа.', noRest: 'Сначала добавьте ресторан.', qDenied: 'Раздел для владельца или менеджера ресторана.' },
    en: { title: 'Promo codes', sub: 'Platform-funded discounts: the restaurant keeps 100% of its sum', add: '+ New promo code', code: 'PROMO CODE', type: 'DISCOUNT TYPE', pct: 'Percent (%)', sum: 'Amount (UZS)', value: 'DISCOUNT', cap: 'MAX DISCOUNT, UZS', capHint: 'Required for a percent code', min: 'MINIMUM ORDER, UZS', scope: 'RESTAURANTS', all: 'All restaurants', chosen: 'Chosen restaurants', rules: 'ANTI-ABUSE', once: 'Once per customer', onceHint: 'By verified Telegram ID', first: 'First order only', limits: 'BUDGET AND EXPIRY', maxUses: 'TOTAL USAGE LIMIT', budget: 'PLATFORM BUDGET, UZS', unlimited: '0 — unlimited', exp: 'VALID UNTIL', autoStop: 'The code stops by itself once its usage limit or budget runs out.', save: 'Save', cancel: 'Cancel', del: 'Delete', delQ: (c) => `Delete ${c}?`, on: 'On', off: 'Off', stopB: 'Budget used up', stopU: 'Limit reached', expired: 'Expired', none: 'No promo codes yet.', used: 'Used', spent: 'Budget spent', upTo: 'max', minT: 'from', till: 'until', rest: (n) => `${n} restaurants`, saved: 'Saved', deleted: 'Deleted', back: 'Back', denied: 'Only the RestaurantFoods administrator manages promo codes.', tot: 'Total spent', totUses: 'Total uses', activeN: 'Active codes', funded: 'Discount paid by RestaurantFoods', qTitle: 'Quiet hours', qPage: 'Your restaurant’s own discount for slow hours. RestaurantFoods manages promo codes and pays their discount.', noRest: 'Add your restaurant first.', qDenied: 'For the restaurant’s owner or manager.' },
  };
  const m = (k) => (M[lang()] || M.uz)[k];
  const MOON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  const SLOTS = Array.from({ length: 48 }, (_, i) => String(Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'));
  async function placeOf() {
    const u = typeof state !== 'undefined' ? state.user : null;
    if (!u) return null;
    if (u.role === 'restaurant_owner') {
      const d = await call('/api/manage').catch(() => null);
      const list = d?.restaurants || [];
      const r = list.find((x) => x.id === state.managedRestaurant) || list[0];
      if (r) return { id: r.id, name: r.name };
    }
    const staff = (u.staff || []).filter((x) => x.role === 'manager');
    let saved = '';
    try {
      saved = localStorage.getItem('rf-staff-restaurant') || '';
    } catch {}
    const x = staff.find((s) => s.restaurantId === saved) || staff[0];
    return x ? { id: x.restaurantId, name: x.name } : null;
  }
  const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const num = (v) => (v === '' || v == null ? 0 : Number(v));
  function promoForm(p, rests) {
    const x = p || { code: '', type: 'percent', value: '', maxDiscount: '', minOrder: '', restaurants: [], onePerUser: true, firstOrderOnly: false, expires: '', maxUses: '', maxBudget: '' };
    const chosen = new Set(x.restaurants || []),
      scopeAll = !chosen.size;
    const chk = (name, on, label, hint) => `<label class="rf-promo-check"><input type="checkbox" class="rf-switch" name="${name}" ${on ? 'checked' : ''}><span><b>${h(label)}</b>${hint ? `<small>${h(hint)}</small>` : ''}</span></label>`;
    return `<form class="form rf-promo-form" data-promo-form novalidate><input type="hidden" name="original" value="${h(p?.code || '')}">
<label>${h(m('code'))}<input name="code" required minlength="3" maxlength="20" autocapitalize="characters" spellcheck="false" placeholder="SAMARQAND20" value="${h(x.code)}"></label>
<p class="rf-promo-lbl">${h(m('type'))}</p><div class="rf-promo-type" role="radiogroup" aria-label="${h(m('type'))}"><label><input type="radio" name="type" value="percent" ${x.type !== 'amount' ? 'checked' : ''}><span>% ${h(m('pct'))}</span></label><label><input type="radio" name="type" value="amount" ${x.type === 'amount' ? 'checked' : ''}><span>${h(m('sum'))}</span></label></div>
<div class="two"><label>${h(m('value'))}<input name="value" type="number" inputmode="numeric" required min="1" value="${h(x.value)}"></label><label data-cap>${h(m('cap'))}<input name="maxDiscount" type="number" inputmode="numeric" min="1000" step="1000" placeholder="30000" value="${h(x.maxDiscount || '')}"><small class="muted">${h(m('capHint'))}</small></label></div>
<label>${h(m('min'))}<input name="minOrder" type="number" inputmode="numeric" min="0" step="1000" value="${h(x.minOrder || '')}"></label>
<fieldset class="rf-promo-fs"><legend>${h(m('scope'))}</legend><div class="rf-promo-type" role="radiogroup"><label><input type="radio" name="scope" value="all" ${scopeAll ? 'checked' : ''}><span>${h(m('all'))}</span></label><label><input type="radio" name="scope" value="chosen" ${scopeAll ? '' : 'checked'}><span>${h(m('chosen'))}</span></label></div><div class="rf-promo-rests" data-rests ${scopeAll ? 'hidden' : ''}>${rests.map((r) => `<label class="cuisine-chip"><input type="checkbox" data-rest value="${h(r.id)}" ${chosen.has(r.id) ? 'checked' : ''}><span>${h(r.name)}</span></label>`).join('')}</div></fieldset>
<fieldset class="rf-promo-fs"><legend>${h(m('rules'))}</legend>${chk('onePerUser', x.onePerUser !== false, m('once'), m('onceHint'))}${chk('firstOrderOnly', !!x.firstOrderOnly, m('first'))}</fieldset>
<fieldset class="rf-promo-fs"><legend>${h(m('limits'))}</legend><div class="two"><label>${h(m('maxUses'))}<input name="maxUses" type="number" inputmode="numeric" min="0" placeholder="${h(m('unlimited'))}" value="${h(x.maxUses || '')}"></label><label>${h(m('budget'))}<input name="maxBudget" type="number" inputmode="numeric" min="0" step="1000" placeholder="${h(m('unlimited'))}" value="${h(x.maxBudget || '')}"></label></div><label>${h(m('exp'))}<input name="expires" type="date" min="${today()}" value="${h(x.expires)}"></label><p class="muted rf-promo-note">⏹ ${h(m('autoStop'))}</p></fieldset>
<p class="form-message" data-promo-msg role="status"></p><div class="rf-promo-form-act"><button type="button" class="quiet" data-promo-cancel>${h(m('cancel'))}</button><button class="primary">${h(m('save'))}</button></div></form>`;
  }
  function quietForm(q) {
    const x = q || { enabled: false, start: '14:00', end: '17:00', percent: 15, days: [0, 1, 2, 3, 4] };
    const opts = (cur) => SLOTS.map((v) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${v}</option>`).join('');
    const every = x.days.length === 7;
    return `<section class="rf-promo-card rf-quiet" data-quiet><div class="rf-promo-card-h"><div><h2>🌙 ${h(w('qT'))}</h2><p class="muted">${h(w('qSub'))}</p></div><label class="rf-promo-switch"><input type="checkbox" class="rf-switch" data-quiet-on ${x.enabled ? 'checked' : ''}><span>${h(w('qOn'))}</span></label></div><fieldset class="hours-pick"><div class="hours-modes"><button type="button" class="hours-chip" data-quiet-every aria-pressed="${every}">${h(w('every'))}</button></div><div class="hours-days" role="group" aria-label="${h(w('days'))}">${(DAYS[lang()] || DAYS.uz).map((d, i) => `<button type="button" class="hours-day" data-quiet-day="${i}" aria-pressed="${x.days.includes(i)}">${h(d)}</button>`).join('')}</div><div class="two hours-times"><label>${h(w('from'))}<select data-quiet-start>${opts(x.start)}</select></label><label>${h(w('to'))}<select data-quiet-end>${opts(x.end)}</select></label></div><label>${h(w('qPct'))}<input type="number" inputmode="numeric" min="1" max="90" data-quiet-pct value="${h(x.percent)}"></label></fieldset><p class="form-message" data-quiet-msg role="status"></p><button type="button" class="primary" data-quiet-save>${h(w('save'))}</button></section>`;
  }
  function bindQuiet(root, rid) {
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
        await call('/api/promos', 'POST', { action: 'quiet', restaurantId: rid, quiet });
        msg.textContent = '';
        say(w('saved'), 'success');
        if (typeof state !== 'undefined') state.catalogAt = 0;
      } catch (err) {
        msg.textContent = err.message;
      }
    };
  }
  const head = (title, sub, ico) => `<div class="adm-root rf-promo-admin"><div class="adm-subhead"><a class="adm-back" href="#/${typeof state !== 'undefined' && state.user?.role === 'admin' ? 'admin' : 'manage'}">← ${h(m('back'))}</a></div><h1 class="adm-title"><span class="adm-ico amber">${ico}</span><span>${h(title)}</span></h1><p class="muted">${h(sub)}</p><div data-promo-root><p class="muted">…</p></div></div>`;
  /** #/sokin — the restaurant's own Sokin soatlar (owner / manager). */
  async function quietPage(seq) {
    if (typeof page !== 'function') return;
    page(m('qTitle'), head(m('qTitle'), m('qPage'), MOON));
    const root = document.querySelector('[data-promo-root]');
    const place = await placeOf().catch(() => null);
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    if (!place) return (root.innerHTML = `<p class="notice">${h(m('noRest'))}</p>`);
    let data;
    try {
      data = await call('/api/promos?restaurantId=' + encodeURIComponent(place.id));
    } catch (e) {
      return (root.innerHTML = `<p class="notice">${h(/403|ruxsat/i.test(e.message) ? m('qDenied') : e.message)}</p>`);
    }
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    root.innerHTML = quietForm(data.quiet);
    bindQuiet(root, place.id);
  }
  /** #/aksiya?scope=platform — the administrator's platform promo manager. */
  async function managePage(seq) {
    if (typeof page !== 'function') return;
    page(m('title'), head(m('title'), m('sub'), ICO));
    const root = document.querySelector('[data-promo-root]');
    if (typeof state === 'undefined' || state.user?.role !== 'admin') return (root.innerHTML = `<p class="notice">${h(m('denied'))}</p>`);
    let data, rests;
    try {
      [data, rests] = await Promise.all([call('/api/promos?scope=platform'), call('/api/manage').then((d) => d.restaurants || []).catch(() => state.catalog || [])]);
    } catch (e) {
      return (root.innerHTML = `<p class="notice">${h(/403|ruxsat/i.test(e.message) ? m('denied') : e.message)}</p>`);
    }
    if (seq !== state.seq) return;
    rests = rests.filter((r) => r && r.id).map((r) => ({ id: r.id, name: r.name || r.id }));
    let editing = null;
    const statusOf = (p) => (p.stopped === 'budget' ? ['stop', m('stopB')] : p.stopped === 'uses' ? ['stop', m('stopU')] : p.expires && p.expires < today() ? ['stop', m('expired')] : p.active ? ['on', m('on')] : ['off', m('off')]);
    const row = (p) => {
      const [st, stT] = statusOf(p);
      const pctB = p.maxBudget ? Math.min(100, Math.round((p.spent / p.maxBudget) * 100)) : p.maxUses ? Math.min(100, Math.round((p.uses / p.maxUses) * 100)) : 0;
      const chips = [p.restaurants.length ? m('rest')(p.restaurants.length) : m('all'), p.minOrder ? `${money(p.minOrder)} ${m('minT')}` : '', p.onePerUser ? m('once') : '', p.firstOrderOnly ? m('first') : '', p.expires ? `${p.expires} ${m('till')}` : ''].filter(Boolean);
      return `<article class="rf-promo-item st-${st}" data-code="${h(p.code)}"><div class="rf-promo-item-b"><div class="rf-promo-item-t"><b class="rf-promo-code">${h(p.code)}</b><span class="rf-promo-val">${p.type === 'percent' ? `−${p.value}%` : `−${money(p.value)}`}${p.type === 'percent' && p.maxDiscount ? ` <small>(${h(m('upTo'))} ${money(p.maxDiscount)})</small>` : ''}</span><span class="rf-promo-st">${h(stT)}</span></div><div class="rf-promo-chips">${chips.map((x) => `<span>${h(x)}</span>`).join('')}</div><p class="rf-promo-stats" data-promo-stats>${h(m('used'))}: <b>${p.uses}${p.maxUses ? ' / ' + p.maxUses : ''}</b> · ${h(m('spent'))}: <b>${money(p.spent)}${p.maxBudget ? ' / ' + money(p.maxBudget) : ''}</b></p>${p.maxBudget || p.maxUses ? `<div class="rf-promo-bar" role="progressbar" aria-valuenow="${pctB}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pctB}%"></i></div>` : ''}</div><div class="rf-promo-item-act"><label class="rf-promo-switch"><input type="checkbox" class="rf-switch" data-promo-active ${p.active ? 'checked' : ''}><span>${h(p.active ? m('on') : m('off'))}</span></label><button type="button" class="quiet" data-promo-edit aria-label="✎">✎</button><button type="button" class="quiet danger" data-promo-del>${h(m('del'))}</button></div></article>`;
    };
    const draw = () => {
      const ps = data.promos;
      const sum = `<div class="rf-promo-sum"><div><small>${h(m('tot'))}</small><b>${money(ps.reduce((n, p) => n + (p.spent || 0), 0))}</b></div><div><small>${h(m('totUses'))}</small><b>${ps.reduce((n, p) => n + (p.uses || 0), 0)}</b></div><div><small>${h(m('activeN'))}</small><b>${ps.filter((p) => statusOf(p)[0] === 'on').length}</b></div></div>`;
      root.innerHTML = `${sum}<section class="rf-promo-card"><div class="rf-promo-card-h"><h2>🏷 ${h(m('title'))}</h2>${editing ? '' : `<button type="button" class="primary" data-promo-new>${h(m('add'))}</button>`}</div>${editing ? promoForm(editing.code ? editing : null, rests) : ''}<div class="rf-promo-items">${ps.length ? ps.map(row).join('') : `<p class="muted">${h(m('none'))}</p>`}</div></section>`;
      bindForm();
    };
    function bindForm() {
      const f = root.querySelector('[data-promo-form]');
      if (!f) return;
      const value = f.elements.value,
        cap = f.querySelector('[data-cap]');
      const limits = () => {
        const pct = f.elements.type.value !== 'amount';
        value.max = pct ? 90 : 10000000;
        value.min = pct ? 1 : 1000;
        value.step = pct ? 1 : 1000;
        cap.hidden = !pct;
        f.elements.maxDiscount.required = pct;
      };
      f.querySelectorAll('[name=type]').forEach((x) => (x.onchange = limits));
      f.querySelectorAll('[name=scope]').forEach((x) => (x.onchange = () => (f.querySelector('[data-rests]').hidden = f.elements.scope.value === 'all')));
      limits();
      f.elements.code.oninput = () => (f.elements.code.value = f.elements.code.value.toUpperCase().replace(/\s+/g, ''));
      f.querySelector('[data-promo-cancel]').onclick = () => ((editing = null), draw());
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!f.reportValidity()) return;
        const b = Object.fromEntries(new FormData(f));
        const all = f.elements.scope.value === 'all';
        const btn = f.querySelector('button.primary');
        btn.disabled = true;
        try {
          data.promos = (await call('/api/promos', 'POST', { action: 'save', promo: { original: b.original || undefined, code: b.code, type: b.type, value: num(b.value), maxDiscount: b.type === 'percent' ? num(b.maxDiscount) : 0, minOrder: num(b.minOrder), scopeAll: all, restaurants: all ? [] : [...f.querySelectorAll('[data-rest]:checked')].map((x) => x.value), onePerUser: f.elements.onePerUser.checked, firstOrderOnly: f.elements.firstOrderOnly.checked, expires: b.expires || '', maxUses: num(b.maxUses), maxBudget: num(b.maxBudget), active: editing?.code ? editing.active : true } })).promos;
          say(m('saved'), 'success');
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
      if (!it || e.target.closest('[data-promo-form]')) return;
      const p = data.promos.find((x) => x.code === it.dataset.code);
      if (e.target.closest('[data-promo-edit]')) {
        editing = p;
        draw();
        return root.querySelector('[data-promo-form]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      if (e.target.closest('[data-promo-del]')) {
        if (!confirm(m('delQ')(p.code))) return;
        try {
          data.promos = (await call('/api/promos', 'POST', { action: 'delete', code: p.code })).promos;
          say(m('deleted'), 'success');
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
        data.promos = (await call('/api/promos', 'POST', { action: 'toggle', code: t.closest('[data-code]').dataset.code, active: t.checked })).promos;
      } catch (err) {
        say(err.message, 'error');
      }
      draw();
    });
    draw();
  }

  // ---------- the restaurant's order card (Zakazlar) ----------
  /** The platform discount inside an order's items (the 'discount:platform' line). */
  function platformOff(items) {
    let list = [];
    try {
      list = typeof items === 'string' ? JSON.parse(items) : items || [];
    } catch {}
    return list.reduce((n, i) => (i?.id === 'discount:platform' ? n - (Number(i.price) || 0) * (Number(i.quantity) || 1) : n), 0);
  }
  /**
   * The money part of an order row for the restaurant: with a platform promo, "Restoran summasi" (100%, what the
   * restaurant earns) and the badge "Chegirma RestaurantFoods hisobidan (−25 000 so‘m)"; otherwise the total.
   * fmt: the page's own money formatter.
   */
  function ownerMoney(o, fmt = money) {
    const off = platformOff(o.items);
    if (!off) return h(fmt(o.total));
    return `<span class="rf-own-sum">${h(w('ownSum'))}: <b>${h(fmt((Number(o.total) || 0) + off))}</b></span> <span class="rf-funded-badge" title="${h(w('ownPays'))}: ${h(fmt(o.total))}">ℹ ${h(m('funded'))} (−${h(fmt(off))})</span>`;
  }

  window.RFPromo = { badge, field, bind, code, discountOn, quietAt, clear, managePage, quietPage, ownerMoney, platformOff, ICO, MOON };
})();
