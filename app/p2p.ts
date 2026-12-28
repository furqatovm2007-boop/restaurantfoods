import { env } from 'cloudflare:workers';
import { putMedia } from './media-store';
import { ApiError } from './http';
import { telegram, html, notifyBooking, customerLines, restaurantChats } from './telegram';
import { adminChats } from './health';
import { CENTRAL_PAYMENT_CARD, CENTRAL_PAYMENT_HOLDER, SUPER_ADMIN_TG_ID } from './mvp';
import { imageContent } from './image-content';
import { groupLine, parseGroup } from './table-group';
import { getRestaurantPay, ownPay } from './restaurant-pay';
import { bookingFreed } from './full-waitlist';
import { ban, guestKeys, loadGuestBooking, type GuestBooking } from './guest-policy';
import { paymentDeadline } from './payment-window';
import { bookingStartMs } from './booking-rules';

/*
 * Prepayment by card transfer (the restaurant's own card, else ONE central card), checked by hand:
 *  1. the quick booking holds the table (status pending, deposit_status "p2p_wait") for 20 minutes
 *     (app/payment-window.ts) and shows the card, the holder and the exact amount;
 *  2. the guest taps "To‘lov qildim", with a receipt screenshot or without one: the same image (SHA-256) is never
 *     accepted twice and is kept in R2 (receipts/…); the owner's Telegram (SUPER_ADMIN_TG_ID, else the admin
 *     chats) gets it with the amount, the order time, restaurant, table, guest and dishes and three buttons, and
 *     when the money went to the RESTAURANT's card the restaurant's chats (owner / managers) get it too with
 *     "To‘lovni tasdiqlash" / "Rad etish" — the same two actions are on the staff's Zakazlar
 *     (POST /api/manage action 'p2p_decide'); deposit_status becomes "p2p_review" (never expired by the timer);
 *  3. Pul tushdi → confirmed + "p2p_paid", the restaurant gets the booking card ("Oldindan to‘lov markaziy
 *     hisobga qabul qilindi") and the guest a Telegram message; Chek noaniq → the guest is asked for a clear
 *     receipt (30 more minutes); Soxta chek → the booking is cancelled and the phone + Telegram are banned.
 * No migration: the details live in app_settings (p2p:<bookingId>, p2phash:<sha256>).
 */
export const P2P_HOLD_MS = 20 * 60000;
export const DUPLICATE_RECEIPT = 'Bu chek rasmi avval ishlatilgan! Iltimos, yangi to‘lov chekini yuklang.';
const MAX_BYTES = 5 * 1024 * 1024;

export function p2pCard() {
  const card = (env.CENTRAL_PAYMENT_CARD?.trim() || CENTRAL_PAYMENT_CARD).replace(/\s+/g, ' ');
  return { card, holder: env.CENTRAL_PAYMENT_HOLDER?.trim() || CENTRAL_PAYMENT_HOLDER, ready: /^\d{4} ?\d{4} ?\d{4} ?\d{4}$/.test(card) };
}
export async function ownerChats() {
  const own = env.SUPER_ADMIN_TG_ID?.trim() || SUPER_ADMIN_TG_ID;
  return own ? [own] : await adminChats();
}
/** Click / Payme in the app: on once the merchant keys are set (Worker secrets), "Tez orada" until then. */
export function onlineProviders() {
  const e = env as unknown as Record<string, string | undefined>;
  return { click: !!(e.CLICK_SERVICE_ID?.trim() && e.CLICK_MERCHANT_ID?.trim() && e.CLICK_SECRET_KEY?.trim()), payme: !!(e.PAYME_MERCHANT_ID?.trim() && e.PAYME_KEY?.trim()) };
}
/**
 * Card transfers (and the restaurant's own Click link) are checked by hand, so they go away by themselves once online
 * payment works: new bookings are paid only there and confirmed by the signed webhook. With the restaurant's own Click
 * or Payme account that is after its first completed payment (the keys are proven); with the site's at once.
 * Bookings already waiting for a transfer keep their card. The Worker variable CARD_PAYMENTS=on brings the card back.
 */
export async function cardPaymentsOff(restaurantId = '') {
  if ((env as unknown as Record<string, string | undefined>).CARD_PAYMENTS?.trim().toLowerCase() === 'on') return false;
  const own = await ownPay(restaurantId);
  if (own) return !!(own.click?.verified || own.payme?.verified);
  const on = onlineProviders();
  return on.click || on.payme;
}
/**
 * On with a chat that can verify receipts and somewhere to pay: the restaurant's own Click link or card
 * (app/restaurant-pay.ts), else the central card.
 */
