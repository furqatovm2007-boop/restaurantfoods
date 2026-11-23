import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { assignRole, audit } from './account-admin';

/*
 * The administrator assigns a restaurant's owner by phone number (+998…), Telegram ID (the chat id the bot
 * saved when the person signed in) or email. A customer account found that way becomes a restaurant owner
 * (assignRole, audited); an owner stays an owner; admin, courier and florist accounts are refused.
 */
export async function ownerByContact(actor: string, contact: string): Promise<string> {
  const raw = String(contact || '').trim().slice(0, 120);
  if (!raw) throw new ApiError(400, 'Telefon, Telegram ID yoki email kiriting.');
  const digits = raw.replace(/\D/g, '');
  let a: any = null;
  if (raw.includes('@') && raw.includes('.')) {
    a = await env.DB!.prepare("SELECT id,role FROM accounts WHERE lower(email)=? AND status='active' ORDER BY created_at DESC LIMIT 1").bind(raw.toLowerCase()).first<any>();
  } else if (/^\+?[\d\s()-]+$/.test(raw) && (digits.length === 9 || (digits.length === 12 && digits.startsWith('998')))) {
    const d = digits.length === 9 ? '998' + digits : digits;
    a = await env.DB!.prepare("SELECT id,role FROM accounts WHERE status='active' AND (phone IN (?1,?2) OR contact_phone IN (?1,?2) OR telegram_phone IN (?1,?2)) ORDER BY created_at DESC LIMIT 1").bind('+' + d, d).first<any>();
  } else if (/^\d{5,15}$/.test(raw)) {
    a = await env.DB!.prepare("SELECT id,role FROM accounts WHERE status='active' AND telegram_chat_id=? LIMIT 1").bind(raw).first<any>();
  } else throw new ApiError(400, 'Telefon (+998…), Telegram ID yoki email kiriting.');
  if (!a) throw new ApiError(404, 'Bu ma’lumot bilan akkaunt topilmadi. Egasi avval Telegram orqali saytga kirsin.');
  if (a.role === 'restaurant_owner' || a.role === 'owner') return a.id;
  if (a.role !== 'customer') throw new ApiError(409, 'Bu akkaunt boshqa rolda (admin, kuryer yoki gulchi).');
  await assignRole(actor, a.id, 'restaurant_owner');
  return a.id;
}

/** Sets the restaurant's owner (admin only, audited). */
export async function setRestaurantOwner(actor: string, restaurantId: string, contact: string) {
  const r = await env.DB!.prepare("SELECT id,owner_id FROM restaurants WHERE id=? AND status<>'deleted'").bind(restaurantId).first<any>();
  if (!r) throw new ApiError(404, 'Restoran topilmadi.');
  const owner = await ownerByContact(actor, contact);
  await env.DB!.prepare('UPDATE restaurants SET owner_id=? WHERE id=?').bind(owner, restaurantId).run();
  await audit(actor, restaurantId, 'restaurant-owner', { from: r.owner_id || null, to: owner })?.run();
  return owner;
}
