/*
 * "+ Offline zakaz" — walk-in guests and the cash desk, for the owner, the manager, the hostess and the waiter
 * (mounted at the top of Zakazlar by public/cabinet-hub.js; API /api/table-orders, app/walkin.ts).
 *  - "+ Offline zakaz" opens a full-height sheet with two tabs:
 *      Menyudan tanlash — a table (free / busy) or "Stolsiz / Olib ketish", menu search and categories, large
 *        + / − buttons, the running total, "Oshxonaga yuborish (KDS)" (on by default), then "Stolni ochish"
 *        (the bill stays open, the table is Band on the 2D hall) or "Darhol yopish va to‘lov";
 *      Tezkor summa — an optional table, "Jami summa (so‘m)" typed as 245 000, Naqd / Karta / O‘tkazma, Izoh,
 *        "Kassaga saqlash".
 *  - "Ochiq stollar": every open bill — "+ Taom qo‘shish" and "Hisobni yopish" (payment, the amount can be
 *    changed and is confirmed), which frees the table.
 *  - The owner alone also sees today's receipts with their sums and can void one with a reason; staff never
 *    see revenue and cannot change closed receipts (the API refuses it anyway).
 * Text only, no emoji; colours from the --rf-* tokens (public/theme.css) for both themes.
 */
