import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { adminId, audit } from './account-admin';
import { mediaKeys } from './restaurant-purge';
import { deleteMedia } from './media-store';

/*
 * "Tozalash" (Admin → Sozlamalar): the platform goes back to one administrator and the DEMO restaurants. The same
 * list of tables as scripts/reset_to_production.sql, but started by the main administrator from the site, after seeing
 * the counts and typing the word; DEMO restaurants keep their row, menu, tables and settings.
 *   resetPreview()  what would be deleted (nothing is written);
 *   resetPlatform() one D1 batch: everything or nothing; accounts go last. Photos are removed after it (best effort).
 * Kept: the main admin's account, sessions and cards; platform settings (keys without ':'), blog, admin_audit.
 */
export const RESET_WORD = 'TOZALASH';
const IS_DEMO = "(COALESCE(is_demo,0)=1 OR id LIKE 'rf-demo-%' OR name LIKE '[DEMO]%')";
const DEMO_IDS = `(SELECT id FROM restaurants WHERE ${IS_DEMO})`;
// Children before their parents (deposits -> bookings -> restaurants).
const ALL_ROWS = [
  'deposits', 'payments', 'table_holds', 'bookings', 'orders', 'table_orders', 'reviews', 'waitlist', 'service_requests', 'service_alerts',
  'table_live_status', 'camera_feeds', 'camera_keys', 'peak_rules', 'pos_sales', 'pos_products', 'telegram_links', 'restaurant_staff',
  'flower_orders', 'flowers', 'penalties', 'promo_codes', 'ai_quota', 'access_requests', 'account_invites', 'booking_phone_otps',
  'otp_challenges', 'sms_cooldowns', 'rate_limits', 'telegram_logins', 'telegram_user_links',
] as const;
// Settings of one restaurant / user / order / chat have ':' in the key; the platform's own ones do not.
const SETTINGS_GONE = `(instr(key,':')>0 OR key='hall3d-leads') AND key<>'tg:setup' AND key NOT LIKE 'tg:sync-old-users:%' AND key NOT LIKE 'health:%'
 AND key<>'theme:'||?1 AND key NOT IN (SELECT 'tglang:'||telegram_chat_id FROM accounts WHERE id=?1 AND telegram_chat_id IS NOT NULL)
 AND NOT EXISTS (SELECT 1 FROM restaurants d WHERE (COALESCE(d.is_demo,0)=1 OR d.id LIKE 'rf-demo-%' OR d.name LIKE '[DEMO]%') AND (app_settings.key LIKE '%:'||d.id OR app_settings.key LIKE '%:'||d.id||':%'))
 AND key NOT IN (SELECT 'dish3d:'||id FROM menu WHERE restaurant_id IN ${DEMO_IDS})`;

const mainOnly = (actor: string) => {
  if (actor !== adminId) throw new ApiError(403, 'Bu amalni faqat asosiy administrator bajara oladi.');
};

export async function resetPreview() {
  const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const n = await env.DB!.prepare(
    `SELECT (SELECT COUNT(*) FROM accounts WHERE id<>?1) AS users,(SELECT COUNT(*) FROM restaurants WHERE NOT ${IS_DEMO}) AS restaurants,(SELECT COUNT(*) FROM restaurants WHERE ${IS_DEMO}) AS demos,
     (SELECT COUNT(*) FROM bookings) AS bookings,(SELECT COUNT(*) FROM bookings WHERE status IN ('pending','confirmed','seated') AND date>=?2) AS upcoming,(SELECT COUNT(*) FROM orders) AS orders,
     (SELECT COUNT(*) FROM deposits WHERE state='paid')+(SELECT COUNT(*) FROM app_settings WHERE key LIKE 'p2p:%' AND json_valid(value) AND json_extract(value,'$.paid')>0) AS paid`,
  ).bind(adminId, today).first<Record<string, number>>();
  const names = (await env.DB!.prepare(`SELECT name FROM restaurants WHERE NOT ${IS_DEMO} ORDER BY name LIMIT 100`).all<{ name: string }>()).results.map((r) => r.name);
  const v = (k: string) => Number(n?.[k]) || 0;
  return { users: v('users'), restaurants: v('restaurants'), demos: v('demos'), bookings: v('bookings'), upcoming: v('upcoming'), orders: v('orders'), paid: v('paid'), names };
}

