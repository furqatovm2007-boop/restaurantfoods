import { ApiError, json, failure, throttle, clientIp } from '../../http';
import { coordinate } from '../../geo';
export const dynamic = 'force-dynamic';

/*
 * Reverse geocoding for the map pickers (restaurant address, delivery address): the pin's coordinates → a
 * short street address ("Zebiniso ko‘chasi 12, Samarqand"). OpenStreetMap Nominatim, asked from the Worker
 * with only the coordinates and the language (nothing about the user), at most 60 lookups per network an hour,
 * answers kept for a day in this isolate. The address field stays editable.
 */
const cache = new Map<string, { at: number; address: string }>();
const DAY = 86400000;

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams;
    const lat = coordinate(Number(q.get('lat')), true),
      lng = coordinate(Number(q.get('lng')), false);
    if (lat === null || lng === null) throw new ApiError(400, 'Xarita koordinatasi noto‘g‘ri.');
    const lang = ['uz', 'ru', 'en'].includes(q.get('lang') || '') ? q.get('lang')! : 'uz';
    const key = `${lat.toFixed(5)},${lng.toFixed(5)},${lang}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < DAY) return json({ address: hit.address });
    await throttle('geocode:' + clientIp(request), 60, 3600000);
    let data: any = null;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}&accept-language=${lang}`, {
        headers: { 'User-Agent': 'RestaurantFoods/1.0 (+https://restaurantfoods.online)', Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) data = await res.json();
    } catch {}
    const a = data?.address || {};
    const street = [a.road || a.pedestrian || a.footway || a.street, a.house_number].filter(Boolean).join(' ');
    const area = a.neighbourhood || a.suburb || a.quarter || a.residential || '';
    const city = a.city || a.town || a.village || a.county || '';
    const address = [street, area && area !== street ? area : '', city].filter(Boolean).join(', ').slice(0, 300) || String(data?.display_name || '').split(',').slice(0, 3).join(',').trim().slice(0, 300);
    if (!address) throw new ApiError(404, 'Manzil topilmadi — o‘zingiz yozing.');
    cache.set(key, { at: Date.now(), address });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
    return json({ address });
  } catch (e) {
    return failure(e);
  }
}
