/*
 * 👨‍🍳 Oshxona ekrani — the Kitchen Display Screen (#/oshxona; server: /api/kitchen, app/kitchen.ts).
 * For the chef (Oshpaz — routed here straight after sign-in, nothing else in the menu) and the owner, manager
 * and waiter on a kitchen tablet. Big tickets readable from a metre away, two columns on a tablet / desktop
 * ("Yangi" and "Tayyorlanmoqda"), two tabs on a phone:
 *   header  #AB12 · big badge "Yetkazib berish" / "Stol #5" / "Olib ketish" / "Oldindan · 19:00" · live timer
 *           ("4 daq oldin", amber from 15 min, red from 25 min)
 *   body    "2× Osh", "3× Shashlik" in large bold type, guest notes highlighted
 *   footer  Yangi: 15 / 20 / 30 daq chips + "Tayyorlashni boshlash"; Tayyorlanmoqda: "Tayyor bo'ldi" (emerald)
 * The data is polled every 5 s (the orders live in D1, so there is no Supabase Realtime feed to subscribe to);
 * a new ticket rings a kitchen bell (Web Audio, after the first tap). "Ekran yoniq" keeps the tablet awake
 * (navigator.wakeLock, re-taken when the tab comes back); "Stop-list" opens a drawer to switch a dish off in 1 tap.
 */
