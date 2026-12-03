/*
 * Full-screen 2D hall editor for the owner (Step 2 "Qavatlar va stollar" / Zal xaritasi).
 *   RFHallEditor.entry(host, r, d, { details, reload })  the Step 2 card: "2D zalni kirgizing" or "2D zalni tahrirlash"
 *                                                        with "2 ta hudud · 12 ta stol · 54 o‘rin"; table QR codes and
 *                                                        photos stay under it.
 *   RFHallEditor.open(r, d, onSaved)                      the editor itself.
 * The project has no React: the "portal" is a <dialog> opened with showModal() — the browser's top layer above the
 * header and the bottom bar, edge to edge (100dvh, safe areas). Icons are Lucide paths drawn inline (no emoji).
 *   top bar   × (asks before dropping changes) · Undo (last 10 steps) · zone pills ("Asosiy zal", "2-qavat", "Teras",
 *             "Kabinkalar"; tap the active one to rename, "+ Hudud" adds) · Tayyor with a check icon (saves everything)
 *   the hall  tap an empty spot → a table + "Necha kishilik?"; tap a table → the same sheet with Aylantirish (90°),
 *             Nusxalash, 360° rasm and O‘chirish; press and hold ~190 ms → the table (or a landmark) lifts — scale
 *             1.14, −6 px, emerald ring, shadow, a short vibration — and follows the finger (rAF), clamped inside the
 *             hall; on release it snaps to a 2.5 % grid and, if it landed on another table, is nudged to the nearest
 *             free spot, then drops and locks.
 *   shapes    to‘rtburchak, kvadrat, dumaloq, kabina (two sofas), VIP kabina; every shape but round turns in 45° steps.
 *   bottom    + Stol · + Orientir (kirish, eshik, deraza, sahna, musiqa / DJ, bar, oshxona, hojatxona, kassa, bolalar
 *             burchagi, zinapoya, ustun, devor, o‘simlik, VIP hudud — turn in 45° steps, also drawn on the guests' map) ·
 *             Zal o‘lchami (eni × bo‘yi, metr): the hall keeps those proportions, a 1 m grid, tables to scale ·
 *             − / 100 % / + zoom (and pinch; one finger pans an empty spot when zoomed in) · one hint line.
 * Pointer Events, setPointerCapture and touch-action: none: the page never scrolls or bounces while moving.
 * Saving: one POST /api/tables { action: 'hall_save' } (app/hall-save.ts): tables (number, floor, seats, x, y, shape,
 * rotation in the table meta, 360° link), landmarks and zone names (app_settings 'hallscene:'), new zones
 * (restaurants.floors). No schema change; the guests' 2D map (public/hall-plan.js) draws the same.
 */
