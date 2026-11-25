/*
 * One source for the investor documents: the public page /investors (app/investors.ts) and the admin's
 * "Biznes-reja (PDF)" /business-plan (app/business-plan.ts) both draw their sections with planSections() from
 * the data below, so the page and the downloaded PDF say exactly the same thing, in UZ, RU and EN.
 *
 * Figures describe the live system (free onboarding: app/plans.ts FREE_ONBOARDING) and the company's plan;
 * plan figures are marked as such. The Phase 2–3 subscription prices are the ones in app/plans.ts; the 3D hall /
 * 360° prices match app/hall-layout.ts (owner page #/xizmat-3d). Delivery by distance is the adopted tariff, marked as
 * not yet automated at checkout (today: the restaurant's flat delivery_fee, paid in full to the courier).
 */
import { PLANS } from './plans';

export type PlanLang = 'uz' | 'ru' | 'en';
export const PLAN_LANGS: PlanLang[] = ['uz', 'ru', 'en'];
export const planLang = (v: unknown): PlanLang => (PLAN_LANGS.includes(v as PlanLang) ? (v as PlanLang) : 'uz');

export const PILOT_PRICE = 100000; // the earlier pilot price; no longer shown (onboarding is free now)

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const som = (n: number, lang: PlanLang) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (lang === 'uz' ? ' so‘m' : lang === 'ru' ? ' сум' : ' UZS');
// Text may carry <b>…</b> only: everything else is escaped.
const rich = (s: string) => esc(s).replace(/&lt;(\/?)b&gt;/g, '<$1b>');

interface Copy {
  doc: { title: string; eyebrow: string; h1: string; lead: string; print: string; back: string; admin: string; forecastNote: string; date: string };
  pills: string[];
  s1: { h: string; intro: string; stackH: string; stack: string; featuresH: string; features: [string, string][] };
  s2: { h: string; cols: [string, string, string, string]; rows: [string, string, string, string][]; tiersH: string; tiersNote: string; addonsH: string; addons: [string, string][] };
  s3: { h: string; intro: string; items: [string, string][]; flowH: string; flow: string[] };
  s4: { h: string; intro: string; cols: [string, string, string]; rows: [string, string, string][]; mrrH: string; mrrCols: [string, string]; mrrNote: string };
  s5: { h: string; phases: { name: string; when: string; goal: string; items: string[] }[] };
  s6: { h: string; faq: [string, string][] };
}

