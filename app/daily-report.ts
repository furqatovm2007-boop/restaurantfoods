import { env } from 'cloudflare:workers';
import { telegram, html } from './telegram';
import { chatLang, type Lang } from './bot-i18n';
import { platformOff } from './promos';
import { hallMoney } from './walkin';

/*
 * "Kunlik hisobot" — every evening at 23:30 Tashkent (Worker cron "30 18 * * *", build/sites-worker.ts) each
 * active restaurant's owner gets today's numbers in their own Telegram chat, in their bot language:
 *   bookings today (confirmed / completed / cancelled / no-show), guests who came, the money of today's booking
 *   pre-orders, orders and closed hall bills (cash desk / "+ Offline zakaz"), split by source (Bron / Yetkazib
 *   berish / Offline kassa) and by desk payment (Naqd / Karta / O‘tkazma), and the most ordered dish.
 * On by default; the owner switches it off in Restoranim ('dailyrep:<restaurantId>' = '0' in app_settings — no
 * migration). Sent once per restaurant and day ('dailyrep-sent:<id>:<date>', claimed first). Demo restaurants
 * and owners without a linked Telegram are skipped. "Sinov hisobotini yuborish" sends today's report at once.
 *
 * Financial data — the OWNER ONLY. The one recipient is resolved by reportRecipient(): restaurants.owner_id →
 * that account's own Telegram chat. Never restaurantChats() (the restaurant's shared chat + managers), never
 * restaurant_staff (hostess / waiter / chef / manager), never couriers or clients. The account must be an owner
 * ('restaurant_owner') or an admin and active, and the chat must be a private one (a positive id — group and
 * channel ids are negative, and everyone in a group would read it) that is not the restaurant's shared chat.
 * One message per restaurant and day (the cron's claim); the test button sends one message to that same chat.
 */
export const REPORT_CRON = '30 18 * * *';
const TZ = 5 * 3600000;
export const tashkentDay = (ms = Date.now()) => new Date(ms + TZ).toISOString().slice(0, 10);

export async function reportEnabled(restaurantId: string) {
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind('dailyrep:' + restaurantId).first<{ value: string }>();
  return row?.value !== '0';
}
export async function setReportEnabled(restaurantId: string, on: boolean, by: string) {
  await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by").bind('dailyrep:' + restaurantId, on ? '1' : '0', new Date().toISOString(), by).run();
}

