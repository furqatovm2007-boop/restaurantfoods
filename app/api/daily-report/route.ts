import { env } from 'cloudflare:workers';
import { identity } from '../../access';
import { ApiError, json, failure, body, text, throttle, sameOrigin } from '../../http';
import { restaurantAccess } from '../../staff';
import { reportEnabled, setReportEnabled, sendDailyReport } from '../../daily-report';
export const dynamic = 'force-dynamic';

/*
 * "Kunlik Telegram hisoboti (23:30)" in the owner's Restoranim (app/daily-report.ts). Owner (or admin) only.
 *  GET  ?restaurantId=            { enabled, linked }  (linked: the owner's Telegram chat is known)
 *  POST { restaurantId, action: 'toggle', enabled }   switch it on / off
 *  POST { restaurantId, action: 'test' }               today's report now — 409 TELEGRAM_NOT_LINKED,
 *                                                       502 DELIVERY_FAILED, { ok, delivered: true } only when sent
 */
async function owner(restaurantId: string) {
  const u = await identity();
  const { r } = await restaurantAccess(restaurantId, u, 'owner');
  return { u: u!, r };
}
const linked = async (ownerId: string) => !!String((await env.DB!.prepare('SELECT telegram_chat_id FROM accounts WHERE id=?').bind(ownerId).first<{ telegram_chat_id: string | null }>())?.telegram_chat_id || '').trim();

export async function GET(request: Request) {
  try {
    const restaurantId = text(new URL(request.url).searchParams.get('restaurantId'));
    const { r } = await owner(restaurantId);
    return json({ enabled: await reportEnabled(restaurantId), linked: await linked(r.owner_id) });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const b = await body(request);
    const restaurantId = text(b.restaurantId);
    const { u } = await owner(restaurantId);
    if (b.action === 'toggle') {
      await setReportEnabled(restaurantId, b.enabled === true, u.userId);
      return json({ ok: true, enabled: b.enabled === true });
    }
    if (b.action !== 'test') throw new ApiError(400, 'Noma’lum amal.');
    await throttle('daily-report-test:' + restaurantId, 5);
    const res = await sendDailyReport(restaurantId);
    if (res === 'not_linked') throw new ApiError(409, 'TELEGRAM_NOT_LINKED');
    if (res !== 'sent') throw new ApiError(502, 'DELIVERY_FAILED');
    return json({ ok: true, delivered: true });
  } catch (e) {
    return failure(e);
  }
}
