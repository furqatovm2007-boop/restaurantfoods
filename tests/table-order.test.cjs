const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// 🪑 Table QR orders: POST /api/orders/quick with table: N — saved as fulfillment 'table' with "Stol #N", no fee,
// no map point, even when the restaurant does not deliver; the Telegram text names the table. Delivery unchanged.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB},cf={'cloudflare:workers':{env}},http=load('app/http.ts',cf),sent=[];
 const route=load('app/api/orders/quick/route.ts',{...cf,'../../../access':{identity:async()=>null},'../../../http':{...http,throttle:async()=>{}},'../../../phone-codes':load('app/phone-codes.ts',{'./http':http}),'../../../geo':load('app/geo.ts',{'./http':http}),'../../../guest-policy':{banned:async()=>false,guestKeys:()=>[],BAN_MESSAGE:'ban'},'../../../telegram':{telegram:async(_m,p)=>(sent.push(p.text),true),html:s=>String(s),restaurantChats:async()=>['chat'],prettyPhone:s=>s,site:()=>'https://x'},'../../../mvp':{SIMPLE_MVP_MODE:true},'../../../telegram-login':{issueSession:async()=>{}}});
 const cols=db.prepare('PRAGMA table_info(restaurants)').all().filter(c=>c.notnull&&c.dflt_value==null&&!c.pk).map(c=>c.name);
 const v={id:'r1',name:'Oqsaroy',owner_id:'own',status:'active',delivery_enabled:0,delivery_fee:9000};for(const c of cols)if(!(c in v))v[c]=/at$/.test(c)?new Date().toISOString():c==='tables'||c==='floors'?1:'x';
 db.prepare(`INSERT INTO restaurants (${Object.keys(v)}) VALUES (${Object.keys(v).map(()=>'?')})`).run(...Object.values(v));
 db.prepare("INSERT INTO menu (id,restaurant_id,name,price,available) VALUES ('m1','r1','Palov',30000,1)").run();
 const post=x=>route.POST(request('/api/orders/quick',{restaurantId:'r1',name:'Aziz',phone:'+998901234567',items:[{id:'m1',quantity:2}],...x}));
 let r=await post({table:5,comment:'tezroq'});assert.equal(r.status,201);let d=await r.json();
 assert.deepEqual([d.table,d.fee,d.total,d.payment],[5,0,60000,'pay_at_restaurant']);
 const o=db.prepare('SELECT fulfillment,delivery_address,delivery_fee,delivery_lat FROM orders WHERE id=?').get(d.id);
 assert.deepEqual({...o},{fulfillment:'table',delivery_address:'Stol #5 — tezroq',delivery_fee:0,delivery_lat:null});
 assert.match(sent[0],/Stoldan buyurtma — Stol #5/);assert.match(sent[0],/restoranda to‘lanadi/);
 assert.equal((await post({table:0})).status,400,'table number 1–500');assert.equal((await post({table:501})).status,400);
 assert.equal((await post({address:'Samarqand ko‘chasi 1'})).status,409,'delivery still needs delivery_enabled');
 console.log('PASS table QR order: fulfillment table, "Stol #N", no fee, pay at restaurant, works without delivery, bad numbers rejected');
})().catch(e=>{console.error(e);process.exitCode=1});
