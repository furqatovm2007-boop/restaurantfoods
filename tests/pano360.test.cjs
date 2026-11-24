const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
// 360° table view (public/pano360.js): the projection follows the photo's shape so nothing is stretched —
// ~2:1 is a full sphere; a phone panorama is a cylinder whose horizontal angle comes from its shape (looping
// only when it covers the full circle); ui/tables.js shows the badge, the "360° ko‘rish" button and the owner's
// "360° rasm yuklash" field (3000 px, JPEG 0.82), Premium only as before.
const window={},ctx={window,document:{documentElement:{lang:'uz'}},matchMedia:()=>({matches:false})};
vm.runInNewContext(fs.readFileSync('public/pano360.js','utf8'),ctx);
const P=window.RFPano360.projection,deg=r=>Math.round(r*180/Math.PI);
let p=P(6000,3000);assert.deepEqual([p.kind,deg(p.hCover),deg(p.halfV),p.loop],['sphere',360,90,true],'2:1 = equirectangular sphere');
p=P(4400,2000);assert.equal(p.kind,'sphere','2.2:1 still a 360° camera photo');
p=P(3000,1000);assert.equal(p.kind,'cylinder');assert.equal(p.loop,false,'3:1 phone panorama does not wrap');assert.ok(deg(p.hCover)>=225&&deg(p.hCover)<=240,'3:1 covers ~232°: '+deg(p.hCover));assert.equal(deg(p.halfV),34);
p=P(9000,1500);assert.deepEqual([p.kind,deg(p.hCover),p.loop],['cylinder',360,true],'6:1 = full circle');assert.ok(deg(p.halfV)<34&&deg(p.halfV)>20,'its vertical angle follows the shape: '+deg(p.halfV));
p=P(1600,1000);assert.equal(p.kind,'cylinder','an ordinary wide photo is a partial cylinder, never a stretched sphere');assert.ok(deg(p.hCover)>110&&deg(p.hCover)<130,"1.6:1 covers ~124°: "+deg(p.hCover));
const ui=fs.readFileSync('ui/tables.js','utf8');
assert.match(ui,/3000\/Math\.max\(bitmap\.width,bitmap\.height\)/);assert.match(ui,/for\(const q of \[\.82,/);
assert.match(ui,/360° RASM YUKLASH/);assert.match(ui,/id="p360Delete"/);assert.match(ui,/_pano:!!\(d\.features\?\.tableView&&t\.view_url\)/);assert.match(ui,/360° ko‘rish/);assert.match(ui,/onBook:/);
console.log('PASS 360° view: 2:1 sphere, phone panoramas as cylinders (partial or looping) from their shape, owner upload field (3000 px / 0.82), plan badge and booking CTA');
