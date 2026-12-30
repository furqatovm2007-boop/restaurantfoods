import { env } from 'cloudflare:workers';
import { requireStock, stockMoved } from '../../../dish-stock';
import { identity } from '../../../access';
import { ApiError, json, failure, body, text, integer, phone, throttle, clientIp } from '../../../http';
import { intlPhone } from '../../../phone-codes';
import { banned, restricted, guestKeys, BAN_MESSAGE, STRIKE_MESSAGE } from '../../../guest-policy';
import { p2pEnabled, startP2P, payHelp } from '../../../p2p';
import { DEPOSIT_MIN, minAdvance } from '../../../deposits';
import { addGroupTables, GROUP_MAX_TABLES } from '../../../table-group';
import { interval, minutes, endMinuteSQL } from '../../../table-rules';
import { quoteBookingMeals } from '../../../booking-preorder';
import { decorationsOf, quoteDecorations } from '../../../decorations';
import { requireBooker } from '../../../booking-auth';
import { bookingPromo, findPromo, quietAt, quietOf } from '../../../promos';
import { bookingSlot, seatedWindow, SEATED_MESSAGE } from '../../../booking-rules';
import { openOnTables } from '../../../walkin';
import { notifyBooking, notifyCustomer } from '../../../telegram';
import { otherHold, releaseHolds } from '../../../holds';
import { walkinTables, WALKIN_ONLY } from '../../../hall-layout';
import { ensurePassCode, PASS_PREFIX } from '../../../booking-pass';
import { SIMPLE_MVP_MODE, MVP_CHECKOUT } from '../../../mvp';
import { botUsername, issueSession } from '../../../telegram-login';
import { sendBookingConfirmed } from '../../../telegram-menu';
import { expireUnpaidSoon } from '../../../payment-window';
export const dynamic = 'force-dynamic';

/*
 * One-click booking for SIMPLE_MVP_MODE (app/mvp.ts): time and guests, with name and phone from Telegram
 * (MVP_CHECKOUT "telegram"; typed in for "guest") — no card binding, online
 * deposit, SMS code or penalty texts. The table rules stay: the restaurant's hours, the table's seats, walk-in
 * tables, tables held or occupied right now and overlapping bookings are all refused as in /api/bookings.
 * Abuse guard instead of the code: same-origin JSON only, at most 5 bookings per phone and 10 per network an
 * hour. The booking is made under the Telegram account (a guest record by phone in "guest" mode).
 * The restaurant gets its Telegram card at once (Tasdiqlash / Joy band) and the guest a Telegram message
 * with the details and a map link; the restaurant's answer reaches the guest in Telegram too.
 * Demo restaurants run the same checks and answer with a sample pass, but nothing is saved or sent.
 */
