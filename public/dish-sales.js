/*
 * "Sotuv va qoldiq" (#/sotuv) — for the owner and the manager: every dish with how many were sold (today, 7 or 30
 * days) and how many are left. "Miqdor" enters the portions now in the kitchen; every order takes from it, a
 * cancelled one gives back, and at zero the dish shows "Bugun tugadi" by itself (app/dish-stock.ts).
 * Goods of the shop till (Kassa, barcodes) are listed below with their own stock.
 * Data: GET / POST /api/manage/products. Text only, no emoji.
 */
(() => {
  'use strict';
  const L = {
    uz: { title: 'Sotuv va qoldiq', sub: 'Qaysi taom nechta sotilgan va nechta qolgan. Miqdorni xohlagan taomingizga kiritasiz, bu shart emas.', back: 'Orqaga', today: 'Bugun', week: '7 kun', month: '30 kun', soldN: 'Sotilgan', sum: 'Summasi', low: 'Tugagan', pcs: (n) => `${n} ta`, sold: (n) => `${n} ta sotildi`, left: (n) => `${n} ta qoldi`, out: 'Tugadi', free: 'Cheklanmagan', set: 'Miqdor', search: 'Taom qidirish', all: 'Barchasi', onlySold: 'Sotilganlar', limited: 'Miqdori borlar', now: 'Hozir nechta bor?', save: 'Saqlash', clear: 'Cheklanmasin', cancel: 'Bekor qilish', saved: 'Miqdor saqlandi', cleared: 'Miqdor olib tashlandi', bad: '0 dan 100 000 gacha son kiriting.', none: 'Menyu hali kiritilmagan.', nothing: 'Hech narsa topilmadi.', goods: 'Do‘kon mahsulotlari', goodsSub: 'Shtrix-kodli mahsulotlar. Qoldig‘i Kassa bo‘limida o‘zgartiriladi.', toPos: 'Kassani ochish', gone: 'menyudan olib tashlangan', note: 'Bron, yetkazib berish va zaldagi hisoblar birga sanaladi. Ochiq stoldagi taom qoldiqdan darhol ayriladi, sotilganlarga esa hisob yopilganda qo‘shiladi. “Tezkor summa”da taom nomi yo‘q, shuning uchun bu yerga kirmaydi. Boshqa kassa dasturida qilingan sotuvlar ham sanalmaydi.', noPlace: 'Restoran topilmadi.' },
    ru: { title: 'Продажи и остатки', sub: 'Сколько каждого блюда продано и сколько осталось. Количество вводите только для нужных блюд, это не обязательно.', back: 'Назад', today: 'Сегодня', week: '7 дней', month: '30 дней', soldN: 'Продано', sum: 'Сумма', low: 'Закончилось', pcs: (n) => `${n} шт.`, sold: (n) => `продано ${n}`, left: (n) => `осталось ${n}`, out: 'Закончилось', free: 'Без лимита', set: 'Количество', search: 'Поиск блюда', all: 'Все', onlySold: 'Проданные', limited: 'С количеством', now: 'Сколько есть сейчас?', save: 'Сохранить', clear: 'Без лимита', cancel: 'Отмена', saved: 'Количество сохранено', cleared: 'Лимит снят', bad: 'Введите число от 0 до 100 000.', none: 'Меню ещё не добавлено.', nothing: 'Ничего не найдено.', goods: 'Товары магазина', goodsSub: 'Товары со штрих-кодом. Остаток меняется в разделе «Касса».', toPos: 'Открыть кассу', gone: 'удалено из меню', note: 'Считаются брони, доставка и счета зала вместе. Блюдо с открытого стола сразу вычитается из остатка, а в проданные попадает после закрытия счёта. В «Быстрой сумме» нет названия блюда, поэтому она сюда не входит. Продажи в другой кассовой программе тоже не считаются.', noPlace: 'Ресторан не найден.' },
    en: { title: 'Sales and stock', sub: 'How many of each dish were sold and how many are left. Entering a quantity is optional, only for the dishes you want.', back: 'Back', today: 'Today', week: '7 days', month: '30 days', soldN: 'Sold', sum: 'Amount', low: 'Sold out', pcs: (n) => `${n}`, sold: (n) => `${n} sold`, left: (n) => `${n} left`, out: 'Sold out', free: 'No limit', set: 'Quantity', search: 'Search a dish', all: 'All', onlySold: 'Sold', limited: 'With a quantity', now: 'How many are there now?', save: 'Save', clear: 'No limit', cancel: 'Cancel', saved: 'Quantity saved', cleared: 'Limit removed', bad: 'Enter a number from 0 to 100,000.', none: 'No menu yet.', nothing: 'Nothing found.', goods: 'Shop products', goodsSub: 'Products with a barcode. Change their stock in the Till.', toPos: 'Open the till', gone: 'removed from the menu', note: 'Bookings, delivery and hall bills are counted together. A dish on an open table leaves the stock at once and joins the sold ones when the bill is closed. A “Quick amount” has no dish name, so it is not included. Sales made in another till program are not counted either.', noPlace: 'Restaurant not found.' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const num = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ');
  const money = (n) => num(n) + ' ' + (lang() === 'ru' ? 'сум' : lang() === 'en' ? 'UZS' : 'so‘m');
  const toast = (m, type) => (window.RFToast ? window.RFToast.show(m, type) : typeof notify === 'function' && notify(m));
  const ICO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M8 17v-3M13 17V9M18 17V5"/></svg>';

  async function page_(seq) {
    if (typeof page !== 'function') return;
    page(w('title'), `<div class="adm-root rf-stop rf-sales"><div class="adm-subhead"><a class="adm-back" href="#/manage">${h(w('back'))}</a></div><h1 class="adm-title"><span class="adm-ico violet">${ICO}</span><span>${h(w('title'))}</span></h1><p class="muted">${h(w('sub'))}</p><div data-sales><p class="muted">…</p></div></div>`);
    const box = document.querySelector('[data-sales]');
    const live = () => box.isConnected && !(typeof state !== 'undefined' && seq !== state.seq);
    const place = await window.RFStopList?.place?.(['manager']).catch(() => null);
    if (!live()) return;
    if (!place) return (box.innerHTML = `<p class="notice">${h(w('noPlace'))}</p>`);
    let period = 'today',
      filter = 'all',
      q = '',
      edit = '',
      data = null;
    const stock = (m) => (m.gone ? w('gone') : m.left === null ? (m.available ? w('free') : w('out')) : m.left > 0 ? w('left')(num(m.left)) : w('out'));
    const row = (m, goods) => {
      const out = !m.gone && (m.left === 0 || (!goods && !m.available));
      const editor = edit === m.id ? `<form class="rf-sales-edit" data-form="${h(m.id)}"><label><span>${h(w('now'))}</span><input data-qty inputmode="numeric" autocomplete="off" maxlength="6" value="${m.left ?? ''}"></label><button type="submit" class="primary">${h(w('save'))}</button>${m.left !== null ? `<button type="button" class="quiet" data-clear>${h(w('clear'))}</button>` : `<button type="button" class="quiet" data-cancel>${h(w('cancel'))}</button>`}</form>` : '';
      return `<li class="rf-sales-row${out ? ' off' : ''}" data-dish="${h(m.id)}">${goods ? '' : `<span class="rf-stop-media">${m.image ? `<img src="${h(m.image)}" alt="" loading="lazy" decoding="async">` : ''}</span>`}<span class="rf-sales-b"><b>${h(m.name)}</b><small><strong>${h(w('sold')(num(m.sold)))}</strong>${m.sold ? ' · ' + money(m.revenue) : ''}</small><small class="rf-sales-left">${h(stock(m))}</small></span>${goods || m.gone ? '' : `<button type="button" class="quiet rf-sales-set" data-edit aria-expanded="${edit === m.id}">${h(w('set'))}</button>`}${editor}</li>`;
    };
    const draw = () => {
      const by = (a, b) => b.sold - a.sold || String(a.name).localeCompare(String(b.name));
      const hit = (m) => !q || m.name.toLowerCase().includes(q);
      const all = data.dishes;
      const list = all.filter((m) => hit(m) && (filter === 'all' || (filter === 'sold' ? m.sold > 0 : !m.gone && m.left !== null))).sort(by);
      const goods = data.goods.filter((m) => hit(m) && (filter !== 'sold' || m.sold > 0)).sort(by);
      const every = [...all, ...data.goods];
      const pill = (k, t, n) => `<button type="button" data-f="${k}" aria-pressed="${filter === k}">${h(t)} <span>${n}</span></button>`;
      box.innerHTML = `<div class="mvp-stats-periods adm-periods st-periods" role="group">${['today', 'week', 'month'].map((p) => `<button type="button" data-period="${p}" aria-pressed="${p === period}">${h(w(p))}</button>`).join('')}</div>
<div class="rf-sales-kpi"><p><small>${h(w('soldN'))}</small><b>${h(w('pcs')(num(every.reduce((a, m) => a + m.sold, 0))))}</b></p><p><small>${h(w('sum'))}</small><b>${money(every.reduce((a, m) => a + m.revenue, 0))}</b></p><p><small>${h(w('low'))}</small><b>${h(w('pcs')(all.filter((m) => !m.gone && (m.left === 0 || !m.available)).length))}</b></p></div>
<div class="rf-stop-pills" role="group">${pill('all', w('all'), all.length)}${pill('sold', w('onlySold'), all.filter((m) => m.sold).length)}${pill('limited', w('limited'), all.filter((m) => !m.gone && m.left !== null).length)}</div>
<input type="search" class="rf-stop-search" data-q placeholder="${h(w('search'))}" aria-label="${h(w('search'))}" value="${h(q)}">
${list.length ? `<ul class="rf-stop-list">${list.map((m) => row(m)).join('')}</ul>` : `<p class="muted rf-stop-empty">${h(all.length ? w('nothing') : w('none'))}</p>`}
${goods.length ? `<h2 class="rf-sales-h">${h(w('goods'))}</h2><p class="muted">${h(w('goodsSub'))} <a href="#/pos">${h(w('toPos'))}</a></p><ul class="rf-stop-list">${goods.map((m) => row(m, true)).join('')}</ul>` : ''}
<p class="muted rf-sales-note">${h(w('note'))}</p>`;
      const s = box.querySelector('[data-q]');
      s.oninput = () => {
        const pos = s.selectionStart;
        q = s.value.trim().toLowerCase();
        draw();
        const n = box.querySelector('[data-q]');
        n.focus();
        n.setSelectionRange?.(pos, pos);
      };
      const form = box.querySelector('[data-form]');
      if (form) {
        const input = form.querySelector('[data-qty]');
        input.oninput = () => (input.value = input.value.replace(/\D/g, ''));
        form.onsubmit = (e) => {
          e.preventDefault();
          if (input.value === '' || Number(input.value) > 100000) return toast(w('bad'), 'error');
          save(form.dataset.form, Number(input.value), form);
        };
      }
    };
    const save = async (id, qty, form) => {
      form.querySelectorAll('button').forEach((b) => (b.disabled = true));
      try {
        const r = await api('/api/manage/products', 'POST', { restaurantId: place.id, id, qty });
        Object.assign(data.dishes.find((m) => m.id === id) || {}, { left: r.left, available: r.available });
        edit = '';
        if (typeof state !== 'undefined') state.catalogAt = 0;
        toast(w(qty === null ? 'cleared' : 'saved'), 'success');
        if (live()) draw();
      } catch (e) {
        form.querySelectorAll('button').forEach((b) => (b.disabled = false));
        toast(e.message, 'error');
      }
    };
    const load = async () => {
      const asked = period;
      try {
        const d = await api(`/api/manage/products?restaurantId=${encodeURIComponent(place.id)}&period=${asked}`);
        if (!live() || asked !== period) return;
        data = d;
        draw();
      } catch (e) {
        if (live()) box.innerHTML = `<p class="notice">${h(e.message)}</p>`;
      }
    };
    box.onclick = (e) => {
      const p = e.target.closest('[data-period]');
      if (p) {
        if (p.dataset.period === period) return;
        period = p.dataset.period;
        box.querySelectorAll('[data-period]').forEach((x) => x.setAttribute('aria-pressed', String(x === p)));
        return load();
      }
      const f = e.target.closest('[data-f]');
      if (f) return ((filter = f.dataset.f), draw());
      if (e.target.closest('[data-cancel]')) return ((edit = ''), draw());
      const clear = e.target.closest('[data-clear]');
      if (clear) return save(clear.closest('[data-form]').dataset.form, null, clear.closest('[data-form]'));
      const b = e.target.closest('[data-edit]');
      if (!b) return;
      const id = b.closest('[data-dish]').dataset.dish;
      edit = edit === id ? '' : id;
      draw();
      const input = box.querySelector('[data-qty]');
      input?.focus();
      input?.select();
    };
    await load();
  }
  window.RFSales = { page: page_, ICO, title: () => w('title'), sub: () => w('sub') };
})();
