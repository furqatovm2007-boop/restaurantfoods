import { env } from 'cloudflare:workers';
import { stockLeft } from '../../dish-stock';
import { identity } from '../../access';
import { ApiError, body, failure, integer, json, sameOrigin, text, throttle } from '../../http';
import { restaurantAccess } from '../../staff';
import { walkinTables, GRACE_MIN } from '../../hall-layout';
import { cancelOrder, closeOrder, orderById, orderItems, paymentOf, saveOrder, SERVICE_RATES, todaysBookings, totals, type TableOrderRow } from '../../hall';
import { bookingSide, orderSettle, settleOf, type Settle } from '../../hall-settle';
import { cleanNote, closeNow, metaOf, openWalkin, putMeta, recordClose, sourceOf, setWalkin, todaysReceipts, voidReceipt, walkinEnabled, type WalkinMeta } from '../../walkin';
export const dynamic = 'force-dynamic';

/*
 * Hall cash desk API (hostess and up): the tables with their status (Bo‘sh / Band / Bron qilingan), open bills
 * and today's bookings, the menu, and save / close / cancel of a table's bill. Cancelling a bill with dishes
 * needs a manager or the owner.
 * "+ Offline zakaz" (app/walkin.ts, public/walkin.js): walkin_open (Stolni ochish), walkin_now (Darhol yopish
 * va to‘lov / Tezkor summa, table 0 = Stolsiz), close with Naqd / Karta / O‘tkazma and an optional changed
 * amount, and void — the OWNER only, closed receipts, with a reason (admin_audit). Staff see open bills only;
 * today's closed receipts and their totals are returned to the owner alone (?receipts=1).
 */
const site = () => (env.SITE_URL?.trim() || 'https://restaurantfoods.online').replace(/\/$/, '');
const orderView = (o: TableOrderRow, m: WalkinMeta = {}, settle: Settle | null = m.settle || null) => ({
  // A booked guest: pre-order + this bill − deposit = due (null without a booking's money).
  settle,
  id: o.id,
  table: o.table_number,
  items: orderItems(o),
  servicePercent: o.service_percent,
  subtotal: o.subtotal,
  service: o.service,
  total: o.total,
  status: o.status,
  payment: o.payment,
  receiptNo: o.receipt_no,
  customer: o.booking_id || o.customer_name ? { name: o.customer_name, phone: o.customer_phone, bookingId: o.booking_id } : null,
  waiter: o.waiter_name,
  openedAt: o.opened_at,
  closedAt: o.closed_at,
  version: o.updated_at,
  notified: !!o.notified_at,
  receiptUrl: site() + '/#/chek/' + encodeURIComponent(o.id) + '/' + o.receipt_key,
  source: sourceOf(o),
  kds: !!m.kds,
  note: m.note || '',
  openedBy: m.createdByName || o.waiter_name,
  closedBy: m.closedByName || '',
  manual: m.manualTotal != null,
  adjust: m.adjust || null,
  voided: m.voided ? { at: m.voided.at, reason: m.voided.reason } : null,
});

