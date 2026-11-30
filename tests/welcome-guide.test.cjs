const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
// Welcome guide (public/welcome-guide.js): opens once on a first visit to the home / catalogue page (not on
// other pages, not over a Telegram deep link, not after it was seen), in the site's language, types its words
// with the concierge's mouth following them, walks through the steps and remembers it was seen.
function run({hash='#/discover',search='',seen=null,lang='uz',mvp=false,muted=null,intro=false}={}){
 const storage=new Map([...(seen?[['rf-guide-v1',seen]]:[]),...(muted?[['rf-guide-muted',muted]]:[])]),audio={played:[],paused:0,modes:[],fetched:[]},applied=[],appended=[],timers=[],levels=[];
 const node=()=>{const n={children:[],classList:{set:new Set(),add(c){this.set.add(c)},remove(c){this.set.delete(c)},contains(c){return this.set.has(c)}},attrs:{},textContent:'',innerHTML:'',hidden:false,setAttribute(k,v){this.attrs[k]=v},append(...c){this.children.push(...c)},remove(){n.removed=true},getClientRects:()=>[1],getBoundingClientRect:()=>({top:200,bottom:300}),scrollIntoView(){},addEventListener(){},querySelector(s){n.q??={};return n.q[s]??=node()},querySelectorAll(s){n.qa??={};return n.qa[s]??=(/data-pick-lang|data-lang/.test(s)?['uz','ru','en'].map(l=>Object.assign(node(),{dataset:s.includes('pick')?{pickLang:l}:{lang:l}})):[])},dataset:{}};return n};
 const body=node();body.append=(...c)=>appended.push(...c);
 const document={readyState:'complete',documentElement:{lang},body,createElement:()=>node(),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}};
 const i18n={lang,set(l){this.lang=l;sets.push(l)}},sets=[];
 const window={SIMPLE_MVP_MODE:mvp,RF_I18N:i18n,matchMedia:()=>({matches:false}),RFConcierge:{mount:()=>({mode(m){audio.modes.push(m)},level(v,b){levels.push(v)},speak(){},gesture(){},destroy(){}})}};
 const ctx={RF_I18N:i18n,applyLanguage:l=>applied.push(l),window,document,location:{hash,search},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},setTimeout:(fn)=>{timers.push(fn);return timers.length},clearInterval(){},setInterval:(fn)=>{ctx._typer=fn;return 1},requestAnimationFrame:fn=>fn(),addEventListener(){},getComputedStyle:()=>({visibility:'visible'}),innerHeight:800,fetch:async(u)=>(audio.fetched.push(String(u)),{status:401,ok:false}),Audio:class{constructor(){this.src='';this.muted=false;this.currentTime=0}play(){audio.played.push(this.src);audio.current=this;if(/\/audio\/intro-/.test(this.src)&&!intro)return Promise.reject(new Error('404'));this.paused=false;this.onplay?.();return Promise.resolve()}pause(){audio.paused++;this.paused=true;this.onpause?.()}}};
 vm.runInNewContext(fs.readFileSync('public/welcome-guide.js','utf8'),ctx);
 const flush=()=>{while(timers.length)timers.shift()()};
 return {window,appended,storage,flush,levels,ctx,audio,sets,applied,i18n};
}
let r=run();r.flush();assert.equal(r.appended.length,1,'first visit on the catalogue: the guide opens');
const box=r.appended[0];assert.match(box.innerHTML,/RestaurantFoods konsyerji/);assert.match(box.innerHTML,/O‘tkazib yuborish/);assert.match(box.innerHTML,/Ovozni o‘chirish/,'the recording, never the TTS voice');
const text=box.q['[data-text]'];for(let i=0;i<200;i++)r.ctx._typer?.();assert.match(text.textContent,/^Assalomu alaykum! Men RestaurantFoods konsyerjiman/);assert.ok(r.levels.some(v=>v>0.5)&&r.levels.includes(0),'the mouth opens on vowels and closes on m/b/p and pauses');assert.equal(r.levels.at(-1),null,'and stops when the text is out');
assert.match(box.q['[data-dots]'].innerHTML,/(<i[^>]*><\/i>){7}/,'seven steps');
for(let i=0;i<6;i++)box.q['[data-next]'].onclick();assert.equal(box.q['[data-next]'].textContent,'Boshlash ✓','last step');box.q['[data-next]'].onclick();r.flush();assert.equal(r.storage.get('rf-guide-v1'),'1','remembered');assert.ok(!r.audio.fetched.some(u=>u.includes('/api/ai/tts')),'no TTS for the tour');assert.ok(box.removed,'closed');
for(const [opts,why] of [[{hash:'#/cart'},'other pages'],[{search:'?source=tg_miniapp&restaurant_id=r1&action=book'},'Telegram deep link'],[{seen:'1'},'already seen']]){r=run(opts);r.flush();assert.equal(r.appended.length,0,why)}
r=run({lang:'ru',hash:''});r.flush();assert.match(r.appended[0].innerHTML,/Консьерж RestaurantFoods/);assert.match(r.appended[0].innerHTML,/Пропустить/);r.appended[0].q['[data-skip]'].onclick();assert.equal(r.storage.get('rf-guide-v1'),'1','skip is remembered');
r=run({lang:'en'});r.flush();assert.match(r.appended[0].innerHTML,/RestaurantFoods concierge/);
// The three languages tell the same tour.
const src=fs.readFileSync('public/welcome-guide.js','utf8');const counts=['uz','ru','en'].map(l=>src.split('\n    '+l+': {')[1].split('next:')[0].match(/\['/g).length);assert.deepEqual(counts,[7,7,7]);
console.log('PASS welcome guide: first visit only on the catalogue (not other pages, Telegram deep links or after seen), uz/ru/en, typed words drive the mouth, 7 steps, remembered on finish and skip.');
// SIMPLE_MVP_MODE: step 0 asks the language silently; the tap sets the site language and starts the voice at
// step 1; three steps per language and step; a new step stops the previous recording; the UZ | RU | EN corner
// switch replays the current step in the new language; Mute pauses and is remembered; no speech synthesis.
(async()=>{
 const tick=()=>new Promise(ok=>setImmediate(ok));
 const INTRO={uz:'/audio/intro-uz.m4a',ru:'/audio/intro-ru.m4a',en:'/audio/intro-en.mp3'};
 for(const [l,done,mute,skip,first] of [['uz','Boshladik ✓','Ovozni o‘chirish','O‘tkazib yuborish','Pastdagi ro‘yxatdan'],['ru','Поехали ✓','Без звука','Пропустить','Выберите нужный ресторан'],['en','Let’s go ✓','Mute','Skip','Scroll down, pick a restaurant']]){
  const r=run({mvp:true,lang:'uz'});r.flush();await tick();const g=r.appended[0];
  assert.match(g.innerHTML,/Tilni tanlang \/ Выберите язык \/ Choose language:/);assert.ok(g.innerHTML.includes('O‘zbekcha')&&g.innerHTML.includes('Русский')&&g.innerHTML.includes('English'));
  assert.equal(r.audio.played.length,0,'step 0 is silent');
  g.querySelectorAll('[data-pick-lang]').find(b=>b.dataset.pickLang===l).onclick();r.flush();await tick();
  assert.deepEqual([...r.sets],[l],'site language set');assert.equal(r.storage.get('rf-language'),l,'saved');assert.deepEqual([...r.applied],[l],'the page re-renders in it');
  assert.ok(g.q['[data-skip]'].textContent===skip&&g.q['[data-voice]'].textContent===mute,l+' labels');
  assert.deepEqual([...r.audio.played],[INTRO[l],'/audio/concierge/'+l+'-step1.mp3'],'the tap tries the intro recording, then (not uploaded) step 1');
  for(let i=0;i<200;i++)r.ctx._typer?.();assert.ok(g.q['[data-text]'].textContent.includes(first),l+' step 1 text');
  assert.match(g.q['[data-dots]'].innerHTML,/^(<i[^>]*><\/i>){3}$/,'three steps');
  g.q['[data-next]'].onclick();await tick();assert.equal(r.audio.played.at(-1),'/audio/concierge/'+l+'-step2.mp3');assert.ok(r.audio.paused>=1,'the previous recording stops');
  g.q['[data-next]'].onclick();await tick();assert.equal(r.audio.played.at(-1),'/audio/concierge/'+l+'-step3.mp3');assert.equal(g.q['[data-next]'].textContent,done);
  const other=l==='en'?'uz':'en';g.querySelectorAll('[data-lang]').find(b=>b.dataset.lang===other).onclick();r.flush();await tick();assert.deepEqual(r.audio.played.slice(-2),[INTRO[other],'/audio/concierge/'+other+'-step3.mp3'],'corner switch tries the new intro, then replays the step');assert.equal(r.i18n.lang,other);
  const before=r.audio.played.length;g.q['[data-voice]'].onclick();assert.equal(r.storage.get('rf-guide-muted'),'1');assert.match(g.q['[data-voice]'].textContent,/\S/,'a text label (no emoji)');
  g.q['[data-next]'].onclick();r.flush();await tick();assert.equal(r.audio.played.length,before,'muted: nothing more plays');assert.equal(r.storage.get('rf-guide-v1'),'1','finished');
 }
 const r=run({mvp:true,muted:'1'});r.flush();await tick();r.appended[0].querySelectorAll('[data-pick-lang]')[0].onclick();await tick();assert.equal(r.audio.played.length,0,'remembered mute');r.appended[0].q['[data-voice]'].onclick();await tick();assert.equal(r.audio.played.at(-1),'/audio/concierge/uz-step1.mp3','unmute plays the current step');
 // The owner's intro recording, when uploaded, speaks for the whole tour: no step clips after it.
 {const r=run({mvp:true,intro:true});r.flush();await tick();const g=r.appended[0];g.querySelectorAll('[data-pick-lang]').find(b=>b.dataset.pickLang==='ru').onclick();r.flush();await tick();assert.deepEqual([...r.audio.played],[INTRO.ru],'intro recording first, inside the tap');assert.equal(r.audio.modes.at(-1),'speaking','the orb speaks with the audio');g.q['[data-next]'].onclick();await tick();assert.deepEqual([...r.audio.played],[INTRO.ru],'no step clip over the intro');
  // Another language mid-playback: the current one stops and rewinds, the new one starts from 0:00.
  r.audio.current.currentTime=12;g.querySelectorAll('[data-lang]').find(b=>b.dataset.lang==='en').onclick();r.flush();await tick();assert.deepEqual(r.audio.played.slice(-1),[INTRO.en]);assert.equal(r.audio.current.currentTime,0);
  // ✕ / Skip: paused and rewound, the orb goes quiet.
  r.audio.current.currentTime=5;const p0=r.audio.paused;g.q['[data-close]'].onclick();assert.ok(r.audio.paused>p0&&r.audio.current.paused,'close pauses');assert.equal(r.audio.current.currentTime,0,'and rewinds');assert.equal(r.audio.modes.at(-1),'idle','orb follows pause')}
 {const r=run({mvp:true,intro:true});r.flush();await tick();const g=r.appended[0];g.querySelectorAll('[data-pick-lang]')[0].onclick();await tick();assert.deepEqual([...r.audio.played],[INTRO.uz]);r.audio.current.currentTime=3;g.q['[data-skip]'].onclick();assert.ok(r.audio.current.paused&&r.audio.current.currentTime===0,'skip pauses and rewinds')}
 assert.ok(!/speechSynthesis/.test(fs.readFileSync('public/welcome-guide.js','utf8')),'no browser speech synthesis');
 for(const l of ['uz','ru','en'])for(const n of [1,2,3])assert.ok(fs.readFileSync('public/audio/concierge/README.md','utf8').includes(l+'-step'+n+'.mp3'));
 console.log('PASS welcome guide (MVP): silent language step, the tap sets the site language and starts the voice, 3 steps in uz/ru/en, previous clip stops, corner switch, mute remembered, no speech synthesis.');
})().catch(e=>{console.error(e);process.exitCode=1});
