import { env } from 'cloudflare:workers';

/*
 * "Qulayliklar" — a restaurant's amenity tags (8 fixed keys, labels and icons on the site: public/amenities.js).
 * Stored in app_settings ('amen:<restaurantId>' = JSON array of keys; no migration), saved with the restaurant
 * form (/api/manage action 'restaurant', field "amenities"), and listed in the catalogue for the filter pills.
 */
export const AMENITIES = ['family_cabin', 'halal', 'kids', 'live_music', 'parking', 'terrace', 'wifi', 'prayer'] as const;
export type Amenity = (typeof AMENITIES)[number];

export function cleanAmenities(input: unknown): Amenity[] {
  const raw = Array.isArray(input) ? input : typeof input === 'string' ? input.split(/[,\s]+/) : [];
  return AMENITIES.filter((a) => raw.includes(a));
}
export async function saveAmenities(restaurantId: string, list: Amenity[], by: string) {
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind('amen:' + restaurantId, JSON.stringify(list), new Date().toISOString(), by).run();
}
/** Every restaurant's amenities: { restaurantId: keys[] }. */
export async function allAmenities(): Promise<Record<string, Amenity[]>> {
  const rows = (await env.DB!.prepare("SELECT key,value FROM app_settings WHERE key LIKE 'amen:%' LIMIT 2000").all<{ key: string; value: string }>()).results;
  const out: Record<string, Amenity[]> = {};
  for (const r of rows)
    try {
      out[r.key.slice(5)] = cleanAmenities(JSON.parse(r.value));
    } catch {}
  return out;
}
