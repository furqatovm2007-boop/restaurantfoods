import { identity } from '../../../access';
import { ApiError, json, failure, body, text } from '../../../http';
import { restaurantAccess } from '../../../staff';
import { cardPaymentsOff } from '../../../p2p';
import { clickView, getRestaurantPay, paymeView, saveClickAccount, savePaymeAccount, saveRestaurantPay } from '../../../restaurant-pay';
export const dynamic = 'force-dynamic';

/** The restaurant's payment details (Click link, card) — its owner or the admin (app/restaurant-pay.ts). */
async function owned(restaurantId: string) {
  const u = await identity();
  if (!u) throw new ApiError(401, 'Avval kiring.');
  const { r } = await restaurantAccess(restaurantId, u, 'owner');
  if (!r) throw new ApiError(403, 'Bu restoran sizga tegishli emas.');
}

export async function GET(request: Request) {
  try {
    const restaurantId = text(new URL(request.url).searchParams.get('restaurantId'));
    await owned(restaurantId);
    // click, payme: the restaurant's own accounts without their secrets. cardOff: online payment works, so the card fields are hidden (the saved details stay).
    return json({ ...(await getRestaurantPay(restaurantId)), cardOff: await cardPaymentsOff(restaurantId), click: await clickView(restaurantId), payme: await paymeView(restaurantId) });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    const b = await body(request);
    const restaurantId = text(b.restaurantId);
    await owned(restaurantId);
    if (b.kind === 'click') return json({ ok: true, click: await saveClickAccount(restaurantId, b), cardOff: await cardPaymentsOff(restaurantId) });
    if (b.kind === 'payme') return json({ ok: true, payme: await savePaymeAccount(restaurantId, b), cardOff: await cardPaymentsOff(restaurantId) });
    if (await cardPaymentsOff(restaurantId)) throw new ApiError(409, 'To‘lovlar Click / Payme orqali avtomatik qabul qilinadi, karta kiritish shart emas.');
    return json({ ok: true, ...(await saveRestaurantPay(restaurantId, b)) });
  } catch (e) {
    return failure(e);
  }
}
