const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Click / Payme on the payment step: "Tez orada" without the merchant keys, a checkout link with them (own booking,
// allowed sum only), the paid webhook step confirms the booking, saves paid / remaining and tells the administrator.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return{bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cf={'cloudflare:workers':{env}},http={...load('app/http.ts',cf),throttle:async()=>{}},rules=load('app/booking-rules.ts',{'./http':http}),pw=load('app/payment-window.ts',{...cf,'./booking-rules':rules});
 const sent=[],notified=[];const tg={telegram:async(m,p)=>(sent.push(p),true),html:s=>String(s),notifyBooking:async id=>(notified.push(id),true),notifyCustomer:async()=>true,restaurantChats:async()=>[],customerLines:()=>[],loadGuestBooking:async()=>({restaurant_name:'Oqsaroy',date:'2030-01-01',slot:'18:00',table_number:4})};
 const rpay=load('app/restaurant-pay.ts',{...cf,'./http':http});
 const p2p=load('app/p2p.ts',{...cf,'./http':http,'./telegram':tg,'./telegram-menu':{sendBookingConfirmed:async()=>'sent'},'./mvp':{CENTRAL_PAYMENT_CARD:'8600 1234 5678 9012',CENTRAL_PAYMENT_HOLDER:'M',SUPER_ADMIN_TG_ID:'4242'},'./image-content':load('app/image-content.ts',{}),'./guest-policy':{loadGuestBooking:tg.loadGuestBooking},'./restaurant-pay':load('app/restaurant-pay.ts',{...cf,'./http':http}),'./table-group':load('app/table-group.ts',cf),'./full-waitlist':{bookingFreed:async()=>null},'./health':{adminChats:async()=>['ADMIN']},'./payment-window':pw,'./booking-rules':rules});
 const deposits=load('app/deposits.ts',{...cf,'./telegram':tg,'./pos':{isPosId:()=>false,saleById:async()=>null},'./payment-window':pw,'./booking-rules':rules,'./full-waitlist':{bookingFreed:async()=>null},'./p2p':p2p});
 let user={userId:'g'};const route=load('app/api/bookings/online-pay/route.ts',{...cf,'../../../access':{identity:async()=>user},'../../../http':http,'../../../p2p':p2p,'../../../deposits':deposits,'../../../payment-window':pw,'../../../restaurant-pay':rpay});
 const id='11111111-2222-4333-8444-555555555555',now=new Date().toISOString();
 db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,deposit_status) VALUES (?,'r','g','2030-01-01','18:00','20:00',4,2,'+998900000000','pending',?,'p2p_wait')").run(id,now);
 const info=await p2p.startP2P(id,300000,100000);assert.equal(await p2p.cardPaymentsOff(),false);assert.equal(info.card,'8600 1234 5678 9012','no keys: the card as before');assert.equal(info.online.click,false);assert.equal(info.online.payme,false);
 const pay=async b=>{const r=await route.POST(request('/api/bookings/online-pay',{id,provider:'click',...b}));return{status:r.status,body:await r.json()}};
 let r=await pay({amount:100000});assert.equal(r.status,409);assert.match(r.body.error,/tez orada/);
 Object.assign(env,{CLICK_SERVICE_ID:'77',CLICK_MERCHANT_ID:'9',CLICK_SECRET_KEY:'s'});
 assert.equal((await p2p.startP2P(id,300000,100000)).online.click,true,'keys added: opens by itself');
 // Connected: the card and the restaurant's Click link go away for new bookings, the receipt upload is refused,
 // the prepayment stays on; a booking that already waits for a transfer keeps its card; CARD_PAYMENTS=on brings it back.
 db.prepare("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES ('pay:r',?,'now','t')").run(JSON.stringify({clickPayUrl:'https://my.click.uz/x',card:'5614 6812 3456 7890',holder:'R'}));
 assert.equal(p2p.paymentInfo({amount:1,total:1,until:Date.now(),createdAt:0,payee:'restaurant',card:'5614 6812 3456 7890',holder:'R'}).card,'5614 6812 3456 7890');
 const on=await p2p.startP2P(id,300000,100000,Date.now(),'r');assert.deepEqual([on.payee,on.card,on.holder,on.clickPayUrl],['online','','','']);assert.equal(await p2p.p2pEnabled('r'),true);
 await assert.rejects(p2p.submitReceipt(id,'g',new Request('https://t/x',{method:'POST',body:''})),e=>e.status===409&&/Click yoki Payme/.test(e.message));
 env.CARD_PAYMENTS='on';assert.equal((await p2p.startP2P(id,300000,100000,Date.now(),'r')).card,'5614 6812 3456 7890');delete env.CARD_PAYMENTS;
 await p2p.startP2P(id,300000,100000,Date.now(),'r');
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

 // The restaurant's own Click account, no site keys at all: Click opens at once with ITS service, the card stays until
 // the first completed payment, the webhook accepts only ITS secret for ITS bookings, then the card goes away.
 for(const k of ['CLICK_SERVICE_ID','CLICK_MERCHANT_ID','CLICK_SECRET_KEY'])delete env[k];env.RF_PROXY_SECRET='px';
 const md5=load('app/md5.ts',{}).md5,hook=load('app/api/payments/click/route.ts',{...cf,'../../../md5':load('app/md5.ts',{}),'../../../http':http,'../../../restaurant-pay':rpay,'../../../deposits':deposits});
 const cb=async(dep,service,secret,f)=>{const x={click_trans_id:'5',service_id:service,merchant_trans_id:dep,amount:'50000',sign_time:'t',error:'0',...f};x.sign_string=md5(x.click_trans_id+x.service_id+secret+x.merchant_trans_id+(x.action==='1'?x.merchant_prepare_id:'')+x.amount+x.action+x.sign_time);return(await hook.POST(new Request('https://t/api/payments/click',{method:'POST',body:new URLSearchParams(x)}))).json()};
 const mk=n=>{const bid=`2222222${n}-2222-4333-8444-555555555555`;db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,deposit_status) VALUES (?,'r','g','2030-01-02','18:00','20:00',?,2,'+998900000000','pending',?,'p2p_wait')").run(bid,n,new Date().toISOString());return bid};
 await rpay.saveClickAccount('r',{serviceId:'500',merchantId:'600',secretKey:'rest-secret'});
 const b1=mk(1),p1=await p2p.startP2P(b1,85200,50000,Date.now(),'r');assert.equal(p1.online.click,true,'open at once');assert.deepEqual([p1.payee,p1.card,p1.clickPayUrl],['restaurant','5614 6812 3456 7890','']);
 r=await pay({id:b1,amount:50000});assert.equal(r.status,200,JSON.stringify(r.body));const u=new URL(r.body.url);assert.deepEqual([u.searchParams.get('service_id'),u.searchParams.get('merchant_id'),u.searchParams.get('amount')],['500','600','50000']);
 const dep=u.searchParams.get('transaction_param');
 assert.equal((await cb(dep,'500','wrong',{action:'0'})).error,-1,'forged');assert.equal((await cb(dep,'77','s',{action:'0'})).error,-1,'the site service is not connected');
 db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,table_number,guests,phone,status,created_at,deposit_status) VALUES ('other','q','g','2030-01-02','18:00',1,2,'+998900000000','pending',?,'p2p_wait')").run(new Date().toISOString());const foreign=await deposits.createDeposit('other','q',50000);
 assert.equal((await cb(foreign,'500','rest-secret',{action:'0'})).error,-1,"one restaurant's keys never confirm another's booking");
 const prep=await cb(dep,'500','rest-secret',{action:'0'});assert.equal(prep.error,0);assert.equal(await p2p.cardPaymentsOff('r'),false,'not proven yet');
 assert.equal((await cb(dep,'500','rest-secret',{action:'1',merchant_prepare_id:String(prep.merchant_prepare_id)})).error,0);
 assert.deepEqual({...db.prepare('SELECT status,deposit_status FROM bookings WHERE id=?').get(b1)},{status:'confirmed',deposit_status:'paid'});assert.equal((await p2p.p2pState(b1)).remaining,35200);
 assert.equal(await p2p.cardPaymentsOff('r'),true);const p2=await p2p.startP2P(mk(2),85200,50000,Date.now(),'r');assert.deepEqual([p2.payee,p2.card,p2.online.click],['online','',true]);
 assert.equal(await p2p.p2pEnabled('q'),true);assert.equal((await p2p.startP2P(mk(3),85200,50000,Date.now(),'q')).online.click,false,'other restaurants are untouched');

 // Payme, the restaurant's own register: its address takes only its key and its payments; Click is not offered then.
 const {paymeRpc}=load('app/payme-rpc.ts',{...cf,'./http':http,'./restaurant-pay':rpay,'./deposits':deposits});
 const rpc=async(scope,key,method,params)=>(await paymeRpc(new Request('https://t/x',{method:'POST',headers:{Authorization:'Basic '+btoa('Paycom:'+key)},body:JSON.stringify({id:1,method,params})}),scope)).json();
 const MID='5e730e8e0b852a417aa49ceb';await rpay.saveClickAccount('r',{});await rpay.savePaymeAccount('r',{merchantId:MID,secretKey:'rest-payme-key'});await rpay.savePaymeAccount('q',{merchantId:MID.replace(/b$/,'c'),secretKey:'other-payme-key'});
 const b4=mk(4),p4=await p2p.startP2P(b4,85200,50000,Date.now(),'r');assert.deepEqual([p4.online.click,p4.online.payme,p4.payee],[false,true,'restaurant'],'open at once, the card beside it');
 r=await pay({id:b4,amount:50000,provider:'payme'});assert.equal(r.status,200,JSON.stringify(r.body));const link=atob(r.body.url.slice('https://checkout.paycom.uz/'.length));assert.ok(link.startsWith('m='+MID+';ac.deposit_id=')&&link.includes(';a=5000000;'),link);
 const d4=/deposit_id=([^;]+)/.exec(link)[1],acc={amount:5000000,account:{deposit_id:d4}};
 assert.equal((await rpc('r','wrong-key','CheckPerformTransaction',acc)).error.code,-32504);assert.equal((await rpc('r','other-payme-key','CheckPerformTransaction',acc)).error.code,-32504);
 assert.equal((await rpc('','rest-payme-key','CheckPerformTransaction',acc)).error.code,-32504,'not at the site address');assert.equal((await rpc('-','','CheckPerformTransaction',acc)).error.code,-32504);
 assert.equal((await rpc('q','other-payme-key','CheckPerformTransaction',acc)).error.code,-31050,"another restaurant's register does not see it");
 assert.equal((await rpc('r','rest-payme-key','CheckPerformTransaction',{...acc,amount:100})).error.code,-31001);assert.equal((await rpc('r','rest-payme-key','CheckPerformTransaction',acc)).result.allow,true);
 assert.equal((await rpc('r','rest-payme-key','CreateTransaction',{id:'tx4',time:Date.now(),...acc})).result.state,1);
 for(const m of ['PerformTransaction','CancelTransaction','CheckTransaction'])assert.equal((await rpc('q','other-payme-key',m,{id:'tx4',reason:5})).error.code,-31003,m);
 assert.equal(await p2p.cardPaymentsOff('r'),false);assert.equal((await rpc('r','rest-payme-key','PerformTransaction',{id:'tx4'})).result.state,2);
 assert.deepEqual({...db.prepare('SELECT status,deposit_status FROM bookings WHERE id=?').get(b4)},{status:'confirmed',deposit_status:'paid'});assert.equal((await p2p.p2pState(b4)).provider,'payme');assert.equal(await p2p.cardPaymentsOff('r'),true);
 const span={from:Date.now()-60000,to:Date.now()+60000};assert.deepEqual((await rpc('r','rest-payme-key','GetStatement',span)).result.transactions.map(x=>x.id),['tx4']);assert.equal((await rpc('q','other-payme-key','GetStatement',span)).result.transactions.length,0);
 env.PAYME_KEY='site-key';assert.equal((await rpc('','site-key','GetStatement',span)).result.transactions.length,0,'the site register lists only its own');
 console.log('PASS online pay: Tez orada without keys, opens with keys, sum limits, own booking, paid -> confirmed + remaining + admin message once');
})().catch(e=>{console.error(e);process.exit(1)});
