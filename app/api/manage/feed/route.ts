import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure } from '../../../http';
import { banquetsOf } from '../../../banquets';

// 🍽 "Tayyor — Stol #5": the dishes of a ready ticket (no discount / decoration lines), for the waiter's card.
function dishes(raw: unknown) {
  let list: any[] = [];
  try {
    list = typeof raw === 'string' ? JSON.parse(raw) : [];
  } catch {}
  return (Array.isArray(list) ? list : [])
    .filter((i) => i && !/^(discount|decor):/.test(String(i.id || '')) && Number(i.quantity) > 0)
    .slice(0, 30)
    .map((i) => ({ name: String(i.name || '').slice(0, 80), qty: Number(i.quantity) || 1, note: typeof i.note === 'string' ? i.note.slice(0, 120) : '' }));
}
export const dynamic = 'force-dynamic';

/*
 * New bookings and orders for the people who serve a restaurant: its owner and its staff (hostess, waiter,
 * manager). public/alerts.js polls this every 15 s and rings a chime + toast for each new one. The data lives in
 * D1 (Supabase is sign-in only), so this light poll is the "realtime" channel. A hostess gets bookings only (no
 * orders); nobody gets money here. `since` is clamped to the last 10 minutes. Plus the open table calls
 * (`requests`, app/api/table-service).
 */
const RANK: Record<string, number> = { hostess: 1, waiter: 2, manager: 3, owner: 4 };
export async function GET(request: Request) {
  try {
    const u = await identity();
    if (!u) throw new ApiError(401, 'Avval kiring.');
    const now = new Date();
    const param = new URL(request.url).searchParams.get('since');
    const floor = now.getTime() - 10 * 60000;
    const since = new Date(param && !Number.isNaN(Date.parse(param)) ? Math.max(Date.parse(param), floor) : now.getTime() - 60000).toISOString();
    const owned = u.role === 'restaurant_owner' ? (await env.DB!.prepare("SELECT id FROM restaurants WHERE owner_id=? AND status<>'deleted'").bind(u.userId).all<{ id: string }>()).results.map((r) => ({ id: r.id, level: 'owner' })) : [];
    const staff = (await env.DB!.prepare('SELECT restaurant_id AS id,role AS level FROM restaurant_staff WHERE user_id=?').bind(u.userId).all<{ id: string; level: string }>()).results;
    const places = new Map<string, string>();
    for (const p of [...staff, ...owned]) if ((RANK[p.level] || 0) > (RANK[places.get(p.id) || ''] || 0)) places.set(p.id, p.level);
    if (!places.size) return json({ now: now.toISOString(), bookings: [], orders: [], requests: [], banquets: [] });
    const all = [...places.keys()],
      withOrders = all.filter((id) => (RANK[places.get(id)!] || 0) >= RANK.waiter);
    const marks = (ids: string[]) => ids.map(() => '?').join(',');
    const bookings = (
      await env.DB!.prepare(`SELECT b.id,b.restaurant_id,r.name AS restaurant_name,b.table_number,b.date,b.slot,b.guests,b.created_at FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id WHERE b.restaurant_id IN (${marks(all)}) AND b.created_at>? ORDER BY b.created_at LIMIT 20`)
        .bind(...all, since)
        .all()
    ).results;
    const orders = withOrders.length
      ? (
          await env.DB!.prepare(`SELECT o.id,o.restaurant_id,r.name AS restaurant_name,o.fulfillment,o.delivery_address,o.created_at FROM orders o JOIN restaurants r ON r.id=o.restaurant_id WHERE o.restaurant_id IN (${marks(withOrders)}) AND o.created_at>? ORDER BY o.created_at LIMIT 20`)
            .bind(...withOrders, since)
            .all()
        ).results
      : [];
    // Tables calling now (QR "Ofitsiant" / "Hisob" and the booking's call buttons): every open one of the last
    // 3 hours, for every staff level — the screen rings for the new ones and lists them on Zakazlar.
    const requests = (
      await env.DB!.prepare(`SELECT q.id,q.restaurant_id,r.name AS restaurant_name,q.table_number,q.kind,q.created_at,CASE WHEN q.kind='food_ready' THEN COALESCE((SELECT o.items FROM orders o WHERE o.id=q.booking_id AND o.restaurant_id=q.restaurant_id),(SELECT b.preorder_items FROM bookings b WHERE b.id=q.booking_id AND b.restaurant_id=q.restaurant_id)) END AS items FROM service_requests q JOIN restaurants r ON r.id=q.restaurant_id WHERE q.restaurant_id IN (${marks(all)}) AND q.kind IN ('waiter','food_ready') AND q.resolved_at IS NULL AND q.created_at>? ORDER BY q.created_at LIMIT 30`)
        .bind(...all, new Date(now.getTime() - 3 * 3600000).toISOString())
        .all()
        .catch(() => ({ results: [] }))
    ).results.map((q: any) => ({ ...q, items: q.kind === 'food_ready' ? dishes(q.items) : undefined }));
    // New banquet inquiries (app/banquets.ts) for the owner and managers.
    const banquets: unknown[] = [];
    for (const id of all.filter((x) => (RANK[places.get(x)!] || 0) >= RANK.manager))
      for (const q of await banquetsOf(id).catch(() => [])) if (q.status === 'new' && q.createdAt > since) banquets.push({ id: q.id, restaurant_id: id, date: q.date, time: q.time, guests: q.guests, created_at: q.createdAt });
    return json({ now: now.toISOString(), bookings, orders, requests, banquets });
  } catch (e) {
    return failure(e);
  }
}
