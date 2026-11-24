import { env } from 'cloudflare:workers';
import { identity } from '../../access';
import { ApiError, json, failure, body, text, throttle, clientIp, sameOrigin } from '../../http';
import { restaurantAccess } from '../../staff';
import { telegram, html, restaurantChats, prettyPhone, site } from '../../telegram';
import { banquetsOf, saveBanquets, cleanBanquet, OCCASION_UZ, type Banquet } from '../../banquets';
export const dynamic = 'force-dynamic';

/*
 * "Katta davra / Banket" (10–200 guests).
 *  POST { restaurantId, date, time, guests, occasion, budget?, comment?, name, phone }   a guest's inquiry (sign-in
 *       optional: a signed-in guest's Telegram is attached); the restaurant's chats (owner, its chat, managers)
 *       get every detail at once; anti-spam: 3 per network and 3 per phone an hour.
 *  GET  ?restaurantId=   (or none: every restaurant this person manages) — owner / manager
 *  POST { action: 'status', restaurantId, id, status: 'confirmed' | 'cancelled' } — owner / manager
 */
const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
const money = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/[\s,]/g, ' ') + ' so‘m';

async function managedPlaces(u: { userId: string; role?: string }) {
  if (u.role === 'admin') return (await env.DB!.prepare("SELECT id,name FROM restaurants WHERE status='active' LIMIT 200").all<{ id: string; name: string }>()).results;
  const own = (await env.DB!.prepare("SELECT id,name FROM restaurants WHERE owner_id=? AND status<>'deleted'").bind(u.userId).all<{ id: string; name: string }>()).results;
  const staff = (await env.DB!.prepare("SELECT r.id,r.name FROM restaurant_staff s JOIN restaurants r ON r.id=s.restaurant_id WHERE s.user_id=? AND s.role='manager'").bind(u.userId).all<{ id: string; name: string }>()).results;
  const out = new Map<string, string>();
  for (const r of [...own, ...staff]) out.set(r.id, r.name);
  return [...out].map(([id, name]) => ({ id, name }));
}

export async function GET(request: Request) {
  try {
    const u = await identity();
    if (!u) throw new ApiError(401, 'Avval kiring.');
    const rid = new URL(request.url).searchParams.get('restaurantId');
    let places: { id: string; name: string }[];
    if (rid) {
      const { r } = await restaurantAccess(text(rid), u, 'manager');
      places = [{ id: r.id, name: r.name }];
    } else places = await managedPlaces(u);
    const requests = [];
    for (const p of places) for (const q of await banquetsOf(p.id)) requests.push({ ...q, restaurantId: p.id, restaurantName: p.name, userId: undefined, chat: undefined });
    requests.sort((a, b) => (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1) || b.createdAt.localeCompare(a.createdAt));
    return json({ requests: requests.slice(0, 100) });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const b = await body(request);
    const restaurantId = text(b.restaurantId);
    if (b.action === 'status') {
      const u = await identity();
      await restaurantAccess(restaurantId, u, 'manager');
      const status = b.status === 'confirmed' ? 'confirmed' : b.status === 'cancelled' ? 'cancelled' : null;
      if (!status) throw new ApiError(400, 'Holat noto‘g‘ri.');
      const list = await banquetsOf(restaurantId);
      const q = list.find((x) => x.id === text(b.id));
      if (!q) throw new ApiError(404, 'So‘rov topilmadi.');
      Object.assign(q, { status, updatedAt: new Date().toISOString(), updatedBy: u!.userId });
      await saveBanquets(restaurantId, list);
      // The guest hears the answer in Telegram when their account is linked.
      if (q.chat) await telegram('sendMessage', { chat_id: q.chat, parse_mode: 'HTML', text: status === 'confirmed' ? `✅ <b>Banket so‘rovingiz tasdiqlandi</b>\n📅 ${q.date} · 🕒 ${q.time} · 👥 ${q.guests} kishi\nRestoran siz bilan bog‘lanadi.` : `❌ Banket so‘rovingiz bo‘yicha restoran bu sanada qabul qila olmaydi (📅 ${q.date}). Boshqa sanani tanlab ko‘ring.` }).catch(() => null);
      return json({ ok: true, status });
    }
    // A guest's inquiry.
    const r = await env.DB!.prepare("SELECT id,name,is_demo FROM restaurants WHERE id=? AND status='active'").bind(restaurantId).first<{ id: string; name: string; is_demo: number }>();
    if (!r) throw new ApiError(404, 'Restoran topilmadi.');
    const v = cleanBanquet(b, today());
    await throttle('banquet-ip:' + clientIp(request), 3, 3600000);
    await throttle('banquet-phone:' + v.phone, 3, 3600000);
    const u = await identity().catch(() => null);
    const acc = u ? await env.DB!.prepare('SELECT telegram_chat_id FROM accounts WHERE id=?').bind(u.userId).first<{ telegram_chat_id: string | null }>() : null;
    const chat = acc?.telegram_chat_id ? String(acc.telegram_chat_id) : null;
    const item: Banquet = { id: crypto.randomUUID(), ...v, userId: u?.userId || null, chat, status: 'new', createdAt: new Date().toISOString() };
    if (r.is_demo || r.id.startsWith('rf-demo-')) return json({ ok: true, demo: true, id: 'demo' }, 201);
    const list = await banquetsOf(restaurantId);
    list.unshift(item);
    await saveBanquets(restaurantId, list);
    const lines = [
      `🎉 <b>Banket so‘rovi — ${html(r.name)}</b>`,
      `📅 ${v.date} · 🕒 ${v.time}`,
      `👥 ${v.guests} kishi · ${html(OCCASION_UZ[v.occasion])}`,
      ...(v.budget ? [`💰 Byudjet: ${money(v.budget)} / kishi (≈ ${money(v.budget * v.guests)})`] : []),
      ...(v.comment ? [`💬 ${html(v.comment)}`] : []),
      `👤 ${html(v.name)} · 📞 ${html(prettyPhone(v.phone))}${chat ? ` · ✈️ <a href="tg://user?id=${encodeURIComponent(chat)}">Telegram</a>` : ''}`,
      `Javob berish: ${site()}/#/zakazlar`,
    ];
    let notified = false;
    for (const chat_id of await restaurantChats(restaurantId).catch(() => [] as string[])) if (await telegram('sendMessage', { chat_id, parse_mode: 'HTML', text: lines.join('\n'), disable_web_page_preview: true })) notified = true;
    return json({ ok: true, id: item.id, notified }, 201);
  } catch (e) {
    return failure(e);
  }
}
