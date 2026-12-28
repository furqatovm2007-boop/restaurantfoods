import { env } from 'cloudflare:workers';
import { notifyBooking, notifyCustomer } from './telegram';
import { isPosId, saleById, completeSale, cancelSale, type PosSaleRow } from './pos';
import { paymentDeadline } from './payment-window';
import { bookingStartMs } from './booking-rules';
import { bookingFreed } from './full-waitlist';

/*
 * Booking deposits paid through Click or Payme. A deposit holds the table until the booking's payment deadline
 * (app/payment-window.ts: MIN(created + 2 h, start − 2 h), at least 15 min; HOLD_MS only for POS sales);
 * unpaid ones are released by sweepDeposits() — the cron and every availability read — as 'expired'. Payment state only changes from the
 * provider callbacks (app/api/payments/*), never from the browser.
 */
export const HOLD_MS = 30 * 60000;
/**
 * The least a guest prepays (zaklad), by the bill: up to 300 000 → 50 000; up to 1 000 000 → 100 000; under 4 000 000 →
 * 200 000; from 4 000 000 → 300 000, then +100 000 for every further 2 000 000. The booking wizard also caps it at the
 * bill itself and raises it to the restaurant's own deposit (app/api/bookings/quick). public/mvp.js has the same steps.
 */
export const DEPOSIT_MIN = 50000,
  DEPOSIT_MAX = 600000;
export function minAdvance(bill: number) {
  const total = Number(bill) || 0;
  if (total <= 300000) return DEPOSIT_MIN;
  if (total <= 1000000) return 100000;
  return 200000 + 100000 * Math.max(0, Math.floor(total / 2000000) - 1);
}
/** The older one-sum online deposit (POST /api/bookings): the same least sum, or a restaurant / peak deposit up to 600 000. */
export const bookingDeposit = (preorderTotal: number, base = 0) => Math.max(minAdvance(preorderTotal), Math.min(DEPOSIT_MAX, Number(base) || 0));
export type Provider = 'click' | 'payme';
export const ONLINE_PAYMENT_MISSING = 'Bron uchun onlayn zaklad (Payme / Click) shart. Onlayn to‘lov hali ulanmagan — bron vaqtincha qabul qilinmaydi.';

type Own = { click: { serviceId: string; merchantId: string } | null; payme: { merchantId: string } | null } | null;
/**
 * `own`: the restaurant's own accounts (app/restaurant-pay.ts ownPay). With any of them only its own methods are
 * offered, so the money never goes to someone else; without them the site's keys count.
 */
export function depositProviders(own: Own = null): Provider[] {
  const list: Provider[] = [];
  if (own ? own.click : env.CLICK_SERVICE_ID?.trim() && env.CLICK_MERCHANT_ID?.trim() && env.CLICK_SECRET_KEY?.trim()) list.push('click');
  if (own ? own.payme : env.PAYME_MERCHANT_ID?.trim() && env.PAYME_KEY?.trim()) list.push('payme');
  return list;
}

export function paymentLinks(depositId: string, amount: number, returnUrl: string, own: Own = null) {
  const links: Partial<Record<Provider, string>> = {};
  const providers = depositProviders(own);
  if (providers.includes('click'))
    links.click =
      'https://my.click.uz/services/pay?' +
      new URLSearchParams({ service_id: own?.click?.serviceId || env.CLICK_SERVICE_ID!.trim(), merchant_id: own?.click?.merchantId || env.CLICK_MERCHANT_ID!.trim(), amount: String(amount), transaction_param: depositId, return_url: returnUrl });
  if (providers.includes('payme')) links.payme = 'https://checkout.paycom.uz/' + btoa(`m=${own?.payme?.merchantId || env.PAYME_MERCHANT_ID!.trim()};ac.deposit_id=${depositId};a=${amount * 100};c=${returnUrl}`);
  return links;
}

export async function createDeposit(bookingId: string, restaurantId: string, amount: number) {
  const id = crypto.randomUUID();
  await env.DB!.prepare('INSERT INTO deposits (id,booking_id,restaurant_id,amount,created_at) VALUES (?,?,?,?,?)').bind(id, bookingId, restaurantId, amount, new Date().toISOString()).run();
  return id;
}

