import { env } from 'cloudflare:workers';
import { requireStock, stockMoved } from './dish-stock';
import { ApiError } from './http';
import { localNow, nextReceipt, orderById, orderItems, priceItems, saveOrder, SERVICE_RATES, totals, type HallItem, type TableOrderRow } from './hall';

/*
 * "+ Offline zakaz" — walk-in guests and the cash desk (public/walkin.js), for the owner, the manager, the
 * hostess and the waiter. Built on the hall bills (table_orders, app/hall.ts) with no migration:
 *  - Menyudan tanlash: dishes from the menu, on a table ("Stolni ochish": the bill stays open, the table is
 *    Band on the 2D hall and online bookings for that table and time are refused) or closed at once
 *    ("Darhol yopish va to‘lov"; also "Stolsiz / Olib ketish" = table 0, always closed at once);
 *  - Tezkor summa: just the amount taken at the desk (a single "Tezkor summa" line), closed at once.
 * Everything else a walk-in needs lives beside the bill in app_settings 'tbmeta:<orderId>' (WalkinMeta):
 *   source (order_source: walk_in / online_booking — a bill linked to a booking is online_booking),
 *   kds (sent to the kitchen screen), note, createdBy / closedBy (created_by_staff_id / closed_by_staff_id),
 *   manualTotal (Tezkor summa), adjust (the cashier changed the amount on closing) and voided (owner only).
 * Closed receipts are never edited or deleted by staff: only the owner voids one (status 'void', with a
 * reason, written to admin_audit), and voided receipts leave the revenue. Reference SQL with real columns:
 * docs/sql/walk-in.reference.sql.
 */
export type OrderSource = 'walk_in' | 'online_booking';
export interface WalkinMeta {
  source?: OrderSource;
  kds?: boolean;
  note?: string;
  createdBy?: string;
  createdByName?: string;
  closedBy?: string;
  closedByName?: string;
  manualTotal?: number;
  adjust?: { from: number; to: number };
  voided?: { by: string; at: string; reason: string };
  /** A booking's bill: pre-order, deposit taken off, sum left and really taken (app/hall-settle.ts). */
  settle?: { preorder: number; prepaid: number; due: number; received?: number };
}
export const META = (id: string) => 'tbmeta:' + id;
export const MANUAL_ID = 'manual';
export const MANUAL_MIN = 1000;
export const MANUAL_MAX = 100_000_000;
type Staff = { id: string; name: string };

/** "+ Offline zakaz" is off until the owner turns it on (Restoranim): most restaurants have their own till program. */
const SWITCH = (restaurantId: string) => 'walkin:' + restaurantId;
export const walkinEnabled = async (restaurantId: string) => (await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(SWITCH(restaurantId)).first<{ value: string }>())?.value === 'on';
export async function setWalkin(restaurantId: string, on: boolean, by: string) {
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(SWITCH(restaurantId), on ? 'on' : 'off', new Date().toISOString(), by).run();
}

export async function metaOf(ids: string[]): Promise<Record<string, WalkinMeta>> {
  const out: Record<string, WalkinMeta> = {};
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    if (!part.length) continue;
    const rows = (await env.DB!.prepare(`SELECT key,value FROM app_settings WHERE key IN (${part.map(() => '?').join(',')})`).bind(...part.map(META)).all<{ key: string; value: string }>()).results;
    for (const r of rows)
      try {
        out[r.key.slice(7)] = JSON.parse(r.value);
      } catch {}
  }
  return out;
}
export async function putMeta(id: string, patch: WalkinMeta, by: string) {
  const prev = (await metaOf([id]))[id] || {};
  const next = { ...prev, ...patch };
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(META(id), JSON.stringify(next), new Date().toISOString(), by).run();
  return next;
}
/** order_source: an explicit walk-in mark, else a bill tied to a booking is the booking's. */
export const sourceOf = (o: Pick<TableOrderRow, 'booking_id'>): OrderSource => (o.booking_id ? 'online_booking' : 'walk_in');

export const cleanNote = (v: unknown) => (typeof v === 'string' ? v.replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 200) : '');
export function manualAmount(v: unknown) {
  const n = Math.round(Number(String(v ?? '').replace(/[\s ,]/g, '')));
  if (!Number.isFinite(n) || n < MANUAL_MIN || n > MANUAL_MAX) throw new ApiError(400, 'Summani kiriting: 1 000 dan 100 000 000 so‘mgacha.');
  return n;
}

