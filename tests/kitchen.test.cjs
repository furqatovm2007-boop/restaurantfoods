const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// 👨‍🍳 Oshxona ekrani (app/kitchen.ts, /api/kitchen): the chef level opens only the kitchen (not bookings / money);
// tickets = live online orders (not handed to the courier) + today's pre-orders from 90 min before; start (15/20/30)
// confirms a pending order (delivery → couriers) and stores the estimate; ready tells the courier (delivery) or calls
// the waiter (table / pre-order: "food_ready" request); ready tickets leave the screen; the stop-list toggles stock.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{for(const s of l)await s.run()}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 const plans=load('app/plans.ts',{...cw,'./http':http}),staff=load('app/staff.ts',{...cw,'./http':http,'./plans':plans});
 const sent=[],dispatched=[];
 const kitchen=load('app/kitchen.ts',{...cw,'./http':http,'./staff':staff,'./telegram':{telegram:async(m,p)=>(sent.push(p),true),telegramConfigured:()=>true,html:s=>String(s)},'./courier-dispatch':{startDispatch:async(id)=>dispatched.push(id)}});
 let user=null;const route=load('app/api/kitchen/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':http,'../../kitchen':kitchen});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const v={id:'r1',name:'Oqsaroy',owner_id:'own',status:'active',plan:'premium',paid_until:new Date(Date.now()+30*864e5).toISOString()};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?'2026-01-01':c==='tables'||c==='floors'?1:'x';
 db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v));
 for(const [u,role] of [['chef1','chef'],['host1','hostess'],['wait1','waiter']])db.prepare("INSERT INTO restaurant_staff(restaurant_id,user_id,role,created_by,created_at) VALUES ('r1',?,?,'own','now')").run(u,role);
 db.prepare("INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id) VALUES ('cr','c@x','Kuryer','now','courier','777')").run();
 db.prepare("INSERT INTO menu (id,restaurant_id,name,price,available,category) VALUES ('m1','r1','Osh',50000,1,'Issiq taomlar')").run();
 const CHEF={userId:'chef1',role:'customer'},HOST={userId:'host1',role:'customer'},WAIT={userId:'wait1',role:'customer'},OWN={userId:'own',role:'restaurant_owner'};
 // The chef reaches the kitchen and nothing above it; the hostess has no kitchen screen.
 assert.equal((await staff.restaurantAccess('r1',CHEF,'chef')).level,'chef');
 await assert.rejects(staff.restaurantAccess('r1',CHEF,'hostess'),/ruxsat/i,'chef: no bookings / guests');
 await assert.rejects(staff.restaurantAccess('r1',CHEF,'waiter'),/ruxsat/i,'chef: no orders / money screens');
 const get=async(u)=>{user=u;const r=await route.GET(new Request('https://t/api/kitchen?restaurantId=r1'));return {status:r.status,body:await r.json()}};
 assert.equal((await get(HOST)).status,403,'hostess: no kitchen');assert.equal((await get({userId:'x',role:'customer'})).status,403);
 // Tickets.
 const now=Date.now(),iso=m=>new Date(now-m*60000).toISOString();
 const ord=(id,f,st,ds,items,mAgo,addr='')=>db.prepare("INSERT INTO orders(id,restaurant_id,user_id,items,total,phone,status,created_at,fulfillment,delivery_address,delivery_status,courier_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").run(id,'r1','c',JSON.stringify(items),100000,'+998900000000',st,iso(mAgo),f,addr,ds,f==='delivery'?'cr':null);
 ord('d1','delivery','pending','unassigned',[{id:'m1',name:'Osh',price:50000,quantity:2,note:'Piyozsiz'},{id:'discount:platform',name:'Promo',price:-5000,quantity:1}],4);
 ord('t1','table','confirmed','unassigned',[{id:'m1',name:'Shashlik',price:20000,quantity:3}],18,'Stol #5');
 ord('gone','delivery','confirmed','picked_up',[{id:'m1',name:'Osh',price:1,quantity:1}],30);
 const local=new Date(now+5*3600000).toISOString(),today=local.slice(0,10),hm=m=>{const t=new Date(now+5*3600000+m*60000).toISOString();return t.slice(11,16)};
 const bk=(id,slot,table)=>db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,preorder_items) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").run(id,'r1','c',today,slot,'23:59',table,4,'+998900000000','confirmed','now',JSON.stringify([{id:'m1',name:'Achichuk',quantity:1}]));
 if(Number(local.slice(11,13))<22){bk('b1',hm(60),7);if(Number(local.slice(11,13))<20)bk('b2',hm(180),8)}// +3 h must not wrap past midnight
 let r=await get(CHEF);assert.equal(r.status,200);let T=r.body.tickets;
 const d1=T.find(t=>t.id==='d1');assert.deepEqual([d1.type,d1.state,d1.pending,d1.items.map(i=>i.qty+'× '+i.name).join(','),d1.items[0].note],['delivery','new',true,'2× Osh','Piyozsiz'],'discount line hidden, note kept');
 assert.equal(T.find(t=>t.id==='t1').table,5);assert.ok(!T.some(t=>t.id==='gone'),'already with the courier');
 if(Number(local.slice(11,13))<22){assert.ok(T.some(t=>t.id==='b1'&&t.type==='preorder'),'pre-order within 90 min');assert.ok(!T.some(t=>t.id==='b2'),'pre-order 3 h away waits')}
 assert.equal(r.body.menu[0].name,'Osh');
 // Start: a pending delivery order is confirmed (→ couriers), the estimate stored.
 const post=async(u,b)=>{user=u;const x=await route.POST(request('/api/kitchen',{restaurantId:'r1',...b}));return {status:x.status,body:await x.json()}};
 assert.equal((await post(HOST,{action:'start',kind:'order',id:'d1',minutes:20})).status,403);
 assert.equal((await post(CHEF,{action:'start',kind:'order',id:'d1',minutes:2})).status,400,'5–120 min');
 assert.equal((await post(CHEF,{action:'start',kind:'order',id:'d1',minutes:20})).status,200);
 assert.equal(db.prepare("SELECT status FROM orders WHERE id='d1'").get().status,'confirmed');assert.deepEqual(dispatched,['d1'],'delivery offered to couriers');
 const k=(await kitchen.kitchenOf(['d1'])).d1;assert.deepEqual([k.state,k.eta],['preparing',20]);
 T=(await get(CHEF)).body.tickets;assert.equal(T.find(t=>t.id==='d1').state,'preparing');
 // Ready: delivery → the courier hears it; the ticket leaves the screen.
 sent.length=0;r=await post(CHEF,{action:'ready',kind:'order',id:'d1'});assert.deepEqual([r.status,r.body.notified],[200,'courier']);
 assert.equal(sent[0].chat_id,'777');assert.match(sent[0].text,/Olib ketishga tayyor/);
 assert.ok(!(await get(CHEF)).body.tickets.some(t=>t.id==='d1'),'ready → off the screen');
 // Table order: the waiter is called ("food_ready").
 await post(WAIT,{action:'start',kind:'order',id:'t1',minutes:15});r=await post(WAIT,{action:'ready',kind:'order',id:'t1'});assert.equal(r.body.notified,'waiter');
 assert.deepEqual({...db.prepare("SELECT table_number,kind FROM service_requests WHERE booking_id='t1'").get()},{table_number:5,kind:'food_ready'});
 // 🍽 The waiter's Zakazlar card: "Tayyor — Stol #5" with the dishes (feed), then "Olib chiqildi ✓" (served).
 const feed=load('app/api/manage/feed/route.ts',{...cw,'../../../access':{identity:async()=>WAIT},'../../../http':http,'../../../banquets':{banquetsOf:async()=>[]}});
 const fr=(await (await feed.GET(new Request('https://t/api/manage/feed'))).json()).requests.find(q=>q.kind==='food_ready'&&q.table_number===5);
 assert.deepEqual(JSON.parse(JSON.stringify(fr.items)),[{name:'Shashlik',qty:3,note:''}],'dishes on the ready card');
 const grow=fs.readFileSync('app/api/manage/growth/route.ts','utf8');assert.match(grow,/json_set\(value,'\$\.state','served'/,'served is stored on the kitchen ticket');
 db.prepare("UPDATE app_settings SET value=json_set(value,'$.state','served') WHERE key='kds:t1'").run();assert.ok(!(await get(CHEF)).body.tickets.some(t=>t.id==='t1'),'served stays off the screen');
 // Pre-order: prep_status follows (the guest's tracker shows it).
 if(Number(local.slice(11,13))<22){await post(CHEF,{action:'start',kind:'booking',id:'b1',minutes:30});assert.equal(db.prepare("SELECT prep_status FROM bookings WHERE id='b1'").get().prep_status,'preparing');await post(CHEF,{action:'ready',kind:'booking',id:'b1'});assert.equal(db.prepare("SELECT prep_status FROM bookings WHERE id='b1'").get().prep_status,'ready')}
 // Stop-list from the kitchen.
 assert.equal((await post(WAIT,{action:'stock',id:'m1',available:false})).status,403,'the waiter opens the screen but not the stop-list');
 assert.equal((await post(CHEF,{action:'stock',id:'m1',available:false})).status,200);assert.equal(db.prepare("SELECT available FROM menu WHERE id='m1'").get().available,0);
 assert.equal((await get(OWN)).status,200,'the owner opens the kitchen screen too');
 console.log('PASS kitchen: chef sees only the kitchen, tickets (live orders + near pre-orders, discounts hidden, notes kept), start confirms + dispatches + estimate, ready → courier Telegram / waiter call, ready leaves the screen, stop-list');
})().catch(e=>{console.error(e);process.exitCode=1});
