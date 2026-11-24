const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// New booking / order feed for owners and staff: own restaurants only, hostess gets bookings but no orders,
// a customer gets nothing, `since` filters.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 let user=null;const env={DB},cf={'cloudflare:workers':{env}},http=load('app/http.ts',cf);
 const route=load('app/api/manage/feed/route.ts',{...cf,'../../../access':{identity:async()=>user},'../../../http':http});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const rest=(id,owner)=>{const v={id,name:'R'+id,owner_id:owner,status:'active'};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?new Date().toISOString():c==='tables'||c==='floors'?1:'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 rest('r1','own1');rest('r2','other');
 const now=Date.now(),iso=(ms)=>new Date(now+ms).toISOString();
 const bcols=db.prepare('PRAGMA table_info(bookings)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const book=(id,rid,at,tn=4)=>{const v={id,restaurant_id:rid,user_id:'u',date:'2026-11-25',slot:'19:00',table_number:tn,guests:2,phone:'+998',status:'pending',created_at:at};for(const c of bcols)if(!(c in v))v[c]='x';db.prepare(`INSERT INTO bookings (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 const order=(id,rid,at)=>db.prepare('INSERT INTO orders (id,restaurant_id,user_id,items,total,phone,status,created_at,fulfillment) VALUES (?,?,?,?,?,?,?,?,?)').run(id,rid,'u','[]',1,'+998','pending',at,'delivery');
 book('b1','r1',iso(-20000));book('b2','r2',iso(-20000));order('o1','r1',iso(-10000));order('o2','r2',iso(-10000));book('b0','r1',iso(-3600000),7);
 db.prepare("INSERT INTO restaurant_staff (restaurant_id,user_id,role,created_by,created_at) VALUES ('r1','host','hostess','own1',?),('r1','wait','waiter','own1',?)").run(iso(0),iso(0));
 const get=async(u,since)=>{user=u;return (await route.GET(new Request('https://x/api/manage/feed'+(since?'?since='+encodeURIComponent(since):'')))).json()};
 let d=await get({userId:'own1',role:'restaurant_owner'},iso(-60000));assert.deepEqual(d.bookings.map(b=>b.id),['b1'],'owner: own restaurant, recent only');assert.deepEqual(d.orders.map(o=>o.id),['o1']);assert.equal(d.bookings[0].table_number,4);
 d=await get({userId:'wait',role:'customer'},iso(-60000));assert.deepEqual([d.bookings.map(b=>b.id),d.orders.map(o=>o.id)],[['b1'],['o1']],'waiter: bookings and orders');
 d=await get({userId:'host',role:'customer'},iso(-60000));assert.deepEqual([d.bookings.map(b=>b.id),d.orders.length],[['b1'],0],'hostess: bookings, no orders');
 d=await get({userId:'cust',role:'customer'},iso(-60000));assert.deepEqual([d.bookings.length,d.orders.length],[0,0],'customer: nothing');
 d=await get({userId:'own1',role:'restaurant_owner'},iso(-15000));assert.deepEqual([d.bookings.length,d.orders.map(o=>o.id)],[0,['o1']],'since filters');
 user=null;assert.equal((await route.GET(new Request('https://x/api/manage/feed'))).status,401);
 console.log('PASS alerts feed: owner / waiter / hostess scope, no orders for hostess, since filter, sign-in required');
})().catch(e=>{console.error(e);process.exitCode=1});
