import { imageContent } from '../../image-content';
import { env } from 'cloudflare:workers';
import { identity } from '../../access';
import { restaurantAccess } from '../../staff';
import { ApiError, json, failure, sameOrigin, text, throttle } from '../../http';
import { putMedia, getMedia, folderFor, PUBLIC_KEY, MEDIA_PREFIX } from '../../media-store';
export const dynamic = 'force-dynamic';

const LIMIT = 5 * 1024 * 1024;
/*
 * POST /api/media (also /api/upload): one image, already compressed in the browser (public/file-upload.js
 * RFImage: WebP, 1200 px for dishes / decorations / tables, 1600 px for covers). The bytes are checked
 * (JPG / PNG / WebP only, whatever the header says), saved under the owner's folder in R2 (Supabase Storage as
 * fallback, app/media-store.ts) and linked as /api/media?key=… .
 *   ?restaurantId=…&kind=cover|gallery|table|dish   the restaurant's owner (or admin)
 *   ?scope=decor&restaurantId=…                      the restaurant's manager too  -> decorations/<id>/
 *   ?scope=menu&restaurantId=…                       photos from the AI menu import (manager too) -> menu/<id>/
 *   ?scope=flowers                                   florists                      -> flowers/<user>/
 */
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const u = await identity();
    const url = new URL(request.url),
      scope = url.searchParams.get('scope'),
      flowerPhoto = scope === 'flowers',
      menuPhoto = scope === 'menu',
      decorPhoto = scope === 'decor';
    if (decorPhoto || menuPhoto) {
      if (!u) throw new ApiError(401, 'Avval kiring.');
      await restaurantAccess(text(url.searchParams.get('restaurantId')), u, 'manager');
    } else if (!u || !(flowerPhoto ? ['florist', 'admin'] : ['restaurant_owner', 'admin']).includes(u.role)) throw new ApiError(403, 'Rasm yuklashga ruxsat yo‘q.');
    const restaurantId = flowerPhoto ? '' : text(url.searchParams.get('restaurantId'));
    if (!flowerPhoto && !decorPhoto && !menuPhoto) {
      const r = await env.DB!.prepare('SELECT owner_id FROM restaurants WHERE id=?').bind(restaurantId).first<any>();
      if (!r || (u!.role !== 'admin' && r.owner_id !== u!.userId)) throw new ApiError(403, 'Bu restoran sizga tegishli emas.');
    }
    // A whole menu has many dish photos at once.
    await (menuPhoto ? throttle('menu-photos:' + u!.userId, 200) : throttle('image:' + u!.userId, 20));
    if (Number(request.headers.get('content-length')) > LIMIT) throw new ApiError(413, 'Rasm 5 MB dan kichik bo‘lsin.');
    const reader = request.body?.getReader();
    if (!reader) throw new ApiError(400, 'Rasm yuborilmadi.');
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > LIMIT) {
          await reader.cancel();
          throw new ApiError(413, 'Rasm 5 MB dan kichik bo‘lsin.');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const content = imageContent(bytes);
    if (!content) throw new ApiError(400, 'Rasm ochilmadi. Boshqa JPG, PNG yoki WebP tanlang.');
    const kind = flowerPhoto ? 'flower' : decorPhoto ? 'decor' : menuPhoto || url.searchParams.get('kind') === 'dish' ? 'dish' : 'restaurant';
    const key = folderFor(kind, flowerPhoto ? u!.userId : restaurantId) + '/' + crypto.randomUUID() + '.' + content.ext;
    try {
      await putMedia(key, bytes, content.type, flowerPhoto ? { floristId: u!.userId } : { restaurantId });
    } catch {
      throw new ApiError(503, 'Rasm saqlash xizmati hozir ishlamayapti. Birozdan keyin qayta urinib ko‘ring.');
    }
    return json({ url: MEDIA_PREFIX + encodeURIComponent(key), key }, 201);
  } catch (e) {
    return failure(e);
  }
}

/** GET /api/media?key=… — public photos (old photos/<uuid> keys and the folder keys), cached for a year. */
export async function GET(request: Request) {
  try {
    const key = new URL(request.url).searchParams.get('key') || '';
    if (!PUBLIC_KEY.test(key)) throw new ApiError(404, 'Rasm topilmadi.');
    const object = await getMedia(key);
    if (!object) throw new ApiError(404, 'Rasm topilmadi.');
    return new Response(object.body, { headers: { 'Content-Type': object.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", ...(object.etag ? { ETag: object.etag } : {}) } });
  } catch (e) {
    return failure(e);
  }
}
