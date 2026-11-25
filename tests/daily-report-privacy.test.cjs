const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// 🔒 Kunlik hisobot is financial data: the OWNER ONLY. With the real access rules (app/staff.ts) and every role
// linked to its own Telegram chat, "Sinov hisobotini yuborish" and the 23:30 cron send exactly one message, to the
// owner's private chat — zero to the waiter, chef, hostess, manager, courier, client or the restaurant's group
// chat; staff get 403 on GET / toggle / test; a group chat or a non-owner account as "owner" gets nothing.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 const sent=[];const tg={telegram:async(m,p)=>{sent.push(String(p.chat_id));return {message_id:1}},html:s=>String(s)};
 const rep=load('app/daily-report.ts',{...cw,'./telegram':tg,'./bot-i18n':{chatLang:async()=>'uz'},'./promos':{platformOff:()=>0}});
 const plans=load('app/plans.ts',{...cw,'./http':http}),staff=load('app/staff.ts',{...cw,'./http':http,'./plans':plans});
 let user=null;const route=load('app/api/daily-report/route.ts',{...cw,'../../access':{identity:async()=>user},'../../http':http,'../../staff':staff,'../../daily-report':rep});
 const acc=(id,role,chat)=>db.prepare('INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id) VALUES (?,?,?,?,?,?)').run(id,id+'@x',id,'now',role,chat);
 acc('own','restaurant_owner','901');acc('adm','admin','999');
 for(const [id,chat] of [['wtr','911'],['chf','912'],['hst','913'],['mgr','914']])acc(id,'customer',chat);
 acc('cur','courier','920');acc('cli','customer','930');
 acc('own9','restaurant_owner','-1001234567890');acc('cust','customer','940');
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const rest=(id,owner,shared)=>{const v={id,name:'Oqsaroy '+id,owner_id:owner,status:'active',plan:'premium',paid_until:new Date(Date.now()+30*864e5).toISOString(),telegram_chat_id:shared};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?'2026-01-01':c==='tables'||c==='floors'?1:'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 rest('r1','own','-1009876543210');// the restaurant's shared staff group chat
 rest('rg','own9',null);// the "owner" linked a group chat
 rest('rc','cust',null);// owner_id points at a plain customer account
 for(const [u,role] of [['wtr','waiter'],['chf','chef'],['hst','hostess'],['mgr','manager']])db.prepare("INSERT INTO restaurant_staff(restaurant_id,user_id,role,created_by,created_at) VALUES ('r1',?,?,'own','now')").run(u,role);
 const post=async(who,b)=>{user=who;const r=await route.POST(request('/api/daily-report',{restaurantId:'r1',...b}));return {status:r.status,body:await r.json()}};
 const get=async(who,rid='r1')=>{user=who;return (await route.GET(new Request('https://x/api/daily-report?restaurantId='+rid))).status};
 const OWNER={userId:'own',role:'restaurant_owner'},ADMIN={userId:'adm',role:'admin'};
 const NOT=[['waiter',{userId:'wtr',role:'customer'}],['chef',{userId:'chf',role:'customer'}],['hostess',{userId:'hst',role:'customer'}],['manager',{userId:'mgr',role:'customer'}],['courier',{userId:'cur',role:'courier'}],['client',{userId:'cli',role:'customer'}]];
 // Staff, couriers and clients: 403 on everything, and not one message.
 for(const [name,who] of NOT){
  sent.length=0;
  assert.equal(await get(who),403,name+': GET');
  assert.equal((await post(who,{action:'test'})).status,403,name+': test');
  assert.equal((await post(who,{action:'toggle',enabled:false})).status,403,name+': toggle');
  assert.equal(sent.length,0,name+': zero Telegram messages');
 }
 assert.equal(await rep.reportEnabled('r1'),true,'no staff toggle went through');
 // The owner's test: exactly one message, to the owner's private chat.
 sent.length=0;let t=await post(OWNER,{action:'test'});assert.deepEqual([t.status,t.body.delivered],[200,true]);
 assert.deepEqual(sent,['901'],'only the owner’s chat');
 // The admin may press it too — the report still goes to the owner, not to the admin or anyone else.
 sent.length=0;t=await post(ADMIN,{action:'test'});assert.equal(t.status,200);assert.deepEqual(sent,['901']);
 // A group chat linked as the owner's chat, or a non-owner account as "owner": nothing is sent.
 sent.length=0;user={userId:'own9',role:'restaurant_owner'};let res=await route.POST(request('/api/daily-report',{restaurantId:'rg',action:'test'}));assert.deepEqual([res.status,(await res.json()).error],[409,'TELEGRAM_NOT_PRIVATE']);assert.equal(sent.length,0,'never to a group chat');
 assert.equal(await rep.sendDailyReport('rc'),'not_owner');assert.equal(sent.length,0,'never to a non-owner account');
 // The 23:30 cron: one report per restaurant, to the owner only; never the shared group or a staff chat.
 sent.length=0;const run=await rep.runDailyReports(Date.parse('2030-03-10T23:30:00+05:00'));
 assert.deepEqual(sent,['901'],'cron: owner only');assert.equal(run.sent,1);
 sent.length=0;await rep.runDailyReports(Date.parse('2030-03-10T23:31:00+05:00'));assert.equal(sent.length,0,'at most once per restaurant and day');
 for(const chat of ['911','912','913','914','920','930','-1009876543210','999'])assert.ok(!sent.includes(chat));
 // The report code never uses the shared broadcast list or the staff table.
 const src=fs.readFileSync('app/daily-report.ts','utf8').replace(/\/\*[\s\S]*?\*\//g,'');
 assert.ok(!/restaurantChats|restaurant_staff/.test(src),'no staff broadcast in the report');
 // The UI: the switch and the test button only for an owner or the admin (isOwnerUser also says yes to managers).
 const ui=fs.readFileSync('public/daily-report.js','utf8');assert.match(ui,/if \(!\(u\?\.role === 'admin' \|\| u\?\.role === 'restaurant_owner'\)\) return el\.remove\(\);/);
 console.log('PASS daily report privacy: owner-only recipient (private chat, owner/admin account), staff / courier / client 403 and zero messages, admin test still goes to the owner, cron once per restaurant, no staff broadcast, owner-only UI');
})().catch(e=>{console.error(e);process.exitCode=1});
