import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { restaurantAccess, stopListAccess } from './staff';
export { stopListAccess };
import { telegram, telegramConfigured, html } from './telegram';
import { startDispatch } from './courier-dispatch';

/*
 * Oshxona ekrani (KDS, public/kitchen.js; route /api/kitchen) — the restaurant's chef, and the owner,
 * manager and waiter on a kitchen tablet. Tickets:
 *  - online orders (delivery, table QR, pickup) still being made: pending or confirmed, not handed to the courier;
 *  - today's bookings with pre-ordered dishes, from 90 minutes before the visit (or once the guest checked in).
 * Kitchen state lives beside the order ('kds:<orderId>' in app_settings = { state, eta, startedAt, readyAt } —
 * no migration, the order flows stay as they are); pre-orders use bookings.prep_status ('' → 'preparing' →
 * 'ready'), which the guest's live tracker already shows.
 *  - "Tayyorlashni boshlash" (15 / 20 / 30 min): preparing with the estimate; a pending order is confirmed at the
 *    same time (a delivery then goes to the couriers). The estimate is shown to the client and the courier.
 *  - "Tayyor bo'ldi": ready — a delivery lights up "Olib ketishga tayyor!" for the courier (and their Telegram);
 *    a table order / pre-order calls the waiter ("Taom tayyor") through the staff queue.
 *  - hall bills sent to the kitchen ("+ Offline zakaz" with "Oshxonaga yuborish", app/walkin.ts): kind 'hall'. Only
 *    the dishes the kitchen has not finished yet are shown — 'kds:h:<orderId>' keeps sent (menuId → qty done)
 *    and, while preparing, batch (the quantities being cooked), so "+ Taom qo‘shish" later makes a new ticket
 *    with just the added dishes.
 * The chef level sees nothing else (bookings, phones, money, settings stay closed: rank below hostess).
 */
export type KitchenState = 'new' | 'preparing' | 'ready' | 'served';
const KEY = (id: string) => 'kds:' + id;
const TZ = 5 * 3600000;

/** Owner, manager, waiter or chef of this restaurant (the hostess has no kitchen screen). */
export async function kitchenAccess(restaurantId: string, u: { userId: string; role: string } | null) {
  const a = await restaurantAccess(restaurantId, u, 'chef');
  if (a.level === 'hostess') throw new ApiError(403, 'Oshxona ekrani oshpaz, ofitsiant, menejer yoki egasi uchun.');
  return a;
}
async function states(ids: string[]) {
  if (!ids.length) return {} as Record<string, any>;
  const rows = (await env.DB!.prepare(`SELECT key,value FROM app_settings WHERE key IN (${ids.map(() => '?').join(',')})`).bind(...ids.map(KEY)).all<{ key: string; value: string }>()).results;
  const out: Record<string, any> = {};
  for (const r of rows)
    try {
      out[r.key.slice(4)] = JSON.parse(r.value);
    } catch {}
  return out;
}
/** The kitchen state of some orders (client tracker, courier list). */
export async function kitchenOf(ids: string[]) {
  return states(ids);
}
const itemsOf = (raw: unknown) => {
  let list: any[] = [];
  try {
    list = typeof raw === 'string' ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
  } catch {}
  return list.filter((i) => i && !String(i.id || '').startsWith('discount:') && !String(i.id || '').startsWith('decor:') && Number(i.quantity) > 0).map((i) => ({ name: String(i.name || ''), qty: Number(i.quantity) || 1, note: typeof i.note === 'string' ? i.note.slice(0, 120) : '' }));
};

