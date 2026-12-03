import { env } from 'cloudflare:workers';
import { ApiError, integer, text } from './http';
import { tableMetaOf, saveTableMeta, cleanMeta, cleanScene, cleanZones, saveScene, sceneOf, zonesOf, cleanRot, HALL_M, KINDS, type TableMeta, type Rotation } from './hall-layout';
import { imageUrl } from './geo';

/*
 * The full-screen 2D hall editor (public/hall-editor.js) saves the whole hall in ONE atomic batch:
 *   POST /api/tables { action: 'hall_save', restaurantId, tables: [{ id?, number, floor, seats, x, y, kind, rot?, viewUrl? }],
 *                     removed: [id], floors?, zones?: { "1": "Asosiy zal", … }, scene?: [{ id, type, floor, x, y }] }
 *  - floors: zones (floors) in use, 1–10 — a new zone raises restaurants.floors; zones names them; scene = the hall
 *    landmarks (entrance, window, stage, bar, VIP area). rot: 0 / 90 (table meta). viewUrl: the owner's own 360°
 *    photo of that table (view_url), an uploaded image link or '' to remove it.
 *  - tables: every table that should be in the hall (active). With an id → that row is updated (position, seats,
 *    shape, number, floor); without → a new row, or the existing inactive row with that number is brought back.
 *  - removed: rows to take out of the hall (active = 0 — the row stays for history, guests no longer see it).
 *  - kind: 'rect' | 'round' | 'square' | 'booth' | 'vip' (kept in the table meta; the table row's shape is 'round' or
 *    'rectangle'). rot: 0–315° in 45° steps. width / length (metres) update the hall size.
 * Same columns as before (number, floor, seats, x, y, shape, active) — nothing in the schema changes, so the guests'
 * 2D booking view reads the hall as it always did. Rules kept from the old save paths: seats 1–30, x / y 4–96,
 * floors of the restaurant; a table with an upcoming booking keeps its number / floor and is not removed, and its
 * seats never drop below that booking's guests (409 with the table number). Renumbering is done through temporary
 * negative numbers inside the batch, so swapping #2 and #3 never trips the unique (restaurant, number) index. When
 * the owner places more tables than "Stollar soni", that count grows with them.
 */
export interface HallTable {
  id?: string;
  number: number;
  floor: number;
  seats: number;
  x: number;
  y: number;
  kind: 'rect' | 'round' | 'square' | 'booth' | 'vip';
  rot: Rotation;
  viewUrl?: string;
}
const MAX_TABLES = 200;

