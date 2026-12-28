const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request,integrationDeps}=require('./harness.cjs');
// QR check-in -> hall map occupancy: "Mijoz keldi" keeps the table occupied in GET /api/tables `live` (2D / 3D maps)
// from the check-in until the booking ends in UTC+5, on every plan; a later non-occupied staff mark ends it.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 DB.batch=async st=>{db.exec('BEGIN');try{const o=[];for(const s of st)o.push(await s.run());db.exec('COMMIT');return o}catch(e){db.exec('ROLLBACK');throw e}};
 const env={DB},cw={'cloudflare:workers':{env}};
 const seated0=load('app/seated.ts',cw),J=x=>JSON.parse(JSON.stringify(x));
 const seated={...seated0,seatedTables:async(...a)=>J(await seated0.seatedTables(...a)),withSeated:(...a)=>J(seated0.withSeated(...a)),tashkentNow:(...a)=>J(seated0.tashkentNow(...a))};
 const at=(hhmm,day='2026-12-25')=>Date.parse(day+'T'+hhmm+':00+05:00');
 assert.deepEqual({...seated.tashkentNow(at('23:30'))},{date:'2026-12-25',minute:23*60+30},'UTC+5 date and minute');
 assert.equal(seated.tashkentNow(Date.parse('2026-12-24T20:00:00Z')).date,'2026-12-25','20:00 UTC is already tomorrow in Samarkand');
 db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('owner','o@x','O','now','restaurant_owner'),('c','c@x','C','now','customer')");
 db.exec("INSERT INTO restaurants(id,name,owner_id,status,tables,floors,booking_open,booking_close,plan) VALUES ('r','Osh','owner','active',4,1,'08:00','23:59','start')");
 db.exec("INSERT INTO restaurant_tables(id,restaurant_id,number,seats,x,y) VALUES ('t1','r',1,4,20,30),('t2','r',2,4,50,30),('t3','r',3,4,80,30),('t4','r',4,4,50,70)");
 const iso=ms=>new Date(ms).toISOString();
 const add=(id,table,slot,end,checked,extra='')=>db.prepare(`INSERT INTO bookings(id,user_id,restaurant_id,date,slot,end_slot,table_number,guests,phone,status,created_at,checked_in_at${extra?',merged_table':''}) VALUES (?,?,?,?,?,?,?,2,'+998901234567','confirmed',?,?${extra?',?':''})`).run(id,'c','r','2026-12-25',slot,end,table,iso(at('09:00')),checked,...(extra?[extra]:[]));
 add('b1',1,'19:00','21:00',iso(at('18:50')));        // arrived 10 min early
 add('b2',2,'19:00','21:00',null);                    // booked, not arrived
 add('b3',3,'12:00','14:00',iso(at('12:05')));        // lunch, long over by evening
 add('b4',4,'19:00','','2026-12-25T14:00:00.000Z',2); // no end -> +2 h; merged with table 2
 let s=await seated.seatedTables('r',at('19:30'));
 assert.deepEqual(s.map(x=>x.table_number).sort(),[1,2,4],'checked-in tables (and the merged one) are occupied now');
 assert.equal(s.find(x=>x.table_number===1).until,'21:00');assert.equal(s.find(x=>x.table_number===4).until,'21:00','slot + 2 h when no end');
 assert.deepEqual((await seated.seatedTables('r',at('18:55'))).map(x=>x.table_number),[1],'from the check-in, even before the slot');
 assert.deepEqual(await seated.seatedTables('r',at('21:00')),[],'ends with the booking window');
 assert.deepEqual((await seated.seatedTables('r',at('13:00'))).map(x=>x.table_number),[3]);
 assert.deepEqual(await seated.seatedTables('r',at('19:30','2026-12-26')),[],'other days untouched');
 // Staff later marks table 1 free (guests left): that ends it; an older "free" mark does not.
 db.prepare("INSERT INTO table_live_status(restaurant_id,table_number,status,source,confidence,updated_at,since) VALUES ('r',1,'free','manual',1,?,?)").run(iso(at('20:00')),iso(at('20:00')));
 assert.ok(!(await seated.seatedTables('r',at('20:10'))).some(x=>x.table_number===1),'fresher free mark wins');
 db.prepare("UPDATE table_live_status SET updated_at=? WHERE table_number=1").run(iso(at('18:00')));
 assert.ok((await seated.seatedTables('r',at('20:10'))).some(x=>x.table_number===1),'older mark does not');
 // Merge into the live list.
 const merged=seated.withSeated([{table_number:3,status:'cleaning',updated_at:iso(at('19:20'))},{table_number:1,status:'occupied',source:'camera',updated_at:iso(at('19:25')),since:iso(at('18:55'))}],[{table_number:1,since:iso(at('18:50')),until:'21:00'},{table_number:2,since:iso(at('19:10')),until:'21:00'},{table_number:3,since:iso(at('19:00')),until:'21:00'}]);
 const by=n=>merged.find(x=>x.table_number===n);
 assert.equal(by(1).source,'camera');assert.equal(by(1).until,'21:00');assert.equal(by(2).status,'occupied');assert.equal(by(2).source,'checkin');assert.equal(by(3).status,'cleaning','fresher cleaning mark kept');

 // End to end: scan -> confirm -> GET /api/tables shows it occupied (Start plan, no live-tables feature).
 let user={userId:'owner',role:'restaurant_owner'};const access={identity:async()=>user};
 const http=load('app/http.ts',cw),noLimit={...http,throttle:async()=>{}},pass=load('app/booking-pass.ts',cw);
 const today=seated.tashkentNow().date,nowMin=seated.tashkentNow().minute;
 const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 const slot=hh(Math.max(0,nowMin-10)),end=hh(Math.min(1439,nowMin+90));
 db.exec("DELETE FROM bookings;DELETE FROM table_live_status");
 db.prepare("INSERT INTO bookings(id,user_id,restaurant_id,date,slot,end_slot,table_number,guests,phone,status,created_at,pass_code) VALUES ('live','c','r',?,?,?,2,2,'+998901234567','confirmed',?,'ABCDEFGHJKLMNPQR')").run(today,slot,end,new Date().toISOString());
 const checkin=load('app/api/manage/checkin/route.ts',{...require('./harness.cjs').arrivalStub,...cw,...integrationDeps(env,http,'../../../'),'../../../access':access,'../../../http':noLimit,'../../../booking-pass':pass});
 const plans=load('app/plans.ts',{...cw,'./http':http});
 const tables=load('app/api/tables/route.ts',{...cw,'../../access':access,'../../http':http,'../../plans':plans,'../../seated':seated,'../../geo':load('app/geo.ts',{'./http':http}),'../../table-rules':load('app/table-rules.ts',{'./http':http}),'../../growth':{peakRules:async()=>[],happyNow:async()=>({active:false}),trackSeats:async()=>{},checkServiceTimer:async()=>{}},'../../holds':{holdsFor:async()=>[]},'../../payment-window':{expireUnpaidSoon:async()=>{}},'../../decorations':{decorationsOf:async()=>[]},'../../waitlist':{notifyNext:async()=>{}},'../../payme-cards':{cardBindingEnabled:()=>false},'../../deposits':{depositProviders:()=>[],DEPOSIT_MIN:0,DEPOSIT_MAX:0},'../../sms':{phoneOtpEnabled:()=>false,smsConfigured:()=>false}});
 const map=async()=>(await (await tables.GET(new Request('https://t/api/tables?restaurantId=r&date='+today))).json());
 let d=await map();assert.ok(!d.live.some(l=>l.table_number===2&&l.status==='occupied'),'not occupied before check-in');
 let r=await checkin.POST(request('/api/manage/checkin',{code:'RFB1:ABCDEFGHJKLMNPQR',confirm:true}));assert.equal(r.status,200);const done=await r.json();assert.equal(done.booking.restaurantId,'r','event carries the restaurant');
 assert.equal(db.prepare("SELECT status FROM bookings WHERE id='live'").get().status,'confirmed','status stays confirmed (availability keeps holding the table)');
 assert.ok(db.prepare("SELECT checked_in_at FROM bookings WHERE id='live'").get().checked_in_at,'checked-in state recorded');
 d=await map();const l2=d.live.find(l=>l.table_number===2);assert.equal(l2?.status,'occupied','map shows table 2 occupied');assert.equal(l2.until,end);
 // 25 minutes later the 20-minute staff mark has expired, the check-in still holds the table.
 db.prepare("UPDATE table_live_status SET updated_at=?,since=? WHERE table_number=2").run(new Date(Date.now()-25*60000).toISOString(),new Date(Date.now()-25*60000).toISOString());
 db.prepare("UPDATE bookings SET checked_in_at=? WHERE id='live'").run(new Date(Date.now()-25*60000).toISOString());
 d=await map();assert.equal(d.live.find(l=>l.table_number===2)?.status,'occupied','still occupied after the mark expires');
 // Client hooks.
 assert.match(fs.readFileSync('public/checkin.js','utf8'),/dispatchEvent\(new CustomEvent\('rf:tables-changed'/);
 assert.match(fs.readFileSync('ui/tables.js','utf8'),/addEventListener\('rf:tables-changed',refreshNow\);document\.addEventListener\('visibilitychange',refreshNow\)/);
 assert.match(fs.readFileSync('public/cabinet-hub.js','utf8'),/addEventListener\('rf:tables-changed', now\)/);
 console.log('PASS seated map: QR check-in -> occupied on the 2D/3D map until the booking ends (UTC+5), every plan, instant refresh hooks');
})().catch(e=>{console.error(e);process.exit(1)});
