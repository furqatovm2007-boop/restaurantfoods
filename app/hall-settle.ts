import { env } from 'cloudflare:workers';
import { bookingMoney } from './booking-money';
import { metaOf } from './walkin';
import type { TableOrderRow } from './hall';

/*
 * The deposit (zaklad) on the hall bill. A booked guest already ordered dishes (cooked from the booking's own
 * kitchen ticket) and prepaid; what the waiter adds in the hall is a separate bill. What is left to take:
 *   due = pre-order total + hall bill − deposit paid   (never below zero)
 * While the bill is open it is computed from the booking; closing it stores the numbers with the bill
 * (app_settings tbmeta:<id>.settle), so receipts and revenue never change afterwards.
 */
export interface Settle {
  preorder: number;
  prepaid: number;
  due: number;
  items?: { name: string; quantity: number }[];
  /** Closed bills: the sum really taken at the desk. */
  received?: number;
}
export type BookingSide = { preorder: number; prepaid: number; items: { name: string; quantity: number }[] };

/** What the booking brings to the bill, or null when nothing was pre-ordered or prepaid. */
export async function bookingSide(bookingId: string | null | undefined): Promise<BookingSide | null> {
  if (!bookingId) return null;
  const b = await env.DB!.prepare('SELECT b.*,r.service_fee_percent FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id WHERE b.id=?').bind(bookingId).first<any>();
  if (!b) return null;
  const m = await bookingMoney(b);
  // Without a pre-order the asked deposit is not a bill of its own: only the ordered items count here.
  const preorder = m.items.length ? m.totals.total : 0;
  if (!preorder && !m.paid) return null;
  return { preorder, prepaid: m.paid, items: m.items.map((i) => ({ name: i.name, quantity: Number(i.quantity) || 1 })) };
}
export const settleOf = (side: BookingSide | null, billTotal: number): Settle | null => (side ? { ...side, due: Math.max(0, side.preorder + billTotal - side.prepaid) } : null);

/** A closed bill's stored numbers; an open one is computed now. */
export async function orderSettle(o: Pick<TableOrderRow, 'id' | 'booking_id' | 'status' | 'total'>): Promise<Settle | null> {
  if (!o.booking_id) return null;
  if (o.status !== 'open') return (await metaOf([o.id]))[o.id]?.settle || null;
  return settleOf(await bookingSide(o.booking_id), o.total);
}
