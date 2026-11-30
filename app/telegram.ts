import { env } from 'cloudflare:workers';
import { issueOtp, recentOtps } from './otp-store';
import { createMagicLink, saveTelegramUsername } from './telegram-login';
import { planState } from './plans';
import { chatLang, type Lang } from './bot-i18n';
import { groupLine, parseGroup } from './table-group';

/*
 * Telegram bot.
 *  Restaurants: a restaurant links its chat once (/start CODE from the dashboard deep link); new
 *  bookings are sent there with Confirm / Cancel buttons that act on the booking after checking
 *  the chat still belongs to that restaurant.
 *  Customers: /start c_CODE (from the profile) links the customer's chat; the bot then asks for
 *  the phone via Telegram's own "share contact" button (accepted only for the sender's own number).
 *  The server immediately generates a one-time code and sends it here; the phone becomes verified
 *  only after that code is typed on the site (contact-verify). Linked customers also get later
 *  codes and booking updates here. Only the chat id and the phone are stored. /stop unlinks.
 */
const API = 'https://api.telegram.org/bot';

export const telegramConfigured = () => !!env.TELEGRAM_BOT_TOKEN?.trim();

export async function telegram(method: string, payload: unknown) {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  try {
    const res = await fetch(API + token + '/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
    const data = (await res.json()) as { ok: boolean; result?: unknown; description?: string };
    if (!data.ok) console.error(JSON.stringify({ event: 'telegram_failed', method, description: String(data.description || '').slice(0, 120) }));
    return data.ok ? data.result : null;
  } catch {
    console.error(JSON.stringify({ event: 'telegram_unreachable', method }));
    return null;
  }
}

export const html = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** +998901234567 → +998 90 123 45 67 */
export function prettyPhone(phone: string) {
  const m = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone;
}

const DEPOSIT_TEXT: Record<string, string> = {
  paid: 'To‘langan',
  pending: 'Kutilmoqda',
  not_required: 'Talab qilinmaydi',
  p2p_paid: 'To‘langan. Oldindan to‘lov markaziy hisobga qabul qilindi',
  p2p_wait: 'Markaziy kartaga o‘tkazma kutilmoqda',
  p2p_review: 'Chek tekshirilmoqda',
  refunded: 'Qaytarilgan',
  cancelled: 'Bekor qilingan',
};
const STATUS_TEXT: Record<string, string> = { confirmed: '✅ Tasdiqlandi', cancelled: '❌ Bekor qilindi', completed: '☑️ Yakunlandi' };

export interface BookingMessage {
  id: string;
  restaurant_name: string;
  phone: string;
  table_number: number;
  date: string;
  slot: string;
  end_slot: string;
  guests: number;
  deposit_status: string;
  deposit_provider?: string | null;
  status: string;
  preorder_items?: string | null;
  customer_name?: string | null;
  customer_chat?: string | null;
  customer_username?: string | null;
  p2p_state?: string | null;
  group_tables?: string | null;
}

/*
 * The guest for the restaurant: the typed (working) phone, and their Telegram account whenever it is known
 * (booked through Telegram, or took the booking with the t.me link) — tg://user?id and @username, so the
 * restaurant can write or Telegram-call them even when the SIM card is off.
 */
export function customerLines(b: Pick<BookingMessage, 'phone' | 'customer_name' | 'customer_chat' | 'customer_username'>) {
  const chat = b.customer_chat && /^\d{1,15}$/.test(b.customer_chat) ? b.customer_chat : '';
  const name = html(b.customer_name && !/^guest:/.test(b.customer_name) ? b.customer_name : chat ? 'Telegram' : 'Mijoz');
  return [
    chat ? `👤 <b>Mijoz:</b> <a href="tg://user?id=${chat}">${name}</a>${b.customer_username ? ' (@' + html(b.customer_username) + ')' : ''}` : `👤 <b>Mijoz:</b> ${name}`,
    `📞 <b>Telefon:</b> ${html(prettyPhone(b.phone))}`,
    chat ? `✈️ <b>Telegram:</b> <a href="tg://user?id=${chat}">profilni ochish</a>${b.customer_username ? ' · https://t.me/' + html(b.customer_username) : ''}` : '✈️ <b>Telegram:</b> hali ulanmagan',
  ];
}

export function bookingText(b: BookingMessage) {
  const provider = b.deposit_status === 'paid' && b.deposit_provider ? ` (${b.deposit_provider === 'payme' ? 'Payme' : 'Click'})` : '';
  const lines = [
    '📌 <b>Yangi Bron!</b>',
    `🏠 <b>Restoran:</b> ${html(b.restaurant_name)}`,
    ...customerLines(b),
    // Several tables in one reservation (app/table-group.ts): all of them on one line.
    groupLine(parseGroup(b.group_tables)) ? `<b>${html(groupLine(parseGroup(b.group_tables))!)}</b> · ${b.guests} kishi` : `🍽 <b>Stol:</b> ${b.table_number}-stol · ${b.guests} kishi`,
    `📅 <b>Sana:</b> ${html(b.date)}`,
    `🕒 <b>Vaqt:</b> ${html(b.slot)}${b.end_slot ? '–' + html(b.end_slot.slice(0, 5)) : ''}`,
    `💵 <b>Depozit:</b> ${DEPOSIT_TEXT[b.deposit_status] ?? html(b.deposit_status)}${provider}`,
  ];
  // A paid decoration ("Marry me"…) must be prepared before the guests arrive.
  let items: { id?: string; name?: string; price?: number; quantity?: number; note?: string }[] = [];
  try {
    items = JSON.parse(b.preorder_items || '[]');
  } catch {}
  for (const d of Array.isArray(items) ? items.filter((i) => String(i?.id).startsWith('decor:')) : []) lines.push(`🎀 <b>Dekoratsiya:</b> ${html(String(d.name || '').replace(/^🎀\s*/, ''))}${Number(d.quantity) > 1 ? ' × ' + Number(d.quantity) : ''} · ${(Number(d.price || 0) * Math.max(1, Number(d.quantity) || 1)).toLocaleString('ru-RU').replace(/[\s,]/g, ' ')} so‘m${d.note ? `\n   💬 ${html(String(d.note))}` : ''}`);
  // The guest's special note from the booking wizard (app_settings bnote:<id>).
  if ((b as any).booking_note) lines.push(`📝 <b>Izoh:</b> ${html(String((b as any).booking_note))}`);
  // Central-card prepayment: the 3-line balance (total / paid in advance / left to pay in the restaurant).
  if (b.p2p_state)
    try {
      const s = JSON.parse(b.p2p_state);
      if (Number(s.paid) > 0) {
        const total = Number(s.total ?? s.amount) || 0,
          paid = Number(s.paid) || 0,
          fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' UZS';
        lines.push(`🧾 Jami hisob: <b>${fmt(total)}</b>`, `✅ Oldindan to‘langan: <b>${fmt(paid)}</b>`, `💳 Restoranda qolgan to‘lov: <b>${fmt(Math.max(0, total - paid))}</b>`);
      }
    } catch {}
  if (STATUS_TEXT[b.status]) lines.push('', `<b>${STATUS_TEXT[b.status]}</b>`);
  return lines.join('\n');
}

export const bookingKeyboard = (id: string) => ({
  inline_keyboard: [[{ text: '✅ Tasdiqlash (Confirm)', callback_data: 'b:c:' + id }, { text: '❌ Joy band (Reject)', callback_data: 'b:x:' + id }]],
});

/** A booking confirmed at once (no prepayment): the restaurant can still cancel it. */
export const cancelKeyboard = (id: string) => ({ inline_keyboard: [[{ text: '❌ Bekor qilish (Cancel)', callback_data: 'b:x:' + id }]] });

async function loadBooking(id: string) {
  return env.DB!.prepare(
    "SELECT b.id,b.phone,b.table_number,b.date,b.slot,b.end_slot,b.guests,b.status,b.deposit_status,b.preorder_items,b.restaurant_id,r.name AS restaurant_name,r.telegram_chat_id,d.provider AS deposit_provider,a.name AS customer_name,COALESCE(NULLIF(a.telegram_chat_id,''),bc.value) AS customer_chat,u.value AS customer_username,ps.value AS p2p_state,gm.value AS group_tables,bn.value AS booking_note FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id LEFT JOIN app_settings bn ON bn.key='bnote:'||b.id LEFT JOIN app_settings ps ON ps.key='p2p:'||b.id LEFT JOIN app_settings gm ON gm.key='grpm:'||b.id LEFT JOIN deposits d ON d.booking_id=b.id LEFT JOIN accounts a ON a.id=b.user_id LEFT JOIN app_settings bc ON bc.key='bookchat:'||b.id LEFT JOIN app_settings u ON u.key='tguser:'||COALESCE(NULLIF(a.telegram_chat_id,''),bc.value) WHERE b.id=?",
  )
    .bind(id)
    .first<BookingMessage & { restaurant_id: string; telegram_chat_id: string | null }>();
}

/**
 * Where a restaurant's alerts go: its linked restaurant chat, or the owner's own Telegram when no
 * restaurant chat was linked, plus managers who linked theirs while the plan includes staff accounts.
 */
export async function restaurantChats(restaurantId: string) {
  const r = await env.DB!.prepare('SELECT r.telegram_chat_id AS chat,a.telegram_chat_id AS owner_chat,r.plan,r.trial_ends_at,r.paid_until FROM restaurants r LEFT JOIN accounts a ON a.id=r.owner_id WHERE r.id=?')
    .bind(restaurantId)
    .first<{ chat: string | null; owner_chat: string | null; plan: string | null; trial_ends_at: string | null; paid_until: string | null }>();
  if (!r) return [];
  const chats = new Set<string>();
  if (r.chat) chats.add(r.chat);
  else if (r.owner_chat) chats.add(r.owner_chat);
  if (planState(r).features.staffAccounts) {
    const managers = await env.DB!.prepare("SELECT a.telegram_chat_id AS chat FROM restaurant_staff s JOIN accounts a ON a.id=s.user_id WHERE s.restaurant_id=? AND s.role='manager' AND a.telegram_chat_id IS NOT NULL AND a.telegram_chat_id<>''").bind(restaurantId).all<{ chat: string }>();
    for (const m of managers.results) chats.add(m.chat);
  }
  return [...chats];
}

/** Sends the new-booking card to the restaurant's chats (restaurantChats). Never throws. */
export async function notifyBooking(id: string) {
  if (!telegramConfigured()) return false;
  try {
    const b = await loadBooking(id);
    if (!b) return false;
    let sent = false;
    for (const chat_id of await restaurantChats(b.restaurant_id)) if (await telegram('sendMessage', { chat_id, text: bookingText(b), parse_mode: 'HTML', reply_markup: b.status === 'pending' ? bookingKeyboard(b.id) : b.status === 'confirmed' && (!b.deposit_status || b.deposit_status === 'not_required') ? cancelKeyboard(b.id) : undefined })) sent = true;
    return sent;
  } catch {
    return false;
  }
}

const TRANSITIONS: Record<string, Record<string, string>> = { c: { pending: 'confirmed' }, x: { pending: 'cancelled', confirmed: 'cancelled' } };

interface Update {
  message?: { chat: { id: number }; from?: { id: number; first_name?: string; last_name?: string; username?: string }; text?: string; contact?: { phone_number: string; user_id?: number } };
  callback_query?: { id: string; data?: string; message?: { chat: { id: number }; message_id: number } };
}

/** Telegram phone ("998901234567" or "+998901234567") → "+998901234567"; null when not Uzbek. */
export function telegramPhone(raw: string) {
  const digits = String(raw || '').replace(/\D/g, '');
  return /^998\d{9}$/.test(digits) ? '+' + digits : null;
}

const CONTACT_KEYBOARD = { keyboard: [[{ text: '📱 Raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true };
export const miniAppBase = (l: Lang = 'uz') => site() + '/?source=tg_miniapp&lang=' + l;
/*
 * No keyboard under the input field any more: the old 7-key keyboard (Mini App, Restaurants, Menu, Flowers,
 * My bookings, AI, Profile) was deleted. Every place that used to send it sends remove_keyboard instead, so a
 * keyboard still cached in a chat disappears with the next bot message. The bot works with inline buttons
 * under its messages (app/telegram-menu.ts). Old key labels still tapped are understood (bot-i18n keySection).
 */
export const mainKeyboard = (_l: Lang = 'uz'): Record<string, unknown> => ({ remove_keyboard: true });
/** The keyboard in this chat's language. */
export const keyboardFor = async (chatId: string | number) => mainKeyboard(await chatLang(chatId));
export const site = () => (env.SITE_URL?.trim() || 'https://restaurantfoods.online').replace(/\/$/, '');

/** Sends a one-time code to a customer's linked chat. */
export async function sendTelegramCode(chatId: string, code: string) {
  return !!(await telegram('sendMessage', { chat_id: chatId, text: `🔐 RestaurantFoods tasdiqlash kodi: <b>${code}</b>\nKod 5 daqiqa amal qiladi. Uni hech kimga bermang.`, parse_mode: 'HTML' }));
}

const CUSTOMER_TEXT: Record<string, (restaurant: string) => string> = {
  created: () => '📌 Broningiz qabul qilindi — restoran tasdiqlashini kuting.',
  confirmed: (r) => `✅ ${r} restorani joyingizni tasdiqladi! Sizni kutamiz.`,
  cancelled: () => '❌ Broningiz bekor qilindi.',
  // "❌ Joy band (Reject)" from the restaurant's Telegram card.
  rejected: (r) => `❌ Afsuski, ${r} restoranida bu vaqtga joy band. Boshqa vaqt yoki stol tanlang.`,
  no_show: () => '⚠️ Bron vaqtida kelmaganingiz qayd etildi.',
  // The payment window (app/payment-window.ts) and the cancellation refund rule (app/guest-policy.ts).
  expired: () => '⏰ To‘lov vaqti tugadi — bron avtomatik bekor qilindi va stol boshqa mehmonlar uchun ochildi.',
  refunded: () => '💸 Bron bekor qilindi va zaklad avtomatik qaytarildi. Pul kartangizga 1–3 ish kunida tushadi.',
  refund_due: () => '❌ Bron bekor qilindi. Zakladingiz qaytariladi — 1–3 ish kuni ichida.',
  deposit_kept: () => '❌ Bron bekor qilindi. Bron vaqtiga 2 soatdan kam qolgani uchun zaklad restoranda qoladi.',
};

/** Booking update to the customer who made it, when their Telegram is linked. Never throws. */
export async function notifyCustomer(bookingId: string, kind: keyof typeof CUSTOMER_TEXT) {
  if (!telegramConfigured()) return false;
  try {
    // ✅ Confirmed: the full "Broningiz tasdiqlandi!" with the QR, the code and paid / remaining (app/telegram-menu.ts).
    if (kind === 'confirmed') {
      const r = await import('./telegram-menu').then((m) => m.sendBookingConfirmed(bookingId)).catch(() => 'failed');
      if (r === 'sent') return true; // else the short text below (a failed photo / message never loses the news)
    }
    // The account's chat, or the chat that opened this booking's link from the success screen (bookchat:<id>).
    const b = await env.DB!.prepare("SELECT b.date,b.slot,b.end_slot,b.table_number,b.guests,r.name AS restaurant_name,r.address,r.latitude,r.longitude,COALESCE(a.telegram_chat_id,c.value) AS telegram_chat_id FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id JOIN accounts a ON a.id=b.user_id LEFT JOIN app_settings c ON c.key='bookchat:'||b.id WHERE b.id=?").bind(bookingId).first<any>();
    if (!b?.telegram_chat_id) return false;
    const map = Number.isFinite(Number(b.latitude)) && Number.isFinite(Number(b.longitude)) && (b.latitude || b.longitude) ? `https://maps.google.com/?q=${Number(b.latitude)},${Number(b.longitude)}` : '';
    const text = [`<b>${html(CUSTOMER_TEXT[kind](b.restaurant_name))}</b>`, `🏠 ${html(b.restaurant_name)}${b.address ? ' · ' + html(b.address) : ''}`, `📅 ${html(b.date)} · 🕒 ${html(String(b.slot).slice(0, 5))}${b.end_slot ? '–' + html(String(b.end_slot).slice(0, 5)) : ''}`, `🍽 ${b.table_number}-stol · ${b.guests} kishi`].join('\n');
    const buttons = [[{ text: '🧾 Mening bronlarim', url: site() + '/#/bookings' }], ...(map ? [[{ text: '📍 Xaritada ochish', url: map }]] : [])];
    return !!(await telegram('sendMessage', { chat_id: b.telegram_chat_id, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: buttons } }));
  } catch {
    return false;
  }
}

/** "Your table is free" for a customer on the waitlist (10-minute hold). Never throws. */
export async function notifyWaitlist(entryId: string) {
  if (!telegramConfigured()) return false;
  try {
    const w = await env.DB!.prepare('SELECT w.table_number,w.restaurant_id,w.hold_until,r.name AS restaurant_name,a.telegram_chat_id FROM waitlist w JOIN restaurants r ON r.id=w.restaurant_id JOIN accounts a ON a.id=w.user_id WHERE w.id=?').bind(entryId).first<any>();
    if (!w?.telegram_chat_id) return false;
    return !!(await telegram('sendMessage', { chat_id: w.telegram_chat_id, text: `🔔 <b>${html(w.restaurant_name)}: ${w.table_number}-stol bo‘shadi!</b>\nStol 10 daqiqa siz uchun ushlab turiladi — hozir bron qiling.`, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '📅 Bron qilish', url: site() + '/#/restaurant/' + encodeURIComponent(w.restaurant_id) }]] } }));
  } catch {
    return false;
  }
}

