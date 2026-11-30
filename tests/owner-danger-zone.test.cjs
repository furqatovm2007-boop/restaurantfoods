const assert=require('node:assert/strict'),fs=require('node:fs');
// Step 1 of "Restoranni sozlash" ends at "Restoranni saqlash": no legacy Dekoratsiyalar block (decorations live
// in step 5 / the Dekoratsiya card) and no "Restoranni o‘chirish" inside the wizard. The delete card sits at the
// very bottom of the Restoranim hub, only once steps 1–3 are done (public/mvp.js data-wz-core), readable in both themes.
const ui=fs.readFileSync('ui/restaurant.js','utf8'),hub=fs.readFileSync('public/cabinet-hub.js','utf8'),mvp=fs.readFileSync('public/mvp.js','utf8'),css=fs.readFileSync('public/theme.css','utf8');
const editor=ui.slice(ui.indexOf('const editor=()=>{'),ui.indexOf('$(\'#restaurantForm\').onsubmit'));
assert.ok(editor.length>1000,'editor found');
assert.ok(!/danger-zone|deleteRestaurant|decorEditor\(selected\)/.test(editor),'step 1: no delete card, no decorations block');
assert.match(ui,/function deleteRestaurantDialog\(/,'the dialog itself is kept');
assert.match(mvp,/box\.dataset\.wzCore = \[1, 2, 3\]\.every\(\(n\) => done\[n\]\) \? '1' : '0';/);
assert.match(hub,/<section class="danger-zone own-danger" data-own-danger hidden>/);assert.match(hub,/z\.hidden = page\.querySelector\('\.wz'\)\?\.dataset\.wzCore !== '1';/);
assert.match(hub,/box\.insertAdjacentHTML\('beforeend', `<section class="danger-zone own-danger"/,'after the hub cards');
assert.match(mvp,/window\.RFDecor\.mountManager\(decorPanel/,'step 5 still manages decorations');
assert.match(css,/body\[data-theme='light'\] button\.danger-button\{background:#DC2626!important;border-color:#DC2626!important;color:#FFFFFF!important\}/);
assert.match(css,/button\.danger-button\{font-weight:700;background:rgb\(var\(--rf-danger-rgb\) \/ 0\.2\)!important;border:1px solid rgb\(var\(--rf-danger-rgb\) \/ 0\.45\)!important;color:var\(--rf-danger-text\)!important/);
console.log('PASS owner danger zone: step 1 ends at save (no decorations, no delete), delete card at the hub bottom after steps 1–3, step 5 decorations intact, readable button in both themes');
