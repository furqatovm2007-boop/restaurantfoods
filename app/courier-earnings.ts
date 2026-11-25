import { env } from 'cloudflare:workers';
import { distanceKm } from './courier-dispatch';

/*
 * 💰 Courier earnings (public/courier-shift.js): delivered food orders of this courier in the Tashkent day,
 * the last 7 days or the current month. The courier's payout is the order's delivery fee (the rule the
 * "Daromad" tab always used). The delivery time is recorded when the courier taps "Yetkazib berdim"
 * ('cdone:<orderId>' in app_settings — no migration); older deliveries fall back to the order's time.
 * Distance: restaurant → drop-off pin (straight line, km), when both points are known.
 */
export type Period = 'day' | 'week' | 'month';
const TZ = 5 * 3600000;
export function periodStart(p: Period, now = Date.now()) {
  const local = new Date(now + TZ);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - TZ;
  if (p === 'day') return new Date(day).toISOString();
  if (p === 'week') return new Date(day - 6 * 86400000).toISOString();
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - TZ).toISOString();
}
export async function markDelivered(orderId: string, courierId: string) {
  const at = new Date().toISOString();
  await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO NOTHING").bind('cdone:' + orderId, JSON.stringify({ at, courier: courierId }), at, courierId).run();
}
export async function earnings(courierId: string, period: Period, now = Date.now()) {
  const from = periodStart(period, now);
  const rows = (
    await env.DB!.prepare(
      "SELECT o.id,o.delivery_fee,o.delivery_lat,o.delivery_lng,r.name AS restaurant_name,r.latitude AS rlat,r.longitude AS rlng,COALESCE(json_extract(d.value,'$.at'),o.created_at) AS delivered_at FROM orders o JOIN restaurants r ON r.id=o.restaurant_id LEFT JOIN app_settings d ON d.key='cdone:'||o.id WHERE o.courier_id=? AND o.fulfillment='delivery' AND o.status='completed' AND o.delivery_status='delivered' AND COALESCE(json_extract(d.value,'$.at'),o.created_at)>=? ORDER BY delivered_at DESC LIMIT 500",
    ).bind(courierId, from).all<any>()
  ).results;
  const list = rows.map((x) => {
    const ok = [x.rlat, x.rlng, x.delivery_lat, x.delivery_lng].every((v) => v !== null && v !== undefined && Number.isFinite(Number(v)));
    return { id: x.id, at: x.delivered_at, restaurant: x.restaurant_name, km: ok ? Math.round(distanceKm([Number(x.rlat), Number(x.rlng)], [Number(x.delivery_lat), Number(x.delivery_lng)]) * 10) / 10 : null, payout: Number(x.delivery_fee) || 0 };
  });
  return { period, from, count: list.length, total: list.reduce((n, x) => n + x.payout, 0), deliveries: list };
}