async function staff(restaurantId: string, need: 'hostess' | 'waiter' | 'manager' = 'hostess') {
  const u = await identity();
  if (!u) throw new ApiError(401, 'Avval kiring.');
  const { r, level } = await restaurantAccess(restaurantId, u, need);
  return { u, r, level };
}

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    const restaurantId = text(q.get('restaurantId'));
    const { r, level } = await staff(restaurantId);
    const owner = level === 'owner';
    const [tables, open, menu, bookings, walkins, left, walkinOn] = await Promise.all([
      env.DB!.prepare('SELECT number,seats,floor,atmosphere FROM restaurant_tables WHERE restaurant_id=? AND active=1 ORDER BY floor,number').bind(restaurantId).all<any>(),
      env.DB!.prepare("SELECT * FROM table_orders WHERE restaurant_id=? AND status='open'").bind(restaurantId).all<TableOrderRow>(),
      env.DB!.prepare('SELECT id,name,price,category,image_url FROM menu WHERE restaurant_id=? AND available=1 ORDER BY category,name').bind(restaurantId).all<any>(),
      todaysBookings(restaurantId),
      walkinTables(restaurantId),
      stockLeft(restaurantId),
      walkinEnabled(restaurantId),
    ]);
    const orders = new Map(open.results.map((o) => [o.table_number, o]));
    // Today's closed receipts with their sums: the owner only (staff never see revenue).
    const receipts = owner && q.get('receipts') === '1' ? await todaysReceipts(restaurantId) : [];
    const meta = await metaOf([...open.results, ...receipts].map((o) => o.id));
    // The pre-order and the deposit of the bookings shown now (an open bill's booking, or the table's next one).
    const ids = new Set<string>(open.results.map((o) => o.booking_id).filter((x): x is string => !!x));
    for (const b of bookings.values()) if (b.startsIn <= 180) ids.add(b.id);
    const sides = new Map(await Promise.all([...ids].map(async (id) => [id, await bookingSide(id).catch(() => null)] as const)));
    return json({
      restaurant: { id: r.id, name: r.name, address: r.address || '', phone: r.phone || '', serviceFee: SERVICE_RATES.includes(Number(r.service_fee_percent)) ? Number(r.service_fee_percent) : 0 },
      canCancel: level === 'manager' || level === 'owner',
      canVoid: owner,
      // The owner's switch for "+ Offline zakaz" (off by default).
      walkinOn,
      level,
      receipts: owner ? receipts.map((o) => orderView(o, meta[o.id])) : null,
      graceMinutes: GRACE_MIN,
      tables: tables.results.map((t) => {
        const o = orders.get(t.number),
          b = bookings.get(t.number);
        // "Bron qilingan" when the booking is going on now or starts within 3 hours.
        const reserved = !o && b && b.startsIn <= 180;
        return {
          number: t.number,
          seats: t.seats,
          floor: t.floor,
          vip: /vip/i.test(t.atmosphere || ''),
          walkin: walkins.has(t.number),
          status: o ? 'busy' : reserved ? 'reserved' : 'free',
          order: o ? orderView(o, meta[o.id], settleOf(sides.get(o.booking_id || '') || null, o.total)) : null,
          booking: b ? { id: b.id, name: b.name, phone: b.phone, slot: b.slot, endSlot: b.endSlot, guests: b.guests, telegram: b.telegram, status: b.status, soon: b.startsIn <= 180, checkedIn: b.checkedIn, startsIn: b.startsIn, callStatus: b.callStatus, money: sides.get(b.id) || null } : null,
        };
      }),
      // `left`: portions left of the dishes the owner entered a number for (app/dish-stock.ts).
      menu: menu.results.map((m) => (m.id in left ? { ...m, left: left[m.id] } : m)),
    });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const b = await body(request),
      restaurantId = text(b.restaurantId),
      action = text(b.action);
    const { u, level } = await staff(restaurantId);
    await throttle('hall:' + u.userId, 900);
    const who = { id: u.userId, name: u.displayName || u.email || '' };
    const percent = Number(b.servicePercent ?? 0);
    if (action === 'walkin_switch') {
      if (level !== 'owner') throw new ApiError(403, 'Bu sozlamani faqat restoran egasi o‘zgartiradi.');
      await setWalkin(restaurantId, b.enabled === true, u.userId);
      return json({ ok: true, walkinOn: b.enabled === true });
    }
    if (action === 'save') {
      const order = await saveOrder(restaurantId, integer(b.table, 1, 999), who, b.items, percent, typeof b.version === 'string' ? b.version : null);
      return json({ order: orderView(order, (await metaOf([order.id]))[order.id], await orderSettle(order)) });
    }
    if (action === 'walkin_open') {
      const order = await openWalkin(restaurantId, integer(b.table, 1, 999), who, b.items, percent, b.kds !== false, cleanNote(b.note));
      return json({ order: orderView(order, (await metaOf([order.id]))[order.id], await orderSettle(order)) });
    }
    if (action === 'walkin_now') {
      const order = await closeNow(restaurantId, { table: integer(b.table ?? 0, 0, 999), staff: who, items: b.items, manualTotal: b.manualTotal, percent, payment: paymentOf(b.payment), note: cleanNote(b.note), kds: b.kds !== false });
      return json({ order: orderView(order, (await metaOf([order.id]))[order.id]) });
    }
    const order = typeof b.orderId === 'string' ? await orderById(b.orderId) : null;
    if (!order || order.restaurant_id !== restaurantId) throw new ApiError(404, 'Hisob topilmadi.');
    if (action === 'close') {
      if (typeof b.version === 'string' && b.version !== order.updated_at) throw new ApiError(409, 'Zakaz o‘zgargan. Stolni qayta oching va tekshiring.');
      const computed = totals(orderItems(order), order.service_percent).total;
      const settle = settleOf(await bookingSide(order.booking_id), computed);
      let finalTotal: number | null, received: number | null = null;
      if (settle) {
        // A booked guest: the desk takes what is left after the deposit (0 when it covers everything); a changed
        // amount moves the hall bill by the same difference.
        received = b.received != null && b.received !== '' ? integer(b.received, 0, 100_000_000) : settle.due;
        finalTotal = received !== settle.due ? Math.max(1, computed + received - settle.due) : null;
      } else finalTotal = b.finalTotal != null && b.finalTotal !== '' ? integer(b.finalTotal, 1, 100_000_000) : null;
      const closed = await closeOrder(order, paymentOf(b.payment), finalTotal);
      if (settle && received != null) await putMeta(closed.id, { settle: { preorder: settle.preorder, prepaid: settle.prepaid, due: settle.due, received } }, who.id);
      await recordClose(closed, who, computed);
      return json({ order: orderView(closed, (await metaOf([closed.id]))[closed.id]) });
    }
    if (action === 'void') {
      // Only the owner voids / refunds a closed receipt; staff cannot edit or delete closed receipts at all.
      if (level !== 'owner') throw new ApiError(403, 'Yopilgan chekni faqat restoran egasi bekor qiladi.');
      const voided = await voidReceipt(order, who, cleanNote(b.reason));
      return json({ order: orderView(voided, (await metaOf([voided.id]))[voided.id]) });
    }
    if (action === 'cancel') {
      if (order.status !== 'open') throw new ApiError(409, 'Yopilgan chekni o‘zgartirib bo‘lmaydi.');
      if (orderItems(order).length && level !== 'manager' && level !== 'owner') throw new ApiError(403, 'Taomli hisobni faqat menejer yoki restoran egasi bekor qiladi.');
      await cancelOrder(order);
      return json({ ok: true });
    }
    throw new ApiError(400, 'Noma’lum amal.');
  } catch (e) {
    return failure(e);
  }
}