const T = (lang: PlanLang, pilot = som(PILOT_PRICE, lang)): Copy => {
  const [start, business, premium] = (['start', 'business', 'premium'] as const).map((p) => som(PLANS[p].price, lang));
  if (lang === 'ru')
    return {
      doc: {
        title: 'Инвесторам и бизнес-план — RestaurantFoods',
        eyebrow: '💼 Инвесторам и бизнес-план · живой MVP',
        h1: 'Бронирование столиков в ресторанах Самарканда — уже работает',
        lead: '<b>restaurantfoods.online</b> и Telegram-бот: гость выбирает стол на плане зала, по желанию заранее выбирает блюда и вносит аванс в 1 касание через Click. Ресторан получает бронь и чек в Telegram.',
        print: '📥 Скачать PDF / Печать',
        back: '← restaurantfoods.online',
        admin: '← Админ-панель',
        forecastNote: 'Цифры дорожной карты — план компании (прогноз), а не гарантия.',
        date: 'Дата',
      },
      pills: ["🪑 Бронь по плану зала", "👥 Несколько столов в одной брони", "📖 3D-меню + 🛒 Корзина", "🔔 QR-меню стола: вызов официанта", "👨‍🍳 Экран кухни", "🛵 Доставка", "✈️ Telegram-бот", "🌗 Тёмная / светлая тема", "🌐 UZ | RU | EN"],
      s1: {
        h: "1. Работающая система — что уже есть",
        intro: "Платформа готова к запуску. Порядок запуска: сначала удаляются все тестовые и демо-рестораны, и только после этого подключаются первые настоящие рестораны Самарканда. Рестораны сейчас подключаются <b>бесплатно</b>, все возможности открыты.",
        stackH: "Технологии",
        stack: "Веб-платформа <b>restaurantfoods.online</b> + Telegram-бот · Supabase (вход и AI-функция) · React (3D-меню) · Cloudflare Workers, D1, R2.",
        featuresH: "Уже сделано",
        features: [
          ["Бронь по плану зала", "Гость видит зал, выбирает свободный стол, дату и время; бронь приходит ресторану в Telegram. Неявка отмечается через 20 минут, стол быстро освобождается."],
          ["Групповая бронь нескольких столов", "2–4 стола (до 6) в одной брони — для дней рождения и мероприятий: один номер брони, один чек, одна оплата."],
          ["Интерактивное 3D-меню и Корзина", "3D-меню-книга (если устройство не тянет 3D — обычные фото) и общая страница корзины."],
          ["QR-меню стола", "Гость открывает меню по QR на столе и делает заказ. На столе одна кнопка — <b>«Позвать официанта»</b> (антиспам 2 минуты). Счёт со стола не запрашивается: гости платят на кассе."],
          ["«Мой ресторан» — кабинет владельца", "Стоп-лист, Тихие часы, Декор, 3D-зал и 360°, Сотрудники, CRM дней рождения. В кабинете нет разделов «Тарифы» (платёжной стены) и «Касса»."],
          ["Сотрудники и экран кухни", "Роли: хостес, официант, повар, менеджер. Повар видит только экран кухни (KDS); когда блюдо готово, у официанта появляется «Готово — Стол #N», он закрывает его кнопкой «Отнесли ✓». Стоп-лист меняют только владелец, менеджер и повар."],
          ["Доставка и курьеры", "Смена курьера (онлайн/офлайн, GPS), заказ предлагается ближайшему курьеру, 4-значный PIN при передаче, заработок курьера за день / неделю / месяц."],
          ["Промокоды — только админ", "Промокоды создаёт только администратор платформы, скидка оплачивается платформой (бюджет, один раз на Telegram-аккаунт). Владелец ресторана промокоды не создаёт."],
          ["Аванс и чек", "Аванс за бронь через Click в 1 касание или переводом на карту; учёт: итого, оплачено, остаток."],
          ["Интерфейс", "Тёмная / светлая тема, нижнее меню по роли, языки UZ | RU | EN переключаются мгновенно."],
        ],
      },
      s2: {
        h: "2. Цены и монетизация",
        cols: ["Этап", "Модель", "Цена", "Статус / когда"],
        rows: [
          ["Сейчас — запуск", "Бесплатное подключение", "0 сум / мес", "Все возможности открыты; в кабинете владельца нет тарифов и платёжной стены"],
          ["Фаза 2–3 — масштаб (план)", "Start", `${start} / мес`, "Когда будет 20–30+ активных ресторанов и стабильный поток броней"],
          ["Фаза 2–3 — масштаб (план)", "Business", `${business} / мес`, "То же условие"],
          ["Фаза 2–3 — масштаб (план)", "Premium", `${premium} / мес`, "То же условие"],
        ],
        tiersH: "Почему так",
        tiersNote: "Сейчас главное — быстро подключать рестораны, поэтому подключение бесплатное. Текущий доход — платные услуги (3D-зал, 360°) и доля платформы в доставке. Тарифы Start / Business / Premium появятся, когда рестораны увидят реальные брони через платформу.",
        addonsH: "Услуги и цены",
        addons: [
          ["3D-зал — партнёр Legend Style Design", "<b>$10 / м²</b> · заказывается уже сейчас («Мой ресторан» → 3D-зал и 360°) · +998 95 330 07 00 · @Legend_Style_Design"],
          ["Вид со стола 360°", "<b>$100</b> (до 10 столов) · <b>$200</b> (до 20) · <b>$300</b> (до 30); каждый стол сверх 30 — <b>+$10</b> · сейчас"],
          ["Доставка (по расстоянию)", "До 3 км — <b>10 000 сум</b>, каждый следующий км — <b>+2 500 сум</b>; <b>85%</b> курьеру, <b>15%</b> платформе · утверждённый тариф; автоматический расчёт в заказе внедряется (пока цену задаёт ресторан, и она целиком идёт курьеру)"],
          ["Цветы / торт к столу", "Комиссия 3–5% · Фаза 4"],
        ],
      },
      s3: {
        h: "3. Оплата, доверие и защита от мошенничества",
        intro: "Вместо устаревшей схемы «обязательная привязка карты и штраф» в продукте работает такой процесс:",
        items: [
          ["Click Business — в 1 касание", "У каждого ресторана своя платёжная ссылка Click: гость оплачивает аванс за бронь в 1 касание, деньги приходят ресторану. Запасной путь — перевод на карту."],
          ["Учёт аванса", "В каждой брони три суммы: <b>total_amount</b> (итого), <b>paid_amount</b> (оплачено), <b>remaining_amount</b> (остаток — оплачивается на кассе ресторана)."],
          ["Проверка чека в Telegram", "Гость загружает чек; он сразу приходит в Telegram с кнопками «✅ Подтвердить / ❌ Отклонить / 🚫 Заблокировать» — подтверждение за секунды."],
          ["Автоматическая антиспам-блокировка", "Отменить бронь можно не позже чем за 1 час. 2 отмены за 7 дней ограничивают бронь в 1 касание; поддельный чек блокирует номер и Telegram-аккаунт навсегда. «Позвать официанта» со стола — не чаще раза в 2 минуты."],
        ],
        flowH: "Как это выглядит для гостя",
        flow: ["Выбирает стол (и блюда)", "Оплачивает аванс через Click или картой", "Отправляет чек — ресторан подтверждает в Telegram", "Приходит; при необходимости зовёт официанта со стола", "Остаток оплачивает на кассе"],
      },
      s4: {
        h: "4. Юнит-экономика: почти нулевые постоянные расходы",
        intro: "Постоянные расходы почти нулевые, поэтому даже в период бесплатного подключения платформа зарабатывает на платных услугах и доле в доставке.",
        cols: ["Статья", "У нас", "Вместо"],
        rows: [
          ["Вход и уведомления", "Telegram-бот: вход в 1 касание и все сообщения — <b>0 сум</b>", "Платные SMS-шлюзы (Eskiz.uz) — оплата за каждое SMS"],
          ["Подключение ресторана", "Реальные фото столов и план зала — затраты на производство <b>$0</b>", "Дорогое 3D-моделирование зала заранее"],
          ["3D-зал и 360°", "Платная услуга — источник дохода: 3D-зал <b>$10 / м²</b> (Legend Style Design), 360° <b>$100–300</b>", "Бесплатная 3D-модель для всех"],
          ["Доставка", "Цена по расстоянию: <b>15%</b> платформе, <b>85%</b> курьеру", "Комиссия агрегатора ~30% с каждого заказа"],
          ["Платежи", "Ссылка Click ресторана: аванс за бронь напрямую ресторану; остаток — на кассе", "Собственная инфраструктура эквайринга"],
          ["Инфраструктура", "Cloudflare + Supabase: оплата по использованию", "Собственные серверы"],
        ],
        mrrH: "Выручка от подписки с Фазы 2–3 (по цене Start, простой расчёт — план)",
        mrrCols: ["Активных ресторанов", "Выручка в месяц"],
        mrrNote: "Расчёт: число ресторанов × цена Start. Сейчас подключение бесплатное — эта таблица план Фазы 2–3; текущий доход — услуги 3D-зала / 360° и 15% в доставке.",
      },
      s5: {
        h: "5. Дорожная карта по этапам",
        phases: [
          { name: "Фаза 1 — Запуск", when: "Месяц 1 · Самарканд · первые 10 ресторанов", goal: "Сначала удалить все тестовые и демо-рестораны, затем подключить первые настоящие рестораны и доказать реальный поток броней.", items: ["Удаление тестовых и демо-ресторанов — первый шаг", "Бесплатное подключение первых настоящих ресторанов Самарканда", "Бронь, QR-меню стола, экран кухни и доставка — в реальной работе"] },
          { name: "Фаза 2 — POS и автоматизация", when: "Месяцы 2–3 · 15–30 ресторанов", goal: "Глубже в работу ресторана, меньше ручного труда.", items: ["POS-интеграции: Poster, iiko, R-Keeper, Jowi", "Click / Payme Merchant API — автоподтверждение без загрузки чека", "Автоматический расчёт цены доставки по расстоянию в заказе"] },
          { name: "Фаза 3 — Туризм и масштаб", when: "Месяцы 4–6 · 50+ ресторанов", goal: "Туристический поток и новые доходы.", items: ["Кабинет «Туризм / Гид» — брони для гидов и туристических групп", "Подписки Start / Business / Premium", "Программа лояльности / кешбэк"] },
          { name: "Фаза 4 — AI Vision и экосистема", when: "Месяцы 6–12 · Ташкент и регионы", goal: "AI и новые города.", items: ["AI Vision — широкое внедрение: занятость столов по камерам", "Выход в Ташкент и другие города", "Цветы / торт к столу — комиссия 3–5%"] },
        ],
      },
      s6: {
        h: "6. Вопросы инвесторов",
        faq: [
          ["Сколько ресторан платит сейчас?", "Сейчас подключение бесплатное и все возможности открыты — в кабинете владельца нет тарифов и платёжной стены. Доход платформы: 3D-зал ($10 / м²), 360° ($100–300) и 15% в доставке. Подписки Start / Business / Premium — с Фазы 2–3."],
          ["В каком порядке запуск?", "Сначала удаляются все тестовые и демо-рестораны, чтобы реальные гости их не видели. Только после этого подключаются первые настоящие рестораны Самарканда."],
          ["Может ли гость попросить счёт со стола?", "Нет. Гости платят на кассе, поэтому в QR-меню стола есть только кнопка «Позвать официанта». Персонал получает «Стол #X зовёт официанта» на экране заказов и закрывает вызов в 1 касание."],
          ["Кто выдаёт промокоды?", "Только администратор платформы. Скидку оплачивает платформа (в рамках бюджета), каждый Telegram-аккаунт использует код один раз. Владелец ресторана промокоды не создаёт."],
          ["Как вы боретесь с неявками (No-Show)?", "Аванс через Click или картой, чек проверяется в Telegram, отмена не позже чем за 1 час. Если гость опаздывает на 20 минут, бронь отмечается как неявка и стол быстро освобождается; 2 отмены за 7 дней — ограничение, поддельный чек — блокировка навсегда."],
          ["Сколько стоят 3D-зал и 360°?", "3D-зал — $10 / м², выполняет партнёр Legend Style Design (+998 95 330 07 00, @Legend_Style_Design). Вид со стола 360° — $100 (до 10 столов), $200 (до 20), $300 (до 30), каждый стол сверх 30 — +$10."],
          ["Как считается доставка?", "Утверждённый тариф: до 3 км — 10 000 сум, каждый следующий км — +2 500 сум; 85% курьеру, 15% платформе. Автоматический расчёт в заказе внедряется; пока цену доставки задаёт ресторан, и она целиком идёт курьеру."],
          ["Почему не SMS?", "Через шлюз (Eskiz.uz) каждое SMS стоит денег. Telegram-бот даёт вход в 1 касание и все сообщения бесплатно, а гости в Узбекистане и так пользуются Telegram."],
          ["Что уже работает, а что в планах?", "Работает: сайт и бот, бронь по плану зала, групповая бронь, 3D-меню и корзина, QR-меню стола (вызов официанта), кабинет «Мой ресторан», роли сотрудников и экран кухни, доставка и курьеры, промокоды админа, аванс через Click, 3 языка. В планах: POS-интеграции (Poster, iiko, R-Keeper, Jowi), кабинет «Туризм / Гид», AI Vision, подписки, Ташкент."],
          ["Главный риск?", "Скорость продаж. Поэтому Фаза 1 — только подключение в Самарканде, а каждая следующая фаза начинается после достижения цели по числу ресторанов."],
        ],
      },
    };
  if (lang === 'en')
    return {
      doc: {
        title: 'Investors & business plan — RestaurantFoods',
        eyebrow: '💼 Investors & business plan · live MVP',
        h1: 'Restaurant table booking in Samarkand — already live',
        lead: '<b>restaurantfoods.online</b> and a Telegram bot: guests pick a table on the hall plan, optionally pre-order dishes and pay an advance in one tap with Click. The restaurant gets the booking and the receipt in Telegram.',
        print: '📥 Download PDF / Print',
        back: '← restaurantfoods.online',
        admin: '← Admin panel',
        forecastNote: 'Roadmap figures are the company’s plan (a forecast), not a guarantee.',
        date: 'Date',
      },
      pills: ["🪑 Booking on the hall plan", "👥 Several tables in one booking", "📖 3D menu + 🛒 Cart", "🔔 Table QR menu: call the waiter", "👨‍🍳 Kitchen screen", "🛵 Delivery", "✈️ Telegram bot", "🌗 Dark / light mode", "🌐 UZ | RU | EN"],
      s1: {
        h: "1. The working system — what is live",
        intro: "The platform is ready to launch. Launch order: first every test and demo restaurant is removed, and only then are the first real Samarkand venues onboarded. Restaurants join <b>free of charge</b> with every feature on.",
        stackH: "Technology",
        stack: "Web platform <b>restaurantfoods.online</b> + Telegram bot · Supabase (sign-in and the AI function) · React (3D menu) · Cloudflare Workers, D1, R2.",
        featuresH: "Already built",
        features: [
          ["Booking on the hall plan", "The guest sees the hall and picks a free table, date and time; the booking reaches the restaurant in Telegram. A no-show is marked after 20 minutes and the table is freed quickly."],
          ["Multi-table group booking", "2–4 tables (up to 6) in one booking — for birthdays and events: one booking number, one receipt, one payment."],
          ["Interactive 3D menu and Cart", "A 3D menu book (plain photos when the device cannot run 3D) and a shared cart page."],
          ["Table QR menu", "The guest opens the menu from the QR on the table and orders. The table has one button — <b>“Call the waiter”</b> (2-minute anti-spam). There is no “ask for the bill”: guests pay at the cashier."],
          ["My restaurant — the owner hub", "Stop-list, Quiet hours, Decorations, 3D hall and 360°, Staff, Birthday CRM. The hub has no “Plans” (paywall) and no “Cash desk” sections."],
          ["Staff and the kitchen screen", "Roles: host, waiter, chef, manager. The chef sees only the kitchen screen (KDS); when food is ready the waiter gets “Ready — Table #N” and closes it with “Served ✓”. Only the owner, manager and chef can edit the stop-list."],
          ["Delivery and couriers", "Courier shifts (online/offline, GPS), orders offered to the nearest courier, a 4-digit handover PIN, courier earnings by day / week / month."],
          ["Promo codes — admin only", "Only the platform admin creates promo codes, and the platform funds the discount (a budget, once per Telegram account). Restaurant owners do not create promo codes."],
          ["Advance and receipt", "Booking advance by 1-tap Click or card transfer; tracked as total, paid and remaining."],
          ["Interface", "Dark / light mode, a role-based bottom menu, UZ | RU | EN switch instantly."],
        ],
      },
      s2: {
        h: "2. Pricing and monetization",
        cols: ["Stage", "Model", "Price", "Status / when"],
        rows: [
          ["Now — launch", "Free onboarding", "0 UZS / month", "Every feature on; no plans and no paywall in the owner hub"],
          ["Phase 2–3 — scale (plan)", "Start", `${start} / month`, "Once there are 20–30+ active restaurants and steady booking volume"],
          ["Phase 2–3 — scale (plan)", "Business", `${business} / month`, "Same condition"],
          ["Phase 2–3 — scale (plan)", "Premium", `${premium} / month`, "Same condition"],
        ],
        tiersH: "Why",
        tiersNote: "The priority now is onboarding restaurants fast, so joining is free. Revenue today comes from paid services (3D hall, 360°) and the platform’s share of delivery. Start / Business / Premium subscriptions come once restaurants see real bookings through the platform.",
        addonsH: "Services and prices",
        addons: [
          ["3D hall — partner: Legend Style Design", "<b>$10 / m²</b> · orderable now (My restaurant → 3D hall and 360°) · +998 95 330 07 00 · @Legend_Style_Design"],
          ["360° table view", "<b>$100</b> (up to 10 tables) · <b>$200</b> (up to 20) · <b>$300</b> (up to 30); each table above 30 <b>+$10</b> · now"],
          ["Delivery (by distance)", "Up to 3 km <b>10 000 UZS</b>, each further km <b>+2 500 UZS</b>; <b>85%</b> to the courier, <b>15%</b> to the platform · adopted tariff; automatic calculation at checkout is being rolled out (for now the restaurant sets the fee and it goes in full to the courier)"],
          ["Flowers / cake to the table", "3–5% commission · Phase 4"],
        ],
      },
      s3: {
        h: "3. Payment, trust and fraud protection",
        intro: "Instead of the outdated “mandatory card + penalty” scheme, the product runs this flow:",
        items: [
          ["1-tap Click Business", "Each restaurant has its own Click payment link: the guest pays the booking advance in one tap, the money goes to the restaurant. Fallback — card transfer."],
          ["Advance deposit accounting", "Every booking carries <b>total_amount</b>, <b>paid_amount</b> and <b>remaining_amount</b> (paid at the restaurant’s cashier)."],
          ["Receipt check in Telegram", "The guest uploads the receipt; it reaches Telegram at once with “✅ Confirm / ❌ Reject / 🚫 Block” buttons — confirmation in seconds."],
          ["Automated anti-spam blocking", "A booking can be cancelled up to 1 hour before. 2 cancellations in 7 days restrict 1-tap booking; a fake receipt blocks the number and the Telegram account for good. “Call the waiter” from a table is limited to once per 2 minutes."],
        ],
        flowH: "What the guest sees",
        flow: ["Picks a table (and dishes)", "Pays the advance by Click or card", "Sends the receipt — the restaurant confirms in Telegram", "Arrives; calls the waiter from the table if needed", "Pays the rest at the cashier"],
      },
      s4: {
        h: "4. Unit economics: near-zero fixed costs",
        intro: "Fixed costs are near zero, so even while onboarding is free the platform earns from paid services and its share of delivery.",
        cols: ["Item", "Ours", "Instead of"],
        rows: [
          ["Sign-in and notifications", "Telegram bot: 1-tap sign-in and every message — <b>0 UZS</b>", "Paid SMS gateways (Eskiz.uz) — a fee per SMS"],
          ["Onboarding a restaurant", "Real table photos and the hall plan — production cost <b>$0</b>", "Expensive up-front 3D hall modelling"],
          ["3D hall and 360°", "A paid service — a revenue line: 3D hall <b>$10 / m²</b> (Legend Style Design), 360° <b>$100–300</b>", "A free 3D model for everyone"],
          ["Delivery", "Distance-based fee: <b>15%</b> to the platform, <b>85%</b> to the courier", "~30% aggregator commission on every order"],
          ["Payments", "The restaurant’s Click link: the booking advance goes straight to the restaurant; the rest at the cashier", "Own acquiring infrastructure"],
          ["Infrastructure", "Cloudflare + Supabase: pay as you go", "Own servers"],
        ],
        mrrH: "Subscription revenue from Phase 2–3 (at the Start price, simple calculation — plan)",
        mrrCols: ["Active restaurants", "Monthly revenue"],
        mrrNote: "Restaurants × the Start price. Onboarding is free now — this table is the Phase 2–3 plan; current revenue is the 3D hall / 360° services and the 15% delivery share.",
      },
      s5: {
        h: "5. Phased roadmap (milestone-driven)",
        phases: [
          { name: "Phase 1 — Launch", when: "Month 1 · Samarkand · first 10 restaurants", goal: "First remove every test and demo restaurant, then onboard the first real venues and prove real booking traction.", items: ["Remove test and demo restaurants — the first step", "Onboard the first real Samarkand venues free of charge", "Booking, table QR menu, kitchen screen and delivery — in real use"] },
          { name: "Phase 2 — POS and automation", when: "Months 2–3 · 15–30 restaurants", goal: "Deeper into restaurant operations, less manual work.", items: ["POS integrations: Poster, iiko, R-Keeper, Jowi", "Click / Payme Merchant API — auto-confirmation without a receipt upload", "Automatic distance-based delivery fee at checkout"] },
          { name: "Phase 3 — Tourism and scale", when: "Months 4–6 · 50+ restaurants", goal: "Tourist traffic and new revenue.", items: ["Tourism / Guide cabinet — bookings for guides and tour groups", "Start / Business / Premium subscriptions", "Loyalty / cashback"] },
          { name: "Phase 4 — AI Vision and ecosystem", when: "Months 6–12 · Tashkent & regions", goal: "AI and new cities.", items: ["AI Vision — table occupancy from cameras, at scale", "Expansion to Tashkent and other cities", "Flowers / cake to the table — 3–5% commission"] },
        ],
      },
      s6: {
        h: "6. Investor questions",
        faq: [
          ["What does a restaurant pay now?", "Joining is free now and every feature is on — the owner hub has no plans or paywall. Platform revenue: the 3D hall ($10 / m²), 360° ($100–300) and the 15% delivery share. Start / Business / Premium subscriptions come from Phase 2–3."],
          ["What is the launch order?", "First every test and demo restaurant is removed, so real guests never see them. Only then are the first real Samarkand venues onboarded."],
          ["Can a guest ask for the bill from the table?", "No. Guests pay at the cashier, so the table QR menu has only the “Call the waiter” button. Staff get “Table #X is calling the waiter” on the orders screen and close it in one tap."],
          ["Who issues promo codes?", "Only the platform admin. The platform funds the discount (within a budget) and each Telegram account uses a code once. Restaurant owners do not create promo codes."],
          ["How do you fight no-shows?", "Advance by Click or card, receipts checked in Telegram, cancellation up to 1 hour before. A guest 20 minutes late is marked as a no-show and the table is freed fast; 2 cancellations in 7 days — a restriction, a fake receipt — a permanent block."],
          ["What do the 3D hall and 360° cost?", "The 3D hall is $10 / m², built by our partner Legend Style Design (+998 95 330 07 00, @Legend_Style_Design). The 360° table view is $100 (up to 10 tables), $200 (up to 20), $300 (up to 30), plus $10 for each table above 30."],
          ["How is delivery priced?", "Adopted tariff: up to 3 km 10 000 UZS, each further km +2 500 UZS; 85% to the courier, 15% to the platform. Automatic calculation at checkout is being rolled out; for now the restaurant sets the delivery fee and it goes in full to the courier."],
          ["Why not SMS?", "Every SMS through a gateway (Eskiz.uz) costs money. The Telegram bot gives 1-tap sign-in and every message for free, and guests in Uzbekistan use Telegram anyway."],
          ["What is live and what is planned?", "Live: the site and bot, hall-plan booking, group booking, the 3D menu and cart, the table QR menu (call the waiter), the My restaurant hub, staff roles and the kitchen screen, delivery and couriers, admin promo codes, the Click advance, 3 languages. Planned: POS integrations (Poster, iiko, R-Keeper, Jowi), a Tourism / Guide cabinet, AI Vision, subscriptions, Tashkent."],
          ["What is the main risk?", "Sales speed. That is why Phase 1 is onboarding in Samarkand only, and each next phase starts once its restaurant milestone is reached."],
        ],
      },
    };
  return {
    doc: {
      title: 'Investorlar va Biznes-reja — RestaurantFoods',
      eyebrow: '💼 Investorlar va Biznes-reja · ishlab turgan MVP',
      h1: 'Samarqand restoranlarida stol bron qilish — allaqachon ishlayapti',
      lead: '<b>restaurantfoods.online</b> va Telegram bot: mehmon zal rejasidan stol tanlaydi, xohlasa taomlarni oldindan tanlaydi va Click orqali bir bosishda avans to‘laydi. Restoran bron va chekni Telegram’da oladi.',
      print: '📥 PDF shaklida yuklab olish / Chop etish',
      back: '← restaurantfoods.online',
      admin: '← Admin panel',
      forecastNote: 'Yo‘l xaritasidagi raqamlar — kompaniya rejasi (prognoz), kafolat emas.',
      date: 'Sana',
    },
    pills: ["🪑 Zal rejasidan bron", "👥 Bitta bronda bir nechta stol", "📖 3D menyu + 🛒 Korzinka", "🔔 Stol QR-menyu: Ofitsiant chaqirish", "👨‍🍳 Oshxona ekrani", "🛵 Yetkazib berish", "✈️ Telegram bot", "🌗 Tungi / kunduzgi rejim", "🌐 UZ | RU | EN"],
    s1: {
      h: "1. Ishlab turgan tizim — hozir nima ishlaydi",
      intro: "Platforma ishga tushirishga tayyor. Ishga tushirish tartibi: avval barcha test va demo restoranlar tozalanadi, shundan keyingina Samarqanddagi birinchi haqiqiy restoranlar ulanadi. Restoranlar hozir <b>bepul</b> ulanadi va barcha imkoniyatlar ochiq.",
      stackH: "Texnologiya",
      stack: "Veb-platforma <b>restaurantfoods.online</b> + Telegram bot · Supabase (kirish va AI funksiyasi) · React (3D menyu) · Cloudflare Workers, D1, R2.",
      featuresH: "Allaqachon tayyor",
      features: [
        ["Zal rejasidan bron", "Mehmon zalni ko‘radi, bo‘sh stol, sana va vaqtni tanlaydi; bron restoranga Telegram’da keladi. Kelmagan bron 20 daqiqadan keyin belgilanib, stol tez bo‘shatiladi."],
        ["Bir nechta stolni guruh bilan bron qilish", "2–4 ta (6 tagacha) stol bitta bronda — tug‘ilgan kun va tadbirlar uchun: bitta bron raqami, bitta chek, bitta to‘lov."],
        ["Interaktiv 3D menyu va Korzinka", "3D menyu-kitob (qurilma 3D’ni tortmasa oddiy rasmlarga o‘tadi) va umumiy savat sahifasi."],
        ["Stol QR-menyusi", "Mehmon stoldagi QR orqali menyuni ochadi va buyurtma beradi. Stolda faqat bitta tugma bor — <b>“Ofitsiant chaqirish”</b> (2 daqiqalik anti-spam). Hisob stoldan so‘ralmaydi: mehmonlar kassada to‘laydi."],
        ["Restoranim — egasi kabineti", "Stop-list, Sokin soatlar, Dekoratsiya, 3D zal va 360°, Xodimlar, Tug‘ilgan kun CRM. Kabinetda “Tariflar” (to‘lov devori) va “Kassa” bo‘limlari yo‘q."],
        ["Xodimlar va Oshxona ekrani", "Hostes, ofitsiant, oshpaz, menejer rollari. Oshpaz faqat Oshxona ekranini (KDS) ko‘radi; taom tayyor bo‘lsa, ofitsiantda “Tayyor — Stol #N” chiqadi va u “Olib chiqildi ✓” bilan yopadi. Stop-listni faqat egasi, menejer va oshpaz o‘zgartiradi."],
        ["Yetkazib berish va kuryerlar", "Kuryer smenasi (onlayn/oflayn, GPS), buyurtma eng yaqin kuryerga taklif qilinadi, topshirishda 4 xonali PIN, kuryer daromadi kun / hafta / oy kesimida."],
        ["Promo-kodlar — faqat admin", "Promo-kodlarni faqat platforma administratori yaratadi va ular platforma hisobidan moliyalashtiriladi (byudjet, bitta Telegram akkauntga bir marta). Restoran egasi promo-kod yaratmaydi."],
        ["Avans va chek", "Bron avansi Click orqali bir bosishda yoki kartaga o‘tkazma; hisob: jami, to‘langan, qolgan summa."],
        ["Interfeys", "Tungi / kunduzgi rejim, rolga qarab pastki menyu, UZ | RU | EN tillari bir zumda almashadi."],
      ],
    },
    s2: {
      h: "2. Narxlar va monetizatsiya",
      cols: ["Bosqich", "Model", "Narx", "Holat / qachon"],
      rows: [
        ["Hozir — ishga tushirish", "Bepul ulanish", "0 so‘m / oy", "Barcha imkoniyatlar ochiq; egasi kabinetida tariflar va to‘lov devori yo‘q"],
        ["2–3-bosqich — kengayish (reja)", "Start", `${start} / oy`, "20–30+ faol restoran va barqaror bron oqimi bo‘lgach"],
        ["2–3-bosqich — kengayish (reja)", "Business", `${business} / oy`, "Shu shart bilan"],
        ["2–3-bosqich — kengayish (reja)", "Premium", `${premium} / oy`, "Shu shart bilan"],
      ],
      tiersH: "Nega shunday",
      tiersNote: "Hozir eng muhimi — restoranlarni tez ulash, shuning uchun ulanish bepul. Hozirgi daromad — pullik xizmatlar (3D zal, 360°) va yetkazib berishdagi platforma ulushi. Start / Business / Premium obunalari restoranlar platforma orqali haqiqiy bronlarni ko‘rgach kiritiladi.",
      addonsH: "Xizmatlar va narxlar",
      addons: [
        ["3D zal — hamkor: Legend Style Design", "<b>$10 / m²</b> · hozir buyurtma qilinadi (Restoranim → 3D zal va 360°) · +998 95 330 07 00 · @Legend_Style_Design"],
        ["360° stoldan ko‘rinish", "<b>$100</b> (10 stolgacha) · <b>$200</b> (20 stolgacha) · <b>$300</b> (30 stolgacha); 30 dan ortiq har bir stol <b>+$10</b> · hozir"],
        ["Yetkazib berish (masofaga qarab)", "3 km gacha <b>10 000 so‘m</b>, har keyingi km <b>+2 500 so‘m</b>; <b>85%</b> kuryerga, <b>15%</b> platformaga · tasdiqlangan tarif; buyurtmada avtomatik hisoblash joriy etilmoqda (hozircha narxni restoran belgilaydi va u to‘liq kuryerga o‘tadi)"],
        ["Stolga gul / tort yetkazish", "3–5% komissiya · 4-bosqich"],
      ],
    },
    s3: {
      h: "3. To‘lov, ishonch va firibgarlikdan himoya",
      intro: "Eskirgan “majburiy karta ulash va jarima” sxemasi o‘rniga mahsulotda quyidagi jarayon ishlaydi:",
      items: [
        ["Click Business — bir bosishda", "Har bir restoranning o‘z Click to‘lov havolasi bor: mehmon bron avansini bir bosishda to‘laydi, pul restoranga tushadi. Zaxira yo‘l — kartaga o‘tkazma."],
        ["Avans hisobi", "Har bir bronda uchta summa: <b>total_amount</b> (jami), <b>paid_amount</b> (to‘langan), <b>remaining_amount</b> (qolgan — restoran kassasida to‘lanadi)."],
        ["Chekni Telegram’da tekshirish", "Mehmon to‘lov chekini yuklaydi; u darhol Telegram’ga “✅ Tasdiqlash / ❌ Rad etish / 🚫 Bloklash” tugmalari bilan keladi — tasdiq bir necha soniyada."],
        ["Avtomatik anti-spam bloklash", "Mehmon bronni ko‘pi bilan 1 soat oldin bekor qila oladi. 7 kunda 2 marta bekor qilish 1 bosishli bronni cheklaydi; soxta chek raqam va Telegram akkauntni butunlay bloklaydi. Stoldan “Ofitsiant chaqirish” ham 2 daqiqada bir marta yuboriladi."],
      ],
      flowH: "Mehmon uchun qanday ko‘rinadi",
      flow: ["Stol (va taomlarni) tanlaydi", "Avansni Click yoki karta orqali to‘laydi", "Chekni yuboradi — restoran Telegram’da tasdiqlaydi", "Keladi; kerak bo‘lsa stoldan ofitsiantni chaqiradi", "Qolgan summani kassada to‘laydi"],
    },
    s4: {
      h: "4. Unit-iqtisodiyot: deyarli nol doimiy xarajat",
      intro: "Doimiy xarajatlar deyarli nolga teng, shuning uchun bepul ulanish davrida ham platforma pullik xizmatlar va yetkazib berish ulushidan daromad oladi.",
      cols: ["Modda", "Bizda", "O‘rniga"],
      rows: [
        ["Kirish va bildirishnomalar", "Telegram bot: bir bosishda kirish va barcha xabarlar — <b>0 so‘m</b>", "Pullik SMS shlyuzlari (Eskiz.uz) — har bir SMS uchun to‘lov"],
        ["Restoranni ulash", "Haqiqiy stol rasmlari va zal rejasi — ishlab chiqarish xarajati <b>$0</b>", "Oldindan qimmat 3D zal modellashtirish"],
        ["3D zal va 360°", "Pullik xizmat — daromad manbai: 3D zal <b>$10 / m²</b> (Legend Style Design), 360° <b>$100–300</b>", "Hammaga bepul 3D model"],
        ["Yetkazib berish", "Masofaga qarab narx: <b>15%</b> platformaga, <b>85%</b> kuryerga", "Har bir buyurtmadan ~30% agregator komissiyasi"],
        ["To‘lovlar", "Restoranning Click havolasi: bron avansi to‘g‘ridan-to‘g‘ri restoranga; qolgani kassada", "O‘z ekvayring infratuzilmasi"],
        ["Infratuzilma", "Cloudflare + Supabase: foydalanishga qarab to‘lov", "O‘z serverlari"],
      ],
      mrrH: "Obuna tushumi 2–3-bosqichdan (Start narxida, oddiy hisob — reja)",
      mrrCols: ["Faol restoranlar", "Oylik tushum"],
      mrrNote: "Hisob: restoranlar soni × Start narxi. Hozir ulanish bepul — bu jadval 2–3-bosqichdagi reja; hozirgi daromad 3D zal / 360° xizmatlari va yetkazib berishdagi 15% ulushdan.",
    },
    s5: {
      h: "5. Bosqichma-bosqich yo‘l xaritasi",
      phases: [
        { name: "1-bosqich — Ishga tushirish", when: "1-oy · Samarqand · birinchi 10 restoran", goal: "Avval barcha test va demo restoranlarni tozalash, keyin birinchi haqiqiy restoranlarni ulash va haqiqiy bron oqimini isbotlash.", items: ["Test va demo restoranlarni tozalash — birinchi qadam", "Samarqanddagi birinchi haqiqiy restoranlarni bepul ulash", "Bron, stol QR-menyu, Oshxona ekrani va yetkazib berish — real ishda"] },
        { name: "2-bosqich — POS va avtomatlashtirish", when: "2–3-oylar · 15–30 restoran", goal: "Restoran ishiga chuqurroq kirish va qo‘l mehnatini kamaytirish.", items: ["POS integratsiyalari: Poster, iiko, R-Keeper, Jowi", "Click / Payme Merchant API — chek yuklamasdan avtomatik tasdiq", "Masofaga qarab yetkazib berish narxini buyurtmada avtomatik hisoblash"] },
        { name: "3-bosqich — Turizm va kengayish", when: "4–6-oylar · 50+ restoran", goal: "Sayyohlar oqimi va yangi daromadlar.", items: ["Turizm / Gid kabineti — gidlar va turistik guruhlar uchun bron", "Start / Business / Premium obunalari", "Sadoqat / keshbek tizimi"] },
        { name: "4-bosqich — AI Vision va ekotizim", when: "6–12-oylar · Toshkent va viloyatlar", goal: "AI va yangi shaharlar.", items: ["AI Vision — kamera orqali stollar bandligini keng joriy etish", "Toshkent va boshqa shaharlarga chiqish", "Stolga gul / tort yetkazish — 3–5% komissiya"] },
      ],
    },
    s6: {
      h: "6. Investorlar savollari",
      faq: [
        ["Restoran hozir qancha to‘laydi?", "Hozir ulanish bepul va barcha imkoniyatlar ochiq — restoran egasining kabinetida tariflar yoki to‘lov devori yo‘q. Platforma daromadi: 3D zal ($10 / m²), 360° ($100–300) va yetkazib berishdagi 15% ulush. Start / Business / Premium obunalari — 2–3-bosqichdan."],
        ["Ishga tushirish qanday tartibda?", "Avval barcha test va demo restoranlar tozalanadi — haqiqiy mehmonlar ularni ko‘rmasligi uchun. Shundan keyingina Samarqanddagi birinchi haqiqiy restoranlar ulanadi."],
        ["Mehmon hisobni stoldan so‘ray oladimi?", "Yo‘q. Mehmonlar kassada to‘laydi, shuning uchun stol QR-menyusida faqat “Ofitsiant chaqirish” tugmasi bor. Xodimlar Zakazlar ekranida “Stol #X ofitsiant chaqiryapti” xabarini oladi va bir bosishda “Bajarildi” deb yopadi."],
        ["Promo-kodlarni kim beradi?", "Faqat platforma administratori. Chegirma platforma hisobidan to‘lanadi (byudjet bilan), har bir Telegram akkaunt bitta kodni bir marta ishlatadi. Restoran egasi promo-kod yaratmaydi."],
        ["Kelmay qolish (No-Show) bilan qanday kurashasiz?", "Click yoki karta orqali avans, chek Telegram’da tekshiriladi, bekor qilish ko‘pi bilan 1 soat oldin. Mehmon 20 daqiqa kechiksa, bron “kelmadi” deb belgilanadi va stol tez bo‘shatiladi; 7 kunda 2 marta bekor qilish — cheklov, soxta chek — butunlay bloklash."],
        ["3D zal va 360° qancha turadi?", "3D zal — $10 / m², hamkorimiz Legend Style Design bajaradi (+998 95 330 07 00, @Legend_Style_Design). 360° stoldan ko‘rinish — $100 (10 stolgacha), $200 (20 stolgacha), $300 (30 stolgacha), 30 dan ortiq har bir stol +$10."],
        ["Yetkazib berish qanday hisoblanadi?", "Tasdiqlangan tarif: 3 km gacha 10 000 so‘m, har keyingi km +2 500 so‘m; 85% kuryerga, 15% platformaga. Buyurtmada avtomatik hisoblash joriy etilmoqda; hozircha yetkazib berish narxini restoran belgilaydi va u to‘liq kuryerga o‘tadi."],
        ["Nega SMS emas?", "Shlyuz (Eskiz.uz) orqali har bir SMS pul turadi. Telegram bot bir bosishda kirish va barcha xabarlarni bepul beradi, O‘zbekistondagi mehmonlar esa Telegram’dan baribir foydalanadi."],
        ["Nima ishlayapti, nima rejada?", "Ishlayapti: sayt va bot, zal rejasidan bron, guruh bron, 3D menyu va Korzinka, stol QR-menyu (Ofitsiant chaqirish), Restoranim kabineti, xodim rollari va Oshxona ekrani, yetkazib berish va kuryerlar, admin promo-kodlari, Click orqali avans, 3 til. Rejada: POS integratsiyalari (Poster, iiko, R-Keeper, Jowi), Turizm / Gid kabineti, AI Vision, obunalar, Toshkent."],
        ["Asosiy xavf nima?", "Sotuv tezligi. Shuning uchun 1-bosqich faqat Samarqandda ulash, har bir keyingi bosqich esa restoranlar soni bo‘yicha maqsadga erishilgach boshlanadi."],
      ],
    },
  };
};

