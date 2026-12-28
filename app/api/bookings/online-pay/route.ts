import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, sameOrigin, text, throttle } from '../../../http';
import { p2pState, totalOf, minDepositOf } from '../../../p2p';
import { openDeposit, depositProviders, paymentLinks, type Provider } from '../../../deposits';
import { ownPay } from '../../../restaurant-pay';
import { deadlineOf } from '../../../payment-window';
export const dynamic = 'force-dynamic';

const ONLINE_SOON = 'Bu to‘lov usuli tez orada ishga tushadi. Hozircha karta orqali o‘tkazing.';
/*
 * POST /api/bookings/online-pay { id, provider: 'click' | 'payme', amount }: the guest's own booking waiting for
 * its prepayment (20-minute hold) gets a Click / Payme checkout link for the chosen sum (the minimum advance up
 * to the full bill). The money is recorded only by the provider's signed webhook (app/api/payments/*), which
 * confirms the booking (app/p2p.ts confirmOnline). Without the merchant keys the method answers "tez orada" (409);
 * the screen shows it as "Tez orada" until the keys are added (the restaurant's own
 * keys, app/restaurant-pay.ts, or the site's CLICK_* / PAYME_* Worker secrets).
 */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const u = await identity();
    if (!u) throw new ApiError(401, 'Avval kiring.');
    const b: any = await request.json().catch(() => ({}));
    const id = text(b.id, 8, 80),
      provider = b.provider as Provider;
    if (provider !== 'click' && provider !== 'payme') throw new ApiError(400, 'To‘lov turini tanlang.');
    await throttle('online-pay:' + u.userId, 20, 3600000);
    const row = await env.DB!.prepare('SELECT id,user_id,restaurant_id,status,deposit_status,created_at,date,slot FROM bookings WHERE id=?').bind(id).first<any>();
    if (!row || row.user_id !== u.userId || row.status !== 'pending' || row.deposit_status !== 'p2p_wait') throw new ApiError(404, 'To‘lov kutilayotgan bron topilmadi.');
    const own = await ownPay(row.restaurant_id);
    if (!depositProviders(own).includes(provider)) throw new ApiError(409, ONLINE_SOON);
    if (deadlineOf(row) <= Date.now()) throw new ApiError(409, 'To‘lov vaqti tugadi — bron bekor qilindi. Qaytadan bron qiling.');
    const s = await p2pState(id);
    if (!s) throw new ApiError(404, 'To‘lov kutilayotgan bron topilmadi.');
    const total = totalOf(s),
      min = minDepositOf(s),
      amount = b.amount === undefined ? min : Math.round(Number(b.amount));
    if (!Number.isFinite(amount) || amount < min || amount > total) throw new ApiError(400, 'Summa ruxsat etilgan oraliqda emas.');
    const depositId = await openDeposit(id, row.restaurant_id, amount, provider);
    if (!depositId) throw new ApiError(409, 'Avvalgi onlayn to‘lov hali yakunlanmagan. Uni tugating, boshqa usulda to‘lang yoki bronni bekor qilib, qaytadan bron qiling.');
    const back = new URL(request.url).origin + '/#/bookings?payment_return=1&booking_id=' + id;
    const url = paymentLinks(depositId, amount, back, own)[provider];
    if (!url) throw new ApiError(409, ONLINE_SOON);
    return json({ ok: true, url, amount, provider });
  } catch (e) {
    return failure(e);
  }
}
