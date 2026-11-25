const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Platform promo codes (app/promos.ts, /api/promos), marketplace model: admin-only CRUD (owner / manager / hostess /
// waiter: 403), % with a required cap or so'm, minimum, chosen restaurants, last day, usage limit, budget with
// auto-stop, one use per Telegram ID, first order only; the order keeps the restaurant's sum whole
// ('discount:platform' line); bookings do not take them; the restaurant's Sokin soatlar stay with the owner.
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
 let r;
 const acc=(id,tg)=>{const c=db.prepare('PRAGMA table_info(accounts)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);const a={id,email:id+'@x',name:id,role:'customer',created_at:new Date().toISOString(),telegram_chat_id:tg};for(const k of c)if(!(k in a))a[k]='x';db.prepare(`INSERT INTO accounts (${Object.keys(a)}) VALUES (${Object.keys(a).map(()=>'?')})`).run(...Object.values(a))};
 acc('c1','555');acc('c1b','555');acc('c2','777');acc('c3','888');
 const v2={...v,id:'r2',name:'Ikkinchi'};db.prepare(`INSERT INTO restaurants (${Object.keys(v2)}) VALUES (${Object.keys(v2).map(()=>'?')})`).run(...Object.values(v2));
 // Only the administrator manages codes.
 for(const who of [OWN,{userId:'m',role:'customer',staff:[{role:'manager',restaurantId:'r1'}]},{userId:'h',role:'customer'},{userId:'w',role:'customer'}]){
  assert.equal((await post({action:'save',promo:{code:'MINE',type:'amount',value:5000}},who)).status,403,'save: admin only');
  assert.equal((await post({action:'delete',code:'MINE'},who)).status,403,'delete: admin only');
  user=who;assert.equal((await route.GET(request('/api/promos?scope=platform'))).status,403,'list: admin only');
 }
 user=OWN;r=await route.GET(request('/api/promos?restaurantId=r1'));assert.deepEqual((await r.json()).promos,[],'the owner sees no promo codes (only Sokin soatlar)');
 assert.equal((await post({action:'save',promo:{code:'P20',type:'percent',value:20}},ADMIN)).status,400,'a % code needs the max discount cap');
 assert.equal((await post({action:'save',promo:{code:'X',type:'amount',value:5000}},ADMIN)).status,400,'code too short');
 assert.equal((await post({action:'save',promo:{code:'BIG',type:'percent',value:95,maxDiscount:30000}},ADMIN)).status,400,'≤ 90%');
 assert.equal((await post({action:'save',promo:{code:'OLD',type:'amount',value:5000,expires:'2020-01-01'}},ADMIN)).status,400,'past last day');
 assert.equal((await post({action:'save',promo:{code:'NONE',type:'amount',value:5000,scopeAll:false,restaurants:[]}},ADMIN)).status,400,'chosen scope needs a restaurant');
 r=await post({action:'save',promo:{code:' samarqand20 ',type:'percent',value:20,maxDiscount:30000,minOrder:50000,onePerUser:false}},ADMIN);assert.equal(r.status,200);assert.equal(r.body.promos[0].code,'SAMARQAND20','upper-cased');
 assert.equal((await post({action:'save',promo:{code:'SAMARQAND20',type:'amount',value:5000}},ADMIN)).status,409,'no duplicates');
 await post({action:'save',promo:{code:'ONCE',type:'amount',value:10000}},ADMIN); // onePerUser by default
 await post({action:'save',promo:{code:'FIRST30',type:'amount',value:30000,onePerUser:false,firstOrderOnly:true}},ADMIN);
 await post({action:'save',promo:{code:'ONLYR2',type:'amount',value:5000,onePerUser:false,scopeAll:false,restaurants:['r2']}},ADMIN);
 await post({action:'save',promo:{code:'BUDGET',type:'amount',value:30000,onePerUser:false,maxBudget:50000}},ADMIN);
 await post({action:'save',promo:{code:'SOLO',type:'amount',value:5000,onePerUser:false,maxUses:1}},ADMIN);
 await post({action:'save',promo:{code:'OFF5',type:'amount',value:5000,onePerUser:false}},ADMIN);r=await post({action:'toggle',code:'OFF5',active:false},ADMIN);assert.equal(r.body.promos.find(p=>p.code==='OFF5').active,false);
 // Public check: the exact discount (with the cap) or the exact reason.
 const check=(code,subtotal,who=null)=>post({action:'check',restaurantId:'r1',code,subtotal},who);
 const C1={userId:'c1',role:'customer'},C1B={userId:'c1b',role:'customer'},C2={userId:'c2',role:'customer'},C3={userId:'c3',role:'customer'};
 r=await check('samarqand20',100000);assert.deepEqual([r.status,r.body.code,r.body.discount],[200,'SAMARQAND20',20000]);
 r=await check('SAMARQAND20',200000);assert.equal(r.body.discount,30000,'20% of 200 000 capped at 30 000');
 r=await check('SAMARQAND20',40000);assert.equal(r.status,400);assert.match(r.body.error,/50 000 so‘mdan/);
 r=await check('OFF5',100000);assert.match(r.body.error,/faol emas/);
 r=await check('NOPE',100000);assert.equal(r.status,404);
 r=await check('ONLYR2',100000);assert.match(r.body.error,/ushbu restoranda amal qilmaydi/);
 r=await check('ONCE',100000);assert.deepEqual([r.status,r.body.error],[401,'PROMO_TELEGRAM_REQUIRED'],'one per customer: a verified Telegram ID is needed');
 r=await check('ONCE',100000,C1);assert.equal(r.body.discount,10000);
 // Quick orders: the platform pays — the restaurant's sum stays whole.
 const orders=load('app/api/orders/quick/route.ts',{...cw,'../../../access':access,'../../../http':http,'../../../phone-codes':load('app/phone-codes.ts',{'./http':http}),'../../../geo':load('app/geo.ts',{'./http':http}),'../../../guest-policy':{banned:async()=>false,guestKeys:()=>[],BAN_MESSAGE:'ban'},'../../../telegram':{telegram:async()=>true,html:s=>String(s),restaurantChats:async()=>[],prettyPhone:s=>s,site:()=>'https://x'},'../../../mvp':{SIMPLE_MVP_MODE:true},'../../../telegram-login':{issueSession:async()=>{}},'../../../promos':promos});
 const order=async(x,who=null)=>{user=who;const res=await orders.POST(request('/api/orders/quick',{restaurantId:'r1',name:'Aziz',phone:'+998901234567',address:'Samarqand 1',items:[{id:'m1',quantity:2}],...x}));return {status:res.status,body:await res.json()}};
 const spent=c=>Number(db.prepare('SELECT value FROM app_settings WHERE key=?').get('promospent:*:'+c)?.value||0),uses=c=>Number(db.prepare('SELECT value FROM app_settings WHERE key=?').get('promouse:*:'+c)?.value||0);
 r=await order({promoCode:'samarqand20'});assert.equal(r.status,201);assert.deepEqual([r.body.subtotal,r.body.discount,r.body.total,r.body.platformFunded],[100000,20000,90000,true],'100 000 − 20% + 10 000 delivery');
 let row=db.prepare('SELECT items,total FROM orders WHERE id=?').get(r.body.id);assert.deepEqual(JSON.parse(row.items).at(-1),{id:'discount:platform',name:'🏷 Promokod (SAMARQAND20)',price:-20000,quantity:1});
 assert.equal(promos.platformOff(row.items),20000);assert.equal(row.total+promos.platformOff(row.items),110000,'restaurant sum = what the client pays + the platform discount');
 assert.deepEqual([uses('SAMARQAND20'),spent('SAMARQAND20')],[1,20000],'use and spend counted');
 // One use per Telegram ID — even from another account with the same Telegram.
 r=await order({promoCode:'ONCE'});assert.equal(r.status,401,'a guest without Telegram cannot use it');
 r=await order({promoCode:'ONCE'},C1);assert.equal(r.status,201);assert.equal(r.body.total,100000);
 const red=JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='promored:ONCE:555'").get().value);assert.deepEqual([red.orderId,red.userId,red.telegramId,red.discount,red.restaurantId],[r.body.id,'c1','555',10000,'r1'],'redemption: order, user, telegram, discount');
 r=await order({promoCode:'ONCE'},C1);assert.equal(r.status,409);assert.match(r.body.error,/allaqachon/);
 r=await order({promoCode:'ONCE'},C1B);assert.equal(r.status,409,'the same Telegram ID on another account');
 r=await order({promoCode:'ONCE'},C2);assert.equal(r.status,201,'another customer');
 // First order only.
 r=await order({promoCode:'FIRST30'},C1);assert.equal(r.status,409);assert.match(r.body.error,/birinchi buyurtma/);
 r=await order({promoCode:'FIRST30'},C3);assert.equal(r.status,201);assert.equal(r.body.discount,30000);
 r=await order({promoCode:'FIRST30'},C3);assert.equal(r.status,409,'not the first order any more');
 // Budget: 50 000 — 30 000, then the last 20 000, then auto-stop.
 r=await order({promoCode:'BUDGET'});assert.equal(r.body.discount,30000);
 r=await order({promoCode:'BUDGET'});assert.equal(r.body.discount,20000,'capped by what is left of the budget');assert.equal(spent('BUDGET'),50000);
 let list=(await promos.promosWithUses());let bp=list.find(p=>p.code==='BUDGET');assert.deepEqual([bp.active,bp.stopped,bp.uses,bp.spent],[false,'budget',2,50000],'auto-stopped at the budget');
 r=await order({promoCode:'BUDGET'});assert.equal(r.status,400);assert.match(r.body.error,/tugadi/);
 // Usage limit: auto-stop after the last use.
 r=await order({promoCode:'SOLO'});assert.equal(r.status,201);r=await order({promoCode:'SOLO'});assert.equal(r.status,400);
 assert.equal((await promos.promosWithUses()).find(p=>p.code==='SOLO').stopped,'uses');
 // The admin's stats.
 user=ADMIN;const g=await (await route.GET(request('/api/promos?scope=platform'))).json();const sm=g.promos.find(p=>p.code==='SAMARQAND20');assert.deepEqual([sm.uses,sm.spent,sm.maxDiscount],[1,20000,30000]);
 // Bookings do not take platform codes.
 await assert.rejects(promos.bookingPromo('samarqand20'),/onlayn buyurtmalar uchun/);assert.equal(await promos.bookingPromo('NOPE'),null);
 // Sokin soatlar: window, days, across midnight.
 assert.equal((await post({action:'quiet',restaurantId:'r1',quiet:{enabled:true,start:'14:00',end:'14:00',percent:15,days:[0]}},OWN)).status,400);
 r=await post({action:'quiet',restaurantId:'r1',quiet:{enabled:true,start:'14:00',end:'17:00',percent:15,days:[0,1,2,3,4]}},OWN);assert.equal(r.status,200);
 const at=(iso)=>Date.parse(iso+'+05:00'),q=await promos.quietOf('r1');
 assert.equal(promos.quietAt(q,at('2026-11-23T15:00:00')),15,'Monday 15:00');assert.equal(promos.quietAt(q,at('2026-11-23T17:00:00')),0,'end excluded');assert.equal(promos.quietAt(q,at('2026-11-29T15:00:00')),0,'Sunday not chosen');
 const night={enabled:true,start:'22:00',end:'02:00',percent:20,days:[4]};assert.equal(promos.quietAt(night,at('2026-11-27T23:30:00')),20,'Friday night');assert.equal(promos.quietAt(night,at('2026-11-28T01:00:00')),20,'after midnight belongs to Friday');assert.equal(promos.quietAt(night,at('2026-11-29T01:00:00')),0);
 assert.equal(promos.quietAt({...q,enabled:false},at('2026-11-23T15:00:00')),0,'switched off');
 await post({action:'quiet',restaurantId:'r1',quiet:{enabled:true,start:'00:00',end:'23:30',percent:30,days:[0,1,2,3,4,5,6]}},OWN);
 const allDay=promos.quietAt(await promos.quietOf('r1'),Date.now());
 r=await order({promoCode:'SAMARQAND20',items:[{id:'m1',quantity:4}]});if(allDay){assert.equal(r.body.discount,60000,'Sokin soatlar 30% beats the capped code');assert.match(r.body.discountLabel,/Sokin soatlar/);assert.ok(!r.body.platformFunded)}
 console.log('PASS promos (platform model): admin-only CRUD, % cap, minimum, restaurant scope, 1 use per Telegram ID, first order only, budget + usage auto-stop, restaurant sum untouched, bookings refuse platform codes, Sokin soatlar');
})().catch(e=>{console.error(e);process.exitCode=1});
