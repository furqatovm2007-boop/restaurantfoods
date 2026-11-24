const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// "Telegram’ga yuborish" for a booking's QR pass (/api/bookings/send-pass) is strict: signed-in owner only,
// 409 TELEGRAM_NOT_LINKED without a chat, 502 DELIVERY_FAILED when the Bot API refused, delivered:true only after
// real delivery — never a silent ok. The site is in Telegram checkout mode (no booking without Telegram).
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 let user=null,result='sent';const calls=[];
 const route=load('app/api/bookings/send-pass/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http,'../../../telegram-menu':{sendBookingPass:async(id)=>(calls.push(id),result)}});
 db.prepare("INSERT INTO bookings (id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at) VALUES ('b1','r1','u1','2030-01-01','19:00','21:00',1,2,'+998','pending','now'),('b2','r1','u2','2030-01-01','19:00','21:00',2,2,'+998','pending','now')").run();
 const send=async(id)=>{const r=await route.POST(request('/api/bookings/send-pass',{id}));return {status:r.status,body:await r.json()}};
 let r=await send('b1');assert.equal(r.status,401);assert.equal(r.body.error,'TELEGRAM_AUTH_REQUIRED','not signed in');
 user={userId:'u1',role:'customer'};
 r=await send('b2');assert.equal(r.status,404,'another guest’s booking');assert.equal(calls.length,0,'nothing sent for it');
 result='not_linked';r=await send('b1');assert.deepEqual([r.status,r.body.error],[409,'TELEGRAM_NOT_LINKED']);
 result='failed';r=await send('b1');assert.deepEqual([r.status,r.body.error],[502,'DELIVERY_FAILED']);assert.notEqual(r.body.ok,true);
 result='sent';r=await send('b1');assert.deepEqual([r.status,r.body.ok,r.body.delivered],[200,true,true]);
 assert.equal(load('app/mvp.ts',cw).MVP_CHECKOUT,'telegram','bookings need a Telegram account');
 assert.match(fs.readFileSync('public/mvp-mode.js','utf8'),/window\.MVP_CHECKOUT = 'telegram';/);
 // The success screen shows "sent" only on the server's word.
 const mvp=fs.readFileSync('public/mvp.js','utf8');assert.match(mvp,/res\.customerNotified === true \? c\('tgSent'\)/);assert.match(mvp,/if \(r\?\.delivered !== true\) throw/);
 console.log('PASS send-pass: owner only, TELEGRAM_NOT_LINKED / DELIVERY_FAILED instead of a silent ok, delivered only on real delivery; Telegram checkout mode; the UI trusts only the server');
})().catch(e=>{console.error(e);process.exitCode=1});
