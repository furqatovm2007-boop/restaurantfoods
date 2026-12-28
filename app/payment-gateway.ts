import { env } from 'cloudflare:workers';
import { clickAccount, paymeAccount } from './restaurant-pay';
import { paymentLinks, depositProviders, type Provider } from './deposits';

/*
 * One adapter for the online booking payments (Click / Payme), keys only from Worker secrets:
 *   CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY, CLICK_MERCHANT_USER_ID (reversal)
 *   PAYME_MERCHANT_ID, PAYME_KEY
 *  createPayment(depositId, amount, returnUrl)  → the provider checkout links (deposits.paymentLinks)
 *  handleWebhook                                → app/api/payments/click (Prepare / Complete, signed) and
 *                                                 app/api/payments/payme (JSON-RPC Merchant API, Basic auth) — the
 *                                                 only places a payment becomes "paid" (never the browser)
 *  refundPayment(deposit)                       → Click: Merchant API payment reversal
 *                                                 (DELETE /v2/merchant/payment/reversal/{service_id}/{payment_id});
 *                                                 Payme: receipts.cancel with the merchant key (the transaction id
 *                                                 is the receipt id). Card transfers (P2P) cannot be refunded by an
 *                                                 API: they are returned as 'manual' (an admin sends the money back).
 * The refund calls follow the providers' published APIs but were not run against live merchant accounts here:
 * test one small refund per provider after the keys are set. A failed / unconfigured refund never loses the
 * money silently: the booking is marked 'refund_due' and the administrator is told.
 */
export type RefundResult = { ok: true; provider: Provider; reference: string } | { ok: false; provider: Provider | 'p2p'; reason: 'not_configured' | 'manual' | 'provider_error' | 'no_transaction'; detail?: string };

export const createPayment = (depositId: string, amount: number, returnUrl: string) => ({ providers: depositProviders(), links: paymentLinks(depositId, amount, returnUrl) });

const sha1Hex = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');
const e = () => env as unknown as Record<string, string | undefined>;

export async function refundPayment(d: { provider?: string | null; click_trans_id?: string | null; payme_transaction?: string | null; amount?: number; restaurant_id?: string | null }): Promise<RefundResult> {
  const provider = d.provider === 'click' || d.provider === 'payme' ? (d.provider as Provider) : null;
  if (!provider) return { ok: false, provider: 'p2p', reason: 'manual' };
  try {
    if (provider === 'click') {
      const own = d.restaurant_id ? await clickAccount(d.restaurant_id) : null;
      const service = own ? own.serviceId : e().CLICK_SERVICE_ID?.trim(),
        user = own ? own.userId : e().CLICK_MERCHANT_USER_ID?.trim(),
        secret = own ? own.secret : e().CLICK_SECRET_KEY?.trim();
      if (!service || !user || !secret) return { ok: false, provider, reason: 'not_configured' };
      if (!d.click_trans_id) return { ok: false, provider, reason: 'no_transaction' };
      const ts = String(Math.floor(Date.now() / 1000));
      const res = await fetch(`https://api.click.uz/v2/merchant/payment/reversal/${encodeURIComponent(service)}/${encodeURIComponent(d.click_trans_id)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Auth: `${user}:${await sha1Hex(ts + secret)}:${ts}` },
        signal: AbortSignal.timeout(15000),
      });
      const body: any = await res.json().catch(() => ({}));
      if (res.ok && Number(body.error_code) === 0) return { ok: true, provider, reference: String(body.payment_id || d.click_trans_id) };
      return { ok: false, provider, reason: 'provider_error', detail: String(body.error_note || res.status) };
    }
    const mine = d.restaurant_id ? await paymeAccount(d.restaurant_id) : null;
    const merchant = mine ? mine.merchantId : e().PAYME_MERCHANT_ID?.trim(),
      key = mine ? mine.secret : e().PAYME_KEY?.trim();
    if (!merchant || !key) return { ok: false, provider, reason: 'not_configured' };
    if (!d.payme_transaction) return { ok: false, provider, reason: 'no_transaction' };
    const res = await fetch('https://checkout.paycom.uz/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth': `${merchant}:${key}` },
      body: JSON.stringify({ id: Date.now(), method: 'receipts.cancel', params: { id: d.payme_transaction } }),
      signal: AbortSignal.timeout(15000),
    });
    const body: any = await res.json().catch(() => ({}));
    if (res.ok && body.result && !body.error) return { ok: true, provider, reference: String(body.result?.receipt?._id || d.payme_transaction) };
    return { ok: false, provider, reason: 'provider_error', detail: String(body.error?.message?.ru || body.error?.message || res.status) };
  } catch (err) {
    return { ok: false, provider, reason: 'provider_error', detail: String((err as Error)?.message || err).slice(0, 200) };
  }
}