const ADMIN_ID = 'sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe';
/** Telegram birthday ("YYYY-MM-DD") when the user shows it to bots with the year; otherwise null. */
async function telegramBirthday(chatId: string) {
  const chat = (await telegram('getChat', { chat_id: chatId })) as { birthdate?: { day: number; month: number; year?: number } } | null;
  const b = chat?.birthdate;
  if (!b?.year || !b.month || !b.day) return null;
  return `${b.year}-${String(b.month).padStart(2, '0')}-${String(b.day).padStart(2, '0')}`;
}
/** The shared own contact approves a sign-in request: existing account with that verified number, or a new one. */
/**
 * The Telegram account behind a shared contact → its RestaurantFoods account: the account already linked to this
 * chat, or the one with this verified number, or a new customer 'tg:<id>' (verified phone, one chat per account).
 * Used by the site / Mini App sign-in (approveLogin) and the bot's fresh start (app/telegram-fresh.ts).
 */
export async function upsertTelegramAccount(chatId: string, from: { id: number; first_name?: string; last_name?: string; username?: string } | undefined, phone: string | null) {
  if (!phone || !from) return { ok: false as const, reason: 'login_not_uz', text: 'Hozircha faqat O‘zbekiston raqamlari (+998) bilan kirish mumkin.' };
  const digits = phone.slice(1);
  const existing = await env.DB!.prepare("SELECT id,role,status,telegram_chat_id FROM accounts WHERE telegram_chat_id=? OR (contact_phone=? AND contact_phone_verified=1) OR (phone=? AND phone_verified=1) ORDER BY CASE WHEN telegram_chat_id=? THEN 0 ELSE 1 END LIMIT 1").bind(chatId, phone, digits, chatId).first<{ id: string; role: string; status: string; telegram_chat_id: string | null }>();
  // An administrator signs in through Telegram only from the Telegram account linked to it (never by a phone match).
  if (existing && (existing.id === ADMIN_ID || existing.role === 'admin') && existing.telegram_chat_id !== chatId) return { ok: false as const, reason: 'login_admin', text: 'Administrator akkaunti Telegram orqali kira olmaydi. Saytda odatdagidek kiring.' };
  if (existing?.status === 'suspended') return { ok: false as const, reason: 'login_suspended', text: 'Akkaunt to‘xtatilgan. Supportga murojaat qiling.' };
  const birthday = await telegramBirthday(chatId);
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ').trim().slice(0, 80) || 'Mijoz';
  const userId = existing?.id || 'tg:' + from.id;
  if (from.username) await saveTelegramUsername(chatId, from.username);
  // One chat per account.
  await env.DB!.prepare('UPDATE accounts SET telegram_chat_id=NULL WHERE telegram_chat_id=? AND id<>?').bind(chatId, userId).run();
  if (existing)
    await env.DB!.prepare("UPDATE accounts SET telegram_chat_id=?,telegram_phone=?,contact_phone=CASE WHEN contact_phone='' THEN ? ELSE contact_phone END,contact_phone_verified=CASE WHEN contact_phone IN ('',?) THEN 1 ELSE contact_phone_verified END,birth_date=COALESCE(birth_date,?) WHERE id=?").bind(chatId, phone, phone, phone, birthday, userId).run();
  else
    await env.DB!.prepare("INSERT INTO accounts (id,email,name,created_at,role,role_selected,phone,phone_verified,provider,contact_phone,contact_phone_verified,telegram_chat_id,telegram_phone,birth_date) VALUES (?,?,?,?,'customer',1,?,1,'telegram',?,1,?,?,?) ON CONFLICT(id) DO UPDATE SET telegram_chat_id=excluded.telegram_chat_id,telegram_phone=excluded.telegram_phone,contact_phone=excluded.contact_phone,contact_phone_verified=1,birth_date=COALESCE(accounts.birth_date,excluded.birth_date)").bind(userId, '', name, new Date().toISOString(), digits, phone, chatId, phone, birthday).run();
  return { ok: true as const, userId };
}