async function activeTable(restaurantId: string, table: number) {
  if (!table) return;
  const t = await env.DB!.prepare('SELECT number FROM restaurant_tables WHERE restaurant_id=? AND number=? AND active=1').bind(restaurantId, table).first();
  if (!t) throw new ApiError(404, 'Stol topilmadi.');
  if (await env.DB!.prepare("SELECT 1 FROM table_orders WHERE restaurant_id=? AND table_number=? AND status='open'").bind(restaurantId, table).first()) throw new ApiError(409, 'Bu stolda ochiq hisob bor. Uni "Ochiq stollar"dan yoping yoki taom qo‘shing.');
}

/** "Stolni ochish": an open walk-in bill on a table (the hall bill of app/hall.ts plus the walk-in meta). */
export async function openWalkin(restaurantId: string, table: number, staff: Staff, rawItems: unknown, percent: number, kds: boolean, note: string) {
  if (!table) throw new ApiError(400, 'Stolsiz zakaz darhol yopiladi: "Darhol yopish va to‘lov"ni bosing.');
  await activeTable(restaurantId, table);
  const order = await saveOrder(restaurantId, table, staff, rawItems, percent, null);
  await putMeta(order.id, { source: order.booking_id ? 'online_booking' : 'walk_in', kds, note, createdBy: staff.id, createdByName: staff.name.slice(0, 80) }, staff.id);
  return order;
}

/** "Taom qo‘shish" on an open bill: the meta keeps who opened it; a newly sent part goes to the kitchen. */
export async function addToOrder(order: TableOrderRow, staff: Staff, rawItems: unknown, version: string | null) {
  if (order.status !== 'open') throw new ApiError(409, 'Bu hisob allaqachon yopilgan.');
  return saveOrder(order.restaurant_id, order.table_number, staff, rawItems, order.service_percent, version);
}

/**
 * Closed at once — "Darhol yopish va to‘lov" (dishes) or "Kassaga saqlash" (Tezkor summa). Table 0 is
 * "Stolsiz / Olib ketish". Written straight as a closed receipt, so the table never shows Band.
 */
export async function closeNow(restaurantId: string, input: { table: number; staff: Staff; items?: unknown; manualTotal?: unknown; percent: number; payment: string; note: string; kds: boolean }) {
  if (!SERVICE_RATES.includes(input.percent)) throw new ApiError(400, 'Xizmat haqi 0, 10 yoki 15% bo‘lishi mumkin.');
  await activeTable(restaurantId, input.table);
  const manual = input.manualTotal != null && input.manualTotal !== '' ? manualAmount(input.manualTotal) : null;
  let items: HallItem[];
  if (manual != null) items = [{ menuId: MANUAL_ID, name: 'Tezkor summa', price: manual, qty: 1, comment: input.note.slice(0, 80) }];
  else {
    items = await priceItems(restaurantId, input.items);
    if (!items.length) throw new ApiError(400, 'Avval taom tanlang.');
    await requireStock(restaurantId, items);
  }
  const percent = manual != null ? 0 : input.percent;
  const sum = totals(items, percent);
  const id = 'tb_' + crypto.randomUUID();
  const key = Array.from(crypto.getRandomValues(new Uint8Array(18)), (v) => v.toString(16).padStart(2, '0')).join('');
  const now = new Date().toISOString();
  // The receipt number is claimed by the insert itself; a rare clash with a parallel close retries once.
  for (let attempt = 0; ; attempt++) {
    const receiptNo = await nextReceipt(restaurantId);
    const dup = await env.DB!.prepare('SELECT 1 FROM table_orders WHERE restaurant_id=? AND receipt_no=?').bind(restaurantId, receiptNo).first();
    if (dup && attempt < 2) continue;
    await env.DB!.prepare("INSERT INTO table_orders (id,restaurant_id,table_number,booking_id,customer_id,customer_name,customer_phone,waiter_id,waiter_name,items,service_percent,subtotal,service,total,status,payment,receipt_no,receipt_key,opened_at,updated_at,closed_at) VALUES (?,?,?,NULL,NULL,'','',?,?,?,?,?,?,?,'closed',?,?,?,?,?,?)")
      .bind(id, restaurantId, input.table, input.staff.id, input.staff.name.slice(0, 80), JSON.stringify(items), percent, sum.subtotal, sum.service, sum.total, input.payment, receiptNo, key, now, now, now)
      .run();
    break;
  }
  await putMeta(id, { source: 'walk_in', kds: manual == null && input.kds, note: input.note, createdBy: input.staff.id, createdByName: input.staff.name.slice(0, 80), closedBy: input.staff.id, closedByName: input.staff.name.slice(0, 80), ...(manual != null ? { manualTotal: manual } : {}) }, input.staff.id);
  await stockMoved(restaurantId);
  return (await orderById(id))!;
}