export async function saveHall(r: { id: string; floors: number; tables: number }, input: any, userId: string) {
  if (!Array.isArray(input?.tables) || input.tables.length > MAX_TABLES) throw new ApiError(400, 'Stollar ro‘yxati noto‘g‘ri.');
  const removedIds: string[] = Array.isArray(input?.removed) ? [...new Set<string>(input.removed.map((x: unknown) => text(x, 1, 80)))].slice(0, MAX_TABLES) : [];
  // Centre in % of the hall, 0.1 precision: the editor clamps by the table's real footprint (flush on a wall).
  const pos = (v: unknown) => Math.round(Math.max(0, Math.min(100, Number.isFinite(Number(v)) ? Number(v) : 50)) * 10) / 10;
  // A new zone (floor) may be added here, up to 10 like the restaurant form.
  const floors = Math.max(1, Math.min(10, Math.max(Number(r.floors) || 1, Number.isInteger(Number(input?.floors)) ? Number(input.floors) : 0)));
  const want: HallTable[] = input.tables.map((t: any) => {
    if (!t || typeof t !== 'object') throw new ApiError(400, 'Stol ma’lumoti noto‘g‘ri.');
    const kind: HallTable['kind'] = (KINDS as readonly string[]).includes(t.kind) ? t.kind : 'rect';
    const out: HallTable = { id: t.id ? text(t.id, 1, 80) : undefined, number: integer(t.number, 1, 999), floor: integer(t.floor, 1, floors), seats: integer(t.seats, 1, 30), x: pos(t.x), y: pos(t.y), kind, rot: kind === 'round' ? 0 : cleanRot(t.rot) };
    if (t.viewUrl !== undefined) out.viewUrl = t.viewUrl ? imageUrl(t.viewUrl) : '';
    return out;
  });
  const numbers = new Set<number>();
  for (const t of want) {
    if (numbers.has(t.number)) throw new ApiError(400, `Stol raqami takrorlangan: #${t.number}.`);
    numbers.add(t.number);
  }
  const rows = (await env.DB!.prepare('SELECT id,number,floor,seats,shape,active FROM restaurant_tables WHERE restaurant_id=?').bind(r.id).all<any>()).results;
  const byId = new Map(rows.map((x) => [x.id, x])),
    byNumber = new Map(rows.map((x) => [Number(x.number), x]));
  for (const t of want) if (t.id && !byId.has(t.id)) throw new ApiError(403, 'Stol bu restoranga tegishli emas.');
  for (const id of removedIds) if (!byId.has(id)) throw new ApiError(403, 'Stol bu restoranga tegishli emas.');
  const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const booked = async (number: number) =>
    await env.DB!.prepare("SELECT MAX(guests) AS g FROM bookings WHERE restaurant_id=? AND table_number=? AND date>=? AND status IN ('pending','confirmed')").bind(r.id, number, today).first<{ g: number | null }>();
  // A new table whose number belongs to a row: an inactive row comes back; an active row not being kept/updated is a clash.
  const keptIds = new Set(want.filter((t) => t.id).map((t) => t.id));
  for (const t of want)
    if (!t.id) {
      const row = byNumber.get(t.number);
      if (row && (row.active === 0 || removedIds.includes(row.id))) t.id = row.id;
      else if (row && !keptIds.has(row.id)) throw new ApiError(409, `#${t.number} raqamli stol allaqachon bor.`);
    }
  // Upcoming bookings: no renumber / floor move / removal, and no fewer seats than the guests.
  for (const t of want) {
    const old = t.id ? byId.get(t.id) : null;
    if (!old || old.active === 0) continue;
    if (old.number !== t.number || old.floor !== t.floor || t.seats < old.seats) {
      const b = await booked(old.number);
      if (b?.g) {
        if (old.number !== t.number || old.floor !== t.floor) throw new ApiError(409, `#${old.number}-stolda faol bron bor: raqami va qavatini hozir o‘zgartirib bo‘lmaydi.`);
        if (t.seats < b.g) throw new ApiError(409, `#${old.number}-stolda ${b.g} kishilik bron bor: o‘rinlar ${b.g} dan kam bo‘lmasin.`);
      }
    }
  }
  for (const id of removedIds) {
    if (keptIds.has(id) || want.some((t) => t.id === id)) continue;
    const old = byId.get(id);
    if (old.active && (await booked(old.number))?.g) throw new ApiError(409, `#${old.number}-stolda faol bron bor: uni hozir olib tashlab bo‘lmaydi.`);
  }
  const shape = (k: HallTable['kind']) => (k === 'round' ? 'round' : 'rectangle');
  const stmts: any[] = [];
  // 1) Rows that change number move to a temporary negative number first (unique index safe within the batch).
  const renum = want.filter((t) => t.id && byId.get(t.id).number !== t.number);
  renum.forEach((t, i) => stmts.push(env.DB!.prepare('UPDATE restaurant_tables SET number=? WHERE id=? AND restaurant_id=?').bind(-(i + 1), t.id, r.id)));
  // 2) Removed rows (not brought back) leave the hall.
  for (const id of removedIds) if (!want.some((t) => t.id === id)) stmts.push(env.DB!.prepare('UPDATE restaurant_tables SET active=0 WHERE id=? AND restaurant_id=?').bind(id, r.id));
  // 3) Every table of the hall: update or insert.
  for (const t of want) {
    if (t.id) stmts.push(env.DB!.prepare('UPDATE restaurant_tables SET number=?,floor=?,seats=?,x=?,y=?,shape=?,active=1,view_url=COALESCE(?,view_url) WHERE id=? AND restaurant_id=?').bind(t.number, t.floor, t.seats, t.x, t.y, shape(t.kind), t.viewUrl ?? null, t.id, r.id));
    else stmts.push(env.DB!.prepare('INSERT INTO restaurant_tables (id,restaurant_id,number,floor,seats,x,y,shape,active,view_url) VALUES (?,?,?,?,?,?,?,?,1,?)').bind((t.id = crypto.randomUUID()), r.id, t.number, t.floor, t.seats, t.x, t.y, shape(t.kind), t.viewUrl || ''));
  }
  // 4) "Stollar soni" grows with the hall.
  const top = Math.max(0, ...want.map((t) => t.number));
  if (top > (Number(r.tables) || 0)) stmts.push(env.DB!.prepare('UPDATE restaurants SET tables=? WHERE id=? AND tables<?').bind(top, r.id, top));
  // 5) A new zone raises the floor count (never lowers it: an emptied zone keeps its place).
  if (floors > (Number(r.floors) || 1)) stmts.push(env.DB!.prepare('UPDATE restaurants SET floors=? WHERE id=? AND floors<?').bind(floors, r.id, floors));
  // 6) The hall's real size (metres), when sent: the 2D plan keeps these proportions and draws tables to scale.
  const metres = (v: unknown) => {
    const n = Math.round(Number(v) * 10) / 10;
    if (!(n >= HALL_M[0] && n <= HALL_M[1])) throw new ApiError(400, `Zal o‘lchami ${HALL_M[0]}–${HALL_M[1]} metr bo‘lsin.`);
    return n;
  };
  let size: { width: number; length: number } | null = null;
  if (input?.width !== undefined || input?.length !== undefined) {
    size = { width: metres(input.width), length: metres(input.length) };
    stmts.push(env.DB!.prepare('UPDATE restaurants SET hall_width=?,hall_length=? WHERE id=?').bind(size.width, size.length, r.id));
  }
  if (stmts.length) await env.DB!.batch(stmts);
  // Kabinka (and back) in the table meta, the rest of each table's meta (zone, tags, walk-in) kept.
  const meta: Record<string, TableMeta> = await tableMetaOf(r.id);
  const next: Record<string, TableMeta> = {};
  for (const t of want) {
    const old = byId.get(t.id!) ? meta[String(byId.get(t.id!).number)] : undefined;
    next[String(t.number)] = cleanMeta({ ...(old || {}), kind: t.kind, rot: t.rot });
  }
  for (const [n, m] of Object.entries(meta)) if (!(n in next) && !want.some((t) => t.number === Number(n))) next[n] = m;
  await saveTableMeta(r.id, next, userId);
  // Landmarks and zone names (when sent).
  if (input?.scene !== undefined || input?.zones !== undefined) await saveScene(r.id, input?.scene !== undefined ? cleanScene(input.scene, floors) : await sceneOf(r.id), userId, input?.zones !== undefined ? cleanZones(input.zones, floors) : await zonesOf(r.id));
  return { ok: true, tables: want.map((t) => ({ id: t.id, number: t.number })), count: want.length, seats: want.reduce((s, t) => s + t.seats, 0), floors, ...(size || {}) };
}