async function approveLogin(code: string, chatId: string, from: { id: number; first_name?: string; last_name?: string; username?: string } | undefined, phone: string | null, viaContact = true) {
  const deny = async (reason: string, text: string) => {
    await env.DB!.prepare("UPDATE telegram_logins SET status='denied' WHERE code=?").bind(code).run();
    await telegram('sendMessage', { chat_id: chatId, text, reply_markup: await keyboardFor(chatId) });
    return reason;
  };
  if (!phone || !from) return deny('login_not_uz', 'Hozircha faqat O‘zbekiston raqamlari (+998) bilan kirish mumkin.');
  const acc = await upsertTelegramAccount(chatId, from, phone);
  if (!acc.ok) return deny(acc.reason, acc.text);
  const userId = acc.userId;
  await env.DB!.prepare("UPDATE telegram_logins SET status='approved',user_id=? WHERE code=?").bind(userId, code).run();
  // The shared-contact keyboard goes away first; then one button back to the site (the browser that asked is
  // signed in by its own polling, the button is for coming back to it).
  if (viaContact) await telegram('sendMessage', { chat_id: chatId, text: `✅ ${prettyPhone(phone)} tasdiqlandi.`, reply_markup: await keyboardFor(chatId) });
  // The button signs in whichever browser opens it (Telegram's own included) with a one-time link.
  const magic = await createMagicLink(userId);
  await telegram('sendMessage', { chat_id: chatId, text: viaContact ? 'Kirish tayyor — “🚀 Saytga kirish” tugmasini bosing.' : `✅ Siz tanildingiz (${prettyPhone(phone)}). Raqam qayta so‘ralmaydi — “🚀 Saytga kirish” tugmasini bosing.`, reply_markup: { inline_keyboard: [[{ text: '🚀 Saytga kirish', url: site() + '/#/tg/' + magic }]] } });
  return 'login_approved';
}

