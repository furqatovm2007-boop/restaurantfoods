import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, body, text, throttle, sameOrigin } from '../../../http';
import { sendBookingPass } from '../../../telegram-menu';
export const dynamic = 'force-dynamic';

/*
 * "Telegram’ga yuborish" for a booking's QR pass (the success screen's retry). Strict: the signed-in owner of the
 * booking only; 409 TELEGRAM_NOT_LINKED when no Telegram chat belongs to it, 502 DELIVERY_FAILED when the Bot API
 * did not accept the message; { ok: true, delivered: true } only after Telegram really took it.
 */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const u = await identity();
    if (!u) throw new ApiError(401, 'TELEGRAM_AUTH_REQUIRED');
    await throttle('send-pass:' + u.userId, 10);
    const b = await body(request);
    const id = text(b.id);
    const own = await env.DB!.prepare("SELECT id FROM bookings WHERE id=? AND user_id=? AND status IN ('pending','confirmed')").bind(id, u.userId).first();
    if (!own) throw new ApiError(404, 'Faol bron topilmadi.');
    const r = await sendBookingPass(id);
    if (r === 'not_linked') throw new ApiError(409, 'TELEGRAM_NOT_LINKED');
    if (r !== 'sent') throw new ApiError(502, 'DELIVERY_FAILED');
    return json({ ok: true, delivered: true });
  } catch (e) {
    return failure(e);
  }
}
