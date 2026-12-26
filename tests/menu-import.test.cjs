const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load,request}=require('./harness.cjs');
// "Rasmdan menyu yuklash" (app/menu-import.ts, /api/manage/menu-import): price formats, category mapping, owner /
// manager / admin only, Gemini (or OpenAI) structured output, unreadable photos, one bulk insert without duplicates.
(async()=>{
 const mi=load('app/menu-import.ts',{});
 for(const [raw,want] of [['45 000',45000],['45.000',45000],['45,000',45000],["45'000",45000],['45 000 so‘m',45000],['45 ming',45000],['45,5 ming',45500],['45k',45000],['45K',45000],['45 тыс',45000],['45 т.',45000],['45 тыс. сум',45000],['1.250.000',1250000],['1,2 mln',1200000],['45',45000],['45 000,00',45000],['38 000 сум',38000],[45000,45000],['',0],['narxi yo‘q',0],['0',0]])assert.equal(mi.parsePrice(raw),want,String(raw));
 for(const [raw,want] of [['Salatlar','Salatlar'],['САЛАТЫ','Salatlar'],['Горячие блюда','Issiq taomlar'],['Main dishes','Issiq taomlar'],['Шашлык','Shashlik'],['Kabob','Shashlik'],['Супы','Birinchi taomlar'],['Desserts','Desertlar'],['Напитки','Ichimliklar'],['Чай и кофе','Issiq ichimliklar'],['Pizza','Pitsa'],['???','Boshqalar'],['','Boshqalar']])assert.equal(mi.mapCategory(raw),want,raw);
 assert.equal(mi.mapCategory('Горячие блюда',['Ikkinchi taomlar']),'Ikkinchi taomlar','the restaurant’s own section name wins');
 assert.equal(mi.readDishes({readable:true,items:[{name:'',price_text:'1'},{name:'•  Osh',category:'Milliy taomlar',price_text:'45 ming',description:'350g'},{name:'Osh',category:'x',price_text:'45 000',description:''},{name:'123',price_text:'1'}]}).length,1,'empty / numeric names and duplicates dropped');
 assert.equal(mi.readDishes({readable:true,items:[]}),null);
 assert.equal(JSON.stringify(mi.extractJson('```json\n{"readable":true,"items":[]}\n```')),'{"readable":true,"items":[]}','```json fences stripped');
 assert.equal(JSON.stringify(mi.extractJson('Here it is: {"a":1} thanks')),'{"a":1}');assert.equal(mi.extractJson('no json'),null);
 assert.equal(JSON.stringify(mi.cleanImage({data:'data:image/jpg;base64,QUJD RA=='})),'{"mimeType":"image/jpeg","data":"QUJDRA=="}','data: prefix dropped, type from it');
 assert.equal(mi.cleanImage({mimeType:'image/gif',data:'QUJD'}),null);
 const gb=mi.geminiBody([{mimeType:'image/jpeg',data:'QUJD'}],mi.prompt(['Ikkinchi taomlar']),mi.MENU_SCHEMA);assert.ok(Array.isArray(gb.generationConfig.responseSchema.required)&&Array.isArray(gb.generationConfig.responseSchema.properties.kind.enum));assert.ok(!JSON.stringify(gb).includes('additionalProperties'));assert.equal(gb.generationConfig.responseMimeType,'application/json');assert.equal(gb.generationConfig.responseSchema.type,'OBJECT');assert.equal(gb.contents[0].parts[1].inline_data.mime_type,'image/jpeg');assert.match(gb.contents[0].parts[0].text,/Ikkinchi taomlar/);

 // Pictures: odd boxes refused, one picture claimed by two dishes goes to neither; two readings compared.
 assert.deepEqual([[10,10,300,300],[10,10,20,300],[0,0,1000,1000],[1,2,3],[300,10,10,300],null].map(b=>!!mi.readBox(b)),[true,false,false,false,false,false]);
 {const box=[0,0,300,300],d=mi.readDishes({items:[{name:'Osh',price_text:'45 000',photo_box:box},{name:'Manti',price_text:'30 000',photo_box:[10,10,310,310]},{name:'Somsa',price_text:'8 000',photo_box:[400,0,700,300]}]});assert.equal(JSON.stringify(d.map(x=>x.box&&x.box[0])),'[null,null,400]');
  const c=mi.crossCheck(d,mi.readDishes({items:[{name:'OSH',price_text:'45 000'},{name:'Manti',price_text:'80 000'},{name:'Lag‘mon',price_text:'35 000'}]}));assert.equal(JSON.stringify(c.map(x=>[x.name,x.check||'ok'])),JSON.stringify([['Osh','ok'],['Manti','price'],['Somsa','name'],['Lag‘mon','name']]));assert.equal(mi.crossCheck(d,null).some(x=>x.check),false)}
 assert.deepEqual(JSON.parse(JSON.stringify(mi.readMatches({results:[{image:0,dishes:[1,1,9,-1],clean:true},{image:2,dishes:[0],clean:true},{image:2,dishes:[1],clean:true}]},2,3))),[{dishes:[1],clean:true},{dishes:[],clean:false},{dishes:[],clean:false}]);

 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));db.exec('PRAGMA foreign_keys=OFF');
 const DB={prepare(sql){let args=[];return {sql,bind(...a){args=a;return this},get args(){return args},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}},batch:async l=>{db.exec('BEGIN');try{for(const s of l)db.prepare(s.sql).run(...s.args);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB},cw={'cloudflare:workers':{env}},http={...load('app/http.ts',cw),throttle:async()=>{}};
 let user=null;const LEVEL={own:'owner',mgr:'manager',wtr:'waiter',adm:'owner'};
 const staff={restaurantAccess:async(rid,u,need)=>{if(!u)throw new http.ApiError(401,'Avval kiring.');const lv=u.role==='admin'?'owner':LEVEL[u.userId];const rank=['waiter','hostess','manager','owner'];if(!lv||rank.indexOf(lv)<rank.indexOf(need))throw new http.ApiError(403,'Restoranga ruxsat yo‘q.');return {r:{id:rid,is_demo:0},level:lv}}};
 const dropped=[];let aiKey='';const route=load('app/api/manage/menu-import/route.ts',{...cw,'../../../access':{identity:async()=>user},'../../../http':http,'../../../staff':staff,'../../../ai-key':{storedOpenAiKey:async()=>aiKey,aiHeaders:async(h)=>h},'../../../auth-service':{authConfig:()=>({url:env.SUPABASE_URL||'',key:env.SUPABASE_ANON_KEY||'',proxy:env.RF_PROXY_SECRET||''})},'../../../menu-import':mi,'../../../media-store':{deleteMedia:async(...u)=>dropped.push(...u)}},{fetch:(...a)=>globalThis.fetch(...a),AbortSignal});
 db.prepare("INSERT INTO menu (id,restaurant_id,name,price,available,category) VALUES ('m0','r1','Osh',45000,1,'Ikkinchi taomlar')").run();
 const calls=[];let reply=null;globalThis.fetch=async(url,init)=>{calls.push({url:String(url),init});return reply()};
 const post=async(b,who)=>{user=who;const r=await route.POST(request('/api/manage/menu-import',{restaurantId:'r1',...b}));return {status:r.status,body:await r.json()}};
 const OWN={userId:'own',role:'restaurant_owner'},MGR={userId:'mgr',role:'customer'},WTR={userId:'wtr',role:'customer'},ADM={userId:'adm',role:'admin'},CUS={userId:'c',role:'customer'};
 const img=[{mimeType:'image/jpeg',data:'QUJDRA=='}];
 assert.equal((await post({action:'parse',images:img},null)).status,401);
 {const x=await post({action:'parse',images:img},CUS);assert.deepEqual([x.status,x.body.error],[403,'MENU_ROLE_FORBIDDEN'],'customer: its own code');}
 assert.equal((await post({action:'parse',images:img},WTR)).status,403,'waiter');
 assert.equal((await post({action:'parse',images:[]},OWN)).status,400,'no photo');
 assert.equal((await post({action:'parse',images:Array(6).fill(img[0])},OWN)).status,400,'more than 5');
 {const x=await post({action:'parse',images:[{mimeType:'image/gif',data:'QUJD'}]},OWN);assert.deepEqual([x.status,x.body.error],[400,'MENU_BAD_IMAGE'],'gif refused');}
 let r=await post({action:'parse',images:img},OWN);assert.deepEqual([r.status,r.body.error],[503,'AI_NOT_CONFIGURED'],'no key: a clear code, nothing invented');
 // Gemini (Worker secret): structured JSON; the key goes in a header, never to the browser.
 env.GEMINI_API_KEY='AIza-test';
 const gem=(obj)=>()=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify(obj)}]}}]}),{status:200});
 reply=gem({readable:true,items:[{name:'Osh',category:'Горячие блюда',price_text:'45 000',description:'350g'},{name:'Achchiq-chuchuk',category:'Salatlar',price_text:'18 ming',description:''},{name:'Shashlik (qo‘y)',category:'Шашлык',price_text:'32k',description:''},{name:'Choy',category:'Чай',price_text:'5.000',description:'1 choynak'}]});
 r=await post({action:'parse',images:img},MGR);assert.equal(r.status,200,'manager may import');
 assert.deepEqual(r.body.items.map(i=>[i.name,i.category,i.price]),[['Osh','Ikkinchi taomlar',45000],['Achchiq-chuchuk','Salatlar',18000],['Shashlik (qo‘y)','Shashlik',32000],['Choy','Issiq ichimliklar',5000]]);
 const last=calls.at(-1);assert.match(last.url,/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-2\.5-flash:generateContent/);assert.equal(last.init.headers['x-goog-api-key'],'AIza-test');assert.ok(!JSON.stringify(r.body).includes('AIza'),'the key never reaches the browser');
 reply=gem({readable:false,items:[]});r=await post({action:'parse',images:img},OWN);assert.deepEqual([r.status,r.body.error],[422,'MENU_UNREADABLE']);
 reply=()=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:'not json'}]}}]}));r=await post({action:'parse',images:img},OWN);assert.equal(r.body.error,'MENU_UNREADABLE');
 reply=()=>new Response('{}',{status:429});r=await post({action:'parse',images:img},OWN);assert.deepEqual([r.status,r.body.error],[429,'AI_LIMIT']);
 // Without Gemini: the platform's OpenAI key, strict json_schema.
 delete env.GEMINI_API_KEY;aiKey='sk-test';reply=()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({readable:true,items:[{name:'Lag‘mon',category:'Issiq taomlar',price_text:'40 000',description:''}]})}}]}));
 r=await post({action:'parse',images:img},ADM);assert.equal(r.status,200);assert.equal(calls.at(-1).url,'https://api.openai.com/v1/chat/completions');assert.equal(JSON.parse(calls.at(-1).init.body).response_format.type,'json_schema');
 // The platform's working AI: the Supabase Edge Function (x-rf-service: menu, proxy secret) — no key in the Worker.
 aiKey='';Object.assign(env,{SUPABASE_URL:'https://x.supabase.co',SUPABASE_ANON_KEY:'anon',RF_PROXY_SECRET:'proxy-secret'});
 reply=()=>new Response(JSON.stringify({content:'```json\n'+JSON.stringify({readable:true,items:[{name:'Somsa',category:'Pishiriqlar',price_text:'8 ming',description:''}]})+'\n```',engine:'openai',model:'gpt-4o-mini'}),{status:200});
 r=await post({action:'parse',images:[{data:'data:image/webp;base64,QUJDRA=='}]},OWN);assert.equal(r.status,200,'edge path works');assert.deepEqual(r.body.items.map(i=>[i.name,i.price]),[['Somsa',8000]]);assert.equal(r.body.engine,'openai');
 const ec=calls.at(-1);assert.equal(ec.url,'https://x.supabase.co/functions/v1/restaurantfoods-ai');assert.equal(ec.init.headers['X-RF-Service'],'menu');assert.equal(ec.init.headers['X-RF-Proxy'],'proxy-secret');
 const eb=JSON.parse(ec.init.body);assert.equal(eb.images[0].mimeType,'image/webp');assert.equal(eb.images[0].data,'QUJDRA==','prefix stripped before the AI');assert.equal(eb.schema.type,'object');
 for(const [st,err,code] of [[503,'AI_CONFIGURATION','AI_NOT_CONFIGURED'],[503,'AI_BILLING_REQUIRED','AI_BILLING_REQUIRED'],[429,'AI_LIMIT','AI_LIMIT'],[503,'AI_KEY_INVALID','AI_KEY_INVALID'],[401,'AI_LOGIN_REQUIRED','AI_PROXY_REJECTED'],[404,undefined,'AI_PROXY_MISSING']]){reply=()=>new Response(JSON.stringify(err?{error:err}:{}),{status:st});r=await post({action:'parse',images:img},OWN);assert.equal(r.body.error,code,err+' → '+code)}
 delete env.SUPABASE_URL;delete env.RF_PROXY_SECRET;
 // Bulk save: one batch, duplicates of the current menu skipped, bad lines named.
 assert.equal((await post({action:'save',items:[{name:'Somsa',category:'x',price:8000}]},WTR)).status,403,'waiter cannot save');
 r=await post({action:'save',items:[{name:'Somsa',category:'Non',price:0}]},OWN);assert.equal(r.status,400);assert.match(r.body.error,/1-qator \(Somsa\): narx/);
 r=await post({action:'save',items:[{name:'Osh',category:'Issiq taomlar',price:45000},{name:'Somsa',category:'Pishiriqlar',price:8000,description:'1 dona'},{name:'Choy',category:'Issiq ichimliklar',price:5000},{name:'Choy',category:'Issiq ichimliklar',price:5000}]},MGR);
 assert.deepEqual([r.status,r.body.added,r.body.skipped],[200,2,2],'Osh already on the menu, Choy twice');
 assert.deepEqual(db.prepare("SELECT name,price,category,description,available FROM menu WHERE restaurant_id='r1' ORDER BY name").all().map(x=>({...x})),[{name:'Choy',price:5000,category:'Issiq ichimliklar',description:'',available:1},{name:'Osh',price:45000,category:'Ikkinchi taomlar',description:'',available:1},{name:'Somsa',price:8000,category:'Non va pishiriqlar',description:'1 dona',available:1}]);
 // Second reading, dish-photo answer, picture check, photos on save.
 env.GEMINI_API_KEY='AIza-test';const it=(name,price_text,photo_box=[])=>({name,category:'Salatlar',price_text,description:'',photo_box});let turn=0;
 reply=()=>gem({readable:true,kind:'menu',items:[it('Shakarob',turn++?'19 000':'10 000'),it('Olivye','22 000',[0,0,300,300])]})();r=await post({action:'parse',images:img},OWN);
 assert.deepEqual(r.body.items.map(i=>[i.name,i.check||'',!!i.box]),[['Shakarob','price',false],['Olivye','',true]]);assert.equal(r.body.checked,true);
 turn=0;reply=()=>turn++?new Response('{}',{status:500}):gem({readable:true,kind:'menu',items:[it('Olivye','22 000')]})();r=await post({action:'parse',images:img},OWN);assert.deepEqual([r.status,r.body.checked],[200,false],'a failed second reading does not stop the import');
 reply=gem({readable:false,kind:'dish',items:[]});r=await post({action:'parse',images:img},OWN);assert.equal(r.body.kind,'dish');assert.deepEqual(r.body.missing.map(m=>m.name).sort(),['Choy','Osh','Somsa']);
 reply=gem({results:[{image:0,dishes:[1],clean:true}]});assert.equal((await post({action:'match',images:img,names:['Osh','Choy']},WTR)).status,403);r=await post({action:'match',images:img,names:['Osh','Choy']},MGR);assert.deepEqual(r.body.results,[{dishes:[1],clean:true}]);
 assert.equal((await post({action:'match',images:img,names:['x'.repeat(100)].concat(Array(60).fill('y'.repeat(100)))},OWN)).status,400);
 const ph=(rid,n)=>`/api/media?key=menu%2F${rid}%2F${String(n).repeat(8)}-1111-1111-1111-111111111111.webp`;
 assert.equal((await post({action:'save',items:[{name:'Olivye',price:22000,imageUrl:ph('r2',1)}]},OWN)).status,403,'another restaurant’s photo');assert.equal((await post({action:'save',items:[{name:'Olivye',price:22000,imageUrl:'https://evil.example/x.webp'}]},OWN)).status,403);
 r=await post({action:'save',items:[{name:'Olivye',price:22000,imageUrl:ph('r1',1)},{name:'Osh',price:45000,imageUrl:ph('r1',2)},{name:'Osh',price:45000,imageUrl:ph('r1',3)}]},OWN);assert.deepEqual([r.body.added,r.body.skipped,r.body.photos],[1,2,2]);
 assert.deepEqual(db.prepare("SELECT name,image_url u FROM menu WHERE name IN ('Osh','Olivye') ORDER BY name").all().map(x=>[x.name,x.u]),[['Olivye',ph('r1',1)],['Osh',ph('r1',2)]]);assert.deepEqual(dropped,[ph('r1',3)],'an unused upload is removed');
 console.log('PASS menu import: price formats (45 000 / 45.000 / 45 ming / 45k / тыс / mln), category mapping, owner / manager / admin only, Gemini + OpenAI structured output, unreadable → 422, key never sent to the browser, one bulk insert without duplicates');
})().catch(e=>{console.error(e);process.exitCode=1});
