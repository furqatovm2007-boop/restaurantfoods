import { env } from 'cloudflare:workers';
import { ApiError } from './http';

/*
 * A restaurant's own payment details (set by its owner or the admin; no migration: app_settings pay:<restaurantId>):
 *  clickPayUrl — the restaurant's Click Business / Click Pass payment link (https://…click.uz/…): the guest gets a
 *                1-tap "Click orqali to‘lash" button with the exact amount and the booking id added;
 *  card, holder — the restaurant's card, shown when there is no Click link.
 * Without either the central card (app/p2p.ts) is used. The receipt check stays the same.
 */
export interface RestaurantPay {
  clickPayUrl: string;
  card: string;
  holder: string;
}
const EMPTY: RestaurantPay = { clickPayUrl: '', card: '', holder: '' };
const key = (id: string) => 'pay:' + id;

export async function getRestaurantPay(restaurantId: string): Promise<RestaurantPay> {
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key(restaurantId)).first<{ value: string }>();
  try {
    return row ? { ...EMPTY, ...JSON.parse(row.value) } : { ...EMPTY };
  } catch {
    return { ...EMPTY };
  }
}

/** Only https links on click.uz (my.click.uz, indoor.click.uz…); amount / transaction_param are added per booking. */
export function clickUrl(raw: unknown) {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (!v) return '';
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    throw new ApiError(400, 'Click havolasi noto‘g‘ri.');
  }
  if (u.protocol !== 'https:' || !/(^|\.)click\.uz$/.test(u.hostname)) throw new ApiError(400, 'Click havolasi https://…click.uz bilan boshlanishi kerak (masalan https://my.click.uz/services/pay?service_id=…&merchant_id=…).');
  u.searchParams.delete('amount');
  u.searchParams.delete('transaction_param');
  return u.toString().slice(0, 500);
}
export function cardNumber(raw: unknown) {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length !== 16) throw new ApiError(400, 'Karta raqami 16 ta raqam bo‘lishi kerak.');
  return d.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export async function saveRestaurantPay(restaurantId: string, b: Record<string, unknown>) {
  const value: RestaurantPay = { clickPayUrl: clickUrl(b.clickPayUrl), card: cardNumber(b.cardNumber), holder: String(b.cardHolder ?? '').trim().slice(0, 60) };
  if (value.card && !value.holder) throw new ApiError(400, 'Karta egasining ismini kiriting.');
  if (!value.clickPayUrl && !value.card) await env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind(key(restaurantId)).run();
  else await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'pay') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key(restaurantId), JSON.stringify(value), new Date().toISOString()).run();
  return value;
}

/*
 * The restaurant's own online payment accounts, typed in by its owner (no migration): app_settings
 *  clickkeys:<restaurantId> — Click Business (SHOP-API): service, merchant, optional merchant user, secret key;
 *  paymekeys:<restaurantId> — Payme Business (Merchant API): merchant (cash register) id and its key.
 * The method opens for the restaurant's guests at once and the money goes straight to the restaurant. The key is kept
 * encrypted (AES-GCM under a key derived from RF_PROXY_SECRET, as app/ai-key.ts) and is never sent back to a browser.
 * `verified` is set by the first payment completed with these keys (app/api/payments/*); until then the card stays
 * beside it, so a mistyped key cannot leave the guests without a way to pay.
 */
