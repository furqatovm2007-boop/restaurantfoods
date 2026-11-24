/*
 * "Stol bo'shasa xabar ber" on the booking screen (server: /api/waitlist/full, app/full-waitlist.ts). When every
 * table is taken for the chosen date and time, the dead end becomes a button: the guest joins the queue for that
 * time; the bot writes when a booking for an overlapping time is cancelled. Called from ui/tables.js on each draw.
 *   RFFullHouse.render(host, { rid, date, slot, end, guests, full })
 */
(() => {
  'use strict';
  const L = {
    uz: { full: 'Bu vaqtda barcha stollar band.', btn: '🔔 Stol bo‘shasa xabar ber', in: (n, t) => `✓ Navbatdasiz (${n}-o‘rin, ${t}). Stol bo‘shasa Telegram orqali darhol xabar beramiz.`, leave: 'Navbatdan chiqish', tg: 'Xabar Telegram orqali keladi — Profilda Telegram’ni ulang.', profile: 'Profilga o‘tish', other: 'Yoki boshqa vaqtni tanlang.' },
    ru: { full: 'На это время все столы заняты.', btn: '🔔 Сообщить, когда освободится стол', in: (n, t) => `✓ Вы в очереди (${n}-й, ${t}). Как только стол освободится, напишем в Telegram.`, leave: 'Выйти из очереди', tg: 'Сообщение придёт в Telegram — подключите Telegram в профиле.', profile: 'В профиль', other: 'Или выберите другое время.' },
    en: { full: 'Every table is taken at this time.', btn: '🔔 Tell me when a table frees up', in: (n, t) => `✓ You are in line (#${n}, ${t}). We will message you in Telegram the moment a table frees up.`, leave: 'Leave the line', tg: 'The message comes in Telegram — connect Telegram in your profile.', profile: 'Open profile', other: 'Or pick another time.' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const call = (path, method, body) => (typeof api === 'function' ? api(path, method, body) : fetch(path, { method: method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => { const d = await r.json(); if (!r.ok) { const e = new Error(d.error || 'Xato'); e.status = r.status; throw e; } return d; }));
  const signedIn = () => typeof state !== 'undefined' && !!state.user;
  const places = new Map(); // `${rid}|${date}` → { position, slot, end } (null: not in line)

  function render(host, o) {
    if (!host) return;
    let box = host.querySelector(':scope > .rf-full');
    if (!o.full) return box?.remove();
    if (!box) {
      box = document.createElement('div');
      box.className = 'rf-full';
      box.setAttribute('role', 'status');
      host.append(box);
    }
    const k = o.rid + '|' + o.date,
      t = w();
    const draw = (note = '') => {
      const p = places.get(k);
      box.innerHTML = p ? `<p class="rf-full-in">${h(t.in(p.position, p.slot + (p.end ? '–' + p.end : '')))}</p><button type="button" class="rf-full-leave" data-full-leave>${h(t.leave)}</button>` : `<p class="rf-full-t">${h(t.full)}</p><button type="button" class="primary rf-full-btn" data-full-join>${h(t.btn)}</button><p class="muted rf-full-other">${h(t.other)}</p>${note}`;
    };
    draw();
    // The guest's place for that day, once per day shown.
    if (!places.has(k) && signedIn() && !box.dataset.asked) {
      box.dataset.asked = k;
      call(`/api/waitlist/full?restaurantId=${encodeURIComponent(o.rid)}&date=${encodeURIComponent(o.date)}`)
        .then((d) => {
          places.set(k, d.place || null);
          if (box.isConnected) draw();
        })
        .catch(() => null);
    }
    box.onclick = async (e) => {
      if (e.target.closest('[data-full-leave]')) {
        await call('/api/waitlist/full', 'POST', { action: 'leave', restaurantId: o.rid, date: o.date }).catch(() => null);
        places.set(k, null);
        return draw();
      }
      const b = e.target.closest('[data-full-join]');
      if (!b) return;
      b.disabled = true;
      const join = () => call('/api/waitlist/full', 'POST', { restaurantId: o.rid, date: o.date, slot: o.slot, endSlot: o.end, guests: o.guests || 2 });
      try {
        let d;
        try {
          d = await join();
        } catch (err) {
          // Not signed in / no Telegram: the Telegram sign-in modal (public/tg-auth.js), then the same request again.
          if (!(err.status === 401 || /Telegram/i.test(err.message)) || !window.RFTgAuth || !(await window.RFTgAuth.open())) throw err;
          try {
            if (typeof state !== 'undefined') state.user = (await call('/api/me')).user;
          } catch {}
          d = await join();
        }
        places.set(k, { position: d.position, slot: d.slot, end: d.end });
        draw();
        window.RFToast?.show(w().in(d.position, d.slot).split('.')[0], 'success');
      } catch (err) {
        const tg = err.status === 401 || /Telegram/i.test(err.message);
        draw(`<p class="rf-full-err">${h(tg ? t.tg : err.message)}${tg ? ` <a href="#/account">${h(t.profile)} →</a>` : ''}</p>`);
      }
    };
  }
  window.RFFullHouse = { render };
})();
