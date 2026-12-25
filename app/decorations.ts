import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { deleteMedia } from './media-store';

// A decoration photo: only our own uploads (/api/media) or demo assets — never an outside address
// (the same rule as app/geo.ts imageUrl, kept here so this module needs nothing else).
function imageUrl(value: unknown) {
  if (!value) return '';
  if (typeof value === 'string' && (/^\/demo-assets\/[a-z-]+\.jpg$/.test(value) || /^\/api\/media\?key=(photos%2F|(restaurants|menu|decorations|flowers)%2F[A-Za-z0-9_-]{1,80}%2F)[a-f0-9-]{36}\.(jpg|png|webp)$/.test(value))) return value;
  throw new ApiError(400, 'Rasm havolasi noto‘g‘ri.');
}

/*
 * Paid table decorations a restaurant offers with a booking ("Marry me", birthday balloons, flowers on
 * the table…). The list lives in app_settings ('decor:<restaurantId>'); a chosen decoration becomes one
 * extra line of the booking's preorder, so the receipt, the online deposit and the restaurant's booking
 * card all include it without a separate column.
 * "Dekoratsiya" section: each item has one of 4 categories, an optional photo (our own uploads only), an
 * on/off switch and an optional preparation time (hours before the booking). A guest may combine several
 * items (any categories, a quantity each) and leave one note; items saved before the categories existed
 * read as 'vip', switched on, no photo, no preparation time.
 */
export const DECOR_CATEGORIES = ['birthday', 'romantic', 'family', 'vip'] as const;
export type DecorCategory = (typeof DECOR_CATEGORIES)[number];
export interface Decoration {
  id: string;
  name: string;
  price: number;
  description: string;
  category: DecorCategory;
  image: string;
  active: boolean;
  prepHours: number;
}

export const MAX_DECORATIONS = 100;
const normal = (d: any): Decoration => ({
  id: d.id,
  name: d.name,
  price: d.price,
  description: typeof d.description === 'string' ? d.description : '',
  category: DECOR_CATEGORIES.includes(d.category) ? d.category : 'vip',
  image: typeof d.image === 'string' ? d.image : '',
  active: d.active !== false,
  prepHours: Number.isInteger(d.prepHours) && d.prepHours > 0 ? d.prepHours : 0,
});
const key = (restaurantId: string) => 'decor:' + restaurantId;
const valid = (d: any): d is Decoration => !!d && typeof d.id === 'string' && typeof d.name === 'string' && Number.isSafeInteger(d.price) && d.price >= 0;

export async function decorationsOf(restaurantId: string): Promise<Decoration[]> {
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key(restaurantId)).first<{ value: string }>();
  try {
    const list = JSON.parse(row?.value || '[]');
    return Array.isArray(list) ? list.filter(valid).map(normal) : [];
  } catch {
    return [];
  }
}

export async function saveDecorations(restaurantId: string, list: Decoration[], by: string) {
  // Photos of removed decorations (or replaced photos) are deleted from storage after the save.
  const before = await decorationsOf(restaurantId).catch(() => [] as Decoration[]);
  await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by")
    .bind(key(restaurantId), JSON.stringify(list), new Date().toISOString(), by)
    .run();
  const kept = new Set(list.map((d) => d.image).filter(Boolean));
  const gone = before.map((d) => d.image).filter((img) => img && !kept.has(img));
  if (gone.length) await deleteMedia(...gone);
}

/**
 * A decoration from the owner's form: name 2–60 characters, price 0–20 000 000 so'm, description up to 300,
 * one of the 4 categories, a photo from our own uploads, on/off, preparation 0–72 hours.
 */
export function cleanDecoration(input: any, id: string): Decoration {
  const name = typeof input?.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : '';
  const price = Number(input?.price);
  const description = typeof input?.description === 'string' ? input.description.trim().slice(0, 300) : '';
  const prepHours = input?.prepHours === undefined || input?.prepHours === null || input?.prepHours === '' ? 0 : Number(input.prepHours);
  if (name.length < 2 || name.length > 60) throw new ApiError(400, 'Dekoratsiya nomi 2–60 belgi bo‘lsin.');
  if (!Number.isSafeInteger(price) || price < 0 || price > 20000000) throw new ApiError(400, 'Dekoratsiya narxi 0 dan 20 000 000 so‘mgacha bo‘lsin.');
  if (input?.category !== undefined && !DECOR_CATEGORIES.includes(input.category)) throw new ApiError(400, 'Dekoratsiya turi noto‘g‘ri.');
  if (!Number.isInteger(prepHours) || prepHours < 0 || prepHours > 72) throw new ApiError(400, 'Tayyorlash vaqti 0–72 soat bo‘lsin.');
  return { id, name, price, description, category: input?.category ?? 'vip', image: imageUrl(input?.image), active: input?.active !== false, prepHours };
}

/** The booking line for a chosen decoration (id prefixed so it never clashes with a dish). */
export const decorationLine = (d: Decoration, quantity = 1, note = '') => ({ id: 'decor:' + d.id, name: '' + d.name, price: d.price, quantity, ...(note ? { note } : {}) });

/**
 * Several decorations for one booking: [{ id, quantity 1–10 }] (at most 20 different items, switched-on ones
 * only), one note (up to 300 characters, kept on the first line so staff see it), and each item's
 * preparation time checked against the booking's start. Prices always come from the restaurant's list.
 */
export function quoteDecorations(list: Decoration[], picks: unknown, note: unknown, startMs: number, now = Date.now()) {
  if (picks === undefined || picks === null) return { items: [] as ReturnType<typeof decorationLine>[], total: 0 };
  if (!Array.isArray(picks) || picks.length > 20) throw new ApiError(400, 'Dekoratsiyalar ro‘yxati noto‘g‘ri.');
  const text = typeof note === 'string' ? note.trim().replace(/\s+/g, ' ').slice(0, 300) : '';
  const seen = new Set<string>();
  const items: ReturnType<typeof decorationLine>[] = [];
  let total = 0;
  for (const p of picks as any[]) {
    const d = list.find((x) => x.id === p?.id && x.active);
    if (!d) throw new ApiError(409, 'Tanlangan dekoratsiya endi mavjud emas. Sahifani yangilang.');
    if (seen.has(d.id)) throw new ApiError(400, 'Takroriy dekoratsiya.');
    seen.add(d.id);
    const quantity = p.quantity === undefined ? 1 : Number(p.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new ApiError(400, 'Dekoratsiya soni 1–10 bo‘lsin.');
    if (d.prepHours && startMs - now < d.prepHours * 3600000) throw new ApiError(409, `“${d.name}” kamida ${d.prepHours} soat oldin buyurtma qilinadi.`);
    items.push(decorationLine(d, quantity, items.length ? '' : text));
    total += d.price * quantity;
  }
  return { items, total };
}
