import { env } from 'cloudflare:workers';
import { ApiError, json, failure, body, text, integer, throttle, clientIp, sameOrigin } from '../../http';
import { telegram, html, restaurantChats } from '../../telegram';
export const dynamic = 'force-dynamic';

/*
 * 🔔 "Ofitsiant" / 🧾 "Hisob" from a table's QR menu (#/restaurant/<id>?table=<n>, public/mvp.js): no sign-in —
 * the guest is at the table. The request lands in service_requests (the same table as the booking-based calls,
 * booking_id '' for QR; kind 'waiter' | 'bill_cash' | 'bill_card'), rings on the staff's screens (/api/manage/feed,
 * public/alerts.js) and goes to the restaurant's Telegram chats. Anti-spam: the table must exist and be active;
 * the same request for the same table within 2 minutes is not repeated; at most 6 calls per network per 10
 * minutes and 20 per table per hour. The site adds a 2-minute cooldown per button on top.
 */
const KINDS: Record<string, { uz: string; icon: string }> = {
  waiter: { uz: 'ofitsiant chaqiryapti', icon: '🔔' },
  bill_cash: { uz: 'hisob so‘rayapti (Naqd)', icon: '💵' },
  bill_card: { uz: 'hisob so‘rayapti (Karta)', icon: '💳' },
};

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const b = await body(request);
    const restaurantId = text(b.restaurantId),
      table = integer(b.table, 1, 500),
      kind = text(b.type);
    if (!KINDS[kind]) throw new ApiError(400, 'Noma’lum so‘rov.');
    const t = await env.DB!.prepare("SELECT r.name FROM restaurant_tables t JOIN restaurants r ON r.id=t.restaurant_id WHERE t.restaurant_id=? AND t.number=? AND t.active=1 AND r.status='active'").bind(restaurantId, table).first<{ name: string }>();
    if (!t) throw new ApiError(404, 'Stol topilmadi.');
    await throttle('table-service-ip:' + clientIp(request), 6);
    await throttle(`table-service:${restaurantId}:${table}`, 20, 3600000);
    const recent = await env.DB!.prepare('SELECT id FROM service_requests WHERE restaurant_id=? AND table_number=? AND kind=? AND resolved_at IS NULL AND created_at>?').bind(restaurantId, table, kind, new Date(Date.now() - 120000).toISOString()).first<{ id: string }>();
    if (recent) return json({ ok: true, repeated: true, id: recent.id });
    const id = crypto.randomUUID();
    await env.DB!.prepare("INSERT INTO service_requests (id,restaurant_id,booking_id,table_number,kind,created_at) VALUES (?,?,'',?,?,?)").bind(id, restaurantId, table, kind, new Date().toISOString()).run();
    for (const chat_id of await restaurantChats(restaurantId).catch(() => [] as string[])) await telegram('sendMessage', { chat_id, parse_mode: 'HTML', text: `${KINDS[kind].icon} <b>Stol #${table} ${KINDS[kind].uz}</b>\n🏠 ${html(t.name)}` });
    return json({ ok: true, id }, 201);
  } catch (e) {
    return failure(e);
  }
}
