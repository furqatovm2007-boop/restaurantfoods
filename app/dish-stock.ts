import { env } from 'cloudflare:workers';
import { ApiError } from './http';

/*
 * How many portions of a dish are left, and what was sold ("Sotuv va qoldiq", public/dish-sales.js).
 *  - The owner or the manager enters a number for a dish ("Palov: 40"). It lives in app_settings
 *    'stock:<restaurantId>:<menuId>' (no migration): the number, when it was entered, and what the then open
 *    hall bills already held of it (those portions were served before the count).
 *  - What is left is never stored: number − everything ordered since (pre-orders, delivery / table orders, hall
 *    bills). A cancelled booking or order therefore gives its portions back by itself.
 *  - An order for more than is left is refused; at zero the dish goes to the stop-list ("Bugun tugadi"
 *    everywhere) and comes back once there is something left again (syncStock: after orders and on the cron).
 *  - A dish without a number is not limited.
 */
interface Entry {
  qty: number;
  at: string;
  base?: Record<string, number>;
  /** Put on the stop-list by syncStock (not by a person). */
  off?: boolean;
}
export interface Sold {
  id: string;
  name: string;
  quantity: number;
  revenue: number;
}
export const STOCK_MAX = 100000;
const prefix = (restaurantId: string) => `stock:${restaurantId}:`;
const parse = (raw: unknown): any[] => {
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
/** Dish lines of a pre-order / order (`id`, `quantity`) or of a hall bill (`menuId`, `qty`). */
const linesOf = (raw: unknown) =>
  parse(raw)
    .map((i) => ({ id: String(i?.menuId ?? i?.id ?? ''), name: String(i?.name || '').slice(0, 100), n: Number(i?.qty ?? i?.quantity) || 0, price: Number(i?.price) || 0 }))
    .filter((i) => i.id && i.n > 0);

async function entries(restaurantId: string): Promise<Map<string, Entry>> {
  const p = prefix(restaurantId);
  const rows = (await env.DB!.prepare('SELECT key,value FROM app_settings WHERE key>=? AND key<?').bind(p, p.slice(0, -1) + ';').all<{ key: string; value: string }>()).results;
  const out = new Map<string, Entry>();
  for (const r of rows)
    try {
      const e = JSON.parse(r.value);
      if (Number.isInteger(e?.qty) && typeof e.at === 'string') out.set(r.key.slice(p.length), e);
    } catch {}
  return out;
}

async function leftOf(restaurantId: string, tracked: Map<string, Entry>): Promise<Map<string, number>> {
  const left = new Map([...tracked].map(([id, e]) => [id, e.qty]));
  if (!tracked.size) return left;
  const from = [...tracked.values()].reduce((a, e) => (e.at < a ? e.at : a), '9');
  const [bookings, orders, bills] = await Promise.all([
    env.DB!.prepare("SELECT created_at AS at,preorder_items AS items FROM bookings WHERE restaurant_id=? AND created_at>=? AND status<>'cancelled'").bind(restaurantId, from).all<any>(),
    env.DB!.prepare("SELECT created_at AS at,items FROM orders WHERE restaurant_id=? AND created_at>=? AND status<>'cancelled'").bind(restaurantId, from).all<any>(),
    // Bills opened before the count may have grown since: their updated_at is later.
    env.DB!.prepare("SELECT id,opened_at AS at,items FROM table_orders WHERE restaurant_id=? AND updated_at>=? AND status IN ('open','closed')").bind(restaurantId, from).all<any>(),
  ]);
  const take = (id: string, n: number) => left.set(id, left.get(id)! - n);
  for (const r of [...bookings.results, ...orders.results])
    for (const l of linesOf(r.items)) {
      const e = tracked.get(l.id);
      if (e && r.at >= e.at) take(l.id, l.n);
    }
  for (const r of bills.results) {
    const sum = new Map<string, number>();
    for (const l of linesOf(r.items)) sum.set(l.id, (sum.get(l.id) || 0) + l.n);
    for (const [id, n] of sum) {
      const e = tracked.get(id);
      if (!e) continue;
      if (r.at >= e.at) take(id, n);
      else if (e.base && r.id in e.base) take(id, Math.max(0, n - e.base[r.id]));
    }
  }
  return left;
}

/** Portions left of the dishes that have a number (never below 0). */
export async function stockLeft(restaurantId: string): Promise<Record<string, number>> {
  const left = await leftOf(restaurantId, await entries(restaurantId));
  return Object.fromEntries([...left].map(([id, n]) => [id, Math.max(0, n)]));
}

/** Refuses an order for more than is left. `had`: portions this same bill already holds. */
export async function requireStock(restaurantId: string, items: { id?: string; menuId?: string; name: string; qty?: number; quantity?: number }[], had: Record<string, number> = {}) {
  const need = new Map<string, { name: string; n: number }>();
  for (const l of linesOf(items)) need.set(l.id, { name: l.name, n: (need.get(l.id)?.n || 0) + l.n });
  if (!need.size) return;
  const tracked = await entries(restaurantId);
  for (const id of [...tracked.keys()]) if (!need.has(id)) tracked.delete(id);
  if (!tracked.size) return;
  const left = await leftOf(restaurantId, tracked);
  for (const [id, { name, n }] of need) {
    const more = n - (had[id] || 0),
      rest = left.get(id);
    if (rest === undefined || more <= 0 || more <= rest) continue;
    throw new ApiError(409, rest > 0 ? `${name}: faqat ${rest} ta qoldi. Sonini kamaytiring.` : `${name} tugadi. Boshqa taom tanlang.`);
  }
}

/** Sold-out dishes to the stop-list; the ones it put there come back when something is left again. */
export async function syncStock(restaurantId: string) {
  const tracked = await entries(restaurantId);
  if (!tracked.size) return;
  const left = await leftOf(restaurantId, tracked);
  for (const [id, e] of tracked) {
    const out = (left.get(id) || 0) <= 0;
    if (out === !!e.off) continue;
    const key = prefix(restaurantId) + id;
    if (out) {
      const done = await env.DB!.prepare('UPDATE menu SET available=0 WHERE id=? AND restaurant_id=? AND available=1').bind(id, restaurantId).run();
      // Already switched off by a person: it stays theirs to switch on.
      if (!done.meta.changes) continue;
    } else await env.DB!.prepare('UPDATE menu SET available=1 WHERE id=? AND restaurant_id=?').bind(id, restaurantId).run();
    await env.DB!.prepare('UPDATE app_settings SET value=? WHERE key=? AND value=?').bind(JSON.stringify({ ...e, off: out || undefined }), key, JSON.stringify(e)).run();
  }
}
/** After an order was saved: a failure here must not undo the order. */
export const stockMoved = (restaurantId: string) => syncStock(restaurantId).catch(() => console.error(JSON.stringify({ event: 'stock_sync_failed' })));

/** Cron: cancelled and expired orders give their portions back. */
export async function syncAllStock() {
  const rows = (await env.DB!.prepare("SELECT DISTINCT substr(key,7,instr(substr(key,7),':')-1) AS id FROM app_settings WHERE key>='stock:' AND key<'stock;' LIMIT 500").all<{ id: string }>()).results;
  for (const r of rows) if (r.id) await stockMoved(r.id);
}

/** The number now in the kitchen; null = not counted any more. The dish goes back on sale when it was sold out. */
export async function setStock(restaurantId: string, menuId: string, qty: number | null, by: string) {
  const dish = await env.DB!.prepare('SELECT id FROM menu WHERE id=? AND restaurant_id=?').bind(menuId, restaurantId).first();
  if (!dish) throw new ApiError(404, 'Taom topilmadi.');
  const key = prefix(restaurantId) + menuId,
    old = (await entries(restaurantId)).get(menuId);
  if (qty === null) await env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind(key).run();
  else {
    const open = (await env.DB!.prepare("SELECT id,items FROM table_orders WHERE restaurant_id=? AND status='open'").bind(restaurantId).all<any>()).results;
    const base: Record<string, number> = {};
    for (const o of open) base[o.id] = linesOf(o.items).reduce((a, l) => a + (l.id === menuId ? l.n : 0), 0);
    const now = new Date().toISOString();
    await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(key, JSON.stringify({ qty, at: now, base }), now, by).run();
  }
  if (old?.off) await env.DB!.prepare('UPDATE menu SET available=1 WHERE id=? AND restaurant_id=?').bind(menuId, restaurantId).run();
  await syncStock(restaurantId);
}

/** A person put sold-out dishes back on sale (stop-list): their old number no longer holds. */
export async function forgetSoldOut(restaurantId: string, menuId?: string) {
  for (const [id, e] of await entries(restaurantId)) if (e.off && (!menuId || id === menuId)) await env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind(prefix(restaurantId) + id).run();
}

/** What was sold from `since` to `today` (Tashkent days): the rules of the owner's statistics, plus the shop till. */
export async function soldBetween(restaurantId: string, since: string, today: string): Promise<{ dishes: Sold[]; goods: Sold[] }> {
  const iso = new Date(Date.parse(since + 'T00:00:00+05:00')).toISOString();
  const [bookings, orders, bills, sales] = await Promise.all([
    env.DB!.prepare("SELECT preorder_items AS items FROM bookings WHERE restaurant_id=? AND date>=? AND date<=? AND status<>'cancelled'").bind(restaurantId, since, today).all<any>(),
    env.DB!.prepare("SELECT items FROM orders WHERE restaurant_id=? AND created_at>=? AND status<>'cancelled'").bind(restaurantId, iso).all<any>(),
    env.DB!.prepare("SELECT items FROM table_orders WHERE restaurant_id=? AND status='closed' AND closed_at>=?").bind(restaurantId, iso).all<any>(),
    env.DB!.prepare("SELECT items FROM pos_sales WHERE restaurant_id=? AND status='paid' AND paid_at>=?").bind(restaurantId, iso).all<any>(),
  ]);
  const add = (map: Map<string, Sold>, id: string, name: string, n: number, price: number) => {
    const s = map.get(id) || { id, name, quantity: 0, revenue: 0 };
    s.quantity += n;
    s.revenue += n * price;
    map.set(id, s);
  };
  const dishes = new Map<string, Sold>(),
    goods = new Map<string, Sold>();
  for (const r of [...bookings.results, ...orders.results, ...bills.results])
    // Not dishes: "Tezkor summa", discount lines and decorations.
    for (const l of linesOf(r.items)) if (l.id !== 'manual' && l.price >= 0 && !/^(discount|decor)/.test(l.id)) add(dishes, l.id, l.name, l.n, l.price);
  for (const r of sales.results) for (const i of parse(r.items)) if (Number(i?.qty) > 0) add(goods, String(i.productId || i.name), String(i.name || ''), Number(i.qty), Number(i.price) || 0);
  return { dishes: [...dishes.values()], goods: [...goods.values()] };
}
