/*
 * 🎉 "Katta davra / Banket" (10–200 guests) — server: /api/banquet, app/banquets.ts.
 *   RFBanquet.button(r)          "Katta davra (10+ kishi)" for the restaurant / booking page
 *   RFBanquet.open(r, { guests }) the modal: date, time, guests 10–200, occasion, budget per person, comment,
 *                                name and phone (public/phone-input.js, the signed-in number filled in)
 *   Zakazlar (owner / manager): "Banket so‘rovlari" — new ones first, "Tasdiqlandi" / "Bekor qilindi".
 */
(() => {
  'use strict';
  const L = {
    uz: { btn: 'Katta davra (10+ kishi)', title: 'Katta davra / Banket', sub: '10 kishidan ko‘p mehmon uchun restoran siz bilan bog‘lanib, joy va menyuni kelishadi.', date: 'SANA', time: 'VAQT', guests: 'MEHMONLAR SONI (10–200)', occ: 'TADBIR', budget: 'BYUDJET (1 KISHIGA, SO‘M) — ixtiyoriy', comment: 'IZOH', commentPh: 'Masalan: alohida zal, karnay-surnay, tort…', name: 'ISMINGIZ', phone: 'Telefon', send: 'So‘rov yuborish', sending: 'Yuborilmoqda…', sent: 'So‘rov restoranga yuborildi — tez orada bog‘lanishadi', close: 'Yopish', o: { birthday: 'Tug‘ilgan kun', friends: 'Gap / Do‘stlar', family: 'Oilaviy tadbir', corporate: 'Korporativ' }, hint: '10 va undan ortiq mehmon? Katta davra so‘rovini yuboring — restoran zal va menyuni alohida tayyorlaydi.', list: 'Banket so‘rovlari', none: 'Hali banket so‘rovi yo‘q.', ok: 'Tasdiqlash', no: 'Bekor qilish', okD: 'Tasdiqlandi', noD: 'Bekor qilindi', newT: 'Yangi', per: '/ kishi', people: 'kishi' },
    ru: { btn: 'Большая компания (10+)', title: 'Большая компания / Банкет', sub: 'Для 10+ гостей ресторан свяжется с вами и согласует зал и меню.', date: 'ДАТА', time: 'ВРЕМЯ', guests: 'ГОСТЕЙ (10–200)', occ: 'ПОВОД', budget: 'БЮДЖЕТ НА ЧЕЛОВЕКА (СУМ) — необязательно', comment: 'КОММЕНТАРИЙ', commentPh: 'Например: отдельный зал, музыка, торт…', name: 'ВАШЕ ИМЯ', phone: 'Телефон', send: 'Отправить заявку', sending: 'Отправляем…', sent: 'Заявка отправлена — ресторан скоро свяжется', close: 'Закрыть', o: { birthday: 'День рождения', friends: 'Встреча друзей', family: 'Семейное событие', corporate: 'Корпоратив' }, hint: '10 и больше гостей? Отправьте заявку на банкет — ресторан подготовит зал и меню.', list: 'Заявки на банкет', none: 'Заявок пока нет.', ok: 'Подтвердить', no: 'Отклонить', okD: 'Подтверждено', noD: 'Отклонено', newT: 'Новая', per: '/ чел.', people: 'гостей' },
    en: { btn: 'Large group (10+ guests)', title: 'Large group / Banquet', sub: 'For 10+ guests the restaurant will contact you to arrange the hall and menu.', date: 'DATE', time: 'TIME', guests: 'GUESTS (10–200)', occ: 'OCCASION', budget: 'BUDGET PER PERSON (UZS) — optional', comment: 'COMMENT', commentPh: 'E.g.: a private hall, live music, a cake…', name: 'YOUR NAME', phone: 'Phone', send: 'Send the inquiry', sending: 'Sending…', sent: 'Sent — the restaurant will contact you soon', close: 'Close', o: { birthday: 'Birthday', friends: 'Friends’ get-together', family: 'Family event', corporate: 'Corporate' }, hint: '10 or more guests? Send a banquet inquiry — the restaurant prepares the hall and menu.', list: 'Banquet inquiries', none: 'No banquet inquiries yet.', ok: 'Confirm', no: 'Decline', okD: 'Confirmed', noD: 'Declined', newT: 'New', per: '/ person', people: 'guests' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ' + (lang() === 'ru' ? 'сум' : lang() === 'en' ? 'UZS' : 'so‘m');
  const toast = (m, t) => window.RFToast?.show(m, t);
  const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const PARTY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.8 11.3 2 22l10.7-3.79"/><path d="M4 3h.01M22 8h.01M15 2h.01M22 20h.01"/><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10"/><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17"/><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7"/><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z"/></svg>';
  const SLOTS = Array.from({ length: 30 }, (_, i) => String(9 + Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'));

  const button = (r) => `<button type="button" class="bq-btn" data-banquet="${h(r.id)}">${PARTY}<span>${h(w().btn)}</span></button>`;
  const hint = (r) => `<div class="bq-hint" role="note"><p>${h(w().hint)}</p>${button(r)}</div>`;

  function open(r, opts = {}) {
    const t = w(),
      u = typeof state !== 'undefined' ? state.user : null;
    const phone = u?.telegram?.phone || u?.contactPhone || '';
    document.querySelector('.bq-dialog')?.remove();
    const d = document.createElement('dialog');
    d.className = 'bq-dialog';
    d.setAttribute('aria-labelledby', 'bqT');
    const phoneField = window.RFPhone ? window.RFPhone.html(phone, 'uz', lang(), t.phone) : `<label>${h(t.phone)}<input name="phone" type="tel" required value="${h(phone)}"></label>`;
    d.innerHTML = `<form class="form bq-form" novalidate><button type="button" class="bq-x" data-x aria-label="${h(t.close)}">×</button><div class="bq-head"><span class="bq-ico">${PARTY}</span><div><h2 id="bqT">${h(t.title)}</h2><p>${h(r.name)}</p></div></div><p class="muted bq-sub">${h(t.sub)}</p><div class="two"><label>${h(t.date)}<input name="date" type="date" min="${today()}" value="${today()}" required></label><label>${h(t.time)}<select name="time">${SLOTS.map((s) => `<option ${s === '19:00' ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div><label>${h(t.guests)}<input name="guests" type="number" inputmode="numeric" min="10" max="200" required value="${Math.max(10, Math.min(200, Number(opts.guests) || 10))}"></label><fieldset class="bq-occ"><legend>${h(t.occ)}</legend>${Object.entries(t.o).map(([k, v], i) => `<label><input type="radio" name="occasion" value="${k}" ${i ? '' : 'checked'}><span>${h(v)}</span></label>`).join('')}</fieldset><label>${h(t.budget)}<input name="budget" type="number" inputmode="numeric" min="0" step="10000" placeholder="150000"></label><label>${h(t.comment)}<textarea name="comment" rows="2" maxlength="500" placeholder="${h(t.commentPh)}"></textarea></label><label>${h(t.name)}<input name="name" autocomplete="name" required minlength="2" maxlength="60" value="${h(u?.name || '')}"></label>${phoneField}<p class="bq-msg" data-msg role="status"></p><button class="primary bq-send">${h(t.send)}</button></form>`;
    document.body.append(d);
    const f = d.querySelector('form');
    if (window.RFPhone && f.querySelector('[data-rf-phone]')) window.RFPhone.bind(f);
    const close = () => (d.open && d.close(), d.remove());
    d.addEventListener('cancel', (e) => (e.preventDefault(), close()));
    d.addEventListener('click', (e) => (e.target === d || e.target.closest('[data-x]')) && close());
    f.onsubmit = async (e) => {
      e.preventDefault();
      const msg = f.querySelector('[data-msg]'),
        btn = f.querySelector('.bq-send');
      if (!f.reportValidity()) return;
      const v = Object.fromEntries(new FormData(f));
      btn.disabled = true;
      btn.textContent = t.sending;
      msg.textContent = '';
      try {
        await api('/api/banquet', 'POST', { restaurantId: r.id, date: v.date, time: v.time, guests: Number(v.guests), occasion: v.occasion, budget: v.budget ? Number(v.budget) : 0, comment: v.comment, name: v.name, phone: f.elements.phone?.value || '' });
        toast(t.sent, 'success');
        close();
      } catch (err) {
        msg.textContent = err.message;
        btn.disabled = false;
        btn.textContent = t.send;
      }
    };
    d.showModal();
    f.elements.date.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-banquet]');
    if (!b) return;
    const r = (typeof state !== 'undefined' ? state.catalog || [] : []).find((x) => x.id === b.dataset.banquet) || { id: b.dataset.banquet, name: '' };
    const g = Number(document.querySelector('.mvp-checkout [name=guests]')?.value) || 10;
    open(r, { guests: g });
  });

  // ---------- Zakazlar: "Banket so'rovlari" (owner / manager) ----------
  let rows = null,
    loading = false;
  const onZak = () => /^#\/zakazlar\b/.test(location.hash);
  const allowed = () => {
    const u = typeof state !== 'undefined' ? state.user : null;
    return !!u && (u.role === 'restaurant_owner' || u.role === 'admin' || (u.staff || []).some((m) => m.role === 'manager'));
  };
  async function refresh() {
    if (!allowed() || loading) return;
    loading = true;
    try {
      rows = (await api('/api/banquet')).requests || [];
    } catch {
      rows = rows || [];
    }
    loading = false;
    paint();
  }
  function paint() {
    const content = document.getElementById('content');
    if (!content) return;
    let s = content.querySelector(':scope > .bq-section');
    if (!onZak() || !allowed() || !rows) return s?.remove();
    const t = w();
    const item = (q) => `<article class="bq-item st-${h(q.status)}" data-bq="${h(q.id)}" data-rid="${h(q.restaurantId)}"><div class="bq-item-top"><b>👥 ${q.guests} ${h(t.people)} · ${h(t.o[q.occasion] || q.occasion)}</b><span class="bq-st">${h(q.status === 'new' ? t.newT : q.status === 'confirmed' ? t.okD : t.noD)}</span></div><small>📅 ${h(q.date)} · 🕒 ${h(q.time)} · ${h(q.restaurantName || '')}</small>${q.budget ? `<small>💰 ${money(q.budget)} ${h(t.per)}</small>` : ''}${q.comment ? `<p>💬 ${h(q.comment)}</p>` : ''}<small>👤 ${h(q.name)} · <a href="tel:${h(q.phone)}">${h(q.phone)}</a></small>${q.status === 'new' ? `<div class="bq-act"><button type="button" class="primary" data-bq-st="confirmed">${h(t.ok)}</button><button type="button" class="quiet" data-bq-st="cancelled">${h(t.no)}</button></div>` : ''}</article>`;
    const fresh = rows.filter((q) => q.status === 'new').length;
    const html = `<details class="bq-wrap" ${fresh ? 'open' : ''}><summary>${PARTY}<span>${h(t.list)}</span>${fresh ? `<b>${fresh}</b>` : ''}</summary>${rows.length ? `<div class="bq-items">${rows.slice(0, 30).map(item).join('')}</div>` : `<p class="muted">${h(t.none)}</p>`}</details>`;
    if (!s) {
      s = document.createElement('section');
      s.className = 'bq-section';
      const q = content.querySelector(':scope > .ts-queue');
      q ? q.after(s) : content.prepend(s);
    }
    if (s.dataset.sig !== html) {
      const wasOpen = s.querySelector('details')?.open;
      s.innerHTML = html;
      s.dataset.sig = html;
      if (wasOpen !== undefined) s.querySelector('details').open = wasOpen || !!fresh;
    }
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest?.('.bq-section [data-bq-st]');
    if (!b) return;
    const it = b.closest('[data-bq]');
    it.querySelectorAll('button').forEach((x) => (x.disabled = true));
    try {
      await api('/api/banquet', 'POST', { action: 'status', restaurantId: it.dataset.rid, id: it.dataset.bq, status: b.dataset.bqSt });
      const q = rows.find((x) => x.id === it.dataset.bq);
      if (q) q.status = b.dataset.bqSt;
      toast(b.dataset.bqSt === 'confirmed' ? w().okD : w().noD, 'success');
      paint();
    } catch (err) {
      it.querySelectorAll('button').forEach((x) => (x.disabled = false));
      toast(err.message, 'error');
    }
  });
  const watch = () => {
    const content = document.getElementById('content');
    if (!content) return setTimeout(watch, 500);
    new MutationObserver(() => onZak() && rows && !content.querySelector(':scope > .bq-section') && paint()).observe(content, { childList: true });
  };
  watch();
  window.addEventListener('hashchange', () => setTimeout(() => (onZak() ? refresh() : paint()), 80));
  setTimeout(() => onZak() && refresh(), 1500);
  window.RFBanquet = { button, hint, open, refresh, paint };
})();
