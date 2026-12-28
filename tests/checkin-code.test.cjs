// The door scanner takes the booking code guests see in Telegram and on the receipt (RF-YYMMDD-XXXXXX) as well as the
// QR's 16 characters, in any spelling; a booking of someone else's restaurant stays "not found".
const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request,integrationDeps}=require('./harness.cjs');
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};DB.batch=async st=>{const o=[];for(const s of st)o.push(await s.run());return o};
 const env={DB},cw={'cloudflare:workers':{env}},http=load('app/http.ts',cw),pass=load('app/booking-pass.ts',cw);
 for(const v of ['RF-261228-1E9A9B','#RF-261228-1E9A9B','rf 261228 1e9a9b','RF2612281E9A9B','RFB1:RF2612281E9A9B','261228-1E9A9B','RF–261228–IE9A9B'])assert.deepEqual({...pass.parseReceiptNumber(v)},{date:'2026-12-28',id:'1e9a9b'},v);
 for(const v of ['','RF-261228','RF-261228-1E9A9BZ','ABCDEFGHJKLMNPQR',"RF-261228-1E9A9'",null,5])assert.equal(pass.parseReceiptNumber(v),null,String(v));
 assert.equal(pass.parsePass('RF-261228-1E9A9B'),null);
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('owner','o@x','O','now','restaurant_owner'),('other','p@x','P','now','restaurant_owner'),('c','c@x','Ali','now','customer');INSERT INTO restaurants(id,name,owner_id,status,tables,floors,booking_open,booking_close,plan) VALUES ('r','Madinabek','owner','active',4,1,'08:00','23:59','start'),('q','Boshqa','other','active',4,1,'08:00','23:59','start')");
 const today=new Date(Date.now()+5*3600000).toISOString().slice(0,10);
 const add=(id,r,table,status,code)=>db.prepare("INSERT INTO bookings(id,user_id,restaurant_id,date,slot,end_slot,table_number,guests,phone,status,created_at,pass_code) VALUES (?,'c',?,?,'17:00','19:00',?,8,'+998901234567',?,'2026-01-01',?)").run(id,r,today,table,status,code);
 add('1e9a9b00-1111-4111-8111-111111111111','r',3,'confirmed',null);add('1e9a9b99-2222-4222-8222-222222222222','q',1,'confirmed','ABCDEFGHJKLMNPQR');
 const arrived=[];let user={userId:'owner',role:'restaurant_owner'};
 const api=load('app/api/manage/checkin/route.ts',{...cw,...integrationDeps(env,http,'../../../'),'../../../access':{identity:async()=>user},'../../../http':{...http,throttle:async()=>{}},'../../../booking-pass':pass,'../../../telegram-menu':{sendGuestArrived:async id=>(arrived.push(id),'sent')},'../../../../lib/after-response':{afterResponse:f=>f()}});
 const post=async b=>{const r=await api.POST(request('/api/manage/checkin',b));return{status:r.status,...(await r.json())}};
 const code=pass.receiptNumber({id:'1e9a9b00-1111-4111-8111-111111111111',date:today});
 let d=await post({code:'RFB1:'+code.replace(/-/g,'')});assert.equal(d.status,200,JSON.stringify(d));assert.equal(d.booking.restaurant,'Madinabek');assert.equal(d.booking.table,3);assert.equal(d.booking.receiptNo,code);
 assert.equal(db.prepare("SELECT checked_in_at c FROM bookings WHERE table_number=3").get().c,null,'only shown');assert.deepEqual(arrived,[],'looking up a booking tells the guest nothing');
 d=await post({code,confirm:true});assert.equal(d.status,200);assert.ok(db.prepare("SELECT checked_in_at c FROM bookings WHERE table_number=3").get().c);assert.equal(db.prepare("SELECT status s FROM table_live_status WHERE restaurant_id='r' AND table_number=3").get().s,'occupied');assert.equal(db.prepare("SELECT checked_in_at c FROM bookings WHERE restaurant_id='q'").get().c,null,'the same short code elsewhere is untouched');
 assert.equal(arrived.length,1,'the guest is told on arrival');await post({code,confirm:true});assert.equal(arrived.length,1,'once');
 // The door shows the receipt's sums: service fee included, the approved transfer taken off (61 000 + 20% − 50 000).
 db.prepare("UPDATE restaurants SET service_fee_percent=20 WHERE id='r'").run();db.prepare("UPDATE bookings SET preorder_items=?,deposit_status='p2p_paid' WHERE restaurant_id='r'").run(JSON.stringify([{name:'Osh',price:61000,quantity:1}]));db.prepare("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES ('p2p:1e9a9b00-1111-4111-8111-111111111111',?,'now','t')").run(JSON.stringify({total:61000,deposit:50000,paid:50000}));
 d=await post({code});assert.deepEqual([d.booking.total,d.booking.paid,d.booking.remaining],[73200,50000,23200]);
 user={userId:'other',role:'restaurant_owner'};d=await post({code});assert.equal(d.booking.restaurant,'Boshqa','each owner reaches only their own booking');
 user={userId:'c',role:'customer'};assert.equal((await post({code})).status,404);
 user={userId:'owner',role:'restaurant_owner'};assert.equal((await post({code:'RFB1:ABCDEFGHJKLMNPQR'})).status,404);d=await post({code:'salom'});assert.equal(d.status,400);assert.match(d.error,/RF-261228-1E9A9B/);
 console.log('PASS check-in by booking code: every spelling of RF-YYMMDD-XXXXXX, QR code still works, other restaurants closed');
})().catch(e=>{console.error(e);process.exit(1)});
