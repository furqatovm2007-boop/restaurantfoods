import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, text, sameOrigin, throttle } from '../../../http';
import { restaurantAccess } from '../../../staff';
import { storedOpenAiKey, aiHeaders } from '../../../ai-key';
import { authConfig } from '../../../auth-service';
import { geminiBody, openAiBody, readDishes, mapCategory, extractJson, cleanImage, prompt, MENU_SCHEMA, MAX_IMAGES, MAX_IMAGE_BASE64, MAX_ITEMS } from '../../../menu-import';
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
async function ask(images: { mimeType: string; data: string }[], own: string[]): Promise<{ text: string; engine: string; model: string }> {
  const gemini = env.GEMINI_API_KEY?.trim();
  if (gemini) {
    const model = env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gemini }, body: JSON.stringify(geminiBody(images, own)), signal: AbortSignal.timeout(55000) }).catch((e) => (log('menu_import_ai_error', { provider: 'gemini', kind: e?.name || 'unknown' }), null));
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
    const res = await fetch(c.url + '/functions/v1/restaurantfoods-ai', { method: 'POST', headers: await aiHeaders({ apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json', 'X-RF-Proxy': c.proxy, 'X-RF-Service': 'menu' }), body: JSON.stringify({ prompt: prompt(own), schema: MENU_SCHEMA, images }), signal: AbortSignal.timeout(60000) }).catch((e) => (log('menu_import_ai_error', { provider: 'edge', kind: e?.name || 'unknown' }), null));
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
  const res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(openAiBody(model, images, own)), signal: AbortSignal.timeout(55000) }).catch((e) => (log('menu_import_ai_error', { provider: 'openai', kind: e?.name || 'unknown' }), null));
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
      await throttle('menu-import:' + u!.userId, 10);
      const images = Array.isArray(b.images) ? b.images : [];
      if (!images.length || images.length > MAX_IMAGES) throw new ApiError(400, `1 dan ${MAX_IMAGES} tagacha rasm yuboring.`);
      // 'data:image/…;base64,' prefixes are dropped and the type checked (JPG, PNG, WebP).
      const clean = images.map(cleanImage);
      if (clean.some((x: unknown) => !x)) throw new ApiError(400, 'MENU_BAD_IMAGE');
      const own = await ownSections(restaurantId);
      const answer = await ask(clean as { mimeType: string; data: string }[], own);
      const parsed = extractJson(answer.text);
      if (!parsed) log('menu_import_unparsable', { engine: answer.engine, model: answer.model, length: answer.text.length, head: answer.text.slice(0, 120) });
      const dishes = parsed?.readable === false ? null : readDishes(parsed, own);
      if (!dishes) throw new ApiError(422, 'MENU_UNREADABLE');
      return json({ ok: true, engine: answer.engine, items: dishes, sections: [...new Set([...own, ...dishes.map((d) => d.category)])] });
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