export const planCopy = (lang: PlanLang) => T(lang);
export const MRR_STEPS = [1, 10, 30];

/**
 * The shared sections, in order. `wrap` gives each section its frame (the page's card or the PDF's A4 sheet);
 * everything inside is the same for both documents.
 */
export function planSections(lang: PlanLang, wrap: (inner: string, i: number) => string) {
  const t = T(lang);
  const list = (items: string[]) => `<ul>${items.map((x) => `<li>${rich(x)}</li>`).join('')}</ul>`;
  const table = (cols: string[], rows: string[][], cls = '') => `<table class="plan-t${cls ? ' ' + cls : ''}"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td>${i === 2 && cls === 'prices' ? `<b>${rich(c)}</b>` : rich(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const cards = (items: [string, string][]) => `<div class="plan-cards">${items.map(([h, p]) => `<article><b>${esc(h)}</b><p>${rich(p)}</p></article>`).join('')}</div>`;
  const sections = [
    `<h2>${esc(t.s1.h)}</h2><p>${rich(t.s1.intro)}</p><h3>${esc(t.s1.featuresH)}</h3>${cards(t.s1.features)}<h3>${esc(t.s1.stackH)}</h3><p>${rich(t.s1.stack)}</p>`,
    `<h2>${esc(t.s2.h)}</h2>${table(t.s2.cols, t.s2.rows, 'prices')}<h3>${esc(t.s2.tiersH)}</h3><p>${rich(t.s2.tiersNote)}</p><h3>${esc(t.s2.addonsH)}</h3>${table([{ uz: 'Xizmat', ru: 'Услуга', en: 'Service' }[lang], t.s2.cols[3]], t.s2.addons)}`,
    `<h2>${esc(t.s3.h)}</h2><p>${rich(t.s3.intro)}</p>${cards(t.s3.items)}<h3>${esc(t.s3.flowH)}</h3><ol class="plan-flow">${t.s3.flow.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`,
    `<h2>${esc(t.s4.h)}</h2><p>${rich(t.s4.intro)}</p>${table(t.s4.cols, t.s4.rows)}<h3>${esc(t.s4.mrrH)}</h3>${table(
      t.s4.mrrCols,
      MRR_STEPS.map((n) => [String(n), `<b>${som(n * PLANS.start.price, lang)}</b>`]),
    )}<p class="plan-note">${esc(t.s4.mrrNote)}</p>`,
    `<h2>${esc(t.s5.h)}</h2><div class="plan-phases">${t.s5.phases.map((p, i) => `<article class="plan-phase plan-phase-${i + 1}"><b>${esc(p.name)}</b><small>${esc(p.when)}</small><p>${esc(p.goal)}</p>${list(p.items)}</article>`).join('')}</div><p class="plan-note">${esc(t.doc.forecastNote)}</p>`,
    `<h2>${esc(t.s6.h)}</h2><ol class="plan-faq">${t.s6.faq.map(([q, a]) => `<li><b>${esc(q)}</b><p>${esc(a)}</p></li>`).join('')}</ol>`,
  ];
  return sections.map((s, i) => wrap(s, i)).join('');
}

/** "UZ | RU | EN" links for the page at `path`; the current language is marked. */
export const langLinks = (path: string, lang: PlanLang) =>
  `<nav class="plan-langs" aria-label="Til / Язык / Language">${PLAN_LANGS.map((l) => (l === lang ? `<b aria-current="true">${l.toUpperCase()}</b>` : `<a href="${path}?lang=${l}" hreflang="${l}">${l.toUpperCase()}</a>`)).join('')}</nav>`;
export const planHead = (lang: PlanLang) => {
  const t = T(lang);
  return { ...t.doc, pills: t.pills, rich };
};
