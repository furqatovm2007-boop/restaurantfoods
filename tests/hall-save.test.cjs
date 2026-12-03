const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// POST /api/tables { action: 'hall_save' } (app/hall-save.ts) — the full-screen 2D editor saves the whole hall at once
// on the real schema: new tables, moves, seats, Kabinka (meta kind 'vip'), removal (active = 0), number swaps without
// tripping the unique index, a removed number used again, "Stollar soni" grows; upcoming bookings protected (409);
// owner only; same columns as before (the guests' view is unchanged).
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=ON');
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async list=>{db.exec('BEGIN');try{for(const s of list)await s.run();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB},cw={'cloudflare:workers':{env}},http=load('app/http.ts',cw);
 const layout=load('app/hall-layout.ts',{...cw,'./http':http});
 const hs=load('app/hall-save.ts',{...cw,'./http':http,'./hall-layout':layout,'./geo':load('app/geo.ts',{'./http':http})});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const v={id:'r1',name:'Oqsaroy',owner_id:'own',status:'active',tables:3,floors:2};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?'2026-01-01':'x';db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v));
 const R=()=>db.prepare('SELECT id,floors,tables FROM restaurants WHERE id=?').get('r1');
 const rows=()=>db.prepare("SELECT id,number,floor,seats,x,y,shape,active FROM restaurant_tables WHERE restaurant_id='r1' ORDER BY number").all().map(r=>({...r}));
 // 1) A fresh hall: 4 tables (more than "Stollar soni" 3), one Kabinka, one round on floor 2.
 let res=await hs.saveHall(R(),{tables:[{number:1,floor:1,seats:4,x:20,y:20,kind:'rect'},{number:2,floor:1,seats:6,x:60,y:30,kind:'vip'},{number:3,floor:1,seats:2,x:30,y:70,kind:'round'},{number:4,floor:2,seats:12,x:50,y:50,kind:'rect'}]},'own');
 assert.deepEqual([res.count,res.seats],[4,24]);
 let t=rows();assert.deepEqual(t.map(r=>[r.number,r.floor,r.seats,r.shape,r.active]),[[1,1,4,'rectangle',1],[2,1,6,'rectangle',1],[3,1,2,'round',1],[4,2,12,'rectangle',1]]);
 assert.equal(R().tables,4,'"Stollar soni" grows with the hall');
 assert.equal((await layout.tableMetaOf('r1'))['2'].kind,'vip','Kabinka kept in the table meta');
 const id=n=>t.find(r=>r.number===n).id;
 // 2) Move + seats + swap numbers #1 #3 (unique index safe) + remove #4.
 res=await hs.saveHall(R(),{tables:[{id:id(1),number:3,floor:1,seats:5,x:25,y:25,kind:'rect'},{id:id(2),number:2,floor:1,seats:6,x:61,y:31,kind:'vip'},{id:id(3),number:1,floor:1,seats:2,x:30,y:70,kind:'round'}],removed:[id(4)]},'own');
 const t2=rows();assert.deepEqual(t2.map(r=>[r.number,r.seats,r.x,r.y,r.active]),[[1,2,30,70,1],[2,6,61,31,1],[3,5,25,25,1],[4,12,50,50,0]]);
 assert.equal(t2.find(r=>r.number===3).id,id(1),'the same row, renumbered');
 // 3) A new table with the removed number #4 brings that row back (no unique clash).
 const keep=t2.filter(r=>r.active).map(r=>({id:r.id,number:r.number,floor:r.floor,seats:r.seats,x:r.x,y:r.y,kind:r.shape==='round'?'round':'rect'}));
 await hs.saveHall(R(),{tables:[...keep,{number:4,floor:1,seats:8,x:80,y:80,kind:'rect'}]},'own');
 const back=rows().find(r=>r.number===4);assert.deepEqual([back.id,back.active,back.floor,back.seats],[id(4),1,1,8]);
 // 4) Upcoming booking on #2 for 6 guests: fewer seats, a new number or removal → 409, nothing changed.
 db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at) VALUES ('b1','r1','u','2999-01-01','19:00','21:00',2,6,'+998','confirmed','now')").run();
 const cur=()=>rows().filter(r=>r.active).map(r=>({id:r.id,number:r.number,floor:r.floor,seats:r.seats,x:r.x,y:r.y,kind:'rect'}));
 const before=JSON.stringify(rows());
 const tryIt=async(mut,re)=>{const list=cur();mut(list);await assert.rejects(hs.saveHall(R(),{tables:list.filter(Boolean),removed:list.removed||[]},'own'),re);assert.equal(JSON.stringify(rows()),before,'unchanged after refusal')};
 await tryIt(l=>{l.find(x=>x.number===2).seats=4},/6 kishilik bron/);
 await tryIt(l=>{l.find(x=>x.number===2).number=9},/faol bron/);
 await tryIt(l=>{const i=l.findIndex(x=>x.number===2);l.removed=[l[i].id];l.splice(i,1)},/olib tashlab bo/);
 // 5) Bad input: duplicate numbers, a table of another restaurant, seats above 30.
 await assert.rejects(hs.saveHall(R(),{tables:[{number:1,floor:1,seats:4,x:1,y:1},{number:1,floor:1,seats:4,x:5,y:5}]},'own'),/takrorlangan/);
 await assert.rejects(hs.saveHall(R(),{tables:[{id:'other',number:1,floor:1,seats:4,x:1,y:1}]},'own'),/tegishli emas/);
 await assert.rejects(hs.saveHall(R(),{tables:[{number:1,floor:1,seats:31,x:1,y:1}]},'own'),/./);
 // Positions are clamped to 4–96 like the other save paths.
 await hs.saveHall(R(),{tables:cur().map(x=>x.number===1?{...x,x:-50,y:500}:x)},'own');const one=rows().find(r=>r.number===1);assert.deepEqual([one.x,one.y],[0,100],'clamped to the hall (the editor keeps the footprint inside)');
 // v2: rotation (table meta), zone names + a new zone (restaurants.floors), landmarks incl. the VIP area, own 360° photo.
 const live=rows().filter(r=>r.active).map(r=>({id:r.id,number:r.number,floor:r.floor,seats:r.seats,x:r.x,y:r.y,kind:'rect'}));
 live[0].rot=90;live[0].viewUrl='/api/media?key=photos%2F11111111-1111-1111-1111-111111111111.jpg';
 res=await hs.saveHall(R(),{floors:3,zones:{'1':'Asosiy zal','3':'Teras','9':'too far'},scene:[{id:'k1',type:'entrance',floor:1,x:50,y:95},{id:'v1',type:'vip',floor:3,x:40,y:40}],tables:[...live,{number:7,floor:3,seats:4,x:30,y:30,kind:'vip',rot:90},{number:8,floor:1,seats:2,x:70,y:20,kind:'round',rot:90}]},'own');
 assert.equal(res.floors,3);assert.equal(R().floors,3,'a new zone raises the floor count');
 const meta=await layout.tableMetaOf('r1');assert.equal(meta[String(live[0].number)].rot,90);assert.equal(meta['7'].kind+'/'+meta['7'].rot,'vip/90');assert.equal(meta['8'].rot,0,'a round table never rotates');
 assert.equal(db.prepare('SELECT view_url FROM restaurant_tables WHERE id=?').get(live[0].id).view_url,'/api/media?key=photos%2F11111111-1111-1111-1111-111111111111.jpg','own 360° photo saved');
 assert.equal(JSON.stringify(await layout.zonesOf('r1')),JSON.stringify({'1':'Asosiy zal','3':'Teras'}),'zone names (out-of-range dropped)');
 assert.equal((await layout.sceneOf('r1')).map(m=>m.type+'@'+m.floor).join(),'entrance@1,vip@3','landmarks incl. the VIP area');
 await assert.rejects(hs.saveHall(R(),{tables:[],scene:[{type:'pool',floor:1,x:1,y:1}]},'own'),/turi/,'unknown landmark refused');
 await assert.rejects(hs.saveHall(R(),{tables:[{...live[0],viewUrl:'javascript:alert(1)'}]},'own'),/./,'bad 360° link refused');
 // v3: square tables and booths, 45° steps (tables and landmarks), doors / music / kitchen / restroom / cashier / kids /
 // stairs / column / wall, and the hall's real size in metres.
 {
  const cur=rows().filter(r=>r.active).map(r=>({id:r.id,number:r.number,floor:r.floor,seats:r.seats,x:r.x,y:r.y,kind:'rect'}));
  const add=[{number:21,floor:1,seats:4,x:20,y:80,kind:'square',rot:45},{number:22,floor:1,seats:6,x:40,y:80,kind:'booth',rot:135},{number:23,floor:1,seats:4,x:60,y:80,kind:'rect',rot:400},{number:24,floor:1,seats:4,x:80,y:80,kind:'round',rot:45}];
  const types=['door','music','kitchen','wc','cashier','kids','stairs','column','wall','plant'];
  res=await hs.saveHall(R(),{width:30,length:10,scene:types.map((type,i)=>({id:'n'+i,type,floor:1,x:10+i*8,y:50,rot:i*45})),tables:[...cur,...add]},'own');
  assert.deepEqual([res.width,res.length],[30,10]);const rr=db.prepare("SELECT hall_width,hall_length FROM restaurants WHERE id='r1'").get();assert.deepEqual([rr.hall_width,rr.hall_length],[30,10],'the hall size in metres saved');
  const m=await layout.tableMetaOf('r1');
  assert.equal(m['21'].kind+'/'+m['21'].rot,'square/45');assert.equal(m['22'].kind+'/'+m['22'].rot,'booth/135');assert.equal(m['23'].rot,45,'400° → 45° (45° steps, wraps)');assert.equal(m['24'].rot,0,'round never turns');
  assert.equal(db.prepare("SELECT shape FROM restaurant_tables WHERE restaurant_id='r1' AND number=21").get().shape,'rectangle');
  const sc=await layout.sceneOf('r1');assert.equal(sc.map(x=>x.type).join(),types.join(),'every new landmark kind');assert.equal(sc.map(x=>x.rot).join(),'0,45,90,135,180,225,270,315,0,45','landmark rotation');
  await assert.rejects(hs.saveHall(R(),{tables:[],width:1,length:10},'own'),/2–300 metr/,'a hall below 2 m refused');
  await assert.rejects(hs.saveHall(R(),{tables:[],width:20},'own'),/metr/,'both sides needed');
  const ed2=fs.readFileSync('public/hall-editor.js','utf8');
  for(const k of ['Kvadrat','Kabina','VIP kabina','Eshik','Musiqa / DJ','Oshxona','Hojatxona','Kassa','Bolalar burchagi','Zinapoya','Ustun','Devor / to‘siq','Zal o‘lchami','1 katak = ${n} m','Aylantirish 45°'])assert.ok(ed2.includes(k),k);
  assert.match(ed2,/const aspect = \(\) => \(st\.width > 0 && st\.length > 0 \? Math\.max\(0\.2, Math\.min\(5, st\.width \/ st\.length\)\) : 0\.8\);/,'a 30 × 10 m hall is drawn 3:1');
  assert.match(ed2,/\.\.\.\(sized\(\) \? \{ width: st\.width, length: st\.length \} : \{\}\)/);
  const hp=fs.readFileSync('public/hall-plan.js','utf8');assert.match(hp,/Math\.max\(200, Math\.min\(5000, \(W \* l\) \/ w\)\)/,'guest map keeps long proportions');assert.match(hp,/if \(kind === 'square'\)/);assert.match(hp,/if \(kind === 'booth'\)/);assert.match(hp,/r = rotOf\(s\.rot\)/);assert.match(hp,/<g transform="rotate\(\$\{r\}\)">/);
 }
 // The older 2D constructor saves landmarks only: the zone names stay.
 await layout.saveScene('r1',[],'own');assert.equal(JSON.stringify(await layout.zonesOf('r1')),JSON.stringify({'1':'Asosiy zal','3':'Teras'}));
 // The route: owner only (the waiter / chef cannot rearrange the hall).
 const src=fs.readFileSync('app/api/tables/route.ts','utf8');
 assert.match(src,/const \{r\}=await restaurantAccess\(restaurantId,u,\['live','served'\]\.includes\(b\.action\)\?'waiter':'owner'\);/);
 assert.match(src,/if\(b\.action==='hall_save'\)return json\(await saveHall\(r,b,u!\.userId\)\);/);
 // The page: Step 2 is the card; the inline map and the stacked seat list only as a fallback.
 const ui=fs.readFileSync('ui/tables.js','utf8');assert.match(ui,/if\(window\.RFHallEditor\)\{window\.RFHallEditor\.entry\(host,r,d,/);
 const ed=fs.readFileSync('public/hall-editor.js','utf8');
 for(const s of ['2D zalni kirgizing','2D zalni tahrirlash','Настроить 2D-зал','Set up 2D Hall','Necha kishilik?','На сколько персон?','How many seats?',"Tayyor",'Готово','Done','Surish uchun stolni bosib turing · Tahrirlash uchun bosing','Aylantirish','Nusxalash','360° rasm','Orientir','Kirish','Deraza','Sahna','VIP hudud','Asosiy zal','Teras','Kabinkalar'])assert.ok(ed.includes(s),s);
 assert.match(ed,/GRID = 2\.5/);assert.match(ed,/HISTORY = 10/);assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ed),'no emoji in the editor');
 assert.match(ed,/const PILLS = \[2, 4, 5, 6, 8, 10, 12\];/);assert.match(ed,/setPointerCapture/);assert.match(ed,/navigator\.vibrate\?\.\(15\)/);
 console.log('PASS hall save: square tables and booths, 45° rotation of tables and landmarks, doors / music / kitchen / restroom / cashier / kids / stairs / column / wall, hall size in metres; rotation, zones (+ new zone), landmarks incl. VIP area, own 360° photo; whole hall in one batch (new, move, seats, Kabinka, removal, #1#3 swap, removed number reused, table count grows, positions clamped), bookings protected (409, unchanged), bad input refused, owner only; Step 2 card + localized full-screen editor');
})().catch(e=>{console.error(e);process.exitCode=1});
