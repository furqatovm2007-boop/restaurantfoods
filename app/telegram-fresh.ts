import { env } from 'cloudflare:workers';
import { telegram, FRESH_TEXT, freshKeyboard } from './telegram';
import { SUPER_ADMIN_TG_ID } from './mvp';
import { chatLang, langChosen, type Lang } from './bot-i18n';

/*
 * Fresh start for wiped / unknown Telegram users (after the pre-launch reset, scripts/reset_to_production.sql).
 * Runs first in the webhook (app/api/telegram/webhook/route.ts). In a PRIVATE chat, when the sender has no
 * RestaurantFoods account (or a Telegram-only account with no number at all):
 *  - an old inline button: answerCallbackQuery, then deleteMessage on that stale bot message (try/catch — Telegram
 *    refuses messages older than 48 h), then the fresh start;
 *  - any text or command (plain /start included): the fresh start.
 * Fresh start = the chat's cached bot state is cleared (the "old keyboard already removed" mark and a pending shared
 * contact; the chosen language is kept so the message is in it), then one message with the
 * “ Kontaktni yuborish” (request_contact) keyboard. The shared contact is handled by app/telegram.ts
 * (freshRegistered → upsertTelegramAccount): the user is signed up with a verified number and gets the Mini App.
 * Not touched: /start with a payload (site / Mini App login l_…, account link c_…, booking claim book_…, staff and
 * owner invites), shared contacts, web_app_data, groups and channels, and every known user. A bot cannot clear a
 * private chat's history, so nothing tries to.
 */
type Who = { id: number; language_code?: string } | undefined;
const known = async (chatId: string, strictPhone: boolean) => {
  const a = await env.DB!.prepare("SELECT id,COALESCE(contact_phone,'') AS cp,COALESCE(telegram_phone,'') AS tp,COALESCE(phone,'') AS p FROM accounts WHERE telegram_chat_id=?").bind(chatId).first<{ id: string; cp: string; tp: string; p: string }>();
  if (!a) return false;
  // A Telegram-only account without any number is asked again; site accounts keep their own verification flow.
  if (strictPhone && a.id.startsWith('tg:') && !a.cp && !a.tp && !a.p) return false;
  return true;
};
/**
 * A chat the platform writes work messages to without an account behind it: the configured administrator
 * (payment receipts) or a restaurant's own Telegram. Its buttons check the right to press them themselves.
 */
async function workChat(chatId: string) {
  if ([env.SUPER_ADMIN_TG_ID, SUPER_ADMIN_TG_ID, env.ADMIN_TELEGRAM_CHAT_ID].some((v) => v?.trim() === chatId)) return true;
  return !!(await env.DB!.prepare('SELECT 1 AS x FROM restaurants WHERE telegram_chat_id=?').bind(chatId).first());
}
async function langOf(chatId: string, from: Who): Promise<Lang> {
  if (await langChosen(chatId).catch(() => false)) return chatLang(chatId);
  const c = String(from?.language_code || '').slice(0, 2);
  return c === 'ru' ? 'ru' : c === 'en' ? 'en' : 'uz';
}
/** Clears the chat's cached bot state and sends the contact request. */
export async function freshStart(chatId: string, from: Who) {
  await env.DB!.prepare('DELETE FROM app_settings WHERE key IN (?,?)').bind('tgkbd-gone:' + chatId, 'tgcontact:' + chatId).run().catch(() => null);
  const l = await langOf(chatId, from);
  await telegram('sendMessage', { chat_id: chatId, text: FRESH_TEXT[l].ask, reply_markup: freshKeyboard(l) });
}
/** Returns what was done, or null when the update is not for the fresh start. */
export async function handleFreshStart(update: any): Promise<string | null> {
  const cb = update?.callback_query;
  if (cb) {
    const chat = cb.message?.chat;
    if (!chat || chat.type !== 'private' || !cb.from) return null;
    const chatId = String(chat.id);
    // Old buttons of a known user (bookings, staff, couriers…) keep working as before.
    if ((await known(chatId, false)) || (await workChat(chatId))) return null;
    await telegram('answerCallbackQuery', { callback_query_id: cb.id }).catch(() => null);
    try {
      await telegram('deleteMessage', { chat_id: chatId, message_id: cb.message.message_id });
    } catch {
      // Older than 48 h (or already gone): Telegram does not allow it; nothing else to do.
    }
    await freshStart(chatId, cb.from);
    return 'fresh_start_callback';
  }
  const msg = update?.message;
  if (!msg || msg.chat?.type !== 'private' || !msg.from || msg.from.is_bot) return null;
  if (msg.contact || msg.web_app_data) return null;
  const text = typeof msg.text === 'string' ? msg.text.trim() : '';
  if (!text) return null;
  // /start with a payload belongs to its own flow (login, link, booking claim, invites).
  if (/^\/start(@\w+)?\s+\S/.test(text)) return null;
  const chatId = String(msg.chat.id);
  if (await known(chatId, true)) return null;
  await freshStart(chatId, msg.from);
  return 'fresh_start';
}
