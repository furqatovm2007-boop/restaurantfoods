import { env } from 'cloudflare:workers';
import { ApiError } from './http';

/*
 * The hall as guests see it.
 *  - 3D hall (VIP, paid once): `has_3d_hall` is switched on by the site administrator after the team has
 *    measured the hall and built its model; until then every restaurant gets the 2D architectural plan.
 *    Kept in app_settings ('hall3d:<restaurant>') with the attached model / configuration (URL or notes).
 *  - Table details for the 2D plan: zone (main hall, terrace, VIP, window), kind (round, rectangular,
 *    VIP sofa) and amenity tags, per table number ('tablemeta:<restaurant>').
 *  - Ambience / landmarks: entrance, window, stage, bar, VIP area (and plants) placed by the owner
 *    ('hallscene:<restaurant>' { items, zones }). Nothing is drawn that the owner has not placed. `zones` names the
 *    floors ("Asosiy zal", "Teras", "Kabinkalar"…); a floor without a name shows as "N-qavat".
 *  - Table rotation (0 / 90°) for rectangular tables and booths lives in the table meta ('rot').
 *  - 3D hall requests from owners ('hall3d-leads'), for the administrator.
 * No schema change: these are small JSON values next to the other per-restaurant settings.
 */
export const ZONES = ['main', 'terrace', 'vip', 'window'] as const;
export const KINDS = ['round', 'rect', 'square', 'booth', 'vip'] as const;
export const TAGS = ['window', 'sofa', 'charger', 'quiet'] as const;
export const SCENE_TYPES = ['entrance', 'door', 'stage', 'music', 'bar', 'kitchen', 'wc', 'cashier', 'kids', 'stairs', 'column', 'wall', 'plant', 'window', 'vip'] as const;
/** Rotation on the 2D plan: 0–315° in 45° steps (tables and landmarks). Older plans stored only 0 / 90. */
export const ROTATIONS = [0, 45, 90, 135, 180, 225, 270, 315] as const;
export type Rotation = (typeof ROTATIONS)[number];
export const cleanRot = (v: unknown): Rotation => {
  const n = ((Math.round(Number(v) / 45) * 45) % 360 + 360) % 360;
  return (ROTATIONS as readonly number[]).includes(n) ? (n as Rotation) : 0;
};
/** The hall's real size in metres (restaurants.hall_width × hall_length): 2–300 m a side. */
export const HALL_M = [2, 300] as const;
export const PACKAGES = {
  small: { label: 'Kichik zal (15 tagacha stol)', price: 1900000 },
  standard: { label: 'Standart restoran (35 tagacha stol)', price: 3500000 },
  premium: { label: 'Premium / Ko‘p qavatli majmua', price: 5900000 },
} as const;
/*
 * Visual services the owner orders from us (the "3D zal va 360° ko‘rinish" calculator, public/hall-plan.js):
 *  - 3D interactive hall: $10 per m² of the hall (100 m² = $1 000);
 *  - 360° table panoramas: up to 10 tables $100, up to 20 $200, up to 30 $300, then +$10 for every table above 30.
 * Prices are shown at once (free); the request ("Ariza yuborish") goes to the admin panel and the admin Telegram.
 */
export const HALL3D_USD_PER_M2 = 10;
export const HALL3D_AREA = [10, 5000] as const;
export const hall3dQuote = (area: number) => Math.round(area * HALL3D_USD_PER_M2);
export const PANO_TABLES = [1, 500] as const;
export const PANO_TIERS = [
  { upTo: 10, usd: 100 },
  { upTo: 20, usd: 200 },
  { upTo: 30, usd: 300 },
] as const;
export const PANO_EXTRA_USD = 10;
export const panoQuote = (tables: number) => {
  const n = Math.max(1, Math.round(tables));
  const tier = PANO_TIERS.find((t) => n <= t.upTo);
  const last = PANO_TIERS[PANO_TIERS.length - 1];
  return tier ? tier.usd : last.usd + (n - last.upTo) * PANO_EXTRA_USD;
};
export type Zone = (typeof ZONES)[number];
export interface TableMeta {
  zone: Zone;
  kind: (typeof KINDS)[number] | '';
  tags: string[];
  /** 70/30 buffer: kept for walk-in guests only — shown on the plan, never bookable online. */
  walkin: boolean;
  /** Rotation on the plan, 0–315° in 45° steps. */
  rot: Rotation;
}
export interface SceneItem {
  id: string;
  type: (typeof SCENE_TYPES)[number];
  floor: number;
  x: number;
  y: number;
  rot?: Rotation;
}
export interface Hall3d {
  enabled: boolean;
  config: string;
  updatedAt: string;
}

