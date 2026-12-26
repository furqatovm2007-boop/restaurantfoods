// Adding a restaurant (#/manage?v=wizard&new=1): after "Restoranni saqlash" the page must move on to the saved
// restaurant (steps 2–5). The cabinet hub empties the form while "new=1" is in the address, so it has to go first.
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
for (const f of ['ui/restaurant.js', 'public/restaurant.js']) {
  const s = readFileSync(join(__dirname, '..', f), 'utf8');
  const save = s.slice(s.indexOf("$('#restaurantForm').onsubmit"));
  const leave = save.indexOf('new=1/.test(location.hash))history.replaceState'),
    draw = save.indexOf(';render()');
  assert.ok(leave > 0 && draw > leave, f + ': leaves new=1 before drawing the saved restaurant');
}
const hub = readFileSync(join(__dirname, '../public/cabinet-hub.js'), 'utf8');
assert.ok(hub.includes("param('new') ? '' : param('r')"), 'the hub opens the restaurant named by r=');
console.log('PASS add restaurant: saving a new one opens its next steps');
