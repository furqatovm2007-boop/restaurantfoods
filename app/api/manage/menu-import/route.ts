import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, text, sameOrigin, throttle } from '../../../http';
import { restaurantAccess } from '../../../staff';
import { storedOpenAiKey, aiHeaders } from '../../../ai-key';
import { authConfig } from '../../../auth-service';
import { deleteMedia } from '../../../media-store';
import { geminiBody, openAiBody, readDishes, crossCheck, mapCategory, extractJson, cleanImage, prompt, matchPrompt, readMatches, MENU_SCHEMA, MATCH_SCHEMA, MAX_IMAGES, MAX_IMAGE_BASE64, MAX_ITEMS, MAX_MATCH_NAMES } from '../../../menu-import';
export const dynamic = 'force-dynamic';

/*
 * "Rasmdan menyu yuklash" (public/menu-import.js) — the restaurant's owner, manager or the administrator only.
 *  POST { action: 'parse', restaurantId, images: [{ mimeType, data }] }   1–5 compressed photos → dishes to review
 *       Gemini Vision with a response schema (Worker secret GEMINI_API_KEY, model GEMINI_MODEL); without it the
 *       platform's OpenAI key (OPENAI_VISION_MODEL). No key ever reaches the browser; a photo that is not a
 *       readable menu answers 422 MENU_UNREADABLE.
 *       Every photo is read twice, independently; lines the readings disagree on come back with `check`. `box` is
 *       where the dish's own picture is on the photo. kind 'dish': a photo of food, not a menu (no items).
 *  POST { action: 'match', restaurantId, names, images }   which of the dishes each small picture can show, so a
 *       picture is put on a dish only when a second look agrees
 *  POST { action: 'save', restaurantId, items: [{ name, category, price, description, imageUrl? }] }   one D1 batch
 *       insert; a dish already on the menu with the same name and price is skipped (an empty photo there is filled).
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
/*
 * The AI engine, in this order (the first one configured is used; nothing is masked):
 *  1) GEMINI_API_KEY as a Worker secret → Gemini directly (GEMINI_MODEL, default gemini-2.5-flash);
 *  2) the platform's working AI — the Supabase Edge Function restaurantfoods-ai (x-rf-service: menu, proven by
 *     RF_PROXY_SECRET), the same OpenAI key the AI concierge and voice use (or a real Google key there);
 *  3) OPENAI_API_KEY / the administrator's saved key in the Worker → OpenAI directly.
 * Every provider failure is logged (status, code) and answered with its own code for the owner's screen.
 */
