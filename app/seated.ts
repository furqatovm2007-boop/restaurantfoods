import { env } from 'cloudflare:workers';

/*
 * Door check-in -> hall map. A booking checked in by QR ("Mijoz keldi", app/api/manage/checkin) keeps its table
 * "occupied" on every 2D / 3D hall map (GET /api/tables `live`) from the check-in until the booking's end time,
 * counted in Samarkand time (UTC+5) — on every plan, not only with the camera's live-tables feature, and not cut
 * by the 20-minute expiry of staff/camera marks. A later staff mark that is not "occupied" (guest left, table
 * cleared, "free") ends it early. Bookings stay status 'confirmed' with checked_in_at set: that pair is the
 * checked-in state, so every availability query (status IN ('pending','confirmed')) keeps holding the table.
 */
export const TZ_OFFSET_MS = 5 * 3600000;
export const tashkentNow = (ms = Date.now()) => {
  const t = new Date(ms + TZ_OFFSET_MS).toISOString();
  return { date: t.slice(0, 10), minute: Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16)) };
};
const toMinute = (s: unknown) => {
  const m = /^(\d{2}):(\d{2})/.exec(String(s || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

export interface Seated {
  table_number: number;
  since: string;
  until: string;
}

/** Tables seated through a QR check-in right now (today in UTC+5, before the booking's end). */
export async function seatedTables(restaurantId: string, ms = Date.now()): Promise<Seated[]> {
  const { date, minute } = tashkentNow(ms);
  const rows = (
    await env.DB!.prepare("SELECT table_number,merged_table,slot,end_slot,checked_in_at FROM bookings WHERE restaurant_id=? AND date=? AND status='confirmed' AND checked_in_at IS NOT NULL")
      .bind(restaurantId, date)
      .all<any>()
  ).results;
  if (!rows.length) return [];
  const marks = new Map<number, { status: string; updated_at: string }>(
    (await env.DB!.prepare('SELECT table_number,status,updated_at FROM table_live_status WHERE restaurant_id=?').bind(restaurantId).all<any>()).results.map((m: any) => [Number(m.table_number), m]),
  );
  const nowIso = new Date(ms).toISOString();
  const out: Seated[] = [];
  for (const b of rows) {
    const start = toMinute(b.slot);
    let end = String(b.end_slot || '') ? toMinute(b.end_slot) : start + 120;
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (end <= start) end += 1440; // ends after midnight
    if (minute >= end || String(b.checked_in_at) > nowIso) continue;
    const until = String(b.end_slot || '').slice(0, 5) || `${String(Math.floor((end % 1440) / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
    for (const n of [b.table_number, b.merged_table]) {
      if (n === null || n === undefined || n === '') continue;
      const mark = marks.get(Number(n));
      if (mark && mark.status !== 'occupied' && String(mark.updated_at) > String(b.checked_in_at)) continue;
      out.push({ table_number: Number(n), since: String(b.checked_in_at), until });
    }
  }
  return out;
}

/** The map's live list with check-in seats added: a fresher non-occupied mark wins, an occupied one stays as is. */
export function withSeated(live: any[], seated: Seated[]) {
  const byTable = new Map<number, any>(live.map((l) => [Number(l.table_number), l]));
  for (const s of seated) {
    const l = byTable.get(s.table_number);
    if (l?.status === 'occupied') {
      byTable.set(s.table_number, { ...l, until: s.until });
      continue;
    }
    if (l && String(l.updated_at) > s.since) continue;
    byTable.set(s.table_number, { table_number: s.table_number, status: 'occupied', source: 'checkin', confidence: 1, updated_at: s.since, since: s.since, until: s.until });
  }
  return [...byTable.values()];
}