export interface DayStats {
  date: string;
  total: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  noShow: number;
  pending: number;
  guests: number;
  revenue: number;
  orders: number;
  top: { name: string; quantity: number } | null;
  /** By source: Bron (pre-orders + hall bills of a booking) / Yetkazib berish (online orders) / Offline kassa. */
  bySource: { booking: number; delivery: number; walkIn: number };
  walkIns: number;
  /** Hall bills by payment: Naqd / Karta / O‘tkazma / onlayn (Payme, Click). */
  byPayment: { cash: number; card: number; transfer: number; online: number };
}
/** Today's numbers for one restaurant (Tashkent day). */
export async function dayStats(restaurantId: string, nowMs = Date.now()): Promise<DayStats> {
  const date = tashkentDay(nowMs);
  const from = new Date(Date.parse(date + 'T00:00:00+05:00')).toISOString(),
    to = new Date(Date.parse(date + 'T00:00:00+05:00') + 86400000).toISOString();
  const bookings = (await env.DB!.prepare('SELECT status,guests,preorder_items,preorder_total,checked_in_at FROM bookings WHERE restaurant_id=? AND date=?').bind(restaurantId, date).all<any>()).results;
  const orders = (await env.DB!.prepare("SELECT status,items,total FROM orders WHERE restaurant_id=? AND created_at>=? AND created_at<? AND status<>'cancelled'").bind(restaurantId, from, to).all<any>()).results;
  const hall = await hallMoney(restaurantId, from, to);
  const s: DayStats = { date, total: bookings.length, confirmed: 0, completed: 0, cancelled: 0, noShow: 0, pending: 0, guests: 0, revenue: 0, orders: orders.length, top: null, bySource: { booking: hall.booking, delivery: 0, walkIn: hall.walkIn }, walkIns: hall.walkInCount, byPayment: hall.pay };
  const dishes = new Map<string, number>();
  const count = (raw: string) => {
    let items: any[] = [];
    try {
      items = JSON.parse(raw || '[]');
    } catch {}
    for (const i of Array.isArray(items) ? items : []) {
      const id = String(i?.id || '');
      if (!id || id.startsWith('decor:') || id.startsWith('discount:') || !(Number(i.quantity) > 0)) continue;
      const name = String(i.name || '').trim();
      if (name) dishes.set(name, (dishes.get(name) || 0) + Number(i.quantity));
    }
  };
  for (const b of bookings) {
    if (b.status === 'confirmed') s.confirmed++;
    else if (b.status === 'completed') s.completed++;
    else if (b.status === 'cancelled') s.cancelled++;
    else if (b.status === 'no_show') s.noShow++;
    else if (b.status === 'pending') s.pending++;
    // Guests who came: a completed booking or one whose pass was scanned at the door.
    if (b.status === 'completed' || (b.checked_in_at && !['cancelled', 'no_show'].includes(b.status))) s.guests += Number(b.guests) || 0;
    if (!['cancelled', 'no_show'].includes(b.status)) {
      s.revenue += Number(b.preorder_total) || 0;
      s.bySource.booking += Number(b.preorder_total) || 0;
      count(b.preorder_items);
    }
  }
  for (const o of orders) {
    s.revenue += (Number(o.total) || 0) + platformOff(o.items); // a platform promo is paid by RestaurantFoods
    s.bySource.delivery += (Number(o.total) || 0) + platformOff(o.items);
    count(o.items);
  }
  // Closed hall bills (the cash desk and "+ Offline zakaz"; voided receipts excluded).
  s.revenue += hall.total;
  for (const i of hall.items) if (i.name) dishes.set(i.name, (dishes.get(i.name) || 0) + i.quantity);
  const best = [...dishes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  s.top = best ? { name: best[0], quantity: best[1] } : null;
  return s;
}

const money = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/[\s,]/g, ' ');
const TEXT: Record<Lang, (name: string, s: DayStats) => string> = {
  uz: (name, s) => [`<b>Kunlik hisobot — ${name}</b> (${s.date})`, `• Bronlar: ${s.total} ta (${s.completed} keldi, ${s.confirmed} tasdiqlangan, ${s.cancelled} bekor, ${s.noShow} kelmadi)`, `• Mehmonlar: ${s.guests} kishi`, `• Buyurtmalar summasi: ${money(s.revenue)} so‘m${s.orders ? ` (${s.orders} ta buyurtma)` : ''}`, `• Eng ko‘p buyurtma: ${s.top ? `${html(s.top.name)} × ${s.top.quantity}` : '—'}`, `• Manba: Bron ${money(s.bySource.booking)} · Yetkazib berish ${money(s.bySource.delivery)} · Offline kassa ${money(s.bySource.walkIn)} so‘m${s.walkIns ? ` (${s.walkIns} ta chek)` : ''}`, `• Kassa to‘lovi: Naqd ${money(s.byPayment.cash)} · Karta ${money(s.byPayment.card)} · O‘tkazma ${money(s.byPayment.transfer)}${s.byPayment.online ? ` · Onlayn ${money(s.byPayment.online)}` : ''} so‘m`].join('\n'),
  ru: (name, s) => [`<b>Отчёт за день — ${name}</b> (${s.date})`, `• Брони: ${s.total} (${s.completed} пришли, ${s.confirmed} подтверждены, ${s.cancelled} отменены, ${s.noShow} не пришли)`, `• Гости: ${s.guests}`, `• Сумма заказов: ${money(s.revenue)} сум${s.orders ? ` (заказов: ${s.orders})` : ''}`, `• Чаще всего заказывали: ${s.top ? `${html(s.top.name)} × ${s.top.quantity}` : '—'}`, `• Источник: Брони ${money(s.bySource.booking)} · Доставка ${money(s.bySource.delivery)} · Офлайн касса ${money(s.bySource.walkIn)} сум${s.walkIns ? ` (чеков: ${s.walkIns})` : ''}`, `• Оплата в кассе: Наличные ${money(s.byPayment.cash)} · Карта ${money(s.byPayment.card)} · Перевод ${money(s.byPayment.transfer)}${s.byPayment.online ? ` · Онлайн ${money(s.byPayment.online)}` : ''} сум`].join('\n'),
  en: (name, s) => [`<b>Daily report — ${name}</b> (${s.date})`, `• Bookings: ${s.total} (${s.completed} came, ${s.confirmed} confirmed, ${s.cancelled} cancelled, ${s.noShow} no-show)`, `• Guests: ${s.guests}`, `• Orders total: ${money(s.revenue)} UZS${s.orders ? ` (${s.orders} orders)` : ''}`, `• Most ordered: ${s.top ? `${html(s.top.name)} × ${s.top.quantity}` : '—'}`, `• Source: Bookings ${money(s.bySource.booking)} · Delivery ${money(s.bySource.delivery)} · Walk-in desk ${money(s.bySource.walkIn)} UZS${s.walkIns ? ` (${s.walkIns} receipts)` : ''}`, `• Desk payments: Cash ${money(s.byPayment.cash)} · Card ${money(s.byPayment.card)} · Transfer ${money(s.byPayment.transfer)}${s.byPayment.online ? ` · Online ${money(s.byPayment.online)}` : ''} UZS`].join('\n'),
};

