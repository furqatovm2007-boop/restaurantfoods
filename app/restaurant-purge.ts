import { env } from 'cloudflare:workers';
import { deleteMedia } from './media-store';
import { ApiError } from './http';
import { SHOWCASE_GONE_KEY, SHOWCASE_ID } from './mvp';

/*
 * "Butunlay o‘chirish" — the administrator's hard delete of a restaurant (test / demo venues), with everything
 * that belongs to it, in ONE D1 batch (children before the restaurant, so no foreign-key error can stop it half-way):
 *   bookings and their deposits, holds, payments, orders, table orders, reviews, waitlist, table service requests and
 *   alerts, live table states, cameras, menu, tables, peak rules, POS products and sales, Telegram links, staff;
 *   flower orders keep their own record but lose the link to the deleted booking;
 *   every app_settings record of the restaurant ('…:<restaurant>', '…:<restaurant>:…') and of its orders, bookings,
 *   dishes and service requests (kitchen states, handover PINs, decorations, hall layout, daily report, …), and its
 *   3D / 360° request in 'hall3d-leads'.
 * Then its photos and 3D models are removed from R2 (best effort: a missing file never blocks the delete).
 * The owner's own "Restoranni o‘chirish" stays a soft delete (status 'deleted', history kept).
 */
const CHILDREN = [
  'deposits',
  'payments',
  'table_holds',
  'bookings',
  'orders',
  'table_orders',
  'reviews',
  'waitlist',
  'service_requests',
  'service_alerts',
  'table_live_status',
  'camera_feeds',
  'camera_keys',
  'menu',
  'restaurant_tables',
  'peak_rules',
  'pos_sales',
  'pos_products',
  'telegram_links',
  'restaurant_staff',
] as const;

/** Whose id app_settings keys end with ('<kind>:<id>', '<kind>:b:<booking>', '<kind>:h:<table order>'). */
const SETTING_OWNERS = [
  ['orders', ''],
  ['bookings', ''],
  ['bookings', 'b:'],
  ['menu', ''],
  ['service_requests', ''],
  ['table_orders', ''],
  ['table_orders', 'h:'],
] as const;

/** R2 keys ('photos/<uuid>.jpg', 'models/<uuid>.glb') named in any text (image links, galleries, JSON settings). */
export function mediaKeys(...texts: unknown[]): string[] {
  const out = new Set<string>();
  for (const t of texts) {
    const s = typeof t === 'string' ? t : t == null ? '' : JSON.stringify(t);
    for (const m of s.matchAll(/key=((?:photos|models)(?:%2F|\/)[a-f0-9-]{36}\.(?:jpg|png|webp|glb))/gi)) out.add(decodeURIComponent(m[1]));
    // Folder keys (restaurants/<id>/…, menu/<id>/…, decorations/<id>/…) and private P2P receipts (p2p state).
    for (const m of s.matchAll(/key=((?:restaurants|menu|decorations)(?:%2F|\/)[A-Za-z0-9_-]{1,80}(?:%2F|\/)[a-f0-9-]{36}\.(?:jpg|png|webp))/gi)) out.add(decodeURIComponent(m[1]));
    for (const m of s.matchAll(/"receiptKey":"(receipts\/[A-Za-z0-9_-]{1,80}\.(?:jpg|png|webp))"/g)) out.add(m[1]);
  }
  return [...out];
}

export const isDemoRestaurant = (r: { id: string; is_demo?: number | null; name?: string | null }) => !!r.is_demo || String(r.id).startsWith('rf-demo-') || /^\[DEMO\]/i.test(String(r.name || ''));

