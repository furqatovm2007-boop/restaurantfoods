const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Staff invite by Telegram link: one-time token (hash stored), the first opener joins the restaurant's staff,
// a second opener is refused, a new link revokes the unused one; owner / admin refused; staff by phone or Telegram ID.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},get args(){return args},first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{db.exec('BEGIN');try{for(const s of l)db.prepare(s.sql).run(...s.args);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB},cf={'cloudflare:workers':{env}},http=load('app/http.ts',cf),aa=load('app/account-admin.ts',{...cf,'./http':http});
 const sent=[];const si=load('app/staff-invite.ts',{...cf,'./http':http,'./telegram':{telegram:async(m,p)=>{sent.push(p);return true},site:()=>'https://rf.test'},'./telegram-login':{botUsername:()=>'rf_bot'},'./account-admin':aa,'./staff':{STAFF_ROLES:['hostess','waiter','manager']}});
 const now=new Date().toISOString();
 db.prepare("INSERT INTO accounts(id,email,name,role,created_at) VALUES ('owner','o@x','Owner','restaurant_owner',?)").run(now);
 const cols=db.prepare("PRAGMA table_info(restaurants)").all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const vals={id:'r1',name:'mmf',owner_id:'owner',status:'active'};for(const c of cols)if(!(c in vals))vals[c]=/at$/.test(c)?now:c==='tables'||c==='floors'?1:'x';
 db.prepare(`INSERT INTO restaurants (${Object.keys(vals).join(',')}) VALUES (${Object.keys(vals).map(()=>'?').join(',')})`).run(...Object.values(vals));
 const start=(chat,token)=>si.handleStaffInvite({message:{text:'/start stf_'+token,chat:{id:chat,type:'private'},from:{id:chat,first_name:'Dilnoza'}}});
 await assert.rejects(si.createStaffInvite('owner','r1','admin'),e=>e.status===400,'only staff roles');
 const first=(await si.createStaffInvite('owner','r1','hostess')).url.split('stf_')[1];
 const {url}=await si.createStaffInvite('owner','r1','waiter');const token=url.split('stf_')[1];
 assert.match(url,/^https:\/\/t\.me\/rf_bot\?start=stf_[A-Za-z0-9]{24}$/);assert.ok(!db.prepare('SELECT 1 FROM account_invites WHERE token_hash=?').get(token),'only the hash is stored');
 assert.equal(await start(800,first),'staff_invite_invalid','a new link revokes the unused one');
 assert.equal(await start(801,token),'staff_invite_accepted');
 assert.deepEqual({...db.prepare("SELECT restaurant_id,user_id,role FROM restaurant_staff").get()},{restaurant_id:'r1',user_id:'tg:801',role:'waiter'});
 assert.equal(await start(802,token),'staff_invite_invalid','one person only');assert.equal(db.prepare('SELECT COUNT(*) AS n FROM restaurant_staff').get().n,1);
 // The owner opening a staff link is refused and the link stays unused.
 db.prepare("UPDATE accounts SET telegram_chat_id='900' WHERE id='owner'").run();const t3=(await si.createStaffInvite('owner','r1','hostess')).url.split('stf_')[1];
 assert.equal(await start(900,t3),'staff_invite_refused');assert.equal(db.prepare("SELECT accepted_by FROM account_invites WHERE role='staff:hostess' AND revoked=0").get().accepted_by,null);
 // Staff by phone number or Telegram ID.
 db.prepare("INSERT INTO accounts(id,email,name,role,created_at,contact_phone,telegram_chat_id) VALUES ('sb:k','','K','customer',?,'+998901112233','5551234')").run(now);
 assert.equal((await si.accountByContact('+998 90 111 22 33')).id,'sb:k');assert.equal((await si.accountByContact('901112233')).id,'sb:k');assert.equal((await si.accountByContact('5551234')).id,'sb:k');
 await assert.rejects(si.accountByContact('@someone'),e=>e.status===400,'no @username lookup');
 assert.equal(await si.handleStaffInvite({message:{text:'/start inv_x',chat:{id:1,type:'private'},from:{id:1}}}),null,'other /start untouched');
 console.log('PASS Staff invites: one-time hashed link, first opener joins, reuse / revoked / owner refused, phone and Telegram ID lookup');
})().catch(e=>{console.error(e);process.exitCode=1});
