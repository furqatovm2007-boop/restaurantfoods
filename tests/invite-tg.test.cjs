const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Partner invite by Telegram link: one-time token (hash stored), the opener's Telegram account gets the role
// (new account made if needed), expired / used / admin targets refused, a button to the panel.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},get args(){return args},first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{db.exec('BEGIN');try{for(const s of l)db.prepare(s.sql).run(...s.args);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,TELEGRAM_BOT_USERNAME:'rf_bot'},cf={'cloudflare:workers':{env}},http=load('app/http.ts',cf),aa=load('app/account-admin.ts',{...cf,'./http':http});
 const sent=[];const inv=load('app/invite-tg.ts',{...cf,'./http':http,'./telegram':{telegram:async(m,p)=>{sent.push(p);return true},site:()=>'https://rf.test'},'./telegram-login':{botUsername:()=>'rf_bot'},'./account-admin':aa});
 db.prepare("INSERT INTO accounts(id,email,name,role,created_at) VALUES (?,?,?,?,?)").run(aa.adminId,'a@x','Admin','admin',new Date().toISOString());
 const start=(chat,token,from={id:chat,first_name:'Aziz'})=>inv.handleTelegramInvite({message:{text:'/start inv_'+token,chat:{id:chat,type:'private'},from}});
 await assert.rejects(inv.createTelegramInvite(aa.adminId,'admin',''),e=>e.status===400,'never an admin invite');
 const {url}=await inv.createTelegramInvite(aa.adminId,'restaurant_owner','+998 90 111 22 33');const token=url.split('inv_')[1];
 assert.match(url,/^https:\/\/t\.me\/rf_bot\?start=inv_[A-Za-z0-9]{24}$/);assert.ok(!db.prepare('SELECT 1 FROM account_invites WHERE token_hash=?').get(token),'only the hash is stored');
 assert.equal(await start(501,token),'invite_accepted');const a=db.prepare("SELECT id,role,telegram_chat_id FROM accounts WHERE id='tg:501'").get();assert.equal(a.role,'restaurant_owner');assert.equal(a.telegram_chat_id,'501');
 assert.ok(sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url.includes('go=%2Fstats'));
 assert.equal(await start(502,token),'invite_invalid','one use only');
 // A courier invite to an existing Telegram customer.
 db.prepare("INSERT INTO accounts(id,email,name,role,created_at,telegram_chat_id) VALUES ('sb:c','c@x','C','customer',?, '600')").run(new Date().toISOString());
 const t2=(await inv.createTelegramInvite(aa.adminId,'courier','')).url.split('inv_')[1];assert.equal(await start(600,t2),'invite_accepted');const c=db.prepare("SELECT role,courier_approved FROM accounts WHERE id='sb:c'").get();assert.equal(c.role,'courier');assert.equal(c.courier_approved,1);
 // Expired; an admin chat is refused and the invite stays usable.
 const t3=(await inv.createTelegramInvite(aa.adminId,'florist','')).url.split('inv_')[1];db.prepare("UPDATE accounts SET telegram_chat_id='700' WHERE id=?").run(aa.adminId);
 assert.equal(await start(700,t3),'invite_failed');assert.equal(db.prepare("SELECT accepted_by FROM account_invites WHERE role='florist'").get().accepted_by,null);
 db.prepare("UPDATE account_invites SET expires_at='2000-01-01T00:00:00Z' WHERE role='florist'").run();assert.equal(await start(701,t3),'invite_invalid');
 assert.equal(await inv.handleTelegramInvite({message:{text:'/start',chat:{id:1,type:'private'},from:{id:1}}}),null,'other /start untouched');
 console.log('PASS Telegram invites: one-time hashed link, role on the opener’s Telegram account, used/expired/admin refused');
})().catch(e=>{console.error(e);process.exitCode=1});