const log = (event: string, extra: Record<string, unknown>) => console.error(JSON.stringify({ event, ...extra }));
const fromStatus = (status: number, message = '') => (status === 429 ? 'AI_LIMIT' : status === 401 || status === 403 || /api key|permission|unauthori/i.test(message) ? 'AI_KEY_INVALID' : status === 402 || /quota|billing/i.test(message) ? 'AI_BILLING_REQUIRED' : status === 404 ? 'AI_MODEL_UNAVAILABLE' : 'AI_UNAVAILABLE');
const httpOf = (code: string) => (code === 'AI_LIMIT' ? 429 : code === 'AI_TIMEOUT' ? 504 : 503);
async function ask(images: { mimeType: string; data: string }[], question: string, schema: object): Promise<{ text: string; engine: string; model: string }> {
  const gemini = env.GEMINI_API_KEY?.trim();
  if (gemini) {
    const model = env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gemini }, body: JSON.stringify(geminiBody(images, question, schema)), signal: AbortSignal.timeout(55000) }).catch((e) => (log('menu_import_ai_error', { provider: 'gemini', kind: e?.name || 'unknown' }), null));
    if (!res) throw new ApiError(504, 'AI_TIMEOUT');
    if (!res.ok) {
      const d: any = await res.json().catch(() => ({}));
      const message = String(d?.error?.message || '').slice(0, 200);
      log('menu_import_ai_failed', { provider: 'gemini', model, status: res.status, code: d?.error?.status, message });
      const code = fromStatus(res.status, message);
      throw new ApiError(httpOf(code), code);
    }
    const d: any = await res.json().catch(() => null);
    return { text: (d?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || '').join(''), engine: 'gemini', model };
  }
  const c = authConfig();
  if (c.url && c.key && c.proxy) {
    const res = await fetch(c.url + '/functions/v1/restaurantfoods-ai', { method: 'POST', headers: await aiHeaders({ apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json', 'X-RF-Proxy': c.proxy, 'X-RF-Service': 'menu' }), body: JSON.stringify({ prompt: question, schema, images }), signal: AbortSignal.timeout(60000) }).catch((e) => (log('menu_import_ai_error', { provider: 'edge', kind: e?.name || 'unknown' }), null));
    if (!res) throw new ApiError(504, 'AI_TIMEOUT');
    const d: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      log('menu_import_ai_failed', { provider: 'edge', status: res.status, error: d?.error, upstream: d?.provider, upstreamStatus: d?.status });
      const map: Record<string, string> = { AI_CONFIGURATION: 'AI_NOT_CONFIGURED', AI_BILLING_REQUIRED: 'AI_BILLING_REQUIRED', AI_LIMIT: 'AI_LIMIT', AI_KEY_INVALID: 'AI_KEY_INVALID', AI_MODEL_UNAVAILABLE: 'AI_MODEL_UNAVAILABLE', AI_TIMEOUT: 'AI_TIMEOUT', INVALID_IMAGE: 'MENU_BAD_IMAGE', AI_LOGIN_REQUIRED: 'AI_PROXY_REJECTED' };
      // An Edge Function without the menu service yet answers INVALID_REQUEST to the unknown call.
      const code = map[d?.error] || (res.status === 404 ? 'AI_PROXY_MISSING' : fromStatus(res.status));
      throw new ApiError(httpOf(code), code);
    }
    return { text: String(d?.content || ''), engine: String(d?.engine || 'edge'), model: String(d?.model || '') };
  }
  const key = (await storedOpenAiKey()) || env.OPENAI_API_KEY?.trim() || '';
  if (!key) {
    log('menu_import_ai_failed', { provider: 'none', reason: 'no GEMINI_API_KEY, no RF_PROXY_SECRET for the AI Edge Function, no OPENAI_API_KEY' });
    throw new ApiError(503, 'AI_NOT_CONFIGURED');
  }
  const model = env.OPENAI_VISION_MODEL || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(openAiBody(model, images, question, schema)), signal: AbortSignal.timeout(55000) }).catch((e) => (log('menu_import_ai_error', { provider: 'openai', kind: e?.name || 'unknown' }), null));
  if (!res) throw new ApiError(504, 'AI_TIMEOUT');
  if (!res.ok) {
    const d: any = await res.json().catch(() => ({}));
    const message = String(d?.error?.message || '').slice(0, 200);
    log('menu_import_ai_failed', { provider: 'openai', model, status: res.status, code: d?.error?.code, message });
    const code = d?.error?.code === 'insufficient_quota' ? 'AI_BILLING_REQUIRED' : fromStatus(res.status, message);
    throw new ApiError(httpOf(code), code);
  }
  const d: any = await res.json().catch(() => null);
  return { text: d?.choices?.[0]?.message?.content || '', engine: 'openai', model };
}

