/*
 * 📊 "Kunlik Telegram hisoboti (23:30)" in the owner's Restoranim (server: /api/daily-report, app/daily-report.ts).
 *   RFDaily.mount(el, restaurantId)   a switch (on by default) and "Sinov hisobotini yuborish" — today's report
 *                                     now; "Yuborildi" only when the server says Telegram took it. Without a
 *                                     linked Telegram the sign-in modal (public/tg-auth.js) opens, then it retries.
 */
(() => {
  'use strict';
  const L = {
    uz: { notPrivate: 'Hisobot faqat shaxsiy Telegram chatingizga yuboriladi — guruh chati ulangan. Botga shaxsiy chatdan /start yozing.', title: 'Kunlik Telegram hisoboti (23:30)', sub: 'Har kuni 23:30 da bronlar, mehmonlar, savdo va eng ko‘p buyurtma qilingan taom Telegram’ingizga keladi.', test: 'Sinov hisobotini yuborish', sent: 'Hisobot Telegram’ingizga yuborildi', on: 'Kunlik hisobot yoqildi', off: 'Kunlik hisobot o‘chirildi', notLinked: 'Hisobot Telegram’ga keladi — avval Telegram orqali kiring.', failed: 'Telegram xabarni qabul qilmadi. Keyinroq qayta urinib ko‘ring.', sending: 'Yuborilmoqda…' },
    ru: { notPrivate: 'Отчёт отправляется только в ваш личный чат Telegram — сейчас привязан групповой чат. Напишите боту /start из личного чата.', title: 'Ежедневный отчёт в Telegram (23:30)', sub: 'Каждый день в 23:30 — брони, гости, выручка и самое популярное блюдо в вашем Telegram.', test: 'Отправить тестовый отчёт', sent: 'Отчёт отправлен вам в Telegram', on: 'Ежедневный отчёт включён', off: 'Ежедневный отчёт выключен', notLinked: 'Отчёт приходит в Telegram — сначала войдите через Telegram.', failed: 'Telegram не принял сообщение. Попробуйте позже.', sending: 'Отправляем…' },
    en: { notPrivate: 'The report goes only to your private Telegram chat — a group chat is linked. Send /start to the bot from your private chat.', title: 'Daily Telegram report (23:30)', sub: 'Every day at 23:30: bookings, guests, sales and the most ordered dish in your Telegram.', test: 'Send a test report', sent: 'The report was sent to your Telegram', on: 'Daily report on', off: 'Daily report off', notLinked: 'The report comes in Telegram — sign in with Telegram first.', failed: 'Telegram did not accept the message. Try again later.', sending: 'Sending…' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, t) => window.RFToast?.show(m, t);
  const ICO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9M13 17V5M8 17v-3"/></svg>';

  async function mount(el, rid) {
    if (!el || !rid || el.dataset.mounted === rid) return;
    // 🔒 Financial report: the restaurant owner (or the admin) only — never a staff account (the server says 403 too).
    const u = typeof state !== 'undefined' ? state.user : null;
    // (isOwnerUser() is not enough here: it also says yes for managers.)
    if (!(u?.role === 'admin' || u?.role === 'restaurant_owner')) return el.remove();
    el.dataset.mounted = rid;
    let st = { enabled: true };
    try {
      st = await api('/api/daily-report?restaurantId=' + encodeURIComponent(rid));
    } catch {
      return el.remove();
    }
    if (!el.isConnected) return;
    el.className = 'adm-card own-report';
    el.innerHTML = `<div class="own-report-top"><span class="adm-ico cyan">${ICO}</span><label class="own-report-l"><b>${h(w('title'))}</b><small>${h(w('sub'))}</small></label><button type="button" role="switch" class="rf-stop-sw" aria-checked="${!!st.enabled}" aria-label="${h(w('title'))}" data-rep-on><i></i></button></div><button type="button" class="quiet own-report-test" data-rep-test>📊 ${h(w('test'))}</button><p class="own-report-msg" data-rep-msg role="status"></p>`;
    const msg = el.querySelector('[data-rep-msg]');
    el.querySelector('[data-rep-on]').onclick = async (e) => {
      const b = e.currentTarget,
        on = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', String(on));
      try {
        await api('/api/daily-report', 'POST', { restaurantId: rid, action: 'toggle', enabled: on });
        toast(on ? w('on') : w('off'), on ? 'success' : 'info');
      } catch (err) {
        b.setAttribute('aria-checked', String(!on));
        toast(err.message, 'error');
      }
    };
    el.querySelector('[data-rep-test]').onclick = async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      msg.className = 'own-report-msg';
      msg.textContent = w('sending');
      const send = () => api('/api/daily-report', 'POST', { restaurantId: rid, action: 'test' });
      try {
        let r;
        try {
          r = await send();
        } catch (err) {
          if (!/TELEGRAM_NOT_LINKED/.test(err.message) || !window.RFTgAuth || !(await window.RFTgAuth.open())) throw err;
          r = await send();
        }
        if (r?.delivered !== true) throw new Error('DELIVERY_FAILED');
        msg.className = 'own-report-msg ok';
        msg.textContent = '✓ ' + w('sent');
        toast(w('sent'), 'success');
      } catch (err) {
        msg.className = 'own-report-msg err';
        msg.textContent = /TELEGRAM_NOT_LINKED/.test(err.message) ? w('notLinked') : /TELEGRAM_NOT_PRIVATE/.test(err.message) ? w('notPrivate') : /DELIVERY_FAILED/.test(err.message) ? w('failed') : err.message;
      }
      b.disabled = false;
    };
  }
  window.RFDaily = { mount };
})();