(() => {
  'use strict';
  const L = {
    uz: { setup: '2D zalni kirgizing', edit: '2D zalni tahrirlash', cardT: 'Zal xaritasi', cardSub: 'Stollarni zalda joylashtiring: bosib turing va suring.', cardEmpty: 'Hali stol yo‘q. Zalni oching va stollarni qo‘ying.', summary: (z, n, s) => `${z} ta hudud · ${n} ta stol · ${s} o‘rin`, back: 'Yopish', undo: 'Bekor qilish', done: 'Tayyor', count: (n) => `${n} ta stol`, mainHall: 'Asosiy zal', floor: (n) => `${n}-qavat`, terrace: 'Teras', booths: 'Kabinkalar', addZone: 'Hudud', zoneT: 'Hudud nomi', zoneNew: 'Yangi hudud', zoneSave: 'Saqlash', zoneMax: 'Ko‘pi bilan 10 ta hudud', add: 'Stol', addMark: 'Orientir', hint: 'Surish uchun stolni bosib turing · Tahrirlash uchun bosing', how: 'Necha kishilik?', custom: 'Boshqa son', shape: 'Shakli', rect: 'To‘rtburchak', round: 'Dumaloq', vip: 'VIP kabina', number: 'Stol raqami', ok: 'Tasdiqlash', del: 'O‘chirish', rotate: 'Aylantirish', dup: 'Nusxalash', pano: '360° rasm', panoView: 'Ko‘rish', panoUp: '360° rasm yuklandi', panoBusy: 'Yuklanmoqda…', unsaved: 'Saqlanmagan o‘zgarishlar bor. Chiqib ketasizmi?', saved: 'Zal saqlandi', taken: (n) => `#${n} raqami band. Boshqa raqam tanlang.`, full: 'Zalda bo‘sh joy qolmadi', saving: 'Saqlanmoqda…', seats: 'o‘rin', details: 'Stollar: rasm va tavsif', qr: 'QR-kod', printAll: 'Barchasini chop etish', table: 'Stol', square: 'Kvadrat', booth: 'Kabina', size: 'Zal o‘lchami', sizeT: 'Zal o‘lchami (metr)', widthL: 'Eni', lengthL: 'Bo‘yi', sizeHint: 'Zal xaritasi shu nisbatda chiziladi, stollar va belgilar metrga qarab joylashadi.', sizeErr: '2 dan 300 metrgacha kiriting', sizeNone: 'O‘lcham', cell: (n) => `1 katak = ${n} m`, markRot: 'Aylantirish 45°', marks: { entrance: 'Kirish', door: 'Eshik', window: 'Deraza', stage: 'Sahna', music: 'Musiqa / DJ', bar: 'Bar', kitchen: 'Oshxona', wc: 'Hojatxona', cashier: 'Kassa', kids: 'Bolalar burchagi', stairs: 'Zinapoya', column: 'Ustun', wall: 'Devor / to‘siq', plant: 'O‘simlik', vip: 'VIP hudud' }, markHint: 'Bosib turib suring', zoomIn: 'Yaqinlashtirish', zoomOut: 'Uzoqlashtirish', zoomReset: 'Asl o‘lcham' },
    ru: { setup: 'Настроить 2D-зал', edit: 'Изменить 2D-зал', cardT: 'Схема зала', cardSub: 'Расставьте столы в зале: зажмите и перетащите.', cardEmpty: 'Столов пока нет. Откройте зал и расставьте столы.', summary: (z, n, s) => `${z} зон · ${n} столов · ${s} мест`, back: 'Закрыть', undo: 'Отменить', done: 'Готово', count: (n) => `${n} столов`, mainHall: 'Основной зал', floor: (n) => `${n} этаж`, terrace: 'Терраса', booths: 'Кабинки', addZone: 'Зона', zoneT: 'Название зоны', zoneNew: 'Новая зона', zoneSave: 'Сохранить', zoneMax: 'Не больше 10 зон', add: 'Стол', addMark: 'Ориентир', hint: 'Зажмите стол, чтобы двигать · Нажмите, чтобы изменить', how: 'На сколько персон?', custom: 'Другое число', shape: 'Форма', rect: 'Прямоугольный', round: 'Круглый', vip: 'VIP-кабина', number: 'Номер стола', ok: 'Подтвердить', del: 'Удалить', rotate: 'Повернуть', dup: 'Дублировать', pano: 'Фото 360°', panoView: 'Смотреть', panoUp: 'Фото 360° загружено', panoBusy: 'Загрузка…', unsaved: 'Есть несохранённые изменения. Выйти?', saved: 'Зал сохранён', taken: (n) => `Номер #${n} занят. Выберите другой.`, full: 'В зале нет свободного места', saving: 'Сохраняем…', seats: 'мест', details: 'Столы: фото и описание', qr: 'QR-код', printAll: 'Распечатать все', table: 'Стол', square: 'Квадратный', booth: 'Кабина', size: 'Размер зала', sizeT: 'Размер зала (м)', widthL: 'Ширина', lengthL: 'Длина', sizeHint: 'Схема зала рисуется в этих пропорциях, столы и объекты — в масштабе.', sizeErr: 'Введите от 2 до 300 м', sizeNone: 'Размер', cell: (n) => `1 клетка = ${n} м`, markRot: 'Повернуть на 45°', marks: { entrance: 'Вход', door: 'Дверь', window: 'Окно', stage: 'Сцена', music: 'Музыка / DJ', bar: 'Бар', kitchen: 'Кухня', wc: 'Туалет', cashier: 'Касса', kids: 'Детский уголок', stairs: 'Лестница', column: 'Колонна', wall: 'Стена / перегородка', plant: 'Растение', vip: 'VIP-зона' }, markHint: 'Зажмите и перетащите', zoomIn: 'Приблизить', zoomOut: 'Отдалить', zoomReset: 'Исходный размер' },
    en: { setup: 'Set up 2D Hall', edit: 'Edit 2D Hall', cardT: 'Hall map', cardSub: 'Place the tables in the hall: press, hold and drag.', cardEmpty: 'No tables yet. Open the hall and place them.', summary: (z, n, s) => `${z} zones · ${n} tables · ${s} seats`, back: 'Close', undo: 'Undo', done: 'Done', count: (n) => `${n} tables`, mainHall: 'Main hall', floor: (n) => `Floor ${n}`, terrace: 'Terrace', booths: 'Booths', addZone: 'Zone', zoneT: 'Zone name', zoneNew: 'New zone', zoneSave: 'Save', zoneMax: 'At most 10 zones', add: 'Table', addMark: 'Landmark', hint: 'Press and hold a table to move it · Tap to edit', how: 'How many seats?', custom: 'Other number', shape: 'Shape', rect: 'Rectangle', round: 'Round', vip: 'VIP booth', number: 'Table number', ok: 'Confirm', del: 'Delete', rotate: 'Rotate', dup: 'Duplicate', pano: '360° photo', panoView: 'View', panoUp: '360° photo uploaded', panoBusy: 'Uploading…', unsaved: 'You have unsaved changes. Leave anyway?', saved: 'Hall saved', taken: (n) => `#${n} is taken. Pick another number.`, full: 'No free space left in the hall', saving: 'Saving…', seats: 'seats', details: 'Tables: photos and description', qr: 'QR code', printAll: 'Print all', table: 'Table', square: 'Square', booth: 'Booth', size: 'Hall size', sizeT: 'Hall size (m)', widthL: 'Width', lengthL: 'Length', sizeHint: 'The hall map keeps these proportions; tables and landmarks are drawn to scale.', sizeErr: 'Enter 2–300 m', sizeNone: 'Size', cell: (n) => `1 cell = ${n} m`, markRot: 'Rotate 45°', marks: { entrance: 'Entrance', door: 'Door', window: 'Window', stage: 'Stage', music: 'Music / DJ', bar: 'Bar', kitchen: 'Kitchen', wc: 'Restroom', cashier: 'Cashier', kids: 'Kids corner', stairs: 'Stairs', column: 'Column', wall: 'Wall / partition', plant: 'Plant', vip: 'VIP area' }, markHint: 'Press, hold and drag', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomReset: 'Actual size' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : typeof notify === 'function' ? notify(m) : null);
  const call = (path, method, b) => (typeof api === 'function' ? api(path, method, b) : fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Error'); return d; }));
  // Lucide icons (ISC licence), drawn inline.
  const SVG = (p, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const P = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    rotate: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    pano: '<path d="M16.466 7.5C15.643 4.237 13.952 2 12 2 9.239 2 7 6.477 7 12s2.239 10 5 10c.342 0 .677-.069 1-.2"/><path d="m15.194 13.707 3.814 1.86-1.86 3.814"/><path d="M19 15.57c-1.804.885-4.274 1.43-7 1.43-5.523 0-10-2.239-10-5s4.477-5 10-5c4.838 0 8.873 1.718 9.8 4"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2"/>',
    pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    entrance: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>',
    window: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/>',
    stage: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    bar: '<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
    vip: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
    door: '<path d="M18 20V6a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14"/><path d="M2 20h20"/><path d="M14 12v.01"/>',
    music: '<rect width="16" height="20" x="4" y="2" rx="2"/><circle cx="12" cy="14" r="4"/><path d="M12 6h.01"/>',
    kitchen: '<path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"/><path d="M6 17h12"/>',
    wc: '<path d="M7 12h13a1 1 0 0 1 1 1 5 5 0 0 1-5 5h-.598a.5.5 0 0 0-.424.765l1.544 2.47a.5.5 0 0 1-.424.765H5.402a.5.5 0 0 1-.424-.765L7 18"/><path d="M8 18a5 5 0 0 1-5-5V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8"/>',
    cashier: '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/>',
    kids: '<path d="M9 12h.01"/><path d="M15 12h.01"/><path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/>',
    stairs: '<path d="M3 21h5v-5h5v-5h5V6h3"/>',
    column: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
    wall: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M12 3v6"/><path d="M8 9v6"/><path d="M16 9v6"/><path d="M12 15v6"/>',
    ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
    plant: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/>',
  };
  const ICO = (k, s) => SVG(P[k], s);
  const PILLS = [2, 4, 5, 6, 8, 10, 12];
  const MARKS = ['entrance', 'door', 'window', 'stage', 'music', 'bar', 'kitchen', 'wc', 'cashier', 'kids', 'stairs', 'column', 'wall', 'plant', 'vip'];
  // Landmark size on the plan: % of the hall (width × height) when the hall's size is unknown …
  const MARK_SIZE = { entrance: [16, 7], door: [10, 5], window: [34, 4.5], stage: [32, 15], music: [12, 9], bar: [28, 9], kitchen: [26, 18], wc: [14, 12], cashier: [14, 7], kids: [22, 18], stairs: [12, 16], column: [6, 6], wall: [30, 3], plant: [8, 8], vip: [36, 28] };
  // … and in metres when it is known (drawn to scale, never smaller than a finger).
  const MARK_M = { entrance: [2.2, 0.6], door: [1.2, 0.5], window: [4, 0.35], stage: [4, 2.5], music: [1.6, 1.2], bar: [4, 1.2], kitchen: [4, 3], wc: [2.2, 2], cashier: [1.8, 0.9], kids: [3, 3], stairs: [1.6, 3], column: [0.6, 0.6], wall: [4, 0.25], plant: [0.8, 0.8], vip: [5, 4] };
  const ROT_STEP = 45;
  /*
   * Rotation geometry. A quarter turn (90° / 270°) is a real dimension swap: the item is drawn with its width and
   * height exchanged and its box is NOT rotated by CSS, so it sits flush against any wall and its clamp uses the
   * true footprint. 180° is the same footprint as 0°. Only the diagonal steps (45°, 135°, …) keep a CSS rotation
   * (clamped by the rotated bounding box). Table text always stays upright.
   */
  const vertical = (r) => ((r || 0) % 180) === 90;
  const tiltOf = (r) => ((r || 0) % 90 ? r : 0);
  // Smallest landmark a finger can still grab (px, before the swap).
  const MARK_MIN = { window: [74, 20], vip: [120, 90], column: [24, 24], wall: [60, 10] };
  const KINDS = ['rect', 'square', 'round', 'booth', 'vip'];
  const MAX_SEATS = 30,
    LIFT_MS = 190,
    GRID = 2.5,
    HISTORY = 10,
    MAX_ZONES = 10;
  const kindOf = (t, meta) => {
    const k = meta?.[String(t.number)]?.kind;
    return KINDS.includes(k) ? k : t.shape === 'round' ? 'round' : 'rect';
  };
  const rotOf = (v) => (((Math.round(Number(v) / ROT_STEP) * ROT_STEP) % 360) + 360) % 360 || 0;
  const active = (d) => (d.tables || []).filter((t) => t.active !== 0 && t.active !== false);
  const zoneName = (zones, n) => zones?.[String(n)] || (n === 1 ? w().mainHall : w().floor(n));

  // ---------- Step 2 card ----------
  function entry(host, r, d, opts = {}) {
    const t = w(),
      list = active(d).sort((a, b) => a.number - b.number),
      n = list.length,
      s = list.reduce((a, x) => a + (Number(x.seats) || 0), 0),
      z = Math.max(1, Number(d.floors) || 1);
    host.innerHTML = `<div class="rfhe-entry"><div class="rfhe-entry-top"><span class="rfhe-entry-ico">${ICO('grid', 22)}</span><div><h3>${h(t.cardT)}</h3><p class="muted">${h(n ? t.cardSub : t.cardEmpty)}</p></div></div>${n ? `<span class="rfhe-badge">${h(t.summary(z, n, s))}</span>` : ''}<button type="button" class="rfhe-open" data-he-open>${h(n ? t.edit : t.setup)}</button></div>${n ? `<div class="rfhe-extra"><button type="button" class="quiet" data-he-details>${h(t.details)}</button>${window.RFTableQR ? `<div class="tqr-row" aria-label="${h(t.qr)}"><span class="tqr-row-t">${h(t.qr)}:</span>${list.map((x) => `<button type="button" class="quiet tqr-btn" data-qr-table="${x.number}">${h(t.table)} #${x.number}</button>`).join('')}<button type="button" class="quiet tqr-btn tqr-all" data-qr-all>${h(t.printAll)}</button></div>` : ''}</div>` : ''}`;
    host.querySelector('[data-he-open]').onclick = () => open(r, d, () => opts.reload?.());
    host.querySelector('[data-he-details]')?.addEventListener('click', () => opts.details?.());
    host.querySelectorAll('[data-qr-table]').forEach((b) => (b.onclick = () => window.RFTableQR.open(r, list.map((x) => x.number), Number(b.dataset.qrTable))));
    const qa = host.querySelector('[data-qr-all]');
    if (qa) qa.onclick = () => window.RFTableQR.printAll(r, list.map((x) => x.number));
  }

  // ---------- the editor ----------
  function open(r, d, onSaved) {
    if (document.querySelector('dialog.rfhe')) return;
    const t = w();
    let st = {
      floors: Math.max(1, Math.min(MAX_ZONES, Number(d.floors) || 1)),
      zones: { ...(d.zones || {}) },
      tables: active(d).map((x) => ({ id: x.id, number: Number(x.number), floor: Number(x.floor) || 1, seats: Number(x.seats) || 4, x: Number(x.x) || 50, y: Number(x.y) || 50, kind: kindOf(x, d.meta), rot: rotOf(d.meta?.[String(x.number)]?.rot) || 0, viewUrl: x.view_url || '' })),
      marks: (d.scene || []).map((m) => ({ ...m, rot: rotOf(m.rot) })),
      width: Number(d.width) > 0 ? Number(d.width) : 0,
      length: Number(d.length) > 0 ? Number(d.length) : 0,
      removed: [],
    };
    let floor = 1,
      dirty = false,
      saving = false,
      sheet = null,
      seq = 0;
    const history = [];
    const remember = () => {
      history.push(JSON.stringify(st));
      if (history.length > HISTORY) history.shift();
      dirty = true;
      bar();
    };
    // The hall's real proportions (width × length in metres): a 30 × 10 m hall is drawn three times as wide as long.
    const aspect = () => (st.width > 0 && st.length > 0 ? Math.max(0.2, Math.min(5, st.width / st.length)) : 0.8);
    const sized = () => st.width > 0 && st.length > 0;
    const pxPerM = () => (sized() ? (floorEl.clientWidth || 300) / st.width : 0);
    const dlg = document.createElement('dialog');
    dlg.className = 'rfhe';
    dlg.setAttribute('aria-label', t.cardT);
    dlg.innerHTML = `<div class="rfhe-bar" role="toolbar"><div class="rfhe-left"><button type="button" class="rfhe-ib" data-he-close aria-label="${h(t.back)}">${ICO('x')}</button><button type="button" class="rfhe-ib" data-he-undo aria-label="${h(t.undo)}" disabled>${ICO('undo')}</button></div><div class="rfhe-mid"><div class="rfhe-zrow"><div class="rfhe-zones" role="tablist" data-he-zones></div><button type="button" class="rfhe-zadd" data-he-zadd aria-label="+ ${h(t.addZone)}" title="+ ${h(t.addZone)}">${ICO('plus', 16)}</button></div><span class="rfhe-count" data-he-count></span></div><button type="button" class="rfhe-done" data-he-done>${ICO('check')}<span>${h(t.done)}</span></button></div><div class="rfhe-stage" data-he-stage><div class="rfhe-zoom" data-he-zoomwrap><div class="rfhe-floor" data-he-floor><i class="rfhe-guide v" hidden></i><i class="rfhe-guide h" hidden></i></div></div></div><div class="rfhe-foot"><p class="rfhe-hint">${h(t.hint)}</p><div class="rfhe-tools"><button type="button" class="rfhe-add" data-he-add>${ICO('plus')}<span>${h(t.add)}</span></button><button type="button" class="rfhe-pill" data-he-mark aria-haspopup="menu">${ICO('pin', 18)}<span>${h(t.addMark)}</span></button><button type="button" class="rfhe-pill" data-he-size aria-haspopup="dialog" title="${h(t.size)}">${ICO('ruler', 18)}<span data-he-size-t></span></button><div class="rfhe-zoomctl" role="group"><button type="button" data-he-z="-1" aria-label="${h(t.zoomOut)}">${ICO('minus', 18)}</button><button type="button" data-he-z="0" class="rfhe-zv" aria-label="${h(t.zoomReset)}">100%</button><button type="button" data-he-z="1" aria-label="${h(t.zoomIn)}">${ICO('plus', 18)}</button></div></div></div>`;
    document.body.append(dlg);
    document.documentElement.classList.add('rfhe-open');
    dlg.showModal();
    const stage = dlg.querySelector('[data-he-stage]'),
      zoomEl = dlg.querySelector('[data-he-zoomwrap]'),
      floorEl = dlg.querySelector('[data-he-floor]'),
      gv = floorEl.querySelector('.rfhe-guide.v'),
      gh = floorEl.querySelector('.rfhe-guide.h');

    // ----- sizes & geometry (the hall keeps its real proportions) -----
    const fit = () => {
      const pad = 16,
        W = stage.clientWidth - pad * 2,
        H = stage.clientHeight - pad * 2;
      if (W < 50 || H < 50) return;
      let fw = W,
        fh = W / aspect();
      if (fh > H) {
        fh = H;
        fw = H * aspect();
      }
      floorEl.style.width = fw + 'px';
      floorEl.style.height = fh + 'px';
      // The grid: one cell per metre (5 m in big halls), so the owner sees the scale.
      if (sized()) {
        const cell = Math.max(st.width, st.length) > 40 ? 5 : 1;
        floorEl.style.backgroundSize = `${(cell / st.width) * 100}% ${(cell / st.length) * 100}%`;
        floorEl.dataset.cell = `${st.width} × ${st.length} m · ${t.cell(cell)}`;
      } else {
        floorEl.style.backgroundSize = '';
        delete floorEl.dataset.cell;
      }
      paint();
    };
    // A table's footprint with its chairs, in metres (used when the hall's size is known).
    const metresOf = (x) => {
      const n = x.seats;
      if (x.kind === 'round') return [1.0 + 0.1 * n, 1.0 + 0.1 * n];
      if (x.kind === 'square') return [1.5 + 0.12 * Math.max(0, n - 4), 1.5 + 0.12 * Math.max(0, n - 4)];
      if (x.kind === 'booth') return [Math.max(1.6, Math.ceil(n / 2) * 0.65 + 0.4), 2.0];
      if (x.kind === 'vip') return [2.2 + 0.18 * n, 2.4];
      return [Math.max(1.4, Math.ceil(n / 2) * 0.7 + 0.3), 1.6];
    };
    const sizeOf = (x) => {
      if (sized()) {
        const k = pxPerM(),
          [mw, mh] = metresOf(x);
        return { w: Math.max(38, mw * k), h: Math.max(32, mh * k) };
      }
      const unit = Math.min(floorEl.clientWidth, floorEl.clientHeight) || 300;
      const base = unit * Math.max(0.15, Math.min(0.32, 0.12 + 0.014 * x.seats));
      if (x.kind === 'round') return { w: Math.max(52, base), h: Math.max(52, base) };
      if (x.kind === 'square') return { w: Math.max(52, base * 0.95), h: Math.max(52, base * 0.95) };
      if (x.kind === 'vip') return { w: Math.max(60, base * 1.4), h: Math.max(50, base * 1.05) };
      if (x.kind === 'booth') return { w: Math.max(58, base * 1.2), h: Math.max(48, base * 0.95) };
      return { w: Math.max(56, base * (x.seats > 4 ? 1.45 : 1.15)), h: Math.max(42, base * 0.72) };
    };
    // The table's drawn box: width and height swapped for a quarter turn.
    const boxOf = (x) => {
      const s = sizeOf(x);
      return x.kind !== 'round' && vertical(x.rot) ? { w: s.h, h: s.w } : s;
    };
    // Half of the table's footprint (the rotated bounding box on a diagonal), in % of the hall.
    const halfPct = (x) => {
      const s = boxOf(x),
        a = ((x.kind === 'round' ? 0 : tiltOf(x.rot)) * Math.PI) / 180,
        bw = Math.abs(s.w * Math.cos(a)) + Math.abs(s.h * Math.sin(a)),
        bh = Math.abs(s.w * Math.sin(a)) + Math.abs(s.h * Math.cos(a));
      return { hw: (bw / 2 / (floorEl.clientWidth || 1)) * 100, hh: (bh / 2 / (floorEl.clientHeight || 1)) * 100 };
    };
    // A landmark's drawn size in px (to scale when the hall's size is known, never smaller than a finger),
    // width and height swapped for a quarter turn; never larger than the hall.
    const markPx = (m) => {
      const FW = floorEl.clientWidth || 300,
        FH = floorEl.clientHeight || 300,
        [minW, minH] = MARK_MIN[m.type] || [74, 28];
      let w, hh;
      if (sized() && MARK_M[m.type]) {
        const [mw, mh] = MARK_M[m.type];
        w = (mw / st.width) * FW;
        hh = (mh / st.length) * FH;
      } else {
        const [pw, ph] = MARK_SIZE[m.type] || [10, 8];
        w = (pw / 100) * FW;
        hh = (ph / 100) * FH;
      }
      w = Math.max(minW, w);
      hh = Math.max(minH, hh);
      if (vertical(m.rot)) [w, hh] = [hh, w];
      return { w: Math.min(FW, w), h: Math.min(FH, hh) };
    };
    // … and in % of the hall (the footprint used by every clamp: drag, drop, rotate, add).
    const markPct = (m) => {
      const s = markPx(m),
        a = (tiltOf(m.rot) * Math.PI) / 180,
        bw = Math.abs(s.w * Math.cos(a)) + Math.abs(s.h * Math.sin(a)),
        bh = Math.abs(s.w * Math.sin(a)) + Math.abs(s.h * Math.cos(a));
      return [Math.min(100, (bw / (floorEl.clientWidth || 1)) * 100), Math.min(100, (bh / (floorEl.clientHeight || 1)) * 100)];
    };
    // 100% flush against every wall: the footprint's edge may touch the hall border, never cross it.
    const clampPos = (x, px, py) => {
      const { hw, hh } = halfPct(x);
      const fit = (half, v) => (half >= 50 ? 50 : Math.max(half, Math.min(100 - half, v)));
      return { x: fit(hw, px), y: fit(hh, py) };
    };
    const clampMark = (m, px, py) => {
      const [mw, mh] = markPct(m);
      return { x: Math.max(mw / 2, Math.min(100 - mw / 2, px)), y: Math.max(mh / 2, Math.min(100 - mh / 2, py)) };
    };
    const onFloor = () => st.tables.filter((x) => x.floor === floor);
    const overlaps = (x, px, py) => {
      const a = halfPct(x);
      return onFloor().some((o) => {
        if (o === x) return false;
        const b = halfPct(o);
        return Math.abs(o.x - px) < a.hw + b.hw + 0.8 && Math.abs(o.y - py) < a.hh + b.hh + 0.8;
      });
    };
    const snap = (v) => Math.round(v / GRID) * GRID;
    // Nearest free spot on the grid (spiral search) — the overlap guard, "+ Stol" and Nusxalash use it.
    const freeNear = (x, px, py) => {
      for (let ring = 0; ring <= 40; ring++)
        for (let dx = -ring; dx <= ring; dx++)
          for (let dy = -ring; dy <= ring; dy++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
            const c = clampPos(x, snap(px + dx * GRID), snap(py + dy * GRID));
            if (!overlaps(x, c.x, c.y)) return c;
          }
      return null;
    };
    const keyOf = (x) => x.key || x.id;
    const findT = (k) => st.tables.find((x) => keyOf(x) === k);
    const findM = (k) => st.marks.find((m) => m.id === k);
    const nextNumber = () => {
      const used = new Set(st.tables.map((x) => x.number));
      let n = 1;
      while (used.has(n)) n++;
      return n;
    };

    // ----- painting -----
    // One upright stack: the number, then the guest icon with the seat count (never on top of each other).
    const label = (x) => `<span class="rfhe-lbl"><b>#${x.number}</b><span class="rfhe-seats">${ICO('user', 12)}${x.seats}</span></span>`;
    const tableHtml = (x) => {
      const s = boxOf(x);
      return `<button type="button" class="rfhe-t k-${x.kind}${vertical(x.rot) && x.kind !== 'round' ? ' r90' : ''}${x.viewUrl ? ' has-pano' : ''}" data-he-t="${h(keyOf(x))}" style="left:${x.x}%;top:${x.y}%;width:${s.w}px;height:${s.h}px;--rot:${x.kind === 'round' ? 0 : tiltOf(x.rot)}deg" aria-label="${h(t.table)} #${x.number}, ${x.seats} ${h(t.seats)}">${label(x)}</button>`;
    };
    const markHtml = (m) => {
      const s = markPx(m),
        r = m.rot || 0;
      return `<button type="button" class="rfhe-m m-${m.type}${vertical(r) ? ' vert' + (r === 270 ? ' r270' : '') : ''}" data-he-m="${h(m.id)}" style="left:${m.x}%;top:${m.y}%;width:${s.w}px;height:${s.h}px;--rot:${tiltOf(r)}deg" aria-label="${h(t.marks[m.type] || m.type)}">${ICO(m.type, 15)}<span>${h(t.marks[m.type] || m.type)}</span></button>`;
    };
    function bar() {
      dlg.querySelector('[data-he-zones]').innerHTML = Array.from({ length: st.floors }, (_, i) => `<button type="button" role="tab" aria-selected="${floor === i + 1}" data-he-zone="${i + 1}">${h(zoneName(st.zones, i + 1))}</button>`).join('');
      dlg.querySelector('[data-he-zadd]').hidden = st.floors >= MAX_ZONES;
      dlg.querySelector('[data-he-zones] [aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      dlg.querySelector('[data-he-count]').textContent = t.count(onFloor().length);
      dlg.querySelector('[data-he-undo]').disabled = !history.length;
    }
    function paint() {
      bar();
      floorEl.querySelectorAll('.rfhe-t,.rfhe-m').forEach((el) => el.remove());
      // Nothing outside the hall: items saved before the footprint clamp (or a hall made smaller) are nudged in.
      if (floorEl.clientWidth > 50) {
        for (const m of st.marks.filter((m) => m.floor === floor)) Object.assign(m, clampMark(m, m.x, m.y));
        for (const x of onFloor()) Object.assign(x, clampPos(x, x.x, x.y));
      }
      for (const m of st.marks.filter((m) => m.floor === floor)) floorEl.insertAdjacentHTML('beforeend', markHtml(m));
      for (const x of onFloor()) floorEl.insertAdjacentHTML('beforeend', tableHtml(x));
    }

    // ----- zoom & pan -----
    let zoom = { z: 1, px: 0, py: 0 };
    const applyZoom = () => {
      zoom.z = Math.max(0.6, Math.min(3, zoom.z));
      const lim = (v, size) => Math.max(-size * (zoom.z - 0.4), Math.min(size * (zoom.z - 0.4), v));
      zoom.px = zoom.z <= 1 ? 0 : lim(zoom.px, floorEl.clientWidth / 2);
      zoom.py = zoom.z <= 1 ? 0 : lim(zoom.py, floorEl.clientHeight / 2);
      zoomEl.style.transform = `translate(${zoom.px}px,${zoom.py}px) scale(${zoom.z})`;
      dlg.querySelector('.rfhe-zv').textContent = Math.round(zoom.z * 100) + '%';
    };
    dlg.querySelector('.rfhe-zoomctl').onclick = (e) => {
      const b = e.target.closest('[data-he-z]');
      if (!b) return;
      const k = Number(b.dataset.heZ);
      if (k === 0) zoom = { z: 1, px: 0, py: 0 };
      else zoom.z = Math.round((zoom.z + k * 0.25) * 100) / 100;
      applyZoom();
    };
    // Pinch: two fingers anywhere on the stage.
    const touches = new Map();
    let pinch = null;
    stage.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType !== 'touch') return;
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2 && !(g && g.lifted)) {
          if (g) cancelGesture();
          const [a, b] = [...touches.values()];
          pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: zoom.z, px: zoom.px, py: zoom.py, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        }
      },
      true,
    );
    stage.addEventListener(
      'pointermove',
      (e) => {
        if (!touches.has(e.pointerId)) return;
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (!pinch || touches.size < 2) return;
        const [a, b] = [...touches.values()];
        zoom.z = pinch.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
        zoom.px = pinch.px + ((a.x + b.x) / 2 - pinch.mx);
        zoom.py = pinch.py + ((a.y + b.y) / 2 - pinch.my);
        applyZoom();
      },
      true,
    );
    const lift = (e) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
    };
    stage.addEventListener('pointerup', lift, true);
    stage.addEventListener('pointercancel', lift, true);

    // ----- adding -----
    function addAt(px, py) {
      remember();
      const x = { key: 'new-' + ++seq, number: nextNumber(), floor, seats: 4, x: px, y: py, kind: 'rect', rot: 0, viewUrl: '', fresh: true };
      const c = freeNear(x, px, py) || clampPos(x, px, py);
      Object.assign(x, c);
      st.tables.push(x);
      paint();
      openSheet(x, true);
    }
    function addMark(type) {
      remember();
      const m = { id: 'm' + Date.now().toString(36) + ++seq, type, floor, x: 50, y: 50, rot: 0 };
      const [, mh] = markPct(m);
      // Doors on the bottom wall, windows on the top one; everything else in the middle (then dragged).
      m.y = type === 'entrance' || type === 'door' ? 100 - mh / 2 : type === 'window' || type === 'wall' ? mh / 2 : 50;
      // Never on top of another landmark: step sideways (then down) to the first free spot.
      const busy = (x, y) => st.marks.some((o) => o.floor === floor && Math.abs(o.x - x) < 7 && Math.abs(o.y - y) < 7);
      for (let i = 0; i < 40 && busy(m.x, m.y); i++) {
        m.x += 12;
        if (m.x > 92) {
          m.x = 12;
          m.y = Math.min(92, m.y + 12);
        }
      }
      st.marks.push(m);
      paint();
    }

    // ----- sheets -----
    function closeSheet(cancel) {
      if (!sheet) return;
      const { el, x, undoOnCancel } = sheet;
      if (cancel && x?.fresh) {
        st.tables = st.tables.filter((o) => o !== x);
        if (undoOnCancel) history.pop();
        paint();
      }
      sheet = null;
      el.classList.remove('in');
      setTimeout(() => el.remove(), 180);
    }
    function sheetShell(html, label) {
      closeSheet(false);
      const el = document.createElement('div');
      el.className = 'rfhe-sheet-wrap';
      el.innerHTML = `<div class="rfhe-sheet" role="dialog" aria-modal="true" aria-label="${h(label)}">${html}</div>`;
      dlg.append(el);
      requestAnimationFrame(() => el.classList.add('in'));
      // A tap outside closes it — on pointerdown, so the click of the tap that opened it does not.
      el.addEventListener('pointerdown', (e) => {
        if (e.target === el) closeSheet(true);
      });
      return el;
    }
    function openSheet(x, isNew) {
      const draft = { seats: x.seats, kind: x.kind, number: x.number };
      const el = sheetShell(
        `<div class="rfhe-sh-head"><h3>${h(t.how)}</h3><label class="rfhe-num"><span>${h(t.number)}</span><b>#</b><input type="number" inputmode="numeric" min="1" max="999" value="${draft.number}" data-sh-number></label></div><div class="rfhe-pills">${PILLS.map((n) => `<button type="button" class="rfhe-qp${n === draft.seats ? ' on' : ''}" data-sh-pill="${n}">${n}</button>`).join('')}</div><div class="rfhe-step"><span>${h(t.custom)}</span><div class="rfhe-stepper"><button type="button" data-sh-dec aria-label="−1">${ICO('minus')}</button><input type="number" inputmode="numeric" min="1" max="${MAX_SEATS}" value="${draft.seats}" data-sh-seats aria-label="${h(t.how)}"><button type="button" data-sh-inc aria-label="+1">${ICO('plus')}</button></div></div><div class="rfhe-shape" role="radiogroup" aria-label="${h(t.shape)}">${KINDS.map((k) => `<button type="button" role="radio" aria-checked="${draft.kind === k}" data-sh-kind="${k}"><i class="sh-${k}"></i>${h(t[k])}</button>`).join('')}</div>${isNew ? '' : `<div class="rfhe-acts"><button type="button" data-sh-rot ${x.kind === 'round' ? 'disabled' : ''}>${ICO('rotate', 18)}<span>${h(t.rotate)} 45°</span></button><button type="button" data-sh-dup>${ICO('copy', 18)}<span>${h(t.dup)}</span></button><label class="rfhe-pano${x.viewUrl ? ' on' : ''}">${ICO('pano', 18)}<span data-sh-pano-t>${h(t.pano)}</span><input type="file" accept="image/jpeg,image/png,image/webp" data-sh-pano hidden></label></div>${x.viewUrl ? `<button type="button" class="rfhe-panoview" data-sh-panoview>${ICO('pano', 16)}${h(t.panoView)}</button>` : ''}`}<p class="rfhe-err" data-sh-err hidden></p><div class="rfhe-sh-actions">${isNew ? '' : `<button type="button" class="rfhe-del" data-sh-del>${ICO('trash', 18)}<span>${h(t.del)}</span></button>`}<button type="button" class="rfhe-ok" data-sh-ok>${ICO('check')}<span>${h(t.ok)}</span></button></div>`,
        t.how,
      );
      sheet = { el, x, isNew, undoOnCancel: isNew };
      const seatsIn = el.querySelector('[data-sh-seats]'),
        numIn = el.querySelector('[data-sh-number]'),
        err = el.querySelector('[data-sh-err]');
      const setSeats = (n) => {
        draft.seats = Math.max(1, Math.min(MAX_SEATS, Math.round(Number(n) || 1)));
        seatsIn.value = draft.seats;
        el.querySelectorAll('[data-sh-pill]').forEach((b) => b.classList.toggle('on', Number(b.dataset.shPill) === draft.seats));
      };
      const apply = () => {
        const num = Math.round(Number(numIn.value));
        if (!(num >= 1 && num <= 999) || st.tables.some((o) => o !== x && o.number === num)) {
          err.hidden = false;
          err.textContent = t.taken(numIn.value || '?');
          numIn.focus();
          return;
        }
        if (!isNew && (draft.seats !== x.seats || draft.kind !== x.kind || num !== x.number)) remember();
        Object.assign(x, { seats: draft.seats, kind: draft.kind, number: num });
        if (x.kind === 'round') x.rot = 0;
        delete x.fresh;
        const c = overlaps(x, x.x, x.y) ? freeNear(x, x.x, x.y) : clampPos(x, x.x, x.y);
        if (c) Object.assign(x, c);
        closeSheet(false);
        paint();
      };
      el.querySelectorAll('[data-sh-pill]').forEach((b) => (b.onclick = () => (setSeats(b.dataset.shPill), apply())));
      el.querySelector('[data-sh-dec]').onclick = () => setSeats(draft.seats - 1);
      el.querySelector('[data-sh-inc]').onclick = () => setSeats(draft.seats + 1);
      seatsIn.onchange = () => setSeats(seatsIn.value);
      el.querySelectorAll('[data-sh-kind]').forEach(
        (b) =>
          (b.onclick = () => {
            draft.kind = b.dataset.shKind;
            el.querySelectorAll('[data-sh-kind]').forEach((o) => o.setAttribute('aria-checked', String(o === b)));
            const rot = el.querySelector('[data-sh-rot]');
            if (rot) rot.disabled = draft.kind === 'round';
          }),
      );
      el.querySelector('[data-sh-ok]').onclick = () => (setSeats(seatsIn.value), apply());
      // Rotate 45° (every shape but round): right away, the sheet stays open.
      el.querySelector('[data-sh-rot]')?.addEventListener('click', () => {
        if (x.kind === 'round') return;
        remember();
        x.rot = ((x.rot || 0) + ROT_STEP) % 360;
        const c = overlaps(x, x.x, x.y) ? freeNear(x, x.x, x.y) : clampPos(x, x.x, x.y);
        if (c) Object.assign(x, c);
        paint();
      });
      // Duplicate: same seats, shape and rotation, the next number, the nearest free spot beside it.
      el.querySelector('[data-sh-dup]')?.addEventListener('click', () => {
        remember();
        const c = { key: 'new-' + ++seq, number: nextNumber(), floor: x.floor, seats: x.seats, kind: x.kind, rot: x.rot, viewUrl: '', x: x.x, y: x.y };
        const spot = freeNear(c, x.x + halfPct(x).hw * 2 + 1, x.y);
        if (!spot) {
          history.pop();
          return toast(t.full, 'info');
        }
        Object.assign(c, spot);
        st.tables.push(c);
        closeSheet(false);
        paint();
      });
      // The owner's own 360° photo of this table (stored as the table's view_url).
      el.querySelector('[data-sh-pano]')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const lbl = el.querySelector('[data-sh-pano-t]');
        lbl.textContent = t.panoBusy;
        try {
          const url = typeof uploadPanorama === 'function' ? await uploadPanorama(file, r.id) : null;
          if (!url) throw new Error('360°');
          remember();
          x.viewUrl = url;
          toast(t.panoUp, 'success');
          openSheet(x, false);
          paint();
        } catch (err2) {
          lbl.textContent = t.pano;
          toast(err2.message, 'error');
        }
      });
      el.querySelector('[data-sh-panoview]')?.addEventListener('click', () => {
        const title = `${t.table} #${x.number} · ${x.seats} ${t.seats}`;
        if (window.RFPano360) window.RFPano360.open({ url: x.viewUrl, title });
        else window.RFGrowth?.panorama?.(x.viewUrl, title);
      });
      el.querySelector('[data-sh-del]')?.addEventListener('click', () => {
        remember();
        st.tables = st.tables.filter((o) => o !== x);
        if (x.id) st.removed.push(x.id);
        closeSheet(false);
        paint();
      });
    }
    function markSheet(m) {
      const el = sheetShell(`<div class="rfhe-sh-head"><h3>${ICO(m.type, 20)} ${h(t.marks[m.type] || m.type)}</h3></div><p class="rfhe-sub">${h(t.markHint)}</p><div class="rfhe-acts"><button type="button" data-sh-mrot>${ICO('rotate', 18)}<span>${h(t.markRot)}</span></button></div><div class="rfhe-sh-actions"><button type="button" class="rfhe-del" data-sh-del>${ICO('trash', 18)}<span>${h(t.del)}</span></button><button type="button" class="rfhe-ok" data-sh-ok>${ICO('check')}<span>${h(t.ok)}</span></button></div>`, t.marks[m.type]);
      sheet = { el, x: null };
      el.querySelector('[data-sh-ok]').onclick = () => closeSheet(false);
      el.querySelector('[data-sh-mrot]').onclick = () => {
        remember();
        m.rot = ((m.rot || 0) + ROT_STEP) % 360;
        // Rotating next to a wall nudges the landmark back inside the hall.
        Object.assign(m, clampMark(m, m.x, m.y));
        paint();
      };
      el.querySelector('[data-sh-del]').onclick = () => {
        remember();
        st.marks = st.marks.filter((o) => o !== m);
        closeSheet(false);
        paint();
      };
    }
    function markMenu() {
      const el = sheetShell(`<div class="rfhe-sh-head"><h3>${ICO('pin', 20)} ${h(t.addMark)}</h3></div><div class="rfhe-marks">${MARKS.map((k) => `<button type="button" data-sh-mark="${k}">${ICO(k, 22)}<span>${h(t.marks[k])}</span></button>`).join('')}</div>`, t.addMark);
      sheet = { el, x: null };
      el.querySelectorAll('[data-sh-mark]').forEach(
        (b) =>
          (b.onclick = () => {
            closeSheet(false);
            addMark(b.dataset.shMark);
          }),
      );
    }
    function sizeSheet() {
      const el = sheetShell(
        `<div class="rfhe-sh-head"><h3>${ICO('ruler', 20)} ${h(t.sizeT)}</h3></div><p class="rfhe-sub">${h(t.sizeHint)}</p><div class="rfhe-size"><label><span>${h(t.widthL)}</span><input type="number" inputmode="decimal" min="2" max="300" step="0.5" value="${st.width || ''}" placeholder="12" data-sh-w><b>m</b></label><span class="rfhe-x">×</span><label><span>${h(t.lengthL)}</span><input type="number" inputmode="decimal" min="2" max="300" step="0.5" value="${st.length || ''}" placeholder="8" data-sh-l><b>m</b></label></div><p class="rfhe-sub" data-sh-area></p><p class="rfhe-err" data-sh-err hidden></p><div class="rfhe-sh-actions"><button type="button" class="rfhe-ok" data-sh-ok>${ICO('check')}<span>${h(t.ok)}</span></button></div>`,
        t.sizeT,
      );
      sheet = { el, x: null };
      const wIn = el.querySelector('[data-sh-w]'),
        lIn = el.querySelector('[data-sh-l]'),
        err = el.querySelector('[data-sh-err]'),
        area = el.querySelector('[data-sh-area]');
      const show = () => {
        const a = Number(wIn.value) * Number(lIn.value);
        area.textContent = a > 0 ? `${Math.round(a * 10) / 10} m²` : '';
      };
      wIn.oninput = lIn.oninput = show;
      show();
      el.querySelector('[data-sh-ok]').onclick = () => {
        const wv = Math.round(Number(wIn.value) * 10) / 10,
          lv = Math.round(Number(lIn.value) * 10) / 10;
        if (!(wv >= 2 && wv <= 300 && lv >= 2 && lv <= 300)) {
          err.hidden = false;
          err.textContent = t.sizeErr;
          return;
        }
        if (wv !== st.width || lv !== st.length) {
          remember();
          st.width = wv;
          st.length = lv;
        }
        closeSheet(false);
        sizeLabel();
        fit();
        // Tables keep their places; any that now overlap or stick out move to the nearest free spot.
        for (const x of st.tables) {
          const c = overlaps(x, x.x, x.y) ? freeNear(x, x.x, x.y) : clampPos(x, x.x, x.y);
          if (c) Object.assign(x, c);
        }
        paint();
      };
    }
    const sizeLabel = () => {
      const el = dlg.querySelector('[data-he-size-t]');
      if (el) el.textContent = sized() ? `${st.width} × ${st.length} m` : t.sizeNone;
    };
    function zoneSheet(n) {
      const isNew = !n;
      if (isNew && st.floors >= MAX_ZONES) return toast(t.zoneMax, 'info');
      const num = n || st.floors + 1;
      const current = isNew ? '' : zoneName(st.zones, num);
      const sugg = [t.mainHall, t.floor(num), t.terrace, t.booths];
      const el = sheetShell(`<div class="rfhe-sh-head"><h3>${h(isNew ? t.zoneNew : t.zoneT)}</h3></div><input class="rfhe-zin" maxlength="40" value="${h(current)}" placeholder="${h(t.floor(num))}" data-sh-zone><div class="rfhe-sugg">${sugg.map((s) => `<button type="button" data-sh-sugg="${h(s)}">${h(s)}</button>`).join('')}</div><div class="rfhe-sh-actions"><button type="button" class="rfhe-ok" data-sh-ok>${ICO('check')}<span>${h(t.zoneSave)}</span></button></div>`, t.zoneT);
      sheet = { el, x: null };
      const inp = el.querySelector('[data-sh-zone]');
      el.querySelectorAll('[data-sh-sugg]').forEach((b) => (b.onclick = () => (inp.value = b.dataset.shSugg)));
      el.querySelector('[data-sh-ok]').onclick = () => {
        const name = inp.value.trim().slice(0, 40);
        remember();
        if (isNew) st.floors = num;
        if (name) st.zones[String(num)] = name;
        else delete st.zones[String(num)];
        floor = num;
        closeSheet(false);
        paint();
      };
    }

    // ----- press, hold, lift, drag, snap, drop -----
    let g = null;
    const pct = (e) => {
      const b = floorEl.getBoundingClientRect();
      return { x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100 };
    };
    const item = (gest) => (gest.kind === 't' ? findT(gest.key) : findM(gest.key));
    function moveTo(gest, p) {
      const it = item(gest);
      if (!it) return;
      let nx = p.x - gest.dx,
        ny = p.y - gest.dy;
      let sx = null,
        sy = null;
      if (gest.kind === 't') {
        const others = onFloor().filter((o) => o !== it);
        sx = others.find((o) => Math.abs(o.x - nx) < 1.4);
        sy = others.find((o) => Math.abs(o.y - ny) < 1.4);
        if (sx) nx = sx.x;
        if (sy) ny = sy.y;
        const c = clampPos(it, nx, ny);
        nx = c.x;
        ny = c.y;
      } else {
        const c = clampMark(it, nx, ny);
        nx = c.x;
        ny = c.y;
      }
      it.x = Math.round(nx * 10) / 10;
      it.y = Math.round(ny * 10) / 10;
      gest.el.style.left = it.x + '%';
      gest.el.style.top = it.y + '%';
      gv.hidden = !sx;
      gh.hidden = !sy;
      if (sx) gv.style.left = it.x + '%';
      if (sy) gh.style.top = it.y + '%';
    }
    function cancelGesture() {
      if (!g) return;
      clearTimeout(g.timer);
      g.el?.classList.remove('press');
      g = null;
    }
    floorEl.addEventListener('pointerdown', (e) => {
      if (saving || sheet || pinch || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (g) return; // a second finger: the pinch takes it
      const tEl = e.target.closest('.rfhe-t'),
        mEl = tEl ? null : e.target.closest('.rfhe-m');
      const el = tEl || mEl;
      const p = pct(e);
      floorEl.setPointerCapture(e.pointerId);
      g = { id: e.pointerId, el, kind: tEl ? 't' : mEl ? 'm' : null, key: tEl ? tEl.dataset.heT : mEl ? mEl.dataset.heM : null, start: { cx: e.clientX, cy: e.clientY }, moved: false, lifted: false, pan: false, last: p, raf: 0, zp: { px: zoom.px, py: zoom.py } };
      if (el) {
        const it = item(g);
        g.dx = p.x - it.x;
        g.dy = p.y - it.y;
        el.classList.add('press');
        g.timer = setTimeout(() => {
          if (!g || g.moved || pinch) return;
          g.lifted = true;
          g.before = JSON.stringify(st);
          el.classList.remove('press');
          el.classList.add('lifted');
          try {
            navigator.vibrate?.(15);
          } catch {}
        }, LIFT_MS);
      }
      e.preventDefault();
    });
    floorEl.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id || pinch) return;
      const dx = e.clientX - g.start.cx,
        dy = e.clientY - g.start.cy;
      if (!g.lifted) {
        if (Math.hypot(dx, dy) > 10) {
          g.moved = true;
          clearTimeout(g.timer);
          g.el?.classList.remove('press');
          // Zoomed in: one finger on an empty spot pans the hall.
          if (!g.el && zoom.z > 1) g.pan = true;
        }
        if (g.pan) {
          zoom.px = g.zp.px + dx;
          zoom.py = g.zp.py + dy;
          applyZoom();
        }
        return;
      }
      g.last = pct(e);
      if (!g.raf)
        g.raf = requestAnimationFrame(() => {
          if (!g) return;
          g.raf = 0;
          moveTo(g, g.last);
        });
      e.preventDefault();
    });
    const end = (e, cancelled) => {
      if (!g || e.pointerId !== g.id) return;
      const cur = g;
      g = null;
      clearTimeout(cur.timer);
      if (cur.raf) cancelAnimationFrame(cur.raf);
      try {
        floorEl.releasePointerCapture(e.pointerId);
      } catch {}
      gv.hidden = gh.hidden = true;
      cur.el?.classList.remove('press');
      if (cur.lifted) {
        moveTo(cur, cur.last);
        const it = item(cur);
        if (cur.kind === 't' && it) {
          // Release: snap to the grid; if it landed on another table, the nearest free spot.
          // Near a wall the table stays flush on it (0 px gap); elsewhere it snaps to the grid.
          const { hw, hh } = halfPct(it),
            axis = (v, lo, hi) => (v - lo < GRID / 2 ? lo : hi - v < GRID / 2 ? hi : snap(v));
          const snapped = clampPos(it, axis(it.x, hw, 100 - hw), axis(it.y, hh, 100 - hh));
          const spot = overlaps(it, snapped.x, snapped.y) ? freeNear(it, snapped.x, snapped.y) || snapped : snapped;
          it.x = spot.x;
          it.y = spot.y;
          cur.el.classList.add('settle');
          cur.el.style.left = it.x + '%';
          cur.el.style.top = it.y + '%';
        }
        gv.hidden = gh.hidden = true; // the last move may have shown them again
        cur.el.classList.remove('lifted');
        cur.el.classList.add('drop');
        setTimeout(() => cur.el.classList.remove('drop', 'settle'), 240);
        if (cur.before !== JSON.stringify(st)) {
          history.push(cur.before);
          if (history.length > HISTORY) history.shift();
          dirty = true;
          bar();
        }
        return;
      }
      if (cancelled || cur.moved) return;
      if (cur.kind === 't') openSheet(findT(cur.key), false);
      else if (cur.kind === 'm') markSheet(findM(cur.key));
      else {
        const p = pct(e);
        if (p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100) addAt(p.x, p.y);
      }
    };
    floorEl.addEventListener('pointerup', (e) => end(e, false));
    floorEl.addEventListener('pointercancel', (e) => end(e, true));
    floorEl.addEventListener('contextmenu', (e) => e.preventDefault());

    // ----- bars -----
    dlg.querySelector('[data-he-add]').onclick = () => {
      const probe = { seats: 4, kind: 'rect', rot: 0 };
      const s = freeNear(probe, 50, 50);
      if (!s) return toast(t.full, 'info');
      addAt(s.x, s.y);
    };
    dlg.querySelector('[data-he-mark]').onclick = () => markMenu();
    dlg.querySelector('[data-he-size]').onclick = () => sizeSheet();
    sizeLabel();
    dlg.querySelector('[data-he-zadd]').onclick = () => zoneSheet(0);
    dlg.querySelector('[data-he-zones]').onclick = (e) => {
      const b = e.target.closest('[data-he-zone]');
      if (!b) return;
      const n = Number(b.dataset.heZone);
      if (n === floor) return zoneSheet(n); // the active pill: rename
      floor = n;
      zoom = { z: 1, px: 0, py: 0 };
      applyZoom();
      paint();
    };
    dlg.querySelector('[data-he-undo]').onclick = () => {
      if (!history.length) return;
      closeSheet(false);
      st = JSON.parse(history.pop());
      floor = Math.min(floor, st.floors);
      dirty = true;
      sizeLabel();
      fit();
    };
    const close = () => {
      window.removeEventListener('resize', fit);
      document.documentElement.classList.remove('rfhe-open');
      dlg.close();
      dlg.remove();
    };
    const tryClose = () => {
      if (sheet) return closeSheet(true);
      if (dirty && !confirm(t.unsaved)) return;
      close();
    };
    dlg.querySelector('[data-he-close]').onclick = tryClose;
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      tryClose();
    });
    const done = dlg.querySelector('[data-he-done]');
    done.onclick = async () => {
      if (sheet) closeSheet(true);
      if (!dirty) return close();
      saving = true;
      done.disabled = true;
      done.querySelector('span').textContent = t.saving;
      try {
        const res = await call('/api/tables', 'POST', {
          action: 'hall_save',
          restaurantId: r.id,
          floors: st.floors,
          zones: st.zones,
          scene: st.marks.map((m) => ({ id: String(m.id).replace(/[^\w-]/g, '').slice(0, 40) || 'm', type: m.type, floor: m.floor, x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10, rot: m.rot || 0 })),
          ...(sized() ? { width: st.width, length: st.length } : {}),
          tables: st.tables.map((x) => ({ id: x.id, number: x.number, floor: x.floor, seats: x.seats, x: Math.round(x.x * 10) / 10, y: Math.round(x.y * 10) / 10, kind: x.kind, rot: x.rot, viewUrl: x.viewUrl })),
          removed: st.removed,
        });
        dirty = false;
        close();
        toast(t.saved, 'success');
        onSaved?.(res);
      } catch (err) {
        saving = false;
        done.disabled = false;
        done.querySelector('span').textContent = t.done;
        toast(err.message, 'error');
      }
    };
    window.addEventListener('resize', fit);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fit()) : null;
    ro?.observe(stage);
    dlg.addEventListener('close', () => ro?.disconnect());
    requestAnimationFrame(fit);
  }

  window.RFHallEditor = { entry, open };
})();
