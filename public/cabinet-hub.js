/*
 * Restoranlar (#/manage) for the site administrator (SIMPLE_MVP_MODE) — the obsidian hub (public/admin-hub.css):
 *   #/manage                    hero "Restoranlar Dashboard" (total ring, active / pending / paid subscriptions,
 *                               quick filters) + a 2×2 grid of cards:
 *   #/manage?v=wizard[&new=1]   Restoran qo‘shish: the cabinet's own 4-step setup (info + owner, hall, menu,
 *                               payment — public/mvp.js restaurantWizard) on one screen
 *   #/manage?v=list[&f=…]       Restoranlar ro‘yxati: search, filter, edit (the same 4 steps), approve,
 *                               active / hidden, assign the owner by phone or Telegram ID — opened by the hero card
 *   #/manage?v=plans            Tariflar va obunalar: each restaurant's plan, status, expiry; change / confirm payment
 *   #/manage?v=insights&t=ai     AI Analitika (its own card)
 *   #/manage?v=insights&t=vision Smart Vision (its own card)
 * Every screen has "← Orqaga" back to the hub. The daily work of a restaurant (bookings, orders, till, staff,
 * birthday CRM) stays in the owner's cabinet; the old section screens (#/manage?v=dashboard … ) still open by link.
 *
 * The cabinet page is drawn by ui/restaurant.js manage() as before; this script hides what a screen does not
 * use and adds its own parts. It uses the existing APIs only (/api/manage: restaurant_status, restaurant_owner,
 * plan). Restaurant owners keep their pages as they are; the bottom bar is not touched.
 */
