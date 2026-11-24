/*
 * One loading indicator for the whole site: 12 dots on a circle, fading in turn (public/mvp.css .rf-dots).
 *  - RFLoader.html(label)  the dots, centred in a section (min-height 200 px);
 *  - RFLoader.show() / hide()  a full-screen centred overlay (booking, delivery and payment submits);
 *  - every "…" / "Yuklanmoqda…" placeholder the pages draw while loading becomes the dots (MutationObserver),
 *    so no page has to change its markup.
 * Light and dark: the dots take the accent colour of the theme.
 */
(() => {
  const dots = () => '<span class="rf-dots" aria-hidden="true">' + '<i></i>'.repeat(12) + '</span>';
  const label = () => ({ ru: 'Загрузка…', en: 'Loading…' })[(document.documentElement.lang || 'uz').slice(0, 2)] || 'Yuklanmoqda…';
  const html = (text) => `<div class="rf-loader" role="status" aria-live="polite">${dots()}<span class="rf-sr">${text || label()}</span></div>`;
  let overlay = null,
    depth = 0;
  const show = () => {
    depth++;
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'rf-loader-overlay';
      overlay.innerHTML = html();
      document.body.append(overlay);
    }
    overlay.hidden = false;
  };
  const hide = () => {
    depth = Math.max(0, depth - 1);
    if (!depth && overlay) overlay.hidden = true;
  };
  window.RFLoader = { html, show, hide, dots };

  /*
   * Skeletons: pulsing placeholders in the shape of what is coming — restaurant cards on the catalogue and a
   * restaurant, the hero + cards of the hubs (admin, owner, staff), rows in the lists (bookings, users,
   * restaurants, plans, statistics). Anything else keeps the dots.
   */
  const sk = {
    cards: () => `<div class="rf-sk rf-sk-cards" aria-hidden="true">${'<div class="rf-sk-card"><i class="rf-sk-pic"></i><i class="rf-sk-line w70"></i><i class="rf-sk-line w40"></i></div>'.repeat(4)}</div>`,
    hub: () => `<div class="rf-sk rf-sk-hub" aria-hidden="true"><i class="rf-sk-line w40 h"></i><div class="rf-sk-hero"><i class="rf-sk-ring"></i></div><div class="rf-sk-grid">${'<div class="rf-sk-tile"><i class="rf-sk-ico"></i><i class="rf-sk-line w70"></i><i class="rf-sk-line w40"></i></div>'.repeat(4)}</div></div>`,
    rows: (n = 3) => `<div class="rf-sk rf-sk-rows" aria-hidden="true">${'<div class="rf-sk-row"><i class="rf-sk-dot"></i><div><i class="rf-sk-line w70"></i><i class="rf-sk-line w40"></i></div></div>'.repeat(n)}</div>`,
  };
  const routeOf = () => (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'discover').toLowerCase();
  const LIST_BOX = '[data-bk],[data-ps],[data-list],[data-users],[data-bans],[data-reqs],[data-fl],[data-rep],[data-stats-body],#staffRoot,.cab-list,.st-sub,#adminReport';
  function skeleton(el) {
    // The page-wide placeholder (ui/restaurant.js render) or a hub box: the page's own shape.
    const pageWide = el.parentElement?.id === 'content' || el.closest('.cab-hub,.st-hub,.adm-root:not(.cab-head)') === el.parentElement;
    if (el.closest(LIST_BOX)) return sk.rows(3);
    if (pageWide) {
      const r = routeOf();
      if (['discover', 'search', 'restaurant', 'flowers'].includes(r)) return sk.cards();
      if (['admin', 'manage', 'stats', 'zakazlar', 'users', 'account', 'courier', 'florist', 'stollar'].includes(r)) return sk.hub();
      if (['bookings', 'orders', 'cart'].includes(r)) return sk.rows(4);
    }
    return '';
  }
  window.RFLoader.skeleton = sk;
  // Placeholders → skeletons (or the dots).
  const PLACEHOLDER = /^\s*(…|\.\.\.|Yuklanmoqda…|Загрузка…|Loading…)\s*$/;
  const swap = (root) => {
    (root.querySelectorAll ? root.querySelectorAll('#content p, #content div, dialog p') : []).forEach((el) => {
      if (el.children.length || el.closest('.rf-loader,.rf-sk') || !PLACEHOLDER.test(el.textContent || '')) return;
      const shape = skeleton(el);
      el.outerHTML = shape ? `<div class="rf-loader-sk" role="status" aria-live="polite"><span class="rf-sr">${label()}</span>${shape}</div>` : html();
    });
  };
  const start = () => {
    swap(document);
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        swap(document);
      });
    }).observe(document.body, { childList: true, subtree: true });
    // Submits that take a moment: the full-screen loader while the request runs.
    const BUSY = /^\/api\/(bookings\/quick|orders\/quick|bookings\/p2p|orders|bookings)(\?|$)/;
    if (typeof window.api === 'function' && !window.api.rfLoader) {
      const base = window.api;
      const wrapped = async function (path, method, ...rest) {
        const busy = method && method !== 'GET' && BUSY.test(String(path));
        if (busy) show();
        try {
          return await base.call(this, path, method, ...rest);
        } finally {
          if (busy) hide();
        }
      };
      wrapped.rfLoader = true;
      window.api = wrapped;
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
