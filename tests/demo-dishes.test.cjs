// Every dish of the DEMO restaurants shows its own photo: the file exists, its source is recorded, and no photo is
// used twice inside one restaurant. A photo set by hand stays.
const assert = require('node:assert/strict'), fs = require('node:fs'), { load } = require('./harness.cjs');
const { withDishPhoto } = load('app/demo-dishes.ts', {});
const shared = '/demo-assets/food-grill.jpg';
const sources = JSON.parse(fs.readFileSync('docs/DEMO_IMAGES.json', 'utf8')).sources;
const url = (id) => withDishPhoto({ id, image_url: shared }).image_url;
for (let r = 1; r <= 10; r++) {
  const n = String(r).padStart(2, '0'), ids = [1, 2, 3, 4, 5, 6].map((i) => `rf-demo-menu-${n}-${i}`);
  if (![3, 5, 9].includes(r)) ids.push('rf-demo-dessert-rf-demo-restaurant-' + n);
  const urls = ids.map(url);
  for (const u of urls) {
    assert.match(u, /^\/demo-assets\/dish-[a-z-]+\.webp$/);
    assert.ok(fs.statSync('public' + u).size > 5000, u);
    assert.ok(sources[u.slice(13, -5)], 'source of ' + u);
  }
  assert.equal(new Set(urls).size, urls.length, 'restaurant ' + n + ' repeats a photo');
}
assert.equal(url('some-real-dish'), shared);
assert.equal(withDishPhoto({ id: 'rf-demo-menu-01-1', image_url: '/api/media?key=menu/x.webp' }).image_url, '/api/media?key=menu/x.webp');
assert.ok(fs.readFileSync('app/api/catalog/route.ts', 'utf8').includes('withDishPhoto('));
console.log('PASS demo dishes: each with its own matching photo');
