/*
 * Restoranlar (#/manage) for the site administrator (SIMPLE_MVP_MODE): the horizontal tab bar of the restaurant
 * cabinet becomes a vertical menu (the same row cards as the admin "Boshqaruv" list, public/admin-hub.css), and
 * each row opens only its own section on a separate screen, #/manage?v=<section>, with "← Orqaga" back to the menu.
 *
 * Nothing inside the sections changes: the page is drawn by ui/restaurant.js manage() exactly as before; this
 * script only hides the tab bar and the sections that do not belong to the open screen, and presses the hidden
 * tab of that screen so its own behaviour still runs (the setup step opens, Kassa / Smart Vision / Tariflar go to
 * their pages). Restaurant owners keep their pages as they are; the bottom bar is not touched.
 */
(() => {
  const COPY = {
    uz: { back: 'Orqaga', title: 'Restoranlar', none: 'Avval restoranni tanlang yoki saqlang (Sozlamalar).' },
    ru: { back: 'Назад', title: 'Рестораны', none: 'Сначала выберите или сохраните ресторан (Настройки).' },
    en: { back: 'Back', title: 'Restaurants', none: 'Choose or save a restaurant first (Settings).' },
  };
  const lang = () => (typeof RF_I18N !== 'undefined' ? RF_I18N.lang : document.documentElement.lang || 'uz').slice(0, 2);
  const c = (k) => (COPY[lang()] || COPY.uz)[k];
  const tr = (s) => (typeof t === 'function' ? t(s) : s);
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

  // Lucide icons (stroke 2).
  const P = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    bookings: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18M9 16l2 2 4-4"/>',
    orders: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v-11"/>',
    hall: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15M9 3.236v15"/>',
    menu: '<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"/><path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7M2.1 21.8l6.4-6.3M19 5l-7 7"/>',
    staff: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    bday: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1M2 21h20M7 8v3M12 8v3M17 8v3M7 4h.01M12 4h.01M17 4h.01"/>',
    ai: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>',
    pos: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8M16 14v4M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01"/>',
    vision: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    plans: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6M2 9h20"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  };
  const I = (n, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  const TONE = { dashboard: 'violet', bookings: 'cyan', orders: 'violet', hall: 'cyan', menu: 'violet', staff: 'cyan', bday: 'pink', ai: 'violet', pos: 'cyan', vision: 'violet', plans: 'cyan', settings: 'violet' };
  // The cabinet's own tabs (ui/restaurant.js CABINET_TABS), in the same order; the label without its emoji.
  const tabs = () => (typeof CABINET_TABS !== 'undefined' ? CABINET_TABS : []).map(([id, label]) => [id, tr(label).replace(/^[^\p{L}\p{N}]+/u, '').trim()]);
  const label = (id) => tabs().find(([x]) => x === id)?.[1] || id;
  // Pages of their own (the tab already went there).
  const ROUTE = { pos: '#/pos', vision: '#/camera' };
  const href = (id) => ROUTE[id] || '#/manage?v=' + id;

  // Which parts of the page belong to a screen. Sections inside the setup steps (public/mvp.js restaurantWizard)
  // are shown with their whole step.
  const PARTS = {
    dashboard: ['.cabinet-page > [data-section="dashboard"]'],
    bookings: ['.cabinet-page > [data-section="bookings"]'],
    orders: ['.cabinet-page > [data-section="orders"]'],
    hall: ['[data-section="hall"]'],
    menu: ['[data-section="menu"]'],
    settings: ['[data-section="settings"]'],
    staff: ['#growthStaff'],
    bday: ['#growthBday'],
    ai: ['#growthReport'],
    plans: ['#planPanel'],
  };
  const active = () => typeof state !== 'undefined' && state.user?.role === 'admin' && !!globalThis.SIMPLE_MVP_MODE && /^#\/manage\b/.test(location.hash);
  const viewOf = () => {
    const m = /[?&]v=([a-z]+)/.exec(location.hash);
    return m && PARTS[m[1]] ? m[1] : '';
  };

  function menu(page) {
    const rows = tabs()
      .map(([id, text]) => `<a class="adm-row" href="${href(id)}" data-cab="${id}"><span class="adm-ico ${TONE[id] || 'violet'}">${I(id)}</span><span>${h(text)}</span><span class="adm-arrow">${I('chev', 18)}</span></a>`)
      .join('');
    page.insertAdjacentHTML('afterbegin', `<div class="adm-root cab-hub"><nav class="adm-list" aria-label="${h(c('title'))}">${rows}</nav></div>`);
  }
  function head(page, v) {
    page.insertAdjacentHTML('afterbegin', `<div class="adm-root cab-head"><div class="adm-subhead"><a class="adm-back" href="#/manage">${I('back', 20)}${h(c('back'))}</a></div><h1 class="adm-title"><span class="adm-ico ${TONE[v] || 'violet'}">${I(v)}</span><span>${h(label(v))}</span></h1><p class="muted cab-none" hidden>${h(c('none'))}</p></div>`);
  }
  // Shows only the screen's parts: every other branch on the way up to the page is hidden (class cab-off).
  function filter(page, v) {
    page.querySelectorAll('.cab-off').forEach((el) => el.classList.remove('cab-off'));
    const targets = new Set();
    for (const sel of PARTS[v]) document.querySelectorAll(sel).forEach((el) => page.contains(el) && targets.add(el.closest('.wz-step') || el));
    const keep = new Set([page]);
    targets.forEach((el) => {
      for (let a = el.parentElement; a && a !== page; a = a.parentElement) keep.add(a);
    });
    keep.forEach((a) =>
      [...a.children].forEach((ch) => {
        if (targets.has(ch) || keep.has(ch) || ch.classList.contains('cab-head') || ch.classList.contains('wz-top')) return;
        ch.classList.add('cab-off');
      }),
    );
    const shown = [...targets].some((el) => !el.closest('[hidden]'));
    const none = page.querySelector('.cab-none');
    if (none) none.hidden = shown;
  }

  let observer = null;
  function apply() {
    if (!active()) return;
    const page = document.querySelector('#content .cabinet-page');
    if (!page) return;
    const v = viewOf();
    const key = v || 'menu';
    if (page.dataset.cab !== key) {
      page.dataset.cab = key;
      page.classList.add('cab-hubbed');
      page.classList.toggle('cab-menu', !v);
      page.classList.toggle('cab-view', !!v);
      page.querySelectorAll(':scope > .cab-hub, :scope > .cab-head').forEach((el) => el.remove());
      if (!v) menu(page);
      else {
        head(page, v);
        // The hidden tab of a setup screen: its own handler opens the step (Tariflar: the tariff page if none).
        setTimeout(() => {
          if (['hall', 'menu', 'settings', 'plans'].includes(v)) page.querySelector(`.cabinet-tabs [data-tab="${v}"]`)?.click();
          filter(page, v);
          scrollTo(0, 0);
        }, 60);
      }
      scrollTo(0, 0);
    }
    if (v) filter(page, v);
    // The setup steps and the growth panel arrive later: filter again when the page changes.
    if (!observer || observer.page !== page) {
      observer?.disconnect();
      let queued = false;
      observer = new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          if (!page.isConnected) return observer.disconnect();
          const view = viewOf();
          if (view && page.dataset.cab === view) filter(page, view);
        });
      });
      observer.page = page;
      observer.observe(page, { childList: true, subtree: true });
    }
  }
  // The manage page draws itself after its data arrives: watch #content for it.
  const start = () => {
    const content = document.getElementById('content');
    if (!content) return;
    new MutationObserver(() => {
      const page = content.querySelector('.cabinet-page');
      if (page && !page.dataset.cab) apply();
    }).observe(content, { childList: true });
    apply();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.RFCabinetHub = { apply };
})();
