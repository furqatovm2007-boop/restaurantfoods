const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// 🔄 Stale sign-in after the pre-launch reset (app/session-reset.ts): a Telegram cookie whose session / account is
// gone, or a refresh cookie whose persistent session is gone, is stale → /api/me clears the cookies and answers
// 401 { code: 'SESSION_RESET' }; a live session or a normal renewable expiry is not; the page wipes the old user's
// stored data (display preferences stay) and opens a fresh Telegram sign-in.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 let jar=new Map();const setCalls=[];const cookies=async()=>({get:n=>jar.has(n)?{value:jar.get(n)}:undefined,set:(n,v,o)=>{setCalls.push([n,v,o?.maxAge]);if(v)jar.set(n,v);else jar.delete(n)}});
 const sr=load('app/session-reset.ts',{'cloudflare:workers':{env:{DB}},'next/headers':{cookies}});
 const sha=async t=>require('crypto').createHash('sha256').update(t).digest('hex');
 const TG='t'.repeat(40),RF='refresh-token-abc';
 assert.equal(await sr.staleSession(),false,'no cookies: just a guest');
 // A live Telegram session with its account: not stale.
 db.prepare("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('tg:1','','A','now','customer')").run();
 db.prepare('INSERT INTO telegram_sessions(token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)').run(await sha(TG),'tg:1',Date.now()+864e5,Date.now());
 jar=new Map([['__Host-rf-tg',TG]]);assert.equal(await sr.staleSession(),false,'live session');
 // The reset deleted the account (and the session): stale.
 db.exec("DELETE FROM accounts WHERE id='tg:1'");assert.equal(await sr.staleSession(),true,'account gone');
 db.exec('DELETE FROM telegram_sessions');assert.equal(await sr.staleSession(),true,'session gone');
 // Supabase: a refresh cookie whose persistent session still exists is renewable, not stale; gone → stale.
 jar=new Map([['__Host-rf-refresh',RF],['__Host-rf-access','x.y.z']]);
 db.prepare('INSERT INTO persistent_sessions(token_hash,user_id,session_key,started_at,expires_at) VALUES (?,?,?,?,?)').run(await sha(RF),'u1','k',Date.now(),Date.now()+864e5);
 assert.equal(await sr.staleSession(),false,'expired access + live refresh → renew as before');
 db.exec('DELETE FROM persistent_sessions');assert.equal(await sr.staleSession(),true,'refresh session gone');
 // All three sign-in cookies are removed.
 jar=new Map([['__Host-rf-tg',TG],['__Host-rf-access','a'],['__Host-rf-refresh','r']]);setCalls.length=0;await sr.clearSessionCookies();
 assert.deepEqual(setCalls.map(c=>c[0]).sort(),['__Host-rf-access','__Host-rf-refresh','__Host-rf-tg']);assert.ok(setCalls.every(c=>c[1]===''&&c[2]===0));assert.equal(jar.size,0);
 // /api/me: only when nobody is signed in and the cookie is stale → 401 SESSION_RESET with the cookies cleared.
 const me=fs.readFileSync('app/api/me/route.ts','utf8');
 assert.match(me,/if\(!user\)\{[^\n]*\n?if\(await staleSession\(\)\.catch\(\(\)=>false\)\)\{await clearSessionCookies\(\);return Response\.json\(\{user:null,code:SESSION_RESET,error:SESSION_RESET\},\{status:401,headers:privateHeaders\}\)\}/);
 // The page: SESSION_RESET → sessionReset() (old user data gone, preferences kept, fresh Telegram sign-in), /api/me → guest.
 const ui=fs.readFileSync('ui/restaurant.js','utf8');
 assert.match(ui,/if\(response\.status===401&&value\?\.code==='SESSION_RESET'\)\{sessionReset\(\);if\(path==='\/api\/me'\)return \{user:null,reset:true\}\}/);
 assert.match(ui,/const RESET_KEEP=new Set\(\['rf-theme','rf-language'/);assert.match(ui,/window\.RFTgAuth\?\.open\?\.\(\)/);
 assert.ok(!/localStorage\.setItem\([^)]*(token|jwt|access)/i.test(ui),'no auth token in localStorage');
 console.log('PASS session reset: stale Telegram / refresh cookies detected (live and renewable sessions are not), all sign-in cookies cleared, /api/me 401 SESSION_RESET, page wipes the old user’s data and opens a fresh Telegram sign-in');
})().catch(e=>{console.error(e);process.exitCode=1});
