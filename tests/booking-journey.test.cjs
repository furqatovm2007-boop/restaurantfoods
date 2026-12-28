const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request,integrationDeps}=require('./harness.cjs');
// The guest's whole path on real SQLite: menu (pre-order) -> table -> booking -> QR pass -> staff "QR-kodni tekshirish"
// (camera payload "RFB1:<code>" and the 16-character code typed by hand) -> "Mijoz keldi" seats the table.
// Plus the public sample restaurant, the hidden test venue and the booking page's fixes (Uzbek first, step numbers,
// Telegram notice on step 1, "Shu stolni tanlash" kept clear of the bottom bar).
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 DB.batch=async statements=>{db.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}};
 const today=new Date(Date.now()+5*3600000).toISOString().slice(0,10),NOW=Date.parse(today+'T12:00:00+05:00');
 class FixedDate extends Date{constructor(...a){super(...(a.length?a:[NOW]))}static now(){return NOW}}
 const env={DB},cw={'cloudflare:workers':{env}};let user=null;
 const http=load('app/http.ts',cw),noLimit={...http,throttle:async()=>{}},plans=load('app/plans.ts',{...cw,'./http':http}),pass=load('app/booking-pass.ts',cw);
 const access={identity:async()=>user};
 const deps={...cw,'../../access':access,'../../http':noLimit,'../../plans':plans,'../../geo':load('app/geo.ts',{'./http':http}),'../../table-rules':load('app/table-rules.ts',{'./http':http}),'../../booking-rules':load('app/booking-rules.ts',{'./http':http},{Date:FixedDate}),'../../booking-preorder':load('app/booking-preorder.ts',{'./http':http})};Object.assign(deps,integrationDeps(Object.assign(env,{CLICK_SERVICE_ID:'11',CLICK_MERCHANT_ID:'22',CLICK_SECRET_KEY:'click-secret'}),http));
 const staff=load('app/staff.ts',{...cw,'./http':http,'./plans':plans}),gate=load('app/booking-auth.ts',{...cw,'./http':http,'./staff':staff});
 // The booking wizard's checkout (Telegram mode) posts to /api/bookings/quick.
 const quick=load('app/api/bookings/quick/route.ts',{...cw,'../../../access':access,'../../../http':noLimit,'../../../booking-auth':gate,'../../../staff':staff,'../../../table-rules':load('app/table-rules.ts',{'./http':http}),'../../../booking-preorder':load('app/booking-preorder.ts',{'./http':http}),'../../../booking-rules':load('app/booking-rules.ts',{'./http':http},{Date:FixedDate}),'../../../telegram':{notifyBooking:async()=>true,notifyCustomer:async()=>false},'../../../booking-pass':pass,'../../../telegram-login':{botUsername:()=>'rf_bot',issueSession:async()=>{}},'../../../phone-codes':load('app/phone-codes.ts',{'./http':http}),'../../../telegram-menu':{sendBookingPass:async()=>'sent',sendBookingConfirmed:async()=>'sent'}});
 const checkin=load('app/api/manage/checkin/route.ts',{...require('./harness.cjs').arrivalStub,...cw,...integrationDeps(env,http,'../../../'),'../../../access':access,'../../../http':noLimit,'../../../booking-pass':pass});

 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('owner','o@x','O','now','restaurant_owner'),('other','x@x','X','now','restaurant_owner'),('c1','c1@x','Ali Valiyev','now','customer'),('c2','c2@x','Vali','now','customer'),('web','w@x','Web','now','customer')");
 db.exec("UPDATE accounts SET telegram_chat_id='70'||id,telegram_phone='+998901234567',contact_phone='+998901234567',contact_phone_verified=1 WHERE id IN ('c1','c2')");
 db.prepare("INSERT INTO restaurants(id,name,owner_id,status,tables,floors,booking_open,booking_close,plan,paid_until,address,phone) VALUES ('r','Choyxona','owner','active',3,1,'08:00','23:00','premium',?,'Registon 1','+998901112233')").run(new Date(Date.now()+30*86400000).toISOString());
 db.exec("INSERT INTO restaurant_tables(id,restaurant_id,number,seats,x,y) VALUES ('t1','r',1,4,20,30),('t2','r',2,6,50,30),('t3','r',3,2,80,30)");
 db.exec("INSERT INTO menu(id,restaurant_id,name,price,category,available) VALUES ('m1','r','Osh',45000,'Milliy',1),('m2','r','Choy',5000,'Ichimlik',1)");

 // 1) Menu -> table -> booking: the answer already carries the QR pass shown on the ticket.
 const book=async(who,table,items)=>{user={userId:who,role:'customer'};const r=await quick.POST(request('/api/bookings/quick',{restaurantId:'r',date:today,slot:'19:00',endSlot:'21:00',tableNumber:table,tableId:'t'+table,guests:2,phone:'+998 90 123 45 67',preorderItems:items}));const j=await r.json();assert.ok(r.status===200||r.status===201,JSON.stringify(j));return j};
 // Confirming needs a Telegram sign-in (what step 1 now says up front).
 user={userId:'web',role:'customer'};let r0=await quick.POST(request('/api/bookings/quick',{restaurantId:'r',date:today,slot:'19:00',endSlot:'21:00',tableNumber:1,tableId:'t1',guests:2,phone:'+998 90 123 45 67'}));assert.equal(r0.status,401);assert.match(JSON.stringify(await r0.json()),/TELEGRAM_AUTH_REQUIRED/);
 const a=await book('c1',2,[{id:'m1',quantity:1},{id:'m2',quantity:2}]),b=await book('c2',3,[]);
 for(const x of [a,b]){assert.match(x.passCode,/^[A-Z2-9]{16}$/,'16-character pass code');assert.equal(x.passPayload,'RFB1:'+x.passCode,'QR payload')}
 assert.notEqual(a.passCode,b.passCode);
 assert.deepEqual(JSON.parse(db.prepare('SELECT preorder_items FROM bookings WHERE id=?').get(a.id).preorder_items).map(i=>[i.id,i.quantity]),[['m1',1],['m2',2]],'menu pre-order saved');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM table_live_status WHERE restaurant_id='r'").get().n,0,'nobody seated yet');

 // 2) Another restaurant's staff never sees the booking.
 user={userId:'other',role:'restaurant_owner'};assert.equal((await checkin.POST(request('/api/manage/checkin',{code:a.passPayload}))).status,404);

 // 3) Camera: the scanner posts the QR text as read.
 user={userId:'owner',role:'restaurant_owner'};
 let r=await checkin.POST(request('/api/manage/checkin',{code:a.passPayload}));assert.equal(r.status,200);let v=(await r.json()).booking;
 assert.equal(v.id,a.id);assert.equal(v.table,2);assert.equal(v.customer,'Ali');assert.equal(v.checkedInAt,null,'found, not yet arrived');
 r=await checkin.POST(request('/api/manage/checkin',{code:a.passPayload,confirm:true}));assert.equal(r.status,200);assert.ok((await r.json()).booking.checkedInAt);
 assert.deepEqual({...db.prepare("SELECT status,source FROM table_live_status WHERE restaurant_id='r' AND table_number=2").get()},{status:'occupied',source:'manual'},'"Mijoz keldi" seats table 2');

 // 4) By hand: the 16 characters as printed on the ticket (groups of four), lower-case or with dashes.
 for(const typed of [b.passCode.replace(/(.{4})(?!$)/g,'$1 '),b.passCode.toLowerCase().replace(/(.{4})(?!$)/g,'$1-')]){r=await checkin.POST(request('/api/manage/checkin',{code:typed}));assert.equal(r.status,200,typed);assert.equal((await r.json()).booking.id,b.id)}
 assert.equal((await checkin.POST(request('/api/manage/checkin',{code:b.passCode.slice(0,15)}))).status,400,'15 characters are not a pass');
 r=await checkin.POST(request('/api/manage/checkin',{code:b.passCode.replace(/(.{4})(?!$)/g,'$1 '),confirm:true}));assert.equal(r.status,200);
 assert.equal(db.prepare("SELECT status FROM table_live_status WHERE restaurant_id='r' AND table_number=3").get().status,'occupied','"Mijoz keldi" seats table 3');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM bookings WHERE checked_in_at IS NOT NULL").get().n,2);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM table_live_status WHERE table_number=1").get().n,0,'other tables untouched');

 // 5) Sample restaurant: seeded once, DEMO, 10 dishes with unique names, a real photo and a whole-sum price each.
 const mvp=load('app/mvp.ts',cw);
 db.exec("INSERT INTO restaurants(id,name,owner_id,status,is_demo) VALUES ('eh','Ehdhd','owner','active',0)");
 const before=db.prepare('SELECT COUNT(*) n FROM bookings').get().n;
 assert.equal(await mvp.ensureShowcase(),true);assert.equal(await mvp.ensureShowcase(),false,'idempotent');
 const sr=db.prepare('SELECT * FROM restaurants WHERE id=?').get(mvp.SHOWCASE_ID);assert.equal(sr.name,'Lazurit Bistro');assert.equal(sr.is_demo,1);assert.match(sr.description,/^DEMO/);
 const dishes=db.prepare('SELECT name,price,image_url,is_demo FROM menu WHERE restaurant_id=?').all(mvp.SHOWCASE_ID);
 assert.ok(dishes.length>=8&&dishes.length<=10,'8-10 dishes');assert.equal(new Set(dishes.map(d=>d.name.toLowerCase())).size,dishes.length,'no repeated dish names');
 assert.equal(new Set(dishes.map(d=>d.image_url)).size,dishes.length,'one photo per dish');
 for(const d of dishes){assert.ok(fs.existsSync('public'+d.image_url),d.image_url);assert.ok(Number.isInteger(d.price)&&d.price>=10000&&d.price<=200000,d.name);assert.equal(d.is_demo,1)}
 assert.equal(db.prepare('SELECT COUNT(*) n FROM restaurant_tables WHERE restaurant_id=?').get(mvp.SHOWCASE_ID).n,10);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM bookings').get().n,before,'no booking touched');
 const listed=db.prepare(`SELECT id FROM restaurants r WHERE r.status='active' AND ${mvp.LISTED_SQL('r')} ORDER BY id`).all().map(x=>x.id);
 assert.ok(listed.includes('r')&&listed.includes(mvp.SHOWCASE_ID)&&listed.includes('rf-demo-restaurant-01')&&!listed.includes('eh'),'demos listed, test venue "Ehdhd" hidden');assert.ok(db.prepare("SELECT 1 FROM restaurants WHERE id='eh'").get(),'hidden, not deleted');

 // 6) Booking page: Uzbek first, wizard numbers in order, Telegram said on step 1, choose button scrolled clear.
 const i18n=fs.readFileSync('public/i18n.js','utf8');assert.match(i18n,/RF_I18N=\{lang:'uz'/);assert.match(i18n,/rf-language-chosen/);
 assert.match(fs.readFileSync('app/site-html.ts','utf8'),/<html lang=\\"uz\\">/);
 const mj=fs.readFileSync('public/mvp.js','utf8');
 assert.match(mj,/hall: 'Stolni tanlang'/);assert.match(mj,/menu: 'Menyu \(ixtiyoriy\)'/);assert.ok(!/hall: '\d\. /.test(mj)&&!/menu: '\d\. /.test(mj),'no fixed numbers in the words');
 assert.match(mj,/wzOn\(r\) \? '1\. '/);assert.match(mj,/<h2 class="rf-sr">2\. \$\{h\(c\('hall'\)\)\}<\/h2>/);
 assert.match(mj,/tgFirst: 'Bronni tasdiqlash uchun Telegram orqali kirish kerak bo‘ladi\.'/);assert.match(mj,/data-wz="1">\$\{telegramMode\(\) && !tgUser\(\) \?/);
 assert.match(fs.readFileSync('public/hall-plan.js','utf8'),/box\.querySelector\('\[data-choose\]'\) \|\| box\)\.scrollIntoView/);
 assert.match(fs.readFileSync('public/theme.css','utf8'),/\.rfw-step \.hp2d-card \[data-choose\]\{scroll-margin-bottom:calc\(var\(--rf-nav-h,64px\) \+ 112px/);
 console.log('PASS booking journey: menu -> table -> booking -> QR pass -> scanner (camera payload + typed 16-char code) -> Mijoz keldi seats the table; Lazurit Bistro sample; Ehdhd hidden; uz default');
})().catch(e=>{console.error(e);process.exit(1)});
