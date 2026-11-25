import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, text, sameOrigin, throttle } from '../../../http';
import { restaurantAccess } from '../../../staff';
import { storedOpenAiKey } from '../../../ai-key';
import { geminiBody, openAiBody, readDishes, mapCategory, IMAGE_TYPES, MAX_IMAGES, MAX_IMAGE_BASE64, MAX_ITEMS } from '../../../menu-import';
export const dynamic = 'force-dynamic';

/*
 * 📸 "Rasmdan menyu yuklash" (public/menu-import.js) — the restaurant's owner, manager or the administrator only.
 *  POST { action: 'parse', restaurantId, images: [{ mimeType, data }] }   1–5 compressed photos → dishes to review
 *       Gemini Vision with a response schema (Worker secret GEMINI_API_KEY, model GEMINI_MODEL); without it the
 *       platform's OpenAI key (OPENAI_VISION_MODEL). No key ever reaches the browser; a photo that is not a
 *       readable menu answers 422 MENU_UNREADABLE.
 *  POST { action: 'save', restaurantId, items: [{ name, category, price, description }] }   one D1 batch insert;
 *       a dish already on the menu with the same name and price is skipped.
 */
const LIMIT = MAX_IMAGES * MAX_IMAGE_BASE64 + 20000;
async function readJson(request: Request) {
  sameOrigin(request);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new ApiError(415, 'JSON talab etiladi.');
  if (Number(request.headers.get('content-length')) > LIMIT) throw new ApiError(413, 'Rasmlar juda katta.');
  const raw = await request.text();
  if (raw.length > LIMIT) throw new ApiError(413, 'Rasmlar juda katta.');
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error();
    return v;
  } catch {
    throw new ApiError(400, 'Noto‘g‘ri ma’lumot.');
  }
}
async function ownSections(restaurantId: string) {
  return (await env.DB!.prepare("SELECT DISTINCT category FROM menu WHERE restaurant_id=? AND category<>'' LIMIT 40").bind(restaurantId).all<{ category: string }>()).results.map((x) => x.category);
}
async function ask(images: { mimeType: string; data: string }[], own: string[]) {
  const gemini = env.GEMINI_API_KEY?.trim();
  let res: Response | null;
  if (gemini) {
    const model = env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gemini }, body: JSON.stringify(geminiBody(images, own)), signal: AbortSignal.timeout(55000) }).catch(() => null);
    if (!res) throw new ApiError(504, 'AI_TIMEOUT');
    if (!res.ok) throw new ApiError(res.status === 429 ? 429 : 503, res.status === 429 ? 'AI_LIMIT' : 'AI_UNAVAILABLE');
    const d: any = await res.json().catch(() => null);
    return (d?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || '').join('');
  }
  const key = (await storedOpenAiKey()) || env.OPENAI_API_KEY?.trim() || '';
  if (!key) throw new ApiError(503, 'AI_NOT_CONFIGURED');
  res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(openAiBody(env.OPENAI_VISION_MODEL || 'gpt-4o-mini', images, own)), signal: AbortSignal.timeout(55000) }).catch(() => null);
  if (!res) throw new ApiError(504, 'AI_TIMEOUT');
  if (!res.ok) throw new ApiError(res.status === 429 ? 429 : 503, res.status === 429 ? 'AI_LIMIT' : 'AI_UNAVAILABLE');
  const d: any = await res.json().catch(() => null);
  return d?.choices?.[0]?.message?.content || '';
}

export async function POST(request: Request) {
  try {
    const b = await readJson(request);
    const u = await identity();
    const restaurantId = text(b.restaurantId);
    const { r } = await restaurantAccess(restaurantId, u, 'manager');
    if (b.action === 'parse') {
      await throttle('menu-import:' + u!.userId, 10);
      const images = Array.isArray(b.images) ? b.images : [];
      if (!images.length || images.length > MAX_IMAGES) throw new ApiError(400, `1 dan ${MAX_IMAGES} tagacha rasm yuboring.`);
      for (const i of images) if (!i || !IMAGE_TYPES.includes(i.mimeType) || typeof i.data !== 'string' || !i.data.length || i.data.length > MAX_IMAGE_BASE64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(i.data)) throw new ApiError(400, 'Rasm JPG, PNG yoki WebP bo‘lsin.');
      const own = await ownSections(restaurantId);
      let parsed: any = null;
      try {
        parsed = JSON.parse(await ask(images.map((i: any) => ({ mimeType: i.mimeType, data: i.data })), own));
      } catch (e) {
        if (e instanceof ApiError) throw e;
        throw new ApiError(422, 'MENU_UNREADABLE');
      }
      const dishes = parsed?.readable === false ? null : readDishes(parsed, own);
      if (!dishes) throw new ApiError(422, 'MENU_UNREADABLE');
      return json({ ok: true, items: dishes, sections: [...new Set([...own, ...dishes.map((d) => d.category)])] });
    }
    if (b.action !== 'save') throw new ApiError(400, 'Noma’lum amal.');
    await throttle('menu-import-save:' + u!.userId, 20);
    const list = Array.isArray(b.items) ? b.items : [];
    if (!list.length || list.length > MAX_ITEMS) throw new ApiError(400, `1 dan ${MAX_ITEMS} tagacha taom tanlang.`);
    const own = await ownSections(restaurantId);
    const items = list.map((it: any, i: number) => {
      const name = typeof it?.name === 'string' ? it.name.replace(/\s+/g, ' ').trim() : '';
      const price = Number(it?.price);
      if (name.length < 2 || name.length > 100) throw new ApiError(400, `${i + 1}-qator: taom nomini kiriting.`);
      if (!Number.isSafeInteger(price) || price < 1 || price > 10000000) throw new ApiError(400, `${i + 1}-qator (${name}): narxni so‘mda kiriting.`);
      return { name, price, category: mapCategory(String(it?.category ?? '').slice(0, 100), own), description: typeof it?.description === 'string' ? it.description.replace(/\s+/g, ' ').trim().slice(0, 300) : '' };
    });
    const existing = new Set((await env.DB!.prepare('SELECT name,price FROM menu WHERE restaurant_id=?').bind(restaurantId).all<{ name: string; price: number }>()).results.map((m) => m.name.toLocaleLowerCase() + '|' + m.price));
    const fresh = items.filter((it: any) => {
      const k = it.name.toLocaleLowerCase() + '|' + it.price;
      if (existing.has(k)) return false;
      existing.add(k);
      return true;
    });
    const demo = r.is_demo || restaurantId.startsWith('rf-demo-') ? 1 : 0;
    if (fresh.length)
      await env.DB!.batch(fresh.map((it: any) => env.DB!.prepare("INSERT INTO menu (id,restaurant_id,name,price,ingredients,allergens,available,image_url,description,category,is_demo) VALUES (?,?,?,?,'','',1,'',?,?,?)").bind(crypto.randomUUID(), restaurantId, it.name, it.price, it.description, it.category, demo)));
    return json({ ok: true, added: fresh.length, skipped: items.length - fresh.length });
  } catch (e) {
    return failure(e);
  }
}
