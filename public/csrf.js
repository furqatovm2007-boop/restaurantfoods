/*
 * CSRF token for every write this page sends to our own server (checked by app/csrf.ts). Loaded before every other
 * script, so all of them go through this fetch. The token is not a secret of the account: it only proves that the
 * request comes from our own page. The cookie is made again whenever it is missing (expired, cleared).
 */
(function () {
  'use strict';
  if (!window.fetch || window.fetch.rfCsrf) return;
  const NAME = '__Host-rf-csrf';
  const token = () => {
    const found = document.cookie.split('; ').find((c) => c.startsWith(NAME + '='));
    const old = found ? found.slice(NAME.length + 1) : '';
    if (/^[a-f0-9]{64}$/.test(old)) return old;
    const fresh = Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) => v.toString(16).padStart(2, '0')).join('');
    document.cookie = NAME + '=' + fresh + '; Path=/; Secure; SameSite=Strict; Max-Age=2592000';
    return fresh;
  };
  const raw = window.fetch.bind(window);
  const guarded = (input, init) => {
    const req = input instanceof Request ? input : null;
    const method = String((init && init.method) || (req && req.method) || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD') return raw(input, init);
    // Never to another site (Supabase, card processing).
    if (new URL(req ? req.url : String(input), location.href).origin !== location.origin) return raw(input, init);
    const headers = new Headers((init && init.headers) || (req && req.headers) || undefined);
    headers.set('X-CSRF-Token', token());
    return raw(input, Object.assign({}, init, { headers }));
  };
  guarded.rfCsrf = true;
  window.fetch = guarded;
})();