(() => {
  const COPY = {
    uz: {
      promoT: 'Promokodlar', promoS: 'Platforma hisobidan: byudjet, limit, statistika',
      back: 'Orqaga', eyebrow: 'RESTAURANTFOODS · ADMIN', hubT: 'Restoranlar', hubT2: 'Dashboard', sub: 'Restoranlar, obunalar va sozlash',
      purge: 'Butunlay o‘chirish', purgeNote: 'Restoran, uning menyusi, stollari, bronlari, buyurtmalari, sharhlari, xodimlari va rasmlari butunlay o‘chiriladi — tarix ham qolmaydi.', purgeDemo: (n) => `Barcha DEMO restoranlarni butunlay o‘chirish (${n})`, purgeDemoNote: 'Barcha test / DEMO restoranlar va ularning barcha ma’lumotlari butunlay o‘chiriladi.', purged: 'Butunlay o‘chirildi', total: 'Jami restoranlar', active: 'Faol', pending: 'Tasdiq kutmoqda', paid: 'Faol obunalar', all: 'Barchasi', fPending: 'Kutilmoqda', demo: 'DEMO', hidden: 'Yashirin', rejected: 'Rad etilgan',
      add: 'Restoran qo‘shish', addSub: '4 qadam: ma’lumot va egasi · zal · menyu · to‘lov', list: 'Restoranlar ro‘yxati', plans: 'Tariflar va obunalar', ins: 'AI Analitika & Smart Vision',
      paidN: 'Pullik', soon: 'Tez tugaydi', aiN: 'AI', camN: 'Kamera', topN: 'Reyting 4.5+',
      search: 'Nomi, manzil yoki egasi bo‘yicha qidirish', edit: 'Tahrirlash', approve: 'Tasdiqlash', reject: 'Rad etish', show: 'Faol qilish', hide: 'Yashirish', owner: 'Egasini biriktirish',
      ownerPh: 'Telefon (+998…) yoki Telegram ID', save: 'Saqlash', noOwner: 'Egasi biriktirilmagan', ownerT: 'Egasi', none: 'Restoran topilmadi.', saved: 'Saqlandi.',
      plan: 'Tarif', status: 'Holat', until: 'Muddati', days: 'kun qoldi', trial: 'Sinov', act: 'Faol', due: 'To‘lov kerak', months: 'Oylar', confirm: 'To‘lovni tasdiqlash', setPlan: 'Tarifni saqlash', perMonth: '/ oy',
      aiTab: 'AI Analitika', visTab: 'Smart Vision', rating: 'Reyting', reviews: 'sharh', report: 'AI hisobot', openVis: 'Smart Vision’ni ochish', on: 'yoqilgan', off: 'tarifda yo‘q',
      aiHint: 'AI haftalik hisobot restoran kabinetida tayyorlanadi (Business va Premium).', visHint: 'Kamera stollar bandligini avtomatik yangilaydi (Premium). Kamera kaliti Tariflar bo‘limida yaratiladi.',
      wizT: 'Restoran qo‘shish', wizEdit: 'Restoranni tahrirlash', sum: 'so‘m', fail: 'Yuklab bo‘lmadi', aiNone: 'Avval restoranni tanlang yoki saqlang.',
    },
    ru: {
      promoT: 'Промокоды', promoS: 'За счёт платформы: бюджет, лимиты, статистика',
      back: 'Назад', eyebrow: 'RESTAURANTFOODS · ADMIN', hubT: 'Рестораны', hubT2: 'панель', sub: 'Рестораны, подписки и настройка',
      purge: 'Удалить навсегда', purgeNote: 'Ресторан, его меню, столы, брони, заказы, отзывы, сотрудники и фото будут удалены полностью — без истории.', purgeDemo: (n) => `Удалить все DEMO-рестораны навсегда (${n})`, purgeDemoNote: 'Все тестовые / DEMO-рестораны и все их данные будут удалены навсегда.', purged: 'Удалено навсегда', total: 'Всего ресторанов', active: 'Активные', pending: 'Ждут подтверждения', paid: 'Активные подписки', all: 'Все', fPending: 'Ожидают', demo: 'DEMO', hidden: 'Скрыт', rejected: 'Отклонён',
      add: 'Добавить ресторан', addSub: '4 шага: данные и владелец · зал · меню · оплата', list: 'Список ресторанов', plans: 'Тарифы и подписки', ins: 'AI-аналитика и Smart Vision',
      paidN: 'Платные', soon: 'Скоро истекают', aiN: 'AI', camN: 'Камеры', topN: 'Рейтинг 4.5+',
      search: 'Поиск по названию, адресу или владельцу', edit: 'Изменить', approve: 'Подтвердить', reject: 'Отклонить', show: 'Активировать', hide: 'Скрыть', owner: 'Назначить владельца',
      ownerPh: 'Телефон (+998…) или Telegram ID', save: 'Сохранить', noOwner: 'Владелец не назначен', ownerT: 'Владелец', none: 'Рестораны не найдены.', saved: 'Сохранено.',
      plan: 'Тариф', status: 'Статус', until: 'Срок', days: 'дн. осталось', trial: 'Пробный', act: 'Активен', due: 'Нужна оплата', months: 'Месяцы', confirm: 'Подтвердить оплату', setPlan: 'Сохранить тариф', perMonth: '/ мес',
      aiTab: 'AI-аналитика', visTab: 'Smart Vision', rating: 'Рейтинг', reviews: 'отзывов', report: 'AI-отчёт', openVis: 'Открыть Smart Vision', on: 'включено', off: 'нет в тарифе',
      aiHint: 'Еженедельный AI-отчёт готовится в кабинете ресторана (Business и Premium).', visHint: 'Камера сама обновляет занятость столов (Premium). Ключ камеры создаётся в разделе тарифов.',
      wizT: 'Добавить ресторан', wizEdit: 'Изменить ресторан', sum: 'сум', fail: 'Не удалось загрузить', aiNone: 'Сначала выберите или сохраните ресторан.',
    },
    en: {
      promoT: 'Promo codes', promoS: 'Platform-funded: budget, limits, stats',
      back: 'Back', eyebrow: 'RESTAURANTFOODS · ADMIN', hubT: 'Restaurants', hubT2: 'dashboard', sub: 'Restaurants, subscriptions and setup',
      purge: 'Delete permanently', purgeNote: 'The restaurant, its menu, tables, bookings, orders, reviews, staff and photos are wiped for good — no history is kept.', purgeDemo: (n) => `Delete all DEMO restaurants permanently (${n})`, purgeDemoNote: 'Every test / DEMO restaurant and all of its data is deleted for good.', purged: 'Deleted permanently', total: 'Total restaurants', active: 'Active', pending: 'Awaiting approval', paid: 'Paid subscriptions', all: 'All', fPending: 'Pending', demo: 'DEMO', hidden: 'Hidden', rejected: 'Rejected',
      add: 'Add a restaurant', addSub: '4 steps: details & owner · hall · menu · payment', list: 'Restaurant list', plans: 'Plans & subscriptions', ins: 'AI Analytics & Smart Vision',
      paidN: 'Paid', soon: 'Expiring soon', aiN: 'AI', camN: 'Cameras', topN: 'Rating 4.5+',
      search: 'Search by name, address or owner', edit: 'Edit', approve: 'Approve', reject: 'Reject', show: 'Make active', hide: 'Hide', owner: 'Assign owner',
      ownerPh: 'Phone (+998…) or Telegram ID', save: 'Save', noOwner: 'No owner assigned', ownerT: 'Owner', none: 'No restaurants found.', saved: 'Saved.',
      plan: 'Plan', status: 'Status', until: 'Until', days: 'days left', trial: 'Trial', act: 'Active', due: 'Payment due', months: 'Months', confirm: 'Confirm payment', setPlan: 'Save plan', perMonth: '/ mo',
      aiTab: 'AI Analytics', visTab: 'Smart Vision', rating: 'Rating', reviews: 'reviews', report: 'AI report', openVis: 'Open Smart Vision', on: 'on', off: 'not in plan',
      aiHint: 'The weekly AI report is made in the restaurant cabinet (Business and Premium).', visHint: 'The camera updates table occupancy by itself (Premium). The camera key is created in the plans section.',
      wizT: 'Add a restaurant', wizEdit: 'Edit restaurant', sum: 'UZS', fail: 'Could not load', aiNone: 'Choose or save a restaurant first.',
    },
  };
  const OWN_COPY = {
    uz: { promo: 'Sokin soatlar', promoSub: 'Bo‘sh soatlarga o‘z chegirmangiz', decor: 'Dekoratsiya', decorSub: 'Tug‘ilgan kun, romantik, oilaviy, VIP', staff: 'Xodimlar', staffSub: 'Hostes, ofitsiant, oshpaz, menejer', pos: 'Kassa', posSub: 'To‘lovlar va kunlik savdo', bday: 'Tug‘ilgan kun CRM', bdaySub: 'Avto tabrik va sovg‘a', plans: 'Tariflar', plansSub: 'Obuna va to‘lov', qrT: 'QR skaner', qrHint: 'Mehmonning bron chiptasidagi QR kodni kameraga tuting yoki kodni kiriting.', qrOpen: 'Kamerani ochish', back: 'Orqaga', lockedHint: 'Bu bo‘lim tarifingizda yoqilmagan yoki restoran hali saqlanmagan.', orders: 'Zakazlar', active: 'Jami faol zakazlar', bk: 'Bronlar', od: 'Buyurtmalar', noBk: 'Hali bronlar yo‘q', noOd: 'Hali buyurtmalar yo‘q', faol: 'faol', wait: 'tasdiq kutmoqda', cab: 'Restoran kabineti', hall: 'Zal xaritasi', menu: 'Menyu', set: 'Sozlamalar', qr: 'QR skaner', qrSub: 'Mehmon chiptasini tekshirish', hallSub: 'Qavatlar va stollar', menuSub: 'Taomlar va 3D', setSub: 'Ish vaqti, to‘lov, ko‘rinish', st: { active: 'Faol', pending: 'Tasdiq kutmoqda', paused: 'Yashirin', rejected: 'Rad etilgan' }, wiz: 'Restoranni sozlash', none: 'Avval restoraningizni qo‘shing.' },
    ru: { promo: 'Тихие часы', promoSub: 'Ваша скидка в спокойные часы', decor: 'Декор', decorSub: 'День рождения, романтика, семья, VIP', staff: 'Сотрудники', staffSub: 'Хостес, официант, повар, менеджер', pos: 'Касса', posSub: 'Оплаты и продажи за день', bday: 'CRM дней рождения', bdaySub: 'Авто-поздравление и подарок', plans: 'Тарифы', plansSub: 'Подписка и оплата', qrT: 'QR-сканер', qrHint: 'Наведите камеру на QR-код билета гостя или введите код.', qrOpen: 'Открыть камеру', back: 'Назад', lockedHint: 'Раздел не включён в тариф или ресторан ещё не сохранён.', orders: 'Заказы', active: 'Активные заказы', bk: 'Брони', od: 'Доставки', noBk: 'Броней пока нет', noOd: 'Заказов пока нет', faol: 'активных', wait: 'ждут подтверждения', cab: 'Кабинет ресторана', hall: 'Схема зала', menu: 'Меню', set: 'Настройки', qr: 'QR-сканер', qrSub: 'Проверить билет гостя', hallSub: 'Этажи и столы', menuSub: 'Блюда и 3D', setSub: 'Часы, оплата, вид', st: { active: 'Активен', pending: 'Ждёт подтверждения', paused: 'Скрыт', rejected: 'Отклонён' }, wiz: 'Настройка ресторана', none: 'Сначала добавьте ресторан.' },
    en: { promo: 'Quiet hours', promoSub: 'Your own discount for slow hours', decor: 'Decor', decorSub: 'Birthday, romantic, family, VIP', staff: 'Staff', staffSub: 'Host, waiter, chef, manager', pos: 'Till', posSub: 'Payments and daily sales', bday: 'Birthday CRM', bdaySub: 'Auto greeting and gift', plans: 'Plans', plansSub: 'Subscription and billing', qrT: 'QR scanner', qrHint: 'Point the camera at the guest’s booking pass or type the code.', qrOpen: 'Open camera', back: 'Back', lockedHint: 'This section is not in your plan or the restaurant is not saved yet.', orders: 'Orders', active: 'Active orders', bk: 'Bookings', od: 'Deliveries', noBk: 'No bookings yet', noOd: 'No orders yet', faol: 'active', wait: 'awaiting', cab: 'Restaurant cabinet', hall: 'Hall map', menu: 'Menu', set: 'Settings', qr: 'QR scanner', qrSub: 'Check a guest ticket', hallSub: 'Floors and tables', menuSub: 'Dishes and 3D', setSub: 'Hours, payment, look', st: { active: 'Active', pending: 'Awaiting approval', paused: 'Hidden', rejected: 'Rejected' }, wiz: 'Restaurant setup', none: 'Add your restaurant first.' },
  };
  const lang = () => (typeof RF_I18N !== 'undefined' ? RF_I18N.lang : document.documentElement.lang || 'uz').slice(0, 2);
  const o = (k) => (OWN_COPY[lang()] || OWN_COPY.uz)[k];
  const c = (k) => (COPY[lang()] || COPY.uz)[k] ?? COPY.uz[k];
  const tr = (s) => (typeof t === 'function' ? t(s) : s);
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ' + c('sum');
  const toast = (m) => (typeof notify === 'function' ? notify(m) : alert(m));

  // Lucide icons (stroke 2).
  const P = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    bookings: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18M9 16l2 2 4-4"/>',
    orders: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v-11"/>',
    hall: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15M9 3.236v15"/>',
    menu: '<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"/><path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7M2.1 21.8l6.4-6.3M19 5l-7 7"/>',
    staff: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    bday: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1M2 21h20M7 8v3M12 8v3M17 8v3M7 4h.01M12 4h.01M17 4h.01"/>',
    ai: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>',
    vision: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    plans: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6M2 9h20"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
    add: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>',
    list: '<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>',
    clip: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"/>',
    pos: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8M16 14v4M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  };
  const I = (n, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  const glow = (n, tone = 'violet') => `<span class="adm-ico ${tone}">${I(n)}</span>`;
  const arrow = () => `<span class="adm-arrow">${I('chev', 18)}</span>`;
  const TONE = { dashboard: 'violet', bookings: 'cyan', orders: 'violet', hall: 'cyan', menu: 'violet', staff: 'cyan', bday: 'pink', ai: 'violet', vision: 'cyan', plans: 'cyan', settings: 'violet' };
  const tabLabel = (id) => {
    const tab = (typeof CABINET_TABS !== 'undefined' ? CABINET_TABS : []).find(([x]) => x === id);
    return tab ? tr(tab[1]).replace(/^[^\p{L}\p{N}]+/u, '').trim() : id;
  };

  // The old single-section screens (still reachable by link, e.g. the AI report from AI Analitika).
  const PARTS = {
    dashboard: ['.cabinet-page > [data-section="dashboard"]'],
    bookings: ['.cabinet-page > [data-section="bookings"]'],
    orders: ['.cabinet-page > [data-section="orders"]'],
    hall: ['[data-section="hall"]'],
    menu: ['[data-section="menu"]'],
    settings: ['[data-section="settings"]'],
    staff: ['#growthStaff'],
    bday: ['#growthBday'],
    ai: ['#growthReport'],
    wizard: ['.cabinet-page > .wz'],
    plans: ['#planPanel'],
  };
  const OWN = ['list', 'plans', 'insights'];
  const active = () => typeof state !== 'undefined' && state.user?.role === 'admin' && !!globalThis.SIMPLE_MVP_MODE && /^#\/manage\b/.test(location.hash);
  const param = (k) => new URLSearchParams(location.hash.split('?')[1] || '').get(k) || '';
  const viewOf = () => {
    const v = param('v');
    // Staff management lives only in the owner's Restoranim → Xodimlar screen.
    if (v === 'staff') return '';
    return PARTS[v] || OWN.includes(v) ? v : '';
  };
  const isDemo = (r) => !!r.is_demo || String(r.id).startsWith('rf-demo-');
  const statusText = (s) => ({ active: c('active'), pending: c('fPending'), paused: c('hidden'), rejected: c('rejected') })[s] || s;
  const planText = (p) => ({ trial: c('trial'), active: c('act'), payment_required: c('due') })[p?.status] || '—';
  // Opens the 4-step setup for a restaurant ('' = a new one): the cabinet draws the chosen restaurant.
  const openWizard = (id) => {
    state.managedRestaurant = id;
    location.hash = '#/manage?v=wizard' + (id ? '&r=' + encodeURIComponent(id) : '&new=1');
  };

  let data = null;
  const load = async (fresh) => {
    if (!data || fresh) data = await api('/api/manage').catch(() => null);
    return data;
  };
  const head = (title, icon, tone, backTo = '#/manage') =>
    `<div class="adm-subhead"><a class="adm-back" href="${backTo}">${h(c('back'))}</a></div><h1 class="adm-title">${glow(icon, tone)}<span>${h(title)}</span></h1>`;
  const counts = (list) => {
    const n = (f) => list.filter(f).length;
    return {
      total: list.length,
      active: n((r) => r.status === 'active'),
      pending: n((r) => r.status === 'pending'),
      paid: n((r) => r.plan_state?.status === 'active'),
      soon: n((r) => ['active', 'trial'].includes(r.plan_state?.status) && r.plan_state.daysLeft <= 7),
      ai: n((r) => r.plan_state?.features?.aiReports),
      cam: n((r) => r.plan_state?.features?.visionTables),
      top: n((r) => Number(r.rating) >= 4.5),
    };
  };
  const ring = (frac) => {
    const R = 54,
      len = 2 * Math.PI * R,
      f = Math.max(0.04, Math.min(1, frac || 0));
    return `<svg class="adm-ring-svg" viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id="cabRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--rf-acc)"/><stop offset="1" style="stop-color:var(--rf-acc-hover)"/></linearGradient></defs><circle cx="64" cy="64" r="${R}" class="adm-ring-track"/><circle cx="64" cy="64" r="${R}" class="adm-ring-bar" style="stroke:url(#cabRing)" stroke-dasharray="${(len * f).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 64 64)"/></svg>`;
  };

  // ---------- The hub ----------
  async function hub(box) {
    const draw = (k) => {
      const v = (x) => (k ? String(x) : '…');
      box.innerHTML = `<header class="adm-head"><div><p class="adm-eyebrow">${h(c('eyebrow'))}</p><h1><span>${h(c('hubT'))}</span></h1><p class="adm-sub">${h(c('sub'))}</p></div></header>
<section class="adm-hero" data-go="#/manage?v=list" role="link" tabindex="0" aria-label="${h(c('list'))}"><div class="adm-hero-top"><span class="adm-hero-t">${glow('store', 'violet')}<b>${h(c('hubT'))} ${h(c('hubT2'))}</b></span>${arrow()}</div>
<div class="adm-hero-body"><div class="adm-kpi" data-k="bk"><small>${h(c('active'))}</small><strong>${v(k?.active)}</strong></div><div class="adm-ring">${ring(k && k.total ? k.active / k.total : 0)}<div class="adm-ring-in"><small>${h(c('total'))}</small><strong class="cab-total">${v(k?.total)}</strong></div></div><div class="adm-kpi" data-k="dlv"><small>${h(c('pending'))}</small><strong>${v(k?.pending)}</strong></div></div>
<p class="adm-hero-sub"><span>${h(c('paid'))}: <b>${v(k?.paid)}</b></span></p>
<div class="mvp-stats-periods adm-periods" role="group" aria-label="${h(c('list'))}">${[['', c('all')], ['active', c('active')], ['pending', c('fPending')], ['demo', c('demo')]].map(([f, l]) => `<button type="button" data-filter="${f}">${h(l)}</button>`).join('')}</div></section>
<div class="adm-grid">
<a class="adm-card" href="#/manage?v=wizard&new=1" data-new><div class="adm-card-top">${glow('add', 'violet')}${arrow()}</div><h2>${h(c('add'))}</h2><p class="cab-card-sub">${h(c('addSub'))}</p></a>
<a class="adm-card" href="#/manage?v=insights&t=ai"><div class="adm-card-top">${glow('ai', 'cyan')}${arrow()}</div><h2>${h(c('aiTab'))}</h2><ul class="adm-lines adm-counts"><li><span>${h(c('aiN'))}</span><b>${v(k?.ai)}</b></li><li><span>${h(c('topN'))}</span><b>${v(k?.top)}</b></li></ul></a>
<a class="adm-card" href="#/manage?v=plans"><div class="adm-card-top">${glow('plans', 'pink')}${arrow()}</div><h2>${h(c('plans'))}</h2><ul class="adm-lines adm-counts"><li><span>${h(c('paidN'))}</span><b>${v(k?.paid)}</b></li><li><span>${h(c('soon'))}</span><b>${v(k?.soon)}</b></li></ul></a>
<a class="adm-card" href="#/aksiya?scope=platform"><div class="adm-card-top"><span class="adm-ico amber">${window.RFPromo?.ICO || ''}</span>${arrow()}</div><h2>${h(c('promoT'))}</h2><p class="cab-card-sub">${h(c('promoS'))}</p></a>
<a class="adm-card" href="#/manage?v=insights&t=vision"><div class="adm-card-top">${glow('vision', 'violet')}${arrow()}</div><h2>${h(c('visTab'))}</h2><ul class="adm-lines adm-counts"><li><span>${h(c('camN'))}</span><b>${v(k?.cam)}</b></li></ul></a>
</div>`;
    };
    draw(null);
    box.onclick = (e) => {
      const f = e.target.closest('[data-filter]');
      if (f) {
        e.preventDefault();
        location.hash = '#/manage?v=list' + (f.dataset.filter ? '&f=' + f.dataset.filter : '');
        return;
      }
      if (e.target.closest('[data-new]')) {
        e.preventDefault();
        return openWizard('');
      }
      if (e.target.closest('.adm-hero')) location.hash = '#/manage?v=list';
    };
    box.onkeydown = (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.adm-hero')) {
        e.preventDefault();
        location.hash = '#/manage?v=list';
      }
    };
    const d = await load(true);
    if (box.isConnected) draw(counts(d?.restaurants || []));
  }

  // ---------- Restoranlar ro‘yxati ----------
  async function list(box) {
    let filter = param('f'),
      q = '';
    box.innerHTML = `${head(c('list'), 'list', 'cyan')}<input type="search" class="cab-search" placeholder="${h(c('search'))}" aria-label="${h(c('search'))}"><div class="mvp-stats-periods adm-periods cab-filters" role="group">${[['', c('all')], ['active', c('active')], ['pending', c('fPending')], ['paused', c('hidden')], ['demo', c('demo')]].map(([f, l]) => `<button type="button" data-filter="${f}" aria-pressed="${f === filter}">${h(l)}</button>`).join('')}</div><div class="cab-list" data-list><p class="muted">…</p></div>`;
    const out = box.querySelector('[data-list]');
    const draw = () => {
      const all = data?.restaurants || [];
      const s = q.toLowerCase();
      const rows = all.filter((r) => (!filter || (filter === 'demo' ? isDemo(r) : r.status === filter)) && (!s || [r.name, r.address, r.owner_name, r.owner_phone].join(' ').toLowerCase().includes(s)));
      const demos = all.filter(isDemo);
      // Admin: the demo filter offers wiping every test / DEMO venue in one go (app/restaurant-purge.ts).
      const bulk = filter === 'demo' && demos.length && typeof deleteRestaurantDialog === 'function' ? `<div class="cab-purge-all"><button type="button" class="danger-button" data-purge-demo>${h(c('purgeDemo')(demos.length))}</button></div>` : '';
      out.innerHTML = bulk + (rows.length
        ? rows
            .map(
              (r) => `<article class="cab-item" data-rid="${h(r.id)}"><div class="cab-item-top"><div><b>${h(r.name)}</b>${isDemo(r) ? ' <span class="sh-demo">DEMO</span>' : ''}<small>${h([r.address, r.cuisine].filter(Boolean).join(' · '))}</small><small>${r.owner_id ? `${h(c('ownerT'))}: ${h(r.owner_name || '—')}${r.owner_phone ? ' · ' + h(r.owner_phone) : ''}` : h(c('noOwner'))}</small></div><span class="cab-st st-${h(r.status)}">${h(statusText(r.status))}</span></div>
<div class="row-actions"><button type="button" class="quiet" data-act="edit">${h(c('edit'))}</button>${r.status === 'pending' ? `<button type="button" class="primary" data-act="active">${h(c('approve'))}</button><button type="button" class="quiet" data-act="rejected">${h(c('reject'))}</button>` : r.status === 'active' ? `<button type="button" class="quiet" data-act="paused">${h(c('hide'))}</button>` : `<button type="button" class="quiet" data-act="active">${h(c('show'))}</button>`}<button type="button" class="quiet" data-act="owner">${h(c('owner'))}</button><button type="button" class="danger-button cab-purge" data-act="purge">${h(c('purge'))}</button></div>
<form class="cab-owner form" data-owner hidden><label>${h(c('ownerPh'))}<input name="contact" type="tel"></label><label>Telegram ID<input name="tgId" inputmode="numeric" maxlength="15" autocomplete="off" placeholder="123456789"></label><button class="primary">${h(c('save'))}</button></form></article>`,
            )
            .join('')
        : `<p class="muted">${h(c('none'))}</p>`);
    };
    await load(true);
    if (!box.isConnected) return;
    if (!data) return (out.innerHTML = `<p class="notice">${h(c('fail'))}</p>`);
    draw();
    box.querySelector('.cab-search').oninput = (e) => {
      q = e.target.value;
      draw();
    };
    box.querySelector('.cab-filters').onclick = (e) => {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      filter = b.dataset.filter;
      box.querySelectorAll('.cab-filters [data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    };
    const purged = async (res) => {
      await load(true);
      draw();
      toast(c('purged') + (res?.count != null ? ` (${res.count})` : ''));
    };
    out.onclick = async (e) => {
      if (e.target.closest('[data-purge-demo]'))
        return deleteRestaurantDialog({ id: '', name: 'DEMO' }, () => purged(), { action: 'restaurant_purge_demo', title: c('purge'), note: c('purgeDemoNote'), word: 'DEMO' });
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const item = b.closest('[data-rid]'),
        id = item.dataset.rid,
        act = b.dataset.act;
      if (act === 'purge') {
        const r = (data?.restaurants || []).find((x) => x.id === id);
        if (r && typeof deleteRestaurantDialog === 'function') deleteRestaurantDialog(r, () => purged(), { action: 'restaurant_purge', title: c('purge'), note: c('purgeNote') });
        return;
      }
      if (act === 'edit') return openWizard(id);
      if (act === 'owner') {
        const f = item.querySelector('[data-owner]');
        f.hidden = !f.hidden;
        if (!f.hidden) f.querySelector('input:not([type=hidden])')?.focus();
        return;
      }
      b.disabled = true;
      try {
        await api('/api/manage', 'POST', { action: 'restaurant_status', id, status: act });
        await load(true);
        draw();
        toast(c('saved'));
      } catch (err) {
        b.disabled = false;
        toast(err.message);
      }
    };
    out.onsubmit = async (e) => {
      const f = e.target.closest('[data-owner]');
      if (!f) return;
      e.preventDefault();
      const btn = f.querySelector('button');
      btn.disabled = true;
      try {
        const contact = f.elements.contact.value.trim() || f.elements.tgId.value.trim();
        if (!contact) {
          btn.disabled = false;
          return toast(c('ownerPh'));
        }
        await api('/api/manage', 'POST', { action: 'restaurant_owner', id: f.closest('[data-rid]').dataset.rid, contact });
        await load(true);
        draw();
        toast(c('saved'));
      } catch (err) {
        btn.disabled = false;
        toast(err.message);
      }
    };
  }

  // ---------- Tariflar va obunalar ----------
  async function plans(box) {
    box.innerHTML = `${head(c('plans'), 'plans', 'pink')}<div class="cab-list" data-list><p class="muted">…</p></div>`;
    const out = box.querySelector('[data-list]');
    const draw = () => {
      const all = data?.restaurants || [],
        ids = Object.keys(data?.plans || {});
      const until = (p) => (p?.status === 'trial' ? p.trialEndsAt : p?.status === 'active' ? p.paidUntil : null);
      out.innerHTML = all.length
        ? all
            .map((r) => {
              const p = r.plan_state,
                u = until(p);
              return `<article class="cab-item" data-rid="${h(r.id)}"><div class="cab-item-top"><div><b>${h(r.name)}</b><small>${h(c('until'))}: ${u ? h(new Date(u).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' })) + (p.daysLeft < 3650 ? ` · ${p.daysLeft} ${h(c('days'))}` : '') : '—'}</small></div><span class="cab-st pl-${h(p?.status || 'none')}">${h(planText(p))}</span></div>
<form class="cab-plan form" data-plan><label>${h(c('plan'))}<select name="plan">${ids.map((id) => `<option value="${id}" ${p?.plan === id ? 'selected' : ''}>${h(id[0].toUpperCase() + id.slice(1))} — ${money(data.plans[id].price)} ${h(c('perMonth'))}</option>`).join('')}</select></label><label>${h(c('months'))}<input name="months" type="number" min="1" max="24" value="1"></label><div class="row-actions"><button type="button" class="quiet" data-plan-save>${h(c('setPlan'))}</button><button type="button" class="primary" data-plan-paid>${h(c('confirm'))}</button></div></form></article>`;
            })
            .join('')
        : `<p class="muted">${h(c('none'))}</p>`;
    };
    await load(true);
    if (!box.isConnected) return;
    if (!data) return (out.innerHTML = `<p class="notice">${h(c('fail'))}</p>`);
    draw();
    out.onclick = async (e) => {
      const b = e.target.closest('[data-plan-save],[data-plan-paid]');
      if (!b) return;
      const f = b.closest('[data-plan]'),
        restaurantId = b.closest('[data-rid]').dataset.rid,
        body = { action: 'plan', restaurantId, plan: f.elements.plan.value };
      if (b.hasAttribute('data-plan-paid')) body.months = Number(f.elements.months.value) || 1;
      b.disabled = true;
      try {
        await api('/api/manage', 'POST', body);
        await load(true);
        draw();
        toast(c('saved'));
      } catch (err) {
        b.disabled = false;
        toast(err.message);
      }
    };
  }

  // ---------- AI Analitika | Smart Vision ----------
  async function insights(box) {
    // AI Analitika and Smart Vision are separate cards on the hub: each opens its own screen (no inner tabs).
    let tab = param('t') === 'vision' ? 'vision' : 'ai';
    const one = !!param('t');
    box.innerHTML = `${one ? (tab === 'ai' ? head(c('aiTab'), 'ai', 'cyan') : head(c('visTab'), 'vision', 'violet')) : head(c('ins'), 'ai', 'cyan')}<div class="mvp-stats-periods adm-periods cab-tabs2" role="tablist"${one ? ' hidden' : ''}>${[['ai', c('aiTab')], ['vision', c('visTab')]].map(([k, l]) => `<button type="button" role="tab" data-tab2="${k}" aria-pressed="${k === tab}">${h(l)}</button>`).join('')}</div><div class="cab-list" data-list><p class="muted">…</p></div>`;
    const out = box.querySelector('[data-list]');
    const draw = () => {
      const all = data?.restaurants || [];
      const feat = (r, f) => !!r.plan_state?.features?.[f];
      out.innerHTML =
        tab === 'ai'
          ? `<p class="muted">${h(c('aiHint'))}</p>${all
              .slice()
              .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))
              .map((r) => `<article class="cab-item" data-rid="${h(r.id)}"><div class="cab-item-top"><div><b>${h(r.name)}</b><small>${h(c('rating'))}: ${r.rating ? Number(r.rating).toFixed(1) : '—'} · ${Number(r.review_count) || 0} ${h(c('reviews'))} · AI: ${h(feat(r, 'aiReports') ? c('on') : c('off'))}</small></div></div><div class="row-actions"><button type="button" class="quiet" data-ai>${h(c('report'))}</button></div></article>`)
              .join('')}`
          : `<p class="muted">${h(c('visHint'))}</p>${all.map((r) => `<article class="cab-item" data-rid="${h(r.id)}"><div class="cab-item-top"><div><b>${h(r.name)}</b><small>Smart Vision: ${h(feat(r, 'visionTables') ? c('on') : c('off'))}</small></div></div><div class="row-actions"><button type="button" class="quiet" data-vis>${h(c('openVis'))}</button></div></article>`).join('')}`;
    };
    await load(true);
    if (!box.isConnected) return;
    if (!data) return (out.innerHTML = `<p class="notice">${h(c('fail'))}</p>`);
    draw();
    box.querySelector('.cab-tabs2').onclick = (e) => {
      const b = e.target.closest('[data-tab2]');
      if (!b) return;
      tab = b.dataset.tab2;
      box.querySelectorAll('[data-tab2]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    };
    out.onclick = (e) => {
      const item = e.target.closest('[data-rid]');
      if (!item) return;
      if (e.target.closest('[data-ai]')) {
        state.managedRestaurant = item.dataset.rid;
        location.hash = '#/manage?v=ai';
      } else if (e.target.closest('[data-vis]')) {
        state.managedRestaurant = item.dataset.rid;
        location.hash = '#/camera';
      }
    };
  }

  // ---------- The section screens (the cabinet's own content) ----------
  function filter(page, v) {
    page.querySelectorAll('.cab-off').forEach((el) => el.classList.remove('cab-off'));
    const targets = new Set();
    for (const sel of PARTS[v]) document.querySelectorAll(sel).forEach((el) => page.contains(el) && targets.add(v === 'wizard' ? el : el.closest('.wz-step') || el));
    const keep = new Set([page]);
    targets.forEach((el) => {
      for (let a = el.parentElement; a && a !== page; a = a.parentElement) keep.add(a);
    });
    keep.forEach((a) =>
      [...a.children].forEach((ch) => {
        if (targets.has(ch) || keep.has(ch) || ch.classList.contains('cab-head') || ch.classList.contains('wz-top')) return;
        ch.classList.add('cab-off');
      }),
    );
    const none = page.querySelector('.cab-none');
    if (none) none.hidden = [...targets].some((el) => !el.closest('[hidden]'));
  }

  /*
   * Restaurant owners (and managers): #/zakazlar and #/manage (Restoranim) as hubs too.
   *   #/zakazlar               hero "Zakazlar" (active total ring, bookings, orders) + Bronlar | Buyurtmalar cards
   *   #/zakazlar?v=bookings|orders   that list only, with all its cards and actions
   *   #/manage                 hero "Restoran kabineti" (name, setup progress, status) + Zal xaritasi | Menyu |
   *                            Sozlamalar | QR skaner
   *   #/manage?v=wizard|hall|menu|settings   the 4-step setup, or one of its steps
   * The page is still drawn by manage(); the cards only show its own parts (the QR card opens the scanner).
   */
  const ownerMode = () => {
    if (typeof state === 'undefined' || !globalThis.SIMPLE_MVP_MODE || typeof isOwnerUser !== 'function' || !isOwnerUser()) return '';
    return /^#\/zakazlar\b/.test(location.hash) ? 'orders' : /^#\/manage\b/.test(location.hash) ? 'rest' : '';
  };
  const live = (x) => ['pending', 'confirmed'].includes(x.status);
  function ownerHub(page, box, mode) {
    const d = data;
    const r = (d?.restaurants || []).find((x) => x.id === state.managedRestaurant) || d?.restaurants?.[0];
    const badge = r ? `<span class="st-rest">${h(r.name)}</span>` : '';
    if (mode === 'orders') {
      const bk = (d?.bookings || []).filter(live),
        od = (d?.orders || []).filter(live),
        wait = (list) => list.filter((x) => x.status === 'pending').length;
      const sub = (list, none) => (list.length ? `${list.length} ${h(o('faol'))}${wait(list) ? ` · ${wait(list)} ${h(o('wait'))}` : ''}` : h(none));
      const total = bk.length + od.length;
      box.innerHTML = `<header class="adm-head"><div><p class="adm-eyebrow">RESTAURANTFOODS</p><h1><span>${h(o('orders'))}</span></h1></div></header>
<section class="adm-hero own-hero"><div class="adm-hero-top"><span class="adm-hero-t">${glow('clip', 'violet')}<b>${h(o('orders'))}</b>${badge}</span></div>
<div class="adm-hero-body"><div class="adm-kpi" data-k="dlv"><small>${h(o('bk'))}</small><strong>${d ? bk.length : '…'}</strong></div><div class="adm-ring">${ring(total ? Math.min(1, 0.25 + total / 20) : 0)}<div class="adm-ring-in"><small>${h(o('active'))}</small><strong>${d ? total : '…'}</strong></div></div><div class="adm-kpi" data-k="bk"><small>${h(o('od'))}</small><strong>${d ? od.length : '…'}</strong></div></div></section>
<div class="adm-grid own-grid"><a class="adm-card" href="#/zakazlar?v=bookings"><div class="adm-card-top">${glow('bookings', 'cyan')}${arrow()}</div><h2>${h(o('bk'))}</h2><p class="cab-card-sub">${d ? sub(bk, o('noBk')) : '…'}</p></a><a class="adm-card" href="#/zakazlar?v=orders"><div class="adm-card-top">${glow('orders', 'violet')}${arrow()}</div><h2>${h(o('od'))}</h2><p class="cab-card-sub">${d ? sub(od, o('noOd')) : '…'}</p></a></div>`;
      // "+ Offline zakaz" and the open tables (public/walkin.js) — above the Bronlar | Buyurtmalar cards.
      if (r && window.RFWalkin) {
        const slot = document.createElement('div');
        box.querySelector('.own-grid')?.before(slot);
        window.RFWalkin.mount(slot, r.id, 'owner');
      }
      return;
    }
    // Restoranim: the setup progress is read from the setup steps on the page (public/mvp.js restaurantWizard).
    const prog = page.querySelector('.wz [data-wz-progress]')?.textContent || '';
    const bar = page.querySelector('.wz [data-wz-bar]')?.style.width || '0%';
    box.innerHTML = `<header class="adm-head"><div><p class="adm-eyebrow">RESTAURANTFOODS</p><h1><span>${h(o('cab'))}</span></h1></div></header>
<section class="adm-hero own-hero own-rest" role="link" tabindex="0"><div class="adm-hero-top"><span class="adm-hero-t">${glow('store', 'violet')}<b>${h(r ? r.name : o('cab'))}</b></span>${arrow()}</div>
${r ? `<div class="own-status"><span class="cab-st st-${h(r.status)}">${h(o('st')[r.status] || r.status)}</span></div>` : `<p class="st-hint">${h(o('none'))}</p>`}
<p class="own-prog-t"><span>${h(o('wiz'))}</span><b data-own-prog>${h(prog)}</b></p><div class="own-bar"><i data-own-bar style="width:${h(bar)}"></i></div></section>
<div class="adm-grid own-grid"><a class="adm-card" href="#/sotuv"><div class="adm-card-top"><span class="adm-ico violet">${window.RFSales?.ICO || ''}</span>${arrow()}</div><h2>${h(window.RFSales?.title() || '')}</h2><p class="cab-card-sub">${h(window.RFSales?.sub() || '')}</p></a><a class="adm-card" href="#/stoplist"><div class="adm-card-top"><span class="adm-ico rose"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg></span>${arrow()}</div><h2>Stop-list</h2><p class="cab-card-sub">${h(sc('menuSub'))}</p></a><a class="adm-card" href="#/sokin"><div class="adm-card-top"><span class="adm-ico amber">${window.RFPromo?.MOON || ''}</span>${arrow()}</div><h2>${h(o('promo'))}</h2><p class="cab-card-sub">${h(o('promoSub'))}</p></a><a class="adm-card" href="#/dekor-manage"><div class="adm-card-top"><span class="adm-ico pink">${window.RFDecor?.SPARK || ''}</span>${arrow()}</div><h2>${h(o('decor'))}</h2><p class="cab-card-sub">${h(o('decorSub'))}</p></a><a class="adm-card" href="#/xizmat-3d"><div class="adm-card-top"><span class="adm-ico violet"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></svg></span>${arrow()}</div><h2>${h(({ ru: '3D-зал и 360°', en: '3D hall & 360°' })[(typeof RF_I18N !== 'undefined' && RF_I18N.lang) || 'uz'] || '3D zal va 360°')}</h2><p class="cab-card-sub">${h(({ ru: 'Цена сразу и заявка в 1 касание', en: 'Instant price, 1-tap request' })[(typeof RF_I18N !== 'undefined' && RF_I18N.lang) || 'uz'] || 'Narxni hisoblang va ariza yuboring')}</p></a><a class="adm-card" href="#/manage?v=staff"><div class="adm-card-top">${glow('staff', 'cyan')}${arrow()}</div><h2>${h(o('staff'))}</h2><p class="cab-card-sub">${h(o('staffSub'))}</p></a><a class="adm-card" href="#/manage?v=bday"><div class="adm-card-top">${glow('bday', 'pink')}${arrow()}</div><h2>${h(o('bday'))}</h2><p class="cab-card-sub">${h(o('bdaySub'))}</p></a>${window.RF_FREE_ONBOARDING ? '' : `<a class="adm-card" href="#/manage?v=plans"><div class="adm-card-top">${glow('plans', 'amber')}${arrow()}</div><h2>${h(o('plans'))}</h2><p class="cab-card-sub">${h(o('plansSub'))}</p></a>`}</div>${r && window.RFDaily ? '<div data-daily-report></div><div data-walkin-set></div>' : ''}`;
    // "Kunlik Telegram hisoboti (23:30)": the switch and the test button (public/daily-report.js).
    if (r) window.RFDaily?.mount(box.querySelector('[data-daily-report]'), r.id);
    // "+ Offline zakaz" on / off (public/walkin.js).
    if (r) window.RFWalkin?.setting(box.querySelector('[data-walkin-set]'), r.id);
    // "Restoranni o‘chirish" — its own section at the very bottom of the hub (no longer inside step 1), only for a
    // saved restaurant whose required setup steps (1–3) are done; deleteRestaurantDialog (ui/restaurant.js) asks
    // to type the name and the server refuses while live bookings exist.
    if (r && typeof deleteRestaurantDialog === 'function') {
      const tr = (x) => (typeof t === 'function' ? t(x) : x);
      box.insertAdjacentHTML('beforeend', `<section class="danger-zone own-danger" data-own-danger hidden><div><h4>${h(tr('Restoranni o‘chirish'))}</h4><p class="muted">${h(tr('Restoran katalogdan va kabinetdan olib tashlanadi. O‘tgan bronlar va to‘lovlar tarixi saqlanadi. Faol bronlar bo‘lsa, avval ularni yakunlang.'))}</p></div><button type="button" class="danger-button" data-own-delete><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>${h(tr('Restoranni o‘chirish'))}</button></section>`);
      box.querySelector('[data-own-delete]').onclick = () =>
        deleteRestaurantDialog(r, () => {
          state.managedRestaurant = null;
          state.catalogAt = 0;
          render();
        });
      ownDanger(page);
    }
  }
  /** The delete section shows once the setup steps (public/mvp.js data-wz-core) say 1–3 are done. */
  function ownDanger(page) {
    const z = page.querySelector('[data-own-danger]');
    if (z) z.hidden = page.querySelector('.wz')?.dataset.wzCore !== '1';
  }
  function applyOwner(mode) {
    const page = document.querySelector('#content .cabinet-page');
    if (!page) return;
    const v = param('v');
    const views = mode === 'orders' ? ['bookings', 'orders'] : ['wizard', 'hall', 'menu', 'settings', 'staff', 'bday', 'plans'];
    const view = views.includes(v) ? v : '';
    const key = mode + ':' + (view || 'hub');
    if (page.dataset.cab === key) {
      if (view) filter(page, view);
      else {
        // The setup steps arrive after the page: keep the hero's progress in step.
        const t = page.querySelector('.wz [data-wz-progress]')?.textContent,
          w = page.querySelector('.wz [data-wz-bar]')?.style.width;
        const pt = page.querySelector('[data-own-prog]'),
          pb = page.querySelector('[data-own-bar]');
        if (pt && t && pt.textContent !== t) pt.textContent = t;
        if (pb && w && pb.style.width !== w) pb.style.width = w;
        ownDanger(page);
      }
      return;
    }
    page.dataset.cab = key;
    page.classList.add('cab-hubbed', 'cab-owner');
    page.classList.toggle('cab-menu', !view);
    page.classList.toggle('cab-view', !!view);
    page.querySelectorAll(':scope > .cab-hub, :scope > .cab-head').forEach((el) => el.remove());
    const hubHref = mode === 'orders' ? '#/zakazlar' : '#/manage';
    if (!view) {
      page.insertAdjacentHTML('afterbegin', '<div class="adm-root cab-hub own-hub"></div>');
      const box = page.querySelector(':scope > .cab-hub');
      ownerHub(page, box, mode);
      load(true).then(() => box.isConnected && ownerHub(page, box, mode));
      box.onclick = (e) => {
        if (e.target.closest('[data-own-qr]')) {
          e.preventDefault();
          return window.RFCheckin?.open ? window.RFCheckin.open() : page.querySelector('#openCheckin')?.click();
        }
        if (mode === 'rest' && e.target.closest('.own-rest')) location.hash = '#/manage?v=wizard';
      };
      box.onkeydown = (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.own-rest')) {
          e.preventDefault();
          location.hash = '#/manage?v=wizard';
        }
      };
    } else {
      const meta = { bookings: [o('bk'), 'bookings', 'cyan'], orders: [o('od'), 'orders', 'violet'], wizard: [o('wiz'), 'store', 'violet'], hall: [o('hall'), 'hall', 'cyan'], menu: [o('menu'), 'menu', 'violet'], settings: [o('set'), 'settings', 'amber'], staff: [o('staff'), 'staff', 'cyan'], bday: [o('bday'), 'bday', 'pink'], plans: [o('plans'), 'plans', 'amber'] }[view];
      page.insertAdjacentHTML('afterbegin', `<div class="adm-root cab-head">${head(meta[0], meta[1], meta[2], hubHref)}<p class="muted cab-none" hidden>${h(['staff', 'bday', 'plans'].includes(view) ? o('lockedHint') : o('none'))}</p></div>`);
      // A setup step opens through its own (hidden) tab, so the step's own rules still apply.
      if (['hall', 'menu', 'settings'].includes(view))
        setTimeout(() => {
          page.querySelector(`.cabinet-tabs [data-tab="${view}"]`)?.click();
          // The tab also scrolls to its section; this screen starts at the top (with "← Orqaga").
          scrollTo({ top: 0, behavior: 'instant' });
        }, 60);
      filter(page, view);
    }
    scrollTo(0, 0);
    watch(page);
  }
  function watch(page) {
    if (observer && observer.page === page) return;
    observer?.disconnect();
    let queued = false;
    observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (!page.isConnected) return observer.disconnect();
        const om = ownerMode();
        if (om) return applyOwner(om);
        const view = viewOf();
        if (view && PARTS[view] && page.dataset.cab === view) filter(page, view);
      });
    });
    observer.page = page;
    observer.observe(page, { childList: true, subtree: true });
  }

  let observer = null;
  function apply() {
    const om = ownerMode();
    if (om) return applyOwner(om);
    if (!active()) return;
    const page = document.querySelector('#content .cabinet-page');
    if (!page) return;
    const v = viewOf();
    // The setup screen draws the restaurant it was opened for (state.managedRestaurant is read by manage()).
    if (v === 'wizard') {
      const want = param('new') ? '' : param('r');
      if ((state.managedRestaurant || '') !== want) {
        state.managedRestaurant = want;
        if (typeof render === 'function') return void render();
      }
    }
    const key = v || 'hub';
    if (page.dataset.cab === key) return v && PARTS[v] && filter(page, v);
    page.dataset.cab = key;
    page.classList.add('cab-hubbed');
    const own = !v || OWN.includes(v);
    page.classList.toggle('cab-menu', own);
    page.classList.toggle('cab-view', !own);
    page.querySelectorAll(':scope > .cab-hub, :scope > .cab-head').forEach((el) => el.remove());
    if (own) {
      page.insertAdjacentHTML('afterbegin', '<div class="adm-root cab-hub"></div>');
      const box = page.querySelector(':scope > .cab-hub');
      (v === 'list' ? list : v === 'plans' ? plans : v === 'insights' ? insights : hub)(box);
    } else {
      const title = v === 'wizard' ? (param('new') ? c('wizT') : c('wizEdit')) : tabLabel(v);
      const icon = v === 'wizard' ? (param('new') ? 'add' : 'settings') : v;
      const backTo = v === 'ai' ? '#/manage?v=insights&t=ai' : v === 'wizard' && !param('new') ? '#/manage?v=list' : '#/manage';
      page.insertAdjacentHTML('afterbegin', `<div class="adm-root cab-head">${head(title, icon, TONE[icon] || 'violet', backTo)}<p class="muted cab-none" hidden>${h(c('aiNone'))}</p></div>`);
      filter(page, v);
    }
    scrollTo(0, 0);
    if (!observer || observer.page !== page) {
      observer?.disconnect();
      let queued = false;
      observer = new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          if (!page.isConnected) return observer.disconnect();
          const view = viewOf();
          if (view && PARTS[view] && page.dataset.cab === view) filter(page, view);
        });
      });
      observer.page = page;
      observer.observe(page, { childList: true, subtree: true });
    }
  }
  const start = () => {
    const content = document.getElementById('content');
    if (!content) return;
    new MutationObserver(() => {
      const page = content.querySelector('.cabinet-page');
      if (page && !page.dataset.cab) apply();
    }).observe(content, { childList: true });
    apply();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();

  /*
   * Restaurant staff (public/growth.js staffPanel, GET /api/manage/growth?view=staff — the server cuts the data
   * to the role): the same hub look.
   *   hostess  #/zakazlar "Bronlar" — today's and the next 7 days' bookings, QR in the bar, "Yakunlandi"
   *   waiter   #/zakazlar "Zakazlar" — bookings + orders; #/stollar — the hall's tables, free / booked / now
   *   manager  #/zakazlar as the waiter plus money; #/manage "Boshqaruv" — Kassa, Zal xaritasi (tables),
   *            Menyu (stop-list), Tug'ilgan kun CRM. Tariffs, staff, deleting the restaurant stay with the owner.
   */
  const SC = {
    uz: { promo: 'Sokin soatlar', promoSub: 'Bo‘sh soatlarga o‘z chegirmangiz', decor: 'Dekoratsiya', decorSub: 'Tug‘ilgan kun, romantik, oilaviy, VIP', qrAll: 'Barchasini chop etish', bk: 'Bronlar', zk: 'Zakazlar', tables: 'Stollar', hall: 'Zal xaritasi', manage: 'Boshqaruv', pos: 'Kassa', posSub: 'To‘lovlar va kunlik savdo', menu: 'Menyu', menuSub: 'Stop-list: sotuvda / tugadi', bday: 'Tug‘ilgan kun CRM', bdaySub: 'Avto tabrik va sovg‘a', hallSub: 'Stollar holati', role: { hostess: 'Hostess', waiter: 'Ofitsiant', manager: 'Menejer' }, free: 'Bo‘sh', booked: 'Bron', now: 'Band', at: 'soat', none: 'Stollar hali kiritilmagan.', onSale: 'Sotuvda', out: 'Tugadi', noMenu: 'Menyu hali kiritilmagan.', legend: 'Har 30 soniyada yangilanadi.', back: 'Orqaga', seats: 'kishi' },
    ru: { promo: 'Тихие часы', promoSub: 'Ваша скидка в спокойные часы', decor: 'Декор', decorSub: 'День рождения, романтика, семья, VIP', qrAll: 'Распечатать все QR', bk: 'Брони', zk: 'Заказы', tables: 'Столы', hall: 'Схема зала', manage: 'Управление', pos: 'Касса', posSub: 'Оплаты и продажи за день', menu: 'Меню', menuSub: 'Стоп-лист: в продаже / закончилось', bday: 'CRM дней рождения', bdaySub: 'Авто-поздравление и подарок', hallSub: 'Состояние столов', role: { hostess: 'Хостес', waiter: 'Официант', manager: 'Менеджер' }, free: 'Свободен', booked: 'Бронь', now: 'Занят', at: 'в', none: 'Столы ещё не добавлены.', onSale: 'В продаже', out: 'Закончилось', noMenu: 'Меню ещё не добавлено.', legend: 'Обновляется каждые 30 секунд.', back: 'Назад', seats: 'чел.' },
    en: { promo: 'Quiet hours', promoSub: 'Your own discount for slow hours', decor: 'Decor', decorSub: 'Birthday, romantic, family, VIP', qrAll: 'Print all QR codes', bk: 'Bookings', zk: 'Orders', tables: 'Tables', hall: 'Hall map', manage: 'Manage', pos: 'Till', posSub: 'Payments and daily sales', menu: 'Menu', menuSub: 'Stop-list: on sale / sold out', bday: 'Birthday CRM', bdaySub: 'Auto greeting and gift', hallSub: 'Table status', role: { hostess: 'Host', waiter: 'Waiter', manager: 'Manager' }, free: 'Free', booked: 'Booked', now: 'Busy', at: 'at', none: 'No tables yet.', onSale: 'On sale', out: 'Sold out', noMenu: 'No menu yet.', legend: 'Refreshes every 30 seconds.', back: 'Back', seats: 'seats' },
  };
  const sc = (k) => (SC[lang()] || SC.uz)[k];
  const staffOf = () => (typeof state !== 'undefined' ? state.user?.staff || [] : []);
  const staffLevel = () => (typeof staffRole === 'function' ? staffRole() : '');
  // The restaurant the staff member works in now (the first one where they have their highest role).
  const staffPlace = () => {
    const list = staffOf(),
      lvl = staffLevel();
    let id = '';
    try {
      id = localStorage.getItem('rf-staff-restaurant') || '';
    } catch {}
    return list.find((m) => m.restaurantId === id) || list.find((m) => m.role === lvl) || list[0] || null;
  };
  const staffHead = (title, icon, tone, place, back) =>
    `<div class="adm-root cab-head st-head">${back ? `<div class="adm-subhead"><a class="adm-back" href="${back}">${h(sc('back'))}</a></div>` : `<p class="adm-eyebrow">RESTAURANTFOODS</p>`}<h1 class="adm-title">${glow(icon, tone)}<span>${h(title)}</span></h1>${place ? `<p class="st-hint st-name"><span class="st-rest">${h(place.name)}</span> <span class="st-rest">${h(sc('role')[staffLevel()] || '')}</span></p>` : ''}</div>`;
  const qv = () => new URLSearchParams(location.hash.split('?')[1] || '').get('v') || '';

  async function staffPage(seq) {
    const lvl = staffLevel(),
      place = staffPlace(),
      route = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || '').toLowerCase();
    if (!place || typeof page !== 'function') return;
    const live = () => typeof state === 'undefined' || seq === state.seq;
    // Manager: Boshqaruv hub and its screens.
    if (lvl === 'manager' && route === 'manage') return managerHub(seq, place, live);
    const title = lvl === 'hostess' ? sc('bk') : sc('zk');
    page(title, `${staffHead(title, lvl === 'hostess' ? 'bookings' : 'clip', lvl === 'hostess' ? 'cyan' : 'violet', place)}<div id="staffRoot" class="staff-root st-staff"><p class="muted">…</p></div>`);
    const root = document.getElementById('staffRoot');
    // "+ Offline zakaz" for the hostess, the waiter and the manager on Zakazlar (no revenue: the owner's only).
    if (route === 'zakazlar' && ['hostess', 'waiter', 'manager'].includes(lvl) && window.RFWalkin) {
      const slot = document.createElement('div');
      root.before(slot);
      window.RFWalkin.mount(slot, place.restaurantId, lvl);
    }
    const list = staffOf();
    // The chosen restaurant first, so the panel opens on it.
    const ordered = [place, ...list.filter((m) => m !== place)];
    await window.RFGrowth?.staffPanel?.(root, ordered, { seq: live });
    root.addEventListener('change', (e) => {
      if (e.target.matches('[data-pick]'))
        try {
          localStorage.setItem('rf-staff-restaurant', e.target.value);
        } catch {}
    });
  }

  async function managerHub(seq, place, live) {
    const v = qv();
    if (!v) {
      page(sc('manage'), `${staffHead(sc('manage'), 'settings', 'violet', place)}<div class="adm-root cab-hub own-hub"><div class="adm-grid own-grid">
<a class="adm-card" href="#/pos"><div class="adm-card-top">${glow('pos', 'teal')}${arrow()}</div><h2>${h(sc('pos'))}</h2><p class="cab-card-sub">${h(sc('posSub'))}</p></a>
<a class="adm-card" href="#/oshxona"><div class="adm-card-top"><span class="adm-ico amber"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"/><path d="M6 17h12"/></svg></span>${arrow()}</div><h2>${h(({ ru: 'Экран кухни', en: 'Kitchen screen' })[(typeof RF_I18N !== 'undefined' && RF_I18N.lang) || 'uz'] || 'Oshxona ekrani')}</h2><p class="cab-card-sub">${h(({ ru: 'Для планшета на кухне', en: 'For the kitchen tablet' })[(typeof RF_I18N !== 'undefined' && RF_I18N.lang) || 'uz'] || 'Oshxonadagi planshet uchun')}</p></a>
<a class="adm-card" href="#/stollar"><div class="adm-card-top">${glow('hall', 'cyan')}${arrow()}</div><h2>${h(sc('hall'))}</h2><p class="cab-card-sub">${h(sc('hallSub'))}</p></a>
<a class="adm-card" href="#/stoplist"><div class="adm-card-top">${glow('menu', 'violet')}${arrow()}</div><h2>${h(sc('menu'))}</h2><p class="cab-card-sub">${h(sc('menuSub'))}</p></a>
<a class="adm-card" href="#/sotuv"><div class="adm-card-top"><span class="adm-ico violet">${window.RFSales?.ICO || ''}</span>${arrow()}</div><h2>${h(window.RFSales?.title() || '')}</h2><p class="cab-card-sub">${h(window.RFSales?.sub() || '')}</p></a>
<a class="adm-card" href="#/manage?v=bday"><div class="adm-card-top">${glow('bday', 'pink')}${arrow()}</div><h2>${h(sc('bday'))}</h2><p class="cab-card-sub">${h(sc('bdaySub'))}</p></a>
<a class="adm-card" href="#/sokin"><div class="adm-card-top"><span class="adm-ico amber">${window.RFPromo?.MOON || ''}</span>${arrow()}</div><h2>${h(sc('promo'))}</h2><p class="cab-card-sub">${h(sc('promoSub'))}</p></a>
<a class="adm-card" href="#/dekor-manage"><div class="adm-card-top"><span class="adm-ico pink">${window.RFDecor?.SPARK || ''}</span>${arrow()}</div><h2>${h(sc('decor'))}</h2><p class="cab-card-sub">${h(sc('decorSub'))}</p></a>
</div></div>`);
      return;
    }
    if (v === 'bday') {
      page(sc('bday'), `${staffHead(sc('bday'), 'bday', 'pink', place, '#/manage')}<section id="growthPanel" class="panel st-bday"><p class="muted">…</p></section>`);
      await window.RFGrowth?.ownerPanel?.(document.getElementById('growthPanel'), place.restaurantId);
      return;
    }
    if (v === 'menu') {
      page(sc('menu'), `${staffHead(sc('menu'), 'menu', 'violet', place, '#/manage')}<section class="panel st-menu" data-st-menu><p class="muted">…</p></section>`);
      const box = document.querySelector('[data-st-menu]');
      const draw = async (fresh) => {
        if (typeof loadCatalog === 'function') await loadCatalog(fresh).catch(() => null);
        if (!live() || !box.isConnected) return;
        const dishes = (state.menu || []).filter((m) => m.restaurant_id === place.restaurantId);
        box.innerHTML = dishes.length
          ? `<ul class="growth-list st-stock">${dishes.map((m) => `<li><span><b>${h(m.name)}</b></span><button type="button" class="${m.available ? 'quiet' : 'danger'}" data-stock="${h(m.id)}" data-on="${m.available ? '0' : '1'}" aria-pressed="${!m.available}">${h(m.available ? sc('onSale') : sc('out'))}</button></li>`).join('')}</ul>`
          : `<p class="muted">${h(sc('noMenu'))}</p>`;
      };
      box.onclick = async (e) => {
        const b = e.target.closest('[data-stock]');
        if (!b) return;
        b.disabled = true;
        try {
          await api('/api/manage', 'POST', { action: 'menu_stock', restaurantId: place.restaurantId, id: b.dataset.stock, available: b.dataset.on === '1' });
          if (typeof state !== 'undefined') state.catalogAt = 0;
          await draw(true);
        } catch (err) {
          b.disabled = false;
          toast(err.message);
        }
      };
      return draw();
    }
    location.replace('#/manage');
  }

  // #/stollar — every table of the hall: free, booked later today (with the time) or busy now; live states
  // from the cameras / staff (Premium) win. Read-only; refreshes every 30 s while the screen is open.
  async function tablesPage(seq) {
    const place = staffPlace();
    if (!place || typeof page !== 'function') return;
    const lvl = staffLevel();
    page(sc('tables'), `${staffHead(lvl === 'manager' ? sc('hall') : sc('tables'), 'hall', 'cyan', place, lvl === 'manager' ? '#/manage' : '')}<section class="panel st-tables"><div class="st-legend"><span class="tb free">${h(sc('free'))}</span><span class="tb booked">${h(sc('booked'))}</span><span class="tb now">${h(sc('now'))}</span></div><div class="st-grid" data-st-grid><p class="muted">…</p></div><p class="muted st-note">${h(sc('legend'))}</p></section>`);
    const grid = document.querySelector('[data-st-grid]');
    const tick = async () => {
      if (!grid.isConnected || (typeof state !== 'undefined' && seq !== state.seq)) return clearInterval(timer);
      const t = new Date(Date.now() + 5 * 3600000).toISOString(),
        date = t.slice(0, 10),
        now = t.slice(11, 16);
      let d;
      try {
        d = await api('/api/tables?restaurantId=' + encodeURIComponent(place.restaurantId) + '&date=' + date);
      } catch (e) {
        grid.innerHTML = `<p class="notice">${h(e.message)}</p>`;
        return;
      }
      if (!grid.isConnected) return;
      const liveBy = new Map((d.live || []).map((x) => [Number(x.table_number), x.status]));
      const tables = d.tables || [];
      if (!tables.length) return (grid.innerHTML = `<p class="muted">${h(sc('none'))}</p>`);
      const qr = lvl === 'manager' && window.RFTableQR;
      const rr = { id: place.restaurantId, name: place.name };
      if (qr && !grid.dataset.qr) {
        grid.dataset.qr = '1';
        grid.insertAdjacentHTML('beforebegin', `<div class="tqr-row st-qr-all"><button type="button" class="quiet tqr-btn tqr-all" data-qr-all>${h(sc('qrAll'))}</button></div>`);
        grid.parentElement.querySelector('[data-qr-all]').onclick = () => window.RFTableQR.printAll(rr, tables.map((x) => x.number));
        grid.addEventListener('click', (e) => {
          const b = e.target.closest('[data-qr-table]');
          if (b) window.RFTableQR.open(rr, [...grid.querySelectorAll('[data-qr-table]')].map((x) => Number(x.dataset.qrTable)), Number(b.dataset.qrTable));
        });
      }
      grid.innerHTML = tables
        .map((tb) => {
          const n = Number(tb.number),
            bk = (d.bookings || []).filter((b) => Number(b.table_number) === n),
            nowB = bk.find((b) => String(b.slot).slice(0, 5) <= now && now < String(b.end_slot).slice(0, 5)),
            next = bk.filter((b) => String(b.slot).slice(0, 5) > now).sort((a, b) => String(a.slot).localeCompare(String(b.slot)))[0],
            lv = liveBy.get(n);
          const st = lv === 'occupied' || nowB ? 'now' : lv === 'booked' || next ? 'booked' : 'free';
          const sub = st === 'now' ? sc('now') : st === 'booked' ? `${sc('booked')} ${next ? String(next.slot).slice(0, 5) : ''}` : sc('free');
          return `<div class="st-table ${st}"><b>${n}</b><small>${h(sub)}</small><small class="muted">${Number(tb.seats) || ''} ${h(sc('seats'))}${tb.floor > 1 ? ' · ' + tb.floor + '-qavat' : ''}</small>${qr ? `<button type="button" class="tqr-mini" data-qr-table="${n}" aria-label="QR · ${n}">QR-kod</button>` : ''}</div>`;
        })
        .join('');
    };
    const timer = setInterval(tick, 30000);
    // A QR check-in ("Mijoz keldi") or coming back to the app redraws the grid at once.
    const now = (e) => {
      if (!grid.isConnected) return (removeEventListener('rf:tables-changed', now), document.removeEventListener('visibilitychange', now));
      if (e.type === 'visibilitychange' && document.hidden) return;
      if (e.detail?.restaurantId && e.detail.restaurantId !== place.restaurantId) return;
      tick();
    };
    addEventListener('rf:tables-changed', now);
    document.addEventListener('visibilitychange', now);
    await tick();
  }
  // #/qr — the owner's centre button in the bottom bar: the door check-in scanner (public/checkin.js) on a
  // screen of its own; the camera dialog opens at once and can be opened again from here.
  function qrPage() {
    if (typeof page !== 'function') return;
    page(o('qrT'), `<div class="adm-root cab-head qr-page"><div class="adm-subhead"><a class="adm-back" href="#/${typeof roleHome === 'function' ? roleHome() || 'stats' : 'stats'}" data-qr-back>${h(o('back'))}</a></div><h1 class="adm-title">${glow('qr', 'teal')}<span>${h(o('qrT'))}</span></h1><p class="muted">${h(o('qrHint'))}</p><button type="button" class="primary qr-open" data-qr-open>${h(o('qrOpen'))}</button></div>`);
    const box = document.querySelector('#content .qr-page');
    box.querySelector('[data-qr-back]').onclick = (e) => {
      if (history.length > 1) {
        e.preventDefault();
        history.back();
      }
    };
    const openScanner = () => (window.RFCheckin?.open ? window.RFCheckin.open() : null);
    box.querySelector('[data-qr-open]').onclick = openScanner;
    openScanner();
    // Leaving the QR screen (bottom bar, sidebar, back) closes the camera too.
    const away = () => {
      if (/^#\/qr\b/.test(location.hash)) return window.addEventListener('hashchange', away, { once: true });
      document.querySelector('.rf-checkin-dialog')?.close();
    };
    window.addEventListener('hashchange', away, { once: true });
  }
  // Kassa (#/pos) opened from Restoranim: a back button to the hub above the till.
  function posBack() {
    if (typeof state === 'undefined' || !globalThis.SIMPLE_MVP_MODE || typeof isOwnerUser !== 'function' || !isOwnerUser() || !/^#\/pos\b/.test(location.hash)) return;
    const content = document.getElementById('content');
    if (!content || content.querySelector(':scope > .pos-back')) return;
    const head0 = content.querySelector(':scope > .page-head');
    if (!head0) return;
    head0.insertAdjacentHTML('afterend', `<div class="adm-root cab-head pos-back">${head(o('pos'), 'pos', 'teal', '#/manage')}</div>`);
  }
  window.addEventListener('hashchange', () => setTimeout(posBack, 400));
  // Loaded lazily for staff (public/mvp-mode.js RFLazy): the page may already be parsed.
  const watchPos = () => {
    const content = document.getElementById('content');
    if (content) new MutationObserver(posBack).observe(content, { childList: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchPos, { once: true });
  else watchPos();
  window.RFCabinetHub = { apply, qrPage, staffPage, tablesPage };
})();
