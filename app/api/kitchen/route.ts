import { env } from 'cloudflare:workers';
import { forgetSoldOut } from '../../dish-stock';
import { identity } from '../../access';
import { ApiError, json, failure, body, text, integer, throttle } from '../../http';
import { kitchenAccess, stopListAccess, tickets, startTicket, readyTicket } from '../../kitchen';
export const dynamic = 'force-dynamic';

/*
 * Oshxona ekrani (app/kitchen.ts) — chef, waiter, manager, owner of the restaurant.
 *  GET  ?restaurantId=…                                  tickets (Yangi / Tayyorlanmoqda) + the menu for the stop-list
 *  POST { action: 'start', restaurantId, kind, id, minutes }   Tayyorlashni boshlash (15 / 20 / 30 …)
 *  POST { action: 'ready', restaurantId, kind, id }            Tayyor bo'ldi
 *  POST { action: 'stock', restaurantId, id, available }       the stop-list drawer (1 tap)
 */
export async function GET(request: Request) {
  try {
    const restaurantId = text(new URL(request.url).searchParams.get('restaurantId'));
    const { r, level } = await kitchenAccess(restaurantId, await identity());
    const menu = (await env.DB!.prepare('SELECT id,name,category,available FROM menu WHERE restaurant_id=? ORDER BY category,name LIMIT 500').bind(restaurantId).all()).results;
    return json({ restaurant: { id: r.id, name: r.name }, level, now: new Date().toISOString(), tickets: await tickets(restaurantId), menu });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    const b = await body(request),
      u = await identity();
    const restaurantId = text(b.restaurantId);
    await kitchenAccess(restaurantId, u);
    await throttle('kitchen:' + u!.userId, 120);
    const kind = b.kind === 'booking' ? 'booking' : b.kind === 'hall' ? 'hall' : 'order';
    if (b.action === 'start') return json(await startTicket(restaurantId, kind, text(b.id), integer(b.minutes, 5, 120), u!.userId));
    if (b.action === 'ready') return json(await readyTicket(restaurantId, kind, text(b.id), u!.userId));
    if (b.action === 'stock') {
      await stopListAccess(restaurantId, u); // the waiter opens the screen but cannot edit the stop-list
      const done = await env.DB!.prepare('UPDATE menu SET available=? WHERE id=? AND restaurant_id=?').bind(b.available === true ? 1 : 0, text(b.id), restaurantId).run();
      if (!done.meta.changes) throw new ApiError(404, 'Taom topilmadi.');
      if (b.available === true) await forgetSoldOut(restaurantId, text(b.id));
      return json({ ok: true });
    }
    throw new ApiError(400, 'Noma’lum amal.');
  } catch (e) {
    return failure(e);
  }
}