export async function resetPlatform(actor: string, confirm: unknown, seen: { users?: unknown; restaurants?: unknown }) {
  mainOnly(actor);
  if (confirm !== RESET_WORD) throw new ApiError(400, 'Tasdiqlash uchun TOZALASH deb yozing.');
  if (!(await env.DB!.prepare('SELECT 1 FROM accounts WHERE id=?').bind(adminId).first())) throw new ApiError(409, 'Administrator hisobi topilmadi. Hech narsa o‘chirilmadi.');
  const now = await resetPreview();
  // Someone joined since the numbers were shown: show them again first.
  if (seen.users !== now.users || seen.restaurants !== now.restaurants) throw new ApiError(409, 'Ma’lumotlar o‘zgardi. Ro‘yxatni qayta ko‘rib chiqing.');
  const db = env.DB!;
  const [rest, menu, tables, settings, kept] = await Promise.all([
    db.prepare(`SELECT image_url,gallery FROM restaurants WHERE NOT ${IS_DEMO}`).all<any>(),
    db.prepare(`SELECT image_url FROM menu WHERE restaurant_id NOT IN ${DEMO_IDS}`).all<any>(),
    db.prepare(`SELECT image_url,view_url FROM restaurant_tables WHERE restaurant_id NOT IN ${DEMO_IDS}`).all<any>(),
    db.prepare(`SELECT value FROM app_settings WHERE ${SETTINGS_GONE}`).bind(adminId).all<any>(),
    db.prepare(`SELECT image_url AS a,gallery AS b FROM restaurants WHERE ${IS_DEMO} UNION ALL SELECT image_url,'' FROM menu WHERE restaurant_id IN ${DEMO_IDS}`).all<any>(),
  ]);
  const text = (rows: any[]) => rows.flatMap((r) => Object.values(r));
  const keep = new Set(mediaKeys(...text(kept.results)));
  const keys = mediaKeys(...text(rest.results), ...text(menu.results), ...text(tables.results), ...text(settings.results)).filter((k) => !keep.has(k));
  const bare = adminId.replace(/^sb:/, '');
  await db.batch([
    db.prepare(`DELETE FROM app_settings WHERE ${SETTINGS_GONE}`).bind(adminId),
    ...ALL_ROWS.map((t) => db.prepare(`DELETE FROM ${t}`)),
    db.prepare(`DELETE FROM menu WHERE restaurant_id NOT IN ${DEMO_IDS}`),
    db.prepare(`DELETE FROM restaurant_tables WHERE restaurant_id NOT IN ${DEMO_IDS}`),
    db.prepare(`DELETE FROM restaurants WHERE NOT ${IS_DEMO}`),
    db.prepare('UPDATE restaurants SET owner_id=?1 WHERE owner_id IS NOT NULL AND owner_id<>?1').bind(adminId),
    db.prepare('DELETE FROM payment_cards WHERE user_id<>?').bind(adminId),
    db.prepare('DELETE FROM telegram_sessions WHERE user_id<>?').bind(adminId),
    // persistent_sessions and the cutoffs hold the Supabase id without 'sb:'.
    db.prepare('DELETE FROM persistent_sessions WHERE user_id NOT IN (?,?)').bind(adminId, bare),
    db.prepare('DELETE FROM account_session_cutoffs WHERE user_id NOT IN (?,?)').bind(adminId, bare),
    db.prepare('DELETE FROM accounts WHERE id<>?').bind(adminId),
    audit(actor, 'platform', 'platform-reset', { users: now.users, restaurants: now.restaurants, bookings: now.bookings, orders: now.orders, names: now.names }),
  ]);
  if (keys.length) for (let i = 0; i < Math.min(keys.length, 3000); i += 500) await deleteMedia(...keys.slice(i, i + 500)).catch(() => 0);
  return { ok: true, users: now.users, restaurants: now.restaurants };
}
