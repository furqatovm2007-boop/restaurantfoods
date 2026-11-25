/*
 * 🔐 Delivery handover PIN (server: app/handover.ts, /api/delivery).
 *   RFHandover.card(pin)        the client's tracker / "Mening buyurtmalarim" once the courier is on the way:
 *                               "Topshirish kodi (Kuryerga ayting)" with large spaced digits and the caption.
 *   RFHandover.ask(orderId)     the courier's "Yetkazib berildi": a 4-box numeric PIN window; wrong → the boxes
 *                               shake and "Kod noto‘g‘ri, mijozdan qayta so‘rang" (tries left); 5 wrong → a 30 s
 *                               countdown; right → chime + "Buyurtma muvaffaqiyatli topshirildi". Resolves true.
 *   RFHandover.override(id)     the administrator's support override (a reason is required; audited).
 */
(() => {
  'use strict';
  const L = {
    uz: { label: 'Topshirish kodi (Kuryerga ayting)', hint: 'Buyurtmani qo‘lingizga olganingizdan keyingina ushbu kodni kuryerga ayting.', title: 'Topshirish kodi', ask: 'Mijozdan 4 xonali kodni so‘rang va kiriting', confirm: 'Tasdiqlash', cancel: 'Bekor qilish', wrong: 'Kod noto‘g‘ri, mijozdan qayta so‘rang', left: (n) => `Yana ${n} ta urinish`, wait: (s) => `Juda ko‘p urinish. ${s} soniyadan keyin qayta urinib ko‘ring`, ok: 'Buyurtma muvaffaqiyatli topshirildi', overBtn: '🛟 Admin: kodsiz topshirildi deb belgilash', overQ: 'Sabab (masalan: mijoz telefoni o‘chgan, qo‘ng‘iroq bilan tasdiqlandi):', overOk: 'Administrator tasdig‘i bilan topshirildi' },
    ru: { label: 'Код передачи (скажите курьеру)', hint: 'Называйте код курьеру только после того, как получите заказ в руки.', title: 'Код передачи', ask: 'Спросите у клиента 4-значный код и введите его', confirm: 'Подтвердить', cancel: 'Отмена', wrong: 'Неверный код, уточните у клиента', left: (n) => `Осталось попыток: ${n}`, wait: (s) => `Слишком много попыток. Попробуйте через ${s} с`, ok: 'Заказ успешно передан', overBtn: '🛟 Админ: отметить переданным без кода', overQ: 'Причина (например: телефон клиента разряжен, подтверждено звонком):', overOk: 'Передано с подтверждением администратора' },
    en: { label: 'Handover code (tell the courier)', hint: 'Tell the courier this code only after the order is in your hands.', title: 'Handover code', ask: 'Ask the client for the 4-digit code and enter it', confirm: 'Confirm', cancel: 'Cancel', wrong: 'Wrong code, ask the client again', left: (n) => `${n} tries left`, wait: (s) => `Too many tries. Try again in ${s} s`, ok: 'Order handed over successfully', overBtn: '🛟 Admin: mark delivered without the code', overQ: 'Reason (e.g. the client’s phone died, confirmed by a call):', overOk: 'Handed over with the administrator’s confirmation' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : typeof notify === 'function' && notify(m));
  const LOCK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

  function card(pin) {
    if (!/^\d{4}$/.test(String(pin || ''))) return '';
    return `<section class="hp-card" role="note" aria-label="${h(w('label'))}"><p class="hp-label">${LOCK}<span>${h(w('label'))}</span></p><p class="hp-digits" aria-label="${h(String(pin).split('').join(' '))}">${String(pin).split('').map((d) => `<span>${h(d)}</span>`).join('')}</p><p class="hp-hint">${h(w('hint'))}</p></section>`;
  }
  function chime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [660, 880, 1320].forEach((f, i) => {
        const o = ctx.createOscillator(),
          g = ctx.createGain(),
          t = ctx.currentTime + i * 0.12;
        o.frequency.value = f;
        o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.3);
      });
      setTimeout(() => ctx.close(), 900);
    } catch {}
    navigator.vibrate?.([40, 40, 80]);
  }

  /** The courier's PIN window; resolves true when the order was handed over. */
  function ask(orderId) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'hp-dialog';
      d.innerHTML = `<form method="dialog" class="hp-form" novalidate><h3>${LOCK}<span>${h(w('title'))}</span></h3><p class="muted">${h(w('ask'))}</p><div class="hp-boxes" data-boxes>${[0, 1, 2, 3].map((i) => `<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i ? 'off' : 'one-time-code'}" aria-label="${i + 1}" data-i="${i}">`).join('')}</div><p class="hp-msg" role="alert" data-msg></p><div class="hp-acts"><button type="button" class="quiet" data-cancel>${h(w('cancel'))}</button><button type="submit" class="primary" data-ok disabled>${h(w('confirm'))}</button></div></form>`;
      document.body.append(d);
      const boxes = [...d.querySelectorAll('[data-i]')],
        msg = d.querySelector('[data-msg]'),
        ok = d.querySelector('[data-ok]');
      let timer = 0,
        result = false;
      const value = () => boxes.map((b) => b.value).join('');
      const sync = () => (ok.disabled = !/^\d{4}$/.test(value()) || !!timer);
      const fill = (digits, from = 0) => {
        digits.split('').forEach((c, k) => boxes[from + k] && (boxes[from + k].value = c));
        boxes[Math.min(3, from + digits.length)]?.focus();
        sync();
      };
      boxes.forEach((b, i) => {
        b.addEventListener('input', () => {
          const v = b.value.replace(/\D/g, '');
          if (v.length > 1) return fill(v.slice(0, 4 - i), i);
          b.value = v;
          if (v && i < 3) boxes[i + 1].focus();
          msg.textContent = '';
          sync();
          if (/^\d{4}$/.test(value())) ok.focus();
        });
        b.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' && !b.value && i) boxes[i - 1].focus();
        });
        b.addEventListener('paste', (e) => {
          const t = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 4);
          if (t) (e.preventDefault(), fill(t, 0));
        });
      });
      const close = () => {
        clearInterval(timer);
        d.close();
      };
      d.addEventListener('close', () => {
        d.remove();
        resolve(result);
      });
      d.querySelector('[data-cancel]').onclick = close;
      const cooldown = (s) => {
        clearInterval(timer);
        let left = s;
        const tick = () => {
          msg.textContent = w('wait')(left);
          if (left-- <= 0) {
            clearInterval(timer);
            timer = 0;
            msg.textContent = '';
            sync();
          }
        };
        timer = setInterval(tick, 1000);
        tick();
        sync();
      };
      d.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        if (ok.disabled) return;
        ok.disabled = true;
        try {
          await api('/api/delivery', 'POST', { action: 'complete', id: orderId, pin: value() });
          result = true;
          chime();
          toast(w('ok'), 'success');
          close();
        } catch (err) {
          const m = String(err.message || '');
          const c = m.match(/PIN_COOLDOWN:(\d+)/),
            wr = m.match(/PIN_WRONG:(\d+)/);
          d.querySelector('[data-boxes]').classList.remove('shake');
          void d.offsetWidth;
          d.querySelector('[data-boxes]').classList.add('shake');
          navigator.vibrate?.(120);
          boxes.forEach((b) => (b.value = ''));
          boxes[0].focus();
          if (c) cooldown(Number(c[1]));
          else msg.textContent = wr ? `${w('wrong')} · ${w('left')(Number(wr[1]))}` : m;
          sync();
        }
      };
      d.showModal();
      boxes[0].focus();
    });
  }
  async function override(orderId) {
    const reason = prompt(w('overQ'));
    if (!reason || reason.trim().length < 3) return false;
    try {
      await api('/api/delivery', 'POST', { action: 'admin_deliver', id: orderId, reason: reason.trim() });
      toast(w('overOk'), 'success');
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    }
  }
  window.RFHandover = { card, ask, override, overrideLabel: () => w('overBtn') };
})();
