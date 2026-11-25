import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { telegram, site } from './telegram';
import { botUsername } from './telegram-login';
import { hashInvite, audit } from './account-admin';
import { STAFF_ROLES } from './staff';

/*
 * Restaurant staff (hostess / waiter / manager) without email:
 *  - accountByContact: the owner types the person's phone (+998…), Telegram ID or email;
 *  - one-time invite link https://t.me/<bot>?start=stf_<token> for a chosen role (7 days). Only the token's hash
 *    is stored (account_invites, role "staff:<role>", email "staff:<restaurantId>"). Making a new link revokes
 *    the restaurant's unused one. The first person who opens it in Telegram claims it (accepted_by, one atomic
 *    UPDATE), so a second person can never use the same link; then they become that restaurant's staff.
 */
export const STAFF_INVITE_DAYS = 7;
export const MAX_STAFF = 30;
const tag = (restaurantId: string) => 'staff:' + restaurantId;
const LABEL: Record<string, string> = { chef: 'oshpaz', hostess: 'hostess', waiter: 'ofitsiant', manager: 'menejer' };

/** The active account behind a phone number, a Telegram ID or an email; null when none. */
export async function accountByContact(contact: unknown): Promise<{ id: string; role: string } | null> {
  const raw = typeof contact === 'string' ? contact.trim().slice(0, 120) : '';
  if (!raw) throw new ApiError(400, 'Telefon raqami yoki Telegram ID kiriting.');
  const digits = raw.replace(/\D/g, '');
  if (raw.includes('@') && raw.includes('.')) return env.DB!.prepare("SELECT id,role FROM accounts WHERE lower(email)=? AND status='active' ORDER BY created_at DESC LIMIT 1").bind(raw.toLowerCase()).first<any>();
  if (raw.startsWith('@')) throw new ApiError(400, 'Telegram @username bo‘yicha qidirib bo‘lmaydi: telefon raqami yoki Telegram ID kiriting, yoki taklif havolasini yuboring.');
  if (/^\+?[\d\s()-]+$/.test(raw) && (digits.length === 9 || (digits.length === 12 && digits.startsWith('998')))) {
    const d = digits.length === 9 ? '998' + digits : digits;
    return env.DB!.prepare("SELECT id,role FROM accounts WHERE status='active' AND (phone IN (?1,?2) OR contact_phone IN (?1,?2) OR telegram_phone IN (?1,?2)) ORDER BY created_at DESC LIMIT 1").bind('+' + d, d).first<any>();
  }
  if (/^\d{5,15}$/.test(raw)) return env.DB!.prepare("SELECT id,role FROM accounts WHERE status='active' AND telegram_chat_id=? LIMIT 1").bind(raw).first<any>();
  throw new ApiError(400, 'Telefon raqami (+998…) yoki Telegram ID kiriting.');
}

/** A fresh one-time link for this restaurant and role; the previous unused link stops working. */
export async function createStaffInvite(actor: string, restaurantId: string, role: unknown) {
  if (!(STAFF_ROLES as readonly string[]).includes(role as string)) throw new ApiError(400, 'Rol noto‘g‘ri.');
  const bot = botUsername();
  if (!bot) throw new ApiError(503, 'Telegram bot sozlanmagan (TELEGRAM_BOT_USERNAME).');
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => abc[v % abc.length]).join('');
  const id = crypto.randomUUID(),
    now = Date.now(),
    expiresAt = new Date(now + STAFF_INVITE_DAYS * 86400000).toISOString();
  await env.DB!.batch([
    env.DB!.prepare('UPDATE account_invites SET revoked=1 WHERE email=? AND accepted_by IS NULL AND revoked=0').bind(tag(restaurantId)),
    env.DB!.prepare('INSERT INTO account_invites (id,token_hash,email,role,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?)').bind(id, await hashInvite(token), tag(restaurantId), 'staff:' + role, actor, new Date(now).toISOString(), expiresAt),
    audit(actor, restaurantId, 'staff-invite-created', { role }),
  ]);
  return { url: `https://t.me/${bot}?start=stf_${token}`, expiresAt };
}

