const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Restaurant payment details: Click link (https://…click.uz only, amount/transaction_param stripped — added per
// booking by the page), card (16 digits + holder); owner/admin only; prepayment works with them even without the
// central card; the payment info carries the Click link; the owner's receipt alert says where the money went.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}};let user=null,cardOff=false;
 const http=load('app/http.ts',cw),pay=load('app/restaurant-pay.ts',{...cw,'./http':http});
 const route=load('app/api/manage/payment/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http,'../../../staff':load('app/staff.ts',{...cw,'./http':http}),'../../../restaurant-pay':pay,'../../../p2p':{cardPaymentsOff:async()=>cardOff}});
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('o1','o@x','O','now','restaurant_owner'),('o2','p@x','P','now','restaurant_owner')");
 db.exec("INSERT INTO restaurants(id,name,owner_id,status,tables,floors) VALUES ('r1','Amanda','o1','active',3,1)");
 const save=b=>route.POST(request('/api/manage/payment',{restaurantId:'r1',...b}));
 user={userId:'o2',role:'restaurant_owner'};assert.equal((await save({clickPayUrl:'https://my.click.uz/services/pay?service_id=1&merchant_id=2'})).status,403,'another owner');
 user={userId:'o1',role:'restaurant_owner'};
 // Click / Payme connected: the owner cannot type a card, the form is told so.
 cardOff=true;assert.equal((await save({cardNumber:'8600123456789012',cardHolder:'A'})).status,409);assert.equal((await (await route.GET(new Request('https://t/api/manage/payment?restaurantId=r1'))).json()).cardOff,true);
 // The restaurant's own Click keys (saved even while the card is hidden): encrypted, the secret never sent back.
 const click=b=>save({kind:'click',...b}),K={serviceId:'4242',merchantId:'777',merchantUserId:'55',secretKey:'S3cretKeyX'};
 assert.equal((await click(K)).status,503,'no master secret: nothing is stored in the open');env.RF_PROXY_SECRET='proxy-secret';
 for(const bad of [{serviceId:'42a'},{merchantId:''},{merchantUserId:'x'},{secretKey:''},{secretKey:'a b c d'}])assert.equal((await click({...K,...bad})).status,400,JSON.stringify(bad));
 let ck=await click(K);assert.equal(ck.status,200);assert.deepEqual((await ck.json()).click,{serviceId:'4242',merchantId:'777',userId:'55',connected:true,verified:false});
 assert.ok(!db.prepare("SELECT value FROM app_settings WHERE key='clickkeys:r1'").get().value.includes('S3cretKeyX'));
 assert.ok(!(await (await route.GET(new Request('https://t/api/manage/payment?restaurantId=r1'))).text()).includes('S3cretKeyX'));
 assert.equal((await pay.clickAccount('r1')).secret,'S3cretKeyX');await pay.markClickVerified('r1');
 await click({...K,secretKey:''});assert.deepEqual([(await pay.clickAccount('r1')).secret,(await pay.clickAccount('r1')).verified],['S3cretKeyX',true],'an empty secret keeps the saved one');
 await click({...K,secretKey:'Another1'});assert.equal((await pay.clickAccount('r1')).verified,false,'a new key must prove itself');
 assert.equal((await click({...K,serviceId:'4243',secretKey:''})).status,400,'another service needs its own secret');
 user={userId:'o2',role:'restaurant_owner'};assert.equal((await click(K)).status,403,'another owner');user={userId:'o1',role:'restaurant_owner'};
 await click({});assert.equal(await pay.clickAccount('r1'),null,'all empty: disconnected');
 // Payme: the same rules for the restaurant's own cash register.
 const payme=b=>save({kind:'payme',...b}),M={merchantId:'5e730e8e0b852a417aa49ceb',secretKey:'Payme%Key@123'};
 for(const bad of [{merchantId:'123'},{merchantId:'zz730e8e0b852a417aa49ceb'},{secretKey:''},{secretKey:'a b c d e f g'}])assert.equal((await payme({...M,...bad})).status,400,JSON.stringify(bad));
 ck=await payme(M);assert.equal(ck.status,200);assert.deepEqual((await ck.json()).payme,{merchantId:M.merchantId,connected:true,verified:false});
 assert.ok(!db.prepare("SELECT value FROM app_settings WHERE key='paymekeys:r1'").get().value.includes(M.secretKey));
 assert.ok(!(await (await route.GET(new Request('https://t/api/manage/payment?restaurantId=r1'))).text()).includes(M.secretKey));
 await pay.markPaymeVerified('r1');await payme({...M,secretKey:''});assert.equal((await pay.paymeAccount('r1')).verified,true);assert.equal((await pay.paymeAccount('r1')).secret,M.secretKey);
 assert.equal((await payme({merchantId:'5e730e8e0b852a417aa49cec',secretKey:''})).status,400,'another register needs its own key');
 user={userId:'o2',role:'restaurant_owner'};assert.equal((await payme(M)).status,403,'another owner');user={userId:'o1',role:'restaurant_owner'};
 await payme({});assert.equal(await pay.ownPay('r1'),null);cardOff=false;
 assert.equal((await save({clickPayUrl:'http://my.click.uz/x'})).status,400,'https only');
 assert.equal((await save({clickPayUrl:'https://evil.example/pay'})).status,400,'click.uz only');
 assert.equal((await save({cardNumber:'8600 1234'})).status,400,'16 digits');
 assert.equal((await save({cardNumber:'8600123456789012'})).status,400,'holder needed');
 let r=await save({clickPayUrl:'https://my.click.uz/services/pay?service_id=11&merchant_id=22&amount=5&transaction_param=old',cardNumber:'8600123456789012',cardHolder:'KARIMOV A.'});assert.equal(r.status,200);
 const got=await (await route.GET(new Request('https://test/api/manage/payment?restaurantId=r1'))).json();
 assert.equal(got.clickPayUrl,'https://my.click.uz/services/pay?service_id=11&merchant_id=22','amount / transaction_param stripped');assert.equal(got.card,'8600 1234 5678 9012');assert.equal(got.holder,'KARIMOV A.');
 // p2p: enabled by the restaurant's details alone; payment info carries the Click link and the restaurant card.
 const p2p=load('app/p2p.ts',{...cw,'./http':http,'./telegram':{telegram:async()=>true,html:x=>String(x),notifyBooking:async()=>true,customerLines:()=>['','','']},'./health':{adminChats:async()=>['1000']},'./mvp':{CENTRAL_PAYMENT_CARD:'8600 XXXX XXXX XXXX',CENTRAL_PAYMENT_HOLDER:'M',SUPER_ADMIN_TG_ID:''},'./image-content':{imageContent:()=>null},'./guest-policy':{ban:async()=>{},guestKeys:()=>[],loadGuestBooking:async()=>null},'./table-group':load('app/table-group.ts',cw),'./restaurant-pay':pay});
 assert.equal(await p2p.p2pEnabled(),false,'no central card, no restaurant');assert.equal(await p2p.p2pEnabled('r1'),true,'restaurant details are enough');
 db.exec("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,table_number,guests,phone,status,created_at) VALUES ('b1','r1','u','2030-01-01','19:00',1,2,'+998901112233','pending','now')");
 const info=await p2p.startP2P('b1',250000,100000,Date.now(),'r1');
 assert.equal(info.clickPayUrl,got.clickPayUrl);assert.equal(info.card,'8600 1234 5678 9012');assert.equal(info.payee,'restaurant');assert.equal(info.minDeposit,100000);
 assert.equal((await p2p.paymentInfo(await p2p.p2pState('b1'))).clickPayUrl,got.clickPayUrl,'same info later (profile re-upload)');
 assert.match(p2p.ownerCaption({restaurant_name:'Amanda',table_number:1,phone:'+998',customer_name:'A',date:'2030-01-01',slot:'19:00',guests:2},100000,Date.now(),250000,'Click (restoran hisobi)'),/Qabul qiluvchi: <b>Click \(restoran hisobi\)<\/b>/);
 // Clearing both: back to the central card.
 await save({clickPayUrl:'',cardNumber:'',cardHolder:''});assert.equal(db.prepare("SELECT COUNT(*) n FROM app_settings WHERE key='pay:r1'").get().n,0);assert.equal(await p2p.p2pEnabled('r1'),false);
 // The page adds amount + transaction_param to the link.
 const js=fs.readFileSync('public/mvp.js','utf8');assert.match(js,/searchParams\.set\('amount', String\(now\)\)/);assert.match(js,/searchParams\.set\('transaction_param', String\(res\.id\)\)/);
 assert.match(js,/searchParams\.set\('return_url', location\.origin \+ '\/' \+ lang\(\) \+ '\/#\/bookings\?payment_return=1&booking_id=' \+ res\.id\)/,'Click sends the guest back, in their language');
 // Back from Click: the payment state by booking id, without a session, nothing personal.
 const p2pRoute=load('app/api/bookings/p2p/route.ts',{...cw,'../../../access':{identity:async()=>null},'../../../http':http,'../../../p2p':p2p});
 const st=async id=>(await (await p2pRoute.GET(new Request('https://test/api/bookings/p2p?status=1&id='+id))).json());
 const set=(d,stt='pending')=>db.prepare("UPDATE bookings SET deposit_status=?,status=? WHERE id='b1'").run(d,stt);
 db.exec("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,table_number,guests,phone,status,created_at) VALUES ('0b1b1b1b-0000-4000-8000-000000000001','r1','u','2031-01-01','19:00',2,2,'+998901112233','pending','now')");const bid='0b1b1b1b-0000-4000-8000-000000000001';
 const setB=(d,stt='pending')=>db.prepare('UPDATE bookings SET deposit_status=?,status=? WHERE id=?').run(d,stt,bid);
 setB('p2p_wait');assert.equal((await st(bid)).state,'wait');setB('p2p_review');assert.equal((await st(bid)).state,'review');
 setB('p2p_paid','confirmed');const paid=await st(bid);assert.equal(paid.state,'paid');assert.deepEqual(Object.keys(paid),['state','online'],'nothing personal');
 setB('cancelled','cancelled');assert.equal((await st(bid)).state,'cancelled');
 assert.equal((await p2pRoute.GET(new Request('https://test/api/bookings/p2p?status=1&id=nope'))).status,400);
 assert.equal((await p2pRoute.GET(new Request('https://test/api/bookings/p2p?id='+bid))).status,401,'details still need the session');
 console.log('PASS restaurant pay: Click link (https click.uz, params stripped) + card, owner only; prepayment with restaurant details; Click link in payment info; payee in the owner alert; page adds amount + transaction_param + return_url; payment state on return');
})().catch(e=>{console.error(e);process.exitCode=1});
