import { env } from 'cloudflare:workers';
import { countedReview } from '../../review-rules';
export const dynamic = 'force-dynamic';

/*
 * 🔗 Shareable restaurant link: /r/<restaurant id> ("Do‘stlarga yuborish", public/share-invite.js).
 * Telegram, WhatsApp and other link-preview bots read real Open Graph tags here (the SPA's #/restaurant/<id>
 * is invisible to them — a fragment never reaches the server): og:title "{Name} — RestaurantFoods",
 * og:description (cuisine · rating · address, Samarqand · "3D zalda stol band qiling"), og:image (the
 * restaurant's cover, else /og-default.png 1200×630). People are sent straight on to the app's restaurant page
 * (meta refresh + script, a plain link as the last resort). DEMO restaurants say so. Cached 10 minutes at the
 * edge (public data only).
 */
const ORIGIN = 'https://restaurantfoods.online';
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const abs = (u: string) => (/^https:\/\//.test(u) ? u : u.startsWith('/') ? ORIGIN + u : '');

export async function GET(request: Request) {
  const url = new URL(request.url);
  let id = '';
  try {
    id = decodeURIComponent(url.pathname.split('/')[2] || '');
  } catch {}
  const r = /^[A-Za-z0-9_-]{1,80}$/.test(id) ? await env.DB!.prepare("SELECT id,name,cuisine,address,image_url,is_demo FROM restaurants WHERE id=? AND status='active'").bind(id).first<any>() : null;
  const app = r ? `/#/restaurant/${encodeURIComponent(r.id)}` : '/#/discover';
  let title = 'RestaurantFoods — Samarqand restoranlari',
    description = 'Samarqanddagi restoranlar: menyu, 3D zal va onlayn stol bron qilish.',
    image = ORIGIN + '/og-default.png';
  if (r) {
    const demo = !!r.is_demo || String(r.id).startsWith('rf-demo-');
    const rate = demo ? null : await env.DB!.prepare(`SELECT AVG(rv.stars) AS avg,COUNT(*) AS n FROM reviews rv JOIN restaurants r ON r.id=rv.restaurant_id WHERE rv.restaurant_id=? AND ${countedReview('rv', 'r')}`).bind(r.id).first<{ avg: number | null; n: number }>().catch(() => null);
    const stars = rate?.n ? `⭐ ${Number(rate.avg).toFixed(1)} (${rate.n})` : '';
    const where = [String(r.address || '').trim(), /samarqand|samarkand|самарканд/i.test(String(r.address || '')) ? '' : 'Samarqand'].filter(Boolean).join(', ');
    title = `${demo ? '[DEMO] ' : ''}${String(r.name).replace(/^\[DEMO\]\s*/i, '')} — RestaurantFoods`;
    description = [r.cuisine, stars, where].filter(Boolean).join(' · ') + ' · 3D zalda stol band qiling';
    image = abs(String(r.image_url || '')) || image;
  }
  const canonical = ORIGIN + (r ? '/r/' + encodeURIComponent(r.id) : '/');
  const html = `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="noindex,follow"><link rel="canonical" href="${esc(r ? ORIGIN + '/uz/restaurants/' + encodeURIComponent(r.id) : ORIGIN)}"><meta property="og:type" content="website"><meta property="og:site_name" content="RestaurantFoods"><meta property="og:locale" content="uz_UZ"><meta property="og:url" content="${esc(canonical)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:alt" content="${esc(title)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(image)}"><meta name="theme-color" content="#12131A"><meta http-equiv="refresh" content="0;url=${esc(app)}"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#12131A;color:#E8E6E1;font:16px system-ui,sans-serif}a{color:#34D399}@media (prefers-color-scheme:light){body{background:#F4F0E8;color:#1E1F26}a{color:#047857}}</style></head><body><p><a href="${esc(app)}">${esc(r ? r.name : 'RestaurantFoods')} →</a></p><script>location.replace(${JSON.stringify(app)})</script></body></html>`;
  return new Response(html, { status: r ? 200 : 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=600', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' } });
}
