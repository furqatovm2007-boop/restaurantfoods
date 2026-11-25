import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { restaurantAccess } from './staff';
import { bookingRestriction, BOOKING_RESTRICTED } from './no-show';

/*
 * Who may create a booking (POST /api/bookings and /api/bookings/quick) — checked BEFORE anything is written:
 *  - a client: a real signed-in account (never a guest record) with a Telegram chat AND the phone Telegram
 *    itself vouched for (the contact the user shared from their own account, app/telegram.ts) —
 *    otherwise 401 TELEGRAM_AUTH_REQUIRED (no chat) or 428 TELEGRAM_PHONE (chat, but the phone not shared yet);
 *  - the restaurant's own staff (hostess / waiter / manager / owner) and the administrator: allowed without a
 *    client Telegram (an offline walk-in from their panel);
 *  - anti-spam: one Telegram account holds at most MAX_ACTIVE_BOOKINGS upcoming pending / confirmed bookings
 *    (counted over every account with that chat) — 429 ACTIVE_BOOKING_LIMIT.
 */
export const TELEGRAM_AUTH_REQUIRED = 'TELEGRAM_AUTH_REQUIRED';
export const ACTIVE_BOOKING_LIMIT = 'ACTIVE_BOOKING_LIMIT';
export const MAX_ACTIVE_BOOKINGS = 3;

export interface Booker {
  staff: boolean;
  chat: string | null;
  telegramPhone: string | null;
  name: string;
  contactPhone: string | null;
}

export async function requireBooker(u: { userId: string; role?: string } | null, restaurantId: string): Promise<Booker> {
  if (!u?.userId) throw new ApiError(401, TELEGRAM_AUTH_REQUIRED);
  if (u.role === 'admin') return { staff: true, chat: null, telegramPhone: null, name: '', contactPhone: null };
  try {
    await restaurantAccess(restaurantId, u as any, 'hostess');
    return { staff: true, chat: null, telegramPhone: null, name: '', contactPhone: null };
  } catch {}
  if (u.userId.startsWith('guest:')) throw new ApiError(401, TELEGRAM_AUTH_REQUIRED);
  const acc = await env.DB!.prepare('SELECT name,status,telegram_chat_id,telegram_phone,contact_phone,contact_phone_verified FROM accounts WHERE id=?').bind(u.userId).first<any>();
  if (!acc || acc.status === 'suspended' || !String(acc.telegram_chat_id || '').trim()) throw new ApiError(401, TELEGRAM_AUTH_REQUIRED);
  if (!/^\+\d{9,15}$/.test(String(acc.telegram_phone || ''))) throw new ApiError(428, 'TELEGRAM_PHONE');
  // 3 no-shows: no new bookings for 7 days (app/no-show.ts), checked by the account and by its Telegram.
  const until = await bookingRestriction(u.userId, String(acc.telegram_chat_id));
  if (until) throw new ApiError(403, `${BOOKING_RESTRICTED}:${until}`);
  const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const active = await env.DB!.prepare("SELECT COUNT(*) AS n FROM bookings b JOIN accounts a ON a.id=b.user_id WHERE (b.user_id=? OR a.telegram_chat_id=?) AND b.status IN ('pending','confirmed') AND b.date>=?").bind(u.userId, String(acc.telegram_chat_id), today).first<{ n: number }>();
  if ((active?.n || 0) >= MAX_ACTIVE_BOOKINGS) throw new ApiError(429, ACTIVE_BOOKING_LIMIT);
  return { staff: false, chat: String(acc.telegram_chat_id), telegramPhone: acc.telegram_phone, name: String(acc.name || ''), contactPhone: acc.contact_phone_verified ? acc.contact_phone : null };
}
