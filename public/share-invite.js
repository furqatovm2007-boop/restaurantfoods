/*
 * 🤝 "Do'stlarni taklif qilish" — share a booking with friends (the booking confirmation and every active
 * booking under "Mening bronlarim").
 *   RFInvite.button(info)   the "Do'stlarga yuborish" button (Share2 icon); info = { rid, name, date, slot, end,
 *                           table, tables, guests } — coordinates and address come from the catalogue
 *   A tap: the phone's own share sheet (navigator.share) when there is one; otherwise a small sheet with
 *   "Telegramda yuborish" (t.me/share/url) and "Matnni nusxalash" (→ toast "Taklifnoma nusxalandi").
 * The message (uz / ru / en): restaurant, date, time, table and guests, a Yandex Maps and a Google Maps link to
 * the restaurant, and its shareable page restaurantfoods.online/r/<id> (rich Telegram / WhatsApp preview). Nothing is sent anywhere by the site itself.
 */
(() => {
  'use strict';
  const SITE = 'https://restaurantfoods.online';
  const MONTHS = {
    uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
    ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  };
  const L = {
    uz: { btn: 'Do‘stlarga yuborish', title: 'Do‘stlarni taklif qilish', tg: 'Telegramda yuborish', copy: 'Matnni nusxalash', copied: 'Taklifnoma nusxalandi', close: 'Yopish', head: '🍽 Sizni restoranga taklif qilaman!', table: 'Stol', guests: (n) => `${n} kishi`, map: 'Xarita', page: 'Restoran sahifasi', date: (d, m, y) => `${d}-${m}, ${y}` },
    ru: { btn: 'Отправить друзьям', title: 'Пригласить друзей', tg: 'Отправить в Telegram', copy: 'Скопировать текст', copied: 'Приглашение скопировано', close: 'Закрыть', head: '🍽 Приглашаю вас в ресторан!', table: 'Стол', guests: (n) => `${n} чел.`, map: 'Карта', page: 'Страница ресторана', date: (d, m, y) => `${d} ${m} ${y}` },
    en: { btn: 'Send to friends', title: 'Invite friends', tg: 'Send in Telegram', copy: 'Copy the text', copied: 'Invitation copied', close: 'Close', head: '🍽 Join me at the restaurant!', table: 'Table', guests: (n) => `${n} ${n === 1 ? 'guest' : 'guests'}`, map: 'Map', page: 'Restaurant page', date: (d, m, y) => `${m} ${d}, ${y}` },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const SHARE2 = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg>';
  const TG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M21.9 4.3 18.7 19.5c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.2l-4.8-1.5c-1-.3-1.1-1 .2-1.5L20.5 3c.9-.3 1.6.2 1.4 1.3z"/></svg>';
  const COPY = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';

  // The catalogue is loaded ahead (a share must start inside the tap, with no waiting).
  const warm = () => (typeof loadCatalog === 'function' ? loadCatalog().catch(() => null) : null);
  const restaurantOf = (rid) => (typeof state !== 'undefined' ? (state.catalog || []).find((x) => x.id === rid) : null) || null;

  function niceDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    return w().date(Number(m[3]), (MONTHS[lang()] || MONTHS.uz)[Number(m[2]) - 1], m[1]);
  }
  /** The invite text and the restaurant's page link. */
  function message(info) {
    const t = w(),
      r = restaurantOf(info.rid),
      name = String(info.name || r?.name || '').replace(/^\s*\[DEMO\]\s*/i, ''),
      lat = Number(r?.latitude),
      lng = Number(r?.longitude),
      hasPoint = Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng);
    // /r/<id> (app/r/[id]/route.ts): Telegram / WhatsApp show a rich card (photo, name, rating) and people land
    // on the restaurant in the app — a #/restaurant link is plain blue text to link-preview bots.
    const url = `${SITE}/r/${encodeURIComponent(info.rid || '')}`;
    const where = [name, r?.address].filter(Boolean).join(', ');
    const yandex = hasPoint ? `https://yandex.uz/maps/?pt=${lng},${lat}&z=17&l=map` : `https://yandex.uz/maps/?text=${encodeURIComponent(where)}`;
    const google = hasPoint ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`;
    const tables = Array.isArray(info.tables) && info.tables.length > 1 ? info.tables.map((n) => '#' + n).join(', ') : '#' + info.table;
    const time = String(info.slot || '').slice(0, 5) + (info.end ? '–' + String(info.end).slice(0, 5) : '');
    const lines = [t.head, '', `📍 ${name}${r?.address ? ' — ' + r.address : ''}`, `📅 ${niceDate(info.date)} · 🕒 ${time}`, `🪑 ${t.table} ${tables} · 👥 ${t.guests(Number(info.guests) || 1)}`, '', `🗺 ${t.map}:`, `Yandex: ${yandex}`, `Google: ${google}`, '', `🔗 ${t.page}: ${url}`];
    return { text: lines.join('\n'), url, name };
  }

  function button(info) {
    warm();
    return `<button type="button" class="rf-invite-btn" data-invite='${h(JSON.stringify(info))}'>${SHARE2}<span>${h(w().btn)}</span></button>`;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.append(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {}
      ta.remove();
      return ok;
    }
  }
  function sheet(msg) {
    const t = w();
    document.querySelector('.rf-invite-sheet')?.remove();
    const d = document.createElement('dialog');
    d.className = 'rf-invite-sheet';
    d.setAttribute('aria-label', t.title);
    // Telegram's share page takes the link and the text separately (the link is the last line of the text).
    const body = msg.text.split('\n').slice(0, -1).join('\n').trim();
    const tg = `https://t.me/share/url?url=${encodeURIComponent(msg.url)}&text=${encodeURIComponent(body)}`;
    d.innerHTML = `<div class="rf-invite-in"><div class="rf-invite-head"><b>${SHARE2} ${h(t.title)}</b><button type="button" class="rf-invite-x" data-x aria-label="${h(t.close)}">×</button></div><pre class="rf-invite-preview">${h(msg.text)}</pre><a class="primary rf-invite-tg" href="${h(tg)}" target="_blank" rel="noopener">${TG}<span>${h(t.tg)}</span></a><button type="button" class="quiet rf-invite-copy" data-copy>${COPY}<span>${h(t.copy)}</span></button></div>`;
    document.body.append(d);
    const close = () => (d.open && d.close(), d.remove());
    d.addEventListener('cancel', (e) => (e.preventDefault(), close()));
    d.addEventListener('click', async (e) => {
      if (e.target === d || e.target.closest('[data-x]')) return close();
      if (e.target.closest('.rf-invite-tg')) return setTimeout(close, 300);
      if (e.target.closest('[data-copy]')) {
        if (await copyText(msg.text)) {
          window.RFToast ? window.RFToast.show(t.copied, 'success') : alert(t.copied);
          close();
        }
      }
    });
    d.showModal();
  }
  async function share(info) {
    const msg = message(info);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: msg.name, text: msg.text });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return; // the guest closed the share sheet
      }
    }
    sheet(msg);
  }
  // One handler for every button (the confirmation dialog, the bookings page and the profile sheet).
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-invite]');
    if (!b) return;
    e.preventDefault();
    let info = {};
    try {
      info = JSON.parse(b.dataset.invite);
    } catch {}
    share(info);
  });
  window.RFInvite = { button, message, share, warm };
})();
