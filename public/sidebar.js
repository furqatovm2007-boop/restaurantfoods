/*
 * Desktop / tablet navigation (≥ 768 px, SIMPLE_MVP_MODE): the bottom bar is hidden there (public/theme.css) and a
 * ☰ button at the left of the top bar opens a sidebar drawer with the same items as the role's bottom bar
 * (ui/restaurant.js mvpNav, navIcon) — admin, owner, hostess, waiter, manager, client — the QR scanner as a
 * prominent button for owners and staff, the current page highlighted. Closes on an item, ×, the backdrop or
 * Escape. Phones keep the bottom bar.
 */
(() => {
  'use strict';
  const L = { uz: { open: 'Menyuni ochish', close: 'Yopish', qr: 'QR skaner' }, ru: { open: 'Открыть меню', close: 'Закрыть', qr: 'QR-сканер' }, en: { open: 'Open menu', close: 'Close', qr: 'QR scanner' } };
  const w = (k) => (L[(document.documentElement.lang || 'uz').slice(0, 2)] || L.uz)[k];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const ICON = (d, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MENU = '<path d="M4 6h16M4 12h16M4 18h16"/>';
  let btn = null,
    side = null,
    shade = null,
    lastFocus = null;

  const items = () => {
    try {
      return typeof mvpNav === 'function' ? mvpNav() : [];
    } catch {
      return [];
    }
  };
  const here = () => location.hash.replace(/^#\/?/, '').split('?')[0] || (typeof routeName === 'function' ? routeName() : '');
  function draw() {
    const list = items(),
      cur = here(),
      route = typeof routeName === 'function' ? routeName() : cur;
    const on = (id) => cur === id || (!list.some(([x]) => x === cur) && route === id);
    const tr = (s) => (typeof t === 'function' ? t(s) : s);
    const icon = (id) => (typeof navIcon === 'function' ? navIcon(id) : '');
    const qr = list.find(([id]) => id === 'qr');
    side.innerHTML = `<div class="rf-side-head"><a class="rf-side-brand" href="#/${esc(list[0]?.[0] || 'discover')}"><img src="/brand-transparent-400.png" alt="RestaurantFoods" width="150" height="47"></a><button type="button" class="rf-side-x" data-side-close aria-label="${esc(w('close'))}">×</button></div>${qr ? `<a class="rf-side-qr" href="#/qr" ${on('qr') ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon('qr')}</span>${esc(w('qr'))}</a>` : ''}<nav class="rf-side-nav" aria-label="${esc(w('open'))}">${list
      .filter(([id]) => id !== 'qr')
      .map(([id, label]) => `<a href="#/${esc(id)}" ${on(id) ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon(id)}</span><span>${esc(tr(label))}</span></a>`)
      .join('')}</nav>`;
  }
  function open() {
    draw();
    lastFocus = document.activeElement;
    side.hidden = false;
    shade.hidden = false;
    requestAnimationFrame(() => {
      side.classList.add('open');
      shade.classList.add('open');
    });
    btn.setAttribute('aria-expanded', 'true');
    document.documentElement.classList.add('rf-side-lock');
    side.querySelector('[aria-current]')?.focus({ preventScroll: true }) || side.querySelector('a,button')?.focus({ preventScroll: true });
  }
  function close() {
    if (side.hidden) return;
    side.classList.remove('open');
    shade.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('rf-side-lock');
    const done = () => {
      if (side.classList.contains('open')) return;
      side.hidden = true;
      shade.hidden = true;
    };
    side.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 400);
    if (lastFocus?.isConnected) lastFocus.focus?.({ preventScroll: true });
  }
  function mount() {
    const bar = document.getElementById('topbar');
    if (!bar || !globalThis.SIMPLE_MVP_MODE || document.getElementById('rfSideBtn')) return;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'rfSideBtn';
    btn.className = 'rf-side-btn';
    btn.setAttribute('aria-label', w('open'));
    btn.setAttribute('aria-controls', 'rfSidebar');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = ICON(MENU);
    bar.prepend(btn);
    shade = document.createElement('div');
    shade.className = 'rf-side-shade';
    shade.hidden = true;
    side = document.createElement('aside');
    side.id = 'rfSidebar';
    side.className = 'rf-side';
    side.hidden = true;
    side.setAttribute('aria-label', 'RestaurantFoods');
    document.body.append(shade, side);
    btn.addEventListener('click', () => (side.hidden ? open() : close()));
    shade.addEventListener('click', close);
    side.addEventListener('click', (e) => {
      if (e.target.closest('[data-side-close]') || e.target.closest('a[href]')) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !side.hidden) close();
    });
    // The page or the role changed: redraw the open list (the active item follows the page).
    window.addEventListener('hashchange', () => !side.hidden && draw());
    // The menu button is for wide screens only; going back to a phone width closes the drawer.
    matchMedia('(min-width: 768px)').addEventListener?.('change', (m) => !m.matches && close());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
