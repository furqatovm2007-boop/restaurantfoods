/*
 * Dekoratsiya — the 5th section (client) and its management (owner / manager).
 *  Client  #/dekor                    the restaurants that offer decorations, then one restaurant's list
 *          #/dekor?r=<id>             one restaurant: category pills (Barchasi · Tug‘ilgan kun · Romantik ·
 *          #/restaurant/<id>/decor    Oilaviy / Yubiley · VIP / Maxsus), cards with photo, badge, price,
 *                                     "Qo‘shish" / "✓ Qo‘shildi" and a quantity stepper, one note.
 *          The picks are kept in this browser (one restaurant at a time, 2 days) and go with the booking:
 *          RFDecor.payload(rid) → { decorations: [{ id, quantity }], decorationNote } for /api/bookings(/quick);
 *          the server re-prices them, checks preparation time and adds them to the booking's lines, so they
 *          show in the receipt, the prepayment, the restaurant's Telegram card and the staff's Zakazlar.
 *  Owner / manager  #/dekor-manage    add / edit / switch off / delete decorations in the 4 categories
 *          (title, photo — compressed in the browser, description, price, minimum preparation time).
 * Data: /api/decorations (app/decorations.ts) — stored in app_settings, no database migration.
 */
(() => {
  'use strict';
  const CATS = [
    ['birthday', '', { uz: 'Tug‘ilgan kun', ru: 'День рождения', en: 'Birthday' }],
    ['romantic', '', { uz: 'Romantik', ru: 'Романтика', en: 'Romantic' }],
    ['family', '', { uz: 'Oilaviy / Yubiley', ru: 'Семья / Юбилей', en: 'Family / Anniversary' }],
    ['vip', '', { uz: 'VIP / Maxsus', ru: 'VIP / Особое', en: 'VIP / Special' }],
  ];
  const L = {
    uz: { title: 'Dekoratsiya', sub: 'Bron uchun bezaklarni tanlang — istalgan turlarni birga qo‘shish mumkin', all: 'Barchasi', add: 'Qo‘shish', added: '✓ Qo‘shildi', note: 'Bezak bo‘yicha izoh', notePh: '«Tug‘ilgan kuning bilan!» yozuvi bilan, pushti rangda', prep: (n) => `Kamida ${n} soat oldin`, sel: (n) => `${n} ta bezak tanlandi`, total: 'Jami', book: 'Stol band qilish', none: 'Bu restoranda hozircha dekoratsiya yo‘q.', noRest: 'Hozircha dekoratsiya taklif qiladigan restoran yo‘q.', pick: 'Restoranni tanlang', count: (n) => `${n} ta bezak`, other: 'Boshqa restoran', clear: 'Tozalash', switched: 'Oldingi restoran bezaklari olib tashlandi.', back: 'Orqaga', inBooking: 'Bronga qo‘shiladigan bezaklar', edit: 'Tahrirlash', change: 'O‘zgartirish',
      mTitle: 'Dekoratsiya', mSub: 'Bezak paketlari: tug‘ilgan kun, romantik, oilaviy, VIP', mNew: '+ Yangi bezak', mCat: 'TURI', mName: 'NOMI', mDesc: 'TAVSIF', mPrice: 'NARXI (SO‘M)', mPrep: 'TAYYORLASH VAQTI', mPrepNo: 'Shart emas', mPrepH: (n) => `Kamida ${n} soat oldin`, mPhoto: 'RASM', mPhotoPick: 'Rasm tanlang', mSave: 'Saqlash', mCancel: 'Bekor qilish', mDel: 'O‘chirish', mDelQ: (n) => `“${n}” o‘chirilsinmi?`, mOn: 'Faol', mOff: 'O‘chirilgan', mSaved: 'Saqlandi', mDeleted: 'O‘chirildi', mEmpty: 'Hali bezak qo‘shilmagan. “+ Yangi bezak” tugmasini bosing.', mNoRest: 'Avval restoraningizni qo‘shing.', mDenied: 'Dekoratsiyalarni faqat restoran egasi yoki menejeri boshqaradi.', mUp: 'Rasm yuklanmoqda…' },
    ru: { title: 'Декор', sub: 'Выберите украшения к брони — можно сочетать любые виды', all: 'Все', add: 'Добавить', added: '✓ Добавлено', note: 'Комментарий к декору', notePh: 'С надписью «С днём рождения!», в розовом цвете', prep: (n) => `Минимум за ${n} ч`, sel: (n) => `Выбрано украшений: ${n}`, total: 'Итого', book: 'Забронировать стол', none: 'В этом ресторане пока нет декора.', noRest: 'Пока нет ресторанов с декором.', pick: 'Выберите ресторан', count: (n) => `${n} вариантов`, other: 'Другой ресторан', clear: 'Очистить', switched: 'Декор прошлого ресторана убран.', back: 'Назад', inBooking: 'Декор к брони', edit: 'Изменить', change: 'Изменить',
      mTitle: 'Декор', mSub: 'Пакеты украшений: день рождения, романтика, семья, VIP', mNew: '+ Новый декор', mCat: 'ТИП', mName: 'НАЗВАНИЕ', mDesc: 'ОПИСАНИЕ', mPrice: 'ЦЕНА (СУМ)', mPrep: 'ВРЕМЯ ПОДГОТОВКИ', mPrepNo: 'Не нужно', mPrepH: (n) => `Минимум за ${n} ч`, mPhoto: 'ФОТО', mPhotoPick: 'Выбрать фото', mSave: 'Сохранить', mCancel: 'Отмена', mDel: 'Удалить', mDelQ: (n) => `Удалить «${n}»?`, mOn: 'Активно', mOff: 'Выключено', mSaved: 'Сохранено', mDeleted: 'Удалено', mEmpty: 'Декора пока нет. Нажмите «+ Новый декор».', mNoRest: 'Сначала добавьте ресторан.', mDenied: 'Декором управляет владелец или менеджер ресторана.', mUp: 'Фото загружается…' },
    en: { title: 'Decor', sub: 'Pick decorations for your booking — combine any types', all: 'All', add: 'Add', added: '✓ Added', note: 'Note for the decoration', notePh: 'With “Happy birthday!” written on it, in pink', prep: (n) => `At least ${n} h ahead`, sel: (n) => `${n} decorations chosen`, total: 'Total', book: 'Book a table', none: 'This restaurant has no decorations yet.', noRest: 'No restaurants offer decorations yet.', pick: 'Choose a restaurant', count: (n) => `${n} decorations`, other: 'Another restaurant', clear: 'Clear', switched: 'The previous restaurant’s decorations were removed.', back: 'Back', inBooking: 'Decorations for this booking', edit: 'Edit', change: 'Change',
      mTitle: 'Decor', mSub: 'Decoration packages: birthday, romantic, family, VIP', mNew: '+ New decoration', mCat: 'TYPE', mName: 'TITLE', mDesc: 'DESCRIPTION', mPrice: 'PRICE (UZS)', mPrep: 'PREPARATION TIME', mPrepNo: 'Not needed', mPrepH: (n) => `At least ${n} h ahead`, mPhoto: 'PHOTO', mPhotoPick: 'Choose a photo', mSave: 'Save', mCancel: 'Cancel', mDel: 'Delete', mDelQ: (n) => `Delete “${n}”?`, mOn: 'On', mOff: 'Off', mSaved: 'Saved', mDeleted: 'Deleted', mEmpty: 'No decorations yet. Tap “+ New decoration”.', mNoRest: 'Add your restaurant first.', mDenied: 'Only the restaurant’s owner or manager manages decorations.', mUp: 'Uploading the photo…' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const catName = (id) => (CATS.find((x) => x[0] === id) || CATS[3])[2][lang()] || (CATS.find((x) => x[0] === id) || CATS[3])[2].uz;
  const catIco = (id) => (CATS.find((x) => x[0] === id) || CATS[3])[1];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ' + (lang() === 'ru' ? 'сум' : lang() === 'en' ? 'UZS' : 'so‘m');
  const say = (m, type) => (window.RFToast ? window.RFToast.show(m, type) : alert(m));
  const call = (path, method, body) => (typeof api === 'function' ? api(path, method, body) : fetch(path, { method: method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Xato'); return d; }));
  const SPARK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4M4 17v2M5 18H3"/></svg>';

  // ---------- picks (this browser; one restaurant at a time, kept 2 days) ----------
  const KEY = 'rf-decor-v1';
  function read() {
    try {
      const x = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (x && x.rid && x.items && Date.now() - (x.at || 0) < 2 * 86400000) return x;
    } catch {}
    return null;
  }
  function write(x) {
    try {
      if (!x || (!Object.keys(x.items).length && !x.note)) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify({ ...x, at: Date.now() }));
    } catch {}
    document.dispatchEvent(new Event('rf:decor'));
  }
  function picksOf(rid) {
    const x = read();
    return x && x.rid === rid ? x : { rid, items: {}, note: '' };
  }
  function setQty(rid, id, q) {
    let x = read();
    if (x && x.rid !== rid && Object.keys(x.items).length) say(w('switched'), 'info');
    if (!x || x.rid !== rid) x = { rid, items: {}, note: '' };
    if (q > 0) x.items[id] = Math.min(10, q);
    else delete x.items[id];
    write(x);
  }
  function setNote(rid, note) {
    const x = picksOf(rid);
    x.note = String(note || '').slice(0, 300);
    write(x);
  }
  /** For the booking request: { decorations, decorationNote } or {} (nothing picked for this restaurant). */
  function payload(rid) {
    const x = read();
    if (!x || x.rid !== rid) return {};
    const decorations = Object.entries(x.items).map(([id, quantity]) => ({ id, quantity }));
    return decorations.length ? { decorations, ...(x.note ? { decorationNote: x.note } : {}) } : {};
  }
  const clear = (rid) => {
    const x = read();
    if (x && (!rid || x.rid === rid)) write(null);
  };

  // A restaurant's list (cached for a minute): only switched-on items for guests.
  const cache = new Map();
  async function listOf(rid, fresh) {
    const hit = cache.get(rid);
    if (!fresh && hit && Date.now() - hit.at < 60000) return hit.list;
    const list = (await call('/api/decorations?restaurantId=' + encodeURIComponent(rid))).decorations || [];
    cache.set(rid, { at: Date.now(), list });
    return list;
  }

  /** The picked decorations as a block for the checkout / cart (empty string when none). */
  function summaryHtml(rid) {
    const x = picksOf(rid),
      hit = cache.get(rid);
    const ids = Object.keys(x.items);
    if (!ids.length) return '';
    const rows = ids.map((id) => ({ d: hit?.list.find((y) => y.id === id), q: x.items[id] })).filter((r) => r.d);
    if (hit && !rows.length) return '';
    const total = rows.reduce((s, r) => s + r.d.price * r.q, 0);
    return `<div class="rf-dec-sum" data-decor-sum><p class="rf-dec-sum-t">${SPARK}<b>${h(w('inBooking'))}</b><a href="#/restaurant/${encodeURIComponent(rid)}/decor">${h(w('change'))}</a></p>${rows.length ? `<ul>${rows.map((r) => `<li><span>${catIco(r.d.category)} ${h(r.d.name)}${r.q > 1 ? ' × ' + r.q : ''}</span><b>${money(r.d.price * r.q)}</b></li>`).join('')}</ul>` : `<p class="muted">${h(w('sel')(ids.length))}</p>`}${x.note ? `<p class="rf-dec-sum-note">${h(x.note)}</p>` : ''}${rows.length ? `<p class="rf-dec-sum-total"><span>${h(w('total'))}</span><b>${money(total)}</b></p>` : ''}</div>`;
  }
  // The block refreshes itself once the list arrives (the checkout is drawn before it).
  function hydrateSummary(rid) {
    if (!Object.keys(picksOf(rid).items).length) return;
    listOf(rid)
      .then(() => document.querySelectorAll('[data-decor-sum]').forEach((el) => (el.outerHTML = summaryHtml(rid))))
      .catch(() => {});
  }

  // ---------- client: one restaurant's decorations ----------
  const pills = (cat) => `<div class="rf-dec-pills" role="group" aria-label="${h(w('title'))}"><button type="button" data-dec-cat="" aria-pressed="${!cat}">${h(w('all'))}</button>${CATS.map(([id, ico]) => `<button type="button" data-dec-cat="${id}" aria-pressed="${cat === id}">${ico} ${h(catName(id))}</button>`).join('')}</div>`;
  function card(d, q) {
    return `<article class="rf-dec-card${q ? ' on' : ''}" data-dec="${h(d.id)}"><div class="rf-dec-media">${d.image ? `<img src="${h(d.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<span class="rf-dec-ph" aria-hidden="true">${catIco(d.category)}</span>`}<span class="rf-dec-badge">${catIco(d.category)} ${h(catName(d.category))}</span></div><div class="rf-dec-body"><h3>${h(d.name)}</h3>${d.description ? `<p class="rf-dec-desc">${h(d.description)}</p>` : ''}${d.prepHours ? `<p class="rf-dec-prep">${h(w('prep')(d.prepHours))}</p>` : ''}<div class="rf-dec-foot"><b class="rf-dec-price">${money(d.price)}</b>${q ? `<div class="rf-dec-step"><button type="button" data-dec-step="-1" aria-label="−">−</button><span aria-live="polite">${q}</span><button type="button" data-dec-step="1" aria-label="+">+</button></div>` : ''}</div><button type="button" class="rf-dec-toggle${q ? ' on' : ''}" data-dec-toggle aria-pressed="${!!q}">${h(q ? w('added') : w('add'))}</button></div></article>`;
  }
  async function restaurantView(r, seq, opts = {}) {
    if (typeof page !== 'function') return;
    let cat = '';
    const head = opts.head || `<div class="adm-subhead"><a class="adm-back" href="${opts.back || '#/dekor?all=1'}">← ${h(opts.back ? w('back') : w('other'))}</a></div>`;
    page(w('title'), `<div class="rf-dec">${head}${opts.head ? '' : `<div class="rf-dec-head"><span class="rf-dec-ico">${SPARK}</span><div><h1>${h(w('title'))}</h1><p>${h(r.name)}</p></div></div>`}<p class="muted rf-dec-sub">${h(w('sub'))}</p><div data-dec-pills>${pills(cat)}</div><div class="rf-dec-grid" data-dec-grid><p class="muted">…</p></div><label class="rf-dec-note">${h(w('note'))}<textarea data-dec-note rows="2" maxlength="300" placeholder="${h(w('notePh'))}">${h(picksOf(r.id).note)}</textarea></label><div class="rf-dec-bar" data-dec-bar hidden></div></div>`);
    const root = document.querySelector('#content .rf-dec');
    const grid = root.querySelector('[data-dec-grid]');
    let list = [];
    try {
      list = await listOf(r.id, true);
    } catch (e) {
      grid.innerHTML = `<p class="notice">${h(e.message)}</p>`;
      return;
    }
    if (typeof state !== 'undefined' && seq && seq !== state.seq) return;
    const bookHref = opts.bookHref || '#/restaurant/' + encodeURIComponent(r.id);
    const draw = () => {
      const x = picksOf(r.id);
      // Items that are gone or switched off leave the picks.
      for (const id of Object.keys(x.items)) if (!list.some((d) => d.id === id)) setQty(r.id, id, 0);
      const shown = list.filter((d) => !cat || d.category === cat);
      grid.innerHTML = list.length ? (shown.length ? shown.map((d) => card(d, picksOf(r.id).items[d.id] || 0)).join('') : `<p class="muted rf-dec-empty">${catIco(cat)} —</p>`) : `<p class="muted rf-dec-empty">${h(w('none'))}</p>`;
      const items = Object.entries(picksOf(r.id).items).map(([id, q]) => ({ d: list.find((d) => d.id === id), q })).filter((y) => y.d);
      const n = items.reduce((s, y) => s + y.q, 0),
        total = items.reduce((s, y) => s + y.d.price * y.q, 0);
      const bar = root.querySelector('[data-dec-bar]');
      bar.hidden = !n;
      bar.innerHTML = n ? `<div><b>${h(w('sel')(n))}</b><span>${h(w('total'))}: ${money(total)}</span></div><button type="button" class="quiet rf-dec-clear" data-dec-clear>${h(w('clear'))}</button><a class="primary rf-dec-go" href="${bookHref}">${h(w('book'))} →</a>` : '';
      document.body.classList.toggle('rf-dec-has-bar', !!n);
    };
    draw();
    root.querySelector('[data-dec-pills]').onclick = (e) => {
      const b = e.target.closest('[data-dec-cat]');
      if (!b) return;
      cat = b.dataset.decCat;
      root.querySelector('[data-dec-pills]').innerHTML = pills(cat);
      draw();
    };
    grid.onclick = (e) => {
      const el = e.target.closest('[data-dec]');
      if (!el) return;
      const id = el.dataset.dec,
        q = picksOf(r.id).items[id] || 0;
      if (e.target.closest('[data-dec-toggle]')) setQty(r.id, id, q ? 0 : 1);
      else if (e.target.closest('[data-dec-step]')) setQty(r.id, id, q + Number(e.target.closest('[data-dec-step]').dataset.decStep));
      else return;
      draw();
      grid.querySelector(`[data-dec="${CSS.escape(id)}"] [data-dec-toggle]`)?.focus({ preventScroll: true });
    };
    root.querySelector('[data-dec-note]').oninput = (e) => setNote(r.id, e.target.value);
    root.querySelector('[data-dec-bar]').onclick = (e) => {
      if (!e.target.closest('[data-dec-clear]')) return;
      clear(r.id);
      draw();
    };
  }
  addEventListener('hashchange', () => {
    if (!/^#\/(dekor|restaurant\/[^/]+\/decor)\b/.test(location.hash)) document.body.classList.remove('rf-dec-has-bar');
  });

  // ---------- client: the 5th section ----------
  async function clientPage(seq) {
    if (typeof page !== 'function') return;
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    if (typeof loadCatalog === 'function') await loadCatalog().catch(() => null);
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    const catalog = (typeof state !== 'undefined' && state.catalog) || [];
    const rid = q.get('r') || (q.get('all') ? '' : read()?.rid || '');
    const r = rid && catalog.find((x) => x.id === rid);
    if (r) return restaurantView(r, seq);
    page(w('title'), `<div class="rf-dec"><div class="rf-dec-head"><span class="rf-dec-ico">${SPARK}</span><div><h1>${h(w('title'))}</h1><p>${h(w('sub'))}</p></div></div><div data-dec-pills>${pills('')}</div><h2 class="rf-dec-h2">${h(w('pick'))}</h2><div class="rf-dec-rests" data-dec-rests><p class="muted">…</p></div></div>`);
    const box = document.querySelector('[data-dec-rests]');
    let rows = [];
    try {
      rows = (await call('/api/decorations')).restaurants || [];
    } catch (e) {
      box.innerHTML = `<p class="notice">${h(e.message)}</p>`;
      return;
    }
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    let cat = '';
    const draw = () => {
      const list = rows.map((x) => ({ ...x, r: catalog.find((y) => y.id === x.id) })).filter((x) => x.r && (!cat || x.categories.includes(cat)));
      box.innerHTML = list.length
        ? list
            .map(
              (x) => `<a class="rf-dec-rest" href="#/dekor?r=${encodeURIComponent(x.id)}">${x.r.image_url ? `<img src="${h(x.r.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="rf-dec-ph" aria-hidden="true"></span>'}<span class="rf-dec-rest-b"><b>${h(x.r.name)}</b><small>${h(w('count')(x.count))} · ${x.categories.map(catIco).join(' ')}</small></span><span aria-hidden="true">›</span></a>`,
            )
            .join('')
        : `<p class="muted rf-dec-empty">${h(w('noRest'))}</p>`;
    };
    draw();
    document.querySelector('#content [data-dec-pills]').onclick = (e) => {
      const b = e.target.closest('[data-dec-cat]');
      if (!b) return;
      cat = b.dataset.decCat;
      document.querySelector('#content [data-dec-pills]').innerHTML = pills(cat);
      draw();
    };
  }

  // ---------- owner / manager ----------
  async function uploadPhoto(file, rid) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) throw new Error('JPG / PNG / WebP ≤ 20 MB');
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)),
      cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(bmp.width * s));
    cv.height = Math.max(1, Math.round(bmp.height * s));
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close?.();
    // WebP, 1200 px, ~250 KB (public/file-upload.js RFImage).
    const blob = window.RFImage ? await window.RFImage.fromCanvas(cv, 'decor') : await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.84));
    const res = await fetch('/api/media?scope=decor&restaurantId=' + encodeURIComponent(rid), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Upload failed');
    return d.url;
  }
  /** The restaurant this owner / manager manages: the owner's chosen one, or the manager's workplace. */
  async function managedPlace() {
    const u = typeof state !== 'undefined' ? state.user : null;
    if (!u) return null;
    const staff = (u.staff || []).filter((m) => m.role === 'manager');
    if (u.role === 'restaurant_owner' || u.role === 'admin') {
      const d = await call('/api/manage').catch(() => null);
      const list = d?.restaurants || [];
      const r = list.find((x) => x.id === state.managedRestaurant) || list[0];
      if (r) return { id: r.id, name: r.name };
    }
    let saved = '';
    try {
      saved = localStorage.getItem('rf-staff-restaurant') || '';
    } catch {}
    const m = staff.find((x) => x.restaurantId === saved) || staff[0];
    return m ? { id: m.restaurantId, name: m.name } : null;
  }
  const PREP = [0, 1, 2, 3, 4, 6, 12, 24, 48];
  function form(d) {
    const x = d || { category: 'birthday', name: '', description: '', price: '', prepHours: 0, image: '', active: true };
    return `<form class="form rf-dec-form" data-dec-form novalidate><input type="hidden" name="id" value="${h(x.id || '')}"><input type="hidden" name="image" value="${h(x.image || '')}"><label>${h(w('mCat'))}<select name="category">${CATS.map(([id, ico]) => `<option value="${id}" ${x.category === id ? 'selected' : ''}>${ico} ${h(catName(id))}</option>`).join('')}</select></label><label>${h(w('mName'))}<input name="name" required minlength="2" maxlength="60" value="${h(x.name)}"></label><div class="rf-dec-photo"><span class="rf-dec-photo-t">${h(w('mPhoto'))}</span><div class="rf-dec-photo-row">${x.image ? `<img src="${h(x.image)}" alt="" data-dec-preview loading="lazy" decoding="async">` : '<span class="rf-dec-ph" data-dec-preview aria-hidden="true"></span>'}<label class="quiet rf-dec-photo-pick">${h(w('mPhotoPick'))}<input type="file" accept="image/jpeg,image/png,image/webp" data-dec-file hidden></label></div></div><label>${h(w('mDesc'))}<textarea name="description" rows="2" maxlength="300">${h(x.description)}</textarea></label><div class="two"><label>${h(w('mPrice'))}<input name="price" type="number" inputmode="numeric" min="0" max="20000000" step="1000" required value="${h(x.price)}"></label><label>${h(w('mPrep'))}<select name="prepHours">${PREP.map((n) => `<option value="${n}" ${Number(x.prepHours) === n ? 'selected' : ''}>${h(n ? w('mPrepH')(n) : w('mPrepNo'))}</option>`).join('')}</select></label></div><p class="form-message" data-dec-msg role="status"></p><div class="rf-dec-form-act"><button type="button" class="quiet" data-dec-cancel>${h(w('mCancel'))}</button><button class="primary">${h(w('mSave'))}</button></div></form>`;
  }
  async function managePage(seq) {
    if (typeof page !== 'function') return;
    const back = `<div class="adm-subhead"><a class="adm-back" href="#/manage">← ${h(w('back'))}</a></div>`;
    page(w('mTitle'), `<div class="adm-root rf-dec rf-dec-admin">${back}<h1 class="adm-title"><span class="adm-ico pink">${SPARK}</span><span>${h(w('mTitle'))}</span></h1><p class="muted">${h(w('mSub'))}</p><div data-dec-box><p class="muted">…</p></div></div>`);
    const box = document.querySelector('[data-dec-box]');
    const place = await managedPlace().catch(() => null);
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    if (!place) return (box.innerHTML = `<p class="notice">${h(w('mNoRest'))}</p>`);
    return mountManager(box, place);
  }
  /**
   * The manager itself, in any box: the standalone #/dekor-manage page and step 5 of the setup wizard
   * (public/mvp.js) show the same list. opts.onChange(list) after every save / switch / delete.
   */
  async function mountManager(box, place, opts = {}) {
    let list = [],
      cat = '',
      editing = null; // null: list; {}: new; item: edit
    try {
      list = (await call('/api/decorations?all=1&restaurantId=' + encodeURIComponent(place.id))).decorations || [];
    } catch (e) {
      return (box.innerHTML = `<p class="notice">${h(/403|ruxsat/i.test(e.message) ? w('mDenied') : e.message)}</p>`);
    }
    opts.onChange?.(list);
    const row = (d) =>
      `<article class="rf-dec-item${d.active ? '' : ' off'}" data-dec-id="${h(d.id)}">${d.image ? `<img src="${h(d.image)}" alt="" loading="lazy">` : `<span class="rf-dec-ph" aria-hidden="true">${catIco(d.category)}</span>`}<div class="rf-dec-item-b"><span class="rf-dec-badge">${catIco(d.category)} ${h(catName(d.category))}</span><b>${h(d.name)}</b><small>${money(d.price)}${d.prepHours ? ' · ' + h(w('prep')(d.prepHours)) : ''}</small>${d.description ? `<small class="muted">${h(d.description)}</small>` : ''}</div><div class="rf-dec-item-act"><label class="rf-dec-switch" title="${h(d.active ? w('mOn') : w('mOff'))}"><input type="checkbox" class="rf-switch" data-dec-active ${d.active ? 'checked' : ''}><span>${h(d.active ? w('mOn') : w('mOff'))}</span></label><button type="button" class="quiet" data-dec-edit>${h(w('edit'))}</button><button type="button" class="quiet danger" data-dec-del>${h(w('mDel'))}</button></div></article>`;
    const draw = () => {
      if (editing) {
        box.innerHTML = form(editing.id ? editing : null);
        bindForm();
        return;
      }
      const shown = list.filter((d) => !cat || d.category === cat);
      box.innerHTML = `<div class="rf-dec-admin-top"><div data-dec-pills>${pills(cat)}</div><button type="button" class="primary" data-dec-new>${h(w('mNew'))}</button></div><div class="rf-dec-items">${shown.length ? shown.map(row).join('') : `<p class="muted rf-dec-empty">${h(w('mEmpty'))}</p>`}</div>`;
    };
    const save = async (action, extra) => {
      const d = await call('/api/decorations', 'POST', { restaurantId: place.id, action, ...extra });
      list = d.decorations || [];
      cache.delete(place.id);
      opts.onChange?.(list);
    };
    function bindForm() {
      const f = box.querySelector('[data-dec-form]'),
        msg = f.querySelector('[data-dec-msg]');
      f.querySelector('[data-dec-cancel]').onclick = () => ((editing = null), draw());
      f.querySelector('[data-dec-file]').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const btn = f.querySelector('button.primary');
        btn.disabled = true;
        msg.textContent = w('mUp');
        try {
          const url = await uploadPhoto(file, place.id);
          f.elements.image.value = url;
          f.querySelector('[data-dec-preview]').outerHTML = `<img src="${h(url)}" alt="" data-dec-preview loading="lazy" decoding="async">`;
          msg.textContent = '';
        } catch (err) {
          msg.textContent = err.message;
        }
        btn.disabled = false;
      };
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!f.reportValidity()) return;
        const b = Object.fromEntries(new FormData(f));
        const btn = f.querySelector('button.primary');
        btn.disabled = true;
        try {
          await save('save', { decoration: { id: b.id || undefined, category: b.category, name: b.name, description: b.description, price: Number(b.price), prepHours: Number(b.prepHours) || 0, image: b.image || '', active: editing.id ? editing.active !== false : true } });
          say(w('mSaved'), 'success');
          editing = null;
          draw();
        } catch (err) {
          msg.textContent = err.message;
          btn.disabled = false;
        }
      };
    }
    box.onclick = async (e) => {
      const p = e.target.closest('[data-dec-cat]');
      if (p) {
        cat = p.dataset.decCat;
        return draw();
      }
      if (e.target.closest('[data-dec-new]')) {
        editing = { category: cat || 'birthday' };
        return draw();
      }
      const item = e.target.closest('[data-dec-id]');
      if (!item) return;
      const d = list.find((x) => x.id === item.dataset.decId);
      if (e.target.closest('[data-dec-edit]')) {
        editing = d;
        return draw();
      }
      if (e.target.closest('[data-dec-del]')) {
        if (!confirm(w('mDelQ')(d.name))) return;
        try {
          await save('delete', { id: d.id });
          say(w('mDeleted'), 'success');
        } catch (err) {
          say(err.message, 'error');
        }
        return draw();
      }
    };
    box.onchange = async (e) => {
      const t = e.target.closest('[data-dec-active]');
      if (!t) return;
      const id = t.closest('[data-dec-id]').dataset.decId;
      t.disabled = true;
      try {
        await save('toggle', { id, active: t.checked });
      } catch (err) {
        say(err.message, 'error');
      }
      draw();
    };
    draw();
  }

  window.RFDecor = { clientPage, restaurantView, managePage, mountManager, payload, clear, summaryHtml, hydrateSummary, listOf, picksOf, setQty, CATS, SPARK };
})();
