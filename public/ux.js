/*
 * Global UX helpers (both themes, public/theme.css .rf-toast*, .rf-offline):
 *  - RFToast.show(message, 'success' | 'error' | 'info'): a small toast at the top centre, above everything,
 *    gone after 2.5 s (a repeat of the same message restarts it instead of stacking). The app's own notify()
 *    (ui/restaurant.js) is routed here; its kind is guessed from the words when the caller does not say.
 *  - Offline: a compact banner "Internet aloqasi uzildi" while the browser is offline; when the connection comes
 *    back the banner goes and a short "Aloqa tiklandi" toast shows.
 */
(() => {
  'use strict';
  const T = {
    uz: { off: 'Internet aloqasi uzildi', on: 'Aloqa tiklandi', close: 'Yopish' },
    ru: { off: 'Нет подключения к интернету', on: 'Связь восстановлена', close: 'Закрыть' },
    en: { off: 'You are offline', on: 'Back online', close: 'Close' },
  };
  const w = (k) => (T[(document.documentElement.lang || 'uz').slice(0, 2)] || T.uz)[k];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const ICON = {
    success: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    error: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    offline: '<path d="M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M2 8.82a15 15 0 0 1 4.17-2.65M10.66 5c4.01-.36 8.14.9 11.34 3.76M16.85 11.25a10 10 0 0 1 2.22 1.68M5 13a10 10 0 0 1 5.24-2.76M2 2l20 20"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
  const SUCCESS = /(saqlandi|yuborildi|nusxalandi|qo[‘'’ʻ]shildi|tasdiqlandi|yangilandi|o[‘'’ʻ]chirildi|bekor qilindi|tiklandi|biriktirildi|o[‘'’ʻ]rnatildi|chaqirildi|so[‘'’ʻ]raldi|сохран|отправлен|скопирован|добавлен|подтвержд|обновлен|удален|отменен|saved|sent|copied|added|confirmed|updated|removed|cancelled|^\s*[✓✅])/i;
  const ERROR = /(xato|noto[‘'’ʻ]g[‘'’ʻ]ri|topilmadi|ruxsat yo|kiriting|mumkin emas|bo[‘'’ʻ]lmadi|bajarilmadi|yetmadi|uzildi|ошиб|не удалось|неверн|не найден|нет доступа|error|failed|invalid|not found|denied|^\s*[❌⚠])/i;
  const guess = (m) => (SUCCESS.test(m) ? 'success' : ERROR.test(m) ? 'error' : 'info');

  let stack = null;
  function host() {
    if (stack?.isConnected) return stack;
    stack = document.createElement('div');
    stack.className = 'rf-toasts';
    stack.setAttribute('role', 'status');
    stack.setAttribute('aria-live', 'polite');
    document.body.append(stack);
    return stack;
  }
  // opts: { onClick, duration (ms), priority } — e.g. a new booking alert that opens Zakazlar when tapped.
  function show(message, type, opts = {}) {
    const text = String(message ?? '').trim();
    if (!text || !document.body) return;
    const kind = ['success', 'error', 'info'].includes(type) ? type : guess(text);
    const box = host();
    // The same message again: restart its timer instead of stacking a copy.
    let el = [...box.children].find((x) => x.dataset.text === text);
    if (!el) {
      el = document.createElement('div');
      el.dataset.text = text;
      el.innerHTML = `${svg(kind)}<span>${esc(text)}</span>`;
      el.addEventListener('click', () => {
        hide(el);
        el._go?.();
      });
      box.append(el);
      while (box.children.length > 3) box.firstElementChild.remove();
      requestAnimationFrame(() => el.classList.add('in'));
    }
    el.className = `rf-toast ${kind}${opts.priority ? ' priority' : ''}${opts.onClick ? ' link' : ''}${el.classList.contains('in') ? ' in' : ''}`;
    el._go = opts.onClick || null;
    clearTimeout(el._t);
    el._t = setTimeout(() => hide(el), Number(opts.duration) || 2500);
  }
  function hide(el) {
    clearTimeout(el._t);
    el.classList.remove('in');
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }
  window.RFToast = { show, success: (m) => show(m, 'success'), error: (m) => show(m, 'error'), info: (m) => show(m, 'info') };

  // The app's notify(message) (ui/restaurant.js): the same words (translated as before), as a toast.
  const route = () => {
    if (typeof window.notify !== 'function' || window.notify.rfToast) return;
    const tr = (m) => (typeof t === 'function' ? t(m) : m);
    const toast = (message, type) => show(tr(message), type);
    toast.rfToast = true;
    window.notify = toast;
  };

  // Offline banner.
  let banner = null;
  function offline() {
    if (banner?.isConnected) return;
    banner = document.createElement('div');
    banner.className = 'rf-offline';
    banner.setAttribute('role', 'alert');
    banner.innerHTML = `${svg('offline')}<span>${esc(w('off'))}</span>`;
    document.body.append(banner);
    requestAnimationFrame(() => banner?.classList.add('in'));
  }
  function online() {
    if (!banner) return;
    const b = banner;
    banner = null;
    b.classList.remove('in');
    setTimeout(() => b.remove(), 260);
    show(w('on'), 'success');
  }
  const start = () => {
    route();
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    if (navigator.onLine === false) offline();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
