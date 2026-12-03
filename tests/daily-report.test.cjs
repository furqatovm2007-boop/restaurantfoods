const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Kunlik hisobot (app/daily-report.ts): today's (Tashkent) bookings by status, guests who came, booking
// pre-orders + orders, the most ordered dish; sent once a day at 23:30 to the owner's own Telegram, skipped when
// switched off, for demo restaurants and owners without Telegram; the test button reports the real delivery.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 const sent=[];let ok=true;const tg={telegram:async(m,p)=>{sent.push(p);return ok?{message_id:1}:null},html:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;')};
 const rep=load('app/daily-report.ts',{...cw,'./telegram':tg,'./bot-i18n':{chatLang:async c=>c==='902'?'ru':'uz'}});
 const NOW=Date.parse('2030-03-10T23:30:00+05:00'),day='2030-03-10';
 for(const [id,chat] of [['own','901'],['own2','902'],['own3',null]])db.prepare('INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id) VALUES (?,?,?,?,?,?)').run(id,id+'@x',id,'now','restaurant_owner',chat);
 db.exec("INSERT INTO restaurants(id,name,owner_id,status) VALUES ('r1','Oqsaroy','own','active'),('r2','Ikkinchi','own2','active'),('r3','NoTg','own3','active'),('rf-demo-z','Demo','own','active'),('r4','Off','own','active')");
 const b=(id,status,guests,items,total,checked=null,date=day,table=1)=>db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,preorder_items,preorder_total,checked_in_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,'r1','u',date,'19:00','21:00',table,guests,'+998',status,'now',JSON.stringify(items),total,checked);
 b('b1','completed',4,[{id:'m1',name:'Osh',price:45000,quantity:2},{id:'decor:d',name:'Sharlar',price:100000,quantity:1}],190000,null,day,1);
 b('b2','confirmed',2,[{id:'m2',name:'Somsa',price:12000,quantity:3}],36000,'2030-03-10T14:00:00Z',day,2);
 b('b3','cancelled',6,[{id:'m1',name:'Osh',price:45000,quantity:5}],225000,null,day,3);
 b('b4','no_show',2,[],0,null,day,4);b('b5','pending',3,[],0,null,day,5);
 b('y1','completed',9,[{id:'m9',name:'Kecha',price:1,quantity:50}],50,null,'2030-03-09',6);
 db.prepare("INSERT INTO orders(id,restaurant_id,user_id,items,total,phone,status,created_at,fulfillment) VALUES ('o1','r1','u',?,?,'+998','completed',?,'delivery'),('o2','r1','u',?,?,'+998','cancelled',?,'delivery'),('o3','r1','u',?,?,'+998','pending',?,'delivery')").run(JSON.stringify([{id:'m1',name:'Osh',price:45000,quantity:1},{id:'discount:promo',name:'Promo',price:-5000,quantity:1}]),50000,'2030-03-10T08:00:00Z',JSON.stringify([{id:'m1',name:'Osh',price:45000,quantity:9}]),405000,'2030-03-10T09:00:00Z',JSON.stringify([{id:'m3',name:'Choy',price:5000,quantity:1}]),5000,'2030-03-09T18:00:00Z');
 const s=await rep.dayStats('r1',NOW);
 assert.deepEqual(JSON.parse(JSON.stringify(s)),{date:day,total:5,confirmed:1,completed:1,cancelled:1,noShow:1,pending:1,guests:6,revenue:190000+36000+50000,orders:1,top:{name:'Osh',quantity:3},bySource:{booking:226000,delivery:50000,walkIn:0},walkIns:0,byPayment:{cash:0,card:0,transfer:0,online:0}},'today only (Tashkent; o3 was 23:00 the day before), cancelled / no-show bookings and cancelled orders not counted as money, decorations and discounts not dishes');
 // The 23:30 run: r1 (on, Telegram) and r2 (Russian) get it; r3 (no Telegram), the demo and r4 (off) do not; once a day.
 await rep.setReportEnabled('r4',false,'own');assert.equal(await rep.reportEnabled('r4'),false);assert.equal(await rep.reportEnabled('r1'),true,'on by default');
 let r=await rep.runDailyReports(NOW);assert.equal(r.sent,2);assert.deepEqual(sent.map(x=>x.chat_id).sort(),['901','902']);
 const uz=sent.find(x=>x.chat_id==='901').text;assert.match(uz,/^<b>Kunlik hisobot — Oqsaroy<\/b> \(2030-03-10\)/);assert.match(uz,/• Bronlar: 5 ta \(1 keldi, 1 tasdiqlangan, 1 bekor, 1 kelmadi\)/);assert.match(uz,/• Mehmonlar: 6 kishi/);assert.match(uz,/• Buyurtmalar summasi: 276 000 so‘m \(1 ta buyurtma\)/);assert.match(uz,/• Eng ko‘p buyurtma: Osh × 3/);
 assert.match(sent.find(x=>x.chat_id==='902').text,/<b>Отчёт за день — Икк|<b>Отчёт за день — Ikkinchi/);
 sent.length=0;r=await rep.runDailyReports(NOW);assert.equal(r.sent,0,'once a day');
 // Test button: owner only, real delivery.
 let user=null;const staff={restaurantAccess:async(rid,u)=>{if(!u)throw new http.ApiError(401,'x');const row=db.prepare('SELECT * FROM restaurants WHERE id=?').get(rid);if(!row||row.owner_id!==u.userId)throw new http.ApiError(403,'Restoranga ruxsat yo‘q.');return {r:row,level:'owner'}}};
 const route=load('app/api/daily-report/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':http,'../../staff':staff,'../../daily-report':rep});
 const call=async(who,b)=>{user=who;const res=await route.POST(request('/api/daily-report',b));return {status:res.status,body:await res.json()}};
 assert.equal((await call({userId:'own2',role:'restaurant_owner'},{restaurantId:'r1',action:'test'})).status,403,'another owner');
 sent.length=0;let t=await call({userId:'own',role:'restaurant_owner'},{restaurantId:'r1',action:'test'});assert.deepEqual([t.status,t.body.delivered],[200,true]);assert.equal(sent.length,1);
 ok=false;t=await call({userId:'own',role:'restaurant_owner'},{restaurantId:'r1',action:'test'});assert.deepEqual([t.status,t.body.error],[502,'DELIVERY_FAILED'],'never a silent ok');ok=true;
 t=await call({userId:'own3',role:'restaurant_owner'},{restaurantId:'r3',action:'test'});assert.deepEqual([t.status,t.body.error],[409,'TELEGRAM_NOT_LINKED']);
 t=await call({userId:'own',role:'restaurant_owner'},{restaurantId:'r1',action:'toggle',enabled:false});assert.equal(t.body.enabled,false);assert.equal(await rep.reportEnabled('r1'),false);
 user={userId:'own',role:'restaurant_owner'};const g=await (await route.GET(new Request('https://x/api/daily-report?restaurantId=r1'))).json();assert.deepEqual([g.enabled,g.linked],[false,true]);
 // Cron: "30 18 * * *" (23:30 Tashkent) runs only the report; the 5-minute jobs stay on their own cron.
 const vite=fs.readFileSync('vite.config.ts','utf8');assert.match(vite,/crons: \["\*\/5 \* \* \* \*", "30 18 \* \* \*"\]/);
 const worker=fs.readFileSync('build/sites-worker.ts','utf8');assert.match(worker,/if \(controller\?\.cron === REPORT_CRON\) \{[^}]*runDailyReports\(\)[^]*?return;\s*\}\s*ctx\.waitUntil\(runCallAi\(\)/);assert.equal(rep.REPORT_CRON,'30 18 * * *');
 console.log('PASS daily report: Tashkent-day stats (statuses, guests who came, pre-orders + orders, top dish), 23:30 run once a day to owners with Telegram (uz / ru), off / demo / no-Telegram skipped, test button with real delivery, cron dispatch');
})().catch(e=>{console.error(e);process.exitCode=1});