export const p2pEnabled = async (restaurantId?: string) => {
  const on = onlineProviders();
  if (on.click || on.payme || (restaurantId && (await ownPay(restaurantId)))) return true;
  if (!(await ownerChats()).length) return false;
  if (p2pCard().ready) return true;
  if (!restaurantId) return false;
  const pay = await getRestaurantPay(restaurantId);
  return !!(pay.clickPayUrl || pay.card);
};
const ONLINE_PAYEE = { payee: 'online' as const, clickPayUrl: '', card: '', holder: '' };
/** Where this booking's money goes: the restaurant's Click link / card, or the central card. */
export async function payeeFor(restaurantId: string) {
  const own = await ownPay(restaurantId);
  const online = own ? { click: !!own.click, payme: !!own.payme } : undefined;
  if (await cardPaymentsOff(restaurantId)) return { ...ONLINE_PAYEE, online };
  const pay = await getRestaurantPay(restaurantId);
  const central = p2pCard();
  if (own) {
    // Its own Click / Payme, not proven yet: they work, a card (when there is one) stays beside it.
    if (pay.card) return { payee: 'restaurant' as const, clickPayUrl: '', card: pay.card, holder: pay.holder, online };
    if (central.ready && (await ownerChats()).length) return { payee: 'central' as const, clickPayUrl: '', card: central.card, holder: central.holder, online };
    return { ...ONLINE_PAYEE, online };
  }
  if (pay.card) return { payee: 'restaurant' as const, clickPayUrl: pay.clickPayUrl, card: pay.card, holder: pay.holder };
  return { payee: pay.clickPayUrl ? ('click' as const) : ('central' as const), clickPayUrl: pay.clickPayUrl, card: central.ready ? central.card : '', holder: central.ready ? central.holder : '' };
}

/*
 * Balance of a prepaid booking (no migration: app_settings p2p:<id>):
 *  total     — the whole bill (pre-ordered dishes, or the deposit itself when nothing was ordered);
 *  minDeposit— the least the guest may send now (the restaurant's deposit / the step for the bill, minAdvance, never above total);
 *  deposit   — what the guest chose to send now (full = total, or an advance), set with the receipt;
 *  paid / remaining / paymentStatus — after the owner's: paid = deposit, remaining = total − paid,
 *  'paid' when nothing is left, else 'partially_paid'.
 */
export interface P2PState {
  amount: number; // = total (kept for older records)
  total?: number;
  minDeposit?: number;
  deposit?: number;
  paid?: number;
  remaining?: number;
  paymentStatus?: 'pending' | 'partially_paid' | 'paid';
  payee?: 'restaurant' | 'click' | 'central' | 'online'; // online: Click / Payme only, no card
  online?: { click: boolean; payme: boolean }; // the restaurant's own accounts (without them: the site's)
  provider?: 'click' | 'payme'; // paid online (Click / Payme webhook)
  clickPayUrl?: string;
  card?: string;
  holder?: string;
  until: number;
  createdAt: number;
  hash?: string;
  receiptKey?: string;
  submittedAt?: number;
  approvedAt?: number;
}
export const totalOf = (s: P2PState) => Number(s.total ?? s.amount) || 0;
export const minDepositOf = (s: P2PState) => Math.min(totalOf(s), Number(s.minDeposit ?? totalOf(s)) || totalOf(s));
/** The 3-line balance shown everywhere (restaurant card, guest message, site profile). */
export function balanceLines(s: P2PState | null, bold = true) {
  if (!s) return [];
  const b = (n: number) => (bold ? `<b>${money(n)} UZS</b>` : `${money(n)} UZS`);
  const total = totalOf(s),
    paid = Number(s.paid) || 0;
  return [`Jami hisob: ${b(total)}`, `Oldindan to‘langan: ${b(paid)}`, `Restoranda qolgan to‘lov: ${b(Math.max(0, total - paid))}`];
}
const key = (id: string) => 'p2p:' + id;
export async function p2pState(id: string): Promise<P2PState | null> {
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key(id)).first<{ value: string }>();
  try {
    return row ? (JSON.parse(row.value) as P2PState) : null;
  } catch {
    return null;
  }
}
const saveState = (id: string, s: P2PState) =>
  env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'p2p') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key(id), JSON.stringify(s), new Date().toISOString()).run();

