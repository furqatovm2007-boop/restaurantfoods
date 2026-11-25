/*
 * 📸 "Rasmdan menyu yuklash" — AI menu photo importer (server: /api/manage/menu-import, app/menu-import.ts).
 *   RFMenuImport.mount(host, restaurantId, { onSaved })   in the owner's Menyu (#menuEditor — also Step 3 of
 *       "Restoranni sozlash") and in the owner / manager Menyu screen (#/stoplist).
 *   1) "AI orqali rasmdan yuklash": 1–5 photos (JPG, PNG, WebP), compressed here (longest side ≤ 1400 px,
 *      WebP or JPEG at 0.75) and sent to the Worker — the AI key never reaches the browser;
 *   2) review: every dish with a checkbox (all on), editable Nomi / Bo‘lim / Narxi (so‘m), a delete button;
 *   3) "{count} ta taomni menyuga qo‘shish" — one bulk insert, then "{count} ta taom muvaffaqiyatli qo‘shildi".
 */
(() => {
  'use strict';
  const L = {
    uz: { btn: 'AI orqali rasmdan yuklash', title: 'Rasmdan menyu yuklash', sub: 'Menyu rasmini yuklang — AI taomlar, bo‘limlar va narxlarni o‘zi o‘qiydi. Saqlashdan oldin hammasini tekshirasiz.', hint: '1–5 ta rasm · JPG, PNG, WebP', reading: (n) => `AI ${n} ta rasmni o‘qiyapti…`, compress: 'Rasmlar tayyorlanmoqda…', found: (n) => `${n} ta taom topildi`, check: 'Belgilanganlar menyuga qo‘shiladi. Nom, bo‘lim va narxni tahrirlashingiz mumkin.', all: 'Hammasi', name: 'Nomi', cat: 'Bo‘lim', price: 'Narxi (so‘m)', desc: 'Tavsif (ixtiyoriy)', del: 'Qatorni o‘chirish', add: (n) => `${n} ta taomni menyuga qo‘shish`, cancel: 'Bekor qilish', more: 'Boshqa rasm', saved: (n) => `${n} ta taom muvaffaqiyatli qo‘shildi`, skipped: (n) => `${n} ta taom menyuda allaqachon bor edi`, saving: 'Saqlanmoqda…', fix: 'Belgilangan qatorlarda nom va narxni to‘ldiring.', none: 'Hech bo‘lmasa bitta taomni belgilang.', tooMany: 'Ko‘pi bilan 5 ta rasm tanlang.', badType: 'Faqat JPG, PNG yoki WebP rasm.', unreadable: 'Rasmdan menyuni o‘qib bo‘lmadi. Yorug‘roq va tekisroq suratga olib, qayta urinib ko‘ring.', notCfg: 'AI kaliti serverda sozlanmagan — platforma administratori kalitni qo‘shishi kerak.', keyBad: 'AI kaliti yaroqsiz yoki ruxsati yo‘q — platforma administratori kalitni tekshirishi kerak.', billing: 'AI hisobida mablag‘ tugagan — platforma administratori to‘ldirishi kerak.', model: 'AI modeli hozir mavjud emas. Birozdan so‘ng qayta urinib ko‘ring.', proxy: 'AI xizmati ulanmagan (server sozlamasi). Platforma administratoriga xabar bering.', timeout: 'AI javobi juda uzoq kutildi. Kamroq rasm bilan qayta urinib ko‘ring.', badImg: 'Rasm o‘qilmadi: faqat JPG, PNG yoki WebP yuboring.', role: 'Menyuni faqat restoran egasi, menejer yoki administrator yuklay oladi.', login: 'Avval akkauntingizga kiring.', limit: 'AI band — bir daqiqadan so‘ng qayta urinib ko‘ring.', fail: 'AI javob bermadi. Qayta urinib ko‘ring.', big: 'Rasmlar juda katta.', noPrice: 'narx?' },
    ru: { btn: 'Загрузить меню с фото (AI)', title: 'Меню с фото', sub: 'Загрузите фото меню — AI сам прочитает блюда, разделы и цены. Перед сохранением вы всё проверите.', hint: '1–5 фото · JPG, PNG, WebP', reading: (n) => `AI читает фото: ${n}…`, compress: 'Готовим фото…', found: (n) => `Найдено блюд: ${n}`, check: 'Отмеченные блюда будут добавлены. Название, раздел и цену можно изменить.', all: 'Все', name: 'Название', cat: 'Раздел', price: 'Цена (сум)', desc: 'Описание (необязательно)', del: 'Удалить строку', add: (n) => `Добавить в меню: ${n}`, cancel: 'Отмена', more: 'Другое фото', saved: (n) => `Добавлено блюд: ${n}`, skipped: (n) => `Уже были в меню: ${n}`, saving: 'Сохраняем…', fix: 'Заполните название и цену в отмеченных строках.', none: 'Отметьте хотя бы одно блюдо.', tooMany: 'Не больше 5 фото.', badType: 'Только JPG, PNG или WebP.', unreadable: 'Не удалось прочитать меню на фото. Снимите светлее и ровнее и попробуйте снова.', notCfg: 'Ключ AI не настроен на сервере — администратор платформы должен его добавить.', keyBad: 'Ключ AI недействителен или без доступа — администратор платформы должен проверить ключ.', billing: 'На счёте AI закончились средства — администратор платформы должен пополнить.', model: 'Модель AI сейчас недоступна. Попробуйте чуть позже.', proxy: 'Сервис AI не подключён (настройка сервера). Сообщите администратору платформы.', timeout: 'AI отвечал слишком долго. Попробуйте с меньшим числом фото.', badImg: 'Фото не прочитано: отправьте JPG, PNG или WebP.', role: 'Загружать меню может только владелец, менеджер или администратор.', login: 'Сначала войдите в аккаунт.', limit: 'AI занят — попробуйте через минуту.', fail: 'AI не ответил. Попробуйте ещё раз.', big: 'Фото слишком большие.', noPrice: 'цена?' },
    en: { btn: 'Import menu from photos (AI)', title: 'Menu from photos', sub: 'Upload photos of your menu — AI reads the dishes, sections and prices. You check everything before saving.', hint: '1–5 photos · JPG, PNG, WebP', reading: (n) => `AI is reading ${n} photo(s)…`, compress: 'Preparing photos…', found: (n) => `${n} dishes found`, check: 'Checked dishes will be added. You can edit the name, section and price.', all: 'All', name: 'Name', cat: 'Section', price: 'Price (UZS)', desc: 'Description (optional)', del: 'Delete row', add: (n) => `Add ${n} dishes to the menu`, cancel: 'Cancel', more: 'Other photos', saved: (n) => `${n} dishes added`, skipped: (n) => `${n} were already on the menu`, saving: 'Saving…', fix: 'Fill in the name and price in the checked rows.', none: 'Check at least one dish.', tooMany: 'Choose up to 5 photos.', badType: 'JPG, PNG or WebP only.', unreadable: 'The menu could not be read from the photo. Take a brighter, straighter photo and try again.', notCfg: 'The AI key is not set up on the server — the platform administrator needs to add it.', keyBad: 'The AI key is invalid or has no access — the platform administrator needs to check it.', billing: 'The AI account is out of credit — the platform administrator needs to top it up.', model: 'The AI model is unavailable right now. Please try again shortly.', proxy: 'The AI service is not connected (server setting). Please tell the platform administrator.', timeout: 'The AI took too long. Try again with fewer photos.', badImg: 'The photo could not be read: send JPG, PNG or WebP.', role: 'Only the restaurant’s owner, manager or an administrator can import a menu.', login: 'Please sign in first.', limit: 'AI is busy — try again in a minute.', fail: 'AI did not answer. Please try again.', big: 'The photos are too large.', noPrice: 'price?' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, type) => (window.RFToast ? window.RFToast.show(m, type) : typeof notify === 'function' ? notify(m) : alert(m));
  const call = (body) => (typeof api === 'function' ? api('/api/manage/menu-import', 'POST', body) : fetch('/api/manage/menu-import', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Xato'); return d; }));
  const SPARK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4M4 17v2M5 18H3"/></svg>';
  const SCAN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/></svg>';
  const TRASH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const MAX = 5,
    SIDE = 1400, // longest side; 5 photos stay well under the Worker's request limit
    Q = 0.75;
  const SECTIONS = ['Issiq taomlar', 'Birinchi taomlar', 'Salatlar', 'Shashlik', 'Fastfood', 'Pitsa', 'Garnirlar', 'Non va pishiriqlar', 'Desertlar', 'Issiq ichimliklar', 'Ichimliklar', 'Boshqalar'];

  /** One photo → { mimeType, data (base64) }: the longest side at most 1600 px, WebP (or JPEG) at 0.8. */
  async function compress(file) {
    const bmp = await (window.createImageBitmap ? createImageBitmap(file).catch(() => null) : null);
    let src = bmp,
      sw = bmp?.width,
      sh = bmp?.height;
    if (!src) {
      const url = URL.createObjectURL(file);
      src = await new Promise((ok, no) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = no;
        i.src = url;
      }).finally(() => setTimeout(() => URL.revokeObjectURL(url), 1000));
      sw = src.naturalWidth;
      sh = src.naturalHeight;
    }
    const k = Math.min(1, SIDE / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k));
    c.height = Math.max(1, Math.round(sh * k));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; // PNGs with transparency read better on white
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
    bmp?.close?.();
    const blob = (await new Promise((ok) => c.toBlob(ok, 'image/webp', Q))) || null;
    const out = blob && blob.type === 'image/webp' ? blob : await new Promise((ok) => c.toBlob(ok, 'image/jpeg', Q));
    const buf = new Uint8Array(await out.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { mimeType: out.type, data: btoa(bin) };
  }
  // Each real cause has its own message (the server's codes, app/api/manage/menu-import/route.ts).
  const ERR = [
    [/MENU_UNREADABLE/, 'unreadable'],
    [/MENU_BAD_IMAGE/, 'badImg'],
    [/MENU_ROLE_FORBIDDEN|ruxsat yo‘q/i, 'role'],
    [/AUTH_REQUIRED|Avval kiring/, 'login'],
    [/AI_NOT_CONFIGURED/, 'notCfg'],
    [/AI_KEY_INVALID/, 'keyBad'],
    [/AI_BILLING_REQUIRED/, 'billing'],
    [/AI_MODEL_UNAVAILABLE/, 'model'],
    [/AI_PROXY_MISSING|AI_PROXY_REJECTED/, 'proxy'],
    [/AI_LIMIT|429/, 'limit'],
    [/AI_TIMEOUT/, 'timeout'],
    [/AI_UNAVAILABLE/, 'fail'],
    [/413|katta/, 'big'],
  ];
  const errText = (m) => {
    const hit = ERR.find(([re]) => re.test(m));
    return hit ? w(hit[1]) : m;
  };

  function mount(host, rid, opts = {}) {
    if (!host || !rid) return;
    if (host.dataset.miMounted === rid) return;
    host.dataset.miMounted = rid;
    host.className = 'rf-mi';
    let items = [],
      sections = SECTIONS;
    const start = () => {
      host.innerHTML = `<div class="rf-mi-start"><span class="rf-mi-ico">${SCAN}</span><div class="rf-mi-txt"><b>${h(w('title'))}</b><small>${h(w('sub'))}</small></div><button type="button" class="rf-mi-btn" data-mi-pick>${SPARK}<span>${h(w('btn'))}</span></button><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-mi-file hidden><small class="rf-mi-hint">${h(w('hint'))}</small></div>`;
      host.querySelector('[data-mi-file]').onchange = (e) => pick([...e.target.files]);
      host.querySelector('[data-mi-pick]').onclick = () => host.querySelector('[data-mi-file]').click();
    };
    const busy = (msg) => {
      host.innerHTML = `<div class="rf-mi-busy" role="status" aria-live="polite"><span class="rf-mi-scan" aria-hidden="true">${SCAN}<i></i></span><b>${h(msg)}</b></div>`;
    };
    async function pick(files) {
      if (!files.length) return;
      if (files.length > MAX) return toast(w('tooMany'), 'error');
      if (files.some((f) => !TYPES.includes(f.type))) return toast(w('badType'), 'error');
      busy(w('compress'));
      try {
        const images = await Promise.all(files.map(compress));
        busy(w('reading')(files.length));
        const d = await call({ action: 'parse', restaurantId: rid, images });
        items = d.items.map((x, i) => ({ ...x, key: i, on: true }));
        sections = [...new Set([...(d.sections || []), ...SECTIONS])];
        review();
      } catch (e) {
        toast(errText(String(e?.message || e)), 'error');
        start();
      }
    }
    const row = (x) => `<li class="rf-mi-row${x.on ? '' : ' off'}" data-k="${x.key}"><label class="rf-mi-chk"><input type="checkbox" data-mi-on ${x.on ? 'checked' : ''} aria-label="${h(x.name)}"></label><div class="rf-mi-fields"><label class="rf-mi-f rf-mi-name"><span>${h(w('name'))}</span><input data-mi="name" maxlength="100" value="${h(x.name)}"></label><label class="rf-mi-f rf-mi-cat"><span>${h(w('cat'))}</span><input data-mi="category" maxlength="100" list="rfMiSections" value="${h(x.category)}"></label><label class="rf-mi-f rf-mi-price"><span>${h(w('price'))}</span><input data-mi="price" type="number" inputmode="numeric" min="1" step="500" placeholder="${h(w('noPrice'))}" value="${x.price || ''}"></label>${x.description ? `<label class="rf-mi-f rf-mi-desc"><span>${h(w('desc'))}</span><input data-mi="description" maxlength="300" value="${h(x.description)}"></label>` : ''}</div><button type="button" class="quiet rf-mi-del" data-mi-del aria-label="${h(w('del'))}" title="${h(w('del'))}">${TRASH}</button></li>`;
    const picked = () => items.filter((x) => x.on);
    const sync = () => {
      const n = picked().length;
      const b = host.querySelector('[data-mi-save]');
      if (b) {
        b.textContent = w('add')(n);
        b.disabled = !n;
      }
      const all = host.querySelector('[data-mi-all]');
      if (all) {
        all.checked = n === items.length && n > 0;
        all.indeterminate = n > 0 && n < items.length;
      }
    };
    function review() {
      host.innerHTML = `<div class="rf-mi-review"><div class="rf-mi-head"><span class="rf-mi-ico">${SPARK}</span><div><b>${h(w('found')(items.length))}</b><small>${h(w('check'))}</small></div><label class="rf-mi-allbox"><input type="checkbox" data-mi-all><span>${h(w('all'))}</span></label></div><datalist id="rfMiSections">${sections.map((s) => `<option value="${h(s)}">`).join('')}</datalist><ul class="rf-mi-list">${items.map(row).join('')}</ul><div class="rf-mi-bar"><button type="button" class="quiet" data-mi-cancel>${h(w('cancel'))}</button><button type="button" class="primary" data-mi-save></button></div></div>`;
      sync();
    }
    host.addEventListener('input', (e) => {
      const f = e.target.closest('[data-mi]');
      if (!f) return;
      const x = items.find((i) => i.key === Number(f.closest('[data-k]').dataset.k));
      if (!x) return;
      x[f.dataset.mi] = f.dataset.mi === 'price' ? Math.round(Number(f.value) || 0) : f.value;
      f.closest('.rf-mi-row').classList.remove('bad');
    });
    host.addEventListener('change', (e) => {
      if (e.target.matches('[data-mi-all]')) {
        items.forEach((x) => (x.on = e.target.checked));
        host.querySelectorAll('[data-mi-on]').forEach((c) => {
          c.checked = e.target.checked;
          c.closest('.rf-mi-row').classList.toggle('off', !c.checked);
        });
        return sync();
      }
      const c = e.target.closest('[data-mi-on]');
      if (!c) return;
      const x = items.find((i) => i.key === Number(c.closest('[data-k]').dataset.k));
      x.on = c.checked;
      c.closest('.rf-mi-row').classList.toggle('off', !c.checked);
      sync();
    });
    host.addEventListener('click', async (e) => {
      const del = e.target.closest('[data-mi-del]');
      if (del) {
        const li = del.closest('[data-k]');
        items = items.filter((i) => i.key !== Number(li.dataset.k));
        li.remove();
        if (!items.length) return start();
        host.querySelector('.rf-mi-head b').textContent = w('found')(items.length);
        return sync();
      }
      if (e.target.closest('[data-mi-cancel]')) return ((items = []), start());
      const save = e.target.closest('[data-mi-save]');
      if (!save) return;
      const list = picked();
      if (!list.length) return toast(w('none'), 'error');
      const bad = list.filter((x) => String(x.name || '').trim().length < 2 || !(x.price >= 1));
      host.querySelectorAll('.rf-mi-row').forEach((li) => li.classList.toggle('bad', bad.some((x) => x.key === Number(li.dataset.k))));
      if (bad.length) {
        host.querySelector('.rf-mi-row.bad input[data-mi]')?.focus();
        return toast(w('fix'), 'error');
      }
      save.disabled = true;
      save.textContent = w('saving');
      try {
        const d = await call({ action: 'save', restaurantId: rid, items: list.map(({ name, category, price, description }) => ({ name: name.trim(), category: String(category || '').trim(), price, description: String(description || '').trim() })) });
        toast(w('saved')(d.added) + (d.skipped ? ' · ' + w('skipped')(d.skipped) : ''), 'success');
        items = [];
        start();
        if (typeof state !== 'undefined') state.catalogAt = 0;
        opts.onSaved?.(d);
      } catch (err) {
        toast(errText(String(err?.message || err)), 'error');
        sync();
      }
    });
    start();
  }
  window.RFMenuImport = { mount, compress };
})();
