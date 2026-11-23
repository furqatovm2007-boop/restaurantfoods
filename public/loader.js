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

  // Placeholders → dots.
  const PLACEHOLDER = /^\s*(…|\.\.\.|Yuklanmoqda…|Загрузка…|Loading…)\s*$/;
  const swap = (root) => {
    (root.querySelectorAll ? root.querySelectorAll('#content p, #content div, dialog p') : []).forEach((el) => {
      if (el.children.length || el.closest('.rf-loader') || !PLACEHOLDER.test(el.textContent || '')) return;
      el.outerHTML = html();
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