/** Called by the quick booking right after the insert (deposit_status already "p2p_wait"). */
export async function startP2P(id: string, total: number, minDeposit = total, now = Date.now(), restaurantId = '') {
  const to = restaurantId || (await cardPaymentsOff()) ? await payeeFor(restaurantId) : { payee: 'central' as const, clickPayUrl: '', card: p2pCard().card, holder: p2pCard().holder };
  // The deadline (app/payment-window.ts): 20 minutes from now.
  const bk = await env.DB!.prepare('SELECT date,slot FROM bookings WHERE id=?').bind(id).first<{ date: string; slot: string }>();
  const until = bk ? paymentDeadline(now, bookingStartMs(bk.date, String(bk.slot).slice(0, 5))) : now + P2P_HOLD_MS;
  const state: P2PState = { amount: total, total, minDeposit: Math.min(total, minDeposit), paymentStatus: 'pending', until, createdAt: now, ...to };
  await saveState(id, state);
  return paymentInfo(state);
}
/** What the payment step shows: the card, the full amount, the least advance allowed and the deadline. */
export const paymentInfo = (s: P2PState) => {
  const c = s.payee ? { card: s.card || '', holder: s.holder || '' } : p2pCard();
  // clickPayUrl: the page adds &amount=<chosen>&transaction_param=<booking id> (the guest picks full or advance).
  const online = s.online || onlineProviders();
  return { card: c.card, holder: c.holder, clickPayUrl: s.clickPayUrl || '', payee: s.payee || 'central', amount: totalOf(s), total: totalOf(s), minDeposit: minDepositOf(s), until: new Date(s.until).toISOString(), online };
};

/**
 * The payment screen's safety net: the restaurant's phone (tel:) and the support Telegram (SUPPORT_TELEGRAM,
 * else the bot), so a guest who paid near the 20-minute cutoff can reach someone at once. serviceFee: the
 * restaurant's percent, named next to the amount left to pay there.
 */
export async function payHelp(bookingId: string) {
  const r = await env.DB!.prepare('SELECT r.phone,r.service_fee_percent FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id WHERE b.id=?').bind(bookingId).first<{ phone: string | null; service_fee_percent: number | null }>().catch(() => null);
  const e = env as unknown as { SUPPORT_TELEGRAM?: string; TELEGRAM_BOT_USERNAME?: string };
  const user = String(e.SUPPORT_TELEGRAM || e.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '');
  const phone = String(r?.phone || '').replace(/[^\d+]/g, '');
  return { phone: phone.length >= 7 ? phone : '', support: /^[A-Za-z0-9_]{4,32}$/.test(user) ? 'https://t.me/' + user : '', serviceFee: Math.max(0, Math.min(30, Math.round(Number(r?.service_fee_percent) || 0))) };
}