/*
 * The own contact shared from the Mini App (requestContact) for the signed-in account of this chat. Telegram
 * proves the number belongs to the sender (contact.user_id === from.id, checked above), so it is saved as
 * verified at once. A number that already belongs to another account moves the chat there instead (as
 * sign-in with Telegram does); the page then signs into it. The administrator account is never taken over.
 */
async function webAppContact(chatId: string, phone: string | null) {
  const key = 'tgcontact:' + chatId;
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>();
  let flag: any = null;
  try {
    flag = row ? JSON.parse(row.value) : null;
  } catch {}
  if (!flag || flag.status !== 'waiting' || Date.now() > flag.until) return null;
  const save = (status: string, extra: Record<string, unknown> = {}) => env.DB!.prepare('UPDATE app_settings SET value=?,updated_at=? WHERE key=?').bind(JSON.stringify({ ...flag, ...extra, status }), new Date().toISOString(), key).run();
  const account = await env.DB!.prepare('SELECT id FROM accounts WHERE id=? AND telegram_chat_id=?').bind(flag.userId, chatId).first<{ id: string }>();
  if (!account) return null;
  if (!phone) {
    await save('not_uz');
    await telegram('sendMessage', { chat_id: chatId, text: 'Hozircha faqat O‘zbekiston raqamlari (+998) qabul qilinadi.', reply_markup: await keyboardFor(chatId) });
    return 'webapp_contact_not_uz';
  }
  const other = await env.DB!.prepare('SELECT id,role,status FROM accounts WHERE id<>? AND ((contact_phone=? AND contact_phone_verified=1) OR (phone=? AND phone_verified=1)) LIMIT 1').bind(account.id, phone, phone.slice(1)).first<{ id: string; role: string; status: string }>();
  if (other && (other.id === ADMIN_ID || other.role === 'admin' || other.status === 'suspended')) {
    await save('taken');
    await telegram('sendMessage', { chat_id: chatId, text: 'Bu raqam boshqa akkauntga tegishli. Supportga murojaat qiling.', reply_markup: await keyboardFor(chatId) });
    return 'webapp_contact_taken';
  }
  if (other) {
    await env.DB!.prepare('UPDATE accounts SET telegram_chat_id=NULL WHERE telegram_chat_id=?').bind(chatId).run();
    await env.DB!.prepare('UPDATE accounts SET telegram_chat_id=?,telegram_phone=? WHERE id=?').bind(chatId, phone, other.id).run();
    await save('switched', { target: other.id });
    await telegram('sendMessage', { chat_id: chatId, text: `✅ ${prettyPhone(phone)} tasdiqlandi. Bu raqamdagi akkauntingizga ulandingiz — Mini App’ga qayting.`, reply_markup: await keyboardFor(chatId) });
    return 'webapp_contact_switched';
  }
  await env.DB!.prepare('UPDATE accounts SET contact_phone=?,contact_phone_verified=1,telegram_phone=? WHERE id=?').bind(phone, phone, account.id).run();
  await save('saved');
  await telegram('sendMessage', { chat_id: chatId, text: `✅ ${prettyPhone(phone)} saqlandi. Mini App’ga qayting — bron davom etadi.`, reply_markup: await keyboardFor(chatId) });
  return 'webapp_contact_saved';
}

