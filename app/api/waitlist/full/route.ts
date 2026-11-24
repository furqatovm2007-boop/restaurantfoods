import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, body, text, integer, throttle } from '../../../http';
import { joinFull, leaveFull, myPlace } from '../../../full-waitlist';
export const dynamic = 'force-dynamic';

/*
 * "Stol bo'shasa xabar ber" (app/full-waitlist.ts): every table is taken for the chosen time.
 *  GET  ?restaurantId=&date=                       the signed-in guest's place for that day (or null)
 *  POST { restaurantId, date, slot, endSlot, guests }   join (or update the time); { action: 'leave', … } leaves
 * The bot writes when a booking for an overlapping time is cancelled, so a linked Telegram is needed.
 */
const day = (v: unknown) => {
  const d = text(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10)) throw new ApiError(400, 'Sana noto‘g‘ri.');
  return d;
};
const time = (v: unknown) => {
  const t = text(v);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new ApiError(400, 'Vaqt noto‘g‘ri.');
  return t;
};

export async function GET(request: Request) {
  try {
    const u = await identity();
    if (!u) return json({ place: null });
    const q = new URL(request.url).searchParams;
    return json({ place: await myPlace(text(q.get('restaurantId')), u.userId, day(q.get('date'))) });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    const b = await body(request);
    const u = await identity();
    if (!u) throw new ApiError(401, 'Navbatga yozilish uchun Telegram orqali kiring.');
    await throttle('fullwait:' + u.userId, 20);
    const restaurantId = text(b.restaurantId),
      date = day(b.date);
    const r = await env.DB!.prepare("SELECT id FROM restaurants WHERE id=? AND status='active'").bind(restaurantId).first();
    if (!r) throw new ApiError(404, 'Restoran topilmadi.');
    if (b.action === 'leave') {
      await leaveFull(restaurantId, u.userId, date);
      return json({ ok: true });
    }
    const slot = time(b.slot),
      end = b.endSlot ? time(b.endSlot) : '';
    const place = await joinFull(restaurantId, u.userId, date, slot, end, integer(b.guests ?? 2, 1, 30));
    return json({ ok: true, ...place }, 201);
  } catch (e) {
    return failure(e);
  }
}
