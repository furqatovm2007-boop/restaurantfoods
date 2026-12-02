const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// "Kelmadi — Stolni bo‘shatish" (app/no-show.ts): late list (confirmed, today, 20+ min, no QR check-in, no open
// bill), one release only, the table free on the hall map, no_show_count + 1, 7-day restriction from the 3rd
// no-show (account and Telegram), both waitlists told, a localized Telegram notice, the booking gate refusing a
// restricted guest with the date, the administrator lifting it.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},get args(){return args},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{db.exec('BEGIN');try{for(const s of l)db.prepare(s.sql).run(...s.args);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,TELEGRAM_BOT_TOKEN:'x'},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 const sent=[],freed=[],next=[],charged=[];
 const ns=load('app/no-show.ts',{...cw,'./http':http,'./telegram':{telegram:async(m,p)=>(sent.push(p),true),telegramConfigured:()=>true,html:s=>String(s),site:()=>'https://x'},'./penalties':{chargePenalty:async(id)=>charged.push(id),NO_SHOW_PENALTY:0},'./waitlist':{notifyNext:async(r,t)=>next.push(t)},'./full-waitlist':{bookingFreed:async(id)=>freed.push(id)}});
 const NOW=Date.parse('2026-11-25T19:30:00+05:00'),today='2026-11-25';
 db.exec("INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id,no_show_count) VALUES ('c1','a@x','Aziz Karimov','now','customer','555',0),('c1b','b@x','Aziz 2','now','customer','555',0),('c2','c@x','Olim','now','customer','777',1),('c3','d@x','Vali','now','customer','999',2)");
 db.exec("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES ('tglang:555','ru','now','t')");
 const bk=(id,user,slot,status='confirmed',table=1,date=today)=>db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at) VALUES (?,?,?,?,?,'23:00',?,2,'+998900000000',?,'now')").run(id,'r',user,date,slot,table,status);
 db.prepare("INSERT INTO restaurants(id,name,owner_id,status,tables,floors) VALUES ('r','Oqsaroy','own','active',6,1)").run();
 bk('late','c1','19:00');bk('ontime','c1','19:15',undefined,2);bk('pend','c2','19:00','pending',3);bk('done','c2','19:00','confirmed',4);db.exec("UPDATE bookings SET checked_in_at='now' WHERE id='done'");bk('olg','c2','18:00','confirmed',5,'2026-11-24');bk('bill','c2','18:30','confirmed',6);
 {const c=db.prepare('PRAGMA table_info(table_orders)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);const v={id:'to1',restaurant_id:'r',table_number:6,booking_id:'bill',status:'open'};for(const k of c)if(!(k in v))v[k]='x';db.prepare(`INSERT INTO table_orders (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))}
 let late=await ns.lateBookings('r',NOW);
 assert.deepEqual(late.map(x=>[x.id,x.lateMin,x.name,x.noShows]),[['late',30,'Aziz',0]],'only confirmed, today, 20+ min, not checked in, no open bill');
 assert.equal((await ns.lateBookings('r',Date.parse('2026-11-25T19:19:00+05:00'))).length,0,'19 min: not yet');
 await assert.rejects(ns.markNoShow('r','ontime',{now:NOW}),/20 daqiqa/);
 await assert.rejects(ns.markNoShow('r','done',{now:NOW}),/Mijoz kelgan/);
 // Release.
 let r=await ns.markNoShow('r','late',{now:NOW});
 assert.deepEqual([r.ok,r.table,r.noShows,r.restrictedUntil,r.notified],[true,1,1,null,true]);
 assert.equal(db.prepare("SELECT status FROM bookings WHERE id='late'").get().status,'no_show');
 assert.equal(db.prepare("SELECT status FROM table_live_status WHERE restaurant_id='r' AND table_number=1").get().status,'free','the hall map shows the table free');
 assert.deepEqual([next,freed,charged],[[1],['late'],['late']],'table waitlist + Navbat + penalty rule');
 assert.match(sent[0].text,/ждал вас 20 минут/,'the notice in the guest’s bot language (ru)');assert.equal(sent[0].chat_id,'555');
 await assert.rejects(ns.markNoShow('r','late',{now:NOW}),/faol emas/,'released once');
 // 2nd and 3rd no-show → 7-day restriction (also for the other account with the same Telegram).
 bk('l2','c1','19:00','confirmed',7,today);await ns.markNoShow('r','l2',{now:NOW});
 bk('l3','c1b','19:00','confirmed',8,today);db.exec("UPDATE accounts SET no_show_count=2 WHERE id='c1b'");
 r=await ns.markNoShow('r','l3',{now:NOW});assert.equal(r.noShows,3);assert.equal(r.restrictedUntil,new Date(NOW+7*86400000).toISOString());
 assert.match(sent.at(-1).text,/третья неявка/);
 assert.equal(await ns.bookingRestriction('c1b','555',NOW),r.restrictedUntil);
 assert.equal(await ns.bookingRestriction('c1','555',NOW),r.restrictedUntil,'same Telegram, other account');
 assert.equal(await ns.bookingRestriction('c1b','555',NOW+8*86400000),null,'over after 7 days');
 // The booking gate.
 const staff={restaurantAccess:async()=>{throw new http.ApiError(403,'x')}};
 db.exec("UPDATE accounts SET telegram_phone='+998901112233'");
 // The gate reads the restriction on the test's clock (NOW), not the wall clock — the 7-day ban must not expire in CI.
 const gate=load('app/booking-auth.ts',{...cw,'./http':http,'./staff':staff,'./no-show':{...ns,bookingRestriction:(u,c)=>ns.bookingRestriction(u,c,NOW)}});
 const e=await gate.requireBooker({userId:'c1',role:'customer'},'r').then(()=>null,x=>x);assert.equal(e?.status,403);assert.match(e.message,/^BOOKING_RESTRICTED:2026-12-0/);
 assert.equal((await gate.requireBooker({userId:'c3',role:'customer'},'r')).staff,false,'others book normally');
 // Administrator lifts it.
 await ns.liftRestriction('c1b');assert.equal(await ns.bookingRestriction('c1b','555',NOW),null);assert.equal(db.prepare("SELECT no_show_count n FROM accounts WHERE id='c1b'").get().n,0);
 // The route: staff (waiter and up) list and release; a customer gets 403.
 let user=null;const LV={own:'owner',w:'waiter',h:'hostess'};
 const sa={restaurantAccess:async(rid,u,need)=>{const rank=['waiter','hostess','manager','owner'];const lv=LV[u?.userId];if(!lv||rank.indexOf(lv)<rank.indexOf(need))throw new http.ApiError(403,'x');return {r:{},level:lv}}};
 const grace={releaseBooking:(rid,id,force)=>ns.markNoShow(rid,id,{force,now:NOW}),coffeeBonus:async()=>({ok:true})};
 const route=load('app/api/manage/grace/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http,'../../../staff':sa,'../../../grace':grace,'../../../no-show':ns});
 bk('l4','c2','19:00','confirmed',9,today);
 user={userId:'cust'};assert.equal((await route.POST(request('/api/manage/grace',{restaurantId:'r',bookingId:'l4',action:'release'}))).status,403);
 user={userId:'w'};r=await route.POST(request('/api/manage/grace',{restaurantId:'r',bookingId:'l4',action:'release'}));assert.equal(r.status,200,'a waiter may release');
 assert.equal((await route.POST(request('/api/manage/grace',{restaurantId:'r',bookingId:'l4',action:'coffee'}))).status,403,'coffee bonus stays with the hostess');
 console.log('PASS no-show: late list (20+ min, confirmed, today, no check-in / bill), one release, table free, count + 7-day restriction from the 3rd (account + Telegram), waitlists, localized notice, booking gate, admin lift, staff route');
})().catch(e=>{console.error(e);process.exitCode=1});
