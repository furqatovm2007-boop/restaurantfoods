/*
 * 🪑 Full-screen 2D hall editor for the owner (Step 2 "Qavatlar va stollar" / Zal xaritasi).
 *   RFHallEditor.entry(host, r, d, { details, reload })  the Step 2 card: "2D zalni kirgizing" (no tables yet) or
 *                                                        "2D zalni tahrirlash" with "8 ta stol · 36 o‘rin"; table QR
 *                                                        codes and "rasm va tavsif" stay under it.
 *   RFHallEditor.open(r, d, onSaved)                      the editor itself.
 * The project has no React: the "portal" is a <dialog> opened with showModal() — the browser's top layer, above the
 * header and the bottom bar, edge to edge (100dvh, safe areas). Inside:
 *   top bar      × Orqaga (asks before dropping unsaved changes) · floor tabs + "6 ta stol" · ✓ Tayyor (saves all)
 *   the hall     tap an empty spot → a table there + "Necha kishilik?"; tap a table → the same sheet to edit seats,
 *                shape, number or delete; press and hold (~200 ms) → the table lifts (scale 1.14, −6 px, emerald
 *                ring, shadow, a short vibration) and follows the finger at 60 fps (rAF), clamped inside the hall,
 *                snapping to other tables' lines (guides shown); release drops and locks it.
 *   bottom       one hint line + "+ Stol qo‘shish" (a free spot, then the sheet).
 * Pointer Events with setPointerCapture and touch-action: none, so phones never scroll or bounce while moving.
 * Saving: one POST /api/tables { action: 'hall_save' } (app/hall-save.ts) — the same columns as always (number,
 * floor, seats, x, y, shape; Kabinka = meta kind 'vip'), so the guests' 2D booking view is unchanged.
 */
