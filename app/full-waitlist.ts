import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { telegram, html, site } from './telegram';
import { chatLang } from './bot-i18n';

/*
 * "Stol bo'shasa xabar ber" — a waitlist for a full house. When every table is taken for the time a guest
 * picked, they join the queue for that restaurant, date and time (their Telegram chat is kept with it). When a
 * booking there is cancelled (by the guest, the restaurant, the 1-hour reminder or an unpaid prepayment), the
 * first guest waiting whose time overlaps the freed booking and whose party fits the freed table gets a bot
 * message with a direct booking link. Each guest is notified once; nothing is held — the first to book gets it.
 * Stored in app_settings ('fullwait:<restaurantId>:<date>'), no migration. (The older waitlist in
 * app/waitlist.ts is for one table that is occupied right now; this one is for a date and time.)
 */
export interface FullEntry {
  id: string;
  userId: string;
  chat: string;
  slot: string;
  end: string;
  guests: number;
  at: string;
  status: 'waiting' | 'notified' | 'left';
  notifiedAt?: string;
}
export const MAX_QUEUE = 100;
const key = (rid: string, date: string) => `fullwait:${rid}:${date}`;
const mins = (s: string) => Number(String(s).slice(0, 2)) * 60 + Number(String(s).slice(3, 5));
const overlap = (a1: string, a2: string, b1: string, b2: string) => mins(a1) < mins(b2 || '24:00') && mins(b1) < mins(a2 || '24:00');

async function read(rid: string, date: string): Promise<FullEntry[]> {
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key(rid, date)).first<{ value: string }>();
  try {
    const list = JSON.parse(row?.value || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
const write = (rid: string, date: string, list: FullEntry[]) =>
  env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'waitlist') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key(rid, date), JSON.stringify(list), new Date().toISOString()).run();

/** Joins (or updates) the guest's place in the queue; returns their position among those waiting. */
export async function joinFull(restaurantId: string, userId: string, date: string, slot: string, end: string, guests: number) {
  const acc = await env.DB!.prepare('SELECT telegram_chat_id FROM accounts WHERE id=?').bind(userId).first<{ telegram_chat_id: string | null }>();
  const chat = String(acc?.telegram_chat_id || '');
  if (!chat) throw new ApiError(409, 'Xabar Telegram orqali keladi — avval Telegram’ni ulang.');
  const list = (await read(restaurantId, date)).filter((e) => e.status !== 'left');
  const mine = list.find((e) => e.userId === userId && e.status === 'waiting');
  if (mine) Object.assign(mine, { slot, end, guests, chat });
  else {
    if (list.filter((e) => e.status === 'waiting').length >= MAX_QUEUE) throw new ApiError(409, 'Navbat to‘lgan. Boshqa vaqtni tanlang.');
    list.push({ id: crypto.randomUUID(), userId, chat, slot, end, guests, at: new Date().toISOString(), status: 'waiting' });
  }
  await write(restaurantId, date, list);
  const waiting = list.filter((e) => e.status === 'waiting');
  return { position: waiting.findIndex((e) => e.userId === userId) + 1, slot, end };
}
export async function leaveFull(restaurantId: string, userId: string, date: string) {
  const list = await read(restaurantId, date);
  await write(restaurantId, date, list.map((e) => (e.userId === userId && e.status === 'waiting' ? { ...e, status: 'left' as const } : e)));
}
export async function myPlace(restaurantId: string, userId: string, date: string) {
  const waiting = (await read(restaurantId, date)).filter((e) => e.status === 'waiting');
  const i = waiting.findIndex((e) => e.userId === userId);
  return i < 0 ? null : { position: i + 1, slot: waiting[i].slot, end: waiting[i].end };
}

const TEXT = {
  uz: (r: string, t: string) => `🔔 <b>${r}</b> restoranida <b>${t}</b> ga stol bo‘shadi! Tezda band qiling.`,
  ru: (r: string, t: string) => `🔔 В ресторане <b>${r}</b> освободился стол на <b>${t}</b>! Скорее бронируйте.`,
  en: (r: string, t: string) => `🔔 A table at <b>${r}</b> for <b>${t}</b> just opened up! Book it quickly.`,
};
const BTN = { uz: '🪑 Band qilish', ru: '🪑 Забронировать', en: '🪑 Book now' };

/**
 * A booking was cancelled: the first guest waiting for an overlapping time whose party fits the freed table
 * is notified (once). Returns the entry id or null. Never throws (the cancellation itself must not fail).
 */
export async function bookingFreed(bookingId: string) {
  try {
    const b = await env.DB!.prepare('SELECT b.restaurant_id,b.date,b.slot,b.end_slot,b.table_number,r.name,r.is_demo,(SELECT t.seats FROM restaurant_tables t WHERE t.restaurant_id=b.restaurant_id AND t.number=b.table_number) AS seats FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id WHERE b.id=?').bind(bookingId).first<any>();
    if (!b || b.is_demo || String(b.restaurant_id).startsWith('rf-demo-')) return null;
    const list = await read(b.restaurant_id, b.date);
    const seats = Number(b.seats) || 30;
    const next = list.filter((e) => e.status === 'waiting' && e.guests <= seats && overlap(e.slot, e.end, b.slot, b.end_slot)).sort((x, y) => x.at.localeCompare(y.at))[0];
    if (!next) return null;
    next.status = 'notified';
    next.notifiedAt = new Date().toISOString();
    await write(b.restaurant_id, b.date, list);
    const l = await chatLang(next.chat);
    const time = `${b.date} ${next.slot}`;
    await telegram('sendMessage', {
      chat_id: next.chat,
      text: TEXT[l](html(b.name), time),
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: BTN[l], url: `${site()}/#/restaurant/${encodeURIComponent(b.restaurant_id)}/booking` }]] },
    });
    return next.id;
  } catch {
    return null;
  }
}