const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const hhmm = (ms: number) => new Date(ms + 5 * 3600000).toISOString().slice(11, 16);
function dishes(raw: string | null | undefined) {
  try {
    return (JSON.parse(raw || '[]') as { name?: string; quantity?: number }[]).map((d) => `${d.name} × ${d.quantity}`).join(', ');
  } catch {
    return '';
  }
}
export function ownerCaption(b: GuestBooking & { preorder_items?: string | null; end_slot?: string | null }, amount: number, now: number, total = amount, payee = '') {
  const name = b.customer_name && !b.customer_name.startsWith('guest:') ? b.customer_name : 'Mijoz';
  const meals = dishes(b.preorder_items);
  return [
    '<b>Yangi to‘lov cheki</b>',
    `Kutilayotgan summa: <b>${money(amount)} UZS</b>`,
    payee ? `Qabul qiluvchi: <b>${payee}</b>` : '',
    `Jami zakaz summasi: <b>${money(total)} UZS</b>`,
    `Hozir o‘tkazilgan avans (Depozit): <b>${money(amount)} UZS</b>`,
    `Qoldiq (Restoranda to‘lanadi): <b>${money(Math.max(0, total - amount))} UZS</b>`,
    `Zakaz vaqti: <b>${hhmm(now)}</b> (chekdagi vaqt bilan solishtiring!)`,
    `Restoran: <b>${html(b.restaurant_name)}</b> | ${parseGroup(b.group_tables) ? 'Stollar: ' + parseGroup(b.group_tables)!.tables.map((n) => '#' + n).join(', ') : 'Stol #' + b.table_number}`,
    groupLine(parseGroup(b.group_tables)) || '',
    `Mijoz: ${html(name)} (${html(b.phone)})`,
    customerLines(b)[2],
    `Bron: ${html(b.date)} · ${html(String(b.slot).slice(0, 5))}${b.end_slot ? '–' + html(String(b.end_slot).slice(0, 5)) : ''} · ${b.guests} kishi`,
    meals ? `Taomlar: ${html(meals)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
export const ownerKeyboard = (id: string) => ({
  inline_keyboard: [[{ text: 'Pul tushdi (Tasdiqlash)', callback_data: 'pp:ok:' + id }], [{ text: 'Chek noaniq (Qayta so‘rash)', callback_data: 'pp:re:' + id }], [{ text: 'Soxta chek (Bloklash)', callback_data: 'pp:ban:' + id }]],
});

/** The restaurant's own buttons (no ban: that stays with the platform owner). */
export const restaurantKeyboard = (id: string) => ({ inline_keyboard: [[{ text: 'To‘lovni tasdiqlash', callback_data: 'pp:ok:' + id }, { text: 'Rad etish', callback_data: 'pp:no:' + id }]] });

async function sendPhoto(chatId: string, bytes: Uint8Array, type: string, caption: string, reply_markup: unknown) {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;
  const form = new FormData();
  form.set('chat_id', chatId);
  form.set('caption', caption.slice(0, 1024));
  form.set('parse_mode', 'HTML');
  form.set('reply_markup', JSON.stringify(reply_markup));
  form.set('photo', new Blob([bytes as Uint8Array<ArrayBuffer>], { type }), 'receipt.' + (type.split('/')[1] || 'jpg'));
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendPhoto', { method: 'POST', body: form, signal: AbortSignal.timeout(15000) });
    return ((await res.json()) as { ok?: boolean }).ok === true;
  } catch {
    return false;
  }
}

async function readImage(request: Request) {
  if (Number(request.headers.get('content-length')) > MAX_BYTES) throw new ApiError(413, 'Rasm 5 MB dan kichik bo‘lsin.');
  const bytes = new Uint8Array(await request.arrayBuffer());
  // "To‘lov qildim" without a screenshot: allowed (the restaurant checks its card statement).
  if (!bytes.length) return null;
  if (bytes.length > MAX_BYTES) throw new ApiError(413, 'Rasm 5 MB dan kichik bo‘lsin.');
  const content = imageContent(bytes);
  if (!content) throw new ApiError(400, 'Rasm ochilmadi. Chekning JPG, PNG yoki WebP skrinshotini tanlang.');
  return { bytes, type: content.type };
}
export const sha256Hex = async (bytes: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)), (v) => v.toString(16).padStart(2, '0')).join('');

/** The guest's receipt for their own booking (the booking's account = this browser's session). */
export async function submitReceipt(id: string, userId: string, request: Request, now = Date.now(), depositRaw?: unknown) {
  const b = await env.DB!.prepare('SELECT b.user_id,b.status,b.deposit_status,b.preorder_items,b.end_slot FROM bookings b WHERE b.id=?').bind(id).first<{ user_id: string; status: string; deposit_status: string; preorder_items: string | null; end_slot: string | null }>();
  if (!b || b.user_id !== userId || b.status !== 'pending') throw new ApiError(404, 'Bron topilmadi.');
  if (b.deposit_status === 'p2p_review') throw new ApiError(409, 'Chek allaqachon yuborilgan — tekshirilmoqda.');
  const state = await p2pState(id);
  if (b.deposit_status !== 'p2p_wait' || !state) throw new ApiError(409, 'Bu bron uchun to‘lov kutilmayapti.');
  if (state.payee === 'online') throw new ApiError(409, 'Bu bron uchun to‘lov faqat Click yoki Payme orqali qilinadi, chek yuklash shart emas.');
  if (state.until < now) throw new ApiError(410, 'To‘lov vaqti tugadi — bron bekor qilindi. Qaytadan bron qiling.');
  // Full amount or an advance: never less than the minimum deposit, never more than the bill.
  const total = totalOf(state),
    deposit = depositRaw === undefined || depositRaw === null || depositRaw === '' ? total : Math.round(Number(depositRaw));
  if (!Number.isFinite(deposit) || deposit < minDepositOf(state) || deposit > total) throw new ApiError(400, `Avans ${money(minDepositOf(state))} dan ${money(total)} so‘mgacha bo‘lishi kerak.`);
  const image = await readImage(request);
  const hash = image ? await sha256Hex(image.bytes) : '';
  // The same picture is accepted once, for any booking.
  if (image) {
    const fresh = await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'p2p') ON CONFLICT(key) DO NOTHING").bind('p2phash:' + hash, id, new Date(now).toISOString()).run();
    if (!fresh.meta.changes) throw new ApiError(409, DUPLICATE_RECEIPT);
  }
  const full = await loadGuestBooking(id);
  if (!full) throw new ApiError(404, 'Bron topilmadi.');
  // The receipt kept privately in R2 (receipts/<booking>-<hash>.<ext>): staff open it through /api/bookings/p2p.
  let receiptKey = '';
  // R2 first, Supabase Storage as fallback (app/media-store.ts); never public.
  if (image)
    try {
      receiptKey = 'receipts/' + id + '-' + hash.slice(0, 12) + '.' + ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[image.type] || 'jpg');
      await putMedia(receiptKey, image.bytes, image.type, { bookingId: id });
    } catch {
      receiptKey = '';
    }
  const payee = state.payee === 'restaurant' ? `restoran kartasi ${state.card || ''}${state.clickPayUrl ? ' yoki Click (restoran)' : ''}` : state.payee === 'click' ? 'Click (restoran hisobi)' : 'markaziy karta';
  const caption = ownerCaption({ ...full, preorder_items: b.preorder_items, end_slot: b.end_slot }, deposit, now, total, payee) + (image ? '' : '\n\n <b>Chek rasmi yuklanmadi</b> — mijoz “To‘lov qildim” tugmasini bosdi. Karta tushumini tekshiring.');
  const send = (chat: string, keyboard: unknown) => (image ? sendPhoto(chat, image.bytes, image.type, caption, keyboard) : telegram('sendMessage', { chat_id: chat, text: caption.slice(0, 4000), parse_mode: 'HTML', reply_markup: keyboard }).then(Boolean));
  let sent = false;
  for (const chat of await ownerChats()) if (await send(chat, ownerKeyboard(id))) sent = true;
  // The money went to the restaurant's own card: the restaurant (owner / managers) approves it too.
  if (state.payee === 'restaurant') for (const chat of await restaurantChats(full.restaurant_id)) if (await send(chat, restaurantKeyboard(id))) sent = true;
  if (!sent) {
    if (hash) await env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind('p2phash:' + hash).run();
    throw new ApiError(503, 'To‘lov xabarini hozir yuborib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.');
  }
  await env.DB!.prepare("UPDATE bookings SET deposit_status='p2p_review' WHERE id=? AND deposit_status='p2p_wait'").bind(id).run();
  await saveState(id, { ...state, hash, deposit, receiptKey, submittedAt: now });
  return { ok: true, status: 'p2p_review', deposit, total, remaining: total - deposit, receipt: !!image };
}

/**
 * The payment is approved (the platform owner's Telegram, the restaurant's Telegram, or Zakazlar): confirmed +
 * "p2p_paid", the balance (paid / remaining) saved, the restaurant gets the booking card and the guest the
 * "Broningiz tasdiqlandi!" message with the QR and the money breakdown. False when the state already changed.
 */
export async function confirmP2P(id: string) {
  const res = await env.DB!.prepare("UPDATE bookings SET status='confirmed',deposit_status='p2p_paid' WHERE id=? AND status='pending' AND deposit_status='p2p_review'").bind(id).run();
  if (!res.meta.changes) return false;
  // An unfinished Click / Payme attempt is closed, so the same deposit cannot be paid twice.
  await env.DB!.prepare("UPDATE deposits SET state='cancelled' WHERE booking_id=? AND state='pending' AND COALESCE(payme_state,0)<>1").bind(id).run().catch(() => null);
  const state = await p2pState(id);
  if (state) {
    const total = totalOf(state),
      paid = Math.min(total, Number(state.deposit ?? total) || 0),
      remaining = total - paid;
    await saveState(id, { ...state, paid, remaining, paymentStatus: remaining > 0 ? 'partially_paid' : 'paid', approvedAt: Date.now() });
  }
  await notifyBooking(id);
  const { sendBookingConfirmed } = await import('./telegram-menu');
  await sendBookingConfirmed(id).catch(() => 'failed');
  return true;
}
/**
 * Click / Payme paid a wizard booking (called from deposits.markPaid after the signed webhook): the booking is
 * confirmed, the paid sum is recorded (remaining = total - paid, shown on the site and the receipt), the restaurant
 * and the administrator get a message, the guest gets the confirmation. False when the booking has no card-transfer
 * state (older booking flow) or is no longer pending.
 */
export async function confirmOnline(id: string, amount: number, provider: 'click' | 'payme') {
  const state = await p2pState(id);
  if (!state) return false;
  const res = await env.DB!.prepare("UPDATE bookings SET status='confirmed',deposit_status='paid' WHERE id=? AND status='pending'").bind(id).run();
  if (!res.meta.changes) return false;
  const total = totalOf(state),
    paid = Math.min(total, Math.max(0, Math.round(amount))),
    remaining = total - paid;
  await saveState(id, { ...state, deposit: paid, paid, remaining, paymentStatus: remaining > 0 ? 'partially_paid' : 'paid', provider, approvedAt: Date.now() });
  // Other unpaid online attempts of this booking are closed (without touching the booking).
  await env.DB!.prepare("UPDATE deposits SET state='cancelled' WHERE booking_id=? AND state='pending'").bind(id).run();
  await notifyBooking(id);
  const { sendBookingConfirmed } = await import('./telegram-menu');
  await sendBookingConfirmed(id).catch(() => 'failed');
  const b = await loadGuestBooking(id).catch(() => null);
  const text = `<b>Onlayn to‘lov tushdi (${provider === 'click' ? 'Click' : 'Payme'})</b>\n${html(b?.restaurant_name || '')} · ${html(b?.date || '')} ${html(String(b?.slot || '').slice(0, 5))} · Stol #${b?.table_number ?? ''}\nTo‘landi: ${money(paid)} so‘m · Restoranda qoladi: ${money(remaining)} so‘m\nStol shu vaqtga band qilindi.`;
  for (const chat_id of await adminChats().catch(() => [] as string[])) await telegram('sendMessage', { chat_id, text, parse_mode: 'HTML' }).catch(() => null);
  return true;
}

/** The payment did not arrive (the restaurant's "Rad etish"): the booking is cancelled, the table freed, the guest told. */
export async function rejectP2P(id: string) {
  const res = await env.DB!.prepare("UPDATE bookings SET status='cancelled',deposit_status='p2p_fake' WHERE id=? AND status='pending' AND deposit_status IN ('p2p_review','p2p_wait')").bind(id).run();
  if (!res.meta.changes) return false;
  await bookingFreed(id);
  const b = await loadGuestBooking(id);
  if (b?.customer_chat) await telegram('sendMessage', { chat_id: b.customer_chat, text: customerText.rejected });
  return true;
}

const customerText = {
  ok: 'To‘lovingiz tasdiqlandi va stolingiz band qilindi!',
  again: 'To‘lov cheki noaniq. Summa va vaqt aniq ko‘rinadigan chekni qayta yuklang: saytda “ Profil / Bronlarim” → “To‘lovni yakunlash” (20 daqiqa ichida).',
  fake: 'To‘lov cheki tasdiqlanmadi, bron bekor qilindi.',
  rejected: 'Restoran to‘lovni topmadi — bron bekor qilindi. Savollar bo‘lsa, restoranga qo‘ng‘iroq qiling.',
};
/** The owner's buttons under a receipt; only the owner's chats may press them. Null for other updates. */
export async function handleP2P(update: any): Promise<string | null> {
  const cb = update?.callback_query;
  if (typeof cb?.data !== 'string' || !cb.data.startsWith('pp:') || !cb.message) return null;
  const [, op, id] = cb.data.split(':');
  const chatId = String(cb.message.chat.id);
  const answer = (text = '') => telegram('answerCallbackQuery', { callback_query_id: cb.id, ...(text ? { text } : {}) });
  const b = id ? await loadGuestBooking(id) : null;
  // The platform owner: ok / re / ban. The restaurant's own chats (only for money sent to the restaurant's card): ok / no.
  const owner = (await ownerChats()).includes(chatId);
  const state0 = !owner && b ? await p2pState(id) : null;
  const restaurant = !owner && !!b && state0?.payee === 'restaurant' && (await restaurantChats(b.restaurant_id)).includes(chatId);
  if (!id || (owner ? !['ok', 're', 'ban', 'no'].includes(op) : !restaurant || !['ok', 'no'].includes(op))) {
    await answer('Ruxsat yo‘q.');
    return 'p2p_denied';
  }
  if (!b || b.status !== 'pending' || b.deposit_status !== 'p2p_review') {
    await answer('Holat allaqachon o‘zgargan.');
    return 'p2p_stale';
  }
  const done = async (label: string) => {
    await answer(label);
    // A receipt photo carries a caption; "To‘lov qildim" without a picture is a text message.
    if (cb.message.photo || cb.message.caption != null) await telegram('editMessageCaption', { chat_id: chatId, message_id: cb.message.message_id, caption: (String(cb.message.caption || '') + '\n\n' + label).slice(0, 1024), reply_markup: { inline_keyboard: [] } });
    else await telegram('editMessageText', { chat_id: chatId, message_id: cb.message.message_id, text: (String(cb.message.text || '') + '\n\n' + label).slice(0, 4096), reply_markup: { inline_keyboard: [] } });
  };
  const toGuest = (text: string) => (b.customer_chat ? telegram('sendMessage', { chat_id: b.customer_chat, text }) : null);
  if (op === 'ok') {
    if (!(await confirmP2P(id))) return (await answer('Holat allaqachon o‘zgargan.'), 'p2p_stale');
    await done('Tasdiqlandi — restoranga yuborildi');
    return 'p2p_confirmed';
  }
  if (op === 'no') {
    if (!(await rejectP2P(id))) return (await answer('Holat allaqachon o‘zgargan.'), 'p2p_stale');
    await done('Rad etildi — bron bekor qilindi');
    return 'p2p_rejected';
  }
  if (op === 're') {
    const state = await p2pState(id);
    await env.DB!.prepare("UPDATE bookings SET deposit_status='p2p_wait' WHERE id=? AND deposit_status='p2p_review'").bind(id).run();
    if (state) await saveState(id, { ...state, until: Date.now() + P2P_HOLD_MS });
    await done('Mijozdan aniq chek so‘raldi');
    await toGuest(customerText.again);
    return 'p2p_again';
  }
  await env.DB!.prepare("UPDATE bookings SET status='cancelled',deposit_status='p2p_fake' WHERE id=? AND deposit_status='p2p_review'").bind(id).run();
  const account = await env.DB!.prepare('SELECT telegram_chat_id FROM accounts WHERE id=?').bind(b.user_id).first<{ telegram_chat_id: string | null }>();
  await ban(guestKeys(b.phone, [b.customer_chat, account?.telegram_chat_id]), 'fake_receipt:' + id);
  await done('Soxta chek — bron bekor qilindi, raqam va Telegram bloklandi');
  await toGuest(customerText.fake);
  return 'p2p_banned';
}

/** Cron: a table held for a transfer that never came (no receipt in time) is released. */
export async function sweepP2P(now = Date.now()) {
  const rows = (await env.DB!.prepare("SELECT b.id,s.value FROM bookings b JOIN app_settings s ON s.key='p2p:'||b.id WHERE b.status='pending' AND b.deposit_status='p2p_wait' LIMIT 300").all<{ id: string; value: string }>()).results;
  let released = 0;
  for (const r of rows) {
    let until = 0;
    try {
      until = Number(JSON.parse(r.value).until) || 0;
    } catch {}
    if (until && until < now) {
      // cancelled_unpaid: status 'cancelled' + deposit_status 'expired' (app/payment-window.ts).
      const res = await env.DB!.prepare("UPDATE bookings SET status='cancelled',deposit_status='expired' WHERE id=? AND status='pending' AND deposit_status='p2p_wait'").bind(r.id).run();
      released += res.meta.changes ? 1 : 0;
      // The released table: the first guest waiting for that time is told (app/full-waitlist.ts); the guest too.
      if (res.meta.changes) {
        await bookingFreed(r.id);
        const { notifyCustomer } = await import('./telegram');
        await notifyCustomer(r.id, 'expired').catch(() => false);
      }
    }
  }
  return { released };
}
