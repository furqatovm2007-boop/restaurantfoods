/*
 * Telegram sign-in / link modal (booking checkout and anything that sends to Telegram).
 *   RFTgAuth.open() → Promise<boolean>   true once Telegram approved this browser (a site session is set)
 * The server makes a one-time login code bound to this browser (POST /api/auth/telegram-start → an HttpOnly
 * cookie + t.me/<bot>?start=l_<code>, 10 minutes). The modal shows BOTH the "Telegram botni ochish" button (phones,
 * or a computer with Telegram Desktop) and a QR code of the same link for a computer: scan it with the phone's
 * camera. The bot asks for "Start" (and the contact once — Telegram proves the number is the user's own); this
 * page asks every 2 seconds (POST /api/auth/telegram-poll) and closes itself the moment it is approved, with the
 * toast "Telegram muvaffaqiyatli ulandi". The caller keeps its own state (table, time, cart) and simply goes on.
 * Nothing is sent to anyone's Telegram from here.
 */
(() => {
  'use strict';
  const L = {
    uz: { bookTitle: 'Joy band qilish uchun avval Telegram orqali kiring', title: 'Telegram orqali kiring', sub: 'Bron va QR chipta Telegram’ingizga keladi. Tanlagan stol, vaqt va taomlaringiz saqlanib turadi.', open: 'Telegram botni ochish', qr: 'Kompyuterda bo‘lsangiz, telefoningiz kamerasi bilan skaner qiling', steps: 'Botda “Start”, so‘ng kerak bo‘lsa “📱 Raqamni yuborish” tugmasini bosing.', wait: 'Telegram’dan tasdiq kutilmoqda…', contact: 'Botda “📱 Raqamni yuborish” tugmasini bosing.', ok: 'Telegram muvaffaqiyatli ulandi', denied: 'Telegram kirishni rad etdi.', expired: 'Kod muddati tugadi.', retry: 'Yangi kod olish', close: 'Yopish', fail: 'Telegram orqali kirish hozir mavjud emas.' },
    ru: { bookTitle: 'Чтобы забронировать стол, сначала войдите через Telegram', title: 'Войдите через Telegram', sub: 'Бронь и QR-билет придут вам в Telegram. Выбранный стол, время и блюда сохранятся.', open: 'Открыть бота в Telegram', qr: 'Если вы за компьютером — отсканируйте камерой телефона', steps: 'В боте нажмите «Start», затем при необходимости «📱 Отправить номер».', wait: 'Ждём подтверждения из Telegram…', contact: 'Нажмите в боте «📱 Отправить номер».', ok: 'Telegram успешно подключён', denied: 'Telegram отклонил вход.', expired: 'Срок кода истёк.', retry: 'Получить новый код', close: 'Закрыть', fail: 'Вход через Telegram сейчас недоступен.' },
    en: { bookTitle: 'Sign in with Telegram first to book a table', title: 'Sign in with Telegram', sub: 'Your booking and QR pass come to your Telegram. Your table, time and dishes stay selected.', open: 'Open the Telegram bot', qr: 'On a computer? Scan it with your phone’s camera', steps: 'Tap “Start” in the bot, then “📱 Share my number” if asked.', wait: 'Waiting for Telegram…', contact: 'Tap “📱 Share my number” in the bot.', ok: 'Telegram connected', denied: 'Telegram declined the sign-in.', expired: 'The code expired.', retry: 'Get a new code', close: 'Close', fail: 'Signing in with Telegram is not available right now.' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const post = (path) =>
    typeof api === 'function'
      ? api(path, 'POST', {})
      : fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw Object.assign(new Error(d.error || 'Xato'), { status: r.status });
          return d;
        });
  const TG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M21.9 4.3 18.7 19.5c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.2l-4.8-1.5c-1-.3-1.1-1 .2-1.5L20.5 3c.9-.3 1.6.2 1.4 1.3z"/></svg>';

  let qrLib = null;
  const loadQr = () =>
    (qrLib ??= window.qrcode
      ? Promise.resolve()
      : new Promise((ok, fail) => {
          const s = document.createElement('script');
          s.src = '/vendor/qrcode-2.0.4.js';
          s.onload = ok;
          s.onerror = () => ((qrLib = null), fail(new Error('qr')));
          document.head.append(s);
        }));
  function qrSvg(text) {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(),
      q = 3,
      size = n + q * 2;
    let p = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) p += `M${c + q} ${r + q}h1v1h-1z`;
    return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="${size}" height="${size}" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
  }
  const coarse = () => matchMedia('(pointer: coarse)').matches;

  let current = null;
  function open(opts = {}) {
    if (current) return current.promise;
    let resolve;
    const promise = new Promise((r) => (resolve = r));
    const t = w();
    const d = document.createElement('dialog');
    d.className = 'rf-tgauth';
    d.setAttribute('aria-labelledby', 'rfTgAuthT');
    d.innerHTML = `<div class="rf-tgauth-in"><button type="button" class="rf-tgauth-x" data-x aria-label="${h(t.close)}">×</button><span class="rf-tgauth-ico">${TG}</span><h2 id="rfTgAuthT">${h(opts.reason === 'booking' ? t.bookTitle : t.title)}</h2><p class="rf-tgauth-sub">${h(t.sub)}</p><div data-body><p class="rf-tgauth-status"><span class="rf-tgauth-spin" aria-hidden="true"></span></p></div></div>`;
    document.body.append(d);
    let poll = 0,
      done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(poll);
      if (d.open) d.close();
      d.remove();
      current = null;
      resolve(ok);
    };
    d.addEventListener('cancel', (e) => (e.preventDefault(), finish(false)));
    d.querySelector('[data-x]').onclick = () => finish(false);
    const body = d.querySelector('[data-body]');
    const status = (text, kind = '') => {
      const s = body.querySelector('[data-status]');
      if (s) {
        s.className = 'rf-tgauth-status ' + kind;
        s.innerHTML = (kind ? '' : '<span class="rf-tgauth-spin" aria-hidden="true"></span>') + h(text);
      }
    };
    const retryBtn = () => {
      const b = body.querySelector('[data-retry]');
      if (b) b.hidden = false;
    };
    async function start() {
      clearTimeout(poll);
      let s;
      try {
        s = await post('/api/auth/telegram-start');
      } catch (e) {
        body.innerHTML = `<p class="rf-tgauth-status err">${h(e.message || t.fail)}</p>`;
        return;
      }
      if (done) return;
      let qr = '';
      try {
        await loadQr();
        qr = qrSvg(s.url);
      } catch {}
      // Phones: the button first; computers: the QR is just as prominent.
      body.innerHTML = `<a class="primary rf-tgauth-open" href="${h(s.url)}" target="_blank" rel="noopener">${TG}<span>${h(t.open)}</span></a>${qr ? `<figure class="rf-tgauth-qr${coarse() ? ' small' : ''}">${qr}<figcaption>${h(t.qr)}</figcaption></figure>` : ''}<p class="rf-tgauth-steps">${h(t.steps)}</p><p class="rf-tgauth-status" data-status role="status" aria-live="polite"><span class="rf-tgauth-spin" aria-hidden="true"></span>${h(t.wait)}</p><button type="button" class="quiet rf-tgauth-retry" data-retry hidden>${h(t.retry)}</button>`;
      body.querySelector('[data-retry]').onclick = start;
      const until = Date.now() + (Number(s.expiresIn) || 600) * 1000;
      const tick = async () => {
        if (done) return;
        if (Date.now() > until) return status(t.expired, 'err'), retryBtn();
        let r;
        try {
          r = await post('/api/auth/telegram-poll');
        } catch (e) {
          if (e.status === 410) return status(t.expired, 'err'), retryBtn();
          r = { status: 'pending' };
        }
        if (done) return;
        if (r.status === 'approved') {
          status(t.ok, 'ok');
          window.RFToast?.show(t.ok, 'success');
          return setTimeout(() => finish(true), 350);
        }
        if (r.status === 'denied') return status(t.denied, 'err'), retryBtn();
        status(r.status === 'awaiting_contact' ? t.contact : t.wait);
        poll = setTimeout(tick, 2000);
      };
      poll = setTimeout(tick, 2000);
    }
    d.showModal();
    start();
    current = { promise };
    return promise;
  }
  window.RFTgAuth = { open };
})();