/*
 * A guest booked on the site with name and phone (SIMPLE_MVP_MODE) and opened the bot from the success screen:
 * this chat now receives that booking's messages (the restaurant's confirm / reject). The first chat to open the
 * link keeps it; another chat is refused. The booking id is the secret here — it is shown only to the guest.
 */
async function claimBooking(chatId: string, bookingId: string, from?: { username?: string }) {
  const b = await env.DB!.prepare("SELECT b.id,b.status,a.telegram_chat_id AS account_chat,c.value AS claimed FROM bookings b LEFT JOIN accounts a ON a.id=b.user_id LEFT JOIN app_settings c ON c.key='bookchat:'||b.id WHERE b.id=?").bind(bookingId).first<any>();
  if (!b || !['pending', 'confirmed'].includes(b.status)) {
    await telegram('sendMessage', { chat_id: chatId, text: 'Bu bron topilmadi yoki faol emas.', reply_markup: await keyboardFor(chatId) });
    return 'book_claim_missing';
  }
  const owner = b.claimed || b.account_chat;
  if (owner && owner !== chatId) {
    await telegram('sendMessage', { chat_id: chatId, text: 'Bu bron boshqa Telegram akkauntiga ulangan.', reply_markup: await keyboardFor(chatId) });
    return 'book_claim_taken';
  }
  if (from?.username) await saveTelegramUsername(chatId, from.username).catch(() => null);
  if (!owner) {
    await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'telegram') ON CONFLICT(key) DO NOTHING").bind('bookchat:' + b.id, chatId, new Date().toISOString()).run();
    // The restaurant got the card before the guest opened the bot: now it gets their Telegram too.
    const full = await loadBooking(b.id);
    if (full)
      for (const chat_id of await restaurantChats(full.restaurant_id))
        await telegram('sendMessage', { chat_id, parse_mode: 'HTML', text: [`🔗 <b>Mijoz Telegram’ni uladi</b> — ${full.table_number}-stol · ${html(full.date)} ${html(full.slot)}`, ...customerLines(full)].join('\n') });
  }
  await notifyCustomer(b.id, b.status === 'confirmed' ? 'confirmed' : 'created');
  return 'book_claimed';
}

