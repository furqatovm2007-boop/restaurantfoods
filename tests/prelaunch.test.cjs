const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Pre-launch audit: /r/<id> rich previews (Open Graph for Telegram / WhatsApp, the app for people, DEMO labelled,
// branded fallback), the share button uses it; staff-only scripts are lazy (RFLazy) and never needed by guests;
// static caching rules; every live API answer stays no-store.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:0}})}}};
 const cw={'cloudflare:workers':{env:{DB}}};
 const route=load('app/r/[id]/route.ts',{...cw,'../../review-rules':load('app/review-rules.ts',{})});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const add=(v)=>{for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?'2026-01-01':c==='tables'||c==='floors'?1:'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 add({id:'r1',name:'Oqsaroy <b>',owner_id:'o',status:'active',cuisine:'Milliy',address:'Registon ko‘chasi 1',image_url:'/api/media?key=photos/x.jpg'});
 add({id:'rf-demo-1',name:'[DEMO] Plov House',owner_id:'o',status:'active',cuisine:'Milliy',address:'Samarqand, Registon',image_url:''});
 add({id:'off',name:'Hidden',owner_id:'o',status:'pending'});
 const get=async(p)=>{const r=await route.GET(new Request('https://restaurantfoods.online'+p));return {status:r.status,cc:r.headers.get('cache-control'),html:await r.text()}};
 const meta=(h,p)=>(h.match(new RegExp(`<meta property="${p}" content="([^"]*)"`))||[])[1];
 let r=await get('/r/r1');assert.equal(r.status,200);
 assert.equal(meta(r.html,'og:title'),'Oqsaroy &lt;b&gt; — RestaurantFoods','escaped title');
 assert.equal(meta(r.html,'og:description'),'Milliy · Registon ko‘chasi 1, Samarqand · 3D zalda stol band qiling');
 assert.equal(meta(r.html,'og:image'),'https://restaurantfoods.online/api/media?key=photos/x.jpg','absolute cover image');
 assert.match(r.html,/http-equiv="refresh" content="0;url=\/#\/restaurant\/r1"/);assert.match(r.html,/name="twitter:card" content="summary_large_image"/);
 assert.equal(r.cc,'public, max-age=600');
 r=await get('/r/rf-demo-1');assert.match(meta(r.html,'og:title'),/^\[DEMO\] Plov House/);assert.equal(meta(r.html,'og:image'),'https://restaurantfoods.online/og-default.png','branded fallback');assert.doesNotMatch(meta(r.html,'og:description'),/Samarqand, Samarqand/);
 r=await get('/r/off');assert.equal(r.status,404,'not active: no card');assert.match(r.html,/#\/discover/);
 r=await get('/r/..%2F..%2Fetc');assert.equal(r.status,404);
 assert.ok(fs.existsSync('public/og-default.png'));
 assert.match(fs.readFileSync('public/share-invite.js','utf8'),/\$\{SITE\}\/r\/\$\{encodeURIComponent\(info\.rid/,'"Do‘stlarga yuborish" shares /r/<id>');
 // Staff-only scripts are lazy; guest scripts stay.
 const html=fs.readFileSync('app/site-html.ts','utf8');
 const lazy=[...html.matchAll(/rel=\\"rf-lazy\\" href=\\"\/([a-z0-9-]+)\.js/g)].map(m=>m[1]);
 assert.deepEqual(lazy.sort(),['admin-hub','alerts','cabinet-hub','checkin','courier-shift','daily-report','dish-sales','hall-editor','hall-pos','kitchen','menu-import','no-show','pos','smart-vision','stoplist','users-hub','walkin']);
 for(const g of ['mvp','restaurant','promos','decor','tables','growth','pano360','share-invite','table-service','tg-auth','amenities','banquet'])assert.match(html,new RegExp(`<script src=\\\\"/${g}\\.js\\?v=\\d+\\\\" defer>`),g+' stays eager for guests');
 const mode=fs.readFileSync('public/mvp-mode.js','utf8');assert.match(mode,/window\.RFLazy/);assert.match(fs.readFileSync('ui/restaurant.js','utf8'),/RFLazy\.needed\(state\.user\)\|\|route==='chek'\)\)await RFLazy\.staff\(\)/);
 // Caching: immutable only for content-named files; the live API is never cached.
 const hd=fs.readFileSync('public/_headers','utf8');for(const p of ['/vendor/*','/_next/static/*','/audio/*'])assert.ok(hd.includes('\n'+p+'\n'),p);
 assert.equal((hd.match(/^ +Cache-Control:/gm)||[]).length,4,'no overlapping Cache-Control rules');
 const http=load('app/http.ts',cw);assert.match(http.json({}).headers.get('cache-control'),/no-store/);
 assert.match(fs.readFileSync('build/sites-worker.ts','utf8'),/path\.startsWith\("\/api\/"\) && !response\.headers\.has\("Cache-Control"\)/);
 // Kassa takings are money: manager / owner only.
 assert.match(fs.readFileSync('app/api/pos/route.ts','utf8'),/today: level === 'manager' \|\| level === 'owner' \? today : null/);
 // 3D design partner: only with the 3D hall service, below "Ariza yuborish"; never in the 360° pane.
 {const hp=fs.readFileSync('public/hall-plan.js','utf8');assert.match(hp,/class="v3d-p3d" data-only="hall3d"/);assert.match(hp,/href="tel:\$\{PARTNER_3D\.tel\}"/);assert.match(hp,/tel: '\+998953300700'/);assert.match(hp,/href="https:\/\/t\.me\/\$\{PARTNER_3D\.tg\}" target="_blank" rel="noopener noreferrer"/);
  const pane=hp.slice(hp.indexOf('data-pane="pano360"'),hp.indexOf('data-pane="hall3d"'));assert.ok(!/Legend|partner3d/.test(pane),'no partner contact in the 360° section');
  for(const t of ['3D dizayn hamkori — Legend Style Design','Партнёр по 3D-дизайну — Legend Style Design','3D Design Partner — Legend Style Design'])assert.ok(hp.includes(t),t);}
 console.log('PASS pre-launch: /r/<id> Open Graph (escaped, absolute image, DEMO, fallback, redirect), share links, lazy staff scripts, static caching, API no-store, Kassa takings gate');
})().catch(e=>{console.error(e);process.exitCode=1});
