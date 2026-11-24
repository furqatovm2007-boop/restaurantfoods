const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// "Stol bo'shasa xabar ber" (app/full-waitlist.ts) and the 2-hour rating prompt (app/review-ping.ts):
// joining needs a linked Telegram; a cancelled booking notifies the first guest waiting for an overlapping time
// whose party fits the table, once; the rating prompt goes once, 2–3 h after the QR check-in, and a star tap
// from the guest's own chat saves a verified review.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}},http=load('app/http.ts',cw),sent=[];
 const tg={telegram:async(m,p)=>(sent.push({m,p}),true),html:s=>String(s),site:()=>'https://restaurantfoods.online'};
 const i18n={chatLang:async()=>'uz'};
 const fw=load('app/full-waitlist.ts',{...cw,'./http':http,'./telegram':tg,'./bot-i18n':i18n});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const rest=(id,extra={})=>{const v={id,name:'Oqsaroy',owner_id:'own',status:'active',...extra};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?new Date().toISOString():c==='tables'||c==='floors'?1:'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 rest('r1');rest('rf-demo-x',{is_demo:1});
 db.prepare("INSERT INTO restaurant_tables (id,restaurant_id,number,seats) VALUES ('t4','r1',4,4),('t9','rf-demo-x',1,4)").run();
 for(const [id,chat] of [['a','101'],['b','102'],['c','103'],['nochat',null]])db.prepare('INSERT INTO accounts (id,email,name,created_at,telegram_chat_id) VALUES (?,?,?,?,?)').run(id,id+'@x',id,new Date().toISOString(),chat);
 const date='2030-01-15';
 await assert.rejects(fw.joinFull('r1','nochat',date,'19:00','21:00',2),/Telegram/,'a linked Telegram is needed');
 assert.equal((await fw.joinFull('r1','a',date,'19:00','21:00',2)).position,1);
 assert.equal((await fw.joinFull('r1','b',date,'19:30','21:00',6)).position,2,'6 guests');
 assert.equal((await fw.joinFull('r1','c',date,'19:00','20:00',2)).position,3);
 assert.equal((await fw.joinFull('r1','a',date,'19:00','21:30',2)).position,1,'joining again keeps the place');
 assert.deepEqual(JSON.parse(JSON.stringify(await fw.myPlace('r1','c',date))),{position:3,slot:'19:00',end:'20:00'});
 const book=(id,slot,end,table=4,rid='r1')=>db.prepare("INSERT INTO bookings (id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at) VALUES (?,?,?,?,?,?,?,2,'+998','cancelled',?)").run(id,rid,'z',date,slot,end,table,new Date().toISOString());
 book('k1','12:00','14:00');assert.equal(await fw.bookingFreed('k1'),null,'no one waits for 12:00');assert.equal(sent.length,0);
 book('k2','18:30','20:30');const first=await fw.bookingFreed('k2');assert.ok(first);assert.equal(sent.length,1);
 assert.equal(sent[0].p.chat_id,'101','the first in line');assert.match(sent[0].p.text,/🔔 <b>Oqsaroy<\/b> restoranida <b>2030-01-15 19:00<\/b> ga stol bo‘shadi! Tezda band qiling\./);
 assert.equal(sent[0].p.reply_markup.inline_keyboard[0][0].url,'https://restaurantfoods.online/#/restaurant/r1/booking','direct booking link');
 book('k3','18:30','20:30');await fw.bookingFreed('k3');assert.equal(sent[1].p.chat_id,'103','next: c (b has 6 guests, the table seats 4)');
 book('k4','18:30','20:30');assert.equal(await fw.bookingFreed('k4'),null,'everyone who fits was told once');
 await fw.leaveFull('r1','b',date);assert.equal(await fw.myPlace('r1','b',date),null,'left the line');
 // Rating prompt.
 sent.length=0;const rp=load('app/review-ping.ts',{...cw,'./telegram':tg,'./bot-i18n':i18n});
 const now=Date.now(),iso=ms=>new Date(now-ms*60000).toISOString();
 db.prepare("INSERT INTO bookings (id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,checked_in_at) VALUES ('v1','r1','a',?,'19:00','21:00',4,2,'+998','confirmed',?,?),('v2','r1','c',?,'19:00','21:00',5,2,'+998','confirmed',?,?)").run(date,iso(200),iso(150),date,iso(200),iso(30));
 let r=await rp.runReviewPing(now);assert.equal(r.sent,1,'2–3 h after the check-in only');assert.equal(sent[0].p.chat_id,'101');assert.deepEqual([...sent[0].p.reply_markup.inline_keyboard[0]].map(b=>b.callback_data),[1,2,3,4,5].map(n=>'rv:'+n+':v1'));
 assert.equal((await rp.runReviewPing(now)).sent,0,'once');
 const tap=(chat,data)=>rp.handleReviewPing({callback_query:{id:'q',data,message:{chat:{id:chat},message_id:5}}});
 assert.equal(await tap(999,'rv:5:v1'),'review_denied','another chat');
 assert.equal(await tap(101,'rv:4:v1'),'review_saved');assert.equal(db.prepare("SELECT stars FROM reviews WHERE restaurant_id='r1' AND user_id='a'").get().stars,4);
 assert.equal(await tap(101,'rv:1:v1'),'review_denied','only once');
 console.log('PASS full-house waitlist (Telegram needed, place in line, first overlapping guest who fits, once each) and the 2-hour rating prompt (window, once, own chat, verified review saved)');
})().catch(e=>{console.error(e);process.exitCode=1});
