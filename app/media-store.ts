import { env } from 'cloudflare:workers';

/*
 * Where uploaded images live. Cloudflare R2 (binding BUCKET, bucket "restaurantfoods-media") is the store; Supabase
 * Storage is the fallback, used only when it is configured with a server-side key (secret
 * SUPABASE_SERVICE_ROLE_KEY — never sent to the browser) and either R2 is missing / refuses the write (quota,
 * outage) or STORAGE_PROVIDER=supabase. STORAGE_PROVIDER=r2 (the default) keeps R2 first.
 *
 * Keys are folders by owner: restaurants/<id>/…, menu/<restaurant>/…, decorations/<restaurant>/…, flowers/<florist>/…,
 * receipts/<booking>-<hash>.<ext> (private). Public photos are always linked as /api/media?key=<key>: that URL
 * reads R2 first, then Supabase, so links stay the same whichever store took the file — and old links
 * (photos/<uuid>.<ext>, full https:// URLs) keep rendering as they are.
 */
export const SUPABASE_BUCKET = 'media';
const ID = '[A-Za-z0-9_-]{1,80}',
  FILE = '[a-f0-9-]{36}\\.(jpg|png|webp)';
export const PUBLIC_KEY = new RegExp(`^(photos/${FILE}|(restaurants|menu|decorations|flowers)/${ID}/${FILE})$`);
export const RECEIPT_KEY = /^receipts\/[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$/;
export const MEDIA_PREFIX = '/api/media?key=';

type Env = { BUCKET?: any; SUPABASE_URL?: string; SUPABASE_SERVICE_ROLE_KEY?: string; STORAGE_PROVIDER?: string };
const cfg = () => (env || {}) as unknown as Env;
const supabase = () => {
  const e = cfg();
  return e.SUPABASE_URL && e.SUPABASE_SERVICE_ROLE_KEY ? { url: String(e.SUPABASE_URL).replace(/\/$/, ''), key: String(e.SUPABASE_SERVICE_ROLE_KEY) } : null;
};
const sbObject = (s: { url: string }, key: string) => `${s.url}/storage/v1/object/${SUPABASE_BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`;

async function putSupabase(key: string, bytes: Uint8Array, type: string) {
  const s = supabase();
  if (!s) return false;
  const res = await fetch(sbObject(s, key), { method: 'POST', headers: { Authorization: 'Bearer ' + s.key, apikey: s.key, 'Content-Type': type, 'x-upsert': 'true', 'Cache-Control': '31536000' }, body: bytes as unknown as BodyInit, signal: AbortSignal.timeout(15000) }).catch(() => null);
  return !!res?.ok;
}
async function putR2(key: string, bytes: Uint8Array, type: string, meta: Record<string, string>) {
  const bucket = cfg().BUCKET;
  if (!bucket) return false;
  try {
    await bucket.put(key, bytes, { httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' }, customMetadata: meta });
    return true;
  } catch {
    return false;
  }
}

/** Saves the file in R2 (or Supabase, see above). Returns the store that took it; throws only when neither could. */
export async function putMedia(key: string, bytes: Uint8Array, type: string, meta: Record<string, string> = {}): Promise<'r2' | 'supabase'> {
  const order: ('r2' | 'supabase')[] = String(cfg().STORAGE_PROVIDER || 'r2').toLowerCase() === 'supabase' ? ['supabase', 'r2'] : ['r2', 'supabase'];
  for (const p of order) if (p === 'r2' ? await putR2(key, bytes, type, meta) : await putSupabase(key, bytes, type)) return p;
  throw new Error('MEDIA_STORE_UNAVAILABLE');
}

/** The stored file (R2 first, then Supabase): body, type and an ETag, or null. */
export async function getMedia(key: string): Promise<{ body: ReadableStream | ArrayBuffer; type: string; etag: string } | null> {
  const bucket = cfg().BUCKET;
  const o = bucket ? await bucket.get(key).catch(() => null) : null;
  if (o) return { body: o.body, type: o.httpMetadata?.contentType || 'application/octet-stream', etag: o.httpEtag || '' };
  const s = supabase();
  if (!s) return null;
  const res = await fetch(sbObject(s, key), { headers: { Authorization: 'Bearer ' + s.key, apikey: s.key }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!res?.ok) return null;
  return { body: await res.arrayBuffer(), type: res.headers.get('content-type') || 'application/octet-stream', etag: res.headers.get('etag') || '' };
}

/** The storage key behind a stored link (/api/media?key=…, /api/media/model?key=…, a bare key); null for others. */
export function keyOf(value: unknown): string | null {
  const v = String(value || '').trim();
  if (!v) return null;
  const m = /^\/api\/media(?:\/model)?\?key=([^&#]+)/.exec(v);
  const key = m ? decodeURIComponent(m[1]) : v;
  return PUBLIC_KEY.test(key) || RECEIPT_KEY.test(key) || /^models\/[A-Za-z0-9/_.-]{1,200}$/.test(key) ? key : null;
}

/** Deletes files (links or keys) from R2 and Supabase; best effort, never throws. Returns how many keys were sent. */
export async function deleteMedia(...values: unknown[]): Promise<number> {
  const keys = [...new Set(values.map(keyOf).filter(Boolean) as string[])];
  if (!keys.length) return 0;
  const bucket = cfg().BUCKET;
  if (bucket) await Promise.resolve().then(() => bucket.delete(keys)).catch(() => {});
  const s = supabase();
  if (s)
    await fetch(`${s.url}/storage/v1/object/${SUPABASE_BUCKET}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + s.key, apikey: s.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: keys }), signal: AbortSignal.timeout(15000) }).catch(() => null);
  return keys.length;
}

/** Folder for an upload: restaurants/<id> (cover, gallery, tables), menu/<id>, decorations/<id>, flowers/<user>. */
export function folderFor(kind: string, owner: string) {
  const id = String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'x';
  return kind === 'dish' ? 'menu/' + id : kind === 'decor' ? 'decorations/' + id : kind === 'flower' ? 'flowers/' + id : 'restaurants/' + id;
}

export const RECEIPT_DAYS = 60;
/**
 * Daily (23:30 cron): P2P receipt screenshots older than 60 days are deleted from R2 / Supabase. The booking's
 * payment state keeps its hash (a re-used screenshot is still refused) and drops only the file link.
 */
export async function cleanupOldReceipts(now = Date.now(), limit = 200) {
  const cutoff = now - RECEIPT_DAYS * 86400000;
  const rows = (await env.DB!.prepare("SELECT key,value FROM app_settings WHERE key LIKE 'p2p:%' AND value LIKE '%\"receiptKey\":\"receipts/%' LIMIT ?").bind(limit * 5).all<{ key: string; value: string }>()).results;
  let removed = 0;
  for (const row of rows) {
    if (removed >= limit) break;
    let s: any;
    try {
      s = JSON.parse(row.value);
    } catch {
      continue;
    }
    if (!s?.receiptKey || !(Number(s.submittedAt) > 0) || Number(s.submittedAt) >= cutoff) continue;
    await deleteMedia(s.receiptKey);
    const { receiptKey: _gone, ...rest } = s;
    await env.DB!.prepare('UPDATE app_settings SET value=?,updated_at=? WHERE key=?').bind(JSON.stringify({ ...rest, receiptDeletedAt: now }), new Date(now).toISOString(), row.key).run();
    removed++;
  }
  return removed;
}
