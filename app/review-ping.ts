import { env } from 'cloudflare:workers';
import { telegram, site } from './telegram';
import { chatLang, type Lang } from './bot-i18n';

/*
 * "Tashrifingiz qanday o'tdi?" in Telegram: about 2 hours after a guest's QR pass was scanned at the door
 * (bookings.checked_in_at), the bot asks once for 1–5 stars. A tap saves the verified review for that
 * restaurant (the same row as the site's review: one per guest and restaurant, updated by a later visit) and
 * links to the site to add a comment. From the Worker's cron (every 5 minutes); claimed first so two runs never
 * send it twice ('rateping:<bookingId>'); skipped for demo restaurants and guests who already reviewed it.
 */
const WINDOW = [120, 180]; // minutes after the check-in
const TEXT: Record<Lang, { ask: (r: string) => string; thanks: (n: number) => string; more: string; gone: string }> = {
  uz: { ask: (r) => `⭐ <b>${r}</b>: tashrifingiz qanday o‘tdi? Baholang:`, thanks: (n) => `Rahmat! Bahoyingiz: ${'⭐'.repeat(n)}`, more: '✍️ Izoh qoldirish', gone: 'Bu so‘rov endi faol emas.' },
  ru: { ask: (r) => `⭐ <b>${r}</b>: как прошёл ваш визит? Оцените:`, thanks: (n) => `Спасибо! Ваша оценка: ${'⭐'.repeat(n)}`, more: '✍️ Оставить отзыв', gone: 'Этот запрос больше не активен.' },
  en: { ask: (r) => `⭐ <b>${r}</b>: how was your visit? Rate it:`, thanks: (n) => `Thank you! Your rating: ${'⭐'.repeat(n)}`, more: '✍️ Add a comment', gone: 'This request is no longer active.' },
};
const esc = (s: string) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const CHAT = "COALESCE(NULLIF(a.telegram_chat_id,''),bc.value)";
const SELECT = `SELECT b.id,b.user_id,b.restaurant_id,b.checked_in_at,b.status,r.name AS restaurant_name,r.is_demo,${CHAT} AS chat,p.value AS ping,(SELECT 1 FROM reviews v WHERE v.restaurant_id=b.restaurant_id AND v.user_id=b.user_id) AS reviewed FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id LEFT JOIN accounts a ON a.id=b.user_id LEFT JOIN app_settings bc ON bc.key='bookchat:'||b.id LEFT JOIN app_settings p ON p.key='rateping:'||b.id `;
const claim = (id: string, value: string, only?: string) =>
  only
    ? env.DB!.prepare('UPDATE app_settings SET value=?,updated_at=? WHERE key=? AND value=?').bind(value, new Date().toISOString(), 'rateping:' + id, only).run()
    : env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'bot') ON CONFLICT(key) DO NOTHING").bind('rateping:' + id, value, new Date().toISOString()).run();

export async function runReviewPing(nowMs = Date.now()) {
  const from = new Date(nowMs - WINDOW[1] * 60000).toISOString(),
    to = new Date(nowMs - WINDOW[0] * 60000).toISOString();
  const due = await env.DB!.prepare(SELECT + "WHERE b.checked_in_at BETWEEN ? AND ? AND b.status IN ('confirmed','completed') AND p.value IS NULL LIMIT 200").bind(from, to).all<any>();
  let sent = 0;
  for (const b of due.results) {
    if (!b.chat || b.reviewed || b.is_demo || String(b.restaurant_id).startsWith('rf-demo-')) continue;
    if (!(await claim(b.id, 'sent')).meta.changes) continue;
    const t = TEXT[await chatLang(b.chat)];
    const ok = await telegram('sendMessage', {
      chat_id: b.chat,
      text: t.ask(esc(b.restaurant_name)),
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[1, 2, 3, 4, 5].map((n) => ({ text: `${n} ⭐`, callback_data: `rv:${n}:${b.id}` }))] },
    });
    if (ok) sent++;
  }
  return { sent };
}

/** A star tapped under the prompt: the verified review is saved (stars; the comment can be added on the site). */
export async function handleReviewPing(update: any): Promise<string | null> {
  const cb = update?.callback_query;
  if (typeof cb?.data !== 'string' || !cb.data.startsWith('rv:') || !cb.message) return null;
  const [, n, id] = cb.data.split(':');
  const stars = Number(n);
  const chatId = String(cb.message.chat.id);
  const t = TEXT[await chatLang(chatId)];
  const b = id ? await env.DB!.prepare(SELECT + 'WHERE b.id=?').bind(id).first<any>() : null;
  // Only the guest's own chat, for a visit that really took place, once.
  if (!b || String(b.chat) !== chatId || !b.checked_in_at || !(stars >= 1 && stars <= 5) || !(await claim(b.id, 'rated', 'sent')).meta.changes) {
    await telegram('answerCallbackQuery', { callback_query_id: cb.id, text: t.gone });
    return 'review_denied';
  }
  const now = new Date().toISOString();
  await env.DB!.prepare("INSERT INTO reviews (id,restaurant_id,user_id,stars,comment,created_at,updated_at) VALUES (?,?,?,?,'',?,?) ON CONFLICT(restaurant_id,user_id) DO UPDATE SET stars=excluded.stars,updated_at=excluded.updated_at").bind(crypto.randomUUID(), b.restaurant_id, b.user_id, stars, now, now).run();
  await telegram('answerCallbackQuery', { callback_query_id: cb.id });
  await telegram('editMessageReplyMarkup', { chat_id: chatId, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
  await telegram('sendMessage', { chat_id: chatId, text: t.thanks(stars), reply_markup: { inline_keyboard: [[{ text: t.more, url: `${site()}/#/bookings` }]] } });
  return 'review_saved';
}