/**
 * The Click / Payme attempt of a wizard booking. A booking has one deposits row (unique index), so a second try —
 * another sum, the other provider, a declined card — reuses it. Null when it cannot be reused now: it is already
 * paid, or a Payme transaction is running (its sum must not change) or was used on this row (Payme keeps it).
 */
export async function openDeposit(bookingId: string, restaurantId: string, amount: number, provider: Provider): Promise<string | null> {
  const read = () => env.DB!.prepare('SELECT id,amount,state,payme_transaction,payme_state FROM deposits WHERE booking_id=?').bind(bookingId).first<{ id: string; amount: number; state: string; payme_transaction: string | null; payme_state: number | null }>();
  const old = await read();
  if (!old) return createDeposit(bookingId, restaurantId, amount).catch(async () => (await read())?.id ?? null);
  if (old.payme_state === 1 && old.state === 'pending') return provider === 'payme' && old.amount === amount ? old.id : null;
  if (provider === 'payme' && old.payme_transaction) return null;
  const done = await env.DB!.prepare("UPDATE deposits SET amount=?,state='pending',click_trans_id=NULL,click_prepare_id=NULL,created_at=? WHERE id=? AND state IN ('pending','cancelled') AND COALESCE(payme_state,0)<>1").bind(amount, new Date().toISOString(), old.id).run();
  return done.meta.changes ? old.id : null;
}

export interface DepositRow {
  id: string;
  booking_id: string;
  restaurant_id: string;
  amount: number;
  state: string;
  provider: string | null;
  click_trans_id: string | null;
  click_prepare_id: number | null;
  payme_transaction: string | null;
  payme_state: number | null;
  payme_create_time: number | null;
  payme_perform_time: number | null;
  payme_cancel_time: number | null;
  payme_reason: number | null;
  created_at: string;
  booking_status: string;
  booking_date?: string | null;
  booking_slot?: string | null;
  booking_created?: string | null;
}

const SELECT = 'SELECT d.*,b.status AS booking_status,b.date AS booking_date,b.slot AS booking_slot,b.created_at AS booking_created FROM deposits d JOIN bookings b ON b.id=d.booking_id WHERE ';
// POS cash-desk sales ("pos_" ids, app/pos.ts) are paid through the same Payme / Click callbacks; they are
// shown to them in the deposit shape (a pending sale counts as an active "booking").
const asDeposit = (s: PosSaleRow | null): DepositRow | null =>
  s && {
    id: s.id,
    booking_id: '',
    restaurant_id: s.restaurant_id,
    amount: s.total,
    state: s.status,
    provider: s.provider,
    click_trans_id: s.click_trans_id,
    click_prepare_id: s.click_prepare_id,
    payme_transaction: s.payme_transaction,
    payme_state: s.payme_state,
    payme_create_time: s.payme_create_time,
    payme_perform_time: s.payme_perform_time,
    payme_cancel_time: s.payme_cancel_time,
    payme_reason: s.payme_reason,
    created_at: s.created_at,
    booking_status: s.status === 'pending' ? 'pending' : 'cancelled',
  };
export const depositById = async (id: string) => (isPosId(id) ? asDeposit(await saleById(id)) : env.DB!.prepare(SELECT + 'd.id=?').bind(id).first<DepositRow>());
export const depositByPayme = async (transaction: string) => (await env.DB!.prepare(SELECT + 'd.payme_transaction=?').bind(transaction).first<DepositRow>()) || asDeposit(await env.DB!.prepare('SELECT * FROM pos_sales WHERE payme_transaction=?').bind(transaction).first<PosSaleRow>());
/** Table and state column that hold this payment's provider fields. */
export const paymentTable = (id: string) => (isPosId(id) ? 'pos_sales' : 'deposits');
export const stateColumn = (id: string) => (isPosId(id) ? 'status' : 'state');

/** Unpaid and its booking still active. */
export const active = (d: DepositRow | null): d is DepositRow => !!d && d.state === 'pending' && ['pending', 'confirmed'].includes(d.booking_status);
/** A payment may start now: active and inside the hold window. */
/** The moment a deposit stops being payable: the booking's payment deadline (POS sales: HOLD_MS). */
export const depositDeadline = (d: DepositRow) =>
  d.booking_date && d.booking_slot ? paymentDeadline(Date.parse(d.booking_created || d.created_at), bookingStartMs(d.booking_date, String(d.booking_slot).slice(0, 5))) : Date.parse(d.created_at) + HOLD_MS;