export async function POST(request: Request) {
  try {
    if (!SIMPLE_MVP_MODE) throw new ApiError(404, 'Topilmadi.');
    // Expired unpaid holds never block this guest (app/payment-window.ts).
    await expireUnpaidSoon();
    const b = await body(request);
    // Telegram checkout: the signed-in Telegram account gives the name, the phone and the chat.
    const u = await identity().catch(() => null);
    // HARD GATE (app/booking-auth.ts), before anything is written: a client needs a real account with a Telegram
    // chat and the phone Telegram vouched for (401 TELEGRAM_AUTH_REQUIRED / 428 TELEGRAM_PHONE); only the
    // restaurant's staff and the administrator may book a walk-in without one; at most 3 active bookings.
    // No guest booking with a typed name and phone is ever made, whatever MVP_CHECKOUT says.
    const booker = await requireBooker(u, text(b.restaurantId));
    let name = '',
      contact = '';
    if (booker.staff) {
      name = text(b.name, 2, 60).replace(/\s+/g, ' ');
      contact = intlPhone(typeof b.phone === 'string' ? b.phone.replace(/[\s()-]/g, '') : b.phone);
    } else {
      // The number that works now: typed over the Telegram one when that SIM is off (+998 XX XXX XX XX only).
      const typedPhone = typeof b.phone === 'string' && b.phone.trim() ? phone(b.phone.replace(/[\s()-]/g, '')) : '';
      contact = typedPhone || booker.contactPhone || booker.telegramPhone || '';
      if (!/^\+\d{9,15}$/.test(contact)) throw new ApiError(428, 'TELEGRAM_PHONE');
      name = (booker.name || 'Mijoz').slice(0, 60);
    }
    void MVP_CHECKOUT;
    const restaurantId = text(b.restaurantId),
      date = text(b.date),
      slot = text(b.slot),
      endSlot = text(b.endSlot),
      guests = integer(b.guests, 1, 30),
      tableNumber = integer(b.tableNumber, 1, 50);
    await throttle('quick-booking:ip:' + clientIp(request), 10, 3600000);
    await throttle('quick-booking:phone:' + contact, 5, 3600000);
    bookingSlot(date, slot);
    const [start, end] = interval(slot, endSlot);
    const r = await env.DB!.prepare("SELECT * FROM restaurants WHERE id=? AND status='active'").bind(restaurantId).first<any>();
    if (!r || start < minutes(r.booking_open) || end > minutes(r.booking_close)) throw new ApiError(400, 'Vaqt restoran bron soatlariga mos emas.');
    const table = await env.DB!.prepare('SELECT id,seats FROM restaurant_tables WHERE restaurant_id=? AND number=? AND active=1').bind(restaurantId, tableNumber).first<any>();
    if (table && b.tableId != null && String(b.tableId) !== String(table.id)) throw new ApiError(409, 'Bu stol tanlangan restoranga tegishli emas. Sahifani yangilang.');
    // Several tables in one reservation (app/table-group.ts): the others come as extraTables [{number,id}].
    const extraRaw = Array.isArray(b.extraTables) ? b.extraTables.slice(0, GROUP_MAX_TABLES) : [];
    if (Array.isArray(b.extraTables) && b.extraTables.length > GROUP_MAX_TABLES - 1) throw new ApiError(400, `Bir bronda ko‘pi bilan ${GROUP_MAX_TABLES} ta stol.`);
    const extras: { id: string; number: number; seats: number }[] = [];
    for (const x of extraRaw) {
      const n = integer(x?.number, 1, 50);
      if (n === tableNumber || extras.some((e) => e.number === n)) throw new ApiError(400, 'Bir stol ikki marta tanlangan.');
      const t = await env.DB!.prepare('SELECT id,seats FROM restaurant_tables WHERE restaurant_id=? AND number=? AND active=1').bind(restaurantId, n).first<any>();
      if (!t || (x?.id != null && String(x.id) !== String(t.id))) throw new ApiError(409, `Stol #${n} bu restoranga tegishli emas. Sahifani yangilang.`);
      extras.push({ id: String(t.id), number: n, seats: Number(t.seats) || 0 });
    }
    const seatsTotal = (Number(table?.seats) || 0) + extras.reduce((s, t) => s + t.seats, 0);
    if (!table || guests > seatsTotal) throw new ApiError(400, extras.length ? `Tanlangan stollarda jami ${seatsTotal} o‘rin bor — mehmonlar sonini kamaytiring yoki yana stol qo‘shing.` : 'Stol mavjud emas yoki sig‘imi yetarli emas.');
    const walkins = await walkinTables(restaurantId);
    if (walkins.has(tableNumber) || extras.some((t) => walkins.has(t.number))) throw new ApiError(409, WALKIN_ONLY);
    const meals = Array.isArray(b.preorderItems) && b.preorderItems.length ? (await env.DB!.prepare('SELECT id,name,price,available FROM menu WHERE restaurant_id=? AND available=1').bind(restaurantId).all<any>()).results : [];
    const preorder = quoteBookingMeals(b.preorderItems, meals);
    await requireStock(restaurantId, preorder.items);
    // "Dekoratsiya" section: the guest's decorations (any categories, a quantity each, one note) are lines of
    // the same preorder — in the receipt, the prepayment, the Telegram card and the staff's Zakazlar.
    if (Array.isArray(b.decorations) && b.decorations.length) {
      const decor = quoteDecorations(await decorationsOf(restaurantId), b.decorations, b.decorationNote, Date.parse(`${date}T${String(slot).slice(0, 5)}:00+05:00`));
      preorder.items.push(...(decor.items as any[]));
      preorder.total += decor.total;
    }
    // "Aksiya va Promokodlar" (app/promos.ts): a promo code or Sokin soatlar — recorded on the booking and taken
    // off the bill (app/booking-pass.ts receiptTotals); a fixed amount keeps its minimum for the bill.
    let discount = 0,
      discountAmount = 0,
      discountMin = 0,
      discountReason = '',
      general: Awaited<ReturnType<typeof findPromo>> = null;
    if (typeof b.promoCode === 'string' && b.promoCode.trim()) {
      general = await bookingPromo(b.promoCode);
      if (!general) throw new ApiError(400, 'Bunday promokod topilmadi.');
      if (general.type === 'percent' && general.minOrder && preorder.total < general.minOrder) throw new ApiError(400, `Promokod ${general.minOrder.toLocaleString('ru-RU').replace(/[\s,]/g, ' ')} so‘mdan boshlab buyurtmalar uchun.`);
      discountReason = 'promo';
      if (general.type === 'amount') {
        discountAmount = general.value;
        discountMin = general.minOrder;
      } else discount = general.value;
    }
    const quiet = quietAt(await quietOf(restaurantId), Date.parse(`${date}T${String(slot).slice(0, 5)}:00+05:00`));
    if (quiet > discount && !discountAmount) {
      discount = quiet;
      discountReason = 'sokin';
      general = null;
    }
    const tablesAll = [tableNumber, ...extras.map((t) => t.number)];
    const summary = { restaurant: r.name, table: tableNumber, tables: tablesAll, seatsTotal, date, slot, endSlot, guests, name, phone: contact, preorderItems: preorder.items, preorderTotal: preorder.total, ...(discountReason ? { discount: { percent: discount, amount: discountAmount, minOrder: discountMin, reason: discountReason, ...(general ? { code: general.code } : {}) } } : {}) };
    // Demo: the whole flow on screen, nothing saved or sent.
    if (r.is_demo || restaurantId.startsWith('rf-demo-')) {
      const code = 'DEMO-' + crypto.randomUUID().slice(0, 8).toUpperCase();
      return json({ ok: true, demo: true, id: 'demo', passCode: code, passPayload: PASS_PREFIX + code, notified: false, ...summary }, 201);
    }
    // Anti-spam (app/guest-policy.ts): a banned phone / Telegram never books; 2 own cancellations in 7 days stop
    // 1-click booking — with the central card on, such a guest may still book by paying in advance.
    const tgChat = u ? (await env.DB!.prepare('SELECT telegram_chat_id FROM accounts WHERE id=?').bind(u.userId).first<{ telegram_chat_id: string | null }>())?.telegram_chat_id : null;
    const keys = guestKeys(contact, [tgChat]);
    if (await banned(keys)) throw new ApiError(403, BAN_MESSAGE);
    const strike = await restricted(keys);
    const prepay = await p2pEnabled(restaurantId);
    if (strike && !prepay) throw new ApiError(403, STRIKE_MESSAGE);
    // Prepayment to the central card (app/p2p.ts). The bill: the pre-ordered dishes (or the deposit itself when
    // nothing is ordered). The least the guest may send now: the restaurant's deposit, 50 000 after strikes,
    // else the step for this bill (minAdvance: 50 000, 100 000, 200 000…) or the whole bill when it is smaller — the guest picks full or an advance. 0 = no payment.
    // Several tables: the default advance grows with them (50 000 × tables).
    const required = Math.max(Number(r.deposit_amount) || 0, strike ? DEPOSIT_MIN : 0, extras.length ? DEPOSIT_MIN * tablesAll.length : 0);
    const amount = prepay ? Math.max(preorder.total, required) : 0;
    const minDeposit = Math.min(amount, Math.max(required, minAdvance(amount)));
    let userId = u?.userId || '';
    if (!userId) {
      /*
       * A guest record of this browser (not of the phone number: the number is not verified, so another
       * browser typing the same number never sees these bookings). The browser gets a site session (HttpOnly
       * cookie, 30 days, only the hash kept), so "Profil / Bronlarim" shows the bookings without a password;
       * signing in with Telegram later moves them to that account (app/telegram-login.ts adoptGuest).
       */
      userId = 'guest:' + crypto.randomUUID();
      await env.DB!.prepare("INSERT INTO accounts (id,email,name,created_at,role,role_selected,provider,contact_phone) VALUES (?,'',?,?,'customer',1,'guest',?)").bind(userId, name, new Date().toISOString(), contact).run();
    } else if (userId.startsWith('guest:')) {
      await env.DB!.prepare('UPDATE accounts SET name=?,contact_phone=? WHERE id=?').bind(name, contact, userId).run();
    }
    if (await otherHold(restaurantId, tablesAll, date, start, end, userId)) throw new ApiError(409, 'Bu stol ayni vaqtda boshqa mehmon tomonidan band qilindi. Boshqa stol yoki vaqtni tanlang.');
    if (seatedWindow(date, slot) && (await env.DB!.prepare("SELECT 1 FROM table_live_status WHERE restaurant_id=? AND table_number IN (SELECT value FROM json_each(?)) AND status='occupied' AND updated_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-20 minutes')").bind(restaurantId, JSON.stringify(tablesAll)).first())) throw new ApiError(409, SEATED_MESSAGE);
    // An open hall bill ("+ Offline zakaz" / the cash desk) keeps the table Band however long the guests stay.
    if (seatedWindow(date, slot) && (await openOnTables(restaurantId, tablesAll.map(Number)))) throw new ApiError(409, SEATED_MESSAGE);
    const id = crypto.randomUUID();
    const result = await env.DB!.prepare(
      "INSERT INTO bookings (id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,preorder_items,preorder_total,deposit_status,phone_verified,penalty_accepted,promo_code,discount_percent,discount_reason,discount_amount,discount_min_order) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE restaurant_id=? AND date=? AND (table_number=? OR merged_table=?) AND status IN ('pending','confirmed') AND CAST(substr(slot,1,2) AS INTEGER)*60+CAST(substr(slot,4,2) AS INTEGER)<? AND (" + endMinuteSQL + ')>?)',
    )
      .bind(id, restaurantId, userId, date, slot, endSlot, tableNumber, guests, contact, amount ? 'pending' : 'confirmed', new Date().toISOString(), JSON.stringify(preorder.items), preorder.total, amount ? 'p2p_wait' : 'not_required', general ? general.code : null, discount, discountReason, discountAmount, discountMin, restaurantId, date, tableNumber, tableNumber, end, start)
      .run();
    if (!result.meta.changes) throw new ApiError(409, 'Bu stol ayni vaqtda boshqa mehmon tomonidan band qilindi. Boshqa stol yoki vaqtni tanlang.');
    if (extras.length) {
      const group = await addGroupTables({ id, restaurantId, userId, date, slot, endSlot, guests, phone: contact, status: amount ? 'pending' : 'confirmed', createdAt: new Date().toISOString() }, extras, [{ number: tableNumber, seats: Number(table.seats) || 0 }, ...extras]);
      if (!group) throw new ApiError(409, 'Tanlangan stollardan biri shu vaqtda band bo‘lib qoldi. Zalni yangilab, boshqa stol tanlang.');
    }
    await releaseHolds(userId).catch(() => null);
    if (preorder.items.length) await stockMoved(restaurantId);
    if (!u) await issueSession(userId);
    // The guest's special note (4-step wizard, Tasdiqlash): kept next to the booking (no migration) for the
    // restaurant's card, Zakazlar and the receipt.
    const note = typeof b.note === 'string' ? b.note.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    if (note) await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'booking') ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind('bnote:' + id, note, new Date().toISOString()).run();
    const code = await ensurePassCode(id, null);
    const bot = botUsername();
    const telegramLink = bot ? `https://t.me/${bot}?start=book_${id}` : '';
    if (amount) {
      // Held for the transfer: the restaurant hears about it only after the receipt is approved.
      const payment = { ...(await startP2P(id, amount, minDeposit, Date.now(), restaurantId)), help: await payHelp(id) };
      return json({ ok: true, demo: false, id, status: 'pending', passCode: code, passPayload: code ? PASS_PREFIX + code : '', notified: false, telegramLink, payment, restricted: strike ? STRIKE_MESSAGE + ' Oldindan to‘lov bilan bron qilishingiz mumkin.' : '', ...summary }, 201);
    }
    // No prepayment: the booking is confirmed at once (4-step wizard, step 4 = the receipt and QR). The restaurant
    // gets the card (with "Bekor qilish"); the guest's Telegram gets "Broningiz tasdiqlandi!" with the QR, the
    // code and the money lines. The reply says what really happened — the site never shows "sent" on a guess.
    const notified = await notifyBooking(id);
    const delivery = await sendBookingConfirmed(id);
    if (delivery === 'not_linked') await notifyCustomer(id, 'confirmed').catch(() => false);
    return json({ ok: true, demo: false, id, status: 'confirmed', passCode: code, passPayload: code ? PASS_PREFIX + code : '', notified, customerNotified: delivery === 'sent', delivery: delivery === 'sent' ? 'SENT' : delivery === 'not_linked' ? 'TELEGRAM_NOT_LINKED' : 'DELIVERY_FAILED', telegramLink, ...summary }, 201);
  } catch (e) {
    return failure(e);
  }
}
