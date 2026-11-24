import { identity } from '../../access';
import { ApiError, json, failure, body, text, throttle } from '../../http';
import { restaurantAccess } from '../../staff';
import { env } from 'cloudflare:workers';
import { cleanDecoration, decorationsOf, saveDecorations, MAX_DECORATIONS, DECOR_CATEGORIES } from '../../decorations';
export const dynamic = 'force-dynamic';

/**
 * Public: a restaurant's switched-on decorations (?restaurantId=…); its owner / manager with &all=1 gets
 * the switched-off ones too. Without restaurantId: the active restaurants that offer decorations
 * ({ id, count, categories }) for the client's "Dekoratsiya" section.
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    if (!url.searchParams.get('restaurantId')) {
      const rows = (await env.DB!.prepare("SELECT s.key,s.value FROM app_settings s JOIN restaurants r ON r.id=substr(s.key,7) WHERE s.key LIKE 'decor:%' AND r.status='active' LIMIT 500").all<{ key: string; value: string }>()).results;
      const restaurants = [];
      for (const row of rows) {
        let list: any[] = [];
        try {
          list = JSON.parse(row.value || '[]');
        } catch {}
        const on = (Array.isArray(list) ? list : []).filter((d) => d && d.active !== false && typeof d.name === 'string');
        if (on.length) restaurants.push({ id: row.key.slice(6), count: on.length, categories: [...new Set(on.map((d) => (DECOR_CATEGORIES.includes(d.category) ? d.category : 'vip')))] });
      }
      return json({ restaurants });
    }
    const restaurantId = text(url.searchParams.get('restaurantId'));
    const list = await decorationsOf(restaurantId);
    if (url.searchParams.get('all') === '1') {
      await restaurantAccess(restaurantId, await identity(), 'manager');
      return json({ decorations: list });
    }
    return json({ decorations: list.filter((d) => d.active) });
  } catch (e) {
    return failure(e);
  }
}

/** Owner or manager: add / edit ('save') or remove ('delete') a decoration. */
export async function POST(request: Request) {
  try {
    const b = await body(request),
      u = await identity();
    const restaurantId = text(b.restaurantId);
    await restaurantAccess(restaurantId, u, 'manager');
    await throttle('decorations:' + u!.userId, 60);
    const list = await decorationsOf(restaurantId);
    if (b.action === 'delete') {
      const next = list.filter((d) => d.id !== text(b.id));
      if (next.length === list.length) throw new ApiError(404, 'Dekoratsiya topilmadi.');
      await saveDecorations(restaurantId, next, u!.userId);
      return json({ decorations: next });
    }
    if (b.action === 'toggle') {
      const id = text(b.id);
      if (!list.some((d) => d.id === id)) throw new ApiError(404, 'Dekoratsiya topilmadi.');
      const next = list.map((d) => (d.id === id ? { ...d, active: b.active === true } : d));
      await saveDecorations(restaurantId, next, u!.userId);
      return json({ decorations: next });
    }
    if (b.action !== 'save') throw new ApiError(400, 'Noma’lum amal.');
    const id = typeof b.decoration?.id === 'string' && list.some((d) => d.id === b.decoration.id) ? b.decoration.id : crypto.randomUUID();
    const item = cleanDecoration(b.decoration, id);
    const next = list.some((d) => d.id === id) ? list.map((d) => (d.id === id ? item : d)) : [...list, item];
    if (next.length > MAX_DECORATIONS) throw new ApiError(400, 'Bitta restoranda ' + MAX_DECORATIONS + ' tagacha dekoratsiya bo‘ladi.');
    await saveDecorations(restaurantId, next, u!.userId);
    return json({ decorations: next });
  } catch (e) {
    return failure(e);
  }
}