export const payable = (d: DepositRow | null): d is DepositRow => active(d) && depositDeadline(d) > Date.now();

/** Marks the deposit paid once and sends the Telegram card. Returns false if it was not pending. */
export async function markPaid(id: string, provider: Provider) {
  if (isPosId(id)) return completeSale(id, provider);
  const done = await env.DB!.prepare("UPDATE deposits SET state='paid',provider=?,paid_at=? WHERE id=? AND state='pending'").bind(provider, new Date().toISOString(), id).run();
  if (!done.meta.changes) return false;
  const d = await depositById(id);
  // A 4-step-wizard booking (card-transfer state kept in app_settings): paid online = confirmed at once, the
  // deposit counted on the bill, the guest and the restaurant / administrator told (app/p2p.ts confirmOnline).
  // (If that step fails, the older path below still records the payment and tells the restaurant.)
  const online = d ? await import('./p2p').then((m) => m.confirmOnline(d.booking_id, Number(d.amount) || 0, provider)).catch(() => false) : false;
  if (online) return true;
  if (d) {
    await env.DB!.prepare("UPDATE bookings SET deposit_status='paid' WHERE id=?").bind(d.booking_id).run();
    await notifyBooking(d.booking_id);
    await notifyCustomer(d.booking_id, 'created');
  }
  return true;
}

/** Cancels an unpaid deposit and frees its table, or marks a paid one refunded. */
export async function cancelDeposit(id: string, refunded = false, expired = false) {
  if (isPosId(id)) return cancelSale(id, refunded);
  const from = refunded ? 'paid' : 'pending',
    to = refunded ? 'refunded' : expired ? 'expired' : 'cancelled';
  const done = await env.DB!.prepare('UPDATE deposits SET state=? WHERE id=? AND state=?').bind(to, id, from).run();
  if (!done.meta.changes) return false;
  // A declined online attempt of a wizard booking leaves the booking: the guest may retry or pay by card until the
  // deadline (its receipt may even be under review).
  const keep = refunded || expired ? '' : " AND COALESCE(deposit_status,'') NOT LIKE 'p2p%'";
  await env.DB!.prepare("UPDATE bookings SET deposit_status=?,status=CASE WHEN status IN ('pending','confirmed') THEN 'cancelled' ELSE status END WHERE id=(SELECT booking_id FROM deposits WHERE id=?)" + keep).bind(to, id).run();
  return true;
}

/** Releases tables held by deposits nobody paid. A Payme transaction in progress keeps its hold. */
export async function sweepDeposits(now = Date.now()) {
  // Pending deposits (oldest first) — each judged by its own booking's deadline.
  const rows = (
    await env.DB!.prepare(
      "SELECT d.id,d.booking_id,d.created_at,d.payme_state,d.payme_create_time,b.date,b.slot,b.created_at AS booking_created FROM deposits d JOIN bookings b ON b.id=d.booking_id WHERE d.state='pending' AND b.status='pending' AND COALESCE(b.deposit_status,'') NOT IN ('p2p_review','p2p_paid','paid') AND d.created_at<? ORDER BY d.created_at LIMIT 200",
    )
      .bind(new Date(now - 15 * 60000).toISOString())
      .all<any>()
  ).results;
  let n = 0;
  for (const r of rows) {
    if (paymentDeadline(Date.parse(r.booking_created || r.created_at), bookingStartMs(r.date, String(r.slot).slice(0, 5))) > now) continue;
    // A Payme transaction created in the last 30 minutes is still being paid: its hold stays a little longer.
    if (Number(r.payme_state) === 1 && Number(r.payme_create_time) > now - HOLD_MS) continue;
    if (await cancelDeposit(r.id, false, true)) {
      n++;
      await bookingFreed(r.booking_id).catch(() => null);
      await notifyCustomer(r.booking_id, 'expired').catch(() => false);
    }
  }
  return n;
}
