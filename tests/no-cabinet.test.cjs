// #/manage for a guest or a customer account: a way onward instead of "Ruxsat yo‘q"; the installed Biznes app
// (it always starts on #/manage) opens the home page for a customer; UZ | RU | EN follows the page's language.
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = (f) => readFileSync(join(__dirname, '..', f), 'utf8');
for (const f of ['ui/restaurant.js', 'public/restaurant.js']) {
  const s = read(f);
  const manage = s.slice(s.indexOf('async function manage(seq)'), s.indexOf("await api('/api/manage')", s.indexOf('async function manage(seq)')));
  assert.ok(manage.includes('noCabinet();return') && !manage.includes('empty('), f + ': no dead end');
  const boot = s.slice(s.indexOf('let slowBoot='));
  assert.ok(boot.indexOf("role==='customer'") > 0 && boot.indexOf("role==='customer'") < boot.lastIndexOf('await render()'), f + ': the start page is chosen before the first draw');
  assert.ok(s.includes('window.RFMvp?.syncLang?.();'), f + ': language buttons follow the page');
}
const m = JSON.parse(read('public/locales/messages.json'));
for (const k of ['Bu akkauntda restoran yo‘q', 'Avval tizimga kiring', 'Boshqa akkaunt bilan kirish', 'Bosh sahifa']) for (const l of ['uz', 'ru', 'en']) assert.ok(m[k]?.[l], k + ' ' + l);
console.log('PASS cabinet without a restaurant: a way onward, start page, language buttons');
