/*
 * Door check-in for restaurant staff: scan the guest's QR booking pass with the camera (the
 * browser's BarcodeDetector where available, otherwise jsQR, loaded only here) or type the code.
 * The booking is shown first; "Mijoz keldi" marks it arrived and the table "occupied" (Seated).
 *   RFCheckin.open()  — also opened by any #openCheckin button.
 * Full screen: a native <dialog> opened with showModal() lives in the browser's top layer, above the header,
 * the "← Orqaga" button and the bottom bar (the vanilla-JS equivalent of a portal to <body>), sized to
 * 100vw × 100dvh on black; the camera fills it (object-fit: cover). On top, dark-glass controls only: "× Yopish"
 * (top-left, safe-area aware), torch (when the camera has one) and camera switch (top-right), an emerald scan
 * square over a darkened vignette, and a bottom pill "Kodni qo‘lda kiritish" that opens a small sheet for
 * the booking code (RF-YYMMDD-XXXXXX) or the 16 characters under the QR + "Tekshirish". The booking found is shown in a bottom sheet over the camera.
 */
(() => {
  'use strict';
  const sum = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m';
  const COPY = {
    uz: { mTotal: 'Jami summa', mPaid: 'To‘landi', mRest: 'Qoldiq (kassada)', title: 'QR-kodni tekshirish', hint: 'Mijozning bron chiptasidagi QR kodni kameraga tuting.', manual: 'Kodni qo‘lda kiritish', torch: 'Chiroq', flip: 'Kamerani almashtirish', check: 'Tekshirish', arrived: 'Mijoz keldi', again: 'Yana skanerlash', close: 'Yopish', table: 'Stol', guests: 'kishi', ok: 'Mijoz keldi — stol band (Seated).', noCamera: 'Kamera ochilmadi. Kodni qo‘lda kiriting.', notOurs: 'Bu QR kod RestaurantFoods broni emas.', noShows: 'Avval kelmagan' },
    ru: { mTotal: 'Итого', mPaid: 'Оплачено', mRest: 'Остаток (на кассе)', title: 'Проверить QR-код', hint: 'Наведите камеру на QR-код билета гостя.', manual: 'Ввести код вручную', torch: 'Фонарик', flip: 'Сменить камеру', check: 'Проверить', arrived: 'Гость пришёл', again: 'Сканировать снова', close: 'Закрыть', table: 'Стол', guests: 'гостей', ok: 'Гость пришёл — стол занят (Seated).', noCamera: 'Камера не открылась. Введите код вручную.', notOurs: 'Этот QR-код не является бронью RestaurantFoods.', noShows: 'Ранее не приходил' },
    en: { mTotal: 'Total', mPaid: 'Paid', mRest: 'Remaining (at the till)', title: 'Check QR code', hint: 'Point the camera at the guest’s booking pass.', manual: 'Enter the code manually', torch: 'Torch', flip: 'Switch camera', check: 'Check', arrived: 'Guest arrived', again: 'Scan again', close: 'Close', table: 'Table', guests: 'guests', ok: 'Guest arrived — table occupied (Seated).', noCamera: 'The camera did not open. Type the code instead.', notOurs: 'This QR code is not a RestaurantFoods booking.', noShows: 'Previous no-shows' },
  };
  const words = () => COPY[document.documentElement.lang] || COPY.uz;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const tr = (s) => (typeof t === 'function' ? t(s) : s);
  let jsqr = null;
  const loadJsQr = () => (jsqr ??= window.jsQR ? Promise.resolve() : new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = '/vendor/jsqr-1.4.0.js';
    s.onload = ok;
    s.onerror = () => ((jsqr = null), fail(new Error('jsQR')));
    document.head.append(s);
  }));

  async function post(payload) {
    const res = await fetch('/api/manage/checkin', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Error');
    return data;
  }

  async function open() {
    const w = words();
    document.querySelector('.rf-checkin-dialog')?.close();
    const dialog = document.createElement('dialog');
    dialog.className = 'rf-checkin-dialog rfqr';
    dialog.setAttribute('aria-label', w.title);
    const svg = (d) => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
    dialog.innerHTML =
      '<video class="rfqr-video" playsinline muted autoplay></video>' +
      '<div class="rfqr-vignette" aria-hidden="true"><span class="rfqr-frame"><i></i><i></i><i></i><i></i><b class="rfqr-line"></b></span></div>' +
      '<div class="rfqr-top"><button type="button" class="rfqr-btn" data-close>' + svg('<path d="M18 6 6 18M6 6l12 12"/>') + '<span>' + esc(w.close) + '</span></button>' +
      '<div class="rfqr-top-r"><button type="button" class="rfqr-btn rfqr-icon" data-torch hidden aria-pressed="false" aria-label="' + esc(w.torch) + '">' + svg('<path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z"/><path d="M6 6h12M12 12v.01"/>') + '</button>' +
      '<button type="button" class="rfqr-btn rfqr-icon" data-flip aria-label="' + esc(w.flip) + '">' + svg('<path d="M20 7h-9a4 4 0 0 0-4 4v1"/><path d="m17 4 3 3-3 3"/><path d="M4 17h9a4 4 0 0 0 4-4v-1"/><path d="m7 20-3-3 3-3"/>') + '</button></div></div>' +
      '<p class="rfqr-hint">' + esc(w.hint) + '</p>' +
      '<div class="rfqr-bottom"><button type="button" class="rfqr-pill" data-manual aria-expanded="false">' + svg('<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/>') + '<span>' + esc(w.manual) + '</span></button></div>' +
      '<form class="rf-scan-manual rfqr-sheet" hidden><label>' + esc(w.manual) + '<input name="code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" inputmode="text" placeholder="RF-261228-1E9A9B" aria-describedby="rfqrErr"></label><button class="primary">' + esc(w.check) + '</button><p class="rfqr-err" id="rfqrErr" role="alert" hidden></p></form>' +
      '<div class="rf-scan-result rfqr-result" aria-live="polite"></div>';
    document.body.append(dialog);
    dialog.showModal();
    const video = dialog.querySelector('video'), result = dialog.querySelector('.rf-scan-result');
    let stream = null, timer = 0, busy = false, alive = true, facing = 'environment', torchOn = false;
    const sheet = dialog.querySelector('.rfqr-sheet'), pill = dialog.querySelector('[data-manual]');
    pill.onclick = () => {
      sheet.hidden = !sheet.hidden;
      pill.setAttribute('aria-expanded', String(!sheet.hidden));
      if (sheet.hidden) return;
      result.innerHTML = '';
      sheet.elements.code.focus();
    };
    dialog.querySelector('[data-flip]').onclick = () => {
      facing = facing === 'environment' ? 'user' : 'environment';
      stop();
      startCamera();
    };
    const torchBtn = dialog.querySelector('[data-torch]');
    torchBtn.onclick = async () => {
      const track = stream?.getVideoTracks()[0];
      if (!track) return;
      torchOn = !torchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: torchOn }] });
      } catch {
        torchOn = false;
      }
      torchBtn.setAttribute('aria-pressed', String(torchOn));
    };
    const stop = () => {
      clearInterval(timer);
      timer = 0;
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
    };
    window.RFMask?.(sheet.elements.code, 'booking');
    dialog.addEventListener('close', () => ((alive = false), stop(), dialog.remove()));
    dialog.querySelector('[data-close]').onclick = () => dialog.close();

    // An error about a typed code is shown under its field; on the camera it would cover the "Tekshirish" button.
    const typedError = (text) => {
      const p = sheet.querySelector('.rfqr-err');
      p.textContent = text;
      p.hidden = !text;
    };
    async function show(code, typed = false) {
      if (busy) return;
      busy = true;
      typedError('');
      try {
        const { booking } = await post({ code });
        stop();
        sheet.hidden = true;
        pill.setAttribute('aria-expanded', 'false');
        result.innerHTML =
          '<div class="rf-scan-card"><b>' + esc(booking.restaurant) + '</b><p>' + esc(booking.date) + ' · ' + esc(String(booking.slot).slice(0, 5)) + '–' + esc(String(booking.endSlot || '').slice(0, 5)) + ' · ' + esc(w.table) + ' ' + esc(booking.table) + (booking.mergedTable ? '+' + esc(booking.mergedTable) : '') + ' · ' + esc(booking.guests) + ' ' + esc(w.guests) + '</p><p>' + esc(booking.customer || '') + ' · ' + esc(booking.receiptNo) + (booking.noShowCount ? ' · ' + esc(w.noShows) + ': ' + booking.noShowCount : '') + '</p>' +
          (booking.total ? '<dl class="rf-scan-money"><div><dt>' + esc(w.mTotal) + '</dt><dd>' + esc(sum(booking.total)) + '</dd></div><div><dt>' + esc(w.mPaid) + '</dt><dd>' + esc(sum(booking.paid)) + '</dd></div><div class="due"><dt>' + esc(w.mRest) + '</dt><dd>' + esc(sum(booking.remaining)) + '</dd></div></dl>' : '') +
          booking.warnings.map((m) => '<p class="notice">' + esc(m) + '</p>').join('') +
          // Premium: VIP guest dossier (visits, favourite dishes and table).
          (booking.guest && window.RFGrowth ? window.RFGrowth.dossierHtml(booking.guest) : '') +
          '<div class="row-actions"><button type="button" class="primary" data-arrived>✓ ' + esc(w.arrived) + '</button><button type="button" class="quiet" data-again>' + esc(w.again) + '</button></div></div>';
        result.querySelector('[data-arrived]').onclick = async (e) => {
          e.currentTarget.disabled = true;
          try {
            const done = await post({ code, confirm: true });
            // Open hall maps (staff tables grid, the 2D / 3D booking map) reload at once instead of waiting for their poll.
            window.dispatchEvent(new CustomEvent('rf:tables-changed', { detail: { restaurantId: done.booking?.restaurantId || '', table: done.booking?.table ?? null } }));
            result.querySelector('.rf-scan-card').insertAdjacentHTML('beforeend', '<p class="rf-scan-ok">' + esc(w.ok) + '</p>');
          } catch (err) {
            result.insertAdjacentHTML('beforeend', '<p class="notice">' + esc(err.message) + '</p>');
            e.currentTarget.disabled = false;
          }
        };
        result.querySelector('[data-again]').onclick = () => ((result.innerHTML = ''), startCamera());
      } catch (err) {
        if (typed) typedError(tr(err.message));
        else if (sheet.hidden) result.innerHTML = '<p class="notice">' + esc(tr(err.message)) + '</p>';
      } finally {
        busy = false;
      }
    }

    function found(text) {
      if (!text) return;
      if (!/^RFB1:/i.test(text)) return void (sheet.hidden && (result.innerHTML = '<p class="notice">' + esc(w.notOurs) + '</p>'));
      show(text);
    }

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      } catch {
        result.innerHTML = '<p class="notice">' + esc(w.noCamera) + '</p>';
        return;
      }
      if (!alive) return stop();
      video.srcObject = stream;
      video.classList.toggle('mirror', facing === 'user');
      await video.play().catch(() => {});
      // The torch button appears only when this camera has one.
      try {
        torchBtn.hidden = !stream.getVideoTracks()[0]?.getCapabilities?.().torch;
      } catch {
        torchBtn.hidden = true;
      }
      let detector = null;
      if ('BarcodeDetector' in window) {
        try {
          if ((await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        } catch {
          detector = null;
        }
      }
      if (!detector) await loadJsQr().catch(() => {});
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
      timer = setInterval(async () => {
        if (busy || !video.videoWidth) return;
        try {
          if (detector) {
            const codes = await detector.detect(video);
            if (codes[0]) found(codes[0].rawValue);
          } else if (window.jsQR) {
            const scale = Math.min(1, 640 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height), code = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
            if (code) found(code.data);
          }
        } catch {
          /* next frame */
        }
      }, 250);
    }
    dialog.querySelector('.rf-scan-manual').onsubmit = (e) => {
      e.preventDefault();
      const code = e.currentTarget.elements.code.value.trim();
      if (code) show(/^RFB1:/i.test(code) ? code : 'RFB1:' + code, true);
    };
    startCamera();
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest?.('#openCheckin')) open();
  });
  window.RFCheckin = { open };
})();