(() => {
  'use strict';
  const L = {
    uz: { title: 'Oshxona ekrani', fresh: 'Yangi', cooking: 'Tayyorlanmoqda', delivery: 'Yetkazib berish', table: (n) => `Stol #${n}`, pickup: 'Olib ketish', pre: (t) => `Oldindan · ${t}`, ago: (m) => (m < 1 ? 'hozirgina' : `${m} daq oldin`), start: 'Tayyorlashni boshlash', ready: 'Tayyor bo‘ldi', min: (m) => `${m} daq`, left: (a, b) => `⏱ ${a} / ${b} daq`, none: 'Hozircha buyurtma yo‘q', noneSub: 'Yangi buyurtma kelishi bilan qo‘ng‘iroq chalinadi.', wake: 'Ekran yoniq', wakeOff: 'Ekran o‘chishi mumkin', stop: 'Stop-list', stopT: 'Stop-list — tugagan taomni o‘chiring', on: 'Sotuvda', off: 'Tugadi', sound: '🔔 Ovozni yoqish uchun ekranga bir marta teging', pending: 'Tasdiqlanmagan — boshlansa tasdiqlanadi', started: 'Tayyorlash boshlandi', readyOk: { courier: 'Tayyor — kuryerga xabar ketdi', waiter: 'Tayyor — ofitsiantga xabar ketdi', none: 'Tayyor — kuryer biriktirilishi kutilmoqda' }, close: 'Yopish', noPlace: 'Oshxona ekrani uchun restoran topilmadi.', guests: (n) => `${n} kishi`, here: 'Mehmon keldi' },
    ru: { title: 'Экран кухни', fresh: 'Новые', cooking: 'Готовятся', delivery: 'Доставка', table: (n) => `Стол #${n}`, pickup: 'Самовывоз', pre: (t) => `Предзаказ · ${t}`, ago: (m) => (m < 1 ? 'только что' : `${m} мин назад`), start: 'Начать готовить', ready: 'Готово', min: (m) => `${m} мин`, left: (a, b) => `⏱ ${a} / ${b} мин`, none: 'Заказов пока нет', noneSub: 'Как только придёт заказ, прозвенит звонок.', wake: 'Экран не гаснет', wakeOff: 'Экран может погаснуть', stop: 'Стоп-лист', stopT: 'Стоп-лист — отключите закончившееся блюдо', on: 'В продаже', off: 'Нет', sound: '🔔 Коснитесь экрана один раз, чтобы включить звук', pending: 'Не подтверждён — подтвердится при старте', started: 'Начали готовить', readyOk: { courier: 'Готово — курьер уведомлён', waiter: 'Готово — официант уведомлён', none: 'Готово — ждём назначения курьера' }, close: 'Закрыть', noPlace: 'Ресторан для экрана кухни не найден.', guests: (n) => `${n} гостей`, here: 'Гость пришёл' },
    en: { title: 'Kitchen screen', fresh: 'New', cooking: 'Preparing', delivery: 'Delivery', table: (n) => `Table #${n}`, pickup: 'Pickup', pre: (t) => `Pre-order · ${t}`, ago: (m) => (m < 1 ? 'just now' : `${m} min ago`), start: 'Start preparing', ready: 'Ready', min: (m) => `${m} min`, left: (a, b) => `⏱ ${a} / ${b} min`, none: 'No orders yet', noneSub: 'A bell rings as soon as an order arrives.', wake: 'Screen stays on', wakeOff: 'Screen may sleep', stop: 'Stop-list', stopT: 'Stop-list — switch off a sold-out dish', on: 'On sale', off: 'Sold out', sound: '🔔 Tap the screen once to turn the sound on', pending: 'Not confirmed — starting confirms it', started: 'Preparing', readyOk: { courier: 'Ready — the courier was told', waiter: 'Ready — the waiter was told', none: 'Ready — waiting for a courier' }, close: 'Close', noPlace: 'No restaurant found for the kitchen screen.', guests: (n) => `${n} guests`, here: 'Guest arrived' },
  };
  const lang = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const w = (k) => (L[lang()] || L.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const toast = (m, t) => (window.RFToast ? window.RFToast.show(m, t) : typeof notify === 'function' && notify(m));
  const KITCHEN_ROLES = ['chef', 'waiter', 'manager'];

  // ---------- the bell ----------
  let audio = null;
  const unlock = () => {
    if (audio) return;
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      document.querySelector('.kds-sound')?.remove();
    } catch {}
  };
  function bell() {
    if (!audio) return;
    const t0 = audio.currentTime;
    // Two strikes of a bright bell: a fundamental with inharmonic partials, a fast attack and a long tail.
    [0, 0.35].forEach((d) =>
      [[880, 0.3], [1760, 0.12], [2637, 0.08]].forEach(([f, g0]) => {
        const o = audio.createOscillator(),
          g = audio.createGain(),
          t = t0 + d;
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(g0, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 1.25);
      }),
    );
    navigator.vibrate?.([80, 60, 80]);
  }

  // ---------- wake lock ----------
  let lock = null,
    wantLock = true;
  async function takeLock() {
    if (!('wakeLock' in navigator) || !wantLock || document.visibilityState !== 'visible') return paintLock();
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => ((lock = null), paintLock()));
    } catch {
      lock = null;
    }
    paintLock();
  }
  function paintLock() {
    const b = document.querySelector('[data-kds-wake]');
    if (!b) return;
    b.setAttribute('aria-pressed', String(!!lock));
    b.querySelector('span').textContent = lock ? w('wake') : w('wakeOff');
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && document.querySelector('.kds') && takeLock());

  // ---------- data ----------
  async function placeOf() {
    const u = typeof state !== 'undefined' ? state.user : null;
    if (!u) return '';
    if (u.role === 'restaurant_owner' || u.role === 'admin') {
      if (state.managedRestaurant) return state.managedRestaurant;
      const d = await api('/api/manage').catch(() => null);
      return d?.restaurants?.find((r) => r.status !== 'deleted')?.id || '';
    }
    const list = (u.staff || []).filter((m) => KITCHEN_ROLES.includes(m.role));
    let saved = '';
    try {
      saved = localStorage.getItem('rf-staff-restaurant') || '';
    } catch {}
    return (list.find((m) => m.restaurantId === saved) || list[0])?.restaurantId || '';
  }
  const mins = (iso) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  const badge = (t) => (t.type === 'delivery' ? `<span class="kds-type del">🛵 ${h(w('delivery'))}</span>` : t.type === 'table' ? `<span class="kds-type tab">🍽 ${h(w('table')(t.table))}</span>` : t.type === 'preorder' ? `<span class="kds-type pre">📅 ${h(w('pre')(t.slot))}${t.table ? ' · ' + h(w('table')(t.table)) : ''}</span>` : `<span class="kds-type pick">🥡 ${h(w('pickup'))}</span>`);
  const age = (t) => {
    const m = mins(t.startedAt || t.at);
    return `<span class="kds-age ${m >= 25 ? 'red' : m >= 15 ? 'amber' : ''}" data-age="${h(t.startedAt || t.at)}">${h(t.state === 'preparing' && t.eta ? w('left')(m, t.eta) : w('ago')(m))}</span>`;
  };
  const chosen = new Map(); // ticket → minutes
  const ticket = (t) => {
    const key = t.kind + ':' + t.id,
      pick = chosen.get(key) || 20;
    const notes = t.items.filter((i) => i.note);
    return `<article class="kds-t ${t.state}" data-t="${h(key)}"><div class="kds-h"><b class="kds-no">#${h(t.no)}</b>${badge(t)}${age(t)}</div>${t.pending ? `<p class="kds-pend">${h(w('pending'))}</p>` : ''}${t.arrived ? `<p class="kds-pend ok">✅ ${h(w('here'))}</p>` : ''}<ul class="kds-items">${t.items.map((i) => `<li><b>${i.qty}×</b><span>${h(i.name)}</span></li>`).join('')}</ul>${notes.length ? `<div class="kds-notes">${notes.map((i) => `<p>💬 <b>${h(i.name)}:</b> ${h(i.note)}</p>`).join('')}</div>` : ''}<div class="kds-f">${t.state === 'new' ? `<div class="kds-chips" role="radiogroup">${[15, 20, 30].map((m) => `<button type="button" role="radio" aria-checked="${pick === m}" data-min="${m}">${h(w('min')(m))}</button>`).join('')}</div><button type="button" class="kds-go" data-start>${h(w('start'))}</button>` : `<button type="button" class="kds-ready" data-ready>✅ ${h(w('ready'))}</button>`}</div></article>`;
  };

  // ---------- page ----------
  let timer = 0,
    tick = 0,
    seen = null,
    data = null,
    rid = '',
    tab = 'new';
  async function page_(seq) {
    if (typeof page !== 'function') return;
    page(w('title'), `<div class="kds" data-kds><p class="muted">…</p></div>`);
    document.body.classList.add('kds-mode');
    const root = document.querySelector('[data-kds]');
    rid = await placeOf().catch(() => '');
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    if (!rid) return (root.innerHTML = `<p class="notice">${h(w('noPlace'))}</p>`);
    seen = null;
    clearTimeout(timer);
    clearInterval(tick);
    const alive = () => root.isConnected && /^#\/oshxona\b/.test(location.hash);
    const load = async () => {
      if (!alive()) return stop();
      try {
        data = await api('/api/kitchen?restaurantId=' + encodeURIComponent(rid));
      } catch (e) {
        if (!data) root.innerHTML = `<p class="notice">${h(e.message)}</p>`;
        timer = setTimeout(load, 8000);
        return;
      }
      const ids = new Set(data.tickets.map((t) => t.kind + ':' + t.id));
      if (seen && [...ids].some((id) => !seen.has(id))) bell();
      seen = ids;
      draw();
      timer = setTimeout(load, 5000);
    };
    const stop = () => {
      clearTimeout(timer);
      clearInterval(tick);
      lock?.release?.().catch(() => {});
      lock = null;
      document.body.classList.remove('kds-mode');
    };
    function draw() {
      if (!alive()) return;
      const fresh = data.tickets.filter((t) => t.state === 'new'),
        cooking = data.tickets.filter((t) => t.state === 'preparing');
      const col = (list, cls, title) => `<section class="kds-col ${cls}" data-col="${cls}"><h2>${h(title)} <span>${list.length}</span></h2>${list.length ? list.map(ticket).join('') : `<div class="kds-empty"><b>${h(w('none'))}</b><small>${h(w('noneSub'))}</small></div>`}</section>`;
      root.innerHTML = `<div class="kds-bar"><div class="kds-name"><b>👨‍🍳 ${h(data.restaurant.name)}</b><time data-clock></time></div><div class="kds-tools"><button type="button" class="kds-tool" data-kds-wake aria-pressed="false">💡 <span></span></button>${data.level === 'waiter' ? '' : `<button type="button" class="kds-tool" data-kds-stop>⛔ <span>${h(w('stop'))}</span></button>`}</div></div>${audio ? '' : `<button type="button" class="kds-sound">${h(w('sound'))}</button>`}<div class="kds-tabs" role="tablist"><button type="button" role="tab" data-tab="new" aria-selected="${tab === 'new'}">${h(w('fresh'))} <b>${fresh.length}</b></button><button type="button" role="tab" data-tab="cooking" aria-selected="${tab === 'cooking'}">${h(w('cooking'))} <b>${cooking.length}</b></button></div><div class="kds-cols" data-tab-on="${tab}">${col(fresh, 'new', w('fresh'))}${col(cooking, 'cooking', w('cooking'))}</div>`;
      paintLock();
      clock();
    }
    const clock = () => {
      const c = root.querySelector('[data-clock]');
      if (c) c.textContent = new Date(Date.now() + 5 * 3600000).toISOString().slice(11, 16);
      root.querySelectorAll('[data-age]').forEach((el) => {
        const t = data.tickets.find((x) => x.kind + ':' + x.id === el.closest('[data-t]')?.dataset.t);
        if (!t) return;
        const m = mins(el.dataset.age);
        el.className = 'kds-age ' + (m >= 25 ? 'red' : m >= 15 ? 'amber' : '');
        el.textContent = t.state === 'preparing' && t.eta ? w('left')(m, t.eta) : w('ago')(m);
      });
    };
    tick = setInterval(() => (alive() ? clock() : stop()), 15000);
    root.onclick = async (e) => {
      unlock();
      // Browsers grant the wake lock on a user gesture: the first tap takes it if the automatic try was refused.
      if (wantLock && !lock && !e.target.closest('[data-kds-wake]')) takeLock();
      if (e.target.closest('.kds-sound')) return;
      const tb = e.target.closest('[data-tab]');
      if (tb) return ((tab = tb.dataset.tab), draw());
      if (e.target.closest('[data-kds-wake]')) {
        wantLock = !lock;
        if (lock) await lock.release().catch(() => {});
        else await takeLock();
        return paintLock();
      }
      if (e.target.closest('[data-kds-stop]')) return stopList();
      const card = e.target.closest('[data-t]');
      if (!card) return;
      const [kind, id] = card.dataset.t.split(/:(.+)/);
      const m = e.target.closest('[data-min]');
      if (m) {
        chosen.set(card.dataset.t, Number(m.dataset.min));
        card.querySelectorAll('[data-min]').forEach((b) => b.setAttribute('aria-checked', String(b === m)));
        return;
      }
      const go = e.target.closest('[data-start]'),
        rd = e.target.closest('[data-ready]');
      if (!go && !rd) return;
      const btn = go || rd;
      btn.disabled = true;
      try {
        if (go) {
          await api('/api/kitchen', 'POST', { action: 'start', restaurantId: rid, kind, id, minutes: chosen.get(card.dataset.t) || 20 });
          toast(w('started'), 'success');
        } else {
          const r = await api('/api/kitchen', 'POST', { action: 'ready', restaurantId: rid, kind, id });
          toast(w('readyOk')[r.notified] || w('readyOk').waiter, 'success');
        }
        card.classList.add('kds-leave');
        clearTimeout(timer);
        setTimeout(load, 250);
      } catch (err) {
        btn.disabled = false;
        toast(err.message, 'error');
      }
    };
    // The stop-list drawer: every dish with a 1-tap switch.
    function stopList() {
      const d = document.createElement('dialog');
      d.className = 'kds-drawer';
      const cats = {};
      for (const m of data.menu) (cats[m.category || '—'] = cats[m.category || '—'] || []).push(m);
      d.innerHTML = `<div class="kds-drawer-h"><b>⛔ ${h(w('stopT'))}</b><button type="button" class="quiet" data-close>${h(w('close'))}</button></div><div class="kds-drawer-b">${Object.entries(cats).map(([c, list]) => `<h3>${h(c)}</h3>${list.map((m) => `<label class="kds-dish ${m.available ? '' : 'off'}"><span>${h(m.name)}</span><input type="checkbox" class="rf-switch" data-dish="${h(m.id)}" ${m.available ? 'checked' : ''}><small>${h(m.available ? w('on') : w('off'))}</small></label>`).join('')}`).join('')}</div>`;
      document.body.append(d);
      d.addEventListener('close', () => d.remove());
      d.querySelector('[data-close]').onclick = () => d.close();
      d.addEventListener('click', (e) => e.target === d && d.close());
      d.addEventListener('change', async (e) => {
        const c = e.target.closest('[data-dish]');
        if (!c) return;
        const row = c.closest('.kds-dish'),
          on = c.checked;
        row.classList.toggle('off', !on);
        row.querySelector('small').textContent = on ? w('on') : w('off');
        try {
          await api('/api/kitchen', 'POST', { action: 'stock', restaurantId: rid, id: c.dataset.dish, available: on });
          const m = data.menu.find((x) => x.id === c.dataset.dish);
          if (m) m.available = on ? 1 : 0;
          if (typeof state !== 'undefined') state.catalogAt = 0;
        } catch (err) {
          c.checked = !on;
          row.classList.toggle('off', on);
          toast(err.message, 'error');
        }
      });
      d.showModal();
    }
    window.addEventListener('hashchange', function off() {
      if (!/^#\/oshxona\b/.test(location.hash)) {
        stop();
        window.removeEventListener('hashchange', off);
      }
    });
    await load();
    takeLock();
  }
  window.RFKitchen = { page: page_, bell };
})();
