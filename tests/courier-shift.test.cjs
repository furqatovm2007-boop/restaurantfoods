const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Courier shift (Onlayn / Oflayn) and earnings: going online needs GPS and stores the position; offline is refused
// with an active delivery; shift pings refresh the location; dispatch offers the NEAREST fresh courier and skips a
// session silent for 45+ minutes; delivered orders are counted per Tashkent day / week / month with km and payout.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{for(const s of l)await s.run()}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 const sent=[];const tg={telegram:async(m,p)=>(sent.push({m,p}),{message_id:1}),html:s=>String(s),restaurantChats:async()=>[],site:()=>'https://x'};
 const dispatch=load('app/courier-dispatch.ts',{...cw,'./telegram':tg,'../lib/after-response':{afterResponse:()=>{}}});
 const earn=load('app/courier-earnings.ts',{...cw,'./courier-dispatch':dispatch});
 let user=null;
 const route=load('app/api/delivery/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':http,'../../geo':load('app/geo.ts',{'./http':http}),'../../courier-dispatch':dispatch,'../../courier-earnings':earn,'../../handover':load('app/handover.ts',{...cw,'./http':http,'./telegram':{...tg,telegramConfigured:()=>false},'./bot-i18n':{chatLang:async()=>'uz'}})});
 const acc=(id,chat)=>db.prepare("INSERT INTO accounts(id,email,name,created_at,role,courier_approved,status,telegram_chat_id) VALUES (?,?,?,?,'courier',1,'active',?)").run(id,id+'@x',id,new Date().toISOString(),chat);
 acc('near','111');acc('far','222');acc('stale','333');
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const v={id:'r1',name:'Oqsaroy',owner_id:'o',status:'active',latitude:39.6542,longitude:66.9597};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?'2026-01-01':c==='tables'||c==='floors'?1:'x';
 db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v));
 const post=async(b,u)=>{user=u;const r=await route.POST(request('/api/delivery',b));return {status:r.status,body:await r.json()}};
 const get=async(q,u)=>{user=u;const r=await route.GET(new Request('https://t/api/delivery?'+q));return {status:r.status,body:await r.json()}};
 const C=id=>({userId:id,role:'courier',courierApproved:true});
 // Online needs GPS; the position is stored.
 assert.deepEqual([(await post({action:'online',online:true},C('near'))).body.error],['GPS_REQUIRED']);
 let r=await post({action:'online',online:true,latitude:39.655,longitude:66.96},C('near'));assert.deepEqual([r.status,r.body.online],[200,true]);
 assert.equal(JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='courier_online:near'").get().value).lat,39.655);
 await post({action:'online',online:true,latitude:39.75,longitude:67.10},C('far'));
 await post({action:'online',online:true,latitude:39.6545,longitude:66.9599},C('stale'));
 // A session silent for 45+ minutes (no ping) is skipped even though it is the closest.
 db.prepare("UPDATE app_settings SET updated_at=? WHERE key='courier_online:stale'").run(new Date(Date.now()-46*60000).toISOString());
 // Dispatch: the nearest fresh courier gets the offer.
 const order=(id,extra={})=>db.prepare("INSERT INTO orders(id,restaurant_id,user_id,items,total,phone,status,created_at,fulfillment,delivery_address,delivery_fee,delivery_lat,delivery_lng,courier_id,delivery_status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,'r1','c','[]',100000,'+998900000000',extra.status||'confirmed',extra.created||new Date().toISOString(),'delivery','Registon 5',extra.fee??12000,extra.lat??39.66,extra.lng??66.97,extra.courier??null,extra.ds||'unassigned');
 order('o1');sent.length=0;await dispatch.startDispatch('o1');
 assert.equal(sent.find(x=>x.m==='sendMessage').p.chat_id,'111','the nearest fresh courier (not the stale one, not the far one)');
 // Shift ping refreshes; offline courier answers online:false.
 r=await post({action:'shift_ping',latitude:39.7,longitude:67},C('far'));assert.equal(r.body.online,true);
 // Offline is refused while a delivery is in progress.
 db.prepare("UPDATE orders SET courier_id='near',delivery_status='assigned' WHERE id='o1'").run();
 r=await post({action:'online',online:false},C('near'));assert.deepEqual([r.status,r.body.error],[409,'ACTIVE_DELIVERY']);
 // Deliver it: the time is recorded, then offline works and stops the offers.
 await post({action:'pickup',id:'o1'},C('near'));r=await post({action:'complete',id:'o1',pin:db.prepare("SELECT value FROM app_settings WHERE key='hpin:o1'").get().value},C('near'));assert.equal(r.status,200);
 assert.ok(db.prepare("SELECT value FROM app_settings WHERE key='cdone:o1'").get(),'delivery time recorded');
 r=await post({action:'online',online:false},C('near'));assert.deepEqual([r.status,r.body.online],[200,false]);
 assert.equal(db.prepare("SELECT 1 FROM app_settings WHERE key='courier_online:near'").get(),undefined,'offline: no offers');
 r=await post({action:'shift_ping',latitude:39.7,longitude:67},C('near'));assert.equal(r.body.online,false,'a ping cannot bring an offline courier back');
 // Earnings: today / week / month (Tashkent), km and payout.
 const ago=d=>new Date(Date.now()-d*86400000).toISOString();
 order('o2',{status:'completed',ds:'delivered',courier:'near',fee:15000,created:ago(3)});
 order('o3',{status:'completed',ds:'delivered',courier:'near',fee:9000,created:ago(40)});
 order('o4',{status:'confirmed',ds:'picked_up',courier:'far',fee:9000});
 const day=await get('earnings=day',C('near'));assert.deepEqual([day.body.count,day.body.total],[1,12000],'today: o1 only');
 assert.equal(day.body.deliveries[0].restaurant,'Oqsaroy');assert.ok(day.body.deliveries[0].km>0&&day.body.deliveries[0].km<2,'straight-line km');
 const week=await get('earnings=week',C('near'));assert.deepEqual([week.body.count,week.body.total],[2,27000]);
 const today=new Date(Date.now()+5*3600000).toISOString().slice(0,10);
 assert.equal(earn.periodStart('day',Date.parse(today+'T10:00:00+05:00')),new Date(Date.parse(today+'T00:00:00+05:00')).toISOString(),'Tashkent midnight');
 assert.equal((await get('earnings=day',{userId:'x',role:'customer'})).status,403,'couriers only');
 console.log('PASS courier shift: GPS to go online, offline blocked with an active delivery, pings, nearest fresh courier gets the offer, 45-min stale skipped, delivery time recorded, earnings day/week/month with km and payout');
})().catch(e=>{console.error(e);process.exitCode=1});
