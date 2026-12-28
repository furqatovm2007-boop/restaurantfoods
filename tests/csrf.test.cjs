// CSRF token: app/csrf.ts (server) and public/csrf.js (browser) together.
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const { load } = require('./harness.cjs');
const { csrfOk, csrfDenied } = load('app/csrf.ts', {}, { Request, Response, URL, Set });
const T = 'a'.repeat(64), U = 'b'.repeat(64);
const req = (path, method, h = {}) => ({ url: 'https://test' + path, method, headers: new Headers(h) });
const both = { cookie: 'x=1; __Host-rf-csrf=' + T, 'x-csrf-token': T };
(async () => {
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal(csrfOk(req('/api/bookings', m, both)), true);
    assert.equal(csrfOk(req('/api/bookings', m)), false, m + ' without a token');
  }
  assert.equal(csrfOk(req('/api/bookings', 'GET')), true);
  assert.equal(csrfOk(req('/api/bookings', 'POST', { cookie: both.cookie })), false, 'cookie alone (what another site can cause)');
  assert.equal(csrfOk(req('/api/bookings', 'POST', { 'x-csrf-token': T })), false, 'header alone');
  assert.equal(csrfOk(req('/api/bookings', 'POST', { ...both, 'x-csrf-token': U })), false, 'different values');
  assert.equal(csrfOk(req('/api/bookings', 'POST', { cookie: both.cookie + '; __Host-rf-csrf=' + U, 'x-csrf-token': U })), false, 'two cookies');
  assert.equal(csrfOk(req('/api/bookings', 'POST', { cookie: '__Host-rf-csrf=', 'x-csrf-token': '' })), false, 'empty');
  for (const p of ['/%61pi/bookings', '//api/bookings', '/api/payments/click/', '/api/payments/payme/', '/api/payments/payme/a/b', '/api/payments/payme/a%2Fb', '/api/telegram/webhook/x', '/new-route']) assert.equal(csrfOk(req(p, 'POST')), false, p);
  for (const p of ['/api/telegram/webhook', '/api/call-ai/hook', '/api/payments/click', '/api/payments/payme', '/api/payments/payme/0b919240-7f50-4ff9']) assert.equal(csrfOk(req(p, 'POST')), true, p);
  assert.equal(csrfOk(req('/api/manage/vision', 'POST', { authorization: 'Bearer rfcam_x' })), true, 'camera');
  assert.equal(csrfOk(req('/api/manage/vision', 'POST')), false, 'camera page in the browser');
  assert.equal(csrfOk(req('/api/bookings', 'POST', { authorization: 'Bearer x' })), false, 'the camera exception is only for cameras');
  assert.equal(csrfDenied().status, 403);

  // Browser side: the header goes to our own server only, on writes only, and matches the cookie.
  const calls = [];
  const document = { cookie: '' };
  const window = { fetch: async (i, o) => (calls.push([i, o]), 1) };
  vm.runInNewContext(fs.readFileSync('public/csrf.js', 'utf8'), { window, document, location: { href: 'https://test/', origin: 'https://test' }, crypto, Request, Headers, URL, Uint8Array });
  await window.fetch('/api/me');
  assert.equal(calls[0][1], undefined, 'reads are left alone');
  await window.fetch('/api/bookings', { method: 'post', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const h = calls[1][1].headers;
  assert.ok(document.cookie.includes('__Host-rf-csrf=' + h.get('x-csrf-token')) && /; Secure; SameSite=Strict/.test(document.cookie));
  assert.equal(h.get('content-type'), 'application/json');
  assert.equal(calls[1][1].body, '{}');
  assert.equal(csrfOk(req('/api/bookings', 'POST', { cookie: document.cookie.split(';')[0], 'x-csrf-token': h.get('x-csrf-token') })), true, 'server accepts it');
  await window.fetch('https://other.test/x', { method: 'POST', headers: { a: '1' } });
  assert.deepEqual(calls[2][1].headers, { a: '1' }, 'other sites never get the token');

  // Wired in: before the handler, and first among the page's scripts.
  const worker = fs.readFileSync('build/sites-worker.ts', 'utf8');
  assert.ok(worker.indexOf('if (!csrfOk(request)) return csrfDenied()') > 0 && worker.indexOf('csrfOk(request)') < worker.indexOf('handler.fetch('));
  for (const f of ['app/site-html.ts', 'app/seo.ts', 'app/call-ai/[id]/route.ts']) {
    const src = fs.readFileSync(f, 'utf8').match(/<script src=\\?"\/[\w-]+\.js/g);
    assert.ok(src[0].endsWith('/csrf.js'), f + ': loaded first');
  }
  console.log('PASS CSRF token: every write needs it, signed callbacks and cameras excepted');
})().catch((e) => { console.error(e); process.exit(1); });