(() => {
  'use strict';
  const L = {
    uz: { setup: '2D zalni kirgizing', edit: '2D zalni tahrirlash', cardT: 'Zal xaritasi', cardSub: 'Stollarni zalda joylashtiring: bosib turing va suring.', cardEmpty: 'Hali stol yo‘q. Zalni oching va stollarni qo‘ying.', summary: (n, s) => `${n} ta stol · ${s} o‘rin`, back: 'Orqaga', done: 'Tayyor', count: (n) => `${n} ta stol`, floor: (n) => `${n}-qavat`, add: 'Stol qo‘shish', hint: 'Surish uchun stolni bosib turing · Tahrirlash uchun bosing', how: 'Necha kishilik?', custom: 'Boshqa son', shape: 'Shakli', rect: 'To‘rtburchak', round: 'Dumaloq', vip: 'Kabinka', number: 'Stol raqami', ok: 'Tasdiqlash', del: 'O‘chirish', unsaved: 'Saqlanmagan o‘zgarishlar bor. Chiqib ketasizmi?', saved: 'Zal saqlandi', dup: (n) => `#${n} raqami band. Boshqa raqam tanlang.`, full: 'Zalda bo‘sh joy qolmadi', saving: 'Saqlanmoqda…', seats: 'o‘rin', details: 'Stollar: rasm va tavsif', qr: 'QR-kod', printAll: 'Barchasini chop etish', table: 'Stol' },
    ru: { setup: 'Настроить 2D-зал', edit: 'Изменить 2D-зал', cardT: 'Схема зала', cardSub: 'Расставьте столы в зале: зажмите и перетащите.', cardEmpty: 'Столов пока нет. Откройте зал и расставьте столы.', summary: (n, s) => `${n} столов · ${s} мест`, back: 'Назад', done: 'Готово', count: (n) => `${n} столов`, floor: (n) => `${n} этаж`, add: 'Добавить стол', hint: 'Зажмите стол, чтобы двигать · Нажмите, чтобы изменить', how: 'На сколько персон?', custom: 'Другое число', shape: 'Форма', rect: 'Прямоугольный', round: 'Круглый', vip: 'Кабинка', number: 'Номер стола', ok: 'Подтвердить', del: 'Удалить', unsaved: 'Есть несохранённые изменения. Выйти?', saved: 'Зал сохранён', dup: (n) => `Номер #${n} занят. Выберите другой.`, full: 'В зале нет свободного места', saving: 'Сохраняем…', seats: 'мест', details: 'Столы: фото и описание', qr: 'QR-код', printAll: 'Распечатать все', table: 'Стол' },
    en: { setup: 'Set up 2D Hall', edit: 'Edit 2D Hall', cardT: 'Hall map', cardSub: 'Place the tables in the hall: press, hold and drag.', cardEmpty: 'No tables yet. Open the hall and place them.', summary: (n, s) => `${n} tables · ${s} seats`, back: 'Back', done: 'Done', count: (n) => `${n} tables`, floor: (n) => `Floor ${n}`, add: 'Add table', hint: 'Press and hold a table to move it · Tap to edit', how: 'How many seats?', custom: 'Other number', shape: 'Shape', rect: 'Rectangle', round: 'Round', vip: 'Booth', number: 'Table number', ok: 'Confirm', del: 'Delete', unsaved: 'You have unsaved changes. Leave anyway?', saved: 'Hall saved', dup: (n) => `#${n} is taken. Pick another number.`, full: 'No free space left in the hall', saving: 'Saving…', seats: 'seats', details: 'Tables: photos and description', qr: 'QR code', printAll: 'Print all', table: 'Table' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : typeof notify === 'function' ? notify(m) : null);
  const call = (path, method, b) => (typeof api === 'function' ? api(path, method, b) : fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Error'); return d; }));
  const SVG = (p, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICO = { check: SVG('<path d="M20 6 9 17l-5-5"/>'), x: SVG('<path d="M18 6 6 18M6 6l12 12"/>'), plus: SVG('<path d="M12 5v14M5 12h14"/>'), minus: SVG('<path d="M5 12h14"/>'), user: SVG('<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>', 12), grid: SVG('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', 22) };
  const PILLS = [2, 4, 5, 6, 8, 10, 12];
  const MAX_SEATS = 30;
  const LIFT_MS = 200;
  const kindOf = (t, meta) => (meta?.[String(t.number)]?.kind === 'vip' ? 'vip' : t.shape === 'round' ? 'round' : 'rect');
  const active = (d) => (d.tables || []).filter((t) => t.active !== 0 && t.active !== false);
  const summary = (d) => {
    const list = active(d);
    return { n: list.length, s: list.reduce((a, t) => a + (Number(t.seats) || 0), 0) };
  };

  // ---------- Step 2 card ----------
  function entry(host, r, d, opts = {}) {
    const t = w(),
      { n, s } = summary(d),
      list = active(d).sort((a, b) => a.number - b.number);
    host.innerHTML = `<div class="rfhe-entry"><div class="rfhe-entry-top"><span class="rfhe-entry-ico">${ICO.grid}</span><div><h3>${h(t.cardT)}</h3><p class="muted">${h(n ? t.cardSub : t.cardEmpty)}</p></div></div>${n ? `<span class="rfhe-badge">${h(t.summary(n, s))}</span>` : ''}<button type="button" class="rfhe-open" data-he-open>${h(n ? t.edit : t.setup)}</button></div>${n ? `<div class="rfhe-extra"><button type="button" class="quiet" data-he-details>${h(t.details)}</button>${window.RFTableQR ? `<div class="tqr-row" aria-label="${h(t.qr)}"><span class="tqr-row-t">▦ ${h(t.qr)}:</span>${list.map((x) => `<button type="button" class="quiet tqr-btn" data-qr-table="${x.number}">${h(t.table)} #${x.number}</button>`).join('')}<button type="button" class="quiet tqr-btn tqr-all" data-qr-all>🖨 ${h(t.printAll)}</button></div>` : ''}</div>` : ''}`;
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
    const floors = Math.max(1, Number(d.floors) || 1);
    let floor = 1;
    // Working copy: every active table of every floor.
    let tables = active(d).map((x) => ({ id: x.id, number: Number(x.number), floor: Number(x.floor) || 1, seats: Number(x.seats) || 4, x: Number(x.x) || 50, y: Number(x.y) || 50, kind: kindOf(x, d.meta) }));
    const removed = new Set();
    let dirty = false,
      saving = false,
      sheet = null;
    const aspect = (() => {
      const wd = Number(d.width),
        ln = Number(d.length);
      return wd > 0 && ln > 0 ? Math.max(0.55, Math.min(1.8, wd / ln)) : 0.8;
    })();
    const dlg = document.createElement('dialog');
    dlg.className = 'rfhe';
    dlg.setAttribute('aria-label', t.cardT);
    dlg.innerHTML = `<div class="rfhe-bar" role="toolbar"><button type="button" class="rfhe-x" data-he-close aria-label="${h(t.back)}">${ICO.x}<span>${h(t.back)}</span></button><div class="rfhe-mid"><div class="rfhe-floors" role="tablist"></div><span class="rfhe-count" data-he-count></span></div><button type="button" class="rfhe-done" data-he-done>${ICO.check}<span>${h(t.done)}</span></button></div><div class="rfhe-stage"><div class="rfhe-floor" data-he-floor><i class="rfhe-guide v" hidden></i><i class="rfhe-guide h" hidden></i></div></div><div class="rfhe-foot"><p class="rfhe-hint">${h(t.hint)}</p><button type="button" class="rfhe-add" data-he-add>${ICO.plus}<span>${h(t.add)}</span></button></div>`;
    document.body.append(dlg);
    document.documentElement.classList.add('rfhe-open');
    dlg.showModal();
    const stage = dlg.querySelector('.rfhe-stage'),
      floorEl = dlg.querySelector('[data-he-floor]'),
      gv = floorEl.querySelector('.rfhe-guide.v'),
      gh = floorEl.querySelector('.rfhe-guide.h');

    // The hall keeps its real proportions (width / length) and fills the screen between the bars.
    const fit = () => {
      const pad = 16,
        W = stage.clientWidth - pad * 2,
        H = stage.clientHeight - pad * 2;
      let fw = W,
        fh = W / aspect;
      if (fh > H) {
        fh = H;
        fw = H * aspect;
      }
      floorEl.style.width = Math.max(200, fw) + 'px';
      floorEl.style.height = Math.max(200, fh) + 'px';
      paint();
    };
    // Size of a table on screen (px) from its seats and shape; positions are the table's centre in % (4–96).
    const sizeOf = (x) => {
      const unit = Math.min(floorEl.clientWidth, floorEl.clientHeight) || 300;
      const base = unit * Math.max(0.15, Math.min(0.32, 0.12 + 0.014 * x.seats));
      // Big enough for a finger: at least ~52 × 46 px.
      const fit = (w, h) => ({ w: Math.max(52, w), h: Math.max(46, h) });
      if (x.kind === 'round') return fit(Math.max(52, base), Math.max(52, base));
      if (x.kind === 'vip') return fit(base * 1.3, base * 0.95);
      return fit(base * (x.seats > 4 ? 1.35 : 1.1), base * 0.78);
    };
    const clampPos = (x, px, py) => {
      const s = sizeOf(x),
        hw = (s.w / 2 / (floorEl.clientWidth || 1)) * 100,
        hh = (s.h / 2 / (floorEl.clientHeight || 1)) * 100;
      return { x: Math.max(Math.max(4, hw + 1), Math.min(Math.min(96, 99 - hw), px)), y: Math.max(Math.max(4, hh + 1), Math.min(Math.min(96, 99 - hh), py)) };
    };
    const onFloor = () => tables.filter((x) => x.floor === floor);
    const label = (x) => `<b>#${x.number}</b><span>${ICO.user}${x.seats}</span>`;
    function paint() {
      dlg.querySelector('.rfhe-floors').innerHTML = floors > 1 ? Array.from({ length: floors }, (_, i) => `<button type="button" role="tab" aria-selected="${floor === i + 1}" data-he-fl="${i + 1}">${h(t.floor(i + 1))}</button>`).join('') : '';
      dlg.querySelector('[data-he-count]').textContent = t.count(onFloor().length);
      floorEl.querySelectorAll('.rfhe-t').forEach((el) => el.remove());
      for (const x of onFloor()) floorEl.insertAdjacentHTML('beforeend', tableHtml(x));
    }
    const tableHtml = (x) => {
      const s = sizeOf(x);
      return `<button type="button" class="rfhe-t k-${x.kind}" data-he-t="${h(x.key || x.id)}" style="left:${x.x}%;top:${x.y}%;width:${s.w}px;height:${s.h}px" aria-label="${h(t.table)} #${x.number}, ${x.seats} ${h(t.seats)}">${label(x)}</button>`;
    };
    const keyOf = (x) => x.key || x.id;
    const find = (k) => tables.find((x) => keyOf(x) === k);
    const nextNumber = () => {
      const used = new Set(tables.map((x) => x.number));
      let n = 1;
      while (used.has(n)) n++;
      return n;
    };
    const freeSpot = () => {
      const list = onFloor();
      for (let y = 18; y <= 82; y += 16)
        for (let x = 15; x <= 85; x += 14) if (!list.some((o) => Math.abs(o.x - x) < 12 && Math.abs(o.y - y) < 14)) return { x, y };
      return null;
    };
    let seq = 0;
    function addAt(px, py) {
      const x = { key: 'new-' + ++seq, number: nextNumber(), floor, seats: 4, x: px, y: py, kind: 'rect', fresh: true };
      Object.assign(x, clampPos(x, px, py));
      tables.push(x);
      dirty = true;
      paint();
      openSheet(x, true);
    }

    // ---------- "Necha kishilik?" sheet ----------
    function openSheet(x, isNew) {
      closeSheet(false);
      const draft = { seats: x.seats, kind: x.kind, number: x.number };
      const el = document.createElement('div');
      el.className = 'rfhe-sheet-wrap';
      el.innerHTML = `<div class="rfhe-sheet" role="dialog" aria-modal="true" aria-label="${h(t.how)}"><div class="rfhe-sh-head"><h3>${h(t.how)}</h3><label class="rfhe-num"><span>${h(t.number)}</span><b>#</b><input type="number" inputmode="numeric" min="1" max="999" value="${draft.number}" data-sh-number></label></div><div class="rfhe-pills">${PILLS.map((n) => `<button type="button" class="rfhe-pill${n === draft.seats ? ' on' : ''}" data-sh-pill="${n}">${n}</button>`).join('')}</div><div class="rfhe-step"><span>${h(t.custom)}</span><div class="rfhe-stepper"><button type="button" data-sh-dec aria-label="−1">${ICO.minus}</button><input type="number" inputmode="numeric" min="1" max="${MAX_SEATS}" value="${draft.seats}" data-sh-seats aria-label="${h(t.how)}"><button type="button" data-sh-inc aria-label="+1">${ICO.plus}</button></div></div><div class="rfhe-shape" role="radiogroup" aria-label="${h(t.shape)}">${['rect', 'round', 'vip'].map((k) => `<button type="button" role="radio" aria-checked="${draft.kind === k}" data-sh-kind="${k}"><i class="sh-${k}"></i>${h(t[k])}</button>`).join('')}</div><p class="rfhe-err" data-sh-err hidden></p><div class="rfhe-sh-actions">${isNew ? '' : `<button type="button" class="rfhe-del" data-sh-del>${h(t.del)}</button>`}<button type="button" class="rfhe-ok" data-sh-ok>${ICO.check}<span>${h(t.ok)}</span></button></div></div>`;
      dlg.append(el);
      sheet = { el, x, isNew };
      requestAnimationFrame(() => el.classList.add('in'));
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
        if (!(num >= 1 && num <= 999)) {
          err.hidden = false;
          err.textContent = t.dup(numIn.value || '?');
          return false;
        }
        if (tables.some((o) => o !== x && o.number === num)) {
          err.hidden = false;
          err.textContent = t.dup(num);
          numIn.focus();
          return false;
        }
        Object.assign(x, { seats: draft.seats, kind: draft.kind, number: num });
        delete x.fresh;
        Object.assign(x, clampPos(x, x.x, x.y));
        dirty = true;
        closeSheet(false);
        paint();
        return true;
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
          }),
      );
      el.querySelector('[data-sh-ok]').onclick = () => (setSeats(seatsIn.value), apply());
      el.querySelector('[data-sh-del]')?.addEventListener('click', () => {
        tables = tables.filter((o) => o !== x);
        if (x.id) removed.add(x.id);
        dirty = true;
        closeSheet(false);
        paint();
      });
      // A tap outside: a brand-new table is dropped again, an edit is left as it was. On pointerdown, not click: the
      // click that follows the very tap that opened the sheet lands on this backdrop and must not close it.
      el.addEventListener('pointerdown', (e) => {
        if (e.target === el) closeSheet(true);
      });
    }
    function closeSheet(cancel) {
      if (!sheet) return;
      const { el, x } = sheet;
      if (cancel && x.fresh) {
        tables = tables.filter((o) => o !== x);
        paint();
      }
      sheet = null;
      el.classList.remove('in');
      setTimeout(() => el.remove(), 180);
    }

    // ---------- press, hold, lift, drag, drop ----------
    let g = null; // the current gesture
    const pct = (e) => {
      const b = floorEl.getBoundingClientRect();
      return { x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100 };
    };
    const SNAP = 1.4;
    function moveTo(gest, p) {
      const x = gest.x,
        el = gest.el;
      let nx = p.x - gest.dx,
        ny = p.y - gest.dy;
      const others = onFloor().filter((o) => o !== x);
      const sx = others.find((o) => Math.abs(o.x - nx) < SNAP),
        sy = others.find((o) => Math.abs(o.y - ny) < SNAP);
      if (sx) nx = sx.x;
      if (sy) ny = sy.y;
      const c = clampPos(x, nx, ny);
      x.x = Math.round(c.x * 10) / 10;
      x.y = Math.round(c.y * 10) / 10;
      el.style.left = x.x + '%';
      el.style.top = x.y + '%';
      gv.hidden = !sx;
      gh.hidden = !sy;
      if (sx) gv.style.left = x.x + '%';
      if (sy) gh.style.top = x.y + '%';
    }
    floorEl.addEventListener('pointerdown', (e) => {
      if (saving || sheet || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const el = e.target.closest('.rfhe-t');
      const p = pct(e);
      floorEl.setPointerCapture(e.pointerId);
      g = { id: e.pointerId, el, x: el ? find(el.dataset.heT) : null, start: { cx: e.clientX, cy: e.clientY }, at: Date.now(), moved: false, lifted: false, p, raf: 0, last: p };
      if (g.x) {
        g.dx = p.x - g.x.x;
        g.dy = p.y - g.x.y;
        el.classList.add('press');
        g.timer = setTimeout(() => {
          if (!g || g.moved) return;
          g.lifted = true;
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
      if (!g || e.pointerId !== g.id) return;
      const dist = Math.hypot(e.clientX - g.start.cx, e.clientY - g.start.cy);
      if (!g.lifted) {
        if (dist > 10) {
          g.moved = true;
          clearTimeout(g.timer);
          g.el?.classList.remove('press');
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
      if (cur.el) cur.el.classList.remove('press');
      if (cur.lifted) {
        moveTo(cur, cur.last);
        cur.el.classList.remove('lifted');
        cur.el.classList.add('drop');
        setTimeout(() => cur.el.classList.remove('drop'), 220);
        dirty = true;
        return;
      }
      if (cancelled || cur.moved) return;
      if (cur.x) openSheet(cur.x, false);
      else {
        const p = pct(e);
        if (p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100) addAt(p.x, p.y);
      }
    };
    floorEl.addEventListener('pointerup', (e) => end(e, false));
    floorEl.addEventListener('pointercancel', (e) => end(e, true));
    floorEl.addEventListener('contextmenu', (e) => e.preventDefault());

    // ---------- bars ----------
    dlg.querySelector('[data-he-add]').onclick = () => {
      const s = freeSpot();
      if (!s) return toast(t.full, 'info');
      addAt(s.x, s.y);
    };
    dlg.querySelector('.rfhe-floors').onclick = (e) => {
      const b = e.target.closest('[data-he-fl]');
      if (!b) return;
      floor = Number(b.dataset.heFl);
      paint();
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
        const res = await call('/api/tables', 'POST', { action: 'hall_save', restaurantId: r.id, tables: tables.map((x) => ({ id: x.id, number: x.number, floor: x.floor, seats: x.seats, x: Math.round(x.x), y: Math.round(x.y), kind: x.kind })), removed: [...removed] });
        dirty = false;
        close();
        toast('✓ ' + t.saved, 'success');
        onSaved?.(res);
      } catch (err) {
        saving = false;
        done.disabled = false;
        done.querySelector('span').textContent = t.done;
        toast(err.message, 'error');
      }
    };
    window.addEventListener('resize', fit);
    // The stage gets its size once the dialog is laid out (and again on rotation / the keyboard): fit then.
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fit()) : null;
    ro?.observe(stage);
    requestAnimationFrame(fit);
    dlg.addEventListener('close', () => ro?.disconnect());
  }

  window.RFHallEditor = { entry, open };
})();
