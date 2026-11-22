const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Super admin rights: only the main administrator grants or takes them back, with the typed word ADMIN;
// never for the main admin, guests, suspended accounts or owners with restaurants; audited; identity follows.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},get args(){return args},first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{db.exec('BEGIN');try{for(const s of l)db.prepare(s.sql).run(...s.args);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const cf={'cloudflare:workers':{env:{DB}}},http=load('app/http.ts',cf),aa=load('app/account-admin.ts',{...cf,'./http':http});
 const MAIN=aa.adminId,now=new Date().toISOString();
 for(const [id,role,status] of [[MAIN,'admin','active'],['u1','customer','active'],['u2','admin','active'],['u3','customer','suspended'],['o1','restaurant_owner','active'],['guest:x','customer','active']])db.prepare("INSERT INTO accounts(id,email,name,role,status,created_at) VALUES (?,?,?,?,?,?)").run(id,id+'@x.uz',id,role,status,now);
 db.prepare("INSERT INTO restaurants(id,name,owner_id,status,tables,floors,booking_open,booking_close) VALUES ('r1','R','o1','active',5,1,'09:00','23:00')").run();
 const code=async p=>{try{await p;return 200}catch(e){return e.status||500}};const role=id=>db.prepare('SELECT role FROM accounts WHERE id=?').get(id).role;
 assert.equal(await code(aa.setAdmin('u2','u1',true,'ADMIN')),403,'another admin cannot grant');
 assert.equal(await code(aa.setAdmin(MAIN,'u1',true,'admin?')),400,'the typed word is required');
 assert.equal(await code(aa.setAdmin(MAIN,MAIN,false,'ADMIN')),403,'the main admin never changes');
 assert.equal(await code(aa.setAdmin(MAIN,'guest:x',true,'ADMIN')),400);assert.equal(await code(aa.setAdmin(MAIN,'u3',true,'ADMIN')),409);assert.equal(await code(aa.setAdmin(MAIN,'o1',true,'ADMIN')),409);
 await aa.setAdmin(MAIN,'u1',true,'ADMIN');assert.equal(role('u1'),'admin');
 assert.equal(await code(aa.assignRole(MAIN,'u1','courier')),403,'an admin is not changed by the plain role action');
 await aa.setAdmin(MAIN,'u1',false,'ADMIN');assert.equal(role('u1'),'customer');assert.ok(db.prepare("SELECT 1 FROM account_session_cutoffs WHERE user_id='u1'").get(),'sessions signed out');
 const log=db.prepare("SELECT action FROM admin_audit WHERE target_id='u1' ORDER BY created_at").all().map(r=>r.action);assert.ok(log.includes('admin-granted')&&log.includes('admin-revoked'));
 console.log('PASS admin rights: main admin only, typed ADMIN, guarded targets, audited, revoke signs out');
})().catch(e=>{console.error(e);process.exitCode=1});
