const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// "+ Offline zakaz" (app/walkin.ts, /api/table-orders, public/walkin.js): hostess / waiter / manager open a walk-in
// table (Band, online bookings for it refused now), add dishes, close it with Naqd / Karta / O‘tkazma and a changed
// amount; Tezkor summa and "Stolsiz" receipts close at once; the KDS gets only the dishes not cooked yet; only the
// owner sees today's receipts and voids one (admin_audit); the owner's stats and the 23:30 report split by source
// and payment; voided receipts leave the money; no emoji in the UI module.
const deq=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return{bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB,SITE_URL:'https://rf.test'},cf={'cloudflare:workers':{env}},http=load('app/http.ts',cf),noLimit={...http,throttle:async()=>{}};
 const plans=load('app/plans.ts',{...cf,'./http':http}),staffMod=load('app/staff.ts',{...cf,'./http':http,'./plans':plans}),hall=load('app/hall.ts',{...cf,'./http':http});
 const walkin=load('app/walkin.ts',{...cf,'./http':http,'./hall':hall});
 let user=null;const access={identity:async()=>user};
 const api=load('app/api/table-orders/route.ts',{...cf,'../../access':access,'../../http':noLimit,'../../staff':staffMod,'../../hall':hall,'../../walkin':walkin});
 db.prepare("INSERT INTO restaurants(id,name,status,owner_id,plan,paid_until,service_fee_percent) VALUES ('r','Oqsaroy','active','owner','business',?,10)").run(new Date(Date.now()+30*86400000).toISOString());
 db.exec("INSERT INTO restaurant_tables(id,restaurant_id,number,seats,atmosphere) VALUES ('t1','r',1,4,''),('t2','r',2,4,''),('t3','r',3,6,''),('t4','r',4,6,''),('t5','r',5,6,'')");
 db.exec("INSERT INTO menu(id,restaurant_id,name,price,category,available) VALUES ('m1','r','Osh',45000,'Milliy',1),('m2','r','Choy',6000,'Ichimlik',1)");
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('owner','o@x','Ega','now','restaurant_owner'),('h1','h@x','Hostes Dilnoza','now','customer'),('w1','w@x','Ofitsiant Bobur','now','customer'),('m1u','m@x','Menejer','now','customer'),('ch','c@x','Oshpaz','now','customer')");
 db.exec("INSERT INTO restaurant_staff(restaurant_id,user_id,role,created_by,created_at) VALUES ('r','h1','hostess','owner','now'),('r','w1','waiter','owner','now'),('r','m1u','manager','owner','now'),('r','ch','chef','owner','now')");
 const as=(id,name)=>({userId:id,role:id==='owner'?'restaurant_owner':'customer',displayName:name});
 const post=async(who,b)=>{user=who;const res=await api.POST(request('/api/table-orders',{restaurantId:'r',...b}));return {status:res.status,body:await res.json()}};
 const get=async(who,q='')=>{user=who;const res=await api.GET(new Request('https://rf.test/api/table-orders?restaurantId=r'+q));return {status:res.status,body:await res.json()}};
 const H=as('h1','Hostes Dilnoza'),W=as('w1','Ofitsiant Bobur'),M=as('m1u','Menejer'),O=as('owner','Ega'),C=as('ch','Oshpaz');

 // Access: the chef has no cash desk; the hostess does.
 assert.equal((await get(C)).status,403,'chef: no cash desk');
 let g=await get(H);assert.equal(g.status,200);assert.equal(g.body.canVoid,false);assert.equal(g.body.receipts,null,'staff never get receipts / revenue');

 // The owner's switch: off by default, only the owner changes it.
 assert.equal(g.body.walkinOn,false);assert.equal((await post(M,{action:'walkin_switch',enabled:true})).status,403);assert.equal((await post(O,{action:'walkin_switch',enabled:true})).body.walkinOn,true);assert.equal((await get(H)).body.walkinOn,true);
 // Menyudan tanlash → Stolni ochish (hostess): table 1 Band, walk-in source, KDS on, live map occupied.
 let r=await post(H,{action:'walkin_open',table:1,items:[{menuId:'m1',qty:2},{menuId:'m2',qty:2}],servicePercent:10,kds:true,note:'2 kishi'});
 assert.equal(r.status,200,JSON.stringify(r.body));const o1=r.body.order;
 deq([o1.status,o1.source,o1.kds,o1.note,o1.openedBy,o1.subtotal,o1.service,o1.total],['open','walk_in',true,'2 kishi','Hostes Dilnoza',102000,10200,112200]);
 assert.equal(db.prepare("SELECT status FROM table_live_status WHERE restaurant_id='r' AND table_number=1").get().status,'occupied');
 assert.equal((await post(W,{action:'walkin_open',table:1,items:[{menuId:'m2',qty:1}],servicePercent:0})).status,409,'one open bill per table');
 assert.equal((await post(H,{action:'walkin_open',table:0,items:[{menuId:'m2',qty:1}],servicePercent:0})).status,400,'Stolsiz is closed at once');
 assert.equal((await post(H,{action:'walkin_open',table:9,items:[{menuId:'m2',qty:1}],servicePercent:0})).status,404,'unknown table');
 // Prices always from the menu, never from the client.
 r=await post(W,{action:'walkin_open',table:2,items:[{menuId:'m2',qty:1,price:1}],servicePercent:0,kds:false});assert.equal(r.body.order.total,6000);
 assert.equal(await walkin.openOnTables('r',[2,3]),true);assert.equal(await walkin.openOnTables('r',[3]),false);

 // KDS: the hall ticket shows the dishes; ready → later "+ Taom qo‘shish" shows only the new ones.
 const kitchen=load('app/kitchen.ts',{...cf,'./http':http,'./staff':staffMod,'./telegram':{telegram:async()=>true,telegramConfigured:()=>false,html:s=>String(s)},'./courier-dispatch':{startDispatch:async()=>{}}});
 let tk=(await kitchen.tickets('r')).filter(t=>t.kind==='hall');assert.equal(tk.length,1,'table 2 was sent with kds off');
 deq(tk[0].items.map(i=>[i.name,i.qty]),[['Osh',2],['Choy',2]]);assert.equal(tk[0].table,1);
 await kitchen.startTicket('r','hall',o1.id,15,'ch');
 r=await post(W,{action:'save',table:1,items:[{menuId:'m1',qty:3},{menuId:'m2',qty:2}],servicePercent:10,version:o1.version});assert.equal(r.status,200);
 tk=(await kitchen.tickets('r')).filter(t=>t.kind==='hall');deq([tk[0].state,tk[0].items.map(i=>[i.name,i.qty])],['preparing',[['Osh',2],['Choy',2]]],'the batch being cooked');
 await kitchen.readyTicket('r','hall',o1.id,'ch');
 tk=(await kitchen.tickets('r')).filter(t=>t.kind==='hall');deq([tk[0].state,tk[0].items.map(i=>[i.name,i.qty])],['new',[['Osh',1]]],'only the added dish');
 assert.ok(db.prepare("SELECT 1 FROM service_requests WHERE kind='food_ready' AND table_number=1").get(),'waiter called');
 const open1=(await get(W)).body.tables.find(t=>t.number===1).order;

 // Hisobni yopish: O‘tkazma with a changed amount; who closed it; the table is free again.
 r=await post(M,{action:'close',orderId:o1.id,version:open1.version,payment:'transfer',finalTotal:150000});
 assert.equal(r.status,200,JSON.stringify(r.body));
 deq([r.body.order.status,r.body.order.payment,r.body.order.total,r.body.order.closedBy,r.body.order.adjust],['closed','transfer',150000,'Menejer',{from:161700,to:150000}]);
 assert.match(r.body.order.receiptNo,/^Z-\d{6}-0001$/);
 assert.equal(db.prepare("SELECT status FROM table_live_status WHERE restaurant_id='r' AND table_number=1").get().status,'free');
 assert.equal((await post(M,{action:'close',orderId:o1.id,payment:'cash'})).status,409,'closed once');
 assert.equal((await post(O,{action:'cancel',orderId:o1.id})).status,409,'closed receipts cannot be cancelled');
 assert.equal((await post(W,{action:'save',table:1,items:[{menuId:'m2',qty:1}],servicePercent:0,version:open1.version})).status,200,'a new bill on the freed table');

 // Darhol yopish va to‘lov (Stolsiz) and Tezkor summa: closed at once, never Band.
 r=await post(W,{action:'walkin_now',table:0,items:[{menuId:'m1',qty:1}],servicePercent:0,payment:'card',kds:true});
 deq([r.status,r.body.order.status,r.body.order.table,r.body.order.payment,r.body.order.total],[200,'closed',0,'card',45000]);
 tk=(await kitchen.tickets('r')).filter(t=>t.kind==='hall'&&t.id===r.body.order.id);deq([tk.length,tk[0].type],[1,'pickup'],'takeaway still goes to the kitchen');
 r=await post(H,{action:'walkin_now',table:3,manualTotal:'245 000',payment:'cash',note:'Banket avansi'});
 deq([r.status,r.body.order.status,r.body.order.total,r.body.order.manual,r.body.order.items[0].name],[200,'closed',245000,true,'Tezkor summa']);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM table_live_status WHERE table_number=3").get().n,0,'quick sum never marks the table');
 assert.equal((await post(H,{action:'walkin_now',table:0,manualTotal:'500',payment:'cash'})).status,400,'below 1 000');
 assert.equal((await post(H,{action:'walkin_now',table:0,manualTotal:'5000',payment:'bitcoin'})).status,400,'unknown payment');
 assert.equal((await post(H,{action:'walkin_now',table:2,manualTotal:'5000',payment:'cash'})).status,409,'table 2 has an open bill');

 // Owner only: today's receipts and void with a reason.
 g=await get(M,'&receipts=1');assert.equal(g.body.receipts,null,'the manager does not get today’s receipts');
 g=await get(O,'&receipts=1');assert.equal(g.body.canVoid,true);assert.equal(g.body.receipts.length,3);
 const quick=g.body.receipts.find(x=>x.manual);
 assert.equal((await post(M,{action:'void',orderId:quick.id,reason:'Xato kiritildi'})).status,403,'manager cannot void');
 assert.equal((await post(H,{action:'void',orderId:quick.id,reason:'Xato kiritildi'})).status,403,'hostess cannot void');
 assert.equal((await post(O,{action:'void',orderId:quick.id,reason:''})).status,400,'a reason is required');
 r=await post(O,{action:'void',orderId:quick.id,reason:'Xato kiritildi'});deq([r.status,r.body.order.status,r.body.order.voided.reason],[200,'void','Xato kiritildi']);
 const audit=db.prepare("SELECT * FROM admin_audit WHERE action='receipt-void'").get();assert.equal(audit.actor_id,'owner');assert.match(audit.details,/Xato kiritildi/);
 assert.equal((await post(O,{action:'void',orderId:quick.id,reason:'yana'})).status,409,'void once');

 // Money: closed, not voided — by source and payment.
 const from=new Date(Date.now()-86400000).toISOString();const m=await walkin.hallMoney('r',from);
 deq([m.total,m.walkIn,m.walkInCount,m.booking,m.pay],[150000+45000,195000,2,0,{cash:0,card:45000,transfer:150000,online:0}]);
 const rep=load('app/daily-report.ts',{...cf,'./telegram':{telegram:async()=>true,html:s=>String(s)},'./bot-i18n':{chatLang:async()=>'uz'},'./walkin':walkin});
 const s=await rep.dayStats('r');deq([s.revenue,s.bySource.walkIn,s.walkIns,s.byPayment.transfer,s.byPayment.card],[195000,195000,2,150000,45000]);
 // A booking-linked hall bill counts as Bron.
 db.prepare("INSERT INTO table_orders (id,restaurant_id,table_number,booking_id,waiter_id,items,total,status,payment,receipt_no,receipt_key,opened_at,updated_at,closed_at) VALUES ('tb_b','r',3,'bk1','w1','[]',30000,'closed','cash','Z-X','k',?,?,?)").run(new Date().toISOString(),new Date().toISOString(),new Date().toISOString());
 assert.equal((await walkin.hallMoney('r',from)).booking,30000);

 // Booked guest: pre-order 90 000 + hall bill 30 000 − deposit 50 000 = 70 000 to pay; the deposit is not counted twice.
 {const now=new Date().toISOString();const bk=(id,t,items)=>db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,deposit_status,preorder_items,preorder_total) VALUES (?,'r','h1','2030-01-01','18:00','20:00',?,2,'+998900000000','confirmed',?,'paid',?,0)").run(id,t,now,JSON.stringify(items));
 const open=(id,t,sum)=>db.prepare("INSERT INTO table_orders (id,restaurant_id,table_number,booking_id,waiter_id,items,service_percent,subtotal,total,status,receipt_key,opened_at,updated_at) VALUES (?,'r',?,?,'w1',?,0,?,?,'open',?,?,?)").run('tb_'+id,t,id,JSON.stringify([{menuId:'m1',name:'Osh',price:sum,qty:1,comment:''}]),sum,sum,'a'.repeat(36),now,now);
 const dep=(id,a)=>db.prepare("INSERT INTO deposits(id,booking_id,restaurant_id,amount,state,provider,created_at) VALUES (?,?,'r',?,'paid','click',?)").run('d'+id,id,a,now);
 db.exec("UPDATE restaurants SET service_fee_percent=0 WHERE id='r'");
 bk('bkA',5,[{id:'m1',name:'Osh',price:45000,quantity:2}]);dep('bkA',50000);open('bkA',5,30000);
 bk('bkB',4,[]);dep('bkB',100000);open('bkB',4,60000);
 const before=await walkin.hallMoney('r',from);
 const o=(await get(W)).body.tables.find(t=>t.number===5).order;deq([o.settle.preorder,o.settle.prepaid,o.settle.due],[90000,50000,70000]);
 r=await post(W,{action:'close',orderId:'tb_bkA',payment:'cash'});deq([r.status,r.body.order.total,r.body.order.settle.received,r.body.order.adjust],[200,30000,70000,null]);
 r=await post(W,{action:'close',orderId:'tb_bkB',payment:'card'});deq([r.status,r.body.order.settle.due,r.body.order.settle.received],[200,0,0],'the deposit covers the bill: nothing to take');
 const after=await walkin.hallMoney('r',from);deq([after.collected-before.collected,after.pay.cash-before.pay.cash,after.pay.card-before.pay.card],[70000,70000,0]);
 bk('bkC',5,[]);dep('bkC',50000);open('bkC',5,80000);r=await post(W,{action:'close',orderId:'tb_bkC',payment:'cash',received:25000});deq([r.body.order.settle.due,r.body.order.settle.received,r.body.order.total,r.body.order.adjust],[30000,25000,75000,{from:80000,to:75000}]);}

 // The UI module: three languages, no emoji, no secrets.
 const ui=fs.readFileSync('public/walkin.js','utf8');
 for(const k of ['+ Offline zakaz','+ Офлайн заказ','+ Walk-in Order','Menyudan tanlash','Tezkor summa','Stolsiz / Olib ketish','Oshxonaga yuborish (KDS)','Stolni ochish','Darhol yopish va to‘lov','Jami summa (so‘m)','Naqd','Karta','O‘tkazma','Izoh','Kassaga saqlash','Ochiq stollar','+ Taom qo‘shish','Hisobni yopish'])assert.ok(ui.includes(k),k);
 assert.doesNotMatch(ui,/\p{Extended_Pictographic}/u);
 assert.match(fs.readFileSync('app/site-html.ts','utf8'),/rf-lazy\\" href=\\"\/walkin\.js\?v=\d+/);
 console.log('PASS walk-in cashier: hostess/waiter/manager open, add and close walk-in bills (Naqd / Karta / O‘tkazma, changed amount recorded), Stolsiz and Tezkor summa closed at once, KDS sends only new dishes, open bills block tables, owner-only receipts and void with audit, revenue by source and payment');
})().catch(e=>{console.error(e);process.exit(1)});