(() => {
  'use strict';
  const L = {
    uz: {
      swT: 'Offline zakaz', swS: 'Zaldagi mehmon zakazini saytda yozish. O‘zingizning kassa dasturingiz bo‘lsa, kerak emas.', swOn: 'Offline zakaz yoqildi', swOff: 'Offline zakaz yashirildi',
      add: '+ Offline zakaz', title: 'Offline zakaz', close: 'Yopish', back: 'Orqaga', tabMenu: 'Menyudan tanlash', tabQuick: 'Tezkor summa', noTable: 'Stolsiz / Olib ketish', table: (n) => `Stol ${n}`, busy: 'Band', reserved: (t) => `Bron ${t}`, soonWarn: (t, m) => (m > 0 ? `Diqqat: bu stolga soat ${t} da onlayn bron bor (${m} daqiqadan keyin).` : `Diqqat: bu stolning ${t} dagi onlayn broni boshlangan, mehmon hali kelmagan.`), soonAsk: (t) => `Bu stolga soat ${t} da onlayn bron bor. Shunga qaramay mehmonni shu stolga o‘tqazasizmi?`, free: 'Bo‘sh',
      search: 'Taom qidirish', all: 'Hammasi', kds: 'Oshxonaga yuborish (KDS)', open: 'Stolni ochish', payNow: 'Darhol yopish va to‘lov', items: (n) => `${n} ta taom`, empty: 'Taom tanlang', total: 'Jami', service: (p) => `Xizmat haqi ${p}%`,
      amount: 'Jami summa (so‘m)', pay: 'To‘lov turi', cash: 'Naqd', card: 'Karta', transfer: 'O‘tkazma', payme: 'Payme', click: 'Click', note: 'Izoh', notePh: 'Ixtiyoriy: masalan, 2 kishi, choy', save: 'Kassaga saqlash', tableOpt: 'Stol (ixtiyoriy)',
      openT: 'Ochiq stollar', openNone: 'Hozir ochiq stol yo‘q.', addDish: '+ Taom qo‘shish', bill: 'Hisobni yopish', since: (m) => (m < 60 ? `${m} daq` : `${Math.floor(m / 60)} soat ${m % 60} daq`), by: 'Ochgan',
      closeT: (n) => `Hisobni yopish · ${n}`, adjust: 'Olingan summa (o‘zgartirish mumkin)', adjusted: 'Summa o‘zgartirildi', pre: 'Oldindan buyurtma', hallSum: 'Zaldagi hisob', dep: 'Oldindan to‘langan zaklad', due: 'To‘lash kerak', confirm: 'Tasdiqlash va yopish', saved: 'Saqlandi', closed: (r) => `Hisob yopildi. Chek ${r}`, opened: (n) => `${n} ochildi. Zal xaritasida Band.`,
      receipt: 'Chekni ko‘rish', addT: (n) => `${n} · taom qo‘shish`, saveAdd: 'Saqlash', todayT: 'Bugungi cheklar', todayNone: 'Bugun yopilgan chek yo‘q.', ownerOnly: 'Faqat egasi uchun', voidB: 'Bekor qilish', voidT: 'Chekni bekor qilish', voidWhy: 'Sabab (majburiy)', voidOk: 'Chek bekor qilindi', voided: 'Bekor qilingan',
      quick: 'Tezkor summa', walkin: 'Offline', booking: 'Bron', badAmount: 'Summani kiriting: kamida 1 000 so‘m.', noMenu: 'Menyu bo‘sh. Avval menyuga taom qo‘shing.', left: (n) => `${n} ta qoldi`, nothing: 'Hech narsa topilmadi.', loading: 'Yuklanmoqda…', soon: 'bron yaqin',
    },
    ru: {
      swT: 'Офлайн заказ', swS: 'Запись заказов гостей зала на сайте. Если у вас своя кассовая программа, не нужно.', swOn: 'Офлайн заказ включён', swOff: 'Офлайн заказ скрыт',
      add: '+ Офлайн заказ', title: 'Офлайн заказ', close: 'Закрыть', back: 'Назад', tabMenu: 'Из меню', tabQuick: 'Быстрая сумма', noTable: 'Без стола / С собой', table: (n) => `Стол ${n}`, busy: 'Занят', reserved: (t) => `Бронь ${t}`, soonWarn: (t, m) => (m > 0 ? `Внимание: на этот стол есть онлайн-бронь на ${t} (через ${m} мин).` : `Внимание: онлайн-бронь на ${t} уже началась, гость ещё не пришёл.`), soonAsk: (t) => `На этот стол есть онлайн-бронь на ${t}. Всё равно посадить гостя за этот стол?`, free: 'Свободен',
      search: 'Поиск блюда', all: 'Все', kds: 'Отправить на кухню (KDS)', open: 'Открыть стол', payNow: 'Сразу закрыть и оплатить', items: (n) => `блюд: ${n}`, empty: 'Выберите блюда', total: 'Итого', service: (p) => `Обслуживание ${p}%`,
      amount: 'Итоговая сумма (сум)', pay: 'Способ оплаты', cash: 'Наличные', card: 'Карта', transfer: 'Перевод', payme: 'Payme', click: 'Click', note: 'Комментарий', notePh: 'Необязательно: например, 2 гостя, чай', save: 'Сохранить в кассу', tableOpt: 'Стол (необязательно)',
      openT: 'Открытые столы', openNone: 'Сейчас открытых столов нет.', addDish: '+ Добавить блюдо', bill: 'Закрыть счёт', since: (m) => (m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${m % 60} мин`), by: 'Открыл',
      closeT: (n) => `Закрыть счёт · ${n}`, adjust: 'Полученная сумма (можно изменить)', adjusted: 'Сумма изменена', pre: 'Предзаказ', hallSum: 'Счёт в зале', dep: 'Предоплата (залог)', due: 'К оплате', confirm: 'Подтвердить и закрыть', saved: 'Сохранено', closed: (r) => `Счёт закрыт. Чек ${r}`, opened: (n) => `${n} открыт. На схеме зала: занят.`,
      receipt: 'Открыть чек', addT: (n) => `${n} · добавить блюда`, saveAdd: 'Сохранить', todayT: 'Чеки за сегодня', todayNone: 'Сегодня закрытых чеков нет.', ownerOnly: 'Только для владельца', voidB: 'Аннулировать', voidT: 'Аннулировать чек', voidWhy: 'Причина (обязательно)', voidOk: 'Чек аннулирован', voided: 'Аннулирован',
      quick: 'Быстрая сумма', walkin: 'Офлайн', booking: 'Бронь', badAmount: 'Введите сумму: не меньше 1 000 сум.', noMenu: 'Меню пустое. Сначала добавьте блюда.', left: (n) => `осталось ${n}`, nothing: 'Ничего не найдено.', loading: 'Загрузка…', soon: 'скоро бронь',
    },
    en: {
      swT: 'Walk-in orders', swS: 'Enter orders of guests in the hall on the site. Not needed if you have your own till program.', swOn: 'Walk-in orders on', swOff: 'Walk-in orders hidden',
      add: '+ Walk-in Order', title: 'Walk-in order', close: 'Close', back: 'Back', tabMenu: 'From the menu', tabQuick: 'Quick amount', noTable: 'No table / Takeaway', table: (n) => `Table ${n}`, busy: 'Busy', reserved: (t) => `Booked ${t}`, soonWarn: (t, m) => (m > 0 ? `Heads up: this table has an online booking at ${t} (in ${m} min).` : `Heads up: the ${t} online booking for this table has started; the guest has not arrived yet.`), soonAsk: (t) => `This table has an online booking at ${t}. Seat the walk-in guest here anyway?`, free: 'Free',
      search: 'Search dishes', all: 'All', kds: 'Send to kitchen (KDS)', open: 'Open table', payNow: 'Close and pay now', items: (n) => `${n} items`, empty: 'Pick dishes', total: 'Total', service: (p) => `Service ${p}%`,
      amount: 'Total amount (UZS)', pay: 'Payment', cash: 'Cash', card: 'Card', transfer: 'Transfer', payme: 'Payme', click: 'Click', note: 'Note', notePh: 'Optional: e.g. 2 guests, tea', save: 'Save to till', tableOpt: 'Table (optional)',
      openT: 'Open tables', openNone: 'No open tables right now.', addDish: '+ Add dishes', bill: 'Close the bill', since: (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`), by: 'Opened by',
      closeT: (n) => `Close the bill · ${n}`, adjust: 'Amount received (can be changed)', adjusted: 'Amount changed', pre: 'Pre-order', hallSum: 'Hall bill', dep: 'Prepaid deposit', due: 'To pay', confirm: 'Confirm and close', saved: 'Saved', closed: (r) => `Bill closed. Receipt ${r}`, opened: (n) => `${n} opened. Shown as busy on the hall map.`,
      receipt: 'View receipt', addT: (n) => `${n} · add dishes`, saveAdd: 'Save', todayT: 'Today’s receipts', todayNone: 'No receipts closed today.', ownerOnly: 'Owner only', voidB: 'Void', voidT: 'Void the receipt', voidWhy: 'Reason (required)', voidOk: 'Receipt voided', voided: 'Voided',
      quick: 'Quick amount', walkin: 'Walk-in', booking: 'Booking', badAmount: 'Enter an amount of at least 1 000 UZS.', noMenu: 'The menu is empty. Add dishes first.', left: (n) => `${n} left`, nothing: 'Nothing found.', loading: 'Loading…', soon: 'booking soon',
    },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const num = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/[\s  ]/g, ' ');
  const cur = () => ({ ru: 'сум', en: 'UZS' })[lang()] || 'so‘m';
  const money = (n) => num(n) + ' ' + cur();
  const digits = (v) => String(v || '').replace(/\D/g, '').slice(0, 9);
  const toast = (m) => (typeof notify === 'function' ? notify(m) : window.notify ? window.notify(m) : alert(m));
  const PAYS = ['cash', 'card', 'transfer'];
  async function api(path, method = 'GET', data) {
    const res = await fetch(path, { method, credentials: 'same-origin', cache: 'no-store', headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(out.error || 'Xatolik yuz berdi.'), { status: res.status });
    return out;
  }
  const minsSince = (iso) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const tName = (t) => (t ? w('table')(t) : w('noTable'));
  const payPills = (name, chosen) => `<div class="wk-pills" role="radiogroup" aria-label="${esc(w('pay'))}">${PAYS.map((p) => `<label class="wk-pill"><input type="radio" name="${name}" value="${p}" ${p === chosen ? 'checked' : ''}><span>${esc(w(p))}</span></label>`).join('')}</div>`;

  /** Restoranim: the owner's switch. Off by default — a restaurant with its own till program does not need it. */
  async function setting(el, restaurantId) {
    let on;
    try {
      on = (await api('/api/table-orders?restaurantId=' + encodeURIComponent(restaurantId))).walkinOn;
    } catch {
      return el.remove();
    }
    if (!el.isConnected) return;
    el.className = 'adm-card own-report';
    el.innerHTML = `<div class="own-report-top"><span class="adm-ico teal"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2l-3 2-3-2-2 2-2-2-3 2z"/><path d="M8 9h8M8 14h5"/></svg></span><label class="own-report-l"><b>${esc(w('swT'))}</b><small>${esc(w('swS'))}</small></label><button type="button" role="switch" class="rf-stop-sw" aria-checked="${!!on}" aria-label="${esc(w('swT'))}"><i></i></button></div>`;
    el.querySelector('[role=switch]').onclick = async (e) => {
      const b = e.currentTarget,
        next = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', String(next));
      b.disabled = true;
      try {
        await api('/api/table-orders', 'POST', { restaurantId, action: 'walkin_switch', enabled: next });
        toast(w(next ? 'swOn' : 'swOff'));
      } catch (err) {
        b.setAttribute('aria-checked', String(!next));
        toast(err.message);
      }
      b.disabled = false;
    };
  }

  /** One mount per Zakazlar screen: the button, the open tables and (owner) today's receipts. */
  function mount(el, restaurantId, level) {
    if (!el || !restaurantId) return;
    const owner = level === 'owner';
    let data = null,
      timer = 0;
    el.classList.add('wk-root');
    el.hidden = true; // until the owner's switch is known (reload)
    el.innerHTML = `<button type="button" class="wk-add" data-wk-new>${esc(w('add'))}</button><section class="wk-open" data-wk-open aria-live="polite"></section>${owner ? '<section class="wk-today" data-wk-today></section>' : ''}`;
    el.querySelector('[data-wk-new]').onclick = () => sheet({ restaurantId, data, reload });
    async function reload() {
      try {
        data = await api('/api/table-orders?restaurantId=' + encodeURIComponent(restaurantId) + (owner ? '&receipts=1' : ''));
      } catch (e) {
        el.querySelector('[data-wk-open]').innerHTML = `<p class="muted">${esc(e.message)}</p>`;
        return;
      }
      if (!el.isConnected) return;
      // Switched off: only what still has to be finished or seen — open bills and today's receipts.
      const off = !data.walkinOn,
        bills = data.tables.some((t) => t.order),
        closed = !!data.receipts?.length;
      el.hidden = off && !bills && !closed;
      el.querySelector('[data-wk-new]').hidden = off;
      el.querySelector('[data-wk-open]').hidden = off && !bills;
      if (owner) el.querySelector('[data-wk-today]').hidden = off && !closed;
      drawOpen();
      if (owner) drawToday();
    }
    function drawOpen() {
      const box = el.querySelector('[data-wk-open]');
      const open = data.tables.filter((t) => t.order);
      box.innerHTML = `<h2 class="wk-h">${esc(w('openT'))}<span class="wk-count">${open.length}</span></h2>${
        open.length
          ? `<div class="wk-cards">${open
              .map((t) => {
                const o = t.order,
                  n = o.items.reduce((a, i) => a + i.qty, 0);
                return `<article class="wk-card" data-order="${esc(o.id)}"><header><b>${esc(tName(t.number))}</b><span class="wk-tag ${o.source === 'walk_in' ? 'walk' : 'book'}">${esc(o.source === 'walk_in' ? w('walkin') : w('booking'))}</span><small class="muted">${esc(w('since')(minsSince(o.openedAt)))}</small></header><p class="wk-lines">${o.items.slice(0, 4).map((i) => `${esc(i.name)} × ${i.qty}`).join(', ')}${o.items.length > 4 ? ` +${o.items.length - 4}` : ''}</p><p class="wk-sum"><span>${esc(w('items')(n))}${o.openedBy ? ` · ${esc(w('by'))}: ${esc(o.openedBy)}` : ''}</span><b>${money(o.total)}</b></p><div class="wk-actions"><button type="button" class="quiet" data-wk-addto="${t.number}">${esc(w('addDish'))}</button><button type="button" class="wk-primary" data-wk-bill="${t.number}">${esc(w('bill'))}</button></div></article>`;
              })
              .join('')}</div>`
          : `<p class="muted wk-none">${esc(w('openNone'))}</p>`
      }`;
      box.querySelectorAll('[data-wk-addto]').forEach((b) => (b.onclick = () => sheet({ restaurantId, data, reload, addTo: data.tables.find((t) => t.number === Number(b.dataset.wkAddto)) })));
      box.querySelectorAll('[data-wk-bill]').forEach((b) => (b.onclick = () => billDialog(restaurantId, data.tables.find((t) => t.number === Number(b.dataset.wkBill)), reload)));
    }
    function drawToday() {
      const box = el.querySelector('[data-wk-today]');
      const list = data.receipts || [];
      const live = list.filter((o) => o.status === 'closed');
      // Money taken at the desk (a booking's deposit was paid earlier).
      const got = (o) => (o.settle ? o.settle.received ?? o.settle.due : o.total);
      const by = (p) => live.filter((o) => o.payment === p).reduce((a, o) => a + got(o), 0);
      box.innerHTML = `<h2 class="wk-h">${esc(w('todayT'))}<small class="muted">${esc(w('ownerOnly'))}</small></h2>${
        list.length
          ? `<p class="wk-totals"><span>${esc(w('total'))} <b>${money(live.reduce((a, o) => a + got(o), 0))}</b></span>${PAYS.map((p) => `<span>${esc(w(p))} <b>${money(by(p))}</b></span>`).join('')}</p><ul class="wk-receipts">${list
              .map((o) => `<li class="${o.status === 'void' ? 'is-void' : ''}"><span><b>${esc(o.receiptNo || '')}</b> · ${esc(tName(o.table))}${o.manual ? ` · ${esc(w('quick'))}` : ''}<small class="muted"> · ${esc(w(o.payment) || o.payment || '')}${o.closedBy ? ' · ' + esc(o.closedBy) : ''}${o.adjust ? ' · ' + esc(w('adjusted')) : ''}${o.voided ? ` · ${esc(w('voided'))}: ${esc(o.voided.reason)}` : ''}</small></span><b>${money(o.total)}</b>${o.status === 'closed' ? `<button type="button" class="quiet wk-void" data-wk-void="${esc(o.id)}">${esc(w('voidB'))}</button>` : ''}</li>`)
              .join('')}</ul>`
          : `<p class="muted wk-none">${esc(w('todayNone'))}</p>`
      }`;
      box.querySelectorAll('[data-wk-void]').forEach((b) => (b.onclick = () => voidDialog(restaurantId, list.find((o) => o.id === b.dataset.wkVoid), reload)));
    }
    const tick = () => {
      if (!el.isConnected) return clearInterval(timer);
      if (!document.hidden && !document.querySelector('dialog.wk-sheet[open],dialog.wk-dialog[open]')) reload();
    };
    timer = setInterval(tick, 30000);
    el.querySelector('[data-wk-open]').innerHTML = `<p class="muted">${esc(w('loading'))}</p>`;
    reload();
  }

  function dialogShell(cls, title) {
    const d = document.createElement('dialog');
    d.className = cls;
    d.setAttribute('aria-label', title);
    d.innerHTML = `<div class="wk-head"><h2>${esc(title)}</h2><button type="button" class="wk-x" data-wk-close aria-label="${esc(w('close'))}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><div class="wk-body"></div>`;
    document.body.append(d);
    // The phone's back button changes the page behind: the sheet must not stay over the new one.
    const leave = () => d.close();
    window.addEventListener('hashchange', leave);
    d.addEventListener('close', () => {
      window.removeEventListener('hashchange', leave);
      d.remove();
    });
    d.querySelector('[data-wk-close]').onclick = () => d.close();
    d.showModal();
    return d;
  }

  /** The full-height sheet: new walk-in (two tabs) or "+ Taom qo‘shish" on an open bill (menu only). */
  async function sheet({ restaurantId, data, reload, addTo }) {
    const d = dialogShell('wk-sheet', addTo ? w('addT')(tName(addTo.number)) : w('title'));
    const body = d.querySelector('.wk-body');
    if (!data) {
      body.innerHTML = `<p class="muted">${esc(w('loading'))}</p>`;
      try {
        data = await api('/api/table-orders?restaurantId=' + encodeURIComponent(restaurantId));
      } catch (e) {
        body.innerHTML = `<p class="notice">${esc(e.message)}</p>`;
        return;
      }
    }
    const menu = data.menu || [];
    const cats = [...new Set(menu.map((m) => m.category || '').filter(Boolean))];
    const fee = addTo?.order ? addTo.order.servicePercent : data.restaurant.serviceFee || 0;
    const st = { tab: 'menu', table: addTo ? addTo.number : 0, q: '', cat: '', kds: true, cart: new Map(), pay: 'cash', step: 'pick' };
    if (addTo?.order) for (const i of addTo.order.items) st.cart.set(i.menuId, { qty: i.qty, comment: i.comment || '' });
    const priceOf = (id) => Number(menu.find((m) => m.id === id)?.price) || Number(addTo?.order?.items.find((i) => i.menuId === id)?.price) || 0;
    const nameOf = (id) => menu.find((m) => m.id === id)?.name || addTo?.order?.items.find((i) => i.menuId === id)?.name || '';
    const sum = () => {
      let sub = 0,
        n = 0;
      for (const [id, v] of st.cart) {
        sub += priceOf(id) * v.qty;
        n += v.qty;
      }
      const service = Math.round((sub * fee) / 100);
      return { sub, n, service, total: sub + service };
    };
    const tableChip = (t) => {
      const bad = t.status === 'busy';
      const sub = t.status === 'busy' ? w('busy') : t.status === 'reserved' && t.booking ? w('reserved')(t.booking.slot) : w('free');
      return `<button type="button" class="wk-table ${t.status}${st.table === t.number ? ' on' : ''}" data-wk-table="${t.number}" ${bad ? 'disabled aria-disabled="true"' : ''} aria-pressed="${st.table === t.number}"><b>${t.vip ? 'VIP ' : ''}${t.number}</b><small>${esc(sub)}</small></button>`;
    };
    // An online booking on the chosen table within the next 60 minutes (or started, guest not here yet).
    const soonOf = (n) => {
      const b = n ? data.tables.find((t) => t.number === n)?.booking : null;
      return b && !b.checkedIn && b.startsIn <= 60 ? b : null;
    };
    const soonNote = () => {
      const b = soonOf(st.table);
      return b ? `<p class="wk-warn" role="alert">${esc(w('soonWarn')(b.slot, Math.max(0, Math.round(b.startsIn))))}</p>` : '';
    };
    const okToSeat = () => {
      const b = soonOf(st.table);
      return !b || window.confirm(w('soonAsk')(b.slot));
    };
    // Dishes with a number entered in "Sotuv va qoldiq": no more than what is left (plus what this bill holds).
    const held = new Map((addTo?.order?.items || []).map((i) => [i.menuId, i.qty]));
    const capOf = (id) => {
      const left = menu.find((m) => m.id === id)?.left;
      return Math.min(99, left == null ? 99 : left + (held.get(id) || 0));
    };
    // The sheet is redrawn on every tap: the table and category rows stay where they were scrolled to.
    const ROWS = ['.wk-tables', '.wk-cats'];
    function draw() {
      const at = ROWS.map((c) => body.querySelector(c)?.scrollLeft || 0),
        top = body.scrollTop;
      render();
      body.scrollTop = top;
      ROWS.forEach((c, i) => {
        const el = body.querySelector(c);
        if (!el) return;
        el.scrollLeft = at[i];
        // No scrollbar is shown: the mouse wheel moves the row sideways on a computer.
        el.addEventListener('wheel', (e) => {
          if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
          const before = el.scrollLeft;
          el.scrollLeft += e.deltaY;
          if (el.scrollLeft !== before) e.preventDefault();
        }, { passive: false });
      });
    }
    function render() {
      const s = sum();
      const tabs = addTo ? '' : `<div class="wk-tabs" role="tablist"><button type="button" role="tab" aria-selected="${st.tab === 'menu'}" data-wk-tab="menu">${esc(w('tabMenu'))}</button><button type="button" role="tab" aria-selected="${st.tab === 'quick'}" data-wk-tab="quick">${esc(w('tabQuick'))}</button></div>`;
      if (st.tab === 'quick') {
        body.innerHTML = `${tabs}<div class="wk-form"><label class="wk-field"><span>${esc(w('tableOpt'))}</span><select data-wk-qtable><option value="0">${esc(w('noTable'))}</option>${data.tables.filter((t) => t.status !== 'busy').map((t) => `<option value="${t.number}" ${st.table === t.number ? 'selected' : ''}>${esc(tName(t.number))}</option>`).join('')}</select></label>${soonNote()}
<label class="wk-field"><span>${esc(w('amount'))}</span><input class="wk-amount" data-wk-amount inputmode="numeric" autocomplete="off" placeholder="245 000" value="${st.amount ? num(st.amount) : ''}"></label>
<div class="wk-field"><span>${esc(w('pay'))}</span>${payPills('wk-qpay', st.pay)}</div>
<label class="wk-field"><span>${esc(w('note'))}</span><textarea data-wk-note rows="2" maxlength="200" placeholder="${esc(w('notePh'))}">${esc(st.note || '')}</textarea></label></div>
<div class="wk-bar"><button type="button" class="wk-cta" data-wk-quick>${esc(w('save'))}</button></div>`;
        bindTabs();
        const amt = body.querySelector('[data-wk-amount]');
        amt.oninput = () => {
          st.amount = Number(digits(amt.value)) || 0;
          amt.value = st.amount ? num(st.amount) : '';
        };
        body.querySelector('[data-wk-qtable]').onchange = (e) => {
          st.table = Number(e.target.value) || 0;
          draw();
        };
        body.querySelectorAll('input[name="wk-qpay"]').forEach((r) => (r.onchange = () => (st.pay = r.value)));
        body.querySelector('[data-wk-note]').oninput = (e) => (st.note = e.target.value);
        body.querySelector('[data-wk-quick]').onclick = (e) => submitQuick(e.currentTarget);
        return;
      }
      if (st.step === 'pay') {
        body.innerHTML = `<div class="wk-form"><p class="wk-paysum"><span>${esc(tName(st.table))} · ${esc(w('items')(s.n))}</span><b>${money(s.total)}</b></p>${fee ? `<p class="muted wk-fee">${esc(w('service')(fee))}: ${money(s.service)}</p>` : ''}<div class="wk-field"><span>${esc(w('pay'))}</span>${payPills('wk-npay', st.pay)}</div><label class="wk-field"><span>${esc(w('note'))}</span><textarea data-wk-note rows="2" maxlength="200" placeholder="${esc(w('notePh'))}">${esc(st.note || '')}</textarea></label></div>
<div class="wk-bar"><button type="button" class="quiet" data-wk-back>${esc(w('back'))}</button><button type="button" class="wk-cta" data-wk-paynow>${esc(w('confirm'))}</button></div>`;
        body.querySelectorAll('input[name="wk-npay"]').forEach((r) => (r.onchange = () => (st.pay = r.value)));
        body.querySelector('[data-wk-note]').oninput = (e) => (st.note = e.target.value);
        body.querySelector('[data-wk-back]').onclick = () => {
          st.step = 'pick';
          draw();
        };
        body.querySelector('[data-wk-paynow]').onclick = (e) => submitMenu('now', e.currentTarget);
        return;
      }
      const q = st.q.trim().toLowerCase();
      const shown = menu.filter((m) => (!st.cat || m.category === st.cat) && (!q || String(m.name).toLowerCase().includes(q)));
      body.innerHTML = `${tabs}${addTo ? '' : `<div class="wk-tables" role="group" aria-label="${esc(w('tableOpt'))}"><button type="button" class="wk-table none${st.table === 0 ? ' on' : ''}" data-wk-table="0" aria-pressed="${st.table === 0}"><b>${esc(w('noTable'))}</b></button>${data.tables.map(tableChip).join('')}</div>`}
${addTo ? '' : soonNote()}${addTo ? '' : `<label class="wk-switch"><input type="checkbox" data-wk-kds ${st.kds ? 'checked' : ''}><span class="wk-knob" aria-hidden="true"></span><span>${esc(w('kds'))}</span></label>`}<div class="wk-find"><input type="search" data-wk-q placeholder="${esc(w('search'))}" value="${esc(st.q)}" aria-label="${esc(w('search'))}"></div>
${cats.length > 1 ? `<div class="wk-cats"><button type="button" class="${st.cat ? '' : 'on'}" data-wk-cat="">${esc(w('all'))}</button>${cats.map((c) => `<button type="button" class="${st.cat === c ? 'on' : ''}" data-wk-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
<ul class="wk-menu">${menu.length ? (shown.length ? shown.map((m) => {
        const n = st.cart.get(m.id)?.qty || 0;
        return `<li class="${n ? 'in' : ''}"><span class="wk-dish"><b>${esc(m.name)}</b><small>${money(m.price)}${m.left == null ? '' : ` · ${esc(w('left')(m.left))}`}</small></span><span class="wk-step"><button type="button" class="wk-minus" data-wk-dec="${esc(m.id)}" aria-label="−" ${n ? '' : 'disabled'}>−</button><output>${n}</output><button type="button" class="wk-plus" data-wk-inc="${esc(m.id)}" aria-label="+" ${n >= capOf(m.id) ? 'disabled' : ''}>+</button></span></li>`;
      }).join('') : `<li class="muted wk-none">${esc(w('nothing'))}</li>`) : `<li class="muted wk-none">${esc(w('noMenu'))}</li>`}</ul>
<div class="wk-bar wk-cartbar"><p class="wk-total"><span>${esc(s.n ? w('items')(s.n) : w('empty'))}${fee && s.n ? ` · ${esc(w('service')(fee))}` : ''}</span><b>${money(s.total)}</b></p>
<div class="wk-btns">${addTo ? `<button type="button" class="wk-cta" data-wk-saveadd ${s.n ? '' : 'disabled'}>${esc(w('saveAdd'))}</button>` : `<button type="button" class="quiet wk-openb" data-wk-openb ${s.n && st.table ? '' : 'disabled'}>${esc(w('open'))}</button><button type="button" class="wk-cta" data-wk-now ${s.n ? '' : 'disabled'}>${esc(w('payNow'))}</button>`}</div></div>`;
      bindTabs();
      body.querySelectorAll('[data-wk-table]').forEach((b) => (b.onclick = () => {
        st.table = Number(b.dataset.wkTable) || 0;
        draw();
      }));
      const qi = body.querySelector('[data-wk-q]');
      qi.oninput = () => {
        st.q = qi.value;
        const pos = qi.selectionStart;
        draw();
        const again = body.querySelector('[data-wk-q]');
        again.focus();
        try {
          again.setSelectionRange(pos, pos);
        } catch {}
      };
      body.querySelectorAll('[data-wk-cat]').forEach((b) => (b.onclick = () => {
        st.cat = b.dataset.wkCat;
        draw();
      }));
      body.querySelectorAll('[data-wk-inc]').forEach((b) => (b.onclick = () => {
        const v = st.cart.get(b.dataset.wkInc) || { qty: 0, comment: '' };
        v.qty = Math.min(capOf(b.dataset.wkInc), v.qty + 1);
        if (!v.qty) return;
        st.cart.set(b.dataset.wkInc, v);
        draw();
      }));
      body.querySelectorAll('[data-wk-dec]').forEach((b) => (b.onclick = () => {
        const v = st.cart.get(b.dataset.wkDec);
        if (!v) return;
        v.qty -= 1;
        if (v.qty <= 0) st.cart.delete(b.dataset.wkDec);
        draw();
      }));
      const k = body.querySelector('[data-wk-kds]');
      if (k) k.onchange = () => (st.kds = k.checked);
      body.querySelector('[data-wk-openb]')?.addEventListener('click', (e) => submitMenu('open', e.currentTarget));
      body.querySelector('[data-wk-now]')?.addEventListener('click', () => {
        st.step = 'pay';
        draw();
      });
      body.querySelector('[data-wk-saveadd]')?.addEventListener('click', (e) => submitMenu('add', e.currentTarget));
    }
    function bindTabs() {
      body.querySelectorAll('[data-wk-tab]').forEach((b) => (b.onclick = () => {
        if (st.tab !== b.dataset.wkTab && b.dataset.wkTab === 'quick') st.table = 0; // Tezkor summa: Stolsiz by default
        st.tab = b.dataset.wkTab;
        st.step = 'pick';
        draw();
      }));
    }
    const items = () => [...st.cart].map(([menuId, v]) => ({ menuId, qty: v.qty, comment: v.comment || '' }));
    async function run(btn, fn) {
      btn.disabled = true;
      try {
        await fn();
      } catch (e) {
        btn.disabled = false;
        toast(e.message);
      }
    }
    function submitMenu(mode, btn) {
      if (mode !== 'add' && !okToSeat()) return;
      return run(btn, async () => {
        const base = { restaurantId, items: items(), servicePercent: fee };
        let out;
        if (mode === 'add') out = await api('/api/table-orders', 'POST', { ...base, action: 'save', table: addTo.number, version: addTo.order.version });
        else if (mode === 'open') out = await api('/api/table-orders', 'POST', { ...base, action: 'walkin_open', table: st.table, kds: st.kds, note: st.note || '' });
        else out = await api('/api/table-orders', 'POST', { ...base, action: 'walkin_now', table: st.table, kds: st.kds, payment: st.pay, note: st.note || '' });
        done(mode === 'now' ? out.order : null, mode === 'open' ? w('opened')(tName(st.table)) : w('saved'));
      });
    }
    function submitQuick(btn) {
      if (!(st.amount >= 1000)) return toast(w('badAmount'));
      if (!okToSeat()) return;
      return run(btn, async () => {
        const out = await api('/api/table-orders', 'POST', { restaurantId, action: 'walkin_now', table: st.table, manualTotal: st.amount, payment: st.pay, note: st.note || '', kds: false });
        done(out.order, w('saved'));
      });
    }
    function done(order, msg) {
      reload();
      if (!order) {
        toast(msg);
        return d.close();
      }
      success(body, order);
    }
    draw();
  }

  function success(body, o) {
    body.innerHTML = `<div class="wk-done" role="status"><span class="wk-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span><h3>${esc(w('closed')(o.receiptNo || ''))}</h3><p class="wk-paysum"><span>${esc(tName(o.table))} · ${esc(w(o.payment) || o.payment)}</span><b>${money(o.settle ? o.settle.received ?? o.settle.due : o.total)}</b></p><div class="wk-btns"><a class="quiet" href="${esc(o.receiptUrl)}" target="_blank" rel="noopener">${esc(w('receipt'))}</a><button type="button" class="wk-cta" data-wk-closeall>${esc(w('close'))}</button></div></div>`;
    body.querySelector('[data-wk-closeall]').onclick = () => body.closest('dialog')?.close();
  }

  /** "Hisobni yopish": payment, the amount (pre-filled, can be changed — then confirmed), close. */
  function billDialog(restaurantId, t, reload) {
    if (!t?.order) return;
    const o = t.order;
    const d = dialogShell('wk-dialog', w('closeT')(tName(t.number)));
    const body = d.querySelector('.wk-body');
    let pay = 'cash';
    const due = o.settle ? o.settle.due : o.total; // a booked guest pays what is left after the deposit
    body.innerHTML = `<ul class="wk-billlines">${o.items.map((i) => `<li><span>${esc(i.name)} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}${o.service ? `<li class="muted"><span>${esc(w('service')(o.servicePercent))}</span><b>${money(o.service)}</b></li>` : ''}</ul>
${o.settle ? `<ul class="wk-billlines"><li><span>${esc(w('hallSum'))}</span><b>${money(o.total)}</b></li>${o.settle.preorder ? `<li><span>${esc(w('pre'))}${o.settle.items?.length ? `<br><small class="muted">${esc(o.settle.items.map((i) => `${i.name} × ${i.quantity}`).join(', '))}</small>` : ''}</span><b>${money(o.settle.preorder)}</b></li>` : ''}<li><span>${esc(w('dep'))}</span><b>−${money(o.settle.prepaid)}</b></li></ul>` : ''}
<p class="wk-paysum"><span>${esc(w(o.settle ? 'due' : 'total'))}</span><b>${money(due)}</b></p>
<div class="wk-field"><span>${esc(w('pay'))}</span>${payPills('wk-bpay', pay)}</div>
<label class="wk-field"><span>${esc(w('adjust'))}</span><input class="wk-amount" data-wk-final inputmode="numeric" value="${num(due)}"></label>
<p class="wk-warn" data-wk-adjnote hidden>${esc(w('adjusted'))}</p>
<div class="wk-bar"><button type="button" class="wk-cta" data-wk-closebill>${esc(w('confirm'))}</button></div>`;
    const fin = body.querySelector('[data-wk-final]');
    fin.oninput = () => {
      const v = Number(digits(fin.value)) || 0;
      fin.value = v || !due ? num(v) : '';
      body.querySelector('[data-wk-adjnote]').hidden = v === due;
    };
    body.querySelectorAll('input[name="wk-bpay"]').forEach((r) => (r.onchange = () => (pay = r.value)));
    body.querySelector('[data-wk-closebill]').onclick = async (e) => {
      const btn = e.currentTarget,
        v = Number(digits(fin.value)) || 0;
      if (!v && due) return toast(w('badAmount'));
      btn.disabled = true;
      try {
        const out = await api('/api/table-orders', 'POST', { restaurantId, action: 'close', orderId: o.id, version: o.version, payment: pay, ...(v !== due ? (o.settle ? { received: v } : { finalTotal: v }) : {}) });
        reload();
        success(body, out.order);
      } catch (err) {
        btn.disabled = false;
        toast(err.message);
      }
    };
  }

  /** Owner only: void a closed receipt with a reason (admin_audit on the server). */
  function voidDialog(restaurantId, o, reload) {
    if (!o) return;
    const d = dialogShell('wk-dialog', w('voidT'));
    const body = d.querySelector('.wk-body');
    body.innerHTML = `<p class="wk-paysum"><span>${esc(o.receiptNo || '')} · ${esc(tName(o.table))}</span><b>${money(o.total)}</b></p><label class="wk-field"><span>${esc(w('voidWhy'))}</span><textarea data-wk-why rows="3" maxlength="200" required></textarea></label><div class="wk-bar"><button type="button" class="danger-button" data-wk-dovoid>${esc(w('voidB'))}</button></div>`;
    body.querySelector('[data-wk-dovoid]').onclick = async (e) => {
      const why = body.querySelector('[data-wk-why]').value.trim();
      const btn = e.currentTarget;
      if (why.length < 3) return body.querySelector('[data-wk-why]').focus();
      btn.disabled = true;
      try {
        await api('/api/table-orders', 'POST', { restaurantId, action: 'void', orderId: o.id, reason: why });
        toast(w('voidOk'));
        d.close();
        reload();
      } catch (err) {
        btn.disabled = false;
        toast(err.message);
      }
    };
  }

  window.RFWalkin = { mount, setting };
})();