export async function POST(request: Request) {
  try {
    const b = await readJson(request);
    const u = await identity();
    const restaurantId = text(b.restaurantId);
    if (!u) throw new ApiError(401, 'AUTH_REQUIRED');
    const { r } = await restaurantAccess(restaurantId, u, 'manager').catch((e) => {
      throw e instanceof ApiError && e.status === 403 ? new ApiError(403, 'MENU_ROLE_FORBIDDEN') : e;
    });
    if (b.action === 'parse') {
      await throttle('menu-import:' + u!.userId, 40);
      const images = Array.isArray(b.images) ? b.images : [];
      if (!images.length || images.length > MAX_IMAGES) throw new ApiError(400, `1 dan ${MAX_IMAGES} tagacha rasm yuboring.`);
      // 'data:image/…;base64,' prefixes are dropped and the type checked (JPG, PNG, WebP).
      const clean = images.map(cleanImage);
      if (clean.some((x: unknown) => !x)) throw new ApiError(400, 'MENU_BAD_IMAGE');
      const own = await ownSections(restaurantId);
      const photos = clean as { mimeType: string; data: string }[];
      // The second reading only confirms: when it fails, the first one still counts.
      const [answer, again] = await Promise.all([ask(photos, prompt(own), MENU_SCHEMA), ask(photos, prompt(own, true), MENU_SCHEMA).catch(() => null)]);
      const parsed = extractJson(answer.text);
      if (!parsed) log('menu_import_unparsable', { engine: answer.engine, model: answer.model, length: answer.text.length, head: answer.text.slice(0, 120) });
      const first = parsed?.readable === false ? null : readDishes(parsed, own);
      if (!first && parsed?.kind === 'dish') {
        // Dish photos alone: the dishes already on the menu that have no photo yet.
        const missing = (await env.DB!.prepare("SELECT name,price,category,description FROM menu WHERE restaurant_id=? AND COALESCE(image_url,'')='' LIMIT 200").bind(restaurantId).all()).results;
        return json({ ok: true, engine: answer.engine, kind: 'dish', items: [], missing, sections: own });
      }
      if (!first) throw new ApiError(422, 'MENU_UNREADABLE');
      const dishes = crossCheck(first, again ? readDishes(extractJson(again.text), own) : null);
      return json({ ok: true, engine: answer.engine, kind: 'menu', checked: !!again, items: dishes, sections: [...new Set([...own, ...dishes.map((d) => d.category)])] });
    }
    if (b.action === 'match') {
      await throttle('menu-match:' + u!.userId, 60);
      const images = (Array.isArray(b.images) ? b.images : []).map(cleanImage);
      if (!images.length || images.length > MAX_IMAGES || images.some((x: unknown) => !x)) throw new ApiError(400, 'MENU_BAD_IMAGE');
      const names: string[] = (Array.isArray(b.names) ? b.names : []).map((n: unknown) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 100));
      if (!names.length || names.length > MAX_ITEMS || names.join('').length > MAX_MATCH_NAMES) throw new ApiError(400, 'Noto‘g‘ri ma’lumot.');
      const answer = await ask(images, matchPrompt(names, images.length), MATCH_SCHEMA);
      return json({ ok: true, results: readMatches(extractJson(answer.text), names.length, images.length) });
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
      const imageUrl = typeof it?.imageUrl === 'string' ? it.imageUrl : '';
      // Only this restaurant's own dish folder (uploaded with scope=menu, app/api/media).
      if (imageUrl && !(/^\/api\/media\?key=menu%2F[A-Za-z0-9_-]{1,80}%2F[a-f0-9-]{36}\.(jpg|png|webp)$/.test(imageUrl) && imageUrl.split('%2F')[1] === restaurantId)) throw new ApiError(403, 'Rasm bu restoranga tegishli emas.');
      return { name, price, imageUrl, category: mapCategory(String(it?.category ?? '').slice(0, 100), own), description: typeof it?.description === 'string' ? it.description.replace(/\s+/g, ' ').trim().slice(0, 300) : '' };
    });
    const existing = new Map((await env.DB!.prepare('SELECT id,name,price,image_url FROM menu WHERE restaurant_id=?').bind(restaurantId).all<{ id: string; name: string; price: number; image_url: string | null }>()).results.map((m) => [m.name.toLocaleLowerCase() + '|' + m.price, { id: m.id, photo: !!m.image_url }]));
    const fill: { id: string; imageUrl: string }[] = [],
      unused: string[] = [];
    const fresh = items.filter((it: any) => {
      const k = it.name.toLocaleLowerCase() + '|' + it.price,
        old = existing.get(k);
      if (!old) return !!existing.set(k, { id: '', photo: !!it.imageUrl });
      if (it.imageUrl) {
        if (old.id && !old.photo) {
          fill.push({ id: old.id, imageUrl: it.imageUrl });
          old.photo = true;
        } else unused.push(it.imageUrl);
      }
      return false;
    });
    const demo = r.is_demo || restaurantId.startsWith('rf-demo-') ? 1 : 0;
    if (fresh.length || fill.length)
      await env.DB!.batch([...fill.map((f) => env.DB!.prepare("UPDATE menu SET image_url=? WHERE id=? AND restaurant_id=? AND COALESCE(image_url,'')=''").bind(f.imageUrl, f.id, restaurantId)), ...fresh.map((it: any) => env.DB!.prepare("INSERT INTO menu (id,restaurant_id,name,price,ingredients,allergens,available,image_url,description,category,is_demo) VALUES (?,?,?,?,'','',1,?,?,?,?)").bind(crypto.randomUUID(), restaurantId, it.name, it.price, it.imageUrl, it.description, it.category, demo))]);
    if (unused.length) await deleteMedia(...unused).catch(() => 0);
    return json({ ok: true, added: fresh.length, skipped: items.length - fresh.length, photos: fill.length + fresh.filter((it: any) => it.imageUrl).length });
  } catch (e) {
    return failure(e);
  }
}