/** The owner's own private Telegram chat — the only place the report may go (see the note at the top). */
export const OWNER_ROLES = ['restaurant_owner', 'admin'] as const;
export const privateChat = (chat: unknown) => /^[1-9]\d{0,19}$/.test(String(chat ?? '').trim());
export async function reportRecipient(restaurantId: string): Promise<{ ok: true; name: string; chat: string } | { ok: false; reason: 'no_restaurant' | 'not_owner' | 'not_linked' | 'not_private' }> {
  const r = await env.DB!.prepare("SELECT r.id,r.name,r.owner_id,r.telegram_chat_id AS shared,a.role,COALESCE(a.status,'active') AS status,a.telegram_chat_id AS chat FROM restaurants r LEFT JOIN accounts a ON a.id=r.owner_id WHERE r.id=?").bind(restaurantId).first<any>();
  if (!r) return { ok: false, reason: 'no_restaurant' };
  if (!r.owner_id || !(OWNER_ROLES as readonly string[]).includes(r.role) || r.status !== 'active') return { ok: false, reason: 'not_owner' };
  const chat = String(r.chat || '').trim();
  if (!chat) return { ok: false, reason: 'not_linked' };
  if (!privateChat(chat) || chat === String(r.shared || '').trim()) return { ok: false, reason: 'not_private' };
  return { ok: true, name: String(r.name || ''), chat };
}

/** Today's report to the owner's own chat. 'sent' only when the Bot API took it. */
export async function sendDailyReport(restaurantId: string, nowMs = Date.now()): Promise<'sent' | 'not_linked' | 'not_owner' | 'not_private' | 'failed'> {
  const who = await reportRecipient(restaurantId);
  if (!who.ok) return who.reason === 'no_restaurant' ? 'failed' : who.reason;
  const r = { name: who.name, chat: who.chat };
  const l = await chatLang(r.chat);
  const ok = await telegram('sendMessage', { chat_id: r.chat, text: TEXT[l](html(r.name), await dayStats(restaurantId, nowMs)), parse_mode: 'HTML' });
  return ok ? 'sent' : 'failed';
}

/** The 23:30 run: every active, non-demo restaurant with the report on and an owner in Telegram, once a day. */
export async function runDailyReports(nowMs = Date.now()) {
  const date = tashkentDay(nowMs);
  const rows = (await env.DB!.prepare("SELECT r.id FROM restaurants r JOIN accounts a ON a.id=r.owner_id WHERE r.status='active' AND COALESCE(r.is_demo,0)=0 AND r.id NOT LIKE 'rf-demo-%' AND a.role IN ('restaurant_owner','admin') AND COALESCE(a.status,'active')='active' AND COALESCE(a.telegram_chat_id,'')<>'' AND NOT EXISTS (SELECT 1 FROM app_settings s WHERE s.key='dailyrep:'||r.id AND s.value='0')").all<{ id: string }>()).results;
  let sent = 0;
  for (const { id } of rows) {
    const claim = await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,'sent',?,'cron') ON CONFLICT(key) DO NOTHING").bind(`dailyrep-sent:${id}:${date}`, new Date().toISOString()).run();
    if (!claim.meta.changes) continue;
    if ((await sendDailyReport(id, nowMs)) === 'sent') sent++;
  }
  return { sent, restaurants: rows.length };
}
