const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite');
// 🧹 scripts/reset_to_production.sql, run for real on the full D1 schema (every migration, foreign keys ON like D1)
// with a row in every table: without the right admin Telegram ID it stops at the guard and nothing changes (also when a
// run goes on past the error, statement by statement); with it, every restaurant / order / user / session is gone,
// the admin and the platform configuration stay, triggers survive, and no table of the schema is forgotten.
const SQL=fs.readFileSync('scripts/reset_to_production.sql','utf8');
assert.equal(SQL.split('REPLACE_WITH_ADMIN_TELEGRAM_ID').length-1,1,'the placeholder appears exactly once (a find-and-replace cannot miss it)');
const ADMIN='sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe',ADMIN_TG='5550001';
const KEEP=['admin_audit','blog_posts','revoked_sessions','app_settings','accounts','payment_cards','telegram_sessions','persistent_sessions','account_session_cutoffs'];
function fresh(){
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 db.exec('PRAGMA foreign_keys=ON');
 const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name);
 const fill=(t,v)=>{const cols=db.prepare(`PRAGMA table_info("${t}")`).all();for(const c of cols)if(!(c.name in v)&&c.notnull&&c.dflt_value==null)v[c.name]=c.pk?'x-'+t:/^(id|.*_id)$/.test(c.name)?'x':/at$|_ms$|expires/.test(c.name)?1:/int|real|num/i.test(c.type)?1:'x';if(cols.some(c=>c.name==='id')&&!('id' in v))v.id=t+'-1';db.prepare(`INSERT INTO "${t}" (${Object.keys(v).map(k=>'"'+k+'"')}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v))};
 fill('accounts',{id:ADMIN,email:'a@x',name:'Admin',created_at:'now',role:'admin',telegram_chat_id:ADMIN_TG});
 fill('accounts',{id:'tg:9',email:'',name:'Mijoz',created_at:'now',role:'customer',telegram_chat_id:'9'});
 fill('accounts',{id:'sb:owner',email:'o@x',name:'Owner',created_at:'now',role:'restaurant_owner',telegram_chat_id:'8'});
 fill('restaurants',{id:'r1',name:'Amanda',owner_id:'sb:owner',status:'active'});fill('restaurants',{id:'rf-demo-amanda',name:'DEMO',owner_id:ADMIN,status:'active',is_demo:1});
 const withR=new Set(db.prepare("SELECT m.name FROM sqlite_master m, pragma_foreign_key_list(m.name) f WHERE m.type='table' AND f.\"table\"='restaurants'").all().map(r=>r.name));
 fill('bookings',{id:'b1',restaurant_id:'r1',user_id:'tg:9'});fill('deposits',{id:'d1',restaurant_id:'r1',booking_id:'b1'});
 for(const t of tables)if(!['accounts','restaurants','bookings','deposits'].includes(t)){try{fill(t,withR.has(t)?{restaurant_id:'r1'}:{})}catch(e){throw new Error(t+': '+e.message)}}
 // Sessions and settings of both kinds.
 db.prepare("INSERT INTO telegram_sessions(token_hash,user_id,expires_at,created_at) VALUES ('ha',?,9,1),('hc','tg:9',9,1)").run(ADMIN);
 db.prepare("INSERT INTO persistent_sessions(token_hash,user_id,session_key,started_at,expires_at) VALUES ('pa','4fcd0d25-6ec1-4e10-a15f-8005d683edfe','k',1,9),('pc','owner','k2',1,9)").run();
 for(const k of ['openai_key','ai_engine','tg:setup','tg:sync-old-users:v2','health:last','tglang:'+ADMIN_TG,'tglang:9','kds:o1','hpin:o1','courier_online:tg:9','promos:platform','hall3d-leads','dailyrep:r1','tgkbd-gone:9'])db.prepare("INSERT OR REPLACE INTO app_settings(key,value,updated_at,updated_by) VALUES (?,'v','now','t')").run(k);
 return {db,tables};
}
const count=(db,t)=>db.prepare(`SELECT COUNT(*) n FROM "${t}"`).get().n;
const snapshot=(db,tables)=>Object.fromEntries(tables.map(t=>[t,count(db,t)]));
(async()=>{
 // Every table of the schema is either cleared by the script or deliberately kept.
 {const {tables}=fresh();for(const t of tables)assert.ok(new RegExp('DELETE FROM '+t+'\\b').test(SQL)||KEEP.includes(t),'table not covered by the reset: '+t)}
 // 1) Placeholder not replaced / wrong ID: stops at the guard, nothing changed.
 for(const id of ['REPLACE_WITH_ADMIN_TELEGRAM_ID','123']){
  const {db,tables}=fresh(),before=snapshot(db,tables);
  assert.throws(()=>db.exec(SQL.replace('REPLACE_WITH_ADMIN_TELEGRAM_ID',id)),/overflow/,'guard error');
  const after=snapshot(db,tables);delete after._rf_reset_admin;
  assert.deepEqual(after,before,'nothing deleted with '+id);
 }
 // 2) A console that goes on past an error: statement by statement, errors ignored — still nothing deleted.
 {const {db,tables}=fresh(),before=snapshot(db,tables);
  const stmts=SQL.replace(/^\s*--.*$/gm,'').split(/;\s*\n/).map(s=>s.trim()).filter(Boolean);
  let errors=0;for(const s of stmts){try{db.exec(s)}catch{errors++}}
  assert.ok(errors>=1);const after=snapshot(db,tables);assert.deepEqual(after,before,'second lock: every DELETE is guarded')}
 // 3) The right admin Telegram ID: the reset.
 {const {db,tables}=fresh();
  const out=[];const orig=db.prepare.bind(db);
  db.exec(SQL.replace('REPLACE_WITH_ADMIN_TELEGRAM_ID',ADMIN_TG));
  for(const t of ['restaurants','restaurant_tables','menu','bookings','deposits','orders','reviews','waitlist','restaurant_staff','promo_codes','table_orders','service_requests','flowers','flower_orders','telegram_logins','pos_products'])assert.equal(count(db,t),0,t+' emptied');
  assert.deepEqual(db.prepare('SELECT id,role FROM accounts').all().map(r=>({...r})),[{id:ADMIN,role:'admin'}],'users = 1, the admin');
  assert.deepEqual(db.prepare('SELECT user_id FROM telegram_sessions').all().map(r=>r.user_id),[ADMIN],'admin stays signed in');
  assert.deepEqual(db.prepare('SELECT token_hash FROM persistent_sessions').all().map(r=>r.token_hash),['pa']);
  const keys=db.prepare('SELECT key FROM app_settings ORDER BY key').all().map(r=>r.key);
  // ('x-app_settings' is the generic filler row: a key without ':' is a platform-wide setting and stays.)
  assert.deepEqual(keys,['ai_engine','health:last','openai_key','tg:setup','tg:sync-old-users:v2','tglang:'+ADMIN_TG,'x-app_settings'],'platform configuration kept, everything per user / order / restaurant gone');
  assert.equal(count(db,'admin_audit'),1,'audit trail kept');assert.ok(count(db,'blog_posts')>0,'blog posts (platform content, seeded by the migrations) kept');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='trigger'").get().n,7,'triggers kept');
  assert.ok(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='_rf_reset_admin'").get(),'helper table dropped');
  // Idempotent: a second run is fine.
  db.exec(SQL.replace('REPLACE_WITH_ADMIN_TELEGRAM_ID',ADMIN_TG));assert.equal(count(db,'accounts'),1);
 }
 // The Supabase part keeps the admin, is one transaction and aborts when the admin is missing.
 const sb=fs.readFileSync('scripts/reset_to_production.supabase.sql','utf8');
 assert.match(sb,/^begin;$/m);assert.match(sb,/raise exception 'RESET ABORTED/);assert.match(sb,/delete from auth\.users where id <> '4fcd0d25-6ec1-4e10-a15f-8005d683edfe';/);assert.match(sb,/update public\.rf_demo_settings set enabled = false;/);assert.match(sb,/^commit;$/m);
 console.log('PASS production reset (D1): every table covered, guard stops on a missing / wrong admin Telegram ID with nothing deleted (also when errors are skipped), the reset leaves only the admin + platform config, triggers kept, idempotent; Supabase part guarded');
})().catch(e=>{console.error(e);process.exitCode=1});
