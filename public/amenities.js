/*
 * "Qulayliklar" — restaurant amenity tags (server: app/amenities.ts; the catalogue gives r.amenities).
 *   RFAmen.picker(keys)     the restaurant form: multi-select chips with a visible ✓ (same chips as OSHXONA TURI),
 *                           written to the hidden "amenities" field
 *   RFAmen.chips(keys)      the restaurant page: the active amenities with icons
 *   RFAmen.filters(active)  catalogue pills; RFAmen.has(r, active) checks a restaurant (all chosen ones)
 */
(() => {
  'use strict';
  const ICO = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // Lucide: armchair, badge-check, baby, music, square-parking, trees, wifi, moon.
  const LIST = [
    ['family_cabin', ICO('<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2M19 18v2"/>'), { uz: 'Oilaviy kabinka', ru: 'Семейная кабинка', en: 'Family booth' }],
    ['halal', ICO('<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>'), { uz: 'Halol', ru: 'Халяль', en: 'Halal' }],
    ['kids', ICO('<path d="M9 12h.01M15 12h.01M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/>'), { uz: 'Bolalar maydonchasi', ru: 'Детская площадка', en: 'Kids’ play area' }],
    ['live_music', ICO('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'), { uz: 'Jonli musiqa', ru: 'Живая музыка', en: 'Live music' }],
    ['parking', ICO('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>'), { uz: 'Parkovka', ru: 'Парковка', en: 'Parking' }],
    ['terrace', ICO('<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>'), { uz: 'Ochiq teras', ru: 'Открытая терраса', en: 'Open terrace' }],
    ['wifi', ICO('<path d="M12 20h.01M2 8.82a15 15 0 0 1 20 0M5 12.859a10 10 0 0 1 14 0M8.5 16.429a5 5 0 0 1 7 0"/>'), { uz: 'Wi-Fi', ru: 'Wi-Fi', en: 'Wi-Fi' }],
    ['prayer', ICO('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'), { uz: 'Namozxona', ru: 'Молельная комната', en: 'Prayer room' }],
  ];
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const name = (k) => {
    const x = LIST.find((a) => a[0] === k);
    return x ? x[2][lang()] || x[2].uz : k;
  };
  const icon = (k) => LIST.find((a) => a[0] === k)?.[1] || '';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const TITLE = { uz: 'QULAYLIKLAR', ru: 'УДОБСТВА', en: 'AMENITIES' };
  const title = () => TITLE[lang()] || TITLE.uz;

  function picker(keys) {
    const on = new Set(Array.isArray(keys) ? keys : []);
    return `<fieldset class="cuisine-pick amen-pick" data-amenities><legend>${h(title())}</legend><div class="cuisine-chips">${LIST.map(([k]) => `<label class="cuisine-chip amen-chip"><input type="checkbox" data-amen-pick value="${k}" ${on.has(k) ? 'checked' : ''}><span class="amen-ico">${icon(k)}</span><span>${h(name(k))}</span></label>`).join('')}</div><input type="hidden" name="amenities" value="${h([...on].join(','))}"></fieldset>`;
  }
  document.addEventListener('change', (e) => {
    const x = e.target;
    if (!x?.matches?.('[data-amen-pick]')) return;
    const box = x.closest('[data-amenities]');
    box.querySelector('input[name=amenities]').value = [...box.querySelectorAll('[data-amen-pick]:checked')].map((i) => i.value).join(',');
  });
  function chips(keys) {
    const list = (Array.isArray(keys) ? keys : []).filter((k) => LIST.some((a) => a[0] === k));
    return list.length ? `<ul class="amen-list" aria-label="${h(title())}">${list.map((k) => `<li>${icon(k)}<span>${h(name(k))}</span></li>`).join('')}</ul>` : '';
  }
  function filters(active) {
    const on = new Set(active || []);
    return `<div class="amen-filters" role="group" aria-label="${h(title())}">${LIST.map(([k]) => `<button type="button" class="amen-pill" data-amen-f="${k}" aria-pressed="${on.has(k)}">${icon(k)}<span>${h(name(k))}</span></button>`).join('')}</div>`;
  }
  const has = (r, active) => !active?.length || active.every((k) => (r.amenities || []).includes(k));
  window.RFAmen = { picker, chips, filters, has, name, LIST: LIST.map((a) => a[0]) };
})();
