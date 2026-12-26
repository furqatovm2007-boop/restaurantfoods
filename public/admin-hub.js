/*
 * Admin "Bosh sahifa" (SIMPLE_MVP_MODE) — Obsidian dark neumorphism (public/admin-hub.css).
 * #/admin            the hub: platform statistics hero (revenue ring, bookings, deliveries, period switch) and four
 *                    cards — Boshqaruv, AI va Telegram Bot, Arizalar va Restoranlar, Gullar savdosi va Hisobotlar.
 * #/admin/<view>     each opens its own screen with "← Orqaga" back to the hub:
 *   stats     full platform statistics and restaurant ranking (RFMvp.platformStats)
 *   manage    blog, business plan (PDF), investors (restaurants and users are in the bottom bar)
 *   bot       AI status and key (aiAdmin) + Telegram bot (telegramAdmin)
 *   apps      restaurants waiting for approval, access requests, 3D hall requests
 *   flowers   flower sales and the money report by period
 *   settings  restaurants, users, profile, theme
 * The bottom bar (Dashboard | Restoranlar | Foydalanuvchilar | Profil) is not changed.
 * It only rearranges the existing admin modules (same APIs, same roles); nothing new is written to the database.
 * The old stacked admin page stays in ui/restaurant.js admin() for the full (non-MVP) mode.
 */