async function read<T>(key: string, fallback: T): Promise<T> {
  const row = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>();
  try {
    return row ? (JSON.parse(row.value) as T) : fallback;
  } catch {
    return fallback;
  }
}
async function write(key: string, value: unknown, by: string) {
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by')
    .bind(key, JSON.stringify(value), new Date().toISOString(), by)
    .run();
}

export async function hall3dOf(restaurantId: string): Promise<Hall3d> {
  const v = await read<Partial<Hall3d>>('hall3d:' + restaurantId, {});
  return { enabled: v.enabled === true, config: typeof v.config === 'string' ? v.config : '', updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : '' };
}
/** Restaurants with the 3D hall switched on, in one query (catalog badges). */
export async function hall3dEnabled() {
  const rows = (await env.DB!.prepare("SELECT key,value FROM app_settings WHERE key LIKE 'hall3d:%'").all<{ key: string; value: string }>()).results;
  const out = new Set<string>();
  for (const r of rows) {
    try {
      if (JSON.parse(r.value).enabled === true) out.add(r.key.slice(7));
    } catch {}
  }
  return out;
}
/** The model / configuration: an https link (model file, viewer) or short notes for the team, ≤ 2000 chars. */
export function cleanConfig(v: unknown) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length > 2000) throw new ApiError(400, '3D konfiguratsiya 2000 belgidan oshmasin.');
  if (/^[a-z]+:/i.test(s) && !/^https:\/\//i.test(s)) throw new ApiError(400, 'Havola faqat https:// bilan boshlansin.');
  return s;
}
export async function saveHall3d(restaurantId: string, enabled: boolean, config: unknown, by: string) {
  const value: Hall3d = { enabled, config: cleanConfig(config), updatedAt: new Date().toISOString() };
  await write('hall3d:' + restaurantId, value, by);
  return value;
}

export function cleanMeta(input: any): TableMeta {
  const zone = ZONES.includes(input?.zone) ? input.zone : 'main';
  const kind = KINDS.includes(input?.kind) ? input.kind : '';
  const tags = Array.isArray(input?.tags) ? [...new Set(input.tags.filter((t: unknown) => TAGS.includes(t as any)))] as string[] : [];
  return { zone, kind, tags, walkin: input?.walkin === true, rot: kind === 'round' ? 0 : cleanRot(input?.rot) };
}
export async function tableMetaOf(restaurantId: string): Promise<Record<string, TableMeta>> {
  const raw = await read<Record<string, unknown>>('tablemeta:' + restaurantId, {});
  const out: Record<string, TableMeta> = {};
  for (const [k, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) if (/^\d{1,3}$/.test(k)) out[k] = cleanMeta(v);
  return out;
}
/** Table numbers kept for walk-in guests only (the owner's 70/30 buffer). */
export async function walkinTables(restaurantId: string) {
  return new Set(Object.entries(await tableMetaOf(restaurantId)).filter(([, m]) => m.walkin).map(([n]) => Number(n)));
}
/** Grace period: a booked table waits this many minutes after the start before it can go to a walk-in guest (app/grace.ts). */
export const GRACE_MIN = 20; // = NO_SHOW_MIN (app/no-show.ts): "20+ daq kechikdi"
export const WALKIN_ONLY = 'Bu stol faqat jonli (walk-in) mehmonlar uchun saqlangan. Boshqa stol tanlang.';
export async function saveTableMeta(restaurantId: string, meta: Record<string, TableMeta>, by: string) {
  await write('tablemeta:' + restaurantId, meta, by);
}

export function cleanScene(items: unknown, floors: number): SceneItem[] {
  if (!Array.isArray(items)) return [];
  if (items.length > 80) throw new ApiError(400, 'Zal elementlari 80 tadan oshmasin.');
  return items.map((i: any, n) => {
    if (!SCENE_TYPES.includes(i?.type)) throw new ApiError(400, 'Zal elementi turi noto‘g‘ri.');
    const num = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
    // Centre in % of the hall with 0.1 precision: the editor clamps by the real footprint, so a landmark can sit flush on a wall.
    const pct = (v: unknown) => Math.round(Math.max(0, Math.min(100, Number(v) || 0)) * 10) / 10;
    return { id: typeof i.id === 'string' && /^[\w-]{1,40}$/.test(i.id) ? i.id : 's' + n, type: i.type, floor: num(i.floor, 1, Math.max(1, floors)), x: pct(i.x), y: pct(i.y), rot: cleanRot(i.rot) };
  });
}
/** Zone names per floor: { "1": "Asosiy zal", "2": "Teras" } — 1–40 letters, at most 10 floors. */
export function cleanZones(input: unknown, floors: number): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    const n = Number(k);
    if (!Number.isInteger(n) || n < 1 || n > Math.min(10, Math.max(1, floors))) continue;
    const name = typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) : '';
    if (name) out[String(n)] = name;
  }
  return out;
}
export async function zonesOf(restaurantId: string): Promise<Record<string, string>> {
  const v = await read<{ zones?: unknown }>('hallscene:' + restaurantId, {});
  return cleanZones(v.zones, 10);
}
export async function sceneOf(restaurantId: string): Promise<SceneItem[]> {
  const v = await read<{ items?: unknown }>('hallscene:' + restaurantId, {});
  try {
    return cleanScene(v.items, 20);
  } catch {
    return [];
  }
}
export async function saveScene(restaurantId: string, items: SceneItem[], by: string, zones?: Record<string, string>) {
  // The zone names stay unless new ones are given (the older 2D constructor saves items only).
  await write('hallscene:' + restaurantId, { items, zones: zones ?? (await zonesOf(restaurantId)) }, by);
}

