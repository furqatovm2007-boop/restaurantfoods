const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Admin "Butunlay o‘chirish" (app/restaurant-purge.ts) on the real schema with foreign keys ON (like D1): a restaurant
// with bookings, deposits, orders, reviews, menu, tables, staff, settings and photos is wiped in one batch (no FK error),
// a flower order only loses its booking link, its photos leave R2, another restaurant is untouched; every migration-seeded
// DEMO venue goes with "Barcha DEMO" — and the public catalog query never lists a demo venue.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=ON');
 const DB={prepare(sql){let args=[];assert.ok((sql.match(/\b(UNION|INTERSECT|EXCEPT)\b/g)||[]).length<5,'D1 allows at most 5 terms in a compound SELECT');return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async list=>{db.exec('BEGIN');try{for(const s of list)await s.run();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const deleted=[];const env={DB,BUCKET:{delete:async k=>deleted.push(...[].concat(k))}},cw={'cloudflare:workers':{env}},http=load('app/http.ts',cw);
 const pg=load('app/restaurant-purge.ts',{...cw,'./http':http}),mvp=load('app/mvp.ts',cw);
 const demosSeeded=db.prepare("SELECT COUNT(*) n FROM restaurants WHERE id LIKE 'rf-demo-%' OR is_demo=1").get().n;assert.ok(demosSeeded>=10,'the migrations seed demo venues');
 const U='11111111-1111-1111-1111-111111111111',P=k=>`/api/media?key=photos%2F${k}.jpg`;
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const rest=(id,name,extra={})=>{const v={id,name,owner_id:'own',status:'active',...extra};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?'2026-01-01':'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 rest('r1','Sinov Kafe',{image_url:P(U),gallery:JSON.stringify([P('22222222-2222-2222-2222-222222222222')])});rest('r2','Haqiqiy Restoran');
 const fill=(t,v)=>{const cs=db.prepare(`PRAGMA table_info("${t}")`).all();for(const c of cs)if(!(c.name in v)&&c.notnull&&c.dflt_value==null)v[c.name]=/at$|expires/.test(c.name)?'2026-01-01':/int|real|num/i.test(c.type)?1:'x';db.prepare(`INSERT INTO "${t}" (${Object.keys(v).map(k=>'"'+k+'"')}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 for(const rid of ['r1','r2']){
  fill('bookings',{id:'b-'+rid,restaurant_id:rid,user_id:'u',status:'confirmed',date:'2999-01-01',table_number:1});
  fill('deposits',{id:'d-'+rid,booking_id:'b-'+rid,restaurant_id:rid});
  fill('orders',{id:'o-'+rid,restaurant_id:rid,user_id:'u',items:'[]',status:'pending'});
  fill('reviews',{id:'rv-'+rid,restaurant_id:rid,user_id:'u',stars:5});
  fill('menu',{id:'m-'+rid,restaurant_id:rid,name:'Osh',price:1,image_url:rid==='r1'?P('33333333-3333-3333-3333-333333333333'):''});
  fill('restaurant_tables',{id:'t-'+rid,restaurant_id:rid,number:1,view_url:rid==='r1'?P('44444444-4444-4444-4444-444444444444'):''});
  fill('restaurant_staff',{restaurant_id:rid,user_id:'w-'+rid,role:'waiter'});
  fill('service_requests',{id:'q-'+rid,restaurant_id:rid,table_number:1,kind:'waiter'});
  for(const k of ['decor:'+rid,'hallscene:'+rid,'theme:'+rid,'kds:o-'+rid,'hpin:o-'+rid,'kds:b:b-'+rid,'dish3d:m-'+rid,'srvby:q-'+rid])db.prepare("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES (?,?,'now','t')").run(k,k.startsWith('dish3d:')&&rid==='r1'?'/api/media/model?key=models%2F55555555-5555-5555-5555-555555555555.glb':'{}');
 }
 fill('flower_orders',{id:'f1',user_id:'u',booking_id:'b-r1'});
 db.prepare("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES ('hall3d-leads',?,'now','t'),('openai_key','secret','now','t')").run(JSON.stringify([{id:'l1',restaurantId:'r1'},{id:'l2',restaurantId:'r2'}]));
 // Purge r1.
 const res=await pg.purgeRestaurant('r1','admin');assert.equal(res.ok,true);
 const left=(t,rid='r1')=>db.prepare(`SELECT COUNT(*) n FROM "${t}" WHERE restaurant_id=?`).get(rid).n;
 for(const t of ['bookings','deposits','orders','reviews','menu','restaurant_tables','restaurant_staff','service_requests'])assert.equal(left(t),0,t+' wiped');
 assert.ok(!db.prepare("SELECT 1 FROM restaurants WHERE id='r1'").get(),'restaurant row gone');
 assert.deepEqual(db.prepare("SELECT key FROM app_settings WHERE key LIKE '%r1%' OR key LIKE '%-r1'").all().map(r=>r.key),[],'all its settings gone (incl. order / booking / dish / request ones)');
 assert.equal(db.prepare("SELECT booking_id FROM flower_orders WHERE id='f1'").get().booking_id,null,'flower order kept, link removed');
 assert.deepEqual(JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='hall3d-leads'").get().value).map(l=>l.id),['l2'],'its 3D request removed');
 assert.deepEqual(deleted.sort(),['models/55555555-5555-5555-5555-555555555555.glb','photos/11111111-1111-1111-1111-111111111111.jpg','photos/22222222-2222-2222-2222-222222222222.jpg','photos/33333333-3333-3333-3333-333333333333.jpg','photos/44444444-4444-4444-4444-444444444444.jpg'],'its photos and 3D models leave R2');
 assert.equal(db.prepare("SELECT action FROM admin_audit WHERE target_id='r1'").get().action,'restaurant-purge','audited');
 // r2 untouched; platform settings untouched.
 for(const t of ['bookings','deposits','orders','reviews','menu','restaurant_tables','restaurant_staff'])assert.equal(left(t,'r2'),1,'r2 '+t+' kept');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM app_settings WHERE key LIKE '%r2%'").get().n,8);assert.ok(db.prepare("SELECT 1 FROM app_settings WHERE key='openai_key'").get());
 // All demo venues at once (they have menus, tables and reviews from the migrations).
 const all=await pg.purgeDemoRestaurants('admin');assert.equal(all.count,demosSeeded);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM restaurants WHERE id LIKE 'rf-demo-%' OR is_demo=1").get().n,0,'no demo venue left');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM menu WHERE restaurant_id LIKE 'rf-demo-%'").get().n,0);
 assert.ok(db.prepare("SELECT 1 FROM restaurants WHERE id='r2'").get());
 await assert.rejects(pg.purgeRestaurant('nope','admin'),/topilmadi/);
 // Public catalog: demo / test venues never listed (server), whatever Supabase's demo switch says.
 rest('rf-demo-x','Demo X',{is_demo:1});rest('t1','[DEMO] Test',{});
 assert.equal(mvp.PUBLIC_DEMO,false);assert.equal(mvp.DEMO_SEED_ENABLED,false);
 assert.deepEqual(db.prepare(`SELECT id FROM restaurants r WHERE r.status='active' AND ${mvp.NOT_DEMO_SQL('r')} ORDER BY id`).all().map(r=>r.id),['r2']);
 // Every DEMO restaurant is listed while the admin's switch is on (off: platform-reset.test.cjs); the owner's test venue "Ehdhd" is kept in D1 but never listed.
 rest('rf-demo-lazurit','Lazurit Bistro',{is_demo:1});rest('eh','  EHDHD ',{is_demo:0});
 assert.deepEqual(db.prepare(`SELECT id FROM restaurants r WHERE r.status='active' AND ${mvp.LISTED_SQL('r')} ORDER BY id`).all().map(r=>r.id),['r2','rf-demo-lazurit','rf-demo-x','t1']);
 assert.ok(db.prepare("SELECT 1 FROM restaurants WHERE id='eh'").get(),'hidden, not deleted');
 db.exec("DELETE FROM restaurants WHERE id IN ('rf-demo-lazurit','eh')");
 const cat=fs.readFileSync('app/api/catalog/route.ts','utf8');
 assert.match(cat,/WHERE r\.status='active'"\+' AND '\+\(PUBLIC_DEMO\?NOT_HIDDEN_SQL\('r'\):LISTED_SQL\('r'\)\)\+" ORDER BY /);assert.ok(!/await ensureDemoAmanda\(/.test(cat),'no seeding on catalog reads');
 // Admin only, with the exact name (or DEMO) typed.
 const mg=fs.readFileSync('app/api/manage/route.ts','utf8');
 assert.match(mg,/if\(b\.action==='restaurant_purge'\)\{if\(u\.role!=='admin'\)throw new ApiError\(403/);assert.match(mg,/if\(b\.action==='restaurant_purge_demo'\)\{if\(u\.role!=='admin'\)throw new ApiError\(403,'Faqat administrator uchun\.'\);if\(b\.confirm!=='DEMO'\)/);
 // The page: no demo on the list, empty state, stale browser data cleaned.
 const ui=fs.readFileSync('ui/restaurant.js','utf8');assert.match(ui,/state\.catalog=d\.restaurants\.filter\(r=>r\.showcase\|\|!isDemoVenue\(r\)\)/,'only the flagged sample restaurant passes the demo filter');assert.match(ui,/Hozircha restoranlar qo‘shilmagan/);assert.match(ui,/function cleanStaleCatalogStore\(list\)/);assert.match(ui,/if\(cleanStaleCatalogStore\(state\.catalog\)\)\{window\.RFMvp\?\.cartBar\?\.\(\);/);
 console.log('PASS restaurant purge: one FK-safe batch (bookings, deposits, orders, reviews, menu, tables, staff, settings incl. per-order keys, 3D request), flower order unlinked, photos + models out of R2, others untouched, every migration-seeded DEMO venue purged; public catalog never lists demo / test venues; admin only; empty state + stale storage cleanup');
})().catch(e=>{console.error(e);process.exitCode=1});
