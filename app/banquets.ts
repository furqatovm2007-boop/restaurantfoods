import { env } from 'cloudflare:workers';
import { ApiError, text, integer } from './http';
import { intlPhone } from './phone-codes';

/*
 * "Katta davra / Banket" — inquiries for 10–200 guests. Kept per restaurant in app_settings ('banq:<restaurantId>',
 * newest first, at most MAX_KEPT; no migration). Status: 'new' → 'confirmed' (Tasdiqlandi) | 'cancelled'
 * (Bekor qilindi), set by the owner or a manager.
 */
export const OCCASIONS = ['birthday', 'friends', 'family', 'corporate'] as const;
export const OCCASION_UZ: Record<string, string> = { birthday: 'Tug‘ilgan kun', friends: 'Gap / Do‘stlar', family: 'Oilaviy tadbir', corporate: 'Korporativ' };
export const MAX_KEPT = 300;
export interface Banquet {
  id: string;
  date: string;
  time: string;
  guests: number;
  occasion: string;
  budget: number;
  comment: string;
  name: string;
  phone: string;
  userId: string | null;
  chat: string | null;
  status: 'new' | 'confirmed' | 'cancelled';
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
}
const key = (rid: string) => 'banq:' + rid;
export async function banquetsOf(restaurantId: string): Promise<Banquet[]> {
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key(restaurantId)).first<{ value: string }>();
  try {
    const list = JSON.parse(row?.value || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
export const saveBanquets = (restaurantId: string, list: Banquet[]) =>
  env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'banquet') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key(restaurantId), JSON.stringify(list.slice(0, MAX_KEPT)), new Date().toISOString()).run();

/** The guest's form: date today…+365 days, HH:MM, 10–200 guests, one of the occasions, budget 0–10 000 000 per person. */
export function cleanBanquet(b: any, today: string) {
  const date = text(b.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || Date.parse(date) - Date.parse(today) > 366 * 86400000) throw new ApiError(400, 'Sanani to‘g‘ri tanlang.');
  const time = text(b.time);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ApiError(400, 'Vaqtni to‘g‘ri tanlang.');
  const guests = integer(b.guests, 10, 200);
  const occasion = OCCASIONS.includes(b.occasion) ? b.occasion : (() => { throw new ApiError(400, 'Tadbir turini tanlang.'); })();
  const budget = b.budget === undefined || b.budget === null || b.budget === '' ? 0 : Number(b.budget);
  if (!Number.isSafeInteger(budget) || budget < 0 || budget > 10000000) throw new ApiError(400, 'Byudjet noto‘g‘ri.');
  const comment = typeof b.comment === 'string' ? b.comment.trim().replace(/\s+/g, ' ').slice(0, 500) : '';
  const name = text(b.name || 'Mijoz', 2, 60).replace(/\s+/g, ' ');
  const phone = intlPhone(typeof b.phone === 'string' ? b.phone.replace(/[\s()-]/g, '') : b.phone);
  return { date, time, guests, occasion, budget, comment, name, phone };
}