/** "/start stf_<token>" in a private chat: this Telegram account joins the restaurant's staff. Null otherwise. */
export async function handleStaffInvite(update: any): Promise<string | null> {
  const msg = update?.message;
  const text = typeof msg?.text === 'string' ? msg.text : '';
  const m = /^\/start\s+stf_([A-Za-z0-9]{24})$/.exec(text.trim());
  if (!m || msg.chat?.type !== 'private' || !msg.from) return null;
  const chatId = String(msg.chat.id);
  const say = (t: string, markup?: unknown) => telegram('sendMessage', { chat_id: chatId, text: t, ...(markup ? { reply_markup: markup } : {}) });
  const inv = await env.DB!.prepare("SELECT id,role,email,created_by,expires_at,accepted_by,revoked FROM account_invites WHERE token_hash=? AND role LIKE 'staff:%'").bind(await hashInvite(m[1])).first<any>();
  if (!inv || inv.revoked || inv.accepted_by || Date.parse(inv.expires_at) < Date.now()) {
    await say('Bu taklif havolasi eskirgan yoki ishlatilgan. Restoran egasidan yangisini so‘rang.');
    return 'staff_invite_invalid';
  }
  const restaurantId = String(inv.email).slice('staff:'.length),
    role = String(inv.role).slice('staff:'.length);
  const r = await env.DB!.prepare("SELECT id,name,owner_id FROM restaurants WHERE id=? AND status<>'deleted'").bind(restaurantId).first<any>();
  if (!r || !(STAFF_ROLES as readonly string[]).includes(role)) {
    await say('Restoran topilmadi.');
    return 'staff_invite_invalid';
  }
  const own = 'tg:' + msg.from.id;
  let acc = await env.DB!.prepare('SELECT id,role,status FROM accounts WHERE telegram_chat_id=? OR id=? ORDER BY CASE WHEN telegram_chat_id=? THEN 0 ELSE 1 END LIMIT 1').bind(chatId, own, chatId).first<{ id: string; role: string; status: string }>();
  if (acc?.status === 'suspended') {
    await say('Akkaunt to‘xtatilgan. Administrator bilan bog‘laning.');
    return 'staff_invite_suspended';
  }
  if (acc && (acc.id === r.owner_id || acc.role === 'admin')) {
    await say('Restoran egasi yoki administratorni xodim qilib bo‘lmaydi.');
    return 'staff_invite_refused';
  }
  const count = (await env.DB!.prepare('SELECT COUNT(*) AS n FROM restaurant_staff WHERE restaurant_id=?').bind(restaurantId).first<{ n: number }>())?.n ?? 0;
  if (count >= MAX_STAFF) {
    await say('Bu restoranda xodimlar soni chegarasiga yetildi.');
    return 'staff_invite_full';
  }
  if (!acc) {
    const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ').slice(0, 80) || msg.from.username || 'Xodim';
    await env.DB!.prepare("INSERT INTO accounts (id,email,name,created_at,role,role_selected,phone,phone_verified,provider,contact_phone,contact_phone_verified,telegram_chat_id,preferred_language) VALUES (?,?,?,?,'customer',1,'',0,'telegram','',0,?,'uz')").bind(own, '', name, new Date().toISOString(), chatId).run();
    acc = { id: own, role: 'customer', status: 'active' };
  }
  // One use: the link is claimed first, so the same link never works for a second person.
  const claim = await env.DB!.prepare('UPDATE account_invites SET accepted_by=? WHERE id=? AND accepted_by IS NULL AND revoked=0').bind(acc.id, inv.id).run();
  if (!claim.meta.changes) {
    await say('Bu taklif havolasi allaqachon ishlatilgan.');
    return 'staff_invite_used';
  }
  await env.DB!.batch([
    env.DB!.prepare('INSERT INTO restaurant_staff (restaurant_id,user_id,role,created_by,created_at) VALUES (?,?,?,?,?) ON CONFLICT(restaurant_id,user_id) DO UPDATE SET role=excluded.role').bind(restaurantId, acc.id, role, inv.created_by, new Date().toISOString()),
    audit(inv.created_by, restaurantId, 'staff-invite-accepted', { role, user: acc.id }),
  ]);
  await say(`✅ Siz «${r.name}» restoraniga ${LABEL[role]} sifatida qo‘shildingiz!\nPastdagi tugma orqali xodim panelini oching.`, {
    inline_keyboard: [[{ text: '🚀 Panelni ochish', web_app: { url: site() + '/?source=tg_miniapp&lang=uz&go=' + encodeURIComponent('/manage') } }]],
  });
  return 'staff_invite_accepted';
}
