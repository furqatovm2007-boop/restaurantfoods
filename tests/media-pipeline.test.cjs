const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Media pipeline: R2 first, Supabase Storage fallback, folder keys, /api/media serving old and new keys, the URL
// validators, deletion sync (dish photo replaced, decoration removed, restaurant cover replaced) and the 60-day
// receipt cleanup. Client-side WebP compression presets are checked in public/file-upload.js.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 DB.batch=async st=>{for(const s of st)await s.run()};
 // In-memory R2 that can be switched to "full".
 const r2={files:new Map(),full:false,deleted:[],async put(k,b,o){if(this.full)throw Error('quota');this.files.set(k,{b,o})},async get(k){const f=this.files.get(k);return f?{body:f.b,httpMetadata:f.o.httpMetadata,httpEtag:'"e"'}:null},async head(k){const f=this.files.get(k);return f?{customMetadata:f.o.customMetadata}:null},async delete(keys){for(const k of [].concat(keys)){this.deleted.push(k);this.files.delete(k)}}};
 // Supabase Storage stand-in (fetch).
 const sb={files:new Map(),calls:[]};
 const fakeFetch=async(url,init={})=>{url=String(url);sb.calls.push([init.method||'GET',url]);const m=/\/storage\/v1\/object\/media\/(.+)$/.exec(url);if(init.method==='POST'&&m){sb.files.set(decodeURIComponent(m[1]),init.body);return new Response('{}',{status:200})}if(init.method==='DELETE'){for(const k of JSON.parse(init.body).prefixes)sb.files.delete(k);return new Response('[]')}if(m&&sb.files.has(decodeURIComponent(m[1])))return new Response(sb.files.get(decodeURIComponent(m[1])),{headers:{'content-type':'image/webp'}});return new Response('',{status:404})};
 const env={DB,BUCKET:r2,SUPABASE_URL:'https://sb.test',SUPABASE_SERVICE_ROLE_KEY:'service-key'},cw={'cloudflare:workers':{env}};
 const ms=load('app/media-store.ts',cw,{fetch:fakeFetch,Response,AbortSignal});
 const J=x=>JSON.parse(JSON.stringify(x));
 const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64'));

 // Keys and folders.
 assert.equal(ms.folderFor('dish','r1'),'menu/r1');assert.equal(ms.folderFor('decor','r1'),'decorations/r1');assert.equal(ms.folderFor('cover','r1'),'restaurants/r1');assert.equal(ms.folderFor('flower','u/../x'),'flowers/ux','no path tricks');
 const U='0b0b0c0c-1111-4222-8333-444455556666';
 for(const k of ['photos/'+U+'.jpg','menu/r1/'+U+'.webp','restaurants/rf-demo-x/'+U+'.png','decorations/r1/'+U+'.webp'])assert.ok(ms.PUBLIC_KEY.test(k),k);
 for(const k of ['receipts/b1.webp','menu/../x/'+U+'.webp','menu/r1/'+U+'.gif','other/r1/'+U+'.webp'])assert.ok(!ms.PUBLIC_KEY.test(k),k);
 assert.equal(ms.keyOf('/api/media?key='+encodeURIComponent('menu/r1/'+U+'.webp')),'menu/r1/'+U+'.webp');assert.equal(ms.keyOf('https://elsewhere/x.jpg'),null);assert.equal(ms.keyOf('/demo-assets/food-pizza.jpg'),null);

 // R2 first; R2 refusing (quota) -> Supabase; STORAGE_PROVIDER=supabase -> Supabase first.
 assert.equal(await ms.putMedia('menu/r1/'+U+'.webp',png,'image/webp',{restaurantId:'r1'}),'r2');assert.ok(r2.files.has('menu/r1/'+U+'.webp'));
 assert.equal(r2.files.get('menu/r1/'+U+'.webp').o.httpMetadata.cacheControl,'public, max-age=31536000, immutable');
 r2.full=true;assert.equal(await ms.putMedia('menu/r1/a'+U.slice(1)+'.webp',png,'image/webp'),'supabase','fallback when R2 refuses');assert.ok(sb.files.has('menu/r1/a'+U.slice(1)+'.webp'));
 const viaSb=await ms.getMedia('menu/r1/a'+U.slice(1)+'.webp');assert.ok(viaSb,'read back through Supabase');
 r2.full=false;env.STORAGE_PROVIDER='supabase';assert.equal(await ms.putMedia('menu/r1/b'+U.slice(1)+'.webp',png,'image/webp'),'supabase');delete env.STORAGE_PROVIDER;
 const noSb=load('app/media-store.ts',{'cloudflare:workers':{env:{DB,BUCKET:{put:async()=>{throw Error('x')}}}}},{fetch:fakeFetch,Response,AbortSignal});
 await assert.rejects(noSb.putMedia('menu/r1/'+U+'.webp',png,'image/png'),/MEDIA_STORE_UNAVAILABLE/,'no fallback configured: a clear error');

 // Upload route: folder keys, served back with a year of cache; old photos/ keys still served.
 let user={userId:'owner',role:'restaurant_owner'};
 const http=load('app/http.ts',cw),noLimit={...http,throttle:async()=>{},sameOrigin:()=>{}};
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('owner','o@x','O','now','restaurant_owner')");
 db.exec("INSERT INTO restaurants(id,name,owner_id,status,image_url) VALUES ('r1','Osh','owner','active','/api/media?key=photos%2F"+U+".jpg')");
 const media=load('app/api/media/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':noLimit,'../../staff':{restaurantAccess:async()=>({r:{}})},'../../media-store':ms,'../../image-content':load('app/image-content.ts',{})});
 const up=(q)=>media.POST(new Request('https://t/api/media?'+q,{method:'POST',body:png,headers:{'Content-Type':'image/png'}}));
 let r=await up('kind=dish&restaurantId=r1');assert.equal(r.status,201);let j=await r.json();assert.match(j.key,/^menu\/r1\/[a-f0-9-]{36}\.png$/);assert.equal(j.url,'/api/media?key='+encodeURIComponent(j.key));
 r=await up('kind=cover&restaurantId=r1');assert.match((await r.json()).key,/^restaurants\/r1\//);
 r=await media.GET(new Request('https://t'+j.url));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'public, max-age=31536000, immutable');
 r2.files.set('photos/'+U+'.jpg',{b:png,o:{httpMetadata:{contentType:'image/jpeg'},customMetadata:{restaurantId:'r1'}}});assert.equal((await media.GET(new Request('https://t/api/media?key=photos%2F'+U+'.jpg'))).status,200,'old links keep working');
 assert.equal((await media.GET(new Request('https://t/api/media?key=receipts%2Fb1.webp'))).status,404,'receipts never public');
 assert.equal(fs.readFileSync('app/api/upload/route.ts','utf8').includes("export { POST } from '../media/route'"),true,'/api/upload alias');

 // URL validators accept the folder keys (geo + decorations).
 const geo=load('app/geo.ts',{'./http':http});assert.equal(geo.imageUrl(j.url),j.url);assert.throws(()=>geo.imageUrl('https://evil.test/x.jpg'));

 // Deletion sync: decoration removed -> its photo deleted.
 const decor=load('app/decorations.ts',{...cw,'./http':http,'./media-store':ms});
 const dk='decorations/r1/'+U+'.webp',dUrl='/api/media?key='+encodeURIComponent(dk);r2.files.set(dk,{b:png,o:{httpMetadata:{}}});
 await decor.saveDecorations('r1',[decor.cleanDecoration({name:'Sharlar',price:50000,image:dUrl},'d1')],'owner');
 await decor.saveDecorations('r1',[],'owner');assert.ok(!r2.files.has(dk),'removed decoration photo deleted');

 // 60-day receipts.
 const now=Date.parse('2026-12-25T12:00:00Z');
 r2.files.set('receipts/old-aaaa.webp',{b:png,o:{httpMetadata:{}}});r2.files.set('receipts/new-bbbb.webp',{b:png,o:{httpMetadata:{}}});
 db.prepare("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES ('p2p:old',?,'x','p2p'),('p2p:new',?,'x','p2p')").run(JSON.stringify({hash:'h1',receiptKey:'receipts/old-aaaa.webp',submittedAt:now-61*86400000}),JSON.stringify({hash:'h2',receiptKey:'receipts/new-bbbb.webp',submittedAt:now-10*86400000}));
 assert.equal(await ms.cleanupOldReceipts(now),1);assert.ok(!r2.files.has('receipts/old-aaaa.webp'));assert.ok(r2.files.has('receipts/new-bbbb.webp'),'recent receipt kept');
 const st=JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='p2p:old'").get().value);assert.equal(st.receiptKey,undefined);assert.equal(st.hash,'h1','hash kept: a re-used screenshot is still refused');
 assert.equal(await ms.cleanupOldReceipts(now),0,'idempotent');
 assert.match(fs.readFileSync('build/sites-worker.ts','utf8'),/cleanupOldReceipts\(\)/,'runs on the daily cron');

 // Server code paths: dish photo replaced / cover replaced -> old file deleted; restaurant purge covers folders + receipts.
 const manage=fs.readFileSync('app/api/manage/route.ts','utf8');
 assert.match(manage,/if\(oldPhoto&&oldPhoto!==\(photo\|\|''\)\)await deleteMedia\(oldPhoto\)/);assert.match(manage,/if\(r0\?\.image_url&&r0\.image_url!==next\)await deleteMedia\(r0\.image_url\)/);
 assert.match(manage,/if\(k\.startsWith\('menu\/'\)\)\{if\(k\.split\('\/'\)\[1\]!==restaurantId\)/,'a dish photo from another restaurant folder is refused');
 const purge=load('app/restaurant-purge.ts',{...cw,'./http':http,'./media-store':ms});
 assert.deepEqual(J(purge.mediaKeys('/api/media?key=menu%2Fr1%2F'+U+'.webp',{receiptKey:'receipts/b1-abc.webp'})).sort(),['menu/r1/'+U+'.webp','receipts/b1-abc.webp']);

 // Client-side compression.
 const fu=fs.readFileSync('public/file-upload.js','utf8');
 assert.match(fu,/cover: \{ max: 1600, q: 0\.82, target: 400 \* 1024 \}/);assert.match(fu,/dish: \{ max: 1200, q: 0\.8, target: 250 \* 1024 \}/);assert.match(fu,/'image\/webp'/);
 assert.match(fs.readFileSync('ui/restaurant.js','utf8'),/RFImage\.fromCanvas\(canvas,'dish'\)/);assert.match(fs.readFileSync('ui/tables.js','utf8'),/RFImage\.compress\(file,kind==='cover'\?'cover':'table'\)/);
 assert.match(fs.readFileSync('public/decor.js','utf8'),/RFImage\.fromCanvas\(cv, 'decor'\)/);assert.match(fs.readFileSync('public/flowers.js','utf8'),/RFImage\.compress\(picked, 'flower'\)/);assert.match(fs.readFileSync('public/mvp.js','utf8'),/RFImage\.compress\(picked0, 'receipt'\)/);
 console.log('PASS media pipeline: R2 first + Supabase fallback, folder keys, old links served, validators, delete sync, 60-day receipts, WebP presets');
})().catch(e=>{console.error(e);process.exit(1)});