export async function purgeRestaurant(id: string, actorId: string) {
  const r = await env.DB!.prepare('SELECT id,name,image_url,gallery,is_demo FROM restaurants WHERE id=?').bind(id).first<any>();
  if (!r) throw new ApiError(404, 'Restoran topilmadi.');
  // Files first collected (the rows that name them are about to go).
  const [menu, tables, settings] = await Promise.all([
    env.DB!.prepare('SELECT image_url FROM menu WHERE restaurant_id=?').bind(id).all<any>(),
    env.DB!.prepare('SELECT image_url,view_url FROM restaurant_tables WHERE restaurant_id=?').bind(id).all<any>(),
    env.DB!.prepare("SELECT value FROM app_settings WHERE key LIKE '%:'||?1 OR key LIKE '%:'||?1||':%' OR key IN (SELECT 'dish3d:'||id FROM menu WHERE restaurant_id=?1) OR key IN (SELECT 'p2p:'||id FROM bookings WHERE restaurant_id=?1)").bind(id).all<any>(),
  ]);
  const keys = mediaKeys(r.image_url, r.gallery, ...menu.results.map((m) => m.image_url), ...tables.results.flatMap((t) => [t.image_url, t.view_url]), ...settings.results.map((s) => s.value));
  const owned = (col = 'restaurant_id') => `${col}=?1`;
  const stmts: any[] = [
    // Settings of the restaurant and of its orders / bookings / dishes / service requests.
    // One statement per kind of owner: D1 refuses a SELECT with more than 5 UNION terms ("too many terms in compound
    // SELECT"), which plain SQLite accepts.
    env.DB!.prepare("DELETE FROM app_settings WHERE key LIKE '%:'||?1 OR key LIKE '%:'||?1||':%'").bind(id),
    ...SETTING_OWNERS.map(([t, prefix]) => env.DB!.prepare(`DELETE FROM app_settings WHERE substr(key,instr(key,':')+1) IN (SELECT '${prefix}'||id FROM ${t} WHERE restaurant_id=?1)`).bind(id)),
    env.DB!.prepare('UPDATE flower_orders SET booking_id=NULL WHERE booking_id IN (SELECT id FROM bookings WHERE restaurant_id=?1)').bind(id),
    ...CHILDREN.map((t) => env.DB!.prepare(`DELETE FROM ${t} WHERE ${owned()}`).bind(id)),
    env.DB!.prepare('DELETE FROM restaurants WHERE id=?1').bind(id),
    env.DB!.prepare('INSERT INTO admin_audit (id,actor_id,target_id,action,details,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(), actorId, id, 'restaurant-purge', JSON.stringify({ name: r.name, demo: isDemoRestaurant(r), files: keys.length }), new Date().toISOString()),
  ];
  // The sample restaurant would be created again by the next catalogue read: remembered as gone (the other demos stay listed).
  if (id === SHOWCASE_ID) stmts.push(env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,'1',?,?) ON CONFLICT(key) DO UPDATE SET value='1',updated_at=excluded.updated_at,updated_by=excluded.updated_by").bind(SHOWCASE_GONE_KEY, new Date().toISOString(), actorId));
  await env.DB!.batch(stmts);
  // Its 3D / 360° request in the admin's list.
  const leads = await env.DB!.prepare("SELECT value FROM app_settings WHERE key='hall3d-leads'").first<{ value: string }>();
  if (leads) {
    try {
      const list = JSON.parse(leads.value);
      if (Array.isArray(list) && list.some((l: any) => l?.restaurantId === id))
        await env.DB!.prepare("UPDATE app_settings SET value=? WHERE key='hall3d-leads'").bind(JSON.stringify(list.filter((l: any) => l?.restaurantId !== id))).run();
    } catch {}
  }
  // Photos and 3D models (best effort).
  let files = 0;
  // R2 and, when configured, the Supabase Storage fallback (app/media-store.ts).
  if (keys.length) files = await deleteMedia(...keys);
  return { ok: true, id, name: r.name as string, files };
}

/** Every demo / test restaurant ("rf-demo-*", is_demo, "[DEMO] …"), purged one by one. */
export async function purgeDemoRestaurants(actorId: string) {
  const rows = (await env.DB!.prepare("SELECT id,name,is_demo FROM restaurants WHERE COALESCE(is_demo,0)=1 OR id LIKE 'rf-demo-%' OR name LIKE '[DEMO]%'").all<any>()).results;
  const done: string[] = [];
  for (const r of rows) {
    await purgeRestaurant(r.id, actorId);
    done.push(r.name);
  }
  return { ok: true, count: done.length, names: done };
}