(() => {
  const COPY = {
    uz: {
      eyebrow: 'RESTAURANTFOODS · ADMIN', home1: 'Bosh', home2: 'sahifa', sub: 'Tizimning umumiy holati va nazorati', bell: 'Bildirishnomalar',
      ps: 'Platforma statistikasi', rev: 'Umumiy tushum (barcha restoranlar)', adv: 'Avanslar', done: 'Yakunlangan zakazlar', bk: 'Bronlar', dlv: 'Yetkazib berishlar',
      today: 'Bugun', week: 'Hafta (7 kun)', month: 'Oy (30 kun)', more: 'Batafsil',
      mg: 'Boshqaruv', blog: 'Blog boshqaruvi', pdf: 'Biznes-Reja (PDF)', inv: 'Investorlar va Biznes-reja', rest: 'Restoranlarni boshqarish', users: 'Foydalanuvchilar',
      bot: 'AI va Telegram Bot', ok: 'Muammo yo‘q', warn: 'Diqqat talab', keyOn: 'Kalit faol', keyOff: 'Kalit ishlamayapti', keyQ: 'Kalit tekshirilmadi', botOff: 'Bot ulanmagan',
      apps: 'Arizalar va Restoranlar', leads: '3D / 360° arizalar', reqs: 'Tasdiqlash arizalari', pend: 'Tasdiq kutayotgan restoranlar', noReqs: 'Hali arizalar yo‘q.',
      approve: 'Tasdiqlash', reject: 'Rad etish',
      fl: 'Gullar savdosi va Hisobotlar', flSales: 'Gullar savdosi', sales: 'Sotuvlar', orders: 'Buyurtmalar', period: 'Hisobot davri', last30: 'Oxirgi 30 kun',
      p7: 'Oxirgi 7 kun', p365: 'Oxirgi 365 kun', pall: 'Barcha vaqt', comm: 'Platforma komissiyasi', flComm: 'Gullar komissiyasi', income: 'Jami platforma daromadi',
      gross: 'Tasdiqlangan to‘lovlar', refunds: 'Qaytarishlar', byRest: 'Restoranlar kesimida', noRest: 'Hali restoranlar qo‘shilmagan.', payNote: 'Onlayn to‘lov hali ulanmagan. Yakunlangan buyurtma avtomatik ravishda to‘langan hisoblanmaydi.',
      th: ['Restoran', 'To‘lovlar', 'Qaytarish', 'Komissiya', 'Tushum'], flTh: ['Gul', 'Gulchi', 'Summa', '3%', 'Holat'],
      demoT: 'Demo restoranlar', demoOn: 'Mijozlarga ko‘rinadi', demoOff: 'Yashirilgan', wipeT: 'Tozalash', wipeNote: 'Asosiy administrator va demo restoranlardan boshqa hammasi butunlay o‘chiriladi. Buni saytdan qaytarib bo‘lmaydi.', wipeN: ['Foydalanuvchilar', 'Restoranlar', 'Bronlar', 'Shundan kelgusi bronlar', 'Yetkazib berish va olib ketish zakazlari', 'To‘langan zakladlar'], wipeList: 'O‘chadigan restoranlar', wipeWord: 'Tasdiqlash uchun TOZALASH deb yozing', wipeGo: 'Hammasini o‘chirish', wipeDone: 'Tozalandi', wipeNone: 'O‘chiradigan narsa yo‘q: faqat administrator va demo qolgan.', wipeMain: 'Tozalashni faqat asosiy administrator bajara oladi.',
      set: 'Sozlamalar', profile: 'Profil', theme: 'Yorug‘ / qorong‘i rejim', back: 'Orqaga', nav: ['Bosh sahifa', 'Statistika', 'Bot & AI', 'Sozlamalar'],
      fail: 'Yuklab bo‘lmadi', sum: 'so‘m',
    },
    ru: {
      eyebrow: 'RESTAURANTFOODS · ADMIN', home1: 'Главная', home2: 'панель', sub: 'Общее состояние и контроль системы', bell: 'Уведомления',
      ps: 'Статистика платформы', rev: 'Общая выручка (все рестораны)', adv: 'Авансы', done: 'Завершённые заказы', bk: 'Брони', dlv: 'Доставки',
      today: 'Сегодня', week: 'Неделя (7 дней)', month: 'Месяц (30 дней)', more: 'Подробнее',
      mg: 'Управление', blog: 'Управление блогом', pdf: 'Бизнес-план (PDF)', inv: 'Инвесторы и бизнес-план', rest: 'Управление ресторанами', users: 'Пользователи',
      bot: 'AI и Telegram-бот', ok: 'Проблем нет', warn: 'Требует внимания', keyOn: 'Ключ активен', keyOff: 'Ключ не работает', keyQ: 'Ключ не проверен', botOff: 'Бот не подключён',
      apps: 'Заявки и рестораны', leads: 'Заявки 3D / 360°', reqs: 'Заявки на подтверждение', pend: 'Рестораны ждут подтверждения', noReqs: 'Заявок пока нет.',
      approve: 'Подтвердить', reject: 'Отклонить',
      fl: 'Продажа цветов и отчёты', flSales: 'Продажа цветов', sales: 'Продажи', orders: 'Заказы', period: 'Период отчёта', last30: 'Последние 30 дней',
      p7: 'Последние 7 дней', p365: 'Последние 365 дней', pall: 'Всё время', comm: 'Комиссия платформы', flComm: 'Комиссия с цветов', income: 'Общий доход платформы',
      gross: 'Подтверждённые платежи', refunds: 'Возвраты', byRest: 'По ресторанам', noRest: 'Рестораны ещё не добавлены.', payNote: 'Онлайн-оплата ещё не подключена. Завершённый заказ не считается оплаченным автоматически.',
      th: ['Ресторан', 'Платежи', 'Возвраты', 'Комиссия', 'Выручка'], flTh: ['Цветы', 'Флорист', 'Сумма', '3%', 'Статус'],
      demoT: 'Демо-рестораны', demoOn: 'Видны клиентам', demoOff: 'Скрыты', wipeT: 'Очистка', wipeNote: 'Всё, кроме главного администратора и демо-ресторанов, будет удалено навсегда. Отменить это на сайте нельзя.', wipeN: ['Пользователи', 'Рестораны', 'Брони', 'Из них предстоящие', 'Заказы на доставку и самовывоз', 'Оплаченные депозиты'], wipeList: 'Будут удалены рестораны', wipeWord: 'Для подтверждения введите TOZALASH', wipeGo: 'Удалить всё', wipeDone: 'Очищено', wipeNone: 'Удалять нечего: остались только администратор и демо.', wipeMain: 'Очистку может выполнить только главный администратор.',
      set: 'Настройки', profile: 'Профиль', theme: 'Светлая / тёмная тема', back: 'Назад', nav: ['Главная', 'Статистика', 'Бот и AI', 'Настройки'],
      fail: 'Не удалось загрузить', sum: 'сум',
    },
    en: {
      eyebrow: 'RESTAURANTFOODS · ADMIN', home1: 'Home', home2: 'dashboard', sub: 'System overview and control', bell: 'Notifications',
      ps: 'Platform statistics', rev: 'Total revenue (all restaurants)', adv: 'Deposits', done: 'Completed orders', bk: 'Bookings', dlv: 'Deliveries',
      today: 'Today', week: 'Week (7 days)', month: 'Month (30 days)', more: 'Details',
      mg: 'Management', blog: 'Blog management', pdf: 'Business plan (PDF)', inv: 'Investors & business plan', rest: 'Manage restaurants', users: 'Users',
      bot: 'AI & Telegram bot', ok: 'All good', warn: 'Needs attention', keyOn: 'Key active', keyOff: 'Key not working', keyQ: 'Key not checked', botOff: 'Bot not connected',
      apps: 'Requests & restaurants', leads: '3D / 360° requests', reqs: 'Approval requests', pend: 'Restaurants awaiting approval', noReqs: 'No requests yet.',
      approve: 'Approve', reject: 'Reject',
      fl: 'Flower sales & reports', flSales: 'Flower sales', sales: 'Sales', orders: 'Orders', period: 'Report period', last30: 'Last 30 days',
      p7: 'Last 7 days', p365: 'Last 365 days', pall: 'All time', comm: 'Platform commission', flComm: 'Flower commission', income: 'Total platform income',
      gross: 'Confirmed payments', refunds: 'Refunds', byRest: 'By restaurant', noRest: 'No restaurants yet.', payNote: 'Online payment is not connected yet. A completed order is not counted as paid automatically.',
      th: ['Restaurant', 'Payments', 'Refunds', 'Commission', 'Revenue'], flTh: ['Flowers', 'Florist', 'Total', '3%', 'Status'],
      demoT: 'Demo restaurants', demoOn: 'Visible to guests', demoOff: 'Hidden', wipeT: 'Clean up', wipeNote: 'Everything except the main administrator and the demo restaurants is deleted for good. This cannot be undone on the site.', wipeN: ['Users', 'Restaurants', 'Bookings', 'Of these, upcoming', 'Delivery and pickup orders', 'Paid deposits'], wipeList: 'Restaurants to be deleted', wipeWord: 'Type TOZALASH to confirm', wipeGo: 'Delete everything', wipeDone: 'Cleaned up', wipeNone: 'Nothing to delete: only the administrator and the demo are left.', wipeMain: 'Only the main administrator can clean up.',
      set: 'Settings', profile: 'Profile', theme: 'Light / dark mode', back: 'Back', nav: ['Home', 'Statistics', 'Bot & AI', 'Settings'],
      fail: 'Could not load', sum: 'UZS',
    },
  };
  const lang = () => (typeof RF_I18N !== 'undefined' ? RF_I18N.lang : document.documentElement.lang || 'uz').slice(0, 2);
  const c = (k) => (COPY[lang()] || COPY.uz)[k] ?? COPY.uz[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ' + c('sum');

  // Lucide icons (24-grid, stroke 2): crisp vectors in place of emojis.
  const P = {
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
    bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>',
    store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
    flower: '<circle cx="12" cy="8" r="2"/><path d="M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1"/><path d="M12 10v12"/><path d="M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z"/><path d="M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8"/>',
    brief: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    clip: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
    send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4M21 2l-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
    cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    report: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M8 18v-2M12 18v-4M16 18v-6"/>',
  };
  const I = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  const glow = (n, tone = 'violet') => `<span class="adm-ico ${tone}">${I(n)}</span>`;
  const VIEWS = ['stats', 'manage', 'bot', 'apps', 'flowers', 'settings'];
  const view = () => {
    const v = (location.hash.split('/')[2] || '').split('?')[0];
    return VIEWS.includes(v) ? v : '';
  };
  const live = (seq) => typeof state === 'undefined' || seq === state.seq;
  const get = (path, method, body) => api(path, method, body).catch(() => null);
  const langQ = () => (typeof RF_I18N !== 'undefined' ? RF_I18N.locale().slice(0, 2) : 'uz');

  // Admin pages get the obsidian canvas and the floating dock (body.rf-adm); other pages do not.
  const mark = () => {
    const on = typeof state !== 'undefined' && state.user?.role === 'admin' && /^#\/admin\b/.test(location.hash);
    document.body.classList.toggle('rf-adm', on);
  };
  window.addEventListener('hashchange', mark);

  const head = () =>
    `<header class="adm-head"><div><p class="adm-eyebrow">${h(c('eyebrow'))}</p><h1>${h(c('home1'))} <span>${h(c('home2'))}</span></h1><p class="adm-sub">${h(c('sub'))}</p></div><a class="adm-bell" href="#/admin/apps" aria-label="${h(c('bell'))}">${I('bell')}<i data-adm-dot hidden></i></a></header>`;
  const subHead = (title, icon, tone) => `<div class="adm-subhead"><a class="adm-back" href="#/admin">${I('back', 20)}${h(c('back'))}</a></div><h1 class="adm-title">${glow(icon, tone)}<span>${h(title)}</span></h1>`;
  const PERIODS = ['today', 'week', 'month'];
  const getPeriod = () => {
    try {
      const p = localStorage.getItem('rf-admin-period');
      return PERIODS.includes(p) ? p : 'today';
    } catch {
      return 'today';
    }
  };
  const ring = (frac) => {
    const r = 54,
      len = 2 * Math.PI * r,
      f = Math.max(0.04, Math.min(1, frac));
    return `<svg class="adm-ring-svg" viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id="admRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--rf-acc)"/><stop offset="1" style="stop-color:var(--rf-acc-hover)"/></linearGradient></defs><circle cx="64" cy="64" r="${r}" class="adm-ring-track"/><circle cx="64" cy="64" r="${r}" class="adm-ring-bar" stroke-dasharray="${(len * f).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 64 64)"/></svg>`;
  };

  // ---------- The hub ----------
  async function hub(seq) {
    page(c('home1') + ' ' + c('home2'), `<div class="adm-root">${head()}
<section class="adm-hero" data-go="stats" role="link" tabindex="0" aria-label="${h(c('ps'))}"><div class="adm-hero-top"><span class="adm-hero-t">${glow('chart', 'violet')}<b>${h(c('ps'))}</b></span><span class="adm-arrow">${I('chev', 18)}</span></div>
<div class="adm-hero-body"><div class="adm-kpi" data-k="bk"><small>${h(c('bk'))}</small><strong>…</strong></div><div class="adm-ring">${ring(0)}<div class="adm-ring-in"><small>${h(c('rev'))}</small><strong data-k="rev">…</strong></div></div><div class="adm-kpi" data-k="dlv"><small>${h(c('dlv'))}</small><strong>…</strong></div></div>
<p class="adm-hero-sub"><span>${h(c('adv'))}: <b data-k="adv">…</b></span><span>${h(c('done'))}: <b data-k="done">…</b></span></p>
<div class="mvp-stats-periods adm-periods" role="group" aria-label="${h(c('ps'))}">${PERIODS.map((p) => `<button type="button" data-period="${p}" aria-pressed="${p === getPeriod()}">${h(c(p))}</button>`).join('')}</div></section>
<div class="adm-grid">
<a class="adm-card" href="#/admin/manage"><div class="adm-card-top">${glow('sliders', 'violet')}<span class="adm-arrow">${I('chev', 18)}</span></div><h2>${h(c('mg'))}</h2><div class="adm-pills"><span data-href="#/blog-admin">${h(c('blog'))}</span><span data-href="/business-plan?lang=${langQ()}" data-blank>${h(c('pdf'))}</span><span data-href="/investors?lang=${langQ()}" data-blank>${h(c('inv'))}</span></div></a>
<a class="adm-card" href="#/admin/bot"><div class="adm-card-top">${glow('bot', 'cyan')}<span class="adm-status" data-k="botst"><i></i><em>…</em></span></div><h2>${h(c('bot'))}</h2><ul class="adm-lines" data-k="botlines"><li>GPT-6 Luna</li><li>GPT-6.1 Sol</li><li>Telegram</li></ul></a>
<a class="adm-card" href="#/admin/apps"><div class="adm-card-top">${glow('store', 'violet')}<span class="adm-arrow">${I('chev', 18)}</span></div><h2>${h(c('apps'))}</h2><ul class="adm-lines adm-counts"><li><span>${h(c('leads'))}</span><b data-k="leads">…</b></li><li><span>${h(c('reqs'))}</span><b data-k="reqs">…</b></li><li><span>${h(c('pend'))}</span><b data-k="pend">…</b></li></ul></a>
<a class="adm-card" href="#/admin/flowers"><div class="adm-card-top">${glow('flower', 'pink')}<span class="adm-arrow">${I('chev', 18)}</span></div><h2>${h(c('fl'))}</h2><ul class="adm-lines adm-counts"><li><span>${h(c('sales'))}</span><b data-k="flsales">…</b></li><li><span>${h(c('orders'))}</span><b data-k="flcount">…</b></li><li><span>${h(c('period'))}</span><b>${h(c('last30'))}</b></li></ul></a>
</div></div>`);
    mark();
    const root = document.querySelector('#content .adm-root');
    const set = (k, v) => root.querySelectorAll(`[data-k="${k}"]`).forEach((el) => (el.matches('.adm-kpi') ? (el.querySelector('strong').textContent = v) : (el.textContent = v)));
    // Pills inside the Boshqaruv card open their own page (the card itself opens the Boshqaruv screen).
    root.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-href]');
      if (pill) {
        e.preventDefault();
        if (pill.hasAttribute('data-blank')) window.open(pill.dataset.href, '_blank', 'noopener');
        else location.hash = pill.dataset.href;
        return;
      }
      const per = e.target.closest('[data-period]');
      if (per) {
        e.stopPropagation();
        try {
          localStorage.setItem('rf-admin-period', per.dataset.period);
        } catch {}
        root.querySelectorAll('.adm-periods [data-period]').forEach((b) => b.setAttribute('aria-pressed', String(b === per)));
        return stats();
      }
      if (e.target.closest('.adm-hero')) location.hash = '#/admin/stats';
    });
    root.querySelector('.adm-hero').addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) {
        e.preventDefault();
        location.hash = '#/admin/stats';
      }
    });
    const stats = async () => {
      const d = await get('/api/admin/stats?period=' + getPeriod());
      if (!live(seq) || !root.isConnected) return;
      const t = d?.totals;
      if (!t) return ['bk', 'dlv', 'rev', 'adv', 'done'].forEach((k) => set(k, '—'));
      set('rev', money(t.revenue));
      set('adv', money(t.deposits));
      set('done', money(t.orderRevenue));
      set('bk', String(t.bookings ?? 0));
      set('dlv', String(t.delivery ?? 0));
      const frac = Number(t.revenue) > 0 ? (Number(t.deposits) || 0) / Number(t.revenue) + 0.35 : 0;
      root.querySelector('.adm-ring-svg').outerHTML = ring(frac);
    };
    stats();
    // AI + bot status.
    Promise.all([get('/api/admin/ai'), get('/api/manage', 'POST', { action: 'telegram_status' })]).then(([ai, tg]) => {
      if (!live(seq) || !root.isConnected) return;
      const keyOk = ai?.key?.valid === true,
        models = !!(ai?.luna?.active && ai?.sol?.active),
        hooked = !!tg?.webhook && tg.webhook === location.origin + '/api/telegram/webhook',
        botOk = !!(tg?.token && tg?.username && hooked),
        ok = !!ai && keyOk && models && botOk;
      const st = root.querySelector('[data-k="botst"]');
      st.classList.toggle('bad', !ok);
      st.querySelector('em').textContent = ok ? c('ok') : c('warn');
      const li = (on, text) => `<li class="${on ? 'on' : 'off'}"><i></i>${h(text)}</li>`;
      root.querySelector('[data-k="botlines"]').innerHTML =
        li(!!ai?.luna?.active, 'GPT-6 Luna') + li(!!ai?.sol?.active, 'GPT-6.1 Sol') + li(botOk, tg?.username ? '@' + tg.username : c('botOff')) + li(keyOk, ai?.key?.valid === false ? c('keyOff') : keyOk ? c('keyOn') : c('keyQ'));
    });
    // Requests and restaurants waiting.
    Promise.all([get('/api/hall3d'), get('/api/admin/accounts'), get('/api/manage')]).then(([hall, acc, man]) => {
      if (!live(seq) || !root.isConnected) return;
      const leads = (hall?.leads || []).filter((l) => l.status === 'new').length,
        reqs = (acc?.requests || []).filter((q) => q.status === 'pending').length,
        pend = (man?.restaurants || []).filter((r) => r.status === 'pending').length;
      set('leads', hall ? String(leads) : '—');
      set('reqs', acc ? String(reqs) : '—');
      set('pend', man ? String(pend) : '—');
      const dot = root.querySelector('[data-adm-dot]');
      if (dot) dot.hidden = !(leads + reqs + pend);
    });
    get('/api/flowers?view=admin').then((f) => {
      if (!live(seq) || !root.isConnected) return;
      set('flsales', f ? money(f.totals?.sales) : '—');
      set('flcount', f ? String(f.totals?.count ?? 0) : '—');
    });
  }

  // ---------- Sub-views ----------
  const legacy = (id, cls = '') => `<section id="${id}" class="panel adm-panel ${cls}"></section>`;
  const linkRow = (href, icon, tone, title, blank) => `<a class="adm-row" href="${h(href)}"${blank ? ' target="_blank" rel="noopener"' : ''}>${glow(icon, tone)}<span>${h(title)}</span><span class="adm-arrow">${I('chev', 18)}</span></a>`;

  async function sub(v, seq) {
    if (v === 'stats') {
      page(c('ps'), `<div class="adm-root adm-sub">${subHead(c('ps'), 'chart', 'violet')}${legacy('platformStats', 'mvp-platform')}</div>`);
      mark();
      return window.RFMvp?.platformStats?.(document.getElementById('platformStats'));
    }
    if (v === 'manage') {
      page(c('mg'), `<div class="adm-root adm-sub">${subHead(c('mg'), 'sliders', 'violet')}<nav class="adm-list">${linkRow('#/blog-admin', 'news', 'cyan', c('blog'))}${linkRow('/business-plan?lang=' + langQ(), 'file', 'violet', c('pdf'), true)}${linkRow('/investors?lang=' + langQ(), 'brief', 'cyan', c('inv'), true)}</nav></div>`);
      return mark();
    }
    if (v === 'bot') {
      page(c('bot'), `<div class="adm-root adm-sub">${subHead(c('bot'), 'bot', 'cyan')}${legacy('aiAdmin', 'ai-admin')}${legacy('telegramAdmin', 'telegram-admin')}</div>`);
      mark();
      if (typeof aiAdmin === 'function') aiAdmin(seq);
      if (typeof telegramAdmin === 'function') telegramAdmin(seq);
      return;
    }
    if (v === 'apps') {
      page(c('apps'), `<div class="adm-root adm-sub">${subHead(c('apps'), 'store', 'violet')}<section id="pendingRestaurants" class="panel adm-panel mvp-pending" hidden></section><section class="panel adm-panel" id="admRequests"><h2>${h(c('reqs'))}</h2><div data-reqs><p class="muted">…</p></div></section>${legacy('hall3dLeads', 'hall3d-panel')}</div>`);
      mark();
      window.RFMvp?.pendingRestaurants?.(document.getElementById('pendingRestaurants'));
      window.RFHallPlan?.leads?.(document.getElementById('hall3dLeads'));
      const box = document.querySelector('#admRequests [data-reqs]');
      const draw = async () => {
        const d = await get('/api/admin/accounts');
        if (!live(seq) || !box.isConnected) return;
        if (!d) return (box.innerHTML = `<p class="notice">${h(c('fail'))}</p>`);
        const list = (d.requests || []).filter((q) => q.status === 'pending');
        box.innerHTML = list.length
          ? list.map((q) => `<article class="adm-req"><div><b>${h(q.name || '—')}</b><small>${h([q.role, q.phone || q.email, q.note].filter(Boolean).join(' · '))}</small></div><div class="adm-req-acts"><button type="button" class="primary" data-req="${h(q.user_id)}" data-act="approve-request">${h(c('approve'))}</button><button type="button" class="quiet" data-req="${h(q.user_id)}" data-act="reject-request">${h(c('reject'))}</button></div></article>`).join('')
          : `<p class="muted">${h(c('noReqs'))}</p>`;
      };
      box.onclick = async (e) => {
        const b = e.target.closest('[data-req]');
        if (!b) return;
        b.disabled = true;
        try {
          await api('/api/admin/accounts', 'POST', { action: b.dataset.act, id: b.dataset.req });
          await draw();
          // An approved owner's pending restaurants become active too (server side): refresh that list.
          window.RFMvp?.pendingRestaurants?.(document.getElementById('pendingRestaurants'));
        } catch (err) {
          b.disabled = false;
          if (typeof notify === 'function') notify(err.message);
        }
      };
      return draw();
    }
    if (v === 'flowers') {
      page(c('fl'), `<div class="adm-root adm-sub">${subHead(c('fl'), 'flower', 'pink')}<section class="panel adm-panel" id="admFlowers"><h2>${h(c('flSales'))}</h2><div data-fl><p class="muted">…</p></div></section><section class="panel adm-panel"><h2>${h(c('period'))}</h2><label class="adm-select"><select id="admPeriod"><option value="7">${h(c('p7'))}</option><option value="30" selected>${h(c('last30'))}</option><option value="365">${h(c('p365'))}</option><option value="all">${h(c('pall'))}</option></select></label><div data-rep><p class="muted">…</p></div></section></div>`);
      mark();
      const fl = document.querySelector('#admFlowers [data-fl]'),
        rep = document.querySelector('[data-rep]'),
        metric = (k, v) => `<div class="adm-metric"><small>${h(k)}</small><strong>${v}</strong></div>`;
      get('/api/flowers?view=admin').then((f) => {
        if (!live(seq) || !fl.isConnected) return;
        if (!f) return (fl.innerHTML = `<p class="notice">${h(c('fail'))}</p>`);
        const th = c('flTh');
        fl.innerHTML = `<div class="adm-metrics">${metric(c('sales'), money(f.totals.sales))}${metric(c('comm') + ' (3%)', money(f.totals.commission))}${metric(c('orders'), h(f.totals.count))}</div>${f.orders?.length ? `<div class="table-wrap"><table><thead><tr>${th.map((x) => `<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${f.orders.map((o) => `<tr><td>${h(o.title)} × ${h(o.quantity)}</td><td>${h(o.florist_name)}</td><td>${money(o.total)}</td><td>${money(o.commission)}</td><td>${h(o.status)}${o.courier_name ? ' · ' + h(o.courier_name) : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
      });
      const report = async () => {
        rep.innerHTML = '<p class="muted">…</p>';
        const d = await get('/api/admin?days=' + document.getElementById('admPeriod').value);
        if (!live(seq) || !rep.isConnected) return;
        if (!d) return (rep.innerHTML = `<p class="notice">${h(c('fail'))}</p>`);
        const t = d.totals,
          th = c('th'),
          fc = Number(d.flowers?.commission) || 0;
        rep.innerHTML = `<div class="adm-metrics">${metric(c('gross'), money(t.gross))}${metric(c('refunds'), money(t.refunds))}${metric(c('comm'), money(t.commission))}${metric(c('flComm') + ' (3%)', money(fc))}${metric(c('income'), money((Number(t.commission) || 0) + fc))}</div><p class="muted">${h(c('payNote'))}</p><h3>${h(c('byRest'))}</h3>${d.restaurants?.length ? `<div class="table-wrap"><table><thead><tr>${th.map((x) => `<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${d.restaurants.map((r) => `<tr><td>${h(r.name)}</td><td>${money(r.gross)}</td><td>${money(r.refunds)}</td><td>${money(r.commission)}</td><td>${money(r.gross - r.refunds - r.commission)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="muted">${h(c('noRest'))}</p>`}`;
      };
      document.getElementById('admPeriod').onchange = report;
      return report();
    }
    if (v === 'settings') {
      page(c('set'), `<div class="adm-root adm-sub">${subHead(c('set'), 'gear', 'cyan')}<nav class="adm-list">${linkRow('#/manage', 'store', 'violet', c('rest'))}${linkRow('#/users', 'users', 'cyan', c('users'))}${linkRow('#/account', 'user', 'violet', c('profile'))}<button type="button" class="adm-row" data-theme-toggle>${glow('moon', 'cyan')}<span>${h(c('theme'))}</span><span class="adm-arrow">${I('chev', 18)}</span></button></nav><div id="admPlatform"></div></div>`);
      mark();
      platform(seq);
      document.querySelector('[data-theme-toggle]').onclick = () => document.querySelector('#topbar .mvp-theme, #topbar [data-theme-toggle], #topbar .theme-toggle')?.click();
    }
  }

  // Sozlamalar: the DEMO restaurant on / off and "Tozalash" (app/api/admin/platform).
  async function platform(seq) {
    const box = document.getElementById('admPlatform');
    const d = await get('/api/admin/platform');
    if (!live(seq) || !box?.isConnected) return;
    if (!d) return (box.innerHTML = `<p class="notice">${h(c('fail'))}</p>`);
    const p = d.preview,
      rows = p ? [p.users, p.restaurants, p.bookings, p.upcoming, p.orders, p.paid] : [];
    const wipe = !d.main
      ? `<p class="muted">${h(c('wipeMain'))}</p>`
      : !p.users && !p.restaurants && !p.bookings && !p.orders
        ? `<p class="muted">${h(c('wipeNone'))}</p>`
        : `<p>${h(c('wipeNote'))}</p><dl class="adm-wipe">${rows.map((n, i) => `<div><dt>${h(c('wipeN')[i])}</dt><dd>${h(n)}</dd></div>`).join('')}</dl>${p.names.length ? `<p class="muted">${h(c('wipeList'))}: ${h(p.names.join(', '))}</p>` : ''}<form data-wipe><label>${h(c('wipeWord'))}<input name="word" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button type="submit" class="danger-button" disabled>${h(c('wipeGo'))}</button><p class="notice" role="alert" data-wipe-msg hidden></p></form>`;
    box.innerHTML = `<button type="button" class="adm-row adm-demo" role="switch" aria-checked="${d.demo}" data-demo-switch>${glow('store', 'violet')}<span>${h(c('demoT'))}<small>${h(c(d.demo ? 'demoOn' : 'demoOff'))}</small></span><i class="adm-switch" aria-hidden="true"></i></button><section class="panel adm-panel"><h2>${h(c('wipeT'))}</h2>${wipe}</section>`;
    box.querySelector('[data-demo-switch]').onclick = async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try {
        await api('/api/admin/platform', 'POST', { action: 'demo', on: !d.demo });
        await platform(seq);
      } catch (err) {
        b.disabled = false;
        if (typeof notify === 'function') notify(err.message);
      }
    };
    const f = box.querySelector('[data-wipe]');
    if (!f) return;
    const btn = f.querySelector('button'),
      msg = f.querySelector('[data-wipe-msg]');
    f.word.oninput = () => (btn.disabled = f.word.value.trim() !== 'TOZALASH');
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      btn.disabled = true;
      msg.hidden = true;
      try {
        await api('/api/admin/platform', 'POST', { action: 'reset', confirm: 'TOZALASH', users: p.users, restaurants: p.restaurants });
        if (typeof notify === 'function') notify(c('wipeDone'));
        await platform(seq);
      } catch (err) {
        msg.textContent = err.message;
        msg.hidden = false;
        btn.disabled = false;
      }
    };
  }

  async function render(seq) {
    const v = view();
    if (!v) return hub(seq);
    return sub(v, seq);
  }
  window.RFAdminHub = { render, COPY };
})();
