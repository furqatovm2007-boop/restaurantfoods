import { env } from 'cloudflare:workers';
import { identity } from '../../access';
import { ApiError, json, failure, body, text, throttle } from '../../http';
import { restaurantAccess } from '../../staff';
import { telegram, html } from '../../telegram';
import { adminChats } from '../../health';
import { PACKAGES, HALL3D_USD_PER_M2, PANO_TIERS, PANO_EXTRA_USD, addLead, leadsOf, markLead, hall3dOf, saveHall3d } from '../../hall-layout';
export const dynamic = 'force-dynamic';

/*
 * 3D hall (VIP, one-time service).
 *  GET  ?restaurantId — owner/admin: the restaurant's 3D state and its open request; admin without an id: all requests.
 *  POST lead — owner: a request (package, phone, note) → admin panel + the administrator's Telegram.
 *  POST set  — admin: switch the 3D hall on/off and attach the prepared model / configuration.
 *  POST mark — admin: request handled / reopened.
 */

export async function GET(request: Request) {
  try {
    const u = await identity();
    if (!u) throw new ApiError(401, 'Avval akkauntingizga kiring.');
    const id = new URL(request.url).searchParams.get('restaurantId');
    if (!id) {
      if (u.role !== 'admin') throw new ApiError(403, 'Faqat administrator uchun.');
      return json({ leads: await leadsOf(), packages: PACKAGES, usdPerM2: HALL3D_USD_PER_M2, panoTiers: PANO_TIERS, panoExtra: PANO_EXTRA_USD });
    }
    await restaurantAccess(text(id), u, 'owner');
    const [hall, leads] = await Promise.all([hall3dOf(text(id)), leadsOf()]);
    return json({ hall3d: u.role === 'admin' ? hall : { enabled: hall.enabled }, lead: leads.find((l) => l.restaurantId === id && l.status === 'new') || null, leads: leads.filter((l) => l.restaurantId === id && l.status === 'new'), packages: PACKAGES, usdPerM2: HALL3D_USD_PER_M2, panoTiers: PANO_TIERS, panoExtra: PANO_EXTRA_USD });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    const b = await body(request),
      u = await identity();
    if (!u) throw new ApiError(401, 'Avval akkauntingizga kiring.');
    if (b.action === 'lead') {
      const restaurantId = text(b.restaurantId);
      const { r } = await restaurantAccess(restaurantId, u, 'owner');
      await throttle('hall3d-lead:' + u.userId, 10);
      const name = String(r.name || 'Restoran');
      // The owner's phone: typed in the form, else the account's verified / Telegram phone, else the restaurant's.
      const acc = await env.DB!.prepare('SELECT name,contact_phone,telegram_phone FROM accounts WHERE id=?').bind(u.userId).first<{ name: string; contact_phone: string | null; telegram_phone: string | null }>();
      const phone = (typeof b.phone === 'string' && b.phone.trim()) || acc?.contact_phone || acc?.telegram_phone || r.phone || '';
      const lead = await addLead({ restaurantId, restaurantName: name, ownerId: u.userId, service: b.service, area: b.area, tables: b.tables, phone, note: b.note });
      const what = lead.package === 'pano360' ? `🔄 360° stol ko‘rinishi — ${lead.tables} ta stol` : `🧊 3D zal yaratish — ${lead.area} m² × $${HALL3D_USD_PER_M2}`;
      const msg = [`✨ <b>3D / 360° uchun yangi ariza</b>`, `🏢 ${html(name)}`, `👤 ${html(acc?.name || '')} · 📱 ${html(lead.phone || '—')}`, what, `💵 <b>$${(lead.usd || 0).toLocaleString('en-US')}</b>`, ...(lead.note ? [`📝 ${html(lead.note)}`] : []), 'Admin panel → 3D / 360° arizalar'].join('\n');
      for (const chat_id of await adminChats()) await telegram('sendMessage', { chat_id, text: msg, parse_mode: 'HTML' });
      return json({ ok: true, lead }, 201);
    }
    if (u.role !== 'admin') throw new ApiError(403, 'Faqat administrator uchun.');
    if (b.action === 'set') {
      const restaurantId = text(b.restaurantId);
      if (!(await env.DB!.prepare('SELECT 1 FROM restaurants WHERE id=?').bind(restaurantId).first())) throw new ApiError(404, 'Restoran topilmadi.');
      return json({ ok: true, hall3d: await saveHall3d(restaurantId, b.enabled === true, b.config, u.userId) });
    }
    if (b.action === 'mark') return json({ ok: true, lead: await markLead(text(b.id), b.status === 'new' ? 'new' : 'done', u.userId) });
    throw new ApiError(400, 'Noma’lum amal.');
  } catch (e) {
    return failure(e);
  }
}