export async function tickets(restaurantId: string, now = Date.now()) {
  const since = new Date(now - 12 * 3600000).toISOString();
  const orders = (
    await env.DB!.prepare(
      "SELECT id,status,fulfillment,delivery_status,delivery_address,items,created_at FROM orders WHERE restaurant_id=? AND status IN ('pending','confirmed') AND created_at>=? AND COALESCE(delivery_status,'unassigned') NOT IN ('picked_up','delivered') ORDER BY created_at LIMIT 100",
    ).bind(restaurantId, since).all<any>()
  ).results;
  const st = await states(orders.map((o) => o.id));
  const out: any[] = [];
  for (const o of orders) {
    const k = st[o.id] || {};
    if (k.state === 'ready' || k.state === 'served') continue;
    const table = o.fulfillment === 'table' ? Number(String(o.delivery_address || '').match(/Stol #(\d+)/)?.[1]) || null : null;
    out.push({ kind: 'order', id: o.id, no: String(o.id).slice(0, 4).toUpperCase(), type: o.fulfillment === 'delivery' ? 'delivery' : o.fulfillment === 'table' ? 'table' : 'pickup', table, items: itemsOf(o.items), at: o.created_at, state: k.state === 'preparing' ? 'preparing' : 'new', eta: k.eta || null, startedAt: k.startedAt || null, pending: o.status === 'pending' });
  }
  const local = new Date(now + TZ).toISOString(),
    today = local.slice(0, 10),
    nowMin = Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
  const books = (
    await env.DB!.prepare("SELECT id,slot,table_number,merged_table,guests,preorder_items,prep_status,checked_in_at,created_at FROM bookings WHERE restaurant_id=? AND date=? AND status='confirmed' AND preorder_items NOT IN ('','[]') AND prep_status IN ('','preparing') ORDER BY slot LIMIT 100").bind(restaurantId, today).all<any>()
  ).results;
  const bst = await states(books.map((b) => 'b:' + b.id));
  for (const b of books) {
    const start = Number(String(b.slot).slice(0, 2)) * 60 + Number(String(b.slot).slice(3, 5));
    if (!b.checked_in_at && start - nowMin > 90) continue;
    const items = itemsOf(b.preorder_items);
    if (!items.length) continue;
    const k = bst['b:' + b.id] || {};
    out.push({ kind: 'booking', id: b.id, no: String(b.id).slice(0, 4).toUpperCase(), type: 'preorder', table: b.table_number, slot: String(b.slot).slice(0, 5), guests: b.guests, items, at: k.startedAt || new Date(Date.parse(today + 'T' + String(b.slot).slice(0, 5) + ':00+05:00') - 30 * 60000).toISOString(), state: b.prep_status === 'preparing' ? 'preparing' : 'new', eta: k.eta || null, startedAt: k.startedAt || null, arrived: !!b.checked_in_at });
  }
  for (const t of await hallTickets(restaurantId, since)) out.push(t);
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

type Qty = Record<string, number>;
const qtyOf = (items: any[]): Qty => {
  const q: Qty = {};
  for (const i of items) if (i && i.menuId && i.menuId !== 'manual') q[i.menuId] = (q[i.menuId] || 0) + (Number(i.qty) || 0);
  return q;
};
/** Dishes of `now` not covered by `done` (quantities per menu item), with their names and comments. */
export function hallDelta(items: any[], done: Qty = {}, cap?: Qty) {
  const left: Qty = { ...done };
  const out: { name: string; qty: number; note: string }[] = [];
  const capLeft: Qty | null = cap ? { ...cap } : null;
  for (const i of items) {
    if (!i || !i.menuId || i.menuId === 'manual') continue;
    let n = Number(i.qty) || 0;
    if (capLeft) {
      const c = Math.min(n, Math.max(0, capLeft[i.menuId] || 0));
      capLeft[i.menuId] = (capLeft[i.menuId] || 0) - c;
      n = c;
    }
    const skip = Math.min(n, Math.max(0, left[i.menuId] || 0));
    left[i.menuId] = (left[i.menuId] || 0) - skip;
    if (n - skip > 0) out.push({ name: String(i.name || ''), qty: n - skip, note: typeof i.comment === 'string' ? i.comment.slice(0, 120) : '' });
  }
  return out;
}
async function hallTickets(restaurantId: string, since: string) {
  const rows = (
    await env.DB!.prepare(
      "SELECT t.id,t.table_number,t.items,t.opened_at,t.updated_at,t.receipt_no FROM table_orders t JOIN app_settings m ON m.key='tbmeta:'||t.id WHERE t.restaurant_id=? AND t.status IN ('open','closed') AND t.opened_at>=? AND json_extract(m.value,'$.kds')=1 ORDER BY t.opened_at LIMIT 100",
    ).bind(restaurantId, since).all<any>()
  ).results;
  const st = await states(rows.map((r) => 'h:' + r.id));
  const out: any[] = [];
  for (const r of rows) {
    let items: any[] = [];
    try {
      items = JSON.parse(r.items || '[]');
    } catch {}
    const k = st['h:' + r.id] || {};
    const preparing = k.state === 'preparing' && k.batch;
    const list = hallDelta(items, k.sent || {}, preparing ? k.batch : undefined);
    if (!list.length) continue;
    out.push({ kind: 'hall', id: r.id, no: r.receipt_no ? String(r.receipt_no).slice(-4) : String(r.id).slice(3, 7).toUpperCase(), type: r.table_number ? 'table' : 'pickup', table: r.table_number || null, items: list, at: preparing ? k.startedAt : k.sentAt || r.opened_at, state: preparing ? 'preparing' : 'new', eta: preparing ? k.eta || null : null, startedAt: preparing ? k.startedAt : null, walkin: true });
  }
  return out;
}
async function hallRow(restaurantId: string, id: string) {
  const r = await env.DB!.prepare("SELECT id,table_number,items FROM table_orders WHERE id=? AND restaurant_id=? AND status IN ('open','closed')").bind(id, restaurantId).first<any>();
  if (!r) throw new ApiError(409, 'Hisob faol emas.');
  let items: any[] = [];
  try {
    items = JSON.parse(r.items || '[]');
  } catch {}
  return { r, items, prev: (await states(['h:' + id]))['h:' + id] || {} };
}

const put = (id: string, v: unknown, by: string) => env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(KEY(id), JSON.stringify(v), new Date().toISOString(), by).run();

/** "Tayyorlashni boshlash": preparing with the estimate (5–120 min); a pending order is confirmed too. */
export async function startTicket(restaurantId: string, kind: string, id: string, minutes: number, by: string) {
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new ApiError(400, 'Tayyorlash vaqti 5–120 daqiqa bo‘lsin.');
  const startedAt = new Date().toISOString();
  if (kind === 'hall') {
    const { items, prev } = await hallRow(restaurantId, id);
    await put('h:' + id, { ...prev, state: 'preparing', eta: minutes, startedAt, batch: qtyOf(items) }, by);
    return { ok: true };
  }
  if (kind === 'booking') {
    const r = await env.DB!.prepare("UPDATE bookings SET prep_status='preparing' WHERE id=? AND restaurant_id=? AND status='confirmed'").bind(id, restaurantId).run();
    if (!r.meta.changes) throw new ApiError(409, 'Bron faol emas.');
    await put('b:' + id, { state: 'preparing', eta: minutes, startedAt }, by);
    return { ok: true };
  }
  const o = await env.DB!.prepare("SELECT status,fulfillment,delivery_status FROM orders WHERE id=? AND restaurant_id=?").bind(id, restaurantId).first<any>();
  if (!o || !['pending', 'confirmed'].includes(o.status)) throw new ApiError(409, 'Buyurtma faol emas.');
  if (o.status === 'pending') {
    const c = await env.DB!.prepare("UPDATE orders SET status='confirmed' WHERE id=? AND status='pending'").bind(id).run();
    if (c.meta.changes && o.fulfillment === 'delivery') await startDispatch(id).catch(() => null);
  }
  await put(id, { state: 'preparing', eta: minutes, startedAt }, by);
  return { ok: true };
}

/** "Tayyor bo'ldi": the courier (delivery) or the waiter (table, pickup, pre-order) is told. */
export async function readyTicket(restaurantId: string, kind: string, id: string, by: string) {
  const readyAt = new Date().toISOString();
  if (kind === 'hall') {
    const { r, items, prev } = await hallRow(restaurantId, id);
    // Everything cooked in this batch (or everything on the bill, if it was never started) is done; a later
    // "+ Taom qo‘shish" shows only the new dishes.
    const sent = prev.state === 'preparing' && prev.batch ? prev.batch : qtyOf(items);
    await put('h:' + id, { state: 'ready', readyAt, sent, sentAt: readyAt }, by);
    await callWaiter(restaurantId, id, r.table_number);
    return { ok: true, notified: 'waiter' };
  }
  if (kind === 'booking') {
    const b = await env.DB!.prepare("SELECT table_number FROM bookings WHERE id=? AND restaurant_id=? AND status='confirmed'").bind(id, restaurantId).first<any>();
    if (!b) throw new ApiError(409, 'Bron faol emas.');
    await env.DB!.prepare("UPDATE bookings SET prep_status='ready' WHERE id=?").bind(id).run();
    await put('b:' + id, { state: 'ready', readyAt }, by);
    await callWaiter(restaurantId, id, b.table_number);
    return { ok: true, notified: 'waiter' };
  }
  const o = await env.DB!.prepare("SELECT o.status,o.fulfillment,o.delivery_address,o.courier_id,a.telegram_chat_id AS courier_chat,r.name AS restaurant_name FROM orders o JOIN restaurants r ON r.id=o.restaurant_id LEFT JOIN accounts a ON a.id=o.courier_id WHERE o.id=? AND o.restaurant_id=?").bind(id, restaurantId).first<any>();
  if (!o || o.status !== 'confirmed') throw new ApiError(409, 'Avval tayyorlashni boshlang.');
  const prev = (await states([id]))[id] || {};
  await put(id, { ...prev, state: 'ready', readyAt }, by);
  if (o.fulfillment === 'delivery') {
    if (o.courier_chat && telegramConfigured()) await telegram('sendMessage', { chat_id: o.courier_chat, parse_mode: 'HTML', text: `<b>Olib ketishga tayyor!</b>\n ${html(o.restaurant_name)} — buyurtma #${html(String(id).slice(0, 4).toUpperCase())}` }).catch(() => null);
    return { ok: true, notified: o.courier_id ? 'courier' : 'none' };
  }
  const table = Number(String(o.delivery_address || '').match(/Stol #(\d+)/)?.[1]) || 0;
  await callWaiter(restaurantId, id, table);
  return { ok: true, notified: 'waiter' };
}
// The staff queue (public/table-service.js, public/alerts.js) rings for the waiter: "Taom tayyor".
async function callWaiter(restaurantId: string, ref: string, table: number) {
  await env.DB!.prepare("INSERT INTO service_requests (id,restaurant_id,booking_id,table_number,kind,created_at) VALUES (?,?,?,?,'food_ready',?)").bind(crypto.randomUUID(), restaurantId, ref, table || 0, new Date().toISOString()).run();
}
