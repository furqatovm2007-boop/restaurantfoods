/*
 * Stop-list (#/stoplist) — 1-tap dish availability for the restaurant's owner, manager and chef.
 * Each dish has a switch: off = "Bugun tugadi" for guests (dimmed, no "+"), on = back on sale. The change shows at
 * once (optimistic) and is saved with POST /api/manage { action: 'menu_stock' } (owner / manager / chef; the
 * server refuses anyone else); a failure flips it back with the reason. "Barchasi / Stop-listdagilar" filters,
 * "Hammasini yoqish" puts every dish back on sale the next morning ({ action: 'menu_stock_all' }).
 * Data: menu.available (no migration).
 */
(() => {
  'use strict';
  const L = {
    uz: { title: 'Stop-list', sub: 'Tugagan taomni bir tegishda o‘chiring — mijozlarda “Bugun tugadi” ko‘rinadi', all: 'Barchasi', off: 'Stop-listdagilar', on: 'Sotuvda', out: 'Tugadi', offT: 'Stop-listga qo‘shildi', onT: 'Sotuvga qaytarildi', allOn: 'Hammasini yoqish', allOnQ: 'Barcha taomlar sotuvga qaytarilsinmi?', allDone: (n) => `${n} ta taom sotuvga qaytarildi`, none: 'Menyu hali kiritilmagan.', noneOff: 'Stop-list bo‘sh — hamma taom sotuvda.', search: 'Taom qidirish', back: 'Orqaga', noPlace: 'Restoran topilmadi.', count: (n) => `${n} ta stop-listda` },
    ru: { title: 'Стоп-лист', sub: 'Отключите закончившееся блюдо в одно касание — гости увидят «Нет в наличии»', all: 'Все', off: 'В стоп-листе', on: 'В продаже', out: 'Закончилось', offT: 'Добавлено в стоп-лист', onT: 'Снова в продаже', allOn: 'Включить все', allOnQ: 'Вернуть все блюда в продажу?', allDone: (n) => `Снова в продаже: ${n}`, none: 'Меню ещё не добавлено.', noneOff: 'Стоп-лист пуст — всё в продаже.', search: 'Поиск блюда', back: 'Назад', noPlace: 'Ресторан не найден.', count: (n) => `В стоп-листе: ${n}` },
    en: { title: 'Stop-list', sub: 'Turn a sold-out dish off in one tap — guests see “Sold out”', all: 'All', off: 'Stop-listed', on: 'On sale', out: 'Sold out', offT: 'Added to the stop-list', onT: 'Back on sale', allOn: 'Turn all on', allOnQ: 'Put every dish back on sale?', allDone: (n) => `${n} dishes back on sale`, none: 'No menu yet.', noneOff: 'The stop-list is empty — everything is on sale.', search: 'Search a dish', back: 'Back', noPlace: 'Restaurant not found.', count: (n) => `${n} stop-listed` },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ' + (lang() === 'ru' ? 'сум' : lang() === 'en' ? 'UZS' : 'so‘m');
  const toast = (m, type) => (window.RFToast ? window.RFToast.show(m, type) : typeof notify === 'function' && notify(m));
  const ICO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>';

  /** The restaurant this person works with: the owner's chosen one, or the staff member's workplace. */
  async function placeOf(roles = ['manager', 'chef']) {
    const u = typeof state !== 'undefined' ? state.user : null;
    if (!u) return null;
    if (u.role === 'restaurant_owner' || u.role === 'admin') {
      const d = await api('/api/manage').catch(() => null);
      const list = d?.restaurants || [];
      const r = list.find((x) => x.id === state.managedRestaurant) || list[0];
      if (r) return { id: r.id, name: r.name };
    }
    const staff = (u.staff || []).filter((m) => roles.includes(m.role));
    let saved = '';
    try {
      saved = localStorage.getItem('rf-staff-restaurant') || '';
    } catch {}
    const m = staff.find((x) => x.restaurantId === saved) || staff[0];
    return m ? { id: m.restaurantId, name: m.name } : null;
  }

  async function page_(seq) {
    if (typeof page !== 'function') return;
    const back = typeof staffRole === 'function' && staffRole() === 'waiter' ? '' : `<div class="adm-subhead"><a class="adm-back" href="#/manage">${h(w('back'))}</a></div>`;
    page(w('title'), `<div class="adm-root rf-stop">${back}<h1 class="adm-title"><span class="adm-ico rose">${ICO}</span><span>${h(w('title'))}</span></h1><p class="muted">${h(w('sub'))}</p><div data-menu-import hidden></div><div data-stop><p class="muted">…</p></div></div>`);
    const box = document.querySelector('[data-stop]');
    const place = await placeOf().catch(() => null);
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    if (!place) return (box.innerHTML = `<p class="notice">${h(w('noPlace'))}</p>`);
    // Rasmdan menyu yuklash (public/menu-import.js): the owner and the manager (not the waiter).
    const imp = document.querySelector('[data-menu-import]');
    if (imp && window.RFMenuImport && (typeof staffRole !== 'function' || staffRole() !== 'waiter')) {
      imp.hidden = false;
      window.RFMenuImport.mount(imp, place.id, { onSaved: () => typeof render === 'function' && render() });
    }
    if (typeof loadCatalog === 'function') await loadCatalog(true).catch(() => null);
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    let dishes = (state.menu || []).filter((m) => m.restaurant_id === place.id).map((m) => ({ ...m, available: m.available ? 1 : 0 }));
    let filter = 'all',
      q = '';
    const sync = (id, on) => {
      dishes = dishes.map((d) => (d.id === id ? { ...d, available: on ? 1 : 0 } : d));
      const m = (state.menu || []).find((x) => x.id === id);
      if (m) m.available = on ? 1 : 0;
    };
    const row = (m) => `<li class="rf-stop-row${m.available ? '' : ' off'}" data-dish="${h(m.id)}"><span class="rf-stop-media">${m.image_url ? `<img src="${h(m.image_url)}" alt="" loading="lazy" decoding="async">` : ''}</span><span class="rf-stop-b"><b>${h(m.name)}</b><small>${money(m.price)}${m.category ? ' · ' + h(m.category) : ''}</small></span><span class="rf-stop-state">${h(m.available ? w('on') : w('out'))}</span><button type="button" role="switch" class="rf-stop-sw" aria-checked="${!!m.available}" aria-label="${h(m.name)}: ${h(m.available ? w('on') : w('out'))}" data-toggle><i></i></button></li>`;
    const draw = () => {
      const offN = dishes.filter((d) => !d.available).length;
      const list = dishes.filter((d) => (filter === 'all' || !d.available) && (!q || d.name.toLowerCase().includes(q))).sort((a, b) => a.available - b.available || String(a.name).localeCompare(String(b.name)));
      box.innerHTML = `<div class="rf-stop-top"><div class="rf-stop-pills" role="group"><button type="button" data-f="all" aria-pressed="${filter === 'all'}">${h(w('all'))} <span>${dishes.length}</span></button><button type="button" data-f="off" aria-pressed="${filter === 'off'}">${h(w('off'))} <span>${offN}</span></button></div>${offN ? `<button type="button" class="primary rf-stop-allon" data-allon>${h(w('allOn'))}</button>` : ''}</div><input type="search" class="rf-stop-search" data-q placeholder="${h(w('search'))}" aria-label="${h(w('search'))}" value="${h(q)}">${dishes.length ? (list.length ? `<ul class="rf-stop-list">${list.map(row).join('')}</ul>` : `<p class="muted rf-stop-empty">${h(filter === 'off' ? w('noneOff') : '—')}</p>`) : `<p class="muted rf-stop-empty">${h(w('none'))}</p>`}`;
      const s = box.querySelector('[data-q]');
      s.oninput = () => {
        q = s.value.trim().toLowerCase();
        const pos = s.selectionStart;
        draw();
        const n = box.querySelector('[data-q]');
        n.focus();
        n.setSelectionRange?.(pos, pos);
      };
    };
    box.onclick = async (e) => {
      const f = e.target.closest('[data-f]');
      if (f) return ((filter = f.dataset.f), draw());
      if (e.target.closest('[data-allon]')) {
        if (!confirm(w('allOnQ'))) return;
        const before = dishes;
        dishes = dishes.map((d) => ({ ...d, available: 1 }));
        draw();
        try {
          const r = await api('/api/manage', 'POST', { action: 'menu_stock_all', restaurantId: place.id });
          for (const m of state.menu || []) if (m.restaurant_id === place.id) m.available = 1;
          toast(w('allDone')(r.changed ?? before.filter((d) => !d.available).length), 'success');
        } catch (err) {
          dishes = before;
          draw();
          toast(err.message, 'error');
        }
        if (typeof state !== 'undefined') state.catalogAt = 0;
        return;
      }
      const t = e.target.closest('[data-toggle]');
      if (!t) return;
      const id = t.closest('[data-dish]').dataset.dish,
        on = t.getAttribute('aria-checked') !== 'true';
      // Optimistic: the switch and the row change at once; a refusal puts them back.
      sync(id, on);
      draw();
      box.querySelector(`[data-dish="${CSS.escape(id)}"] [data-toggle]`)?.focus({ preventScroll: true });
      try {
        await api('/api/manage', 'POST', { action: 'menu_stock', restaurantId: place.id, id, available: on });
        toast(on ? w('onT') : w('offT'), on ? 'success' : 'info');
        if (typeof state !== 'undefined') state.catalogAt = 0;
      } catch (err) {
        sync(id, !on);
        draw();
        toast(err.message, 'error');
      }
    };
    draw();
  }
  window.RFStopList = { page: page_, place: placeOf };
})();
