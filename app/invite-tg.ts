import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { telegram, site } from './telegram';
import { botUsername } from './telegram-login';
import { assignRole, hashInvite, audit } from './account-admin';

/*
 * Partner invites through Telegram (sign-in by email is off in SIMPLE_MVP_MODE):
 * the admin picks the role (restaurant owner, courier, florist) and, for reference, whom it is for (phone or
 * name); the site makes a one-time link https://t.me/<bot>?start=inv_<token> (7 days). Whoever opens it in
 * Telegram gets that role on their Telegram account (made if new) — the same rules as a manual role change
 * (app/account-admin.ts assignRole; never an admin account) — and a button that opens their panel in the
 * Mini App. Only the hash of the token is stored (account_invites.token_hash); the row's email column keeps
 * the "for whom" note, prefixed "tg:".
 */
export const INVITE_DAYS = 7;
const ROLES = ['restaurant_owner', 'courier', 'florist'] as const;
const LABEL: Record<string, string> = { restaurant_owner: 'restoran egasi', courier: 'kuryer', florist: 'gulchi' };
const HOME: Record<string, string> = { restaurant_owner: '/stats', courier: '/courier', florist: '/florist' };

export async function createTelegramInvite(actor: string, role: unknown, note: unknown) {
  if (!ROLES.includes(role as any)) throw new ApiError(400, 'Profil turini tanlang.');
  const bot = botUsername();
  if (!bot) throw new ApiError(503, 'Telegram bot sozlanmagan (TELEGRAM_BOT_USERNAME).');
  const who = typeof note === 'string' ? note.trim().slice(0, 80) : '';
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => abc[v % abc.length]).join('');
  const id = crypto.randomUUID();
  await env.DB!.batch([
    env.DB!.prepare('INSERT INTO account_invites (id,token_hash,email,role,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?)').bind(id, await hashInvite(token), 'tg:' + who, role, actor, new Date().toISOString(), new Date(Date.now() + INVITE_DAYS * 86400000).toISOString()),
    audit(actor, id, 'invite-created', { role, via: 'telegram', who }),
  ]);
  return { url: `https://t.me/${bot}?start=inv_${token}` };
}

/** "/start inv_<token>" in a private chat: give the invited role to this Telegram account. Null for other updates. */
export async function handleTelegramInvite(update: any): Promise<string | null> {
  const msg = update?.message;
  const text = typeof msg?.text === 'string' ? msg.text : '';
  const m = /^\/start\s+inv_([A-Za-z0-9]{24})$/.exec(text.trim());
  if (!m || msg.chat?.type !== 'private' || !msg.from) return null;
  const chatId = String(msg.chat.id);
  const say = (t: string, markup?: unknown) => telegram('sendMessage', { chat_id: chatId, text: t, ...(markup ? { reply_markup: markup } : {}) });
  const inv = await env.DB!.prepare('SELECT id,role,created_by,expires_at,accepted_by,revoked FROM account_invites WHERE token_hash=?').bind(await hashInvite(m[1])).first<any>();
  if (!inv || inv.revoked || inv.accepted_by || Date.parse(inv.expires_at) < Date.now()) {
    await say('Bu taklif havolasi eskirgan yoki ishlatilgan. Administratordan yangisini so‘rang.');
    return 'invite_invalid';
  }
  const own = 'tg:' + msg.from.id;
  let acc = await env.DB!.prepare('SELECT id,role,status FROM accounts WHERE telegram_chat_id=? OR id=? ORDER BY CASE WHEN telegram_chat_id=? THEN 0 ELSE 1 END LIMIT 1').bind(chatId, own, chatId).first<{ id: string; role: string; status: string }>();
  if (acc?.status === 'suspended') {
    await say('Akkaunt to‘xtatilgan. Administrator bilan bog‘laning.');
    return 'invite_suspended';
  }
  if (!acc) {
    const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ').slice(0, 80) || msg.from.username || 'Hamkor';
    await env.DB!.prepare("INSERT INTO accounts (id,email,name,created_at,role,role_selected,phone,phone_verified,provider,contact_phone,contact_phone_verified,telegram_chat_id,preferred_language) VALUES (?,?,?,?,'customer',1,'',0,'telegram','',0,?,'uz')").bind(own, '', name, new Date().toISOString(), chatId).run();
    acc = { id: own, role: 'customer', status: 'active' };
  }
  // One use: claimed before the role changes, so the same link never works twice.
  const claim = await env.DB!.prepare('UPDATE account_invites SET accepted_by=? WHERE id=? AND accepted_by IS NULL AND revoked=0').bind(acc.id, inv.id).run();
  if (!claim.meta.changes) {
    await say('Bu taklif havolasi allaqachon ishlatilgan.');
    return 'invite_used';
  }
  try {
    await assignRole(inv.created_by, acc.id, inv.role);
  } catch (e) {
    await env.DB!.prepare('UPDATE account_invites SET accepted_by=NULL WHERE id=?').bind(inv.id).run();
    await say('Rolni berib bo‘lmadi: ' + ((e as Error).message || 'xato') + ' Administrator bilan bog‘laning.');
    return 'invite_failed';
  }
  await say(`✅ Siz RestaurantFoods’ga ${LABEL[inv.role]} sifatida qo‘shildingiz!\nPastdagi tugma orqali panelingizni oching.`, {
    inline_keyboard: [[{ text: '🚀 Panelni ochish', web_app: { url: site() + '/?source=tg_miniapp&lang=uz&go=' + encodeURIComponent(HOME[inv.role]) } }]],
  });
  return 'invite_accepted';
}
