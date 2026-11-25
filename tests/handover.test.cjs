const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// 🔐 Delivery handover PIN (app/handover.ts): made with every delivery order (not table orders); only the order's
// client (once picked up) and the admin ever see it — never the courier or the restaurant; pickup sends it to the
// client's Telegram; "Yetkazib berildi" needs it (wrong → tries left, 5 wrong → 30 s pause); success records the
// time and tells the client and the restaurant; the admin override is admin-only, needs a reason and is audited.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{for(const s of l)await s.run()}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 const sent=[];const tg={telegram:async(m,p)=>(sent.push(p),{message_id:1}),telegramConfigured:()=>true,restaurantChats:async()=>['rest-chat'],html:s=>String(s),site:()=>'https://x'};
 const ho=load('app/handover.ts',{...cw,'./http':http,'./telegram':tg,'./bot-i18n':{chatLang:async()=>'ru'}});
 let user=null;const audits=[];
 const earn={earnings:async()=>({}),markDelivered:async(id)=>db.prepare("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES (?,?,?,?)").run('cdone:'+id,'{}','now','t')};
 const delivery=load('app/api/delivery/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':http,'../../geo':load('app/geo.ts',{'./http':http}),'../../courier-dispatch':{courierOnline:async()=>false,setCourierShift:async()=>{},courierPing:async()=>true,startDispatch:async()=>{},STALE_MIN:45},'../../courier-earnings':earn,'../../handover':ho,'../../account-admin':{audit:(a,t,act,d)=>({run:async()=>audits.push([a,t,act,d])})}});
 const orders=load('app/api/orders/quick/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http,'../../../phone-codes':load('app/phone-codes.ts',{'./http':http}),'../../../geo':load('app/geo.ts',{'./http':http}),'../../../guest-policy':{banned:async()=>false,guestKeys:()=>[],BAN_MESSAGE:'ban'},'../../../telegram':{...tg,prettyPhone:s=>s},'../../../mvp':{SIMPLE_MVP_MODE:true},'../../../telegram-login':{issueSession:async()=>{}},'../../../handover':ho});
 const ordersList=load('app/api/orders/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':http,'../../geo':load('app/geo.ts',{'./http':http}),'../../handover':ho});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const v={id:'r1',name:'Oqsaroy',owner_id:'own',status:'active',delivery_enabled:1,delivery_fee:10000};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?'2026-01-01':c==='tables'||c==='floors'?1:'x';
 db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v));
 db.prepare("INSERT INTO menu (id,restaurant_id,name,price,available) VALUES ('m1','r1','Osh',50000,1)").run();
 db.prepare("INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id) VALUES ('cli','c@x','Aziz','now','customer','555')").run();
 db.prepare("INSERT INTO accounts(id,email,name,created_at,role,courier_approved,status) VALUES ('cr','r@x','Kuryer','now','courier',1,'active')").run();
 const CLI={userId:'cli',role:'customer'},CR={userId:'cr',role:'courier',courierApproved:true},OWN={userId:'own',role:'restaurant_owner'},ADM={userId:'adm',role:'admin'};
 // Creation: a delivery order gets a 4-digit PIN; a table order does not.
 user=CLI;let r=await orders.POST(request('/api/orders/quick',{restaurantId:'r1',name:'Aziz',phone:'+998901234567',address:'Registon 5',items:[{id:'m1',quantity:1}]}));assert.equal(r.status,201);const id=(await r.json()).id;
 const pin=db.prepare('SELECT value FROM app_settings WHERE key=?').get('hpin:'+id).value;assert.match(pin,/^[1-9]\d{3}$/,'1000–9999');
 r=await orders.POST(request('/api/orders/quick',{restaurantId:'r1',name:'Aziz',phone:'+998901234568',table:3,items:[{id:'m1',quantity:1}]}));const tid=(await r.json()).id;assert.equal(db.prepare('SELECT 1 FROM app_settings WHERE key=?').get('hpin:'+tid),undefined,'no PIN for table orders');
 for(let i=0;i<200;i++){const p=Number(ho.newPin());assert.ok(p>=1000&&p<=9999)}
 db.prepare("UPDATE orders SET status='confirmed',courier_id='cr',delivery_status='assigned' WHERE id=?").run(id);
 const view=async(u)=>{user=u;const x=await delivery.GET(new Request('https://t/api/delivery?id='+id));return {status:x.status,body:await x.json()}};
 assert.equal((await view(CLI)).body.order.handover_pin,undefined,'client: not before pickup');
 // Pickup: the client's Telegram gets the PIN (spaced), the courier never sees it.
 user=CR;sent.length=0;assert.equal((await delivery.POST(request('/api/delivery',{action:'pickup',id}))).status,200);
 const tgMsg=sent.find(p=>p.chat_id==='555');assert.ok(tgMsg.text.includes(pin.split('').join(' ')),'PIN in the client Telegram');assert.match(tgMsg.text,/Код передачи/,'in the client’s language');
 assert.equal((await view(CR)).body.order.handover_pin,undefined,'never to the courier');
 assert.equal((await view(OWN)).body.order.handover_pin,undefined,'never to the restaurant');
 assert.equal((await view(CLI)).body.order.handover_pin,pin,'the client sees it on the way');
 assert.equal((await view(ADM)).body.order.handover_pin,pin,'the admin (support) sees it');
 user=CLI;const list=await (await ordersList.GET()).json();assert.equal(list.find(o=>o.id===id).handover_pin,pin,'"Mening buyurtmalarim" too');
 // Wrong PINs: tries left, then a 30-second pause (even the right PIN waits).
 const done=async(p)=>{user=CR;const x=await delivery.POST(request('/api/delivery',{action:'complete',id,pin:p}));return {status:x.status,body:await x.json()}};
 const wrong=pin==='1234'?'4321':'1234';
 r=await done();assert.deepEqual([r.status,r.body.error],[400,'PIN_WRONG:4']);
 for(const left of [3,2,1]){r=await done(wrong);assert.equal(r.body.error,'PIN_WRONG:'+left)}
 r=await done(wrong);assert.deepEqual([r.status,r.body.error],[429,'PIN_COOLDOWN:30'],'5th wrong → pause');
 r=await done(pin);assert.equal(r.status,429,'paused: even the right PIN waits');
 db.prepare("UPDATE app_settings SET value=? WHERE key=?").run(JSON.stringify({n:0,until:Date.now()-1}),'hpinfail:'+id);
 sent.length=0;r=await done(pin);assert.deepEqual([r.status,r.body.ok],[200,true],'right PIN after the pause');
 assert.deepEqual({...db.prepare('SELECT status,delivery_status FROM orders WHERE id=?').get(id)},{status:'completed',delivery_status:'delivered'});
 assert.ok(db.prepare('SELECT 1 FROM app_settings WHERE key=?').get('cdone:'+id),'delivered_at recorded (earnings)');
 assert.ok(sent.some(p=>p.chat_id==='555'&&/заказ передан/.test(p.text)),'client told');assert.ok(sent.some(p=>p.chat_id==='rest-chat'&&/kodi bilan tasdiqlandi/.test(p.text)),'restaurant told');
 // Admin override: admin only, with a reason, audited.
 r=await orders.POST((user=CLI,request('/api/orders/quick',{restaurantId:'r1',name:'Aziz',phone:'+998901234569',address:'Registon 6',items:[{id:'m1',quantity:1}]})));const id2=(await r.json()).id;
 db.prepare("UPDATE orders SET status='confirmed',courier_id='cr',delivery_status='picked_up' WHERE id=?").run(id2);
 const over=async(u,b)=>{user=u;const x=await delivery.POST(request('/api/delivery',{action:'admin_deliver',id:id2,...b}));return {status:x.status,body:await x.json()}};
 assert.equal((await over(CR,{reason:'telefon o‘chgan'})).status,403,'courier cannot override');
 assert.equal((await over(OWN,{reason:'telefon o‘chgan'})).status,403,'restaurant cannot override');
 assert.equal((await over(ADM,{})).status,400,'reason required');
 r=await over(ADM,{reason:'Mijoz telefoni o‘chgan, qo‘ng‘iroq bilan tasdiqlandi'});assert.deepEqual([r.status,r.body.override],[200,true]);
 assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id2).status,'completed');assert.deepEqual(audits.map(a=>[a[0],a[1],a[2]]),[['adm',id2,'handover-override']]);
 console.log('PASS handover PIN: 4 digits with every delivery order (not table), client / admin only (never courier or restaurant), pickup Telegram with the PIN, wrong → tries left, 5 wrong → 30 s pause, right → delivered + time + client & restaurant told, admin override audited');
})().catch(e=>{console.error(e);process.exitCode=1});
