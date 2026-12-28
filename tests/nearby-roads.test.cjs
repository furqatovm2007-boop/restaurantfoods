// "Yaqin restoranlar" by road: the way a car goes on our own road file, never shorter than the straight line, one-way
// streets respected; outside the mapped area or without the file the straight line stays and is labelled so.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('public/nearby.js','utf8'),file=src.match(/'(\/roads\/[^']+\.bin)'/)[1],bin=fs.readFileSync('public'+file);
const load=f=>{const w={};vm.runInNewContext(src,{window:w,navigator:{},AbortSignal,fetch:f,setTimeout,clearTimeout});return w.RFNear};
(async()=>{
 const asked=[];const N=load(async(u,o)=>{asked.push([u,o&&o.method,o&&o.body]);return{ok:true,arrayBuffer:async()=>bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length)}});
 const L={id:'L',latitude:39.6547,longitude:66.9758},far={id:'T',latitude:41.2995,longitude:69.2401},none={id:'N'};
 const a={lat:39.6375,lng:66.9665},line=N.km(a,L);assert.equal(N.byRoad(a,L),false);await N.roads(a,[L,far,none]);
 assert.ok(N.byRoad(a,L));assert.ok(N.km(a,L)>line&&N.km(a,L)<line*3,'road '+N.km(a,L)+' vs '+line);
 assert.ok(!N.byRoad(a,far)&&N.km(a,far)>200,'off the map → straight line');assert.equal(N.km(a,none),null);
 // There and back differ by one-way streets only.
 for(const p of [[39.66,66.94],[39.62,66.99],[39.67,66.92]]){const x={lat:p[0],lng:p[1]},y={lat:L.latitude,lng:L.longitude};await N.roads(x,[L]);await N.roads(y,[{id:'P',latitude:p[0],longitude:p[1]}]);const go=N.km(x,L),back=N.km(y,{id:'P'});assert.ok(go>=1&&Math.abs(go-back)/go<0.35,go+' / '+back)}
 // The same spot: metres, not a trip around the block.
 const here={lat:L.latitude,lng:L.longitude};await N.roads(here,[L]);assert.ok(N.km(here,L)<0.3);
 assert.deepEqual([...new Set(asked.map(x=>x.join()))],[file+',,'],'only our own file is fetched, once per page, with no position in the request');assert.equal(asked.length,1);
 let n=0;const F=load(async()=>{n++;throw new Error('offline')}),b={lat:39.6375,lng:66.9665};await F.roads(b,[L]);assert.ok(!F.byRoad(b,L));assert.equal(F.km(b,L),line);await F.roads(b,[L]);assert.equal(n,2,'a failed download is tried again');
 const mvp=fs.readFileSync('public/mvp.js','utf8');for(const t of ['to‘g‘ri chiziqda','по прямой','in a straight line','openstreetmap.org/copyright'])assert.ok(mvp.includes(t),t);
 console.log('PASS nearby by road: real car distance from our own road file, straight-line fallback, position never sent');
})().catch(e=>{console.error(e);process.exit(1)});
