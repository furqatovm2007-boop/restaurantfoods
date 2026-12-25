import { env } from 'cloudflare:workers';
import { bookingStartMs } from './booking-rules';

/*
 * The booking payment window (deposit / prepayment / decoration payment).
 *
 * Lifecycle (no new status values: ~40 queries treat status IN ('pending','confirmed') as "holds the table", so the
 * payment stage lives in deposit_status, which already exists):
 *   pending_payment   = status 'pending'  + deposit_status 'pending' (Click / Payme) or 'p2p_wait' (card transfer)
 *   receipt in review = status 'pending'  + deposit_status 'p2p_review'   (a person is checking — never expired)
 *   paid              = deposit_status 'paid' | 'p2p_paid'
 *   cancelled_unpaid  = status 'cancelled' + deposit_status 'expired'     (the deadline passed — table freed)
 *   refunded          = status 'cancelled' + deposit_status 'refunded'    (+ 'refund:<booking>' in app_settings)
 *   refund_due        = status 'cancelled' + deposit_status 'refund_due'  (refund owed, done by hand / retried)
 *
 * The deadline (payment_expires_at) = created_at + 20 minutes (the practical card-transfer window until Click
 * Business is on): the guest pays and taps "To‘lov qildim" within it, or the booking is cancelled and the table
 * freed. A submitted receipt ('p2p_review') is never expired by the timer — a person is checking it. It is
 * computed from the booking itself (created_at), so it needs no stored column; the card-transfer state keeps it
 * as `until` as before.
 *
 * Expiry runs on the 5-minute cron AND lazily before every availability read and booking (expireUnpaid), so an
 * expired hold never blocks the next guest between two cron ticks.
 *
 * Cancellation refund rule (the guest's own cancel, app/guest-policy.ts): ≥ 2 h before booking_time → the deposit is
 * refunded automatically (app/payment-gateway.ts refundPayment); < 2 h, or a no-show → no refund, the deposit stays
 * with the restaurant. The guest sees this before paying (public/mvp.js payStep, ui/tables.js depositDialog).
 */
export const PAY_WINDOW_MS = 20 * 60000;
export const MIN_PAY_WINDOW_MS = PAY_WINDOW_MS;
export const REFUND_CUTOFF_MS = 2 * 3600000;
export const UNPAID_STATES = ['pending', 'p2p_wait'] as const;

/** The payment deadline in ms. */
export function paymentDeadline(createdMs: number, _startMs?: number) {
  return createdMs + PAY_WINDOW_MS;
}
export const deadlineOf = (b: { created_at: string; date: string; slot: string }) => paymentDeadline(Date.parse(b.created_at), bookingStartMs(b.date, String(b.slot).slice(0, 5)));
/** ISO deadline for an unpaid booking, '' otherwise (shown as the countdown). */
export const paymentExpiresAt = (b: { status: string; deposit_status?: string | null; created_at: string; date: string; slot: string }) =>
  b.status === 'pending' && (UNPAID_STATES as readonly string[]).includes(String(b.deposit_status || '')) ? new Date(deadlineOf(b)).toISOString() : '';
/**
 * The prepaid deposit (zaklad) is not refunded when the guest cancels or does not come: it stays with the
 * restaurant. Set DEPOSIT_REFUNDABLE = true to bring back "refunded when cancelled ≥ 2 h before".
 */
export const DEPOSIT_REFUNDABLE = false;
/** May the guest's cancellation be refunded? */
export const refundable = (b: { date: string; slot: string }, now = Date.now()) => DEPOSIT_REFUNDABLE && bookingStartMs(b.date, String(b.slot).slice(0, 5)) - now >= REFUND_CUTOFF_MS;

/**
 * Cancels every unpaid booking whose deadline has passed (both payment ways), frees its table and tells the guest.
 * Safe to call often (cron + before availability reads); returns how many were cancelled.
 */
export async function expireUnpaid(now = Date.now()) {
  const [{ sweepP2P }, { sweepDeposits }] = await Promise.all([import('./p2p'), import('./deposits')]);
  const a = await sweepP2P(now).catch(() => ({ released: 0 }));
  const b = await sweepDeposits(now).catch(() => 0);
  return (a.released || 0) + (Number(b) || 0);
}

/** Lazy expiry: at most once every 20 s per isolate, so busy availability reads stay cheap. */
let lastLazy = 0;
export async function expireUnpaidSoon(now = Date.now()) {
  if (now - lastLazy < 20000) return 0;
  lastLazy = now;
  return expireUnpaid(now).catch(() => 0);
}

/** The refund record next to the booking ('refund:<booking>'): when, how, provider reference. */
export async function saveRefund(bookingId: string, value: { at: string; provider: string; reference?: string; amount?: number; manual?: boolean }) {
  await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'refund') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind('refund:' + bookingId, JSON.stringify(value), new Date().toISOString()).run();
}
