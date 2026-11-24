const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// Qulayliklar (app/amenities.ts) and "Katta davra / Banket" (/api/banquet): 8 fixed amenity keys saved per
// restaurant; a 10–200 guest inquiry is checked, saved, sent to the restaurant's Telegram with the details and
// phone; owner / manager list it and confirm / decline (the guest's Telegram hears it); the feed rings managers.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};let user=null;const told=[];
 const amen=load('app/amenities.ts',cw);
 assert.deepEqual([...amen.cleanAmenities('halal, wifi,hack,prayer')],['halal','wifi','prayer']);assert.deepEqual([...amen.cleanAmenities(['kids','kids','x'])],['kids']);assert.equal(amen.AMENITIES.length,8);
 await amen.saveAmenities('r1',['halal','parking'],'own');assert.deepEqual(JSON.parse(JSON.stringify(await amen.allAmenities())),{r1:['halal','parking']});
 assert.match(fs.readFileSync('app/api/manage/route.ts','utf8'),/if\(b\.amenities!==undefined\)await saveAmenities\(id,cleanAmenities\(b\.amenities\),u\.userId\)/);
 const plans=load('app/plans.ts',{...cw,'./http':http}),staff=load('app/staff.ts',{...cw,'./http':http,'./plans':plans});
 const banq=load('app/banquets.ts',{...cw,'./http':http,'./phone-codes':load('app/phone-codes.ts',{'./http':http})});
 const route=load('app/api/banquet/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':http,'../../staff':staff,'../../telegram':{telegram:async(m,p)=>(told.push(p),true),html:s=>String(s),restaurantChats:async()=>['900'],prettyPhone:s=>s,site:()=>'https://restaurantfoods.online'},'../../banquets':banq});
 const feed=load('app/api/manage/feed/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http,'../../../banquets':banq});
 const paid=new Date(Date.now()+30*86400000).toISOString();
 db.prepare("INSERT INTO restaurants(id,name,owner_id,status,plan,paid_until) VALUES ('r1','Oqsaroy','own','active','premium',?),('rf-demo-x','Demo','own','active','premium',?)").run(paid,paid);
 for(const [id,role,chat] of [['own','restaurant_owner',null],['mgr','customer',null],['wtr','customer',null],['guest','customer','777']])db.prepare('INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id) VALUES (?,?,?,?,?,?)').run(id,id+'@x',id,'now',role,chat);
 db.exec("INSERT INTO restaurant_staff(restaurant_id,user_id,role,created_by,created_at) VALUES ('r1','mgr','manager','own','now'),('r1','wtr','waiter','own','now')");
 const day=new Date(Date.now()+5*3600000+7*86400000).toISOString().slice(0,10);
 const send=async(x,who=null)=>{user=who;const r=await route.POST(request('/api/banquet',{restaurantId:'r1',date:day,time:'19:00',guests:25,occasion:'birthday',budget:150000,comment:'Alohida zal',name:'Dilnoza',phone:'+998 90 555 66 77',...x}));return {status:r.status,body:await r.json()}};
 assert.equal((await send({guests:9})).status,400,'10+ only');assert.equal((await send({guests:201})).status,400);assert.equal((await send({occasion:'party'})).status,400);assert.equal((await send({date:'2001-01-01'})).status,400);assert.equal((await send({phone:'12'})).status,400);
 assert.equal((await send({restaurantId:'rf-demo-x'})).body.demo,true,'demo: nothing saved');
 let r=await send({},{userId:'guest',role:'customer'});assert.equal(r.status,201);assert.equal(r.body.notified,true);
 const msg=told.at(-1).text;assert.match(msg,/🎉 <b>Banket so‘rovi — Oqsaroy<\/b>/);assert.match(msg,/👥 25 kishi · Tug‘ilgan kun/);assert.match(msg,/💰 Byudjet: 150 000 so‘m \/ kishi \(≈ 3 750 000 so‘m\)/);assert.match(msg,/👤 Dilnoza · 📞 \+998905556677 · ✈️ <a href="tg:\/\/user\?id=777">Telegram<\/a>/);
 // Staff list: owner and manager yes, waiter no; a stranger no.
 user={userId:'mgr',role:'customer'};let g=await (await route.GET(new Request('https://x/api/banquet'))).json();assert.equal(g.requests.length,1);assert.equal(g.requests[0].chat,undefined,'the guest’s chat id is not shown');
 user={userId:'wtr',role:'customer'};assert.equal((await route.GET(new Request('https://x/api/banquet?restaurantId=r1'))).status,403,'a waiter cannot');
 user={userId:'own',role:'restaurant_owner'};g=await (await route.GET(new Request('https://x/api/banquet'))).json();assert.equal(g.requests[0].status,'new');
 // The feed rings the manager, not the waiter.
 user={userId:'mgr',role:'customer'};let f=await (await feed.GET(new Request('https://x/api/manage/feed?since='+encodeURIComponent(new Date(Date.now()-60000).toISOString())))).json();assert.equal(f.banquets.length,1);
 user={userId:'wtr',role:'customer'};f=await (await feed.GET(new Request('https://x/api/manage/feed'))).json();assert.equal(f.banquets.length,0);
 // Confirm: the guest's Telegram hears it.
 const id=g.requests[0].id;told.length=0;
 r=await send({action:'status',id,status:'confirmed'},{userId:'wtr',role:'customer'});assert.equal(r.status,403);
 r=await send({action:'status',id,status:'confirmed'},{userId:'mgr',role:'customer'});assert.equal(r.body.status,'confirmed');assert.equal(told[0].chat_id,'777');assert.match(told[0].text,/tasdiqlandi/);
 assert.equal((await banq.banquetsOf('r1'))[0].status,'confirmed');
 console.log('PASS amenities (8 keys, cleaned, saved with the form, catalogue map) and banquet inquiries (10–200, checks, demo, Telegram details, owner / manager only, guest told, feed for managers)');
})().catch(e=>{console.error(e);process.exitCode=1});