/** Who closed the bill and, when the cashier changed the amount, from what to what. */
export async function recordClose(order: TableOrderRow, staff: Staff, computed: number) {
  await putMeta(order.id, { closedBy: staff.id, closedByName: staff.name.slice(0, 80), ...(order.total !== computed ? { adjust: { from: computed, to: order.total } } : {}) }, staff.id);
}

/** The owner's void / refund of a closed receipt: status 'void', the reason in the meta and in admin_audit. */
export async function voidReceipt(order: TableOrderRow, owner: Staff, reason: string) {
  if (order.status !== 'closed') throw new ApiError(409, 'Faqat yopilgan chekni bekor qilish mumkin.');
  if (reason.length < 3) throw new ApiError(400, 'Bekor qilish sababini yozing.');
  const now = new Date().toISOString();
  const done = await env.DB!.prepare("UPDATE table_orders SET status='void',updated_at=? WHERE id=? AND status='closed'").bind(now, order.id).run();
  if (!done.meta.changes) throw new ApiError(409, 'Chek allaqachon bekor qilingan.');
  await putMeta(order.id, { voided: { by: owner.id, at: now, reason } }, owner.id);
  await env.DB!.prepare('INSERT INTO admin_audit (id,actor_id,target_id,action,details,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(), owner.id, order.id, 'receipt-void', JSON.stringify({ restaurantId: order.restaurant_id, receiptNo: order.receipt_no, total: order.total, payment: order.payment, reason }), now).run();
  return (await orderById(order.id))!;
}

/** Today's (Tashkent) closed and voided receipts of the restaurant, newest first. */
export async function todaysReceipts(restaurantId: string) {
  const { date } = localNow();
  const from = new Date(Date.parse(date + 'T00:00:00+05:00')).toISOString();
  return (await env.DB!.prepare("SELECT * FROM table_orders WHERE restaurant_id=? AND status IN ('closed','void') AND closed_at>=? ORDER BY closed_at DESC LIMIT 200").bind(restaurantId, from).all<TableOrderRow>()).results;
}

/** An open walk-in on a table keeps online bookings off it for the current slot (see the booking routes). */
export async function openOnTables(restaurantId: string, tables: number[]) {
  const list = tables.filter((t) => Number.isInteger(t) && t > 0);
  if (!list.length) return false;
  return !!(await env.DB!.prepare(`SELECT 1 FROM table_orders WHERE restaurant_id=? AND status='open' AND table_number IN (${list.map(() => '?').join(',')}) LIMIT 1`).bind(restaurantId, ...list).first());
}

/*
 * Money of the hall bills for a period (closed, not voided), split the way the owner reads it:
 *   by source — online_booking (a bill tied to a booking) / walk_in (Offline kassa);
 *   by payment — cash (Naqd) / card (Karta) / transfer (O‘tkazma) / online (Payme, Click).
 * Owner analytics and the 23:30 report only (never staff screens).
 */
export async function hallMoney(restaurantId: string, fromIso: string, toIso?: string) {
  const rows = (await env.DB!.prepare(`SELECT id,booking_id,items,total,payment FROM table_orders WHERE restaurant_id=? AND status='closed' AND closed_at>=?${toIso ? ' AND closed_at<?' : ''}`).bind(...(toIso ? [restaurantId, fromIso, toIso] : [restaurantId, fromIso])).all<any>()).results;
  const meta = await metaOf(rows.filter((r) => r.booking_id).map((r) => r.id));
  // total = sales on the hall bills; collected = money taken at the desk (a booking's deposit is already counted
  // with the deposits, so it is not in collected or in the payment split).
  const out = { total: 0, collected: 0, bookingCollected: 0, count: 0, walkIn: 0, walkInCount: 0, booking: 0, pay: { cash: 0, card: 0, transfer: 0, online: 0 }, items: [] as { id: string; name: string; quantity: number; price: number }[] };
  for (const r of rows) {
    const t = Number(r.total) || 0,
      settle = r.booking_id ? meta[r.id]?.settle : null,
      got = settle ? Number(settle.received ?? settle.due) || 0 : t;
    out.total += t;
    out.collected += got;
    out.count++;
    if (r.booking_id) {
      out.booking += t;
      out.bookingCollected += got;
    } else {
      out.walkIn += t;
      out.walkInCount++;
    }
    const p = r.payment === 'cash' || r.payment === 'card' || r.payment === 'transfer' ? r.payment : 'online';
    out.pay[p as keyof typeof out.pay] += got;
    for (const i of orderItems(r)) if (i.menuId !== MANUAL_ID) out.items.push({ id: i.menuId, name: i.name, quantity: i.qty, price: i.price });
  }
  return out;
}