export interface Lead {
  id: string;
  restaurantId: string;
  restaurantName: string;
  ownerId: string;
  /** 'area': the 3D hall by m²; 'pano360': 360° table panoramas; older requests keep their package. */
  package: keyof typeof PACKAGES | 'area' | 'pano360';
  price: number;
  /** 'area' requests: the hall in m²; 'pano360': the table count; usd: the quote in US dollars. */
  area?: number;
  tables?: number;
  usd?: number;
  phone: string;
  note: string;
  status: 'new' | 'done';
  createdAt: string;
}
export const leadsOf = async () => (await read<Lead[]>('hall3d-leads', [])).filter((l) => l && typeof l.id === 'string');
export async function addLead(input: { restaurantId: string; restaurantName: string; ownerId: string; service?: unknown; package?: unknown; phone: unknown; note: unknown; area?: unknown; tables?: unknown }) {
  const service = input.service === 'pano360' ? 'pano360' : input.service === 'hall3d' || (input.area !== undefined && input.area !== null && input.area !== '') ? 'area' : null;
  if (!service) throw new ApiError(400, 'Xizmatni tanlang: 360° paket yoki 3D zal.');
  let area = 0,
    tables = 0,
    usd = 0;
  if (service === 'area') {
    area = Number(input.area);
    if (!Number.isFinite(area) || area < HALL3D_AREA[0] || area > HALL3D_AREA[1]) throw new ApiError(400, `Zal maydoni ${HALL3D_AREA[0]}–${HALL3D_AREA[1]} m² bo‘lishi kerak.`);
    area = Math.round(area);
    usd = hall3dQuote(area);
  } else {
    tables = Number(input.tables);
    if (!Number.isFinite(tables) || tables < PANO_TABLES[0] || tables > PANO_TABLES[1]) throw new ApiError(400, `Stollar soni ${PANO_TABLES[0]}–${PANO_TABLES[1]} bo‘lishi kerak.`);
    tables = Math.round(tables);
    usd = panoQuote(tables);
  }
  const phone = typeof input.phone === 'string' ? input.phone.replace(/[\s()-]/g, '') : '';
  if (phone && !/^\+\d{9,15}$/.test(phone)) throw new ApiError(400, 'Telefon raqami noto‘g‘ri.');
  const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) : '';
  const leads = await leadsOf();
  // One open request per restaurant and service a day (an older package request counts as the 3D hall).
  const same = (l: Lead) => (service === 'pano360' ? l.package === 'pano360' : l.package !== 'pano360');
  if (leads.some((l) => l.restaurantId === input.restaurantId && l.status === 'new' && same(l) && Date.now() - Date.parse(l.createdAt) < 86400000)) throw new ApiError(409, 'Arizangiz allaqachon qabul qilingan — mutaxassisimiz siz bilan bog‘lanadi.');
  const lead: Lead = { id: crypto.randomUUID(), restaurantId: input.restaurantId, restaurantName: input.restaurantName.slice(0, 120), ownerId: input.ownerId, package: service, price: 0, ...(service === 'area' ? { area } : { tables }), usd, phone, note, status: 'new', createdAt: new Date().toISOString() };
  await write('hall3d-leads', [lead, ...leads].slice(0, 200), input.ownerId);
  return lead;
}
export async function markLead(id: string, status: 'new' | 'done', by: string) {
  const leads = await leadsOf();
  const lead = leads.find((l) => l.id === id);
  if (!lead) throw new ApiError(404, 'Ariza topilmadi.');
  lead.status = status;
  await write('hall3d-leads', leads, by);
  return lead;
}
