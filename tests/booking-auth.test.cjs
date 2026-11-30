const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// No booking without Telegram (app/booking-auth.ts) — the real gate on POST /api/bookings/quick and /api/bookings:
// nobody / a guest session / an e-mail account → 401 TELEGRAM_AUTH_REQUIRED and NOTHING is written; Telegram
// without the phone Telegram vouched for → 428; a verified Telegram account books; a 4th upcoming booking for the
// same Telegram (even through another account with that chat) → 429 ACTIVE_BOOKING_LIMIT; the restaurant's own
// staff and the administrator may book a walk-in without a client Telegram.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 DB.batch=async st=>{const out=[];for(const s of st)out.push(await s.run());return out};
 const env={DB},cw={'cloudflare:workers':{env}};let user=null;
 const http={...load('app/http.ts',cw),throttle:async()=>{}};
 const plans=load('app/plans.ts',{...cw,'./http':http}),staff=load('app/staff.ts',{...cw,'./http':http,'./plans':plans});
 const gate=load('app/booking-auth.ts',{...cw,'./http':http,'./staff':staff});
 const quick=load('app/api/bookings/quick/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http,'../../../booking-auth':gate,'../../../staff':staff,'../../../table-rules':load('app/table-rules.ts',{'./http':http}),'../../../booking-preorder':load('app/booking-preorder.ts',{'./http':http}),'../../../booking-rules':load('app/booking-rules.ts',{'./http':http}),'../../../telegram':{notifyBooking:async()=>true,notifyCustomer:async()=>false},'../../../booking-pass':load('app/booking-pass.ts',cw),'../../../telegram-login':{botUsername:()=>'rf_bot',issueSession:async()=>{}},'../../../phone-codes':load('app/phone-codes.ts',{'./http':http}),'../../../telegram-menu':{sendBookingPass:async()=>'sent',sendBookingConfirmed:async()=>'sent'}});
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('owner','o@x','O','now','restaurant_owner'),('stranger','s@x','S','now','restaurant_owner')");
 db.prepare("INSERT INTO restaurants(id,name,owner_id,status,tables,floors,booking_open,booking_close,plan,paid_until) VALUES ('r','Real','owner','active',6,1,'08:00','23:00','premium',?)").run(new Date(Date.now()+30*86400000).toISOString());
 db.exec("INSERT INTO restaurant_tables(id,restaurant_id,number,seats,x,y) VALUES ('t1','r',1,4,10,30),('t2','r',2,4,30,30),('t3','r',3,4,50,30),('t4','r',4,4,70,30),('t5','r',5,4,90,30),('t6','r',6,4,50,70)");
 const day=n=>new Date(Date.now()+5*3600000+n*86400000).toISOString().slice(0,10);
 const count=()=>db.prepare("SELECT COUNT(*) n FROM bookings WHERE restaurant_id='r'").get().n;
 const book=async(x)=>{const r=await quick.POST(request('/api/bookings/quick',{restaurantId:'r',date:day(2),slot:'14:00',endSlot:'16:00',tableNumber:1,tableId:'t1',guests:2,name:'Typed Name',phone:'+998 90 111 22 33',...x}));return {status:r.status,body:await r.json()}};
 // Not signed in: rejected, nothing saved, no guest record or session made.
 let r=await book({});assert.deepEqual([r.status,r.body.error],[401,'TELEGRAM_AUTH_REQUIRED']);assert.equal(count(),0,'no booking row');assert.equal(db.prepare("SELECT COUNT(*) n FROM accounts WHERE id LIKE 'guest:%'").get().n,0,'no guest record');
 user={userId:'guest:11111111-1111-4111-8111-111111111111',role:'customer'};r=await book({});assert.equal(r.status,401,'a guest session is not Telegram');
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('mail','m@x','Mail','now','customer')");user={userId:'mail',role:'customer'};r=await book({});assert.equal(r.status,401,'an e-mail account is not Telegram');
 db.exec("INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id) VALUES ('tg:7','','Aziz','now','customer','7')");user={userId:'tg:7',role:'customer'};r=await book({});assert.deepEqual([r.status,r.body.error],[428,'TELEGRAM_PHONE'],'Telegram without the phone it vouched for');
 assert.equal(count(),0,'still nothing saved');
 // Verified Telegram: booked under the account, name from Telegram (the typed one is ignored).
 db.exec("UPDATE accounts SET telegram_phone='+998901234567' WHERE id='tg:7'");
 for(const [n,t] of [[1,'t1'],[2,'t2'],[3,'t3']]){r=await book({tableNumber:n,tableId:t});assert.equal(r.status,201,'booking '+n)}
 assert.equal(db.prepare("SELECT COUNT(*) n FROM bookings WHERE user_id='tg:7'").get().n,3);assert.equal(r.body.name,'Aziz');
 r=await book({tableNumber:4,tableId:'t4'});assert.deepEqual([r.status,r.body.error],[429,'ACTIVE_BOOKING_LIMIT'],'at most 3 active');
 db.exec("INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id,telegram_phone) VALUES ('tg:7b','','Aziz 2','now','customer','7','+998901234567')");user={userId:'tg:7b',role:'customer'};
 r=await book({tableNumber:4,tableId:'t4'});assert.equal(r.status,429,'the same Telegram through another account');
 db.exec("UPDATE bookings SET status='cancelled' WHERE table_number=1");r=await book({tableNumber:4,tableId:'t4'});assert.equal(r.status,201,'a cancelled one frees a place');
 // Staff walk-in: the owner books for a guest without Telegram (typed name and phone); a stranger owner cannot.
 user={userId:'owner',role:'restaurant_owner'};r=await book({tableNumber:5,tableId:'t5',name:'Walk-in Guest'});assert.equal(r.status,201);assert.equal(r.body.name,'Walk-in Guest');
 user={userId:'stranger',role:'restaurant_owner'};r=await book({tableNumber:6,tableId:'t6'});assert.equal(r.status,401,'another restaurant’s owner is not staff here');
 user={userId:'adm',role:'admin'};r=await book({tableNumber:6,tableId:'t6',name:'Admin Walk-in'});assert.equal(r.status,201,'administrator');
 // The full booking endpoint has the same gate before anything else.
 const full=fs.readFileSync('app/api/bookings/route.ts','utf8');assert.match(full,/export async function POST\(request:Request\)\{try\{const b=await body\(request\),u=await identity\(\);[^]*?await requireBooker\(u,/);
 assert.ok(full.indexOf('await requireBooker(u,')<full.indexOf('INSERT INTO bookings'));
 console.log('PASS booking gate: 401 TELEGRAM_AUTH_REQUIRED with nothing saved (anonymous, guest session, e-mail), 428 without the Telegram phone, verified Telegram books, 3 active per Telegram (across accounts), staff / admin walk-ins only for their own restaurant');
})().catch(e=>{console.error(e);process.exitCode=1});
