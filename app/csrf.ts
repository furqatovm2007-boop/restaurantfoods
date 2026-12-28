/*
 * CSRF token (double-submit cookie), checked in one place for every request that can change something
 * (build/sites-worker.ts), on top of SameSite=Lax cookies and sameOrigin() in the routes.
 *  - public/csrf.js keeps a random token in the "__Host-rf-csrf" cookie and repeats it in X-CSRF-Token on every
 *    same-origin write. Another site can neither read or set that cookie (the __Host- prefix also shuts out
 *    subdomains) nor send the header.
 *  - The method decides, not the path: a differently written path or a new route is covered by itself.
 *  - Servers that call us have no cookies and prove themselves with their own secret: listed below.
 */
export const CSRF_COOKIE = '__Host-rf-csrf';
export const CSRF_HEADER = 'x-csrf-token';
const TOKEN = /^[a-f0-9]{64}$/;
const SIGNED = new Set(['/api/telegram/webhook', '/api/call-ai/hook', '/api/payments/click', '/api/payments/payme']);
// A restaurant's own Payme cash register: /api/payments/payme/<restaurantId> (Basic auth with that restaurant's key).
const PAYME_OWN = /^\/api\/payments\/payme\/[A-Za-z0-9_-]{1,64}$/;
// Restaurant cameras send "Authorization: Bearer rfcam…" (app/camera-auth.ts); the browser uses the token as usual.
const CAMERA = new Set(['/api/manage/vision', '/api/manage/occupancy']);

export function csrfOk(request: Request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  const path = new URL(request.url).pathname;
  if (SIGNED.has(path) || PAYME_OWN.test(path)) return true;
  if (CAMERA.has(path) && /^Bearer\s+\S/i.test(request.headers.get('authorization') || '')) return true;
  const header = request.headers.get(CSRF_HEADER) || '';
  if (!TOKEN.test(header)) return false;
  const values = (request.headers.get('cookie') || '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c.startsWith(CSRF_COOKIE + '='))
    .map((c) => c.slice(CSRF_COOKIE.length + 1));
  return values.length === 1 && values[0] === header;
}
export const csrfDenied = () =>
  Response.json({ error: 'Sahifa eskirgan. Uni yangilab, qayta urinib ko‘ring.', code: 'CSRF' }, { status: 403, headers: { 'Cache-Control': 'private, no-store' } });