// 🔄 Fresh start (app/telegram-fresh.ts) — the contact keyboard, and what follows the shared contact.
export const FRESH_TEXT: Record<Lang, { ask: string; button: string; saved: (phone: string) => string; open: string; openBtn: string; notUz: string }> = {
  uz: { ask: '🔄 Tizim yangilandi. Davom etish uchun pastdagi “📱 Kontaktni yuborish” tugmasi bilan kontaktingizni qaytadan yuboring.', button: '📱 Kontaktni yuborish', saved: (p) => `✅ ${p} saqlandi. Xush kelibsiz!`, open: 'Restoranni tanlang, stolni band qiling — hammasi shu yerda.', openBtn: '🍽 Restoranlarni ochish', notUz: 'Hozircha faqat O‘zbekiston raqamlari (+998) qabul qilinadi.' },
  ru: { ask: '🔄 Система обновлена. Чтобы продолжить, снова отправьте свой контакт кнопкой «📱 Отправить контакт» ниже.', button: '📱 Отправить контакт', saved: (p) => `✅ ${p} сохранён. Добро пожаловать!`, open: 'Выберите ресторан и забронируйте стол — всё здесь.', openBtn: '🍽 Открыть рестораны', notUz: 'Пока принимаются только номера Узбекистана (+998).' },
  en: { ask: '🔄 The system was updated. To continue, send your contact again with the “📱 Share contact” button below.', button: '📱 Share contact', saved: (p) => `✅ ${p} saved. Welcome!`, open: 'Pick a restaurant and book a table — all right here.', openBtn: '🍽 Open restaurants', notUz: 'Only Uzbek numbers (+998) are accepted for now.' },
};
export const freshKeyboard = (l: Lang) => ({ keyboard: [[{ text: FRESH_TEXT[l].button, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true });
/** The contact shared after the fresh start: sign the Telegram user up (or save the number), then the Mini App. */
async function freshRegistered(chatId: string, from: { id: number; first_name?: string; last_name?: string; username?: string } | undefined, phone: string | null) {
  const l = await chatLang(chatId);
  if (!phone) {
    await telegram('sendMessage', { chat_id: chatId, text: FRESH_TEXT[l].notUz, reply_markup: freshKeyboard(l) });
    return 'contact_not_uz';
  }
  const acc = await upsertTelegramAccount(chatId, from, phone);
  if (!acc.ok) {
    await telegram('sendMessage', { chat_id: chatId, text: acc.text, reply_markup: mainKeyboard(l) });
    return acc.reason;
  }
  // The contact keyboard goes away with this message; then one button into the Mini App.
  await telegram('sendMessage', { chat_id: chatId, text: FRESH_TEXT[l].saved(prettyPhone(phone)), reply_markup: mainKeyboard(l) });
  await telegram('sendMessage', { chat_id: chatId, text: FRESH_TEXT[l].open, reply_markup: { inline_keyboard: [[{ text: FRESH_TEXT[l].openBtn, web_app: { url: miniAppBase(l) } }]] } });
  return 'fresh_registered';
}

/** Customer side of the webhook: /start c_CODE, the shared contact, /stop. Null when not a customer message. */
async function customerUpdate(msg: NonNullable<Update['message']>) {
  const chatId = String(msg.chat.id);
  if (msg.contact) {
    // Telegram sets contact.user_id to the sender only for their own number (the share-contact button).
    if (!msg.from || msg.contact.user_id !== msg.from.id) {
      await telegram('sendMessage', { chat_id: chatId, text: 'Faqat o‘zingizning raqamingizni “📱 Raqamni yuborish” tugmasi bilan yuboring.', reply_markup: CONTACT_KEYBOARD });
      return 'contact_not_own';
    }
    const phone = telegramPhone(msg.contact.phone_number);
    // Sign-in with Telegram: this chat opened a login request from the site (app/telegram-login.ts).
    const login = await env.DB!.prepare("SELECT code FROM telegram_logins WHERE chat_id=? AND status='awaiting_contact' AND expires_at>? ORDER BY created_at DESC LIMIT 1").bind(chatId, Date.now()).first<{ code: string }>();
    if (login) return approveLogin(login.code, chatId, msg.from, phone);
    // Mini App: the page asked for the number with Telegram's requestContact (app/telegram-login.ts).
    const shared = await webAppContact(chatId, phone);
    if (shared) return shared;
    const account = await env.DB!.prepare("SELECT id,COALESCE(contact_phone,'') AS cp,COALESCE(telegram_phone,'') AS tp,COALESCE(phone,'') AS p FROM accounts WHERE telegram_chat_id=?").bind(chatId).first<{ id: string; cp: string; tp: string; p: string }>();
    // 🔄 Fresh start (app/telegram-fresh.ts): no account for this Telegram user (e.g. after the pre-launch reset), or a
    // Telegram-only account without any number — the shared contact signs them up / saves the number right here.
    if (!account || (account.id.startsWith('tg:') && !account.cp && !account.tp && !account.p)) return freshRegistered(chatId, msg.from, phone);
    if (!phone) {
      await telegram('sendMessage', { chat_id: chatId, text: 'Hozircha faqat O‘zbekiston raqamlari (+998) qabul qilinadi.', reply_markup: await keyboardFor(chatId) });
      return 'contact_not_uz';
    }
    // Not verified yet: the number is verified only when the code below is typed on the site.
    await env.DB!.prepare('UPDATE accounts SET telegram_phone=? WHERE id=?').bind(phone, account.id).run();
    if ((await recentOtps(account.id)) >= 5) {
      await telegram('sendMessage', { chat_id: chatId, text: 'Juda ko‘p urinish. 10 daqiqadan keyin qayta urinib ko‘ring.', reply_markup: await keyboardFor(chatId) });
      return 'otp_throttled';
    }
    const { code } = await issueOtp(account.id, phone);
    await telegram('sendMessage', { chat_id: chatId, text: `📱 ${prettyPhone(phone)}\n🔐 Tasdiqlash kodi: <b>${code}</b>\n\nKodni saytdagi maydonga kiriting — raqam shundan keyin tasdiqlanadi. Kod 5 daqiqa amal qiladi, uni hech kimga bermang.`, parse_mode: 'HTML', reply_markup: await keyboardFor(chatId) });
    return 'code_sent';
  }
  const text = msg.text?.trim() || '';
  if (text === '/stop') {
    const res = await env.DB!.prepare('UPDATE accounts SET telegram_chat_id=NULL WHERE telegram_chat_id=?').bind(chatId).run();
    await telegram('sendMessage', { chat_id: chatId, text: res.meta.changes ? 'Telegram akkauntingizdan uzildi. Qayta ulash uchun saytdagi profilingizga kiring.' : 'Bu chat hech qaysi akkauntga ulanmagan.', reply_markup: await keyboardFor(chatId) });
    return 'unlinked';
  }
  const code = text.startsWith('/start') ? text.split(/\s+/)[1]?.trim() : '';
  // "Telegram’da chiptani olish" from the booking success screen: t.me/<bot>?start=book_<booking id>.
  if (code && /^book_[0-9a-f-]{36}$/.test(code)) return claimBooking(chatId, code.slice(5), msg.from);
  if (code && /^l_[A-Za-z0-9]{24}$/.test(code)) {
    const opened = await env.DB!.prepare("UPDATE telegram_logins SET chat_id=?,status='awaiting_contact' WHERE code=? AND status IN ('pending','awaiting_contact') AND expires_at>?").bind(chatId, code, Date.now()).run();
    // This Telegram account already belongs to a site account with a verified number: approve at once,
    // without asking for the contact again.
    const known = opened.meta.changes ? await env.DB!.prepare("SELECT contact_phone FROM accounts WHERE telegram_chat_id=? AND contact_phone_verified=1 AND contact_phone<>'' LIMIT 1").bind(chatId).first<{ contact_phone: string }>() : null;
    if (known && msg.from) return approveLogin(code, chatId, msg.from, known.contact_phone, false);
    await telegram('sendMessage', opened.meta.changes ? { chat_id: chatId, text: '👋 RestaurantFoods’ga kirish.\nPastdagi “📱 Raqamni yuborish” tugmasini bosing — raqamingiz tasdiqlanadi va saytga kirasiz.', reply_markup: CONTACT_KEYBOARD } : { chat_id: chatId, text: 'Havola eskirgan. Saytda “Telegram orqali kirish”ni qayta bosing.' });
    return opened.meta.changes ? 'login_opened' : 'login_expired';
  }
  if (!code?.startsWith('c_')) return null;
  const link = /^c_[A-Za-z0-9]{24}$/.test(code) ? await env.DB!.prepare('DELETE FROM telegram_user_links WHERE code=? AND expires_at>? RETURNING user_id').bind(code, Date.now()).first<{ user_id: string }>() : null;
  if (!link) {
    await telegram('sendMessage', { chat_id: chatId, text: 'Havola eskirgan. Saytdagi profilingizdan yangisini oling.' });
    return 'link_expired';
  }
  // One chat per account and one account per chat.
  await env.DB!.prepare('UPDATE accounts SET telegram_chat_id=NULL WHERE telegram_chat_id=? AND id<>?').bind(chatId, link.user_id).run();
  await env.DB!.prepare('UPDATE accounts SET telegram_chat_id=? WHERE id=?').bind(chatId, link.user_id).run();
  await telegram('sendMessage', { chat_id: chatId, text: '👋 RestaurantFoods akkauntingiz ulandi.\nTelefon raqamingizni tasdiqlash uchun pastdagi “📱 Raqamni yuborish” tugmasini bosing.', reply_markup: CONTACT_KEYBOARD });
  return 'customer_linked';
}

/** Handles one webhook update. Returns what was done, for logs and tests. */
export async function handleUpdate(update: Update) {
  const msg = update.message;
  if (msg) {
    const customer = await customerUpdate(msg);
    if (customer) return customer;
  }
  if (msg?.text?.startsWith('/start')) {
    const code = msg.text.split(/\s+/)[1]?.trim();
    const chatId = String(msg.chat.id);
    if (!code || !/^[A-Za-z0-9]{8,32}$/.test(code)) {
      await telegram('sendMessage', { chat_id: chatId, text: 'RestaurantFoods: restoran kabinetidagi “Telegram’ni ulash” tugmasi orqali kiring.' });
      return 'start_without_code';
    }
    const link = await env.DB!.prepare('DELETE FROM telegram_links WHERE code=? AND expires_at>? RETURNING restaurant_id').bind(code, Date.now()).first<{ restaurant_id: string }>();
    if (!link) {
      await telegram('sendMessage', { chat_id: chatId, text: 'Havola eskirgan. Kabinetdan yangisini oling.' });
      return 'link_expired';
    }
    const r = await env.DB!.prepare('UPDATE restaurants SET telegram_chat_id=? WHERE id=? RETURNING name').bind(chatId, link.restaurant_id).first<{ name: string }>();
    await telegram('sendMessage', { chat_id: chatId, text: `✅ ${r?.name ?? 'Restoran'} ulandi. Yangi bronlar shu yerga keladi.` });
    return 'linked';
  }

  const cb = update.callback_query;
  if (cb?.data && cb.message) {
    const [, op, id] = cb.data.split(':');
    const answer = (text: string) => telegram('answerCallbackQuery', { callback_query_id: cb.id, text });
    const b = id ? await loadBooking(id) : null;
    // Only a chat that receives this restaurant's alerts may act on it.
    if (!b || !TRANSITIONS[op] || !(await restaurantChats(b.restaurant_id)).includes(String(cb.message.chat.id))) {
      await answer('Ruxsat yo‘q yoki bron topilmadi.');
      return 'denied';
    }
    const next = TRANSITIONS[op][b.status];
    if (!next) {
      await answer('Holat allaqachon o‘zgargan.');
      return 'stale';
    }
    const result = await env.DB!.prepare('UPDATE bookings SET status=? WHERE id=? AND status=?').bind(next, b.id, b.status).run();
    if (!result.meta.changes) {
      await answer('Holat allaqachon o‘zgargan.');
      return 'stale';
    }
    if (next === 'cancelled') await env.DB!.prepare("UPDATE deposits SET state='cancelled' WHERE booking_id=? AND state='pending'").bind(b.id).run();
    if (next === 'cancelled' && b.deposit_status === 'pending') await env.DB!.prepare("UPDATE bookings SET deposit_status='cancelled' WHERE id=?").bind(b.id).run();
    // The freed table: the first guest waiting for that time is told (loaded lazily: app/full-waitlist.ts uses this module).
    if (next === 'cancelled') await import('./full-waitlist').then((m) => m.bookingFreed(b.id)).catch(() => null);
    await telegram('editMessageText', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: bookingText({ ...b, status: next, deposit_status: next === 'cancelled' && b.deposit_status === 'pending' ? 'cancelled' : b.deposit_status }), parse_mode: 'HTML' });
    await answer(next === 'confirmed' ? 'Tasdiqlandi' : 'Bekor qilindi');
    await notifyCustomer(b.id, next === 'cancelled' ? 'rejected' : 'confirmed');
    return next;
  }
  return 'ignored';
}
