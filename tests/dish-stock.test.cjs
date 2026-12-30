const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// "Sotuv va qoldiq" (app/dish-stock.ts, /api/manage/products): the number of portions entered for a dish, what is
// left after bookings, orders and hall bills, sold-out dishes to the stop-list and back, and the sold figures.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return{bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const cf={'cloudflare:workers':{env:{DB}}},http=load('app/http.ts',cf),noLimit={...http,throttle:async()=>{}},stock=load('app/dish-stock.ts',{...cf,'./http':http});
 const hall=load('app/hall.ts',{...cf,'./http':http}),walkin=load('app/walkin.ts',{...cf,'./http':http,'./hall':hall}),staff=load('app/staff.ts',{...cf,'./http':http,'./plans':load('app/plans.ts',{...cf,'./http':http})});
 let user=null;const api=load('app/api/manage/products/route.ts',{...cf,'../../../access':{identity:async()=>user},'../../../http':noLimit,'../../../staff':staff});
 db.prepare("INSERT INTO restaurants(id,name,status,owner_id,plan,paid_until) VALUES ('r','R','active','own','business',?)").run(new Date(Date.now()+30*86400000).toISOString());
 db.exec("INSERT INTO restaurant_tables(id,restaurant_id,number,seats,atmosphere) VALUES ('t1','r',1,4,''),('t2','r',2,4,'')");
 db.exec("INSERT INTO menu(id,restaurant_id,name,price,category,available) VALUES ('osh','r','Osh',45000,'',1),('choy','r','Choy',6000,'',1),('non','r','Non',4000,'',0),('x','r2','Boshqa',1,'',1)");
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('own','o@x','O','now','restaurant_owner'),('mgr','m@x','M','now','customer'),('wtr','w@x','W','now','customer')");
 db.exec("INSERT INTO restaurant_staff(restaurant_id,user_id,role,created_by,created_at) VALUES ('r','mgr','manager','own','now'),('r','wtr','waiter','own','now')");
 const get=async(who,q='')=>{user=who&&{userId:who,role:who==='own'?'restaurant_owner':'customer'};const r=await api.GET(new Request('https://x.test/api/manage/products?restaurantId=r'+q));return {status:r.status,body:await r.json()}};
 const set=async(who,id,qty)=>{user={userId:who,role:who==='own'?'restaurant_owner':'customer'};const r=await api.POST(request('/api/manage/products',{restaurantId:'r',id,qty}));return {status:r.status,body:await r.json()}};
 const av=id=>db.prepare('SELECT available FROM menu WHERE id=?').get(id).available,left=async id=>(await stock.stockLeft('r'))[id];
 const W={id:'wtr',name:'W'},tick=()=>new Promise(r=>setTimeout(r,3)),now=()=>new Date().toISOString(),today=new Date(Date.now()+5*3600000).toISOString().slice(0,10);
 const order=(id,items,status='confirmed')=>db.prepare("INSERT INTO orders(id,restaurant_id,user_id,items,total,phone,status,created_at) VALUES (?,'r','c',?,1,'1',?,?)").run(id,JSON.stringify(items),status,now());
 const booking=(id,items)=>db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,table_number,guests,phone,status,created_at,preorder_items) VALUES (?,'r','c',?,'19:00',1,2,'1','confirmed',?,?)").run(id,today,now(),JSON.stringify(items));

 assert.equal((await get(null)).status,401);assert.equal((await get('wtr')).status,403,'not the waiter');assert.equal((await set('wtr','osh',5)).status,403);
 assert.equal((await set('own','x',5)).status,404,'another restaurant’s dish');assert.equal((await set('own','osh',-1)).status,400);
 assert.equal((await get('mgr')).body.dishes.find(d=>d.id==='osh').left,null,'not counted until a number is entered');

 // A bill already open when the number is entered: its portions were served before the count.
 await hall.saveOrder('r',1,W,[{menuId:'osh',qty:3}],0);await tick();
 let r=await set('mgr','osh',10);assert.equal(r.status,200);assert.equal(r.body.left,10);await tick();
 booking('b1',[{id:'osh',name:'Osh',price:45000,quantity:2},{id:'decor:1',name:'Shar',price:9000,quantity:1}]);order('o1',[{id:'osh',name:'Osh',price:45000,quantity:1}]);assert.equal(await left('osh'),7);
 await hall.saveOrder('r',1,W,[{menuId:'osh',qty:5}],0);assert.equal(await left('osh'),5,'only the two added portions count');
 const refuse=(p,re)=>assert.rejects(p,e=>e.status===409&&re.test(e.message));
 await refuse(walkin.closeNow('r',{table:0,staff:W,items:[{menuId:'osh',qty:6}],percent:0,payment:'cash',note:'',kds:true}),/faqat 5 ta qoldi/);
 await refuse(stock.requireStock('r',[{id:'osh',name:'Osh',quantity:6}]),/faqat 5 ta/);
 await walkin.closeNow('r',{table:0,staff:W,items:[{menuId:'osh',qty:5}],percent:0,payment:'cash',note:'',kds:true});
 assert.equal(await left('osh'),0);assert.equal(av('osh'),0,'sold out: on the stop-list by itself');
 await refuse(stock.requireStock('r',[{id:'osh',name:'Osh',quantity:1}]),/tugadi/);
 // The open bill keeps its sold-out dish: tea can be added, more osh cannot.
 await hall.saveOrder('r',1,W,[{menuId:'osh',qty:5},{menuId:'choy',qty:2}],0);await refuse(hall.saveOrder('r',1,W,[{menuId:'osh',qty:6}],0),/tugagan/);
 // A cancelled order gives its portion back (cron).
 db.exec("UPDATE orders SET status='cancelled' WHERE id='o1'");await stock.syncAllStock();assert.equal(await left('osh'),1);assert.equal(av('osh'),1,'back on sale');
 // Switched off by a person: a count never switches it on.
 await set('own','non',5);assert.equal(av('non'),0);await stock.syncAllStock();assert.equal(av('non'),0);
 // A person puts a sold-out dish back on sale: the old number is dropped.
 await set('own','choy',0);assert.equal(av('choy'),0);db.exec("UPDATE menu SET available=1 WHERE id='choy'");await stock.forgetSoldOut('r','choy');await stock.syncAllStock();assert.equal(av('choy'),1);assert.equal(await left('choy'),undefined);
 // A new number puts the dish back; null stops counting.
 await set('own','osh',0);assert.equal(av('osh'),0);r=await set('own','osh',20);assert.equal(r.body.left,20);assert.equal(r.body.available,true);
 r=await set('own','osh',null);assert.equal(r.body.left,null);

 // Sold today: booking 2 + closed bill 5; the open bill joins when closed; the cancelled order and decorations do not.
 db.prepare("INSERT INTO pos_products(id,restaurant_id,barcode,name,price,stock,created_at,updated_at) VALUES ('p1','r','1','Cola',9000,4,'n','n')").run();
 db.prepare("INSERT INTO pos_sales(id,restaurant_id,cashier_id,items,total,method,status,receipt_no,receipt_key,created_at,paid_at) VALUES ('pos_1','r','own',?,18000,'cash','paid','1','k',?,?)").run(JSON.stringify([{productId:'p1',name:'Cola',price:9000,qty:2}]),now(),now());
 let g=(await get('own','&period=today')).body,osh=g.dishes.find(d=>d.id==='osh');assert.deepEqual([osh.sold,osh.revenue],[7,315000]);assert.ok(!g.dishes.some(d=>d.id.startsWith('decor')));
 assert.deepEqual([g.goods[0].name,g.goods[0].sold,g.goods[0].left],['Cola',2,4]);
 await hall.closeOrder(await hall.orderById(db.prepare("SELECT id FROM table_orders WHERE status='open'").get().id),'cash',null);g=(await get('own')).body;assert.equal(g.dishes.find(d=>d.id==='osh').sold,12);assert.equal(g.dishes.find(d=>d.id==='choy').sold,2);
 const ui=fs.readFileSync('public/dish-sales.js','utf8');assert.ok(!/\p{Extended_Pictographic}/u.test(ui));
 console.log('PASS dish stock: entered number minus bookings, orders and hall bills; oversell refused; sold out to the stop-list and back; sold figures per dish and shop goods');
})().catch(e=>{console.error(e);process.exitCode=1});
