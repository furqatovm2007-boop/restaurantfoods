import { env } from 'cloudflare:workers';
import { receiptNumber, receiptTotals } from './booking-pass';

/*
 * One money picture of a booking, shared by the receipt (GET /api/bookings/receipt), the guest's Telegram
 * confirmation (app/telegram-menu.ts sendBookingConfirmed) and the staff check-in card:
 *   total     — Jami summa: the pre-ordered dishes + decorations after discounts and the service fee; when nothing
 *               was ordered and a deposit was asked, the deposit itself is the bill (it is counted towards it);
 *   paid      — To‘landi: the card transfer approved (app_settings p2p:<id> paid) or a paid Click / Payme deposit;
 *   remaining — Qoldiq (kassada): total − paid, never below zero.
 * bookingCode is the readable code printed on the receipt and in Telegram (RF-YYMMDD-XXXXXX, from the booking).
 */
export interface MoneyRow {
  id: string;
  date: string;
  preorder_items?: string | null;
  service_fee_percent?: number | null;
  discount_percent?: number | null;
  discount_amount?: number | null;
  discount_min_order?: number | null;
  gift_text?: string | null;
  deposit_status?: string | null;
}

/** Text only: emoji / pictographs in stored names (older bookings saved decorations with an icon prefix) are dropped. */
export const plainText = (v: unknown) => String(v ?? '').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D\u20E3]/gu, '').replace(/\s{2,}/g, ' ').trim();

export function itemsOf(raw: string | null | undefined): { id?: string; name: string; price: number; quantity: number; note?: string }[] {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.filter((i) => i && i.name).map((i) => ({ ...i, name: plainText(i.name) })) : [];
  } catch {
    return [];
  }
}

export async function bookingMoney(b: MoneyRow) {
  const [dep, p2p] = await Promise.all([
    env.DB!.prepare("SELECT amount,state FROM deposits WHERE booking_id=? ORDER BY CASE WHEN state='paid' THEN 0 ELSE 1 END,created_at DESC LIMIT 1").bind(b.id).first<{ amount: number; state: string }>(),
    env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind('p2p:' + b.id).first<{ value: string }>(),
  ]);
  let s: any = null;
  try {
    s = p2p ? JSON.parse(p2p.value) : null;
  } catch {}
  const items = itemsOf(b.preorder_items);
  const cardPaid = b.deposit_status === 'p2p_paid' ? Number(s?.paid ?? s?.deposit ?? s?.total ?? 0) || 0 : 0;
  const onlinePaid = dep?.state === 'paid' ? Number(dep.amount) || 0 : 0;
  const paid = Math.max(0, Math.round(cardPaid + onlinePaid));
  const totals = receiptTotals(items, Number(b.service_fee_percent) || 0, { percent: b.discount_percent || 0, amount: b.discount_amount || 0, minOrder: b.discount_min_order || 0, gift: b.gift_text || '' }, paid);
  const asked = s ? Number(s.total ?? s.amount) || 0 : Number(dep?.amount) || 0;
  const total = Math.max(totals.total, asked);
  // The upfront part still awaited (card transfer not approved yet).
  const prepayment = s ? Number(s.deposit ?? s.minDeposit ?? s.total) || 0 : Number(dep?.amount) || 0;
  return { totals, items, total, paid, remaining: Math.max(0, total - paid), prepayment, bookingCode: receiptNumber(b) };
}

/** "Osh × 2, Somsa × 3 · Sharlar" — the pre-order in one line (dishes, then decorations). */
export function itemsLine(items: { id?: string; name: string; quantity: number }[], max = 6) {
  const dishes = items.filter((i) => !String(i.id || '').startsWith('decor:')),
    decor = items.filter((i) => String(i.id || '').startsWith('decor:'));
  const fmt = (list: typeof items) => list.slice(0, max).map((i) => `${String(i.name).replace(/^\s*/, '')} × ${Number(i.quantity) || 1}`).join(', ') + (list.length > max ? ` +${list.length - max}` : '');
  return { dishes: dishes.length ? fmt(dishes) : '', decor: decor.length ? fmt(decor) : '' };
}
