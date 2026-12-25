const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite');
// Pre-launch audit: double-booking guards (atomic insert + D1 triggers + reference SQL), the 409 message and its
// translations, the client refresh on 409, the walk-in warning for a booking within 60 minutes, the payment safety
// net (call / Telegram help), Tashkent time (23:30 cron = 18:30 UTC), zero pictographs.
const read=f=>fs.readFileSync(f,'utf8');
const fresh=()=>{const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(read('drizzle/'+f));db.exec("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('u','u@x','U','now','customer');INSERT INTO restaurants(id,name,owner_id,status) VALUES ('r','R','u','active')");return db};
const ins=(db,id,table,slot,end,merged=null)=>db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,merged_table,guests,phone,status,created_at) VALUES (?,?,?,?,?,?,?,?,2,'+998901234567','pending','now')").run(id,'r','u','2026-12-31',slot,end,table,merged);

// 1. The D1 trigger refuses an overlapping booking on the same table, whatever code path writes it.
let db=fresh();ins(db,'a',3,'19:00','21:00');
assert.throws(()=>ins(db,'b',3,'20:00','22:00'),/booking_overlap/,'same table, overlapping time');
ins(db,'c',3,'21:00','23:00');ins(db,'d',4,'19:30','21:30');

// 2. The atomic conditional insert used by POST /api/bookings(/quick): the second of two same-second requests inserts nothing.
const end="CASE WHEN end_slot<>'' THEN CAST(substr(end_slot,1,2) AS INTEGER)*60+CAST(substr(end_slot,4,2) AS INTEGER) ELSE CAST(substr(slot,1,2) AS INTEGER)*60+CAST(substr(slot,4,2) AS INTEGER)+120 END";
const atomic=(db,id)=>{try{return Number(db.prepare(`INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at) SELECT ?,'r','u','2026-12-31','12:00','14:00',7,2,'+998901234567','pending','now' WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE restaurant_id='r' AND date='2026-12-31' AND (table_number=7 OR merged_table=7) AND status IN ('pending','confirmed') AND CAST(substr(slot,1,2) AS INTEGER)*60+CAST(substr(slot,4,2) AS INTEGER)<840 AND (${end})>720)`).run(id).changes)}catch(e){return /booking_overlap/.test(e.message)?0:-1}};
assert.deepEqual([atomic(db,'g1'),atomic(db,'g2')],[1,0],'exactly one of two simultaneous requests wins');
for(const f of ['app/api/bookings/route.ts','app/api/bookings/quick/route.ts'])assert.match(read(f),/SELECT [?,']+.*WHERE NOT EXISTS \(SELECT 1 FROM bookings WHERE restaurant_id=\? AND date=\?/,f+' inserts atomically');

// 3. Reference SQL: joined tables and bookings past midnight are refused too.
db=fresh();db.exec(read('docs/sql/booking-overlap.reference.sql').replace(/^--.*$/gm,''));
ins(db,'m',5,'19:00','21:00',6);
assert.throws(()=>ins(db,'n',6,'20:00','22:00'),/booking_overlap/,'table 6 is joined to booking m');
assert.throws(()=>ins(db,'o',8,'20:00','21:00',5),/booking_overlap/,'joining an occupied table');
ins(db,'p',9,'23:00','01:00');assert.throws(()=>ins(db,'q',9,'23:30','00:30'),/booking_overlap/,'ends after midnight');
ins(db,'s',6,'21:00','23:00');
db.prepare("UPDATE bookings SET checked_in_at='now' WHERE id='m'").run();

// 4. One clear 409 message, translated; maps refresh on it.
const MSG='Bu stol ayni vaqtda boshqa mehmon tomonidan band qilindi. Boshqa stol yoki vaqtni tanlang.';
assert.ok(read('app/api/bookings/route.ts').includes(MSG)&&read('app/api/bookings/quick/route.ts').includes(MSG));
const msgs=JSON.parse(read('public/locales/messages.json'));assert.ok(msgs[MSG].ru&&msgs[MSG].en);
assert.match(read('ui/restaurant.js'),/response\.status===409&&\/\^\\\/api\\\/bookings\/\.test\(path\)&&data\?\.restaurantId\)dispatchEvent\(new CustomEvent\('rf:tables-changed',\{detail:\{restaurantId:data\.restaurantId,force:true\}\}\)\)/);
assert.match(read('ui/tables.js'),/if\(e\.detail\?\.force\)\{reload\(\);return\}/);
assert.match(read('public/mvp.js'),/if \(err\.status === 409\) ctx\.reload\?\.\(\);/);

// 5. Server errors seen by guests and staff all have RU and EN (machine codes like TELEGRAM_PHONE excepted).
const untranslated=[];for(const f of require('node:child_process').execSync("git ls-files 'app/*.ts' 'app/**/*.ts'",{encoding:'utf8'}).trim().split('\n'))for(const m of read(f).matchAll(/ApiError\(\d{3}, ?'([^'$`]{6,})'\)/g))if(!/^[A-Z_]+$/.test(m[1])&&!(msgs[m[1]]?.ru&&msgs[m[1]]?.en))untranslated.push(f+': '+m[1]);
assert.deepEqual(untranslated,[],'every server message has RU and EN');

// 6. "+ Offline zakaz": a booking within 60 minutes warns and asks before seating a walk-in.
const wk=read('public/walkin.js');
assert.match(wk,/return b && !b\.checkedIn && b\.startsIn <= 60 \? b : null;/);assert.match(wk,/if \(mode !== 'add' && !okToSeat\(\)\) return;/);assert.match(wk,/if \(!okToSeat\(\)\) return;/);
assert.equal((wk.match(/soonWarn: \(t, m\)/g)||[]).length,3,'uz/ru/en');assert.equal((wk.match(/soonAsk: \(t\)/g)||[]).length,3);

// 7. Payment safety net: restaurant call + Telegram help on the 20-minute screen and on expired bookings.
const mvp=read('public/mvp.js');
for(const k of ['callRest','helpTg'])assert.equal((mvp.match(new RegExp(k+": '",'g'))||[]).length,3,k+' in uz/ru/en');
assert.match(mvp,/data-countdown="\$\{h\(pay\.until\)\}"><\/p>\$\{helpRow\(pay\.help\?\.phone, pay\.help\?\.support \|\| me\(\)\?\.supportTelegram\)\}/);
assert.match(mvp,/b\.deposit_status === 'expired' \? helpRow\(b\.restaurant_phone, me\(\)\?\.supportTelegram\)/);
assert.match(mvp,/href="tel:\$\{h\(tel\)\}"/);assert.match(read('app/p2p.ts'),/export async function payHelp\(bookingId: string\)/);
assert.match(read('app/api/bookings/quick/route.ts'),/help: await payHelp\(id\)/);assert.match(read('app/api/bookings/p2p/route.ts'),/help: await payHelp\(id\)/);

// 8. Tashkent time: the owners' report at 23:30 UTC+5 = 18:30 UTC; deadlines stored as UTC ISO and shown in Tashkent.
assert.match(read('app/daily-report.ts'),/REPORT_CRON = '30 18 \* \* \*'/);assert.match(read('vite.config.ts'),/crons: \["\*\/5 \* \* \* \*", "30 18 \* \* \*"\]/);
assert.match(read('app/p2p.ts'),/until: new Date\(s\.until\)\.toISOString\(\)/);
assert.match(read('app/booking-rules.ts'),/Date\.parse\(date\+'T'\+slot\+':00\+05:00'\)/);

// 9. Zero pictographs (Extended_Pictographic; the copyright sign is allowed) in UI, language files and Telegram templates.
const files=require('node:child_process').execSync("git ls-files 'app/*.ts' 'app/**/*.ts' 'ui/*.js' 'public/*.js' 'public/locales/*.json'",{encoding:'utf8'}).trim().split('\n').filter(f=>!/vendor|three|draco|menu-book/.test(f));
const pict=[];for(const f of files){const h=[...new Set(read(f).match(/\p{Extended_Pictographic}/gu)||[])].filter(c=>c!=='©');if(h.length)pict.push(f+' '+h.join(''))}
assert.deepEqual(pict,[],'no emoji');
console.log('PASS pre-launch audit: atomic booking + triggers (joined tables, midnight), 409 text + RU/EN + map refresh, server messages translated, walk-in 60-min warning, payment help buttons, Tashkent cron, zero emoji');
