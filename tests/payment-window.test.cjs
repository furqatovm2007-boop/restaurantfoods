const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Payment window + refund rule (app/payment-window.ts, app/payment-gateway.ts, app/guest-policy.ts): the deadline is
// created + 20 minutes; the gateway calls Click reversal / Payme receipts.cancel with
// the merchant secrets; the guest's own cancel ≥ 2 h before refunds automatically (refunded + record + Telegram),
// a failed / P2P refund becomes refund_due with an admin alert, < 2 h keeps the deposit with the restaurant.
(async()=>{
 const H=3600000,M=60000;
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB,CLICK_SERVICE_ID:'77',CLICK_MERCHANT_ID:'5',CLICK_SECRET_KEY:'sec',CLICK_MERCHANT_USER_ID:'u9',PAYME_MERCHANT_ID:'pm',PAYME_KEY:'pk'};
 const cw={'cloudflare:workers':{env}},http=load('app/http.ts',cw),rules=load('app/booking-rules.ts',{...cw,'./http':http});
 const pw=load('app/payment-window.ts',{...cw,'./booking-rules':rules});
 // 1) The deadline.
 const c=Date.parse('2030-05-01T10:00:00Z');
 for(const start of [c+48*H,c+3*H,c+2*H+5*M,c+30*M])assert.equal(pw.paymentDeadline(c,start),c+20*M,'a 20-minute window, whatever the booking time');
 const iso=new Date(c).toISOString();
 assert.equal(pw.paymentExpiresAt({status:'pending',deposit_status:'p2p_wait',created_at:iso,date:'2030-05-03',slot:'19:00'}),new Date(c+20*M).toISOString());
 assert.equal(pw.paymentExpiresAt({status:'pending',deposit_status:'p2p_review',created_at:iso,date:'2030-05-03',slot:'19:00'}),'','receipt submitted: never expired by the timer');
 assert.equal(pw.paymentExpiresAt({status:'confirmed',deposit_status:'paid',created_at:iso,date:'2030-05-03',slot:'19:00'}),'','paid: no countdown');
 // 2) The gateway requests.
 const calls=[];let reply={ok:true,body:{error_code:0,payment_id:'cl-1'}};
 const fetch=async(url,init)=>{calls.push({url:String(url),init});return new Response(JSON.stringify(reply.body),{status:reply.ok?200:500})};
 const gw=load('app/payment-gateway.ts',{...cw,'./deposits':{paymentLinks:()=>({}),depositProviders:()=>['click','payme']}},{fetch});
 let r=await gw.refundPayment({provider:'click',click_trans_id:'123',amount:100000});
 assert.deepEqual([r.ok,r.provider,r.reference],[true,'click','cl-1']);
 assert.equal(calls[0].url,'https://api.click.uz/v2/merchant/payment/reversal/77/123');assert.equal(calls[0].init.method,'DELETE');assert.match(calls[0].init.headers.Auth,/^u9:[0-9a-f]{40}:\d+$/,'merchant_user_id:sha1(ts+secret):ts');
 reply={ok:true,body:{result:{receipt:{_id:'rc-1'}}}};r=await gw.refundPayment({provider:'payme',payme_transaction:'tx-1'});
 assert.deepEqual([r.ok,r.reference],[true,'rc-1']);assert.equal(calls[1].init.headers['X-Auth'],'pm:pk');assert.deepEqual(JSON.parse(calls[1].init.body).params,{id:'tx-1'});assert.equal(JSON.parse(calls[1].init.body).method,'receipts.cancel');
 assert.equal((await gw.refundPayment({provider:null})).reason,'manual','card transfer: by hand');
 // 3) The guest's cancel and the refund rule.
 const sent=[];const tg={telegram:async(m,p)=>(sent.push(p),true),html:s=>String(s),restaurantChats:async()=>[],customerLines:()=>['','',''],notifyCustomer:async(id,kind)=>(sent.push({kind,id}),true),notifyBooking:async()=>true};
 const deposits=load('app/deposits.ts',{...cw,'./telegram':tg,'./pos':{isPosId:()=>false,saleById:async()=>null,completeSale:async()=>false,cancelSale:async()=>false},'./payment-window':pw,'./booking-rules':rules,'./full-waitlist':{bookingFreed:async()=>null}});
 // Today's rule: the deposit is never refunded on a guest's cancel (DEPOSIT_REFUNDABLE=false). The older "≥ 2 h = refund"
 // code stays behind the flag and is tested with it on (pwRefund).
 assert.equal(pw.DEPOSIT_REFUNDABLE,false);const pwRefund={...pw,refundable:(b,now)=>rules.bookingStartMs(b.date,b.slot)-now>=pw.REFUND_CUTOFF_MS};
 const mkPolicy=window=>load('app/guest-policy.ts',{...cw,'./telegram':tg,'./booking-rules':rules,'./table-group':load('app/table-group.ts',cw),'./payment-window':window,'./payment-gateway':gw,'./deposits':deposits,'./health':{adminChats:async()=>['ADMIN']}});
 const policy=mkPolicy(pwRefund),policyNow=mkPolicy(pw);
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(x=>x.notnull&&x.dflt_value==null&&!x.pk).map(x=>x.name);
 const v={id:'r1',name:'Oqsaroy',owner_id:'own',status:'active',phone:'+998900000000'};for(const k of cols)if(!(k in v))v[k]=/at$/.test(k)?'2026-01-01':'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v));
 db.prepare("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('g','','Guest','now','customer')").run();
 const local=ms=>new Date(ms+5*H).toISOString();
 const book=(id,inMs,dep)=>{const t=local(Date.now()+inMs);db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,deposit_status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").run(id,'r1','g',t.slice(0,10),t.slice(11,16),'23:59',1,2,'+998901112233','confirmed',new Date().toISOString(),dep)};
 const pay=(id,bid,prov)=>db.prepare("INSERT INTO deposits(id,booking_id,restaurant_id,amount,state,provider,click_trans_id,created_at) VALUES (?,?,?,?,?,?,?,?)").run(id,bid,'r1',150000,'paid',prov,'555',new Date().toISOString());
 const st=id=>({...db.prepare('SELECT status,deposit_status FROM bookings WHERE id=?').get(id)});
 // ≥ 2 h, Click: refunded automatically.
 book('b1',5*H,'paid');pay('d1','b1','click');reply={ok:true,body:{error_code:0,payment_id:'rv-9'}};sent.length=0;
 r=await policy.cancelByGuest('b1',{userId:'g'});assert.deepEqual([r.ok,r.refund],[true,'refunded']);
 assert.deepEqual(st('b1'),{status:'cancelled',deposit_status:'refunded'});assert.equal(db.prepare("SELECT state FROM deposits WHERE id='d1'").get().state,'refunded');
 assert.equal(JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='refund:b1'").get().value).reference,'rv-9');assert.ok(sent.some(x=>x.kind==='refunded'),'guest told');
 // ≥ 2 h but the provider fails: refund_due + admin alert (never lost silently).
 book('b2',5*H,'paid');pay('d2','b2','click');reply={ok:false,body:{error_code:-5,error_note:'down'}};sent.length=0;
 r=await policy.cancelByGuest('b2',{userId:'g'});assert.equal(r.refund,'refund_due');assert.equal(st('b2').deposit_status,'refund_due');
 assert.ok(sent.some(x=>x.chat_id==='ADMIN'&&/Zaklad qaytarilishi kerak/.test(x.text)&&/down/.test(x.text)),'admin alerted with the reason');
 // < 2 h (but still self-cancellable, > 1 h): kept by the restaurant.
 book('b3',90*M,'paid');pay('d3','b3','click');sent.length=0;
 r=await policy.cancelByGuest('b3',{userId:'g'});assert.equal(r.refund,'kept');assert.equal(st('b3').deposit_status,'paid');assert.ok(sent.some(x=>x.kind==='deposit_kept'));
 // Card transfer ≥ 2 h: refund_due (by hand).
 book('b4',6*H,'p2p_paid');sent.length=0;r=await policy.cancelByGuest('b4',{userId:'g'});assert.equal(r.refund,'refund_due');assert.ok(sent.some(x=>x.chat_id==='ADMIN'));
 // The rule in force: paid online or by card, 5 h before -> kept, nothing sent back.
 db.exec('DELETE FROM app_settings');calls.length=0;
 for(const [id,dep] of [['n1','paid'],['n2','p2p_paid']]){book(id,5*H,dep);if(dep==='paid')pay('dn','n1','click');sent.length=0;r=await policyNow.cancelByGuest(id,{userId:'g'});assert.equal(r.refund,'kept',id);assert.equal(st(id).deposit_status,dep);assert.ok(sent.some(x=>x.kind==='deposit_kept'))}
 assert.equal(calls.length,0,'no reversal request');
 // Nothing paid: no refund talk.
 book('b5',6*H,'p2p_wait');r=await policy.cancelByGuest('b5',{userId:'g'});assert.equal(r.refund,'none');
 // Cron + lazy: one expiry for both ways; the client sees the deadline in its bookings list.
 const cron=fs.readFileSync('build/sites-worker.ts','utf8');assert.match(cron,/ctx\.waitUntil\(expireUnpaid\(\)/);
 assert.match(fs.readFileSync('app/api/tables/route.ts','utf8'),/await expireUnpaidSoon\(\);/);assert.match(fs.readFileSync('app/api/bookings/quick/route.ts','utf8'),/await expireUnpaidSoon\(\);/);
 assert.match(fs.readFileSync('app/api/bookings/route.ts','utf8'),/payment_expires_at:paymentExpiresAt\(x\)\|\|null/);
 console.log('PASS payment window: 20-minute deadline, Click reversal / Payme receipts.cancel requests, guest cancel ≥ 2 h refunded (record + Telegram), provider failure / P2P → refund_due + admin alert, < 2 h kept, cron + lazy expiry, deadline in the bookings list');
})().catch(e=>{console.error(e);process.exitCode=1});
