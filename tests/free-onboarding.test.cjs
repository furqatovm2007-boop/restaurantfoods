const assert=require('node:assert/strict'),fs=require('node:fs'),{load}=require('./harness.cjs');
// Free onboarding: no billing gate (every feature on), Tariflar hidden for owners, the setup wizard has 5 steps (5th: decorations).
const cf={'cloudflare:workers':{env:{}}},plans=load('app/plans.ts',{...cf,'./http':load('app/http.ts',cf)});
assert.equal(plans.FREE_ONBOARDING,true);
const s=plans.planState({plan:'start',trial_ends_at:new Date(Date.now()-86400000).toISOString()});
assert.equal(s.status,'active');assert.equal(s.effective,'premium');assert.ok(Object.values(s.features).every(Boolean),'every feature is on while onboarding is free');
assert.match(fs.readFileSync('public/mvp-mode.js','utf8'),/RF_FREE_ONBOARDING = true/);
assert.match(fs.readFileSync('public/cabinet-hub.js','utf8'),/RF_FREE_ONBOARDING \? '' :/,'owner hub hides the Tariflar card');
const mvp=fs.readFileSync('public/mvp.js','utf8');
for(const [lab,skip] of [['Dekoratsiya (ixtiyoriy)','Hozircha o‘tkazib yuborish'],['Декор (необязательно)','Пропустить пока'],['Decorations (optional)','Skip for now']]){assert.ok(mvp.includes(`"${lab}"]`),lab);assert.ok(mvp.includes(`wzSkip: "${skip}"`),skip)}
assert.match(mvp,/RFDecor\.mountManager\(decorPanel/);assert.match(mvp,/'rf-wz-decor:' \+ rid/);
console.log('PASS free onboarding: all features on, Tariflar hidden, 5-step setup wizard with the decorations step');