export interface ClickKeys {
  serviceId: string;
  merchantId: string;
  userId: string;
  secret: string;
  verified?: boolean;
}
export interface PaymeKeys {
  merchantId: string;
  secret: string;
  verified?: boolean;
}
export type OwnPay = { click: ClickKeys | null; payme: PaymeKeys | null };
type Kind = 'click' | 'payme';
type Row = { iv: string; data: string; verified?: boolean; serviceId?: string; merchantId?: string; userId?: string };
const keyOf = (kind: Kind, id: string) => kind + 'keys:' + id;
const enc = new TextEncoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
const master = () => String((env as unknown as Record<string, string | undefined>).RF_PROXY_SECRET || '').trim();
async function sealKey(kind: Kind) {
  const base = await crypto.subtle.importKey('raw', enc.encode(master()), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(`rf-${kind}-key`), info: enc.encode('v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function rowOf(kind: Kind, restaurantId: string): Promise<Row | null> {
  const row = restaurantId ? await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(keyOf(kind, restaurantId)).first<{ value: string }>() : null;
  try {
    return row ? (JSON.parse(row.value) as Row) : null;
  } catch {
    return null;
  }
}
async function opened(kind: Kind, restaurantId: string) {
  const r = await rowOf(kind, restaurantId);
  if (!r || !master()) return null;
  try {
    const secret = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(r.iv) }, await sealKey(kind), unb64(r.data)));
    return { serviceId: r.serviceId || '', merchantId: r.merchantId || '', userId: r.userId || '', secret, verified: !!r.verified };
  } catch {
    return null;
  }
}
async function store(kind: Kind, restaurantId: string, fields: Omit<Row, 'iv' | 'data'>, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealKey(kind), enc.encode(secret)));
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(keyOf(kind, restaurantId), JSON.stringify({ ...fields, iv: b64(iv), data: b64(data) }), new Date().toISOString(), kind).run();
}
const forget = (kind: Kind, restaurantId: string) => env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind(keyOf(kind, restaurantId)).run();
const needMaster = () => {
  if (!master()) throw new ApiError(503, 'To‘lov kalitini saqlab bo‘lmadi. Administratorga murojaat qiling.');
};
/** The restaurant's keys, or null when it has none (or they cannot be opened). Server only. */
export const clickAccount = (restaurantId: string): Promise<ClickKeys | null> => opened('click', restaurantId);
export const paymeAccount = async (restaurantId: string): Promise<PaymeKeys | null> => {
  const r = await opened('payme', restaurantId);
  return r && { merchantId: r.merchantId, secret: r.secret, verified: r.verified };
};
/** Both accounts, or null when the restaurant has neither (then the site's own keys count). */
export async function ownPay(restaurantId: string): Promise<OwnPay | null> {
  const [click, payme] = await Promise.all([clickAccount(restaurantId), paymeAccount(restaurantId)]);
  return click || payme ? { click, payme } : null;
}
/** What the owner's form shows: everything but the secrets. */
export async function clickView(restaurantId: string) {
  const r = await clickAccount(restaurantId);
  return { serviceId: r?.serviceId || '', merchantId: r?.merchantId || '', userId: r?.userId || '', connected: !!r, verified: !!r?.verified };
}
export async function paymeView(restaurantId: string) {
  const r = await paymeAccount(restaurantId);
  return { merchantId: r?.merchantId || '', connected: !!r, verified: !!r?.verified };
}
const field = (b: Record<string, unknown>, k: string) => String(b[k] ?? '').trim();
export async function saveClickAccount(restaurantId: string, b: Record<string, unknown>) {
  const [serviceId, merchantId, userId, typed] = ['serviceId', 'merchantId', 'merchantUserId', 'secretKey'].map((k) => field(b, k));
  if (!serviceId && !merchantId && !userId && !typed) {
    await forget('click', restaurantId);
    return clickView(restaurantId);
  }
  needMaster();
  const digits = /^\d{1,12}$/;
  if (!digits.test(serviceId)) throw new ApiError(400, 'Service ID faqat raqamlardan iborat bo‘lishi kerak.');
  if (!digits.test(merchantId)) throw new ApiError(400, 'Merchant ID faqat raqamlardan iborat bo‘lishi kerak.');
  if (userId && !digits.test(userId)) throw new ApiError(400, 'Merchant User ID faqat raqamlardan iborat bo‘lishi kerak.');
  const old = await clickAccount(restaurantId);
  // An empty secret keeps the saved one, but only for the same service.
  const secret = typed || (old?.serviceId === serviceId ? old.secret : '');
  if (!/^\S{4,128}$/.test(secret)) throw new ApiError(400, 'Secret key’ni kiriting (Click bergan maxfiy kalit, bo‘sh joysiz).');
  const verified = !!old?.verified && old.serviceId === serviceId && old.merchantId === merchantId && old.secret === secret;
  await store('click', restaurantId, { serviceId, merchantId, userId, verified }, secret);
  return clickView(restaurantId);
}
export async function savePaymeAccount(restaurantId: string, b: Record<string, unknown>) {
  const merchantId = field(b, 'merchantId'),
    typed = field(b, 'secretKey');
  if (!merchantId && !typed) {
    await forget('payme', restaurantId);
    return paymeView(restaurantId);
  }
  needMaster();
  if (!/^[0-9a-f]{24}$/i.test(merchantId)) throw new ApiError(400, 'Payme Merchant ID 24 ta belgidan iborat bo‘lishi kerak (raqamlar va a–f harflari).');
  const old = await paymeAccount(restaurantId);
  const secret = typed || (old?.merchantId === merchantId ? old.secret : '');
  if (!/^\S{8,128}$/.test(secret)) throw new ApiError(400, 'Payme kalitini kiriting (kassa kaliti, bo‘sh joysiz).');
  await store('payme', restaurantId, { merchantId, verified: !!old?.verified && old.merchantId === merchantId && old.secret === secret }, secret);
  return paymeView(restaurantId);
}
/** A payment was completed with these keys: they work. */
async function markVerified(kind: Kind, restaurantId: string) {
  const r = await rowOf(kind, restaurantId);
  if (r && !r.verified) await env.DB!.prepare('UPDATE app_settings SET value=? WHERE key=?').bind(JSON.stringify({ ...r, verified: true }), keyOf(kind, restaurantId)).run();
}
export const markClickVerified = (restaurantId: string) => markVerified('click', restaurantId);
export const markPaymeVerified = (restaurantId: string) => markVerified('payme', restaurantId);
