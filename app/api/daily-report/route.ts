import { env } from 'cloudflare:workers';
import { identity } from '../../access';
import { ApiError, json, failure, body, text, throttle, sameOrigin } from '../../http';
import { restaurantAccess } from '../../staff';
import { reportEnabled, setReportEnabled, sendDailyReport } from '../../daily-report';
export const dynamic = 'force-dynamic';

/*
 * "Kunlik Telegram hisoboti (23:30)" in the owner's Restoranim (app/daily-report.ts). The restaurant's owner (or the
 * platform admin) only — hostess, waiter, chef, manager, courier and client get 403. The report itself only ever goes
 * to the owner's own private Telegram chat (reportRecipient), whoever presses the test button.
 *  GET  ?restaurantId=            { enabled, linked }  (linked: the owner's Telegram chat is known)
 *  POST { restaurantId, action: 'toggle', enabled }   switch it on / off
 *  POST { restaurantId, action: 'test' }               today's report now — 409 TELEGRAM_NOT_LINKED,
 *                                                       502 DELIVERY_FAILED, { ok, delivered: true } only when sent
 */
async function owner(restaurantId: string) {
  const u = await identity();
  const { r, level } = await restaurantAccess(restaurantId, u, 'owner');
  // Belt and braces: the owner of this very restaurant, or the admin — never a staff level.
  if (level !== 'owner' || (u!.role !== 'admin' && r.owner_id !== u!.userId)) throw new ApiError(403, 'Kunlik hisobot faqat restoran egasi uchun.');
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
    if (res === 'not_private') throw new ApiError(409, 'TELEGRAM_NOT_PRIVATE');
    if (res === 'not_owner') throw new ApiError(409, 'OWNER_NOT_SET');
    if (res !== 'sent') throw new ApiError(502, 'DELIVERY_FAILED');
    return json({ ok: true, delivered: true });
  } catch (e) {
    return failure(e);
  }
}
