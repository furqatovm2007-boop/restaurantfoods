/*
 * ⭐ Verified reviews (server: /api/reviews — only guests whose booking was completed or whose QR pass was
 * scanned at the door; one review per guest and restaurant, a later visit updates it).
 *   RFReviews.card(b)        "Tashrifingiz qanday o'tdi?" for a visited booking in "Mening bronlarim" (last 14
 *                            days, not rated yet): 1–5 stars + a short comment
 *   RFReviews.section(rid)   the restaurant page: verified average, count and the latest reviews
 */
(() => {
  'use strict';
  const L = {
    uz: { ask: 'Tashrifingiz qanday o‘tdi?', ph: 'Qisqa izoh (ixtiyoriy)', send: 'Yuborish', thanks: 'Rahmat! Bahoyingiz qabul qilindi.', pick: 'Yulduzchani tanlang', title: 'Mehmonlar sharhlari', verified: 'Tasdiqlangan tashrif', count: (n) => `${n} ta tasdiqlangan sharh`, none: 'Hali sharh yo‘q. Birinchi bo‘lib tashrif buyuring!', only: 'Sharhni faqat shu restoranga tashrif buyurgan mehmonlar qoldiradi.', star: (n) => `${n} yulduz` },
    ru: { ask: 'Как прошёл ваш визит?', ph: 'Короткий отзыв (необязательно)', send: 'Отправить', thanks: 'Спасибо! Ваша оценка принята.', pick: 'Выберите звёзды', title: 'Отзывы гостей', verified: 'Подтверждённый визит', count: (n) => `Подтверждённых отзывов: ${n}`, none: 'Отзывов пока нет. Будьте первым!', only: 'Отзывы оставляют только гости, которые побывали в ресторане.', star: (n) => `${n} из 5` },
    en: { ask: 'How was your visit?', ph: 'A short comment (optional)', send: 'Send', thanks: 'Thank you! Your rating is in.', pick: 'Pick the stars', title: 'Guest reviews', verified: 'Verified visit', count: (n) => `${n} verified ${n === 1 ? 'review' : 'reviews'}`, none: 'No reviews yet. Be the first to visit!', only: 'Only guests who visited the restaurant can leave a review.', star: (n) => `${n} of 5` },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = () => L[lang()] || L.uz;
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const call = (path, method, body) => (typeof api === 'function' ? api(path, method, body) : fetch(path, { method: method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Xato'); return d; }));
  const STAR = (on) => `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  const stars = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));

  /** A visited booking that can still be rated (checked in or completed, within 14 days, no review yet). */
  function due(b) {
    if (!b || b.my_stars || ['cancelled', 'no_show'].includes(b.status)) return false;
    if (!(b.status === 'completed' || b.checked_in_at)) return false;
    return Date.now() - Date.parse(String(b.date) + 'T00:00:00+05:00') < 14 * 86400000;
  }
  function card(b) {
    if (!due(b)) return '';
    const t = w();
    return `<form class="rf-rate" data-rate="${h(b.restaurant_id)}" novalidate><p class="rf-rate-q">${h(t.ask)}</p><div class="rf-rate-stars" role="radiogroup" aria-label="${h(t.ask)}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="false" data-star="${n}" aria-label="${h(t.star(n))}">${STAR(false)}</button>`).join('')}</div><textarea name="comment" rows="2" maxlength="500" placeholder="${h(t.ph)}"></textarea><p class="rf-rate-msg" role="status"></p><button class="primary rf-rate-send">${h(t.send)}</button></form>`;
  }
  // One handler for every rating card (the bookings page and the profile sheet).
  document.addEventListener('click', (e) => {
    const s = e.target.closest?.('.rf-rate [data-star]');
    if (!s) return;
    const f = s.closest('.rf-rate'),
      n = Number(s.dataset.star);
    f.dataset.stars = n;
    f.querySelectorAll('[data-star]').forEach((b) => {
      const on = Number(b.dataset.star) <= n;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(Number(b.dataset.star) === n));
      b.innerHTML = STAR(on);
    });
    f.querySelector('.rf-rate-msg').textContent = '';
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest?.('.rf-rate');
    if (!f) return;
    e.preventDefault();
    const msg = f.querySelector('.rf-rate-msg'),
      btn = f.querySelector('.rf-rate-send');
    if (!f.dataset.stars) return (msg.textContent = w().pick);
    btn.disabled = true;
    try {
      await call('/api/reviews', 'POST', { restaurantId: f.dataset.rate, stars: Number(f.dataset.stars), comment: f.elements.comment.value.trim() });
      f.innerHTML = `<p class="rf-rate-done">✓ ${h(w().thanks)} <span aria-hidden="true">${stars(Number(f.dataset.stars))}</span></p>`;
      window.RFToast?.show(w().thanks, 'success');
    } catch (err) {
      msg.textContent = err.message;
      btn.disabled = false;
    }
  });

  /** The restaurant page block: verified average + the latest reviews. */
  async function section(box, rid) {
    if (!box) return;
    const t = w();
    let d;
    try {
      d = await call('/api/reviews?restaurantId=' + encodeURIComponent(rid));
    } catch {
      return box.remove();
    }
    if (!box.isConnected) return;
    const n = Number(d.summary?.count) || 0,
      avg = Number(d.summary?.average) || 0;
    const list = (d.reviews || []).slice(0, 6);
    const fmt = (iso) => String(iso || '').slice(0, 10);
    box.innerHTML = `<div class="rf-rev-head"><h2>${h(t.title)}</h2>${n ? `<div class="rf-rev-avg"><b>${avg.toFixed(1)}</b><span class="rf-rev-stars" aria-label="${avg.toFixed(1)} / 5">${stars(Math.floor(avg + 0.25))}</span><small>${h(t.count(n))}</small></div>` : ''}</div>${list.length ? `<ul class="rf-rev-list">${list.map((v) => `<li><div class="rf-rev-top"><b>${h(v.name)}</b><span class="rf-rev-stars">${stars(v.stars)}</span></div>${v.comment ? `<p>${h(v.comment)}</p>` : ''}<small>${v.is_demo ? 'DEMO' : `✓ ${h(t.verified)}`} · ${h(fmt(v.updated_at || v.created_at))}</small></li>`).join('')}</ul>` : `<p class="muted">${h(t.none)}</p>`}<p class="muted rf-rev-note">🛡 ${h(t.only)}</p>`;
  }
  window.RFReviews = { card, due, section };
})();
