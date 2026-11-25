import { identity } from '../../access';
import { ApiError, json, failure, body, text, throttle, clientIp } from '../../http';
import { restaurantAccess } from '../../staff';
import { cleanPromo, cleanQuiet, findPromo, promosOf, promosWithUses, promoWho, quietAt, quietOf, saveAll, saveQuiet, MAX_PROMOS } from '../../promos';
export const dynamic = 'force-dynamic';

/*
 * Platform promo codes (app/promos.ts) — administrator only — and the restaurant's own Sokin soatlar.
 *  GET  ?scope=platform   admin: the codes with live "Ishlatildi" / "Sarflangan byudjet"
 *  GET  ?restaurantId=…   owner / manager: only the restaurant's Sokin soatlar
 *  POST { action: 'check', restaurantId, code, subtotal }   anyone (rate-limited): the exact discount in so'm
 *  POST { action: 'save' | 'toggle' | 'delete', … }         admin only (owner, manager, hostess, waiter: 403)
 *  POST { action: 'quiet', restaurantId, quiet }            owner / manager
 */
const ADMIN_ONLY = 'Promokodlarni faqat RestaurantFoods administratori boshqaradi.';
async function admin() {
  const u = await identity();
  if (u?.role !== 'admin') throw new ApiError(403, ADMIN_ONLY);
  return u;
}

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    if (q.get('scope') === 'platform') {
      await admin();
      return json({ promos: await promosWithUses() });
    }
    const restaurantId = text(q.get('restaurantId'));
    await restaurantAccess(restaurantId, await identity(), 'manager');
    return json({ promos: [], quiet: await quietOf(restaurantId) });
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
      const p = await findPromo(restaurantId, b.code, subtotal, await promoWho(await identity().catch(() => null)));
      if (!p) throw new ApiError(404, 'Bunday promokod topilmadi.');
      return json({ ok: true, code: p.code, type: p.type, value: p.value, maxDiscount: p.maxDiscount, discount: p.discount, minOrder: p.minOrder, platform: true, quiet: quietAt(await quietOf(restaurantId), Date.now()) });
    }
    if (b.action === 'quiet') {
      const u = await identity();
      const restaurantId = text(b.restaurantId);
      await restaurantAccess(restaurantId, u, 'manager');
      await throttle('promos:' + u!.userId, 60);
      const q = cleanQuiet(b.quiet);
      await saveQuiet(restaurantId, q, u!.userId);
      return json({ quiet: q });
    }
    const u = await admin();
    await throttle('promos:' + u.userId, 60);
    const list = await promosOf();
    const code = String(b.code ?? '').trim().toUpperCase();
    if (b.action === 'toggle' || b.action === 'delete') {
      if (!list.some((p) => p.code === code)) throw new ApiError(404, 'Promokod topilmadi.');
      const next = b.action === 'delete' ? list.filter((p) => p.code !== code) : list.map((p) => (p.code === code ? { ...p, active: b.active === true, stopped: '' as const } : p));
      await saveAll(next, u.userId);
      return json({ promos: await promosWithUses() });
    }
    if (b.action !== 'save') throw new ApiError(400, 'Noma’lum amal.');
    // original: the code being edited (it may be renamed); a new code must not repeat one already there.
    const original = typeof b.promo?.original === 'string' ? b.promo.original.trim().toUpperCase() : '';
    const old = list.find((p) => p.code === original);
    const item = cleanPromo(b.promo, old);
    if (list.some((p) => p.code === item.code && p.code !== original)) throw new ApiError(409, 'Bunday promokod allaqachon bor.');
    const next = old ? list.map((p) => (p.code === original ? item : p)) : [...list, item];
    if (next.length > MAX_PROMOS) throw new ApiError(400, `Ko‘pi bilan ${MAX_PROMOS} ta promokod.`);
    await saveAll(next, u.userId);
    return json({ promos: await promosWithUses() });
  } catch (e) {
    return failure(e);
  }
}
