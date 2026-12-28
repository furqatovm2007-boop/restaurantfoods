import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, body, throttle } from '../../../http';
import { parsePass, parseReceiptNumber, receiptNumber } from '../../../booking-pass';
import { bookingMoney } from '../../../booking-money';
import { restaurantAccess } from '../../../staff';
import { sendGuestArrived } from '../../../telegram-menu';
import { afterResponse } from '../../../../lib/after-response';
import { planState } from '../../../plans';
import { guestDossier, trackSeats } from '../../../growth';
export const dynamic = 'force-dynamic';

const tashkentToday = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);

/*
 * Door check-in by QR pass. Staff scan the guest's pass: without `confirm` the booking is shown;
 * with `confirm` it is marked arrived (checked_in_at) and the table becomes "occupied" on the live
 * map (a staff mark, so the camera does not override it for 20 minutes).
 */
export async function POST(request: Request) {
  try {
    const b = await body(request);
    const u = await identity();
    if (!u) throw new ApiError(401, 'Avval kiring.');
    await throttle('checkin:' + u.userId, 120);
    // The QR's pass code, or the readable booking code (RF-YYMMDD-XXXXXX) the guest reads out from the message.
    const code = parsePass(b.code),
      number = code ? null : parseReceiptNumber(b.code);
    if (!code && !number) throw new ApiError(400, 'Kod noto‘g‘ri. Bron kodini (RF-261228-1E9A9B) yoki QR ostidagi 16 belgili kodni kiriting.');
    const found = await env.DB!.prepare("SELECT b.*,r.name AS restaurant_name,r.owner_id,r.service_fee_percent,a.name AS customer_name,a.no_show_count FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id LEFT JOIN accounts a ON a.id=b.user_id WHERE " + (code ? 'b.pass_code=?' : "b.date=? AND substr(b.id,1,6)=? ORDER BY b.status IN ('pending','confirmed') DESC,b.created_at,b.id LIMIT 10")).bind(...(code ? [code] : [number!.date, number!.id])).all<any>();
    // Owner, admin or any staff member of this restaurant (hostess included); another restaurant's booking stays unknown.
    let row: any = null,
      access: Awaited<ReturnType<typeof restaurantAccess>> | null = null;
    for (const x of found.results) {
      access = await restaurantAccess(x.restaurant_id, u, 'hostess').catch(() => null);
      if (access) {
        row = x;
        break;
      }
    }
    if (!row || !access) throw new ApiError(404, 'Bu restoranda bunday bron yo‘q.');
    const warnings: string[] = [];
    if (!['pending', 'confirmed'].includes(row.status)) warnings.push('Bron faol emas: ' + row.status);
    if (row.date !== tashkentToday()) warnings.push('Bron sanasi bugun emas: ' + row.date);
    if (row.checked_in_at) warnings.push('Mijoz allaqachon kelgan deb belgilangan.');
    // Paid / remaining at the door (card transfer approved or Click / Payme), and an unpaid hold is said aloud.
    const money = await bookingMoney(row);
    if (['p2p_wait', 'p2p_review', 'pending'].includes(String(row.deposit_status)) && row.status === 'pending') warnings.push(row.deposit_status === 'p2p_review' ? 'To‘lov cheki hali tasdiqlanmagan.' : 'Oldindan to‘lov hali qilinmagan.');
    const view = { id: row.id, restaurantId: row.restaurant_id, receiptNo: receiptNumber(row), total: money.total, paid: money.paid, remaining: money.remaining, depositStatus: row.deposit_status || null, restaurant: row.restaurant_name, date: row.date, slot: row.slot, endSlot: row.end_slot, table: row.table_number, guests: row.guests, status: row.status, customer: String(row.customer_name || '').split(' ')[0], noShowCount: row.no_show_count || 0, checkedInAt: row.checked_in_at, mergedTable: row.merged_table, warnings, guest: planState(access.r).features.vipGuests && row.user_id ? await guestDossier(row.restaurant_id, row.user_id) : null };
    if (b.confirm !== true) return json({ booking: view });
    if (!['pending', 'confirmed'].includes(row.status)) throw new ApiError(409, 'Bron faol emas.');
    const now = new Date().toISOString();
    // The first confirmation only: a second scan or a double tap does not message the guest again.
    const first = await env.DB!.prepare('UPDATE bookings SET checked_in_at=? WHERE id=? AND checked_in_at IS NULL').bind(now, row.id).run();
    await env.DB!.batch([
      env.DB!.prepare("UPDATE bookings SET checked_in_at=COALESCE(checked_in_at,?),status='confirmed' WHERE id=?").bind(now, row.id),
      env.DB!.prepare("INSERT INTO table_live_status (restaurant_id,table_number,status,source,confidence,updated_at,since) VALUES (?,?,'occupied','manual',1,?,?) ON CONFLICT(restaurant_id,table_number) DO UPDATE SET since=CASE WHEN table_live_status.status='occupied' THEN COALESCE(table_live_status.since,excluded.since) ELSE excluded.since END,status='occupied',source='manual',confidence=1,updated_at=excluded.updated_at").bind(row.restaurant_id, row.table_number, now, now),
    ]);
    await trackSeats(row.restaurant_id, [row.table_number]);
    if (first.meta.changes) afterResponse(async () => (await sendGuestArrived(row.id)) === 'failed' && console.error(JSON.stringify({ event: 'arrival_message_failed', booking: row.id })));
    return json({ ok: true, booking: { ...view, status: 'confirmed', checkedInAt: row.checked_in_at || now } });
  } catch (e) {
    return failure(e);
  }
}
