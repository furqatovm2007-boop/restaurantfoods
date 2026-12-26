const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Admin -> Sozlamalar (app/api/admin/platform): the DEMO restaurant's switch and "Tozalash" on the full D1 schema with
// foreign keys ON and a row in every table; and the distances of "Yaqin restoranlar" (public/nearby.js).
const ADMIN='sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe';
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=ON');
 let failOn='';
 const DB={prepare(sql){let args=[];assert.ok((sql.match(/\b(UNION|INTERSECT|EXCEPT)\b/g)||[]).length<5,'D1 allows at most 5 terms in a compound SELECT');return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>{if(failOn&&sql.includes(failOn))throw new Error('boom');return{meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}},batch:async list=>{db.exec('BEGIN');try{for(const s of list)await s.run();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const deleted=[],env={DB,BUCKET:{delete:async k=>deleted.push(...[].concat(k))}},cw={'cloudflare:workers':{env}},http=load('app/http.ts',cw),mvp=load('app/mvp.ts',cw);
 const aa=load('app/account-admin.ts',{...cw,'./http':http}),pg=load('app/restaurant-purge.ts',{...cw,'./http':http,'./mvp':mvp}),media=load('app/media-store.ts',{...cw,'./http':http});
 const reset=load('app/platform-reset.ts',{...cw,'./http':http,'./account-admin':aa,'./restaurant-purge':pg,'./media-store':media});
 let user=null;const route=load('app/api/admin/platform/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':{...http,throttle:async()=>{}},'../../../account-admin':aa,'../../../mvp':mvp,'../../../platform-reset':reset});
 const post=b=>route.POST(new Request('https://test/api/admin/platform',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://test'},body:JSON.stringify(b)}));
 const count=t=>db.prepare(`SELECT COUNT(*) n FROM "${t}"`).get().n;
 const fill=(t,v)=>{const cols=db.prepare(`PRAGMA table_info("${t}")`).all();for(const c of cols)if(!(c.name in v)&&c.notnull&&c.dflt_value==null)v[c.name]=c.pk?'x-'+t:/^(id|.*_id)$/.test(c.name)?'x':/at$|_ms$|expires/.test(c.name)?1:/int|real|num/i.test(c.type)?1:'x';if(cols.some(c=>c.name==='id')&&!('id' in v))v.id=t+'-1';db.prepare(`INSERT INTO "${t}" (${Object.keys(v).map(k=>'"'+k+'"')}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 const photo=n=>`/api/media?key=photos%2F${String(n).repeat(8)}-1111-1111-1111-111111111111.jpg`;
 fill('accounts',{id:ADMIN,email:'a@x',name:'Admin',created_at:'now',role:'admin',telegram_chat_id:'555'});
 fill('accounts',{id:'tg:9',email:'',name:'Mijoz',created_at:'now',role:'customer',telegram_chat_id:'9'});fill('accounts',{id:'tg:2',email:'',name:'Ikkinchi admin',created_at:'now',role:'admin'});
 fill('restaurants',{id:'r1',name:'Sinov Kafe',owner_id:'tg:9',status:'active',image_url:photo(1)});fill('bookings',{id:'b1',restaurant_id:'r1',user_id:'tg:9',status:'confirmed',date:'2999-01-01'});fill('deposits',{id:'d1',restaurant_id:'r1',booking_id:'b1',state:'paid'});
 fill('menu',{id:'m1',restaurant_id:'r1',name:'Osh',price:1,image_url:photo(2)});

 // 1) The switch: listed, hidden for everyone, not re-created while off, back again when on (also after a purge).
 const listed=()=>db.prepare(`SELECT id FROM restaurants r WHERE r.status='active' AND ${mvp.LISTED_SQL('r')} ORDER BY id`).all().map(r=>r.id);
 const others=db.prepare("SELECT id FROM restaurants WHERE id LIKE 'rf-demo-%' AND status='active' ORDER BY id").all().map(r=>r.id);assert.ok(others.length>=10);
 await mvp.ensureShowcase();const all=['r1',mvp.SHOWCASE_ID,...others].sort();assert.deepEqual(listed(),all,'every demo is listed');
 user={userId:'tg:9',role:'customer'};assert.equal((await post({action:'demo',on:false})).status,403);assert.equal((await route.GET()).status,403);
 user={userId:'tg:2',role:'admin'};assert.equal((await post({action:'demo',on:'yes'})).status,400);assert.equal((await post({action:'demo',on:false})).status,200);assert.deepEqual(listed(),['r1'],'hidden');
 assert.equal((await (await route.GET()).json()).demo,false);assert.ok(db.prepare('SELECT 1 FROM restaurants WHERE id=?').get(mvp.SHOWCASE_ID),'hidden, not deleted');
 assert.equal((await post({action:'demo',on:true})).status,200);assert.deepEqual(listed(),all);
 await pg.purgeRestaurant(mvp.SHOWCASE_ID,ADMIN);const cold=load('app/mvp.ts',cw);assert.equal(await cold.ensureShowcase(),false,'a purged demo stays away');assert.deepEqual(listed(),['r1',...others],'the other demos stay');
 await post({action:'demo',on:true});assert.deepEqual(listed(),all,'on: created again');assert.ok(count('menu')>10);
 const demoMenu=db.prepare('SELECT COUNT(*) n FROM menu WHERE restaurant_id=?').get(mvp.SHOWCASE_ID).n,demos=db.prepare("SELECT COUNT(*) n FROM restaurants WHERE id LIKE 'rf-demo-%'").get().n;

 // 2) A row in every table.
 const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name);
 const withR=new Set(db.prepare("SELECT m.name FROM sqlite_master m, pragma_foreign_key_list(m.name) f WHERE m.type='table' AND f.\"table\"='restaurants'").all().map(r=>r.name));
 const SRC=fs.readFileSync('app/platform-reset.ts','utf8'),KEEP=['admin_audit','blog_posts','revoked_sessions'];
 for(const t of tables){assert.ok(SRC.includes(`'${t}'`)||SRC.includes('DELETE FROM '+t+' ')||KEEP.includes(t),'table not covered by the clean-up: '+t);if(!count(t))fill(t,withR.has(t)?{restaurant_id:'r1'}:{})}
 db.prepare("INSERT INTO telegram_sessions(token_hash,user_id,expires_at,created_at) VALUES ('ha',?,9,1),('hc','tg:9',9,1)").run(ADMIN);
 db.prepare("INSERT INTO persistent_sessions(token_hash,user_id,session_key,started_at,expires_at) VALUES ('pa','4fcd0d25-6ec1-4e10-a15f-8005d683edfe','k',1,9),('pc','owner','k2',1,9)").run();
 for(const k of ['openai_key','tg:setup','health:last','tglang:555','tglang:9','kds:o1','promos:platform','hall3d-leads','decor:r1','decor:'+mvp.SHOWCASE_ID,'dish3d:m1'])db.prepare("INSERT OR REPLACE INTO app_settings(key,value,updated_at,updated_by) VALUES (?,'v','now','t')").run(k);
 const snap=()=>Object.fromEntries(tables.map(t=>[t,count(t)])),before=snap();

 // 3) Refused, with nothing deleted: another admin, a wrong word, old numbers, a failure in the middle.
 user={userId:'tg:2',role:'admin'};assert.equal((await (await route.GET()).json()).preview,undefined);assert.equal((await post({action:'reset',confirm:'TOZALASH',users:2,restaurants:1})).status,403);
 user={userId:ADMIN,role:'admin'};const p=(await (await route.GET()).json()).preview;
 assert.deepEqual([p.restaurants,p.names,p.bookings,p.upcoming,p.paid,p.demos],[1,['Sinov Kafe'],count('bookings'),count('bookings'),1,demos]);
 const go={action:'reset',confirm:'TOZALASH',users:p.users,restaurants:p.restaurants};
 assert.equal((await post({...go,confirm:'tozalash'})).status,400);assert.equal((await post({...go,users:p.users-1})).status,409);
 failOn='DELETE FROM accounts';assert.ok((await post(go)).status>=500);failOn='';assert.deepEqual(snap(),before,'refused or failed: nothing is deleted');assert.deepEqual(deleted,[],'nor any photo');

 // 4) The clean-up: one admin and the demos.
 assert.equal((await post(go)).status,200);
 assert.deepEqual(db.prepare('SELECT id FROM accounts').all().map(r=>r.id),[ADMIN]);
 assert.equal(count('restaurants'),demos);assert.deepEqual(listed(),all.filter(id=>id!=='r1'));assert.equal(db.prepare('SELECT COUNT(*) n FROM menu WHERE restaurant_id=?').get(mvp.SHOWCASE_ID).n,demoMenu,'the demo keeps its menu');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM menu WHERE restaurant_id='r1'").get().n,0);for(const t of ['bookings','deposits','orders','reviews','restaurant_staff','flowers','telegram_logins'])assert.equal(count(t),0,t);
 assert.deepEqual(db.prepare('SELECT user_id FROM telegram_sessions').all().map(r=>r.user_id),[ADMIN],'the admin stays signed in');assert.deepEqual(db.prepare('SELECT token_hash FROM persistent_sessions').all().map(r=>r.token_hash),['pa']);
 const keys=db.prepare('SELECT key FROM app_settings').all().map(r=>r.key);for(const k of ['openai_key','tg:setup','health:last','tglang:555','decor:'+mvp.SHOWCASE_ID,'demo_showcase'])assert.ok(keys.includes(k),k+' kept');for(const k of ['tglang:9','kds:o1','decor:r1','dish3d:m1','hall3d-leads','promos:platform'])assert.ok(!keys.includes(k),k+' gone');
 assert.ok(deleted.some(k=>k.includes('11111111-'))&&deleted.some(k=>k.includes('22222222-')),'photos removed after the rows');
 assert.ok(db.prepare("SELECT 1 FROM admin_audit WHERE action='platform-reset'").get());
 const again=(await (await route.GET()).json()).preview;assert.deepEqual([again.users,again.restaurants,again.bookings],[0,0,0]);

 // 5) Distances.
 const w={};vm.runInNewContext(fs.readFileSync('public/nearby.js','utf8'),{window:w,navigator:{},Math,Number,Object,Error,Promise,setTimeout,clearTimeout});const N=w.RFNear,me={lat:39.6547,lng:66.9758};
 assert.ok(Math.abs(N.km(me,{latitude:41.2995,longitude:69.2401})-265)<5,'Samarqand - Toshkent');assert.equal(N.km(me,{latitude:null,longitude:null}),null);assert.equal(N.km(me,{latitude:0,longitude:0}),null);
 assert.deepEqual([0.004,0.354,0.998,1.24,12.4].map(N.label),['10 m','350 m','1,0 km','1,2 km','12 km']);
 assert.equal(N.sort([{id:'none'},{id:'far',latitude:39.7,longitude:67.1},{id:'near',latitude:39.655,longitude:66.976}],me).map(r=>r.id).join(),'near,far,none');
 await assert.rejects(N.locate(),e=>e.code==='none');
 console.log('PASS admin settings: the demo switch hides / shows / restores the demo and survives a purge; clean-up covers every table, only the main admin with the word and fresh numbers, all or nothing, keeps the admin, platform settings and demos; nearby distances');
})().catch(e=>{console.error(e);process.exit(1)});
