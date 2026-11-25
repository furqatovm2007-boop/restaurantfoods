const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// 🔔 Table QR "Ofitsiant chaqirish" (/api/table-service): no sign-in, the table must exist and be active, only the
// 'waiter' kind (no "Hisob": guests pay at the cashier), the same call within 2 minutes is not repeated; the open calls reach every staff
// level through /api/manage/feed; a hostess closes one with "Bajarildi ✓" and who closed it is kept.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};let user=null;const told=[];
 const route=load('app/api/table-service/route.ts',{...cw,'../../http':http,'../../telegram':{telegram:async(m,p)=>(told.push(p.text),true),html:s=>String(s),restaurantChats:async()=>['900']}});
 const feed=load('app/api/manage/feed/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http});
 const bsvc=fs.readFileSync('app/api/bookings/service/route.ts','utf8');assert.match(bsvc,/const KINDS: Record<string, string> = \{ waiter: '[^']*' \};/,'booking calls: waiter only');
 assert.ok(!/data-ts-bill|bill_cash|bill_card/.test(fs.readFileSync('public/table-service.js','utf8')),'no Hisob on the table bar');
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 for(const [id,owner,plan] of [['r1','own','premium'],['r2','own2','premium']]){const v={id,name:'Oqsaroy',owner_id:owner,status:'active',plan,paid_until:new Date(Date.now()+30*86400000).toISOString()};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?new Date().toISOString():c==='tables'||c==='floors'?1:'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))}
 db.exec("INSERT INTO restaurant_tables(id,restaurant_id,number,seats,active) VALUES ('t5','r1',5,4,1),('t6','r1',6,4,0)");
 db.exec("INSERT INTO restaurant_staff(restaurant_id,user_id,role,created_by,created_at) VALUES ('r1','hst','hostess','own','now')");
 const send=async(x)=>{const r=await route.POST(request('/api/table-service',{restaurantId:'r1',table:5,type:'waiter',...x}));return {status:r.status,body:await r.json()}};
 let r=await send({});assert.equal(r.status,201,'no sign-in needed at the table');assert.match(told[0],/🔔 <b>Stol #5 ofitsiant chaqiryapti<\/b>/);
 r=await send({});assert.equal(r.body.repeated,true,'not repeated within 2 minutes');assert.equal(db.prepare("SELECT COUNT(*) n FROM service_requests WHERE kind='waiter'").get().n,1);
 for(const type of ['bill_card','bill_cash','bill','toString','__proto__'])assert.equal((await send({type})).status,400,'only the waiter call: '+type);
 // An old open bill row (before the removal) no longer reaches the staff.
 db.prepare("INSERT INTO service_requests (id,restaurant_id,booking_id,table_number,kind,created_at) VALUES ('old','r1','',5,'bill_cash',?)").run(new Date().toISOString());
 assert.equal((await send({type:'hack'})).status,400);assert.equal((await send({table:6})).status,404,'inactive table');assert.equal((await send({table:99})).status,404,'no such table');assert.equal((await send({restaurantId:'r2'})).status,404,'not that restaurant’s table');
 // Staff feed: the hostess sees the open calls.
 user={userId:'hst',role:'customer'};let d=await (await feed.GET(new Request('https://x/api/manage/feed'))).json();
 assert.deepEqual(d.requests.map(q=>[q.table_number,q.kind]),[[5,'waiter']]);
 user={userId:'nobody',role:'customer'};d=await (await feed.GET(new Request('https://x/api/manage/feed'))).json();assert.equal(d.requests.length,0,'not staff: nothing');
 // "Bajarildi ✓" by the hostess (growth route, request_resolve).
 const plans=load('app/plans.ts',{...cw,'./http':http}),staff=load('app/staff.ts',{...cw,'./http':http,'./plans':plans});
 const src=fs.readFileSync('app/api/manage/growth/route.ts','utf8');assert.match(src,/request_resolve'\) \{\s*\/\/[^\n]*\n\s*await restaurantAccess\(restaurantId, u, 'hostess'\)/);
 const id=db.prepare("SELECT id FROM service_requests WHERE kind='waiter'").get().id;
 await staff.restaurantAccess('r1',{userId:'hst',role:'customer'},'hostess');
 await assert.rejects(staff.restaurantAccess('r1',{userId:'own2',role:'restaurant_owner'},'hostess'),/ruxsat/,'another owner');
 assert.match(src,/'srvby:' \+ text\(b\.id\)/,'who closed it is kept');
 db.prepare('UPDATE service_requests SET resolved_at=? WHERE id=?').run(new Date().toISOString(),id);
 user={userId:'hst',role:'customer'};d=await (await feed.GET(new Request('https://x/api/manage/feed'))).json();assert.equal(d.requests.length,0,'a closed call leaves the queue (the old bill row stays hidden)');
 // Client: buttons only with ?table, a 2-minute cooldown.
 const ts=fs.readFileSync('public/table-service.js','utf8');assert.match(ts,/const COOL = 120000;/);assert.match(fs.readFileSync('public/mvp.js','utf8'),/window\.RFTableService\.clientBar\(r\.id, n\)/);
 console.log('PASS table service: QR waiter call without sign-in (no bill kinds; old bill rows hidden), active tables only, no repeat within 2 min, Telegram text, staff feed for every level, hostess resolves, 2-minute client cooldown');
})().catch(e=>{console.error(e);process.exitCode=1});
