const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request,integrationDeps}=require('./harness.cjs');
// Stop-list (POST /api/manage menu_stock / menu_stock_all): the owner, manager and chef switch a dish off and
// on in one call; a waiter, a hostess or a stranger cannot; "Hammasini yoqish" puts every dish of that restaurant back on
// sale (and no other restaurant's); a stop-listed dish is refused by the quick order (checkout protection).
(async()=>{
 const sqlite=new DatabaseSync(':memory:');for(const file of fs.readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync('drizzle/'+file,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){const r=sqlite.prepare(sql).run(...args);return{meta:{changes:Number(r.changes)}}}}}};
 DB.batch=async ops=>{const out=[];for(const op of ops)out.push(await op.run());return out};let user=null;
 const http=load('app/http.ts',{'cloudflare:workers':{env:{DB}}}),geo=load('app/geo.ts',{'./http':http}),deps={'cloudflare:workers':{env:{DB}},'../../access':{identity:async()=>user},'../../http':{...http,throttle:async()=>{}},'../../plans':load('app/plans.ts',{'cloudflare:workers':{env:{DB}},'./http':http}),'../../geo':geo,'../../booking-rules':load('app/booking-rules.ts',{'./http':http}),'../../table-rules':load('app/table-rules.ts',{'./http':http})};Object.assign(deps,integrationDeps(deps['cloudflare:workers'].env,http));
 deps['../../account-admin']=load('app/account-admin.ts',{'cloudflare:workers':{env:{DB}},'./http':http});const manage=load('app/api/manage/route.ts',deps);
 const paid=new Date(Date.now()+30*86400000).toISOString();
 sqlite.prepare("INSERT INTO restaurants(id,name,owner_id,status,plan,paid_until) VALUES ('r1','Real','own','active','premium',?),('r2','Other','own2','active','premium',?)").run(paid,paid);
 sqlite.exec("INSERT INTO menu(id,restaurant_id,name,price,available) VALUES ('d1','r1','Osh',45000,1),('d2','r1','Somsa',12000,1),('d3','r1','Choy',5000,0),('x1','r2','Lagmon',30000,0)");
 for(const [id,role] of [['own','restaurant_owner'],['mgr','customer'],['wtr','customer'],['hst','customer'],['chf','customer'],['out','customer']])sqlite.prepare('INSERT INTO accounts(id,email,name,created_at,role) VALUES (?,?,?,?,?)').run(id,id+'@x',id,'now',role);
 sqlite.exec("INSERT INTO restaurant_staff(restaurant_id,user_id,role,created_by,created_at) VALUES ('r1','mgr','manager','own','now'),('r1','wtr','waiter','own','now'),('r1','hst','hostess','own','now'),('r1','chf','chef','own','now')");
 const post=async(who,b)=>{user=who;const r=await manage.POST(request('/api/manage',b));return {status:r.status,body:await r.json()}};
 const av=id=>sqlite.prepare('SELECT available FROM menu WHERE id=?').get(id).available;
 let r=await post({userId:'wtr',role:'customer'},{action:'menu_stock',restaurantId:'r1',id:'d1',available:false});assert.equal(r.status,403,'a waiter cannot edit the stop-list');assert.equal(av('d1'),1);
 r=await post({userId:'chf',role:'customer'},{action:'menu_stock',restaurantId:'r1',id:'d1',available:false});assert.equal(r.status,200,'a chef switches a dish off');assert.equal(av('d1'),0);
 r=await post({userId:'mgr',role:'customer'},{action:'menu_stock',restaurantId:'r1',id:'d1',available:true});assert.equal(r.status,200);assert.equal(av('d1'),1,'a manager puts it back');
 r=await post({userId:'own',role:'restaurant_owner'},{action:'menu_stock',restaurantId:'r1',id:'d2',available:false});assert.equal(r.status,200);assert.equal(av('d2'),0);
 r=await post({userId:'hst',role:'customer'},{action:'menu_stock',restaurantId:'r1',id:'d1',available:false});assert.equal(r.status,403,'a hostess cannot');assert.equal(av('d1'),1);
 r=await post({userId:'out',role:'customer'},{action:'menu_stock',restaurantId:'r1',id:'d1',available:false});assert.equal(r.status,403,'a stranger cannot');
 r=await post({userId:'chf',role:'customer'},{action:'menu_stock',restaurantId:'r1',id:'x1',available:true});assert.equal(r.status,404,'another restaurant’s dish');assert.equal(av('x1'),0);
 r=await post({userId:'wtr',role:'customer'},{action:'menu_stock_all',restaurantId:'r1'});assert.equal(r.status,403,'not the waiter');
 r=await post({userId:'mgr',role:'customer'},{action:'menu_stock_all',restaurantId:'r1'});assert.equal(r.status,200);assert.equal(r.body.changed,2);assert.deepEqual(['d1','d2','d3'].map(av),[1,1,1],'all of r1 back on sale');assert.equal(av('x1'),0,'r2 untouched');
 r=await post({userId:'hst',role:'customer'},{action:'menu_stock_all',restaurantId:'r1'});assert.equal(r.status,403);
 // The client side: sold-out cards are dimmed with the badge and no "+"; upsell / repeat skip them.
 // The waiter's bottom bar has no Stop-list; the route lets the chef in, not the waiter.
 const ui=fs.readFileSync('ui/restaurant.js','utf8');assert.match(ui,/if\(sr==='waiter'\)return \[\['zakazlar','Zakazlar'\],\['stollar','Stollar'\],\['qr','QR'\],\['account','Profil'\]\]/);assert.match(ui,/route==='stoplist'&&window\.RFStopList&&\(isOwnerUser\(\)\|\|\['manager','chef'\]/);
 const mvp=fs.readFileSync('public/mvp.js','utf8');
 assert.match(mvp,/soldOut: 'Bugun tugadi'/);assert.match(mvp,/soldOut: 'Нет в наличии'/);assert.match(mvp,/soldOut: 'Sold out'/);
 assert.match(mvp,/data-step="1" aria-label="\+ \$\{h\(m\.name\)\}" \$\{m\.available \? '' : 'disabled'\}/);assert.match(mvp,/menu\.filter\(\(m\) => m\.available && !inCart\.has\(m\.id\)\)/);assert.match(mvp,/repeatSkip/);
 console.log('PASS stop-list: owner / manager / chef toggle a dish, waiter, hostess and strangers refused, other restaurants untouched, "Hammasini yoqish" for one restaurant; client badge, disabled "+", upsell and repeat skip sold-out dishes');
})().catch(e=>{console.error(e);process.exitCode=1});
