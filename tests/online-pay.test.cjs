const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Click / Payme on the payment step: "Tez orada" without the merchant keys, a checkout link with them (own booking,
// allowed sum only), the paid webhook step confirms the booking, saves paid / remaining and tells the administrator.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return{bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cf={'cloudflare:workers':{env}},http={...load('app/http.ts',cf),throttle:async()=>{}},rules=load('app/booking-rules.ts',{'./http':http}),pw=load('app/payment-window.ts',{...cf,'./booking-rules':rules});
 const sent=[],notified=[];const tg={telegram:async(m,p)=>(sent.push(p),true),html:s=>String(s),notifyBooking:async id=>(notified.push(id),true),notifyCustomer:async()=>true,restaurantChats:async()=>[],customerLines:()=>[],loadGuestBooking:async()=>({restaurant_name:'Oqsaroy',date:'2030-01-01',slot:'18:00',table_number:4})};
 const p2p=load('app/p2p.ts',{...cf,'./http':http,'./telegram':tg,'./telegram-menu':{sendBookingConfirmed:async()=>'sent'},'./mvp':{CENTRAL_PAYMENT_CARD:'8600 1234 5678 9012',CENTRAL_PAYMENT_HOLDER:'M',SUPER_ADMIN_TG_ID:'4242'},'./image-content':load('app/image-content.ts',{}),'./guest-policy':{loadGuestBooking:tg.loadGuestBooking},'./restaurant-pay':load('app/restaurant-pay.ts',{...cf,'./http':http}),'./table-group':load('app/table-group.ts',cf),'./full-waitlist':{bookingFreed:async()=>null},'./health':{adminChats:async()=>['ADMIN']},'./payment-window':pw,'./booking-rules':rules});
 const deposits=load('app/deposits.ts',{...cf,'./telegram':tg,'./pos':{isPosId:()=>false,saleById:async()=>null},'./payment-window':pw,'./booking-rules':rules,'./full-waitlist':{bookingFreed:async()=>null},'./p2p':p2p});
 let user={userId:'g'};const route=load('app/api/bookings/online-pay/route.ts',{...cf,'../../../access':{identity:async()=>user},'../../../http':http,'../../../p2p':p2p,'../../../deposits':deposits,'../../../payment-window':pw});
 const id='11111111-2222-4333-8444-555555555555',now=new Date().toISOString();
 db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,deposit_status) VALUES (?,'r','g','2030-01-01','18:00','20:00',4,2,'+998900000000','pending',?,'p2p_wait')").run(id,now);
 const info=await p2p.startP2P(id,300000,100000);assert.equal(info.online.click,false);assert.equal(info.online.payme,false);
 const pay=async b=>{const r=await route.POST(request('/api/bookings/online-pay',{id,provider:'click',...b}));return{status:r.status,body:await r.json()}};
 let r=await pay({amount:100000});assert.equal(r.status,409);assert.match(r.body.error,/tez orada/);
 Object.assign(env,{CLICK_SERVICE_ID:'77',CLICK_MERCHANT_ID:'9',CLICK_SECRET_KEY:'s'});
 assert.equal((await p2p.startP2P(id,300000,100000)).online.click,true,'keys added: opens by itself');
 assert.equal((await pay({provider:'payme'})).status,409,'Payme still soon');
 assert.equal((await pay({amount:99999})).status,400);assert.equal((await pay({amount:300001})).status,400);
 user={userId:'other'};assert.equal((await pay({amount:100000})).status,404,'own booking only');user={userId:'g'};
 r=await pay({amount:100000});assert.equal(r.status,200,JSON.stringify(r.body));assert.match(r.body.url,/click\.uz/);
 r=await pay({amount:120000});assert.equal(r.status,200,'the guest may change the sum');
 const d=db.prepare("SELECT * FROM deposits WHERE state='pending' AND amount=120000").get();assert.ok(d);
 // A declined card: the booking stays, the guest tries again.
 assert.equal(await deposits.cancelDeposit(d.id),true);assert.equal(db.prepare('SELECT status FROM bookings WHERE id=?').get(id).status,'pending');
 r=await pay({amount:120000});assert.equal(r.status,200,'retry after a declined card');
 // A running Payme transaction keeps its sum.
 db.prepare("UPDATE deposits SET payme_state=1,payme_transaction='px' WHERE id=?").run(d.id);assert.equal((await pay({amount:150000})).status,409);
 db.prepare("UPDATE deposits SET payme_state=NULL,payme_transaction=NULL WHERE id=?").run(d.id);
 assert.equal(await deposits.markPaid(d.id,'click'),true);
 const b=db.prepare('SELECT status,deposit_status FROM bookings WHERE id=?').get(id);assert.equal(b.status,'confirmed');assert.equal(b.deposit_status,'paid');
 const s=await p2p.p2pState(id);assert.equal(s.paid,120000);assert.equal(s.remaining,180000);assert.equal(s.provider,'click');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM deposits WHERE state='pending'").get().n,0);
 assert.deepEqual(notified,[id]);assert.equal(sent.filter(x=>x.chat_id==='ADMIN').length,1);assert.match(sent.find(x=>x.chat_id==='ADMIN').text,/Click/);
 await deposits.markPaid(d.id,'click');assert.equal(notified.length,1,'a repeated webhook tells nobody twice');
 console.log('PASS online pay: Tez orada without keys, opens with keys, sum limits, own booking, paid -> confirmed + remaining + admin message once');
})().catch(e=>{console.error(e);process.exit(1)});
