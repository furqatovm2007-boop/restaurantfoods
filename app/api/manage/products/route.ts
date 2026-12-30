import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, body, failure, integer, json, sameOrigin, text, throttle } from '../../../http';
import { restaurantAccess } from '../../../staff';
import { setStock, soldBetween, stockLeft, STOCK_MAX, syncStock } from '../../../dish-stock';
export const dynamic = 'force-dynamic';

/*
 * "Sotuv va qoldiq" (#/sotuv, public/dish-sales.js): every dish with how many were sold today / in 7 / in 30 days
 * and how many are left, and the number of portions entered for a dish. The owner and the manager only.
 *  GET  ?restaurantId=&period=today|week|month
 *  POST { restaurantId, id, qty }   qty: portions now in the kitchen, null = not counted
 */
const PERIODS: Record<string, number> = { today: 1, week: 7, month: 30 };
const day = (ms: number) => new Date(ms + 5 * 3600000).toISOString().slice(0, 10);

async function manager(restaurantId: string) {
  const u = await identity();
  if (!u) throw new ApiError(401, 'Avval kiring.');
  await restaurantAccess(restaurantId, u, 'manager');
  return u;
}

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams,
      restaurantId = text(q.get('restaurantId')),
      period = PERIODS[q.get('period') || ''] ? q.get('period')! : 'today';
    await manager(restaurantId);
    await syncStock(restaurantId);
    const [menu, left, sold, shop] = await Promise.all([
      env.DB!.prepare('SELECT id,name,price,category,image_url,available FROM menu WHERE restaurant_id=? ORDER BY name').bind(restaurantId).all<any>(),
      stockLeft(restaurantId),
      soldBetween(restaurantId, day(Date.now() - (PERIODS[period] - 1) * 86400000), day(Date.now())),
      env.DB!.prepare('SELECT id,name,price,stock FROM pos_products WHERE restaurant_id=? ORDER BY name LIMIT 2000').bind(restaurantId).all<any>(),
    ]);
    const merge = (rows: any[], sales: typeof sold.dishes, view: (r: any) => object) => {
      const by = new Map(sales.map((s) => [s.id, s]));
      const list = rows.map((r) => {
        const s = by.get(r.id);
        by.delete(r.id);
        return { id: r.id, name: r.name, price: r.price, sold: s?.quantity || 0, revenue: s?.revenue || 0, ...view(r) };
      });
      // Sold in the period but deleted from the menu since.
      for (const s of by.values()) list.push({ id: s.id, name: s.name, price: 0, sold: s.quantity, revenue: s.revenue, gone: true } as any);
      return list;
    };
    return json({
      period,
      dishes: merge(menu.results, sold.dishes, (m) => ({ category: m.category || '', image: m.image_url || '', available: !!m.available, left: m.id in left ? left[m.id] : null })),
      goods: merge(shop.results, sold.goods, (p) => ({ left: Number(p.stock) || 0 })),
    });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const b = await body(request),
      restaurantId = text(b.restaurantId),
      u = await manager(restaurantId);
    await throttle('stock:' + u.userId, 600);
    const id = text(b.id);
    await setStock(restaurantId, id, b.qty === null ? null : integer(b.qty, 0, STOCK_MAX), u.userId);
    const [left, dish] = await Promise.all([stockLeft(restaurantId), env.DB!.prepare('SELECT available FROM menu WHERE id=?').bind(id).first<any>()]);
    return json({ ok: true, left: id in left ? left[id] : null, available: !!dish?.available });
  } catch (e) {
    return failure(e);
  }
}
