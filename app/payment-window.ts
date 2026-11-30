import { env } from 'cloudflare:workers';
import { bookingStartMs } from './booking-rules';

/*
 * ⏳ The booking payment window (deposit / prepayment / decoration payment).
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
 * The deadline (payment_expires_at) = MIN(created_at + 2 h, booking_time − 2 h), but never shorter than 15 minutes
 * from created_at: a booking made close to its time gets a strict 15-minute window, so an unpaid booking can never
 * hold a table up to the guest's arrival. It is computed from the booking itself (created_at, date, slot), so it
 * needs no stored column; the card-transfer state keeps it as `until` as before.
 *
 * Expiry runs on the 5-minute cron AND lazily before every availability read and booking (expireUnpaid), so an
 * expired hold never blocks the next guest between two cron ticks.
 *
 * Cancellation refund rule (the guest's own cancel, app/guest-policy.ts): ≥ 2 h before booking_time → the deposit is
 * refunded automatically (app/payment-gateway.ts refundPayment); < 2 h, or a no-show → no refund, the deposit stays
 * with the restaurant. The guest sees this before paying (public/mvp.js payStep, ui/tables.js depositDialog).
 */
export const PAY_WINDOW_MS = 2 * 3600000;
export const MIN_PAY_WINDOW_MS = 15 * 60000;
export const REFUND_CUTOFF_MS = 2 * 3600000;
export const UNPAID_STATES = ['pending', 'p2p_wait'] as const;

/** The payment deadline in ms. */
export function paymentDeadline(createdMs: number, startMs: number) {
  const capped = Math.min(createdMs + PAY_WINDOW_MS, startMs - REFUND_CUTOFF_MS);
  return Math.max(capped, createdMs + MIN_PAY_WINDOW_MS);
}
export const deadlineOf = (b: { created_at: string; date: string; slot: string }) => paymentDeadline(Date.parse(b.created_at), bookingStartMs(b.date, String(b.slot).slice(0, 5)));
/** ISO deadline for an unpaid booking, '' otherwise (shown as the countdown). */
export const paymentExpiresAt = (b: { status: string; deposit_status?: string | null; created_at: string; date: string; slot: string }) =>
  b.status === 'pending' && (UNPAID_STATES as readonly string[]).includes(String(b.deposit_status || '')) ? new Date(deadlineOf(b)).toISOString() : '';
/** May the guest's cancellation be refunded? (≥ 2 h before the start). */
export const refundable = (b: { date: string; slot: string }, now = Date.now()) => bookingStartMs(b.date, String(b.slot).slice(0, 5)) - now >= REFUND_CUTOFF_MS;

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
