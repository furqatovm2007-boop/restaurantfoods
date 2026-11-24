const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// "Aksiya va Promokodlar" (app/promos.ts, /api/promos): restaurant / platform codes with % or so'm, minimum,
// last day, usage limit, on/off; the public check gives the exact reason; Sokin soatlar (window, days, %, across
// midnight); a quick order gets one negative line and counts the use, never past the limit.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 let user=null;const access={identity:async()=>user};
 const promos=load('app/promos.ts',{...cw,'./http':http});
 const staff={restaurantAccess:async(rid,u,need)=>{if(!u)throw new http.ApiError(401,'x');const r=db.prepare('SELECT owner_id FROM restaurants WHERE id=?').get(rid);if(!r||(u.role!=='admin'&&r.owner_id!==u.userId))throw new http.ApiError(403,'Restoranga ruxsat yo‘q.');return {r,level:'owner'}}};
 const route=load('app/api/promos/route.ts',{...cw,'../../access':access,'../../http':http,'../../staff':staff,'../../promos':promos});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const v={id:'r1',name:'Oqsaroy',owner_id:'own',status:'active',delivery_enabled:1,delivery_fee:10000};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?new Date().toISOString():c==='tables'||c==='floors'?1:'x';
 db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v));
 db.prepare("INSERT INTO menu (id,restaurant_id,name,price,available) VALUES ('m1','r1','Palov',50000,1)").run();
 const post=async(b,who)=>{user=who;const r=await route.POST(request('/api/promos',b));return {status:r.status,body:await r.json()}};
 const OWN={userId:'own',role:'restaurant_owner'},ADMIN={userId:'adm',role:'admin'};
 // Owner CRUD.
 let r=await post({action:'save',restaurantId:'r1',promo:{code:' samarqand15 ',type:'percent',value:15,minOrder:80000}},OWN);assert.equal(r.status,200);assert.deepEqual(r.body.promos.map(p=>[p.code,p.type,p.value,p.minOrder,p.active,p.uses]),[['SAMARQAND15','percent',15,80000,true,0]],'code upper-cased');
 assert.equal((await post({action:'save',restaurantId:'r1',promo:{code:'SAMARQAND15',type:'percent',value:10}},OWN)).status,409,'no duplicates');
 assert.equal((await post({action:'save',restaurantId:'r1',promo:{code:'X',type:'percent',value:10}},OWN)).status,400,'code too short');
 assert.equal((await post({action:'save',restaurantId:'r1',promo:{code:'BIG',type:'percent',value:95}},OWN)).status,400,'≤ 90%');
 assert.equal((await post({action:'save',restaurantId:'r1',promo:{code:'OLD',type:'percent',value:10,expires:'2020-01-01'}},OWN)).status,400,'past last day');
 assert.equal((await post({action:'save',restaurantId:'r1',promo:{code:'MINE',type:'percent',value:10}},{userId:'other',role:'restaurant_owner'})).status,403,'another restaurant');
 assert.equal((await post({action:'save',scope:'platform',promo:{code:'ALL10',type:'percent',value:10}},OWN)).status,403,'platform codes: admin only');
 r=await post({action:'save',scope:'platform',promo:{code:'ALL20K',type:'amount',value:20000,maxUses:1}},ADMIN);assert.equal(r.status,200);
 r=await post({action:'save',restaurantId:'r1',promo:{code:'TWICE',type:'amount',value:25000,maxUses:2}},OWN);assert.equal(r.status,200);
 r=await post({action:'save',restaurantId:'r1',promo:{code:'OFF5',type:'percent',value:5}},OWN);r=await post({action:'toggle',restaurantId:'r1',code:'OFF5',active:false},OWN);assert.equal(r.body.promos.find(p=>p.code==='OFF5').active,false);
 r=await post({action:'save',restaurantId:'r1',promo:{original:'SAMARQAND15',code:'SAMARQAND15',type:'percent',value:15,minOrder:80000,expires:'2000-01-01'}},OWN);assert.equal(r.status,200,'editing may keep an old date');
 r=await post({action:'save',restaurantId:'r1',promo:{original:'SAMARQAND15',code:'SAMARQAND15',type:'percent',value:15,minOrder:80000,expires:''}},OWN);
 // Public check: exact reasons.
 const check=(code,subtotal)=>post({action:'check',restaurantId:'r1',code,subtotal},null);
 r=await check('samarqand15',100000);assert.deepEqual([r.status,r.body.code,r.body.discount],[200,'SAMARQAND15',15000]);
 r=await check('SAMARQAND15',50000);assert.equal(r.status,400);assert.match(r.body.error,/80 000 so‘mdan/);
 r=await check('OFF5',100000);assert.match(r.body.error,/faol emas/);
 r=await check('NOPE',100000);assert.equal(r.status,404);
 r=await check('ALL20K',100000);assert.deepEqual([r.status,r.body.discount],[200,20000],'platform code works in every restaurant');
 r=await check('TWICE',10000);assert.equal(r.body.discount,10000,'a fixed amount never exceeds the order');
 db.prepare("UPDATE app_settings SET value=? WHERE key='promos:r1'").run(JSON.stringify(JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='promos:r1'").get().value).map(p=>p.code==='TWICE'?{...p,expires:'2001-01-01'}:p)));
 r=await check('TWICE',100000);assert.match(r.body.error,/muddati tugagan/);
 db.prepare("UPDATE app_settings SET value=? WHERE key='promos:r1'").run(JSON.stringify(JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='promos:r1'").get().value).map(p=>p.code==='TWICE'?{...p,expires:''}:p)));
 // Usage limit: claimed atomically, never past it.
 assert.equal(await promos.claimPromo('r1','TWICE',2),true);assert.equal(await promos.claimPromo('r1','TWICE',2),true);assert.equal(await promos.claimPromo('r1','TWICE',2),false,'third use refused');
 r=await check('TWICE',100000);assert.match(r.body.error,/chegarasiga yetgan/);
 r=await post({action:'toggle',restaurantId:'r1',code:'TWICE',active:true},OWN);assert.equal(r.body.promos.find(p=>p.code==='TWICE').uses,2,'uses shown to the owner');
 // Sokin soatlar: window, days, across midnight.
 assert.equal((await post({action:'quiet',restaurantId:'r1',quiet:{enabled:true,start:'14:00',end:'14:00',percent:15,days:[0]}},OWN)).status,400);
 r=await post({action:'quiet',restaurantId:'r1',quiet:{enabled:true,start:'14:00',end:'17:00',percent:15,days:[0,1,2,3,4]}},OWN);assert.equal(r.status,200);
 const at=(iso)=>Date.parse(iso+'+05:00'),q=await promos.quietOf('r1');
 assert.equal(promos.quietAt(q,at('2026-11-23T15:00:00')),15,'Monday 15:00');assert.equal(promos.quietAt(q,at('2026-11-23T17:00:00')),0,'end excluded');assert.equal(promos.quietAt(q,at('2026-11-29T15:00:00')),0,'Sunday not chosen');
 const night={enabled:true,start:'22:00',end:'02:00',percent:20,days:[4]};assert.equal(promos.quietAt(night,at('2026-11-27T23:30:00')),20,'Friday night');assert.equal(promos.quietAt(night,at('2026-11-28T01:00:00')),20,'after midnight belongs to Friday');assert.equal(promos.quietAt(night,at('2026-11-29T01:00:00')),0);
 assert.equal(promos.quietAt({...q,enabled:false},at('2026-11-23T15:00:00')),0,'switched off');
 // Quick order: the code as a negative line, the use counted; Sokin soatlar when it gives more.
 const orders=load('app/api/orders/quick/route.ts',{...cw,'../../../access':access,'../../../http':http,'../../../phone-codes':load('app/phone-codes.ts',{'./http':http}),'../../../geo':load('app/geo.ts',{'./http':http}),'../../../guest-policy':{banned:async()=>false,guestKeys:()=>[],BAN_MESSAGE:'ban'},'../../../telegram':{telegram:async()=>true,html:s=>String(s),restaurantChats:async()=>[],prettyPhone:s=>s,site:()=>'https://x'},'../../../mvp':{SIMPLE_MVP_MODE:true},'../../../telegram-login':{issueSession:async()=>{}},'../../../promos':promos});
 await post({action:'quiet',restaurantId:'r1',quiet:{enabled:false,start:'14:00',end:'17:00',percent:15,days:[0,1,2,3,4,5,6]}},OWN);
 const order=async(x)=>{user=null;const res=await orders.POST(request('/api/orders/quick',{restaurantId:'r1',name:'Aziz',phone:'+998901234567',address:'Samarqand 1',items:[{id:'m1',quantity:2}],...x}));return {status:res.status,body:await res.json()}};
 r=await order({promoCode:'samarqand15'});assert.equal(r.status,201);assert.deepEqual([r.body.subtotal,r.body.discount,r.body.total],[100000,15000,95000],'100 000 − 15% + 10 000 delivery');
 const row=db.prepare('SELECT items,total FROM orders WHERE id=?').get(r.body.id);assert.deepEqual(JSON.parse(row.items).at(-1),{id:'discount:promo',name:'🏷 Promokod SAMARQAND15 (−15%)',price:-15000,quantity:1});assert.equal(row.total,95000);
 assert.equal(db.prepare("SELECT value FROM app_settings WHERE key='promouse:r1:SAMARQAND15'").get().value,'1','use counted');
 r=await order({promoCode:'ALL20K'});assert.equal(r.body.total,90000);r=await order({promoCode:'ALL20K'});assert.equal(r.status,400,'platform code with 1 use: second order refused');assert.match(r.body.error,/chegarasiga/);
 r=await order({promoCode:'NOPE'});assert.equal(r.status,400);
 await post({action:'quiet',restaurantId:'r1',quiet:{enabled:true,start:'00:00',end:'23:30',percent:30,days:[0,1,2,3,4,5,6]}},OWN);
 const allDay=promos.quietAt(await promos.quietOf('r1'),Date.now());
 r=await order({promoCode:'SAMARQAND15'});if(allDay){assert.equal(r.body.discount,30000,'Sokin soatlar 30% beats the 15% code');assert.match(r.body.discountLabel,/Sokin soatlar/)}
 console.log('PASS promos: owner / admin CRUD (upper-case, no duplicates, limits, platform admin-only), exact check reasons, atomic usage limit, Sokin soatlar window / days / midnight, quick order discount line + counted use');
})().catch(e=>{console.error(e);process.exitCode=1});
