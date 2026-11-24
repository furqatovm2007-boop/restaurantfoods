/*
 * Service worker for the installable RestaurantFoods apps. It never caches pages or data (the
 * site and its prices must always be live) — only the site's static files, for speed (below); it shows a small offline page when there is
 * no network, so the installed app opens to a message instead of the browser error. That page
 * also shows the QR passes of active bookings that receipt.js saved in localStorage, so the
 * guest can still show the pass at the restaurant door with no internet.
 */
const OFFLINE = `<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RestaurantFoods</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#12131a;color:#f8fafc;font:16px system-ui,sans-serif;text-align:center;padding:24px"><div><p style="font-size:42px;margin:0">📡</p><h1 style="font-size:20px">Internet aloqasi yo‘q</h1><p style="color:#a7c1ca">Нет подключения к интернету · You are offline</p><button type="button" onclick="location.reload()" style="margin:6px 0 4px;min-height:44px;padding:0 22px;border:0;border-radius:12px;background:#00c9a7;color:#081521;font:600 15px system-ui,sans-serif">↻ Qayta urinish</button><div id="passes"></div></div><script>
addEventListener('online',function(){location.reload()});
(function(){var all={};try{all=JSON.parse(localStorage.getItem('rf_offline_passes')||'{}')||{}}catch(e){}
var now=Date.now(),box=document.getElementById('passes');
Object.keys(all).map(function(k){return all[k]}).filter(function(e){var b=e&&e.data&&e.data.booking;if(!b||!e.data.pass)return false;var end=Date.parse(b.date+'T'+String(b.endSlot||b.slot||'23:59').slice(0,5)+':00+05:00')||0;return end+3600000>now}).sort(function(a,b){return(a.data.booking.date+a.data.booking.slot)<(b.data.booking.date+b.data.booking.slot)?-1:1}).forEach(function(e){
var d=e.data,card=document.createElement('section');card.style.cssText='margin:18px auto 0;max-width:320px;padding:16px;border-radius:18px;background:#0f1f2b;border:1px solid #2fe3b555';
var h=document.createElement('h2');h.style.cssText='font-size:17px;margin:0 0 4px';h.textContent='🎟 '+d.restaurant.name;
var p=document.createElement('p');p.style.cssText='margin:0 0 10px;color:#a7c1ca';p.textContent=d.booking.date+' · '+String(d.booking.slot).slice(0,5)+' · Stol '+d.booking.table+(d.booking.mergedTable?'+'+d.booking.mergedTable:'')+' · '+d.booking.guests;
var qr=document.createElement('div');qr.style.cssText='background:#fff;border-radius:12px;padding:6px;display:inline-block';qr.innerHTML=e.qr[260];
var c=document.createElement('code');c.style.cssText='display:block;margin-top:10px;font-size:18px;letter-spacing:.12em';c.textContent=d.pass.code.replace(/(.{4})/g,'$1 ').trim();
var s=document.createElement('small');s.style.color='#a7c1ca';s.textContent='Restoranga kelganda shu QR kodni ko‘rsating · Покажите QR-код · Show this QR code';
card.append(h,p,qr,c,s);box.append(card)})})();
</script></body></html>`;
/*
 * Fast assets: the site's own static files (scripts, styles, images, fonts, sounds, 3D models — all versioned
 * with ?v=N; not sounds, see isAsset) are served from a cache and refreshed in the background (stale-while-revalidate). NEVER cached:
 * pages (HTML), /api/* (bookings, orders, menus, prices), any other site (Supabase, maps, Telegram), and
 * anything that is not a plain GET.
 */
const ASSETS = 'rf-assets-v1';
const ASSET_RE = /\.(?:js|css|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|glb|webmanifest|json)$/i;
const MAX_ASSETS = 250;
const isAsset = (req) => {
  if (req.method !== 'GET' || req.mode === 'navigate') return false;
  // Sound files are left to the browser: iPhone Safari plays audio through Range requests, which a cached
  // full response would break.
  if (req.headers.has('range')) return false;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return false;
  return ASSET_RE.test(url.pathname);
};
async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) await cache.delete(k);
}
async function fromCache(event) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request)
    .then((res) => {
      if (res.ok && res.type === 'basic') event.waitUntil(cache.put(event.request, res.clone()).then(() => trim(cache)));
      return res;
    })
    .catch(() => hit);
  if (hit) {
    event.waitUntil(fresh);
    return hit;
  }
  return fresh;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('rf-assets-') && k !== ASSETS).map((k) => caches.delete(k))))])));
// Online, page loads are left to the browser itself: re-sending them from the worker failed inside some
// in-app browsers (Telegram), which then showed "no internet" to a connected phone. The offline page is
// used only when the phone reports no network, or when the browser's own load fails twice in a row.
const offlinePage = () => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
self.addEventListener('fetch', (event) => {
  if (isAsset(event.request)) return event.respondWith(fromCache(event));
  if (event.request.mode !== 'navigate') return;
  if (self.navigator.onLine !== false) return;
  event.respondWith(fetch(event.request).catch(() => fetch(event.request.url, { credentials: 'include', cache: 'no-store' })).catch(offlinePage));
});
