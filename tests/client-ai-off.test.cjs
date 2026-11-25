const assert=require('node:assert/strict'),fs=require('node:fs'),{load,request}=require('./harness.cjs');
// 💤 Customer AI off for the launch (app/client-ai-flag.ts + public/mvp-mode.js): /api/ai, /api/ai/stream,
// /api/ai-voice and /api/ai/tts answer 503 { disabled: true } FIRST — before sign-in, the body, quotas, the
// catalogue, Supabase or any model (every other import is a trap here, and fetch is watched); the browser flag
// matches the server flag; the AI menu photo importer is untouched.
(async()=>{
 const flag=load('app/client-ai-flag.ts',{});
 assert.equal(flag.CLIENT_AI_ENABLED,false,'off for the launch');
 const touched=[];
 const trap=new Proxy({},{get:(_,k)=>(...a)=>{touched.push(String(k));throw new Error('touched '+String(k))}});
 const imports=new Proxy({},{has:()=>true,get:(_,n)=>/client-ai-flag$/.test(String(n))?flag:trap});
 const realFetch=globalThis.fetch;let fetched=0;globalThis.fetch=async(...a)=>{fetched++;return realFetch(...a)};
 try{
  for(const file of ['app/api/ai/route.ts','app/api/ai/stream/route.ts','app/api/ai-voice/route.ts','app/api/ai/tts/route.ts']){
   const route=load(file,imports);
   const res=await route.POST(request('/x',{message:'Salom',lang:'uz',text:'Salom'}));
   assert.equal(res.status,503,file);
   const body=await res.json();
   assert.deepEqual(body,{disabled:true,error:'CLIENT_AI_DISABLED',message:'AI yordamchi vaqtincha o‘chirilgan'},file);
   assert.equal(res.headers.get('cache-control'),'no-store');
  }
  assert.deepEqual(touched,[],'nothing else ran: no sign-in, body, quota, catalogue or model call');
  assert.equal(fetched,0,'zero outgoing requests (no OpenAI, Supabase or Workers AI)');
 }finally{globalThis.fetch=realFetch}
 // The browser flag equals the server flag; off → ai-chat.js builds nothing, the CSS hides any leftover.
 const mode=fs.readFileSync('public/mvp-mode.js','utf8');assert.match(mode,new RegExp('window\\.ENABLE_CLIENT_AI = '+flag.CLIENT_AI_ENABLED+';'));
 assert.match(mode,/if \(!window\.ENABLE_CLIENT_AI\) document\.documentElement\.classList\.add\('rf-no-client-ai'\);/);
 const chat=fs.readFileSync('public/ai-chat.js','utf8');assert.ok(chat.indexOf("if(window.ENABLE_CLIENT_AI===false){window.RFClientAiOff=true;return}")<chat.indexOf("document.createElement('button')"),'returns before the launcher is made');
 assert.match(fs.readFileSync('public/theme.css','utf8'),/html\.rf-no-client-ai \.rf-ai-launch,html\.rf-no-client-ai \.rf-robot,html\.rf-no-client-ai \.rf-robot-panel,html\.rf-no-client-ai \.rf-ai-backdrop\{display:none!important\}/);
 assert.match(fs.readFileSync('public/welcome-guide.js','utf8'),/target !== '\.rf-ai-launch'/,'the tour skips the AI step');
 // The owner's AI menu photo importer does not use the switch.
 for(const f of ['app/api/manage/menu-import/route.ts','app/menu-import.ts'])assert.ok(!/client-ai-flag|clientAiDisabled/.test(fs.readFileSync(f,'utf8')),f+' untouched');
 console.log('PASS customer AI off: /api/ai, /stream, /ai-voice, /tts → 503 disabled first (no sign-in, body, quota, model or fetch), browser flag = server flag, no launcher, menu importer untouched');
})().catch(e=>{console.error(e);process.exitCode=1});
