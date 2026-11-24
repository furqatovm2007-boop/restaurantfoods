import { identity } from '../../access';
import { ApiError, json, failure, body, text, throttle, clientIp } from '../../http';
import { restaurantAccess } from '../../staff';
import { cleanPromo, cleanQuiet, findPromo, promosOf, promosWithUses, quietAt, quietOf, saveAll, saveQuiet, MAX_PROMOS, PLATFORM } from '../../promos';
export const dynamic = 'force-dynamic';

/*
 * "Aksiya va Promokodlar" (app/promos.ts).
 *  GET  ?restaurantId=…   owner / manager: the restaurant's codes (with uses) and its Sokin soatlar
 *  GET  ?scope=platform   admin: the platform-wide codes
 *  POST { action: 'check', restaurantId, code, subtotal }      anyone (rate-limited): "✓ -15% qo‘llanildi"
 *  POST { action: 'save' | 'toggle' | 'delete', restaurantId | scope: 'platform', … }   owner / manager / admin
 *  POST { action: 'quiet', restaurantId, quiet: { enabled, start, end, percent, days } }  owner / manager
 */
async function scopeOf(b: { restaurantId?: unknown; scope?: unknown }) {
  const u = await identity();
  if (b.scope === 'platform') {
    if (u?.role !== 'admin') throw new ApiError(403, 'Platforma promokodlari faqat administrator uchun.');
    return { scope: PLATFORM, u };
  }
  const restaurantId = text(b.restaurantId);
  await restaurantAccess(restaurantId, u, 'manager');
  return { scope: restaurantId, u: u! };
}

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    const { scope } = await scopeOf({ restaurantId: q.get('restaurantId') ?? undefined, scope: q.get('scope') ?? undefined });
    return json({ promos: await promosWithUses(scope), quiet: scope === PLATFORM ? null : await quietOf(scope) });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    const b = await body(request);
    if (b.action === 'check') {
      await throttle('promo-check:' + clientIp(request), 30);
      const restaurantId = text(b.restaurantId);
      const subtotal = Math.max(0, Math.min(1e9, Math.round(Number(b.subtotal) || 0)));
      const p = await findPromo(restaurantId, b.code, subtotal);
      if (!p) throw new ApiError(404, 'Bunday promokod topilmadi.');
      return json({ ok: true, code: p.code, type: p.type, value: p.value, discount: p.discount, minOrder: p.minOrder, quiet: quietAt(await quietOf(restaurantId), Date.now()) });
    }
    const { scope, u } = await scopeOf(b);
    await throttle('promos:' + u.userId, 60);
    const list = await promosOf(scope);
    if (b.action === 'quiet') {
      if (scope === PLATFORM) throw new ApiError(400, 'Sokin soatlar restoran uchun sozlanadi.');
      const q = cleanQuiet(b.quiet);
      await saveQuiet(scope, q, u.userId);
      return json({ quiet: q });
    }
    const code = String(b.code ?? b.promo?.original ?? '').trim().toUpperCase();
    if (b.action === 'toggle' || b.action === 'delete') {
      if (!list.some((p) => p.code === code)) throw new ApiError(404, 'Promokod topilmadi.');
      const next = b.action === 'delete' ? list.filter((p) => p.code !== code) : list.map((p) => (p.code === code ? { ...p, active: b.active === true } : p));
      await saveAll(scope, next, u.userId);
      return json({ promos: await promosWithUses(scope) });
    }
    if (b.action !== 'save') throw new ApiError(400, 'Noma’lum amal.');
    // original: the code being edited (it may be renamed); a new code must not repeat one already there.
    const original = typeof b.promo?.original === 'string' ? b.promo.original.trim().toUpperCase() : '';
    const old = list.find((p) => p.code === original);
    const item = cleanPromo(b.promo, old);
    if (list.some((p) => p.code === item.code && p.code !== original)) throw new ApiError(409, 'Bunday promokod allaqachon bor.');
    const next = old ? list.map((p) => (p.code === original ? item : p)) : [...list, item];
    if (next.length > MAX_PROMOS) throw new ApiError(400, `Ko‘pi bilan ${MAX_PROMOS} ta promokod.`);
    await saveAll(scope, next, u.userId);
    return json({ promos: await promosWithUses(scope) });
  } catch (e) {
    return failure(e);
  }
}
