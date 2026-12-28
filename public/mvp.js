/*
 * SIMPLE_MVP_MODE screens (public/mvp-mode.js turns the mode on; app/mvp.ts is the server side).
 * The 3-step flow:
 *  1. home(): one hero line, a search box and the restaurant grid with simple cards (photo, name,
 *     cuisine · place, "Joy band qilish"); the featured demo "Amanda Restaurant" comes first.
 *  2. restaurant(): one page — the interactive hall / table choice on top (bookingPlan from tables.js) and
 *     the digital menu below (photo, price, "+ Qo‘shish"): book only a table, or a table with dishes.
 *  3. checkout(): the booking form of the chosen table becomes Name, Phone (+998), Time and Guests →
 *     POST /api/bookings/quick → "Bron tasdiqlandi!" with the QR pass. No card, deposit, SMS code or
 *     penalty texts in this mode.
 * restaurant.js and tables.js call these only while window.SIMPLE_MVP_MODE is on; with it off nothing here
 * runs and the full screens are used. Uses the app's own helpers (page, api, esc, state, bookingPlan).
 */
(() => {
  'use strict';
  if (!window.SIMPLE_MVP_MODE) return;
  const COPY = {
    uz: {
      hero: 'Restoranni tanlang va stolingizni 30 soniyada band qiling',
      sub: 'Zal xaritasidan stol tanlang, xohlasangiz taomlarni oldindan belgilang.',
      search: 'Restoran, oshxona yoki taom qidirish…',
      book: 'Joy band qilish',
      none: 'Hech narsa topilmadi. Boshqa so‘z bilan qidiring.',
      empty: 'Hozircha restoranlar qo‘shilmagan.',
      back: 'Restoranlar',
      hall: 'Stolni tanlang',
      hallHint: 'Sana va vaqtni belgilang, so‘ng zal xaritasidan bo‘sh stolni bosing.',
      menu: 'Menyu (ixtiyoriy)',
      menuHint: 'Faqat stol band qilishingiz mumkin yoki taomlarni oldindan tanlang — kelganingizda tayyor bo‘ladi.',
      add: '+ Qo‘shish',
      picked: 'Tanlangan taomlar',
      cartBar: 'Korzinka',
      pcs: 'ta',
      cartTitle: 'Korzinka',
      cartEmpty: 'Korzinka bo‘sh',
      cartEmptyHint: 'Restoran menyusidan (oddiy yoki 3D) taom qo‘shing.',
      toRestaurants: 'Restoranlar',
      toMenu: 'Menyuga qaytish',
      cartSubtotal: 'Taomlar',
      cartTotal: 'Jami summa',
      cartPaid: 'To‘langan',
      cartLeft: 'Qolgan summa',
      cartDepositNote: 'Oldindan to‘lov (avans) stol tanlangandan keyin to‘lov bosqichida ko‘rsatiladi: to‘liq yoki qisman to‘lash mumkin, qolgani restoranda.',
      cartGo: 'Davom etish / Bron qilish',
      cartRemove: 'O‘chirish',
      cartOther: 'Korzinkada boshqa restoran taomlari bor. Ularni o‘chirib, shu restoran taomini qo‘shaymi?',
      cartUnavailable: 'Ayrim taomlar endi mavjud emas — ular korzinkadan olib tashlandi.',
      noMenu: 'Menyu hali kiritilmagan.',
      demo: 'DEMO: namuna restoran — bron jarayonini sinab ko‘rishingiz mumkin, lekin bron haqiqiy restoranga yuborilmaydi.',
      table: 'stol',
      seats: 'kishilik',
      name: 'Ismingiz',
      phone: 'Telefon raqam',
      phoneActive: 'Hozir ishlaydigan telefon raqamingiz (Agar Telegram raqamingiz o‘chgan bo‘lsa, ishlaydiganini yozing)',
      time: 'Vaqt',
      guests: 'Mehmonlar soni',
      confirm: 'Tasdiqlash',
      sending: 'Yuborilmoqda…',
      badPhone: 'Telefon raqamni to‘liq kiriting (mamlakat kodini chapdan tanlang).',
      badUzPhone: 'Raqamni +998 XX XXX XX XX ko‘rinishida kiriting.',
      badName: 'Ismingizni kiriting.',
      done: 'Bron tasdiqlandi!',
      doneDemo: 'DEMO bron ko‘rsatildi',
      doneText: 'Restoranga Telegram orqali darhol xabar yuborildi.',
      doneQueued: 'Bron saqlandi. Restoran tez orada tasdiqlaydi.',
      doneDemoText: 'Bu namuna restoran: bron saqlanmadi va hech kimga yuborilmadi. Haqiqiy restoranlarda xuddi shunday ishlaydi.',
      pass: 'QR chipta',
      close: 'Yopish',
      helpCenter: 'Yordam markazi',
      shBack: "Orqaga",
      shTable: "Stol tanlash",
      shHall: "2D/3D Zal",
      shMenu: "Menyu",
      shDlv: "Yetkazib berish",
      cancelPick: "Bekor qilish",
      apTitle: "Tasdiq kutayotgan restoranlar",
      apNone: "Tasdiq kutayotgan restoran yo‘q.",
      apApprove: "Tasdiqlash",
      apReject: "Rad etish",
      apOpen: "Ko‘rish",
      apDone: "Saqlandi.",
      apBanner: "Bu restoran tasdiq kutmoqda.",
      apActive: "Faol — katalogda ko‘rinadi",
      apPaused: "Vaqtincha yopiq",
      apRejected: "Rad etilgan",
      apPause: "Vaqtincha yopish",
      apActivate: "Faollashtirish",
      apOwner: "Egasi",
      wzTitle: "Restoranni sozlash bosqichlari",
      wzProgress: "{n} / {t} bajarildi",
      wzSteps: ["Restoran ma’lumotlari", "Qavatlar va stollar", "Menyu", "To‘lov sozlamalari (ixtiyoriy)", "Dekoratsiya (ixtiyoriy)"],
      wzSkip: "Hozircha o‘tkazib yuborish",
      wzDone: "Bajarildi",
      wzNow: "Hozirgi qadam",
      wzLocked: "Avval oldingi qadam",
      wzNext: "Keyingi qadam →",
      wzFinish: "Tayyor",
      wzEdit: "Tahrirlash",
      wzNeedTable: "Avval kamida 1 ta stol qo‘shing va saqlang.",
      wzNeedMenu: "Avval menyuga kamida 1 ta taom qo‘shing va saqlang.",
      wzAll: "Restoran to‘liq sozlandi! Admin tasdiqlagach katalogda ko‘rinadi.",
      wzLockedHint: "Bu qadam oldingi qadam bajarilgach ochiladi.",
      usCourierOff: "Yetkazib berishni to‘xtatish",
      usCourierOn: "Yetkazib berishga ruxsat",
      usBirth: "Tug‘ilgan sanani tiklash",
      usBirthAsk: "Mijozning tug‘ilgan sanasi o‘chirilsinmi? U sanani qayta bir marta kiritadi.",
      lbTitle: "Restoranlar reytingi (Top-3)",
      lbMine: "Sizning restoraningiz: #{n} o‘rinda ({t} ta restoran ichida)",
      lbMineTop: "Sizning restoraningiz Top-3 da: #{n} o‘rin!",
      lbMineNone: "Restoraningiz reytingga birinchi yakunlangan zakazdan keyin kiradi.",
      lbEmpty: "Reyting hali shakllanmagan.",
      lbServed: "{n} ta zakaz",
      lbNote: "Reyting: bajarilgan zakazlar × o‘rtacha baho.",
      psTitle: "Platforma statistikasi",
      psRevenue: "Umumiy tushum (barcha restoranlar)",
      psBookings: "Bronlar",
      psDelivery: "Yetkazib berishlar",
      psOrders: "Zakazlar",
      psRank: "Barcha restoranlar reytingi",
      psCols: ["#", "Restoran", "Reyting", "Zakazlar", "Tushum"],
      psNone: "Hali faol restoran yo‘q.",
      usTitle: "Foydalanuvchilar",
      usSearch: "Ism, email yoki telefon bo‘yicha qidirish…",
      usRole: "Rol",
      usRoles: {"customer": "Mijoz (client)", "restaurant_owner": "Restoran egasi (owner)", "courier": "Kuryer", "florist": "Gulchi", "admin": "Super admin"},
      usAdminNote: "Super admin huquqini faqat asosiy administrator beradi.",
      usAdminAsk: "{n} ga SUPER ADMIN huquqi berilsinmi?\nU barcha restoranlar, foydalanuvchilar, pullar va sozlamalarni boshqara oladi.\n\nTasdiqlash uchun ADMIN deb yozing:",
      usAdminMain: "(asosiy admin)",
      usAdminGrantNote: "Super admin huquqini berish yoki olish: rolni tanlang va ADMIN deb yozib tasdiqlang. Har bir o‘zgarish jurnalga yoziladi.",
      usStatus: {"active": "Faol", "suspended": "Bloklangan"},
      usBlock: "Bloklash",
      usUnblock: "Blokdan chiqarish",
      usSaved: "Saqlandi.",
      usNone: "Hech kim topilmadi.",
      usYou: "(siz)",
      bnTitle: "Qora ro‘yxat",
      bnNone: "Qora ro‘yxat bo‘sh.",
      bnUnban: "Blokdan chiqarish",
      bnStrikes: "Ketma-ket bekor qilishlar (7 kun)",
      bnClear: "Tozalash",
      bnAdd: "Raqamni bloklash",
      bnReason: "Sabab (ixtiyoriy)",
      bnPhone: "Telefon",
      bnTg: "Telegram",
      onTitle: "Ish holati",
      onOn: "Onlayn — buyurtmalar Telegram’ga keladi",
      onOff: "Oflayn — buyurtma kelmaydi",
      onGoOn: "Onlayn bo‘lish",
      onGoOff: "Oflayn bo‘lish",
      onHint: "Onlayn bo‘lsangiz, yangi yetkazish Telegram’da 10 soniyalik taklif bo‘lib keladi.",
      adLinks: "Admin vositalari",
      adBlog: "Blog",
      adPdf: "Biznes-reja (PDF)",
      adInv: "Investorlar sahifasi",
      adAi: "AI holati",
      stTitle: "Statistika",
      stToday: "Bugun",
      stWeek: "Hafta (7 kun)",
      stMonth: "Oy (30 kun)",
      stRevenue: "Umumiy tushum",
      stRevenueSub: "Avanslar {a} · Yakunlangan zakazlar {o}",
      stSrcT: "Tushum manbalari",
      stSrcBook: "Bron",
      stSrcDel: "Yetkazib berish",
      stSrcWalk: "Offline kassa",
      stSrcWalkN: "{n} ta chek",
      stPayT: "Kassa to‘lovlari",
      stCash: "Naqd",
      stCard: "Karta",
      stTransfer: "O‘tkazma",
      stOnline: "Onlayn",
      stCount: "Zakazlar soni",
      stCountSub: "Bron {b} · Yetkazib berish {o}",
      stPending: "Tasdiq kutmoqda: {n} →",
      stRating: "O‘rtacha reyting",
      stReviewsN: "{n} ta sharh",
      stNoRating: "Hali baho yo‘q",
      stTop: "Eng ko‘p sotilgan taomlar",
      stTopEmpty: "Bu davrda hali sotilgan taom yo‘q.",
      stQty: "{n} ta",
      stReviews: "Mijozlar reytingi va sharhlari",
      stReviewsEmpty: "Hali sharhlar yo‘q — birinchi mehmonlaringiz baho qoldirgach shu yerda ko‘rinadi.",
      stEmpty: {"today": "Bugun hali zakazlar yo‘q", "week": "Bu hafta hali zakazlar yo‘q", "month": "Bu oy hali zakazlar yo‘q"},
      stEmptySub: "Restoran sahifangiz tayyor bo‘lsa, mehmonlar bron va buyurtma bera boshlaydi.",
      stNoRest: "Hali restoraningiz yo‘q",
      stAddRest: "Restoran qo‘shish",
      stNote: "Tushum: to‘langan avanslar + yakunlangan zakazlar. Restoranda to‘langan qolgan summa kirmaydi.",
      stLoadFail: "Statistikani yuklab bo‘lmadi. Qayta urinib ko‘ring.",
      eta: "Taxminiy yetkazish",
      track: "Buyurtmani kuzatish",
      myOrders: "Yetkazib berish buyurtmalarim",
      oStatus: {"pending": "Restoran tasdig‘ini kutmoqda", "confirmed": "Tayyorlanmoqda / yo‘lda", "completed": "Yetkazildi", "cancelled": "Bekor qilingan"},
      enter: "Menyu va xizmatlar",
      howTitle: "Qanday xizmat kerak?",
      dineT: "Restoranda o‘tiraman",
      dineS: "Stol bron qilish, taomni oldindan tanlash",
      dlvT: "Yetkazib bering",
      dlvS: "Taomni uyingizgacha olib kelamiz",
      dlvSoon: "Bu restoranda hozircha yo‘q",
      dineBanner: "Restoranda kutib olamiz",
      dineBannerS: "Taomlaringiz siz kelgan vaqtga tayyor turadi. Keyingi qadam — zal xaritasidan qulay stolni tanlash.",
      dlvBanner: "Eshigingizgacha yetkazamiz",
      dlvBannerS: "Issiq holda, restoranning o‘z kuryeri orqali. To‘lov — taom qo‘lingizga yetganda.",
      dineGo: "Stol tanlash va bron qilish →",
      tagDine: "Bron",
      tagDlv: "Yetkazib berish",
      modeDine: "Joy band qilish",
      modeDelivery: "Yetkazib berish",
      deliveryHint: "Taomlarni Korzinkaga qo‘shing — manzil, telefon va to‘lov Korzinkada.",
      deliveryFee: "Yetkazish",
      deliveryTime: "Yetkazish vaqti",
      min: "daq",
      dlvName: "Ismingiz",
      dlvAddress: "Yetkazish manzili",
      dlvAddressPh: "Ko‘cha, uy, podyezd, qavat, xonadon",
      dlvPin: "Joylashuvimni qo‘shish",
      dlvPinned: "Joylashuv qo‘shildi",
      dlvPinFail: "Joylashuvni olib bo‘lmadi — manzilni yozing.",
      dlvComment: "Izoh (ixtiyoriy)",
      dlvCommentPh: "Masalan: domofon 45, achchiq bo‘lmasin",
      dlvPay: "To‘lov yetkazilganda: naqd yoki karta.",
      dlvSend: "Buyurtma berish",
      dlvSending: "Yuborilmoqda…",
      dlvDone: "Buyurtma restoranga yuborildi!",
      dlvDoneHint: "Restoran tasdiqlagach siz bilan bog‘lanadi. Buyurtma Profilda ko‘rinadi.",
      dlvDemo: "DEMO: buyurtma haqiqiy restoranga yuborilmadi.",
      dlvOff: "Bu restoran hozircha yetkazib bermaydi — faqat joy band qilish.",
      dlvPhoneBad: "Telefon raqamini to‘liq kiriting.",
      ownerTab: "Restoranim — boshqaruv",
      adminTab: "Admin panel",
      ownerLogin: "Restoran egasimisiz? Kirish",
      partner: "Restoraningizni qo‘shing",
      view3d: '3D ko‘rinish',
      book3d: 'Interaktiv 3D menyu',
      menuList: 'Oddiy menyu',
      menu3dBtn: '3D menyu',
      book3dSub: 'Varaqlab ko‘ring va taom qo‘shing',
      book3dFail: '3D menyuni ochib bo‘lmadi.',
      book3dWait: '3D menyu tayyorlanmoqda…',
      loading3d: '3D model yuklanmoqda…',
      hint3d: 'Barmoq bilan aylantiring, ikki barmoq bilan kattalashtiring.',
      fail3d: '3D model hozir ochilmadi — taom rasmi ko‘rsatildi.',
      tablesSel: (list, seats) => `Tanlangan stollar: ${list} (Jami: ${seats} o‘rin)`,
      addMore: 'Katta guruhmisiz? Zal rejasidan yana bo‘sh stolni tanlang — u ham shu bronga qo‘shiladi.',
      removeTable: 'Olib tashlash',
      logout: 'Chiqish',
      themeLight: 'Kunduzgi rejim',
      themeDark: 'Tungi rejim',
      payMinErr: (m) => `Minimal oldindan to‘lov summasi — ${m} so‘m`,
      payMaxErr: (m) => `Maksimal summa — ${m} so‘m (jami hisob)`,
      payTitle: 'Oldindan to‘lov (Card Transfer)',
      onlineAuto: 'Click yoki Payme orqali to‘lasangiz, bron o‘zi tasdiqlanadi, chek yuborish shart emas.',
      payWhyOnline: 'Restoran oldindan to‘lovni so‘raydi (yoki taomlar oldindan buyurtma qilingan). Click yoki Payme orqali to‘lang — to‘lov o‘tishi bilan bron o‘zi tasdiqlanadi, chek yuborish shart emas.',
      payWhy: 'Restoran oldindan to‘lovni so‘raydi (yoki taomlar oldindan buyurtma qilingan). Pulni quyidagi kartaga o‘tkazing va chek rasmini yuklang — tekshirilgach stolingiz tasdiqlanadi.',
      payAmount: 'O‘tkaziladigan summa',
      payCard: 'Karta raqami',
      payHolder: 'Karta egasi',
      payCopy: 'Kartani nusxalash (Copy)',
      clickPay: 'Click orqali to‘lash',
      retPaid: 'To‘lov qabul qilindi! Joyingiz muvaffaqiyatli band qilindi.',
      retWait: 'To‘lov tekshirilmoqda — chek tasdiqlanishi bilan joyingiz band qilinadi',
      retOnline: 'To‘lov tekshirilmoqda, bir necha soniya kuting. To‘lamagan bo‘lsangiz, to‘lovni yakunlang.',
      retUpload: 'Click chekini yuklash',
      retSent: 'Chek yuborilgan, tekshiruv natijasi shu yerda va Telegram’da chiqadi.',
      retOtherBrowser: 'To‘lovni yakunlash uchun bron qilgan brauzeringizda “Bronlarim” sahifasini oching.',
      retCancelled: 'Bu bron bekor qilingan yoki to‘lov vaqti tugagan.',
      clickHint: 'Click ilovasi restoran nomi va summa bilan ochiladi. To‘lagach, chek skrinshotini pastga yuklang.',
      payCardOr: 'Yoki karta raqamiga o‘tkazing',
      payCopied: 'Nusxalandi ✓',
      payUntil: (t) => `Stol ${t} gacha ushlab turiladi — shu vaqtgacha to‘lang, aks holda bo‘shatiladi.`,
      payFile: 'Chek skrinshoti (ixtiyoriy)',
      paySend: 'To‘lov qildim',
      paySending: 'Yuborilmoqda…',
      payNoFile: 'Avval chek rasmini tanlang.',
      paySent: 'Chek yuborildi! Tekshirilgach stolingiz tasdiqlanadi va restoranga xabar boradi.',
      payTgHint: 'Natijani Telegram’da olish uchun:',
      openReceipt: 'Chek va QR-kodni ko‘rish',
      openPass: 'QR-kodni ochish',
      payUpload: 'To‘lovni yakunlash',
      payChoose: 'Qancha to‘laysiz?',
      payFull: 'To‘liq summa (100%)',
      payAdvance: 'Avans (depozit)',
      payCustom: 'Boshqa summa',
      payNow: 'Hozir o‘tkaziladi',
      payRest: 'Restoranda to‘lanadi',
      payRange: (a, b) => `${a} – ${b} so‘m oralig‘ida`,
      payBad: 'Summa ruxsat etilgan oraliqda emas.',
      bal: ['Jami hisob', 'Oldindan to‘langan', 'Restoranda qolgan to‘lov'],
      dep: { pending: 'To‘lov kutilmoqda', p2p_wait: 'To‘lov kutilmoqda', p2p_review: 'Chek tekshirilmoqda', p2p_paid: 'Oldindan to‘langan', paid: 'Oldindan to‘langan', p2p_fake: 'Chek rad etildi', expired: 'To‘lanmagani uchun bekor qilindi', refunded: 'Pul qaytarildi', refund_due: 'Pul qaytarilmoqda' },
      payLeft: (t) => `To‘lov uchun qolgan vaqt: ${t} — vaqt tugasa bron avtomatik bekor qilinadi`,
      payGone: 'To‘lov vaqti tugadi — bron avtomatik bekor qilinadi.',
      callRest: 'Restoranga qo‘ng‘iroq',
      onlineTitle: 'Onlayn to‘lov',
      soon: 'Tez orada',
      onlineWait: 'To‘lov sahifasi ochilmoqda…',
      helpTg: 'Yordam (Telegram)',
      refundRule: 'Diqqat: oldindan to‘langan zaklad qaytarilmaydi — bronni bekor qilsangiz yoki kelmasangiz ham. Zaklad restoranda yakuniy hisobdan ayiriladi.',
      refundOut: { refunded: 'Bron bekor qilindi. To‘lov avtomatik qaytarildi.', refund_due: 'Bron bekor qilindi. To‘lovni qaytarish rasmiylashtirilmoqda — administrator bog‘lanadi.', kept: 'Bron bekor qilindi. Oldindan to‘langan zaklad qaytarilmaydi.', none: '' },
      lateCancel: (p) => `Bron vaqtiga 1 soatdan kam qoldi. Bekor qilish uchun restoran admini bilan bog‘laning: ${p || 'restoran telefoni'}`,
      guestsShort: 'kishi',
      sum: 'so‘m',
      booking: 'Band qilinmoqda…',
      doneOk: 'Joyingiz muvaffaqiyatli band qilindi!',
      getPass: 'Telegram’da chiptani olish',
      passHint: 'Bir bosishda botni oching — bron chiptasi va restoran tasdig‘i Telegram’ga keladi.',
      near: ['Yaqin restoranlar', 'Joylashuv aniqlanmoqda…', 'Sizga eng yaqinlari birinchi turibdi.', 'Joylashuv taxminiy aniqlandi, masofa farq qilishi mumkin.', 'Joylashuvga ruxsat berilmagan. Brauzer yoki telefon sozlamalarida shu sayt uchun joylashuvni yoqing va tugmani qayta bosing.', 'Joylashuvni aniqlab bo‘lmadi. Telefonda GPS yoqilganini tekshirib, qayta urinib ko‘ring.', 'Bu qurilma joylashuvni aniqlay olmaydi.', 'yo‘l bo‘ylab', 'to‘g‘ri chiziqda', 'Masofa mashina yo‘li bo‘ylab hisoblangan. Yo‘llar:'],
      tabs: [['all', 'Barchasi'], ['national', 'Milliy taomlar'], ['europe', 'Yevropa'], ['fast', 'Fast-food']],
      tgBook: 'Telegram orqali band qilish',
      bookNow: 'Joyni band qilish',
      tgNote: 'Ism va telefon Telegram’dan olinadi — hech narsa yozish shart emas.',
      tgWait: 'Telegram’da “Start”, keyin “ Raqamni yuborish” tugmasini bosing. Shu sahifa o‘zi davom etadi.',
      tgOpen: 'Telegram’ni ochish',
      tgFail: 'Telegram orqali kirish tugamadi. Qayta urinib ko‘ring.',
      profBtn: 'Profil / Bronlarim',
      profTitle: 'Profilim',
      profName: 'Ism',
      profPhone: 'Telefon',
      tgLinked: 'Telegram ulangan',
      tgNotLinked: 'Telegram ulanmagan',
      tgConnect: 'Telegram’ni ulash (1 bosish)',
      profGuest: 'Bron qilganingizdan keyin bronlaringiz shu yerda chiqadi — parol shart emas. Boshqa qurilmada ko‘rish uchun Telegram’ni ulang.',
      profSave: 'Saqlash',
      profSaved: 'Saqlandi ✓',
      bkTitle: 'Bronlarim',
      bkActive: 'Faol bronlar',
      bkPast: 'O‘tgan bronlar',
      bkNone: 'Hozircha bron yo‘q.',
      bkFind: 'Restoran tanlash',
      bkCancel: 'Bekor qilish',
      bkCancelAsk: 'Bu bronni bekor qilasizmi?',
      bkCancelPaid: 'Oldindan to‘langan zaklad qaytarilmaydi. Baribir bronni bekor qilasizmi?',
      bkDishes: 'Taomlar',
      st: { pending: 'Tasdiq kutilmoqda', confirmed: 'Tasdiqlangan', cancelled: 'Bekor qilingan', rejected: 'Joy band', completed: 'Yakunlangan', no_show: 'Kelinmagan', seated: 'Joyida' },
      close: 'Yopish',
      tgPhone: 'Telegram botda “ Raqamni yuborish” tugmasini bosing, so‘ng qayta urinib ko‘ring.',
      reserved: (t, n, time) => `${t}-stol ${n} uchun soat ${time} ga band qilindi`,
      tgSent: 'Bron tafsilotlari va QR chipta Telegram’ingizga yuborildi. Restoran tasdiqlaganda Telegram’da xabar olasiz.',
      tgQueued: 'Bron saqlandi. Restoran tasdiqlaganda Telegram’da xabar olasiz.',
    },
    ru: {
      hero: 'Выберите ресторан и забронируйте стол за 30 секунд',
      sub: 'Выберите стол на схеме зала и, если хотите, блюда заранее.',
      search: 'Ресторан, кухня или блюдо…',
      book: 'Забронировать стол',
      none: 'Ничего не найдено. Попробуйте другой запрос.',
      empty: 'Пока рестораны не добавлены.',
      back: 'Рестораны',
      hall: 'Выберите стол',
      hallHint: 'Укажите дату и время, затем нажмите свободный стол на схеме зала.',
      menu: 'Меню (по желанию)',
      menuHint: 'Можно забронировать только стол или выбрать блюда заранее — они будут готовы к вашему приходу.',
      add: '+ Добавить',
      picked: 'Выбранные блюда',
      cartBar: 'Корзина',
      pcs: 'шт',
      cartTitle: 'Корзина',
      cartEmpty: 'Корзина пуста',
      cartEmptyHint: 'Добавьте блюда из меню ресторана (обычного или 3D).',
      toRestaurants: 'Рестораны',
      toMenu: 'Назад к меню',
      cartSubtotal: 'Блюда',
      cartTotal: 'Итого',
      cartPaid: 'Оплачено',
      cartLeft: 'Осталось',
      cartDepositNote: 'Предоплата (аванс) будет показана на шаге оплаты после выбора стола: можно оплатить полностью или частично, остальное — в ресторане.',
      cartGo: 'Продолжить / Забронировать',
      cartRemove: 'Удалить',
      cartOther: 'В корзине блюда другого ресторана. Удалить их и добавить это блюдо?',
      cartUnavailable: 'Некоторые блюда больше недоступны — они удалены из корзины.',
      noMenu: 'Меню ещё не добавлено.',
      demo: 'DEMO: пример ресторана — бронирование можно попробовать, но бронь не отправляется в настоящий ресторан.',
      table: 'стол',
      seats: 'мест',
      name: 'Ваше имя',
      phone: 'Номер телефона',
      phoneActive: 'Ваш рабочий номер телефона (если номер в Telegram уже не работает, укажите действующий)',
      time: 'Время',
      guests: 'Гостей',
      confirm: 'Подтвердить',
      sending: 'Отправка…',
      badPhone: 'Введите номер полностью (код страны — слева).',
      badUzPhone: 'Введите номер в формате +998 XX XXX XX XX.',
      badName: 'Введите ваше имя.',
      done: 'Бронь подтверждена!',
      doneDemo: 'DEMO-бронь показана',
      doneText: 'Ресторан сразу получил уведомление в Telegram.',
      doneQueued: 'Бронь сохранена. Ресторан скоро подтвердит её.',
      doneDemoText: 'Это пример ресторана: бронь не сохранена и никуда не отправлена. В настоящих ресторанах всё работает так же.',
      pass: 'QR-пропуск',
      close: 'Закрыть',
      helpCenter: 'Центр помощи',
      shBack: "Назад",
      shTable: "Выбрать стол",
      shHall: "2D/3D зал",
      shMenu: "Меню",
      shDlv: "Доставка",
      cancelPick: "Отмена",
      apTitle: "Рестораны на проверке",
      apNone: "Ресторанов на проверке нет.",
      apApprove: "Одобрить",
      apReject: "Отклонить",
      apOpen: "Открыть",
      apDone: "Сохранено.",
      apBanner: "Этот ресторан ждёт одобрения.",
      apActive: "Активен — виден в каталоге",
      apPaused: "Временно закрыт",
      apRejected: "Отклонён",
      apPause: "Временно закрыть",
      apActivate: "Активировать",
      apOwner: "Владелец",
      wzTitle: "Шаги настройки ресторана",
      wzProgress: "Выполнено: {n} из {t}",
      wzSteps: ["Данные ресторана", "Этажи и столы", "Меню", "Настройки оплаты (необязательно)", "Декор (необязательно)"],
      wzSkip: "Пропустить пока",
      wzDone: "Выполнено",
      wzNow: "Текущий шаг",
      wzLocked: "Сначала предыдущий шаг",
      wzNext: "Следующий шаг →",
      wzFinish: "Готово",
      wzEdit: "Изменить",
      wzNeedTable: "Сначала добавьте и сохраните хотя бы 1 стол.",
      wzNeedMenu: "Сначала добавьте в меню хотя бы 1 блюдо и сохраните.",
      wzAll: "Ресторан полностью настроен! После одобрения админом он появится в каталоге.",
      wzLockedHint: "Этот шаг откроется после предыдущего.",
      usCourierOff: "Запретить доставку",
      usCourierOn: "Разрешить доставку",
      usBirth: "Сбросить дату рождения",
      usBirthAsk: "Удалить дату рождения клиента? Он сможет ввести её ещё раз.",
      lbTitle: "Рейтинг ресторанов (Топ-3)",
      lbMine: "Ваш ресторан: #{n} место (из {t})",
      lbMineTop: "Ваш ресторан в Топ-3: #{n} место!",
      lbMineNone: "Ресторан попадёт в рейтинг после первого выполненного заказа.",
      lbEmpty: "Рейтинг пока не сформирован.",
      lbServed: "{n} заказов",
      lbNote: "Рейтинг: выполненные заказы × средняя оценка.",
      psTitle: "Статистика платформы",
      psRevenue: "Общая выручка (все рестораны)",
      psBookings: "Брони",
      psDelivery: "Доставки",
      psOrders: "Заказы",
      psRank: "Рейтинг всех ресторанов",
      psCols: ["#", "Ресторан", "Рейтинг", "Заказы", "Выручка"],
      psNone: "Активных ресторанов пока нет.",
      usTitle: "Пользователи",
      usSearch: "Поиск по имени, email или телефону…",
      usRole: "Роль",
      usRoles: {"customer": "Клиент", "restaurant_owner": "Владелец ресторана", "courier": "Курьер", "florist": "Флорист", "admin": "Супер-админ"},
      usAdminNote: "Права супер-админа выдаёт только главный администратор.",
      usAdminAsk: "Дать {n} права СУПЕР-АДМИНА?\nОн сможет управлять всеми ресторанами, пользователями, деньгами и настройками.\n\nДля подтверждения введите ADMIN:",
      usAdminMain: "(главный админ)",
      usAdminGrantNote: "Выдать или снять права супер-админа: выберите роль и подтвердите словом ADMIN. Каждое изменение записывается в журнал.",
      usStatus: {"active": "Активен", "suspended": "Заблокирован"},
      usBlock: "Заблокировать",
      usUnblock: "Разблокировать",
      usSaved: "Сохранено.",
      usNone: "Никого не найдено.",
      usYou: "(вы)",
      bnTitle: "Чёрный список",
      bnNone: "Чёрный список пуст.",
      bnUnban: "Разблокировать",
      bnStrikes: "Повторные отмены (7 дней)",
      bnClear: "Очистить",
      bnAdd: "Заблокировать номер",
      bnReason: "Причина (необязательно)",
      bnPhone: "Телефон",
      bnTg: "Telegram",
      onTitle: "Статус работы",
      onOn: "Онлайн — заказы приходят в Telegram",
      onOff: "Офлайн — заказы не приходят",
      onGoOn: "Выйти онлайн",
      onGoOff: "Уйти офлайн",
      onHint: "В онлайне новая доставка приходит в Telegram как предложение на 10 секунд.",
      adLinks: "Инструменты админа",
      adBlog: "Блог",
      adPdf: "Бизнес-план (PDF)",
      adInv: "Страница инвесторов",
      adAi: "Статус AI",
      stTitle: "Статистика",
      stToday: "Сегодня",
      stWeek: "Неделя (7 дней)",
      stMonth: "Месяц (30 дней)",
      stRevenue: "Общая выручка",
      stRevenueSub: "Авансы {a} · Завершённые заказы {o}",
      stSrcT: "Источники выручки",
      stSrcBook: "Брони",
      stSrcDel: "Доставка",
      stSrcWalk: "Офлайн касса",
      stSrcWalkN: "чеков: {n}",
      stPayT: "Оплаты в кассе",
      stCash: "Наличные",
      stCard: "Карта",
      stTransfer: "Перевод",
      stOnline: "Онлайн",
      stCount: "Количество заказов",
      stCountSub: "Брони {b} · Доставка {o}",
      stPending: "Ждут подтверждения: {n} →",
      stRating: "Средний рейтинг",
      stReviewsN: "{n} отзывов",
      stNoRating: "Оценок пока нет",
      stTop: "Самые продаваемые блюда",
      stTopEmpty: "За этот период блюд ещё не продано.",
      stQty: "{n} шт",
      stReviews: "Рейтинг и отзывы гостей",
      stReviewsEmpty: "Отзывов пока нет — они появятся здесь после первых гостей.",
      stEmpty: {"today": "Сегодня заказов пока нет", "week": "За неделю заказов пока нет", "month": "За месяц заказов пока нет"},
      stEmptySub: "Когда страница ресторана готова, гости начинают бронировать и заказывать.",
      stNoRest: "У вас пока нет ресторана",
      stAddRest: "Добавить ресторан",
      stNote: "Выручка: оплаченные авансы + завершённые заказы. Остаток, оплаченный в ресторане, не учитывается.",
      stLoadFail: "Не удалось загрузить статистику. Попробуйте ещё раз.",
      eta: "Примерное время доставки",
      track: "Отследить заказ",
      myOrders: "Мои заказы с доставкой",
      oStatus: {"pending": "Ждёт подтверждения ресторана", "confirmed": "Готовится / в пути", "completed": "Доставлен", "cancelled": "Отменён"},
      enter: "Меню и услуги",
      howTitle: "Как вам удобнее?",
      dineT: "Посижу в ресторане",
      dineS: "Бронь стола, блюда заранее",
      dlvT: "Доставьте мне",
      dlvS: "Привезём блюда к вашей двери",
      dlvSoon: "В этом ресторане пока нет",
      dineBanner: "Ждём вас в ресторане",
      dineBannerS: "Блюда будут готовы к вашему приходу. Следующий шаг — выбрать удобный стол на плане зала.",
      dlvBanner: "Доставим до двери",
      dlvBannerS: "Горячим, курьером ресторана. Оплата — когда заказ у вас в руках.",
      dineGo: "Выбрать стол и забронировать →",
      tagDine: "Бронь",
      tagDlv: "Доставка",
      modeDine: "Бронь столика",
      modeDelivery: "Доставка",
      deliveryHint: "Добавьте блюда в корзину — адрес, телефон и оплата в корзине.",
      deliveryFee: "Доставка",
      deliveryTime: "Время доставки",
      min: "мин",
      dlvName: "Ваше имя",
      dlvAddress: "Адрес доставки",
      dlvAddressPh: "Улица, дом, подъезд, этаж, квартира",
      dlvPin: "Добавить мою геолокацию",
      dlvPinned: "Геолокация добавлена",
      dlvPinFail: "Не удалось получить геолокацию — укажите адрес.",
      dlvComment: "Комментарий (необязательно)",
      dlvCommentPh: "Например: домофон 45, не острое",
      dlvPay: "Оплата при получении: наличные или карта.",
      dlvSend: "Оформить доставку",
      dlvSending: "Отправляем…",
      dlvDone: "Заказ отправлен в ресторан!",
      dlvDoneHint: "После подтверждения ресторан свяжется с вами. Заказ виден в профиле.",
      dlvDemo: "DEMO: заказ не отправлен в настоящий ресторан.",
      dlvOff: "Этот ресторан пока не доставляет — только бронь столика.",
      dlvPhoneBad: "Введите номер телефона полностью.",
      ownerTab: "Мой ресторан — управление",
      adminTab: "Админ-панель",
      ownerLogin: "Владелец ресторана? Войти",
      partner: "Добавьте свой ресторан",
      view3d: '3D-просмотр',
      book3d: 'Интерактивное 3D-меню',
      menuList: 'Обычное меню',
      menu3dBtn: '3D-меню',
      book3dSub: 'Листайте и добавляйте блюда',
      book3dFail: 'Не удалось открыть 3D-меню.',
      book3dWait: 'Готовим 3D-меню…',
      loading3d: 'Загружаем 3D-модель…',
      hint3d: 'Вращайте пальцем, приближайте двумя пальцами.',
      fail3d: '3D-модель сейчас не открылась — показано фото блюда.',
      tablesSel: (list, seats) => `Выбранные столы: ${list} (Всего: ${seats} мест)`,
      addMore: 'Большая компания? Выберите на схеме зала ещё свободный стол — он добавится в эту бронь.',
      removeTable: 'Убрать',
      logout: 'Выйти',
      themeLight: 'Светлая тема',
      themeDark: 'Тёмная тема',
      payMinErr: (m) => `Минимальная предоплата — ${m} сум`,
      payMaxErr: (m) => `Максимум — ${m} сум (весь счёт)`,
      payTitle: 'Предоплата (перевод на карту)',
      onlineAuto: 'При оплате через Click или Payme бронь подтвердится сама, чек отправлять не нужно.',
      payWhyOnline: 'Ресторан просит предоплату (или блюда заказаны заранее). Оплатите через Click или Payme — бронь подтвердится сама сразу после оплаты, чек отправлять не нужно.',
      payWhy: 'Ресторан просит предоплату (или заказаны блюда заранее). Переведите сумму на карту ниже и загрузите снимок чека — после проверки столик будет подтверждён.',
      payAmount: 'Сумма перевода',
      payCard: 'Номер карты',
      payHolder: 'Владелец карты',
      payCopy: 'Скопировать карту',
      clickPay: 'Оплатить через Click',
      retPaid: 'Оплата получена! Ваш стол забронирован.',
      retWait: 'Оплата проверяется — стол будет закреплён, как только чек подтвердят',
      retOnline: 'Проверяем оплату, подождите несколько секунд. Если вы ещё не оплатили, завершите оплату.',
      retUpload: 'Загрузить чек Click',
      retSent: 'Чек отправлен, результат появится здесь и в Telegram.',
      retOtherBrowser: 'Чтобы загрузить чек, откройте «Мои брони» в браузере, где делали бронь.',
      retCancelled: 'Эта бронь отменена или время оплаты истекло.',
      clickHint: 'Откроется приложение Click с рестораном и суммой. После оплаты загрузите снимок чека ниже.',
      payCardOr: 'Или переведите на карту',
      payCopied: 'Скопировано ✓',
      payUntil: (t) => `Столик держится до ${t} — оплатите до этого времени, иначе он освободится.`,
      payFile: 'Скриншот чека (необязательно)',
      paySend: 'Я оплатил',
      paySending: 'Отправляем…',
      payNoFile: 'Сначала выберите снимок чека.',
      paySent: 'Чек отправлен! После проверки столик подтвердят, а ресторан получит уведомление.',
      payTgHint: 'Чтобы получить ответ в Telegram:',
      openReceipt: 'Чек и QR-код',
      openPass: 'Открыть QR-код',
      payUpload: 'Завершить оплату',
      payChoose: 'Сколько оплатите сейчас?',
      payFull: 'Полная сумма (100%)',
      payAdvance: 'Аванс (депозит)',
      payCustom: 'Другая сумма',
      payNow: 'Переводите сейчас',
      payRest: 'Оплатите в ресторане',
      payRange: (a, b) => `от ${a} до ${b} сум`,
      payBad: 'Сумма вне допустимого диапазона.',
      bal: ['Итого', 'Оплачено заранее', 'Оплатить в ресторане'],
      dep: { pending: 'Ждём оплату', p2p_wait: 'Ждём оплату', p2p_review: 'Чек проверяется', p2p_paid: 'Предоплата получена', paid: 'Предоплата получена', p2p_fake: 'Чек отклонён', expired: 'Отменена: не оплачена', refunded: 'Деньги возвращены', refund_due: 'Возврат оформляется' },
      payLeft: (t) => `Время на оплату: ${t} — по истечении бронь отменится автоматически`,
      payGone: 'Время оплаты истекло — бронь отменяется автоматически.',
      callRest: 'Позвонить в ресторан',
      onlineTitle: 'Онлайн-оплата',
      soon: 'Скоро',
      onlineWait: 'Открываем страницу оплаты…',
      helpTg: 'Поддержка (Telegram)',
      refundRule: 'Внимание: предоплата (залог) не возвращается — ни при отмене брони, ни при неявке. В ресторане залог вычитается из итогового счёта.',
      refundOut: { refunded: 'Бронь отменена. Оплата возвращена автоматически.', refund_due: 'Бронь отменена. Возврат оформляется — с вами свяжется администратор.', kept: 'Бронь отменена. Предоплата (залог) не возвращается.', none: '' },
      lateCancel: (p) => `До брони меньше 1 часа. Чтобы отменить, свяжитесь с администратором ресторана: ${p || 'телефон ресторана'}`,
      guestsShort: 'гост.',
      sum: 'сум',
      booking: 'Бронируем…',
      doneOk: 'Ваш столик успешно забронирован!',
      getPass: 'Получить бронь в Telegram',
      passHint: 'Откройте бота в одно касание — бронь и подтверждение ресторана придут в Telegram.',
      near: ['Рестораны рядом', 'Определяем местоположение…', 'Сначала самые близкие к вам.', 'Местоположение определено примерно, расстояние может отличаться.', 'Нет доступа к геолокации. Разрешите её для этого сайта в настройках браузера или телефона и нажмите кнопку ещё раз.', 'Не удалось определить местоположение. Проверьте, что GPS включён, и попробуйте ещё раз.', 'Это устройство не определяет местоположение.', 'по дороге', 'по прямой', 'Расстояние посчитано по автодорогам. Данные карты:'],
      tabs: [['all', 'Все'], ['national', 'Национальная кухня'], ['europe', 'Европейская'], ['fast', 'Фастфуд']],
      tgBook: 'Забронировать через Telegram',
      bookNow: 'Забронировать',
      tgNote: 'Имя и телефон берутся из Telegram — ничего вводить не нужно.',
      tgWait: 'В Telegram нажмите «Start», затем « Отправить номер». Эта страница продолжит сама.',
      tgOpen: 'Открыть Telegram',
      tgFail: 'Вход через Telegram не завершён. Попробуйте ещё раз.',
      profBtn: 'Профиль / Брони',
      profTitle: 'Мой профиль',
      profName: 'Имя',
      profPhone: 'Телефон',
      tgLinked: 'Telegram подключён',
      tgNotLinked: 'Telegram не подключён',
      tgConnect: 'Подключить Telegram (1 нажатие)',
      profGuest: 'После бронирования ваши брони появятся здесь — без пароля. Чтобы видеть их на другом устройстве, подключите Telegram.',
      profSave: 'Сохранить',
      profSaved: 'Сохранено ✓',
      bkTitle: 'Мои брони',
      bkActive: 'Активные брони',
      bkPast: 'Прошлые брони',
      bkNone: 'Пока нет броней.',
      bkFind: 'Выбрать ресторан',
      bkCancel: 'Отменить',
      bkCancelAsk: 'Отменить эту бронь?',
      bkCancelPaid: 'Предоплата (залог) не возвращается. Всё равно отменить бронь?',
      bkDishes: 'Блюда',
      st: { pending: 'Ждёт подтверждения', confirmed: 'Подтверждена', cancelled: 'Отменена', rejected: 'Мест нет', completed: 'Завершена', no_show: 'Не пришли', seated: 'На месте' },
      close: 'Закрыть',
      tgPhone: 'В боте Telegram нажмите « Отправить номер» и попробуйте снова.',
      reserved: (t, n, time) => `Стол №${t} забронирован для ${n} на ${time}`,
      tgSent: 'Детали брони и QR-билет отправлены вам в Telegram. Когда ресторан подтвердит, придёт сообщение.',
      tgQueued: 'Бронь сохранена. Когда ресторан подтвердит, придёт сообщение в Telegram.',
    },
    en: {
      hero: 'Choose a restaurant and book your table in 30 seconds',
      sub: 'Pick a table on the hall plan and, if you like, your dishes in advance.',
      search: 'Search a restaurant, cuisine or dish…',
      book: 'Book a Table',
      none: 'Nothing found. Try another search.',
      empty: 'No restaurants have been added yet.',
      back: 'Restaurants',
      hall: 'Choose your table',
      hallHint: 'Set the date and time, then tap a free table on the hall plan.',
      menu: 'Menu (optional)',
      menuHint: 'Book just a table, or pick dishes in advance — they will be ready when you arrive.',
      add: '+ Add',
      picked: 'Selected dishes',
      cartBar: 'Cart',
      pcs: 'pcs',
      cartTitle: 'Cart',
      cartEmpty: 'Your cart is empty',
      cartEmptyHint: 'Add dishes from a restaurant menu (list or 3D).',
      toRestaurants: 'Restaurants',
      toMenu: 'Back to the menu',
      cartSubtotal: 'Dishes',
      cartTotal: 'Total',
      cartPaid: 'Paid',
      cartLeft: 'Remaining',
      cartDepositNote: 'The prepayment (advance) is shown at the payment step after you pick a table: pay in full or in part, the rest at the restaurant.',
      cartGo: 'Continue / Book a table',
      cartRemove: 'Remove',
      cartOther: 'Your cart has dishes from another restaurant. Remove them and add this dish?',
      cartUnavailable: 'Some dishes are no longer available — they were removed from the cart.',
      noMenu: 'The menu has not been added yet.',
      demo: 'DEMO: a sample restaurant — try the booking flow, but the booking is not sent to a real restaurant.',
      table: 'table',
      seats: 'seats',
      name: 'Full name',
      phone: 'Phone number',
      phoneActive: 'Your phone number that works now (if your Telegram number is switched off, enter a working one)',
      time: 'Time',
      guests: 'Guests',
      confirm: 'Confirm Booking',
      sending: 'Sending…',
      badPhone: 'Enter the full phone number (pick the country code on the left).',
      badUzPhone: 'Enter the number as +998 XX XXX XX XX.',
      badName: 'Enter your name.',
      done: 'Booking Confirmed!',
      doneDemo: 'DEMO booking shown',
      doneText: 'The restaurant was notified on Telegram right away.',
      doneQueued: 'Your booking is saved. The restaurant will confirm it shortly.',
      doneDemoText: 'This is a sample restaurant: the booking was not saved or sent. Real restaurants work exactly like this.',
      pass: 'QR pass',
      close: 'Close',
      helpCenter: 'Help center',
      shBack: "Back",
      shTable: "Pick a table",
      shHall: "2D/3D hall",
      shMenu: "Menu",
      shDlv: "Delivery",
      cancelPick: "Cancel",
      apTitle: "Restaurants waiting for approval",
      apNone: "No restaurants waiting.",
      apApprove: "Approve",
      apReject: "Reject",
      apOpen: "Open",
      apDone: "Saved.",
      apBanner: "This restaurant is waiting for approval.",
      apActive: "Active — listed in the catalogue",
      apPaused: "Temporarily closed",
      apRejected: "Rejected",
      apPause: "Close temporarily",
      apActivate: "Activate",
      apOwner: "Owner",
      wzTitle: "Restaurant setup steps",
      wzProgress: "{n} of {t} done",
      wzSteps: ["Restaurant details", "Floors and tables", "Menu", "Payment settings (optional)", "Decorations (optional)"],
      wzSkip: "Skip for now",
      wzDone: "Done",
      wzNow: "Current step",
      wzLocked: "Finish the previous step",
      wzNext: "Next step →",
      wzFinish: "Finish",
      wzEdit: "Edit",
      wzNeedTable: "Add and save at least 1 table first.",
      wzNeedMenu: "Add and save at least 1 dish to the menu first.",
      wzAll: "The restaurant is fully set up! It appears in the catalogue once the admin approves it.",
      wzLockedHint: "This step opens after the previous one.",
      usCourierOff: "Stop deliveries",
      usCourierOn: "Allow deliveries",
      usBirth: "Reset birthday",
      usBirthAsk: "Remove the customer’s birthday? They can enter it once more.",
      lbTitle: "Restaurant ranking (Top 3)",
      lbMine: "Your restaurant: #{n} (of {t})",
      lbMineTop: "Your restaurant is in the Top 3: #{n}!",
      lbMineNone: "Your restaurant enters the ranking after its first completed order.",
      lbEmpty: "The ranking is not formed yet.",
      lbServed: "{n} orders",
      lbNote: "Ranking: completed orders × average rating.",
      psTitle: "Platform statistics",
      psRevenue: "Total revenue (all restaurants)",
      psBookings: "Bookings",
      psDelivery: "Deliveries",
      psOrders: "Orders",
      psRank: "All restaurants ranking",
      psCols: ["#", "Restaurant", "Rating", "Orders", "Revenue"],
      psNone: "No active restaurants yet.",
      usTitle: "Users",
      usSearch: "Search by name, email or phone…",
      usRole: "Role",
      usRoles: {"customer": "Client", "restaurant_owner": "Restaurant owner", "courier": "Courier", "florist": "Florist", "admin": "Super admin"},
      usAdminNote: "Only the main administrator grants super admin rights.",
      usAdminAsk: "Give {n} SUPER ADMIN rights?\nThey will manage all restaurants, users, money and settings.\n\nType ADMIN to confirm:",
      usAdminMain: "(main admin)",
      usAdminGrantNote: "To grant or take back super admin rights, pick the role and confirm with ADMIN. Every change is logged.",
      usStatus: {"active": "Active", "suspended": "Blocked"},
      usBlock: "Block",
      usUnblock: "Unblock",
      usSaved: "Saved.",
      usNone: "Nobody found.",
      usYou: "(you)",
      bnTitle: "Blacklist",
      bnNone: "The blacklist is empty.",
      bnUnban: "Unban",
      bnStrikes: "Repeated cancellations (7 days)",
      bnClear: "Clear",
      bnAdd: "Block a phone",
      bnReason: "Reason (optional)",
      bnPhone: "Phone",
      bnTg: "Telegram",
      onTitle: "Work status",
      onOn: "Online — orders come to Telegram",
      onOff: "Offline — no orders",
      onGoOn: "Go online",
      onGoOff: "Go offline",
      onHint: "While online, a new delivery arrives in Telegram as a 10-second offer.",
      adLinks: "Admin tools",
      adBlog: "Blog",
      adPdf: "Business plan (PDF)",
      adInv: "Investors page",
      adAi: "AI status",
      stTitle: "Statistics",
      stToday: "Today",
      stWeek: "Week (7 days)",
      stMonth: "Month (30 days)",
      stRevenue: "Total revenue",
      stRevenueSub: "Advances {a} · Completed orders {o}",
      stSrcT: "Revenue by source",
      stSrcBook: "Bookings",
      stSrcDel: "Delivery",
      stSrcWalk: "Walk-in desk",
      stSrcWalkN: "{n} receipts",
      stPayT: "Desk payments",
      stCash: "Cash",
      stCard: "Card",
      stTransfer: "Transfer",
      stOnline: "Online",
      stCount: "Orders",
      stCountSub: "Bookings {b} · Delivery {o}",
      stPending: "Waiting for confirmation: {n} →",
      stRating: "Average rating",
      stReviewsN: "{n} reviews",
      stNoRating: "No ratings yet",
      stTop: "Top-selling dishes",
      stTopEmpty: "No dishes sold in this period yet.",
      stQty: "{n} pcs",
      stReviews: "Guest ratings & reviews",
      stReviewsEmpty: "No reviews yet — they appear here after your first guests.",
      stEmpty: {"today": "No orders today yet", "week": "No orders this week yet", "month": "No orders this month yet"},
      stEmptySub: "Once your restaurant page is ready, guests start booking and ordering.",
      stNoRest: "You have no restaurant yet",
      stAddRest: "Add a restaurant",
      stNote: "Revenue: paid advances + completed orders. The rest paid at the restaurant is not included.",
      stLoadFail: "Could not load the statistics. Please try again.",
      eta: "Estimated delivery",
      track: "Track the order",
      myOrders: "My delivery orders",
      oStatus: {"pending": "Waiting for the restaurant", "confirmed": "Cooking / on the way", "completed": "Delivered", "cancelled": "Cancelled"},
      enter: "Menu & services",
      howTitle: "How would you like it?",
      dineT: "Dine in",
      dineS: "Book a table, pre-order dishes",
      dlvT: "Deliver to me",
      dlvS: "We bring the food to your door",
      dlvSoon: "Not available here yet",
      dineBanner: "We’ll welcome you at the restaurant",
      dineBannerS: "Your dishes will be ready when you arrive. Next step: pick a table on the hall plan.",
      dlvBanner: "Delivered to your door",
      dlvBannerS: "Hot, by the restaurant’s own courier. Pay when the order is in your hands.",
      dineGo: "Choose a table and book →",
      tagDine: "Booking",
      tagDlv: "Delivery",
      modeDine: "Book a table",
      modeDelivery: "Delivery",
      deliveryHint: "Add dishes to the cart — address, phone and payment are in the cart.",
      deliveryFee: "Delivery",
      deliveryTime: "Delivery time",
      min: "min",
      dlvName: "Your name",
      dlvAddress: "Delivery address",
      dlvAddressPh: "Street, house, entrance, floor, flat",
      dlvPin: "Add my location",
      dlvPinned: "Location added",
      dlvPinFail: "Could not get your location — type the address.",
      dlvComment: "Comment (optional)",
      dlvCommentPh: "E.g. intercom 45, not spicy",
      dlvPay: "Pay on delivery: cash or card.",
      dlvSend: "Place delivery order",
      dlvSending: "Sending…",
      dlvDone: "Order sent to the restaurant!",
      dlvDoneHint: "The restaurant will contact you once it confirms. The order is in your Profile.",
      dlvDemo: "DEMO: the order was not sent to a real restaurant.",
      dlvOff: "This restaurant does not deliver yet — table booking only.",
      dlvPhoneBad: "Enter the full phone number.",
      ownerTab: "My restaurant — dashboard",
      adminTab: "Admin panel",
      ownerLogin: "Restaurant owner? Sign in",
      partner: "Add your restaurant",
      view3d: '3D view',
      book3d: 'Interactive 3D menu',
      menuList: 'Simple menu',
      menu3dBtn: '3D menu',
      book3dSub: 'Flip through and add dishes',
      book3dFail: 'The 3D menu could not open.',
      book3dWait: 'Preparing the 3D menu…',
      loading3d: 'Loading the 3D model…',
      hint3d: 'Drag to spin, pinch to zoom.',
      fail3d: 'The 3D model could not open — showing the dish photo.',
      tablesSel: (list, seats) => `Selected tables: ${list} (Total: ${seats} seats)`,
      addMore: 'Large group? Pick another free table on the hall plan — it joins this booking.',
      removeTable: 'Remove',
      logout: 'Log out',
      themeLight: 'Light mode',
      themeDark: 'Dark mode',
      payMinErr: (m) => `Minimum prepayment — ${m} UZS`,
      payMaxErr: (m) => `Maximum — ${m} UZS (the whole bill)`,
      payTitle: 'Prepayment (card transfer)',
      onlineAuto: 'If you pay with Click or Payme, the booking is confirmed by itself, no receipt needed.',
      payWhyOnline: 'The restaurant asks for a prepayment (or dishes are pre-ordered). Pay with Click or Payme — the booking is confirmed by itself once the payment goes through, no receipt needed.',
      payWhy: 'The restaurant asks for a prepayment (or dishes are pre-ordered). Transfer the amount to the card below and upload a screenshot of the receipt — your table is confirmed once it is checked.',
      payAmount: 'Amount to transfer',
      payCard: 'Card number',
      payHolder: 'Card holder',
      payCopy: 'Copy card number',
      clickPay: 'Pay via Click',
      retPaid: 'Payment received! Your table is booked.',
      retWait: 'Payment is being checked — your table is booked as soon as the receipt is confirmed',
      retOnline: 'Checking the payment, please wait a few seconds. If you have not paid yet, finish the payment.',
      retUpload: 'Upload the Click receipt',
      retSent: 'Receipt sent — the result appears here and in Telegram.',
      retOtherBrowser: 'To upload the receipt, open “My bookings” in the browser you booked with.',
      retCancelled: 'This booking was cancelled or the payment time ran out.',
      clickHint: 'The Click app opens with the restaurant and the amount. After paying, upload the receipt screenshot below.',
      payCardOr: 'Or transfer to the card',
      payCopied: 'Copied ✓',
      payUntil: (t) => `The table is held until ${t} — pay before then, or it is released.`,
      payFile: 'Receipt screenshot (optional)',
      paySend: 'I have paid',
      paySending: 'Sending…',
      payNoFile: 'Choose the receipt picture first.',
      paySent: 'Receipt sent! Once it is checked your table is confirmed and the restaurant is told.',
      payTgHint: 'To get the answer in Telegram:',
      openReceipt: 'Receipt & QR code',
      openPass: 'Open QR code',
      payUpload: 'Finish payment',
      payChoose: 'How much will you pay now?',
      payFull: 'Full amount (100%)',
      payAdvance: 'Advance (deposit)',
      payCustom: 'Other amount',
      payNow: 'Transfer now',
      payRest: 'Pay at the restaurant',
      payRange: (a, b) => `between ${a} and ${b} UZS`,
      payBad: 'The amount is outside the allowed range.',
      bal: ['Total bill', 'Paid in advance', 'Left to pay at the restaurant'],
      dep: { pending: 'Payment awaited', p2p_wait: 'Payment awaited', p2p_review: 'Receipt being checked', p2p_paid: 'Prepaid', paid: 'Prepaid', p2p_fake: 'Receipt rejected', expired: 'Cancelled: not paid in time', refunded: 'Refunded', refund_due: 'Refund in progress' },
      payLeft: (t) => `Time left to pay: ${t} — when it runs out the booking is cancelled automatically`,
      payGone: 'The payment time is over — the booking is being cancelled automatically.',
      callRest: 'Call the restaurant',
      onlineTitle: 'Pay online',
      soon: 'Coming soon',
      onlineWait: 'Opening the payment page…',
      helpTg: 'Help (Telegram)',
      refundRule: 'Please note: the prepaid deposit is not refunded, whether you cancel or do not come. At the restaurant it is taken off your final bill.',
      refundOut: { refunded: 'Booking cancelled. The payment was refunded automatically.', refund_due: 'Booking cancelled. The refund is being processed — an administrator will contact you.', kept: 'Booking cancelled. The prepaid deposit is not refunded.', none: '' },
      lateCancel: (p) => `Less than 1 hour to your booking. To cancel, contact the restaurant admin: ${p || 'the restaurant phone'}`,
      guestsShort: 'guests',
      sum: 'UZS',
      booking: 'Booking…',
      doneOk: 'Booking Confirmed!',
      getPass: 'Get your pass in Telegram',
      passHint: 'Open the bot in one tap — your booking and the restaurant’s confirmation arrive in Telegram.',
      near: ['Restaurants near me', 'Finding your location…', 'The closest ones come first.', 'Your location is approximate, so distances may differ.', 'Location access is off. Allow it for this site in your browser or phone settings, then tap the button again.', 'Could not find your location. Check that GPS is on and try again.', 'This device cannot find its location.', 'by road', 'in a straight line', 'Distances are by car, along the roads. Map data:'],
      tabs: [['all', 'All'], ['national', 'National cuisine'], ['europe', 'European'], ['fast', 'Fast-food']],
      tgBook: 'Book with Telegram',
      bookNow: 'Book Now',
      tgNote: 'Your name and phone come from Telegram — nothing to type.',
      tgWait: 'In Telegram tap “Start”, then “ Share my number”. This page continues by itself.',
      tgOpen: 'Open Telegram',
      tgFail: 'Telegram sign-in did not finish. Please try again.',
      profBtn: 'Profile / Bookings',
      profTitle: 'My profile',
      profName: 'Name',
      profPhone: 'Phone',
      tgLinked: 'Telegram connected',
      tgNotLinked: 'Telegram not connected',
      tgConnect: 'Connect Telegram (1 tap)',
      profGuest: 'After you book, your bookings show up here — no password needed. Connect Telegram to see them on another device.',
      profSave: 'Save',
      profSaved: 'Saved ✓',
      bkTitle: 'My bookings',
      bkActive: 'Active bookings',
      bkPast: 'Past bookings',
      bkNone: 'No bookings yet.',
      bkFind: 'Choose a restaurant',
      bkCancel: 'Cancel',
      bkCancelAsk: 'Cancel this booking?',
      bkCancelPaid: 'The prepaid deposit is not refunded. Cancel the booking anyway?',
      bkDishes: 'Dishes',
      st: { pending: 'Waiting for confirmation', confirmed: 'Confirmed', cancelled: 'Cancelled', rejected: 'No seats', completed: 'Completed', no_show: 'No-show', seated: 'Seated' },
      close: 'Close',
      tgPhone: 'In the Telegram bot tap “ Share my number”, then try again.',
      reserved: (t, n, time) => `Table #${t} reserved for ${n} at ${time}`,
      tgSent: 'The booking details and QR pass were sent to your Telegram. You will get a message when the restaurant confirms.',
      tgQueued: 'Your booking is saved. You will get a Telegram message when the restaurant confirms.',
    },
  };
  // RF_I18N (i18n.js) is a top-level const, not a window property.
  const lang = () => (typeof RF_I18N !== 'undefined' ? RF_I18N.lang : document.documentElement.lang);
  const c = (k) => (COPY[lang()] || COPY.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ' + c('sum');
  const isDemo = (r) => !!r.is_demo || String(r.id).startsWith('rf-demo-');
  const AMANDA = 'rf-demo-amanda';
  /*
   * The one cart ("Korzinka"): the dishes picked on the list, in the 3D book and in the 3D dish viewer are the
   * same items, kept in localStorage "rf-cart" (the app's cart, one restaurant at a time — the shape readCart()
   * reads: { restaurantId, fulfillment, items: [{ id, quantity }] }), so nothing is lost when the guest switches
   * views, opens #/cart or reloads. Each item also keeps its name, price and photo for the floating bar.
   */
  const CART_KEY = 'rf-cart';
  // Joy band qilish / Yetkazib berish — the guest's choice, kept for the restaurant page and the cart.
  const MODE_KEY = 'rf-mode';
  const canDeliver = (r) => !!r && (!!r.delivery_enabled || isDemo(r));
  const getMode = (r) => {
    try {
      return canDeliver(r) && localStorage.getItem(MODE_KEY) === 'delivery' ? 'delivery' : 'dinein';
    } catch {
      return 'dinein';
    }
  };
  const setMode = (m) => {
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {}
  };
  // Two big choices on top of the restaurant page (and a compact pair in the cart); delivery greyed out where
  // the restaurant does not deliver.
  const modeSwitch = (r, mode, big = false) => {
    const off = !canDeliver(r);
    const btn = (m, ico, t, sub) => `<button type="button" data-mode="${m}" aria-pressed="${mode === m}"${m === 'delivery' && off ? ' aria-disabled="true"' : ''}><span class="mvp-mode-ico" aria-hidden="true">${ico}</span><b>${h(t)}</b>${big ? `<small>${h(sub)}</small>` : ''}</button>`;
    return `<div class="mvp-modeswitch${big ? ' big' : ''}" role="group" aria-label="${h(c('howTitle'))}">${big ? `<p class="mvp-mode-q">${h(c('howTitle'))}</p>` : ''}${btn('dinein', '', c('dineT'), c('dineS'))}${btn('delivery', '', c('dlvT'), off ? c('dlvSoon') : c('dlvS'))}</div>`;
  };
  const menus = new Map(); // restaurant id → its menu (the last one shown)
  function cartRead() {
    try {
      const x = JSON.parse(localStorage.getItem(CART_KEY) || 'null');
      if (x && typeof x.restaurantId === 'string' && Array.isArray(x.items)) return { restaurantId: x.restaurantId, fulfillment: x.fulfillment === 'delivery' ? 'delivery' : 'pickup', items: x.items.filter((i) => i && typeof i.id === 'string' && Number.isInteger(i.quantity) && i.quantity > 0 && i.quantity <= 20).slice(0, 30) };
    } catch {}
    return null;
  }
  function cartWrite(cart) {
    const keep = cart?.items.length ? cart : null;
    try {
      keep ? localStorage.setItem(CART_KEY, JSON.stringify(keep)) : localStorage.removeItem(CART_KEY);
    } catch {}
    // The app's own copy (ui/restaurant.js readCart) follows.
    if (typeof state !== 'undefined' && state) state.cart = keep;
    cartBar();
    navBadge(cartCount(keep));
  }
  /*
   * The Korzinka tab of the bottom bar: its badge follows the cart in place (the bar is not redrawn, so a dish
   * already flying to that icon still lands on it), and pops when the flight lands.
   */
  let navCount = null;
  function navBadge(n) {
    const b = document.querySelector('#mobileNav [data-nav-cart-count]');
    if (!b) return;
    const more = navCount !== null && n > navCount;
    navCount = n;
    b.textContent = String(n);
    b.hidden = !n;
    const link = b.closest('a');
    if (link) link.setAttribute('aria-label', (link.textContent.replace(/\d+/g, '').trim() || 'Korzinka') + (n ? ': ' + n : ''));
    if (more && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      setTimeout(() => {
        try {
          b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.6)', offset: 0.4 }, { transform: 'scale(.9)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
        } catch {}
      }, 820);
  }
  // A Map of dish id → quantity for one restaurant; every change is written to the cart at once.
  class CartMap extends Map {
    constructor(rid, entries) {
      super(entries);
      this.rid = rid;
    }
    set(k, v) {
      super.set(k, v);
      if (this.rid) this.save();
      return this;
    }
    delete(k) {
      const had = super.delete(k);
      if (this.rid) this.save();
      return had;
    }
    save() {
      const old = cartRead(),
        menu = menus.get(this.rid) || [];
      const was = old?.restaurantId === this.rid ? new Map(old.items.map((i) => [i.id, i])) : new Map();
      const items = [...super.entries()].map(([id, quantity]) => {
        const m = menu.find((x) => x.id === id),
          o = was.get(id) || {};
        return { id, quantity, name: m?.name ?? o.name ?? '', price: Number(m?.price ?? o.price) || 0, image: m?.image_url ?? o.image ?? '', ...(o.note ? { note: o.note } : {}) };
      });
      if (!items.length && old && old.restaurantId !== this.rid) return cartBar();
      cartWrite({ restaurantId: this.rid, fulfillment: old?.fulfillment || 'pickup', items });
    }
  }
  const picks = { delete: (rid) => (cartRead()?.restaurantId === rid ? cartWrite(null) : null) };
  const typed = { name: '', phone: '', guests: '' };
  try {
    Object.assign(typed, JSON.parse(localStorage.getItem('rf-mvp-contact') || '{}'));
  } catch {}

  // ---------- Step 1: home ----------
  // "Yaqin restoranlar" (public/nearby.js): the visitor's position after a tap; kept only in this page's memory.
  let near = null,
    nearBusy = false,
    nearMsg = '',
    nearRun = 0;
  const away = (r) => {
    const d = near ? window.RFNear.km(near, r) : null;
    return d === null ? '' : `<p class="mvp-away">${PIN}<b>${h(window.RFNear.label(d))}</b> ${h(c('near')[window.RFNear.byRoad(near, r) ? 7 : 8])}</p>`;
  };
  const PIN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';
  const nearBar = () => (window.RFNear ? `<button type="button" class="mvp-near" data-near aria-pressed="${!!near}"${nearBusy ? ' aria-busy="true"' : ''}>${PIN}<span>${h(c('near')[nearBusy ? 1 : 0])}</span></button><p class="mvp-near-msg" role="status"${nearMsg ? '' : ' hidden'}>${h(nearMsg)}${near?.road?.size ? `<small class="mvp-near-src">${h(c('near')[9])} © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>, Overture Maps</small>` : ''}</p>` : '');
  async function nearTap(redraw) {
    if (nearBusy) return;
    const run = ++nearRun;
    nearMsg = '';
    if (near) {
      near = null;
      return redraw();
    }
    nearBusy = true;
    redraw();
    const show = async (fix) => {
      await window.RFNear.roads(fix, state.catalog || []);
      if (run !== nearRun || (near && fix.acc > near.acc)) return;
      near = fix;
      nearMsg = c('near')[fix.acc > 1000 ? 3 : 2];
    };
    try {
      await show(await window.RFNear.locate((fix) => show(fix).then(() => run === nearRun && redraw())));
    } catch (e) {
      nearMsg = c('near')[e.code === 'denied' ? 4 : e.code === 'none' ? 6 : 5];
    }
    nearBusy = false;
    redraw();
  }
  /** "Samarqand, Registon ko‘chasi 5": the city once (addresses often start with it), no "DEMO —" prefix. */
  function addressOf(r) {
    const city = String(r.city || '').trim(),
      addr = String(r.address || '').replace(/^\s*DEMO\s*[—-]\s*/i, '').trim();
    const rest = city && addr.toLowerCase().startsWith(city.toLowerCase()) ? addr.slice(city.length).replace(/^[\s,·-]+/, '') : addr;
    return [city, rest].filter(Boolean).join(', ');
  }
  const ADDR_PIN = '<svg class="rf-pin" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
  const ADDR = { uz: ['Manzil', 'Xaritada ko‘rish', 'Yo‘l ko‘rsatish'], ru: ['Адрес', 'Показать на карте', 'Маршрут'], en: ['Address', 'Show on map', 'Directions'] };
  const at = (i) => (ADDR[String((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || 'uz').slice(0, 2)] || ADDR.uz)[i];
  /** The restaurant page's address: a labelled block with the map and the route (the exact point when it is set). */
  function addressBlock(r) {
    const addr = addressOf(r);
    if (!addr) return '';
    const lat = Number(r.latitude), lng = Number(r.longitude);
    const q = encodeURIComponent(r.latitude != null && r.longitude != null && Number.isFinite(lat) && Number.isFinite(lng) ? lat + ',' + lng : addr);
    const link = (url, text) => `<a class="quiet" target="_blank" rel="noopener noreferrer" href="${url}">${h(text)}</a>`;
    return `<section class="rf-addr" aria-label="${h(at(0))}">${ADDR_PIN}<div><small>${h(at(0))}</small><b>${h(addr)}</b><div class="rf-addr-go">${link('https://www.google.com/maps/search/?api=1&query=' + q, at(1))}${link('https://www.google.com/maps/dir/?api=1&destination=' + q, at(2))}</div></div></section>`;
  }
  function card(r) {
    const place = addressOf(r);
    return `<article class="mvp-card${r.id === AMANDA ? ' featured' : ''}" data-restaurant-id="${h(r.id)}"><a class="mvp-card-photo" href="#/restaurant/${encodeURIComponent(r.id)}" tabindex="-1" aria-hidden="true">${r.image_url ? `<img src="${h(r.image_url)}" alt="" loading="lazy" decoding="async" width="640" height="400">` : `<span>${h(r.name[0] || '')}</span>`}${isDemo(r) ? '<span class="mvp-demo-tag">DEMO</span>' : ''}${window.RFPromo?.badge(r) || ''}</a><div class="mvp-card-body"><h3>${h(r.name)}</h3>${away(r)}${r.cuisine ? `<p class="mvp-card-kind">${h(r.cuisine)}</p>` : ''}${place ? `<p class="mvp-card-place" title="${h(place)}">${ADDR_PIN}<span>${h(place)}</span></p>` : ''}<a class="primary mvp-book" href="#/restaurant/${encodeURIComponent(r.id)}">${h(c('enter'))}</a></div></article>`;
  }
  // No demo / test venue on the public list, except the one sample restaurant the admin's switch shows (r.showcase).
  const sorted = () => [...(state.catalog || [])].filter((r) => r.showcase || !isDemo(r));
  function matches(r, q) {
    if (!q) return true;
    const hay = [r.name, r.cuisine, r.address, r.city, ...(state.menu || []).filter((m) => m.restaurant_id === r.id).map((m) => m.name)].join(' ').toLowerCase();
    return q
      .toLowerCase()
      .split(/\s+/)
      .every((w) => hay.includes(w));
  }
  // Basic category tabs: by the restaurant's cuisine and its dishes.
  const TAB_RX = { national: /milliy|o[‘'ʻ`]?zbek|uzbek|национ|узбек|osh|palov|shashlik/i, europe: /yevropa|europe|европ|ital|итал|pasta|pitsa|pizza|steyk|steak/i, fast: /fast|burger|lavash|hot.?dog|фаст|бургер|шаурм|donar|kfc/i };
  let tab = 'all';
  // "Qulayliklar" pills (public/amenities.js): every chosen one must match; remembered in this tab.
  let amenOn = (() => {
    try {
      return JSON.parse(sessionStorage.getItem('rf-amen') || '[]');
    } catch {
      return [];
    }
  })();
  const inTab = (r) => tab === 'all' || TAB_RX[tab].test([r.cuisine, r.name, ...(state.menu || []).filter((m) => m.restaurant_id === r.id).map((m) => m.name + ' ' + m.category)].join(' '));
  const tabs = () => `<div class="mvp-tabs" role="tablist">${c('tabs').map(([k, v]) => `<button type="button" role="tab" data-tab="${k}" aria-pressed="${tab === k}">${h(v)}</button>`).join('')}</div>`;
  function grid(q) {
    const list = sorted().filter((r) => inTab(r) && matches(r, q) && (!window.RFAmen || window.RFAmen.has(r, amenOn)));
    return list.length ? `<div class="mvp-grid">${(near ? window.RFNear.sort(list, near) : list).map(card).join('')}</div>` : `<p class="mvp-empty">${h(state.catalog?.length ? c('none') : c('empty'))}</p>`;
  }
  function home() {
    let q = '';
    try {
      q = sessionStorage.getItem('rf-mvp-q') || '';
    } catch {}
    page(c('hero'), `<p class="mvp-sub">${h(c('sub'))}</p><div class="mm-repeat-home" data-mm-repeat></div><label class="mvp-search"><span aria-hidden="true"></span><input type="search" id="mvpSearch" value="${h(q)}" placeholder="${h(c('search'))}" aria-label="${h(c('search'))}" autocomplete="off" enterkeyhint="search"></label><div id="mvpNear">${nearBar()}</div><div id="mvpTabs">${tabs()}</div><div id="mvpAmen">${window.RFAmen ? window.RFAmen.filters(amenOn) : ''}</div><section id="mvpGrid">${grid(q)}</section>`);
    repeatCard(document.querySelector('#content [data-mm-repeat]'));
    const input = document.getElementById('mvpSearch');
    input.oninput = () => {
      try {
        sessionStorage.setItem('rf-mvp-q', input.value);
      } catch {}
      document.getElementById('mvpGrid').innerHTML = grid(input.value.trim());
    };
    document.getElementById('mvpNear').onclick = (e) => {
      if (!e.target.closest('[data-near]')) return;
      nearTap(() => {
        const box = document.getElementById('mvpNear');
        if (!box) return; // another page meanwhile
        box.innerHTML = nearBar();
        document.getElementById('mvpGrid').innerHTML = grid(document.getElementById('mvpSearch').value.trim());
      });
    };
    document.getElementById('mvpAmen').onclick = (e) => {
      const b = e.target.closest('[data-amen-f]');
      if (!b) return;
      const k = b.dataset.amenF;
      amenOn = amenOn.includes(k) ? amenOn.filter((x) => x !== k) : [...amenOn, k];
      try {
        sessionStorage.setItem('rf-amen', JSON.stringify(amenOn));
      } catch {}
      document.getElementById('mvpAmen').innerHTML = window.RFAmen.filters(amenOn);
      document.getElementById('mvpGrid').innerHTML = grid(input.value.trim());
    };
    document.getElementById('mvpTabs').onclick = (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      tab = b.dataset.tab;
      document.getElementById('mvpTabs').innerHTML = tabs();
      document.getElementById('mvpGrid').innerHTML = grid(input.value.trim());
    };
  }

  // ---------- Step 2: one page — hall on top, menu below ----------
  const picked = (rid) => {
    const x = cartRead();
    return new CartMap(rid, x?.restaurantId === rid ? x.items.map((i) => [i.id, i.quantity]) : []);
  };
  const cartCount = (x = cartRead()) => (x?.items || []).reduce((n, i) => n + i.quantity, 0);
  const cartSum = (x = cartRead()) => (x?.items || []).reduce((n, i) => n + (Number(i.price) || 0) * i.quantity, 0);
  /*
   * The floating bar "Korzinka · 3 ta · 145 000 so‘m" above the bottom menu, while the cart has dishes (not on
   * the cart page itself); its round icon is where the dishes fly to (data-cart-target, RFCartFX).
   */
  function cartBar() {
    if (typeof document === 'undefined' || !document.body) return;
    let bar = document.getElementById('mvpCartBar');
    const x = cartRead(),
      n = cartCount(x),
      onCart = /^#\/cart\b|^#\/restaurant\/[^/]+\/(delivery|booking|hall)\b/.test(location.hash); // the wizard shows its own subtotal bar
    if (!bar) {
      if (!n) return;
      bar = document.createElement('a');
      bar.id = 'mvpCartBar';
      bar.className = 'mvp-cartbar';
      bar.href = '#/cart';
      document.body.append(bar);
    }
    // Phones: the bottom bar's Korzinka tab (with its count) takes over; the floating bar stays for wide
    // screens, where the bottom bar is not shown.
    // Shown on phones too ("Savatda 2 ta taom · 85 000 so'm →"), above the bottom bar; not on the cart page itself
    // nor over the restaurant's showcase hub, which fills the screen with its own buttons.
    bar.hidden = !n || onCart || document.body.classList.contains('rf-hub-on') || document.body.dataset.zone === 'b2b';
    if (!n) return;
    const label = mm('bar')(n, money(cartSum(x)));
    bar.setAttribute('aria-label', label);
    bar.innerHTML = `<span class="mvp-cartbar-ico" data-cart-target aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg><b>${n}</b></span><span class="mvp-cartbar-text">${h(label)}</span>`;
  }
  /** The flight to the cart (RFCartFX): from the tapped "+" (with the dish photo), or back when one leaves. */
  function flyToCart(at, photo, back) {
    try {
      window.RFCartFX?.point?.(at, photo || '', back);
    } catch {}
  }
  const centre = (el) => {
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  };
  function dishCard(m, sel) {
    if (globalThis.SIMPLE_MVP_MODE !== false) return mmCard(m, sel);
    return dishCardClassic(m, sel);
  }
  function mmCard(m, sel) {
    const q = sel.get(m.id) || 0,
      fav = favs().has(m.id);
    const media = m.image_url ? `<img src="${h(m.image_url)}" alt="" loading="lazy" decoding="async" width="320" height="240">` : `<span class="mvp-dish-ph mm-ph" aria-hidden="true">${mmIco(mmAuto(m), 34)}</span>`;
    return `<article class="mvp-dish mm-card${m.available ? '' : ' off'}" data-dish="${h(m.id)}" tabindex="0"><div class="mvp-dish-media">${media}<span class="mm-badges">${m.available ? '' : `<span class="mm-soldout">${h(mm('soldOut'))}</span>`}${m.hit ? '<span class="mm-hit">Hit</span>' : ''}${m.model_3d_url ? `<button type="button" class="mvp-3d mm-3d" data-3d="${h(m.id)}" aria-label="${h(c('view3d'))}: ${h(m.name)}">3D</button>` : ''}</span><button type="button" class="mm-fav" data-fav="${h(m.id)}" aria-pressed="${fav}" aria-label="${h(fav ? mm('favOff') : mm('favOn'))}">${HEART(fav)}</button></div><div class="mm-body"><h3>${h(m.name)}</h3>${m.description ? `<p class="mm-desc">${h(m.description)}</p>` : ''}<div class="mm-foot"><p class="mvp-price">${money(m.price)}</p>${q ? `<span class="mvp-qty"><button type="button" data-step="-1" aria-label="−">−</button><b>${q}</b><button type="button" data-step="1" aria-label="+">+</button></span>` : `<button type="button" class="mvp-add mm-add" data-step="1" aria-label="+ ${h(m.name)}" ${m.available ? '' : 'disabled'}>+</button>`}</div></div></article>`;
  }
  function dishCardClassic(m, sel) {
    const q = sel.get(m.id) || 0;
    // Photo (or the food icon), with a "3D" button when the dish has a 3D model (menu.model_3d_url).
    const media = m.image_url ? `<img src="${h(m.image_url)}" alt="" loading="lazy" decoding="async" width="320" height="240">` : '<span class="mvp-dish-ph" aria-hidden="true"></span>';
    return `<article class="mvp-dish${m.available ? '' : ' off'}" data-dish="${h(m.id)}"><div class="mvp-dish-media">${media}${m.available ? '' : `<span class="mm-soldout">${h(mm('soldOut'))}</span>`}${m.model_3d_url ? `<button type="button" class="mvp-3d" data-3d="${h(m.id)}" aria-label="${h(c('view3d'))}: ${h(m.name)}">3D</button>` : ''}</div><div><h3>${h(m.name)}</h3><p class="mvp-price">${money(m.price)}</p>${q ? `<span class="mvp-qty"><button type="button" data-step="-1" aria-label="−">−</button><b>${q}</b><button type="button" data-step="1" aria-label="+">+</button></span>` : `<button type="button" class="mvp-add" data-step="1" ${m.available ? '' : 'disabled'}>${h(c('add'))}</button>`}</div></article>`;
  }
  function pickedSummary(r, menu) {
    const sel = picked(r.id),
      rows = [...sel].map(([id, q]) => ({ m: menu.find((x) => x.id === id), q })).filter((x) => x.m);
    if (!rows.length) return '';
    const total = rows.reduce((s, x) => s + x.m.price * x.q, 0);
    return `<p class="mvp-picked">${h(c('picked'))}: ${rows.map((x) => h(x.m.name) + ' ×' + x.q).join(', ')} · <b>${money(total)}</b></p>`;
  }

  /*
   * The menu (client): a search field, a strip of round categories made from the dishes themselves (the
   * owner's category first, else guessed from the name: pizza, burger, lavash / fast food, national, salads,
   * desserts, drinks, other — only those with a dish), cards in horizontal rows per category ("Barchasini
   * ko'rish →" opens that category as a 2-column grid), a "Hit" badge on the restaurant's best sellers (catalog
   * m.hit), 3D badge, a heart for favourites (this device), and a quick view with a note for the kitchen.
   */
  const MM = {
    uz: { soldOut: 'Bugun tugadi', repeatSkip: (n) => `${n} ta taom bugun tugagan — ular savatga qo‘shilmadi`, added: (n) => `${n} savatga qo‘shildi`, search: 'Taom qidirish...', all: 'Barchasi', fav: 'Sevimlilar', see: 'Barchasini ko‘rish', none: 'Hech narsa topilmadi.', note: 'Taomga izoh', notePh: 'Masalan: piyozsiz, achchiqroq qilib bering', add: 'Savatga qo‘shish', save: 'Saqlash', remove: 'Savatdan olish', ingr: 'Tarkibi', allerg: 'Allergenlar', view3d: '3D ko‘rinish', close: 'Yopish', favOn: 'Sevimlilarga qo‘shish', favOff: 'Sevimlilardan olish', bar: (n, sum) => `Savatda ${n} ta taom · ${sum}`, upsell: 'Bunga yarashadi', repeat: 'Oldingi zakazni takrorlash', repeatSub: (r, n) => `${r} · ${n} ta taom`, repeatDone: 'Oldingi zakaz savatga qo‘shildi', repeatNone: 'Bu taomlar hozir mavjud emas.', noteShort: 'Izoh', cats: { pizza: 'Pitsa', burger: 'Burger', fast: 'Lavash / Fast Food', national: 'Milliy taomlar', salad: 'Salatlar', dessert: 'Shirinliklar', drink: 'Ichimliklar', other: 'Boshqa' } },
    ru: { soldOut: 'Нет в наличии', repeatSkip: (n) => `Нет в наличии: ${n} — они не добавлены в корзину`, added: (n) => `${n} — добавлено в корзину`, search: 'Поиск блюда...', all: 'Все', fav: 'Избранное', see: 'Смотреть все', none: 'Ничего не найдено.', note: 'Комментарий к блюду', notePh: 'Например: без лука, поострее', add: 'В корзину', save: 'Сохранить', remove: 'Убрать из корзины', ingr: 'Состав', allerg: 'Аллергены', view3d: '3D-вид', close: 'Закрыть', favOn: 'В избранное', favOff: 'Убрать из избранного', bar: (n, sum) => `В корзине ${n} · ${sum}`, upsell: 'К этому подойдёт', repeat: 'Повторить прошлый заказ', repeatSub: (r, n) => `${r} · ${n} блюд`, repeatDone: 'Прошлый заказ добавлен в корзину', repeatNone: 'Этих блюд сейчас нет.', noteShort: 'Комментарий', cats: { pizza: 'Пицца', burger: 'Бургеры', fast: 'Лаваш / Фастфуд', national: 'Национальные блюда', salad: 'Салаты', dessert: 'Десерты', drink: 'Напитки', other: 'Другое' } },
    en: { soldOut: 'Sold out', repeatSkip: (n) => `${n} sold-out dish(es) were skipped`, added: (n) => `${n} added to cart`, search: 'Search dishes...', all: 'All', fav: 'Favourites', see: 'See all', none: 'Nothing found.', note: 'Note for the kitchen', notePh: 'E.g. no onion, spicier', add: 'Add to cart', save: 'Save', remove: 'Remove from cart', ingr: 'Ingredients', allerg: 'Allergens', view3d: '3D view', close: 'Close', favOn: 'Add to favourites', favOff: 'Remove from favourites', bar: (n, sum) => `${n} in cart · ${sum}`, upsell: 'Goes well with it', repeat: 'Repeat last order', repeatSub: (r, n) => `${r} · ${n} dishes`, repeatDone: 'Last order added to the cart', repeatNone: 'These dishes are not available now.', noteShort: 'Note', cats: { pizza: 'Pizza', burger: 'Burgers', fast: 'Wraps / Fast food', national: 'National dishes', salad: 'Salads', dessert: 'Desserts', drink: 'Drinks', other: 'Other' } },
  };
  const mm = (k) => (MM[lang()] || MM.uz)[k];
  // Messages as toasts (public/ux.js), never a blocking alert().
  const say = (m, type = 'error') => (window.RFToast ? window.RFToast.show(m, type) : alert(m));
  const MM_RULES = [
    ['drink', /\b(choy|чай|tea|coffee|kofe|qahva|кофе|latte|cappuccino|americano|espresso|cola|kola|pepsi|fanta|sprite|sharbat|сок|juice|limonad|лимонад|suv|water|вода|kompot|компот|ayron|айран|milkshake|kokteyl|smoothie|mojito|mohito|lassi)/i],
    ['dessert', /(tort|desert|dessert|shirinlik|cake|pirojn|морожен|muzqaymoq|ice cream|чизкейк|cheesecake|медовик|baklava|pahlava|napoleon|tiramisu|brauni|brownie|pishiriq|vafli|waffle|cookie)/i],
    ['pizza', /(pizz|pitsa|пицц)/i],
    ['burger', /(burger|бургер)/i],
    ['fast', /(lavash|лаваш|shaurm|шаурм|shawarma|hot.?dog|хот.?дог|donar|doner|döner|kebab roll|sandwich|сэндвич|клаб|club|fri\b|free\b|nuggets|naggets|наггетс|tortilla|wrap|hamburger)/i],
    ['salad', /(salat|салат|salad|olivye|оливье|achchiq.?chuchuk|cezar|caesar|цезарь|grek|greek)/i],
    ['national', /(osh|plov|palov|плов|manti|манты|somsa|samsa|самса|lag['‘’ʻ]?mon|лагман|shashlik|шашлык|kabob|kebab|norin|нарын|chuchvara|чучвара|dimlama|димлама|sho['‘’ʻ]?rva|shurva|шурпа|qozon|казан|mastava|мастава|xonim|ханум|beshbarmoq|non\b|tandir)/i],
  ];
  const mmAuto = (m) => (MM_RULES.find(([, re]) => re.test(`${m.name || ''} ${m.description || ''}`)) || ['other'])[0];
  const mmCatOf = (m) => {
    const own = String(m.category || '').trim();
    return own && !/^(asosiy|main|основн)/i.test(own) ? { key: 'c:' + own.toLowerCase(), label: own } : { key: 'a:' + mmAuto(m), label: mm('cats')[mmAuto(m)] };
  };
  const FAV_KEY = 'rf-fav-dishes';
  const favs = () => {
    try {
      return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]'));
    } catch {
      return new Set();
    }
  };
  const favToggle = (id) => {
    const f = favs();
    f.has(id) ? f.delete(id) : f.add(id);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify([...f].slice(-200)));
    } catch {}
    return f.has(id);
  };
  const noteOf = (rid, id) => {
    const x = cartRead();
    return x?.restaurantId === rid ? x.items.find((i) => i.id === id)?.note || '' : '';
  };
  function setNote(rid, id, note) {
    const x = cartRead();
    if (x?.restaurantId !== rid) return;
    const it = x.items.find((i) => i.id === id);
    if (!it) return;
    const v = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (v) it.note = v;
    else delete it.note;
    cartWrite(x);
  }
  const mmState = { rid: '', cat: '', q: '' };
  const MM_ICO = {
    pizza: '<path d="M15 11h.01M11 15h.01M16 16h.01M2 16l20 6-6-20A20 20 0 0 0 2 16"/><path d="M5.71 17.11a17.04 17.04 0 0 1 11.4-11.4"/>',
    burger: '<path d="M4 15h16M4 11a8 6 0 0 1 16 0v0H4ZM5 19h14a1 1 0 0 0 1-1v-1H4v1a1 1 0 0 0 1 1Z"/>',
    drink: '<path d="M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM6 2v2M10 2v2M14 2v2"/>',
    dessert: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1M2 21h20M7 8v3M12 8v3M17 8v3"/>',
    salad: '<path d="M7 21h10M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9ZM11.38 12a2.4 2.4 0 0 1-.4-4.77 2.4 2.4 0 0 1 3.2-2.77 2.4 2.4 0 0 1 3.47-.63 2.4 2.4 0 0 1 3.37 3.37 2.4 2.4 0 0 1-1.1 3.7 2.51 2.51 0 0 1 .03 1.1"/>',
    all: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    fav: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    other: '<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"/><path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7M2.1 21.8l6.4-6.3M19 5l-7 7"/>',
  };
  const mmIco = (k, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MM_ICO[k] || MM_ICO.other}</svg>`;
  const HEART = (on) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MM_ICO.fav}</svg>`;
  function mmGroups(menu) {
    const map = new Map();
    for (const m of menu) {
      const g = mmCatOf(m);
      if (!map.has(g.key)) map.set(g.key, { ...g, dishes: [] });
      map.get(g.key).dishes.push(m);
    }
    const order = ['a:national', 'a:pizza', 'a:burger', 'a:fast', 'a:salad', 'a:dessert', 'a:drink', 'a:other'];
    return [...map.values()].sort((a, b) => {
      const ia = order.indexOf(a.key),
        ib = order.indexOf(b.key);
      return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib) || a.label.localeCompare(b.label);
    });
  }
  function mmCats(menu) {
    const groups = mmGroups(menu),
      f = favs(),
      hasFav = menu.some((m) => f.has(m.id));
    const item = (key, label, img, ico) => `<button type="button" class="mm-cat" data-mm-cat="${h(key)}" aria-pressed="${mmState.cat === key}"><span class="mm-cat-pic">${img ? `<img src="${h(img)}" alt="" loading="lazy" decoding="async" width="56" height="56">` : mmIco(ico)}</span><span class="mm-cat-name">${h(label)}</span></button>`;
    return item('', mm('all'), '', 'all') + (hasFav ? item('fav', mm('fav'), '', 'fav') : '') + groups.map((g) => item(g.key, g.label, g.dishes.find((d) => d.image_url)?.image_url || '', g.key.startsWith('a:') ? g.key.slice(2) : 'other')).join('');
  }
  function mmList(r, menu, sel) {
    const q = mmState.q.trim().toLowerCase(),
      f = favs();
    const match = (m) => !q || `${m.name} ${m.description || ''} ${m.ingredients || ''}`.toLowerCase().includes(q);
    if (q || mmState.cat) {
      const list = menu.filter((m) => match(m) && (!mmState.cat || (mmState.cat === 'fav' ? f.has(m.id) : mmCatOf(m).key === mmState.cat)));
      return list.length ? `<div class="mm-grid">${list.map((m) => dishCard(m, sel)).join('')}</div>` : `<p class="muted mm-none">${h(mm('none'))}</p>`;
    }
    return mmGroups(menu)
      .map((g) => `<section class="mm-sec"><div class="mm-sec-head"><h3>${h(g.label)}</h3>${g.dishes.length > 1 ? `<button type="button" class="mm-see" data-mm-cat="${h(g.key)}">${h(mm('see'))}</button>` : ''}</div><div class="mm-row">${g.dishes.map((m) => dishCard(m, sel)).join('')}</div></section>`)
      .join('');
  }
  function mmRefresh(box, r, menu) {
    const sel = picked(r.id);
    const cats = box.querySelector('[data-mm-cats]'),
      list = box.querySelector('[data-mm-list]');
    if (cats) {
      const left = cats.scrollLeft;
      cats.innerHTML = mmCats(menu);
      cats.scrollLeft = left;
    }
    if (list) list.innerHTML = mmList(r, menu, sel);
  }
  // Search, categories, favourites and the quick view on a menu box (the restaurant page and the hub's menu screen).
  function menuExtras(box, r, menu) {
    if (!box || box.dataset.mm) return;
    box.dataset.mm = '1';
    box.addEventListener('input', (e) => {
      if (!e.target.matches('[data-mm-q]')) return;
      mmState.q = e.target.value;
      const list = box.querySelector('[data-mm-list]');
      if (list) list.innerHTML = mmList(r, menu, picked(r.id));
    });
    box.addEventListener('click', (e) => {
      const cat = e.target.closest('[data-mm-cat]');
      if (cat) {
        mmState.cat = mmState.cat === cat.dataset.mmCat && cat.classList.contains('mm-cat') ? '' : cat.dataset.mmCat;
        mmRefresh(box, r, menu);
        box.querySelector('.mm-tools')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        return;
      }
      const fav = e.target.closest('[data-fav]');
      if (fav) {
        const on = favToggle(fav.dataset.fav);
        fav.setAttribute('aria-pressed', String(on));
        fav.setAttribute('aria-label', on ? mm('favOff') : mm('favOn'));
        fav.innerHTML = HEART(on);
        if (mmState.cat === 'fav' || on !== undefined) {
          const cats = box.querySelector('[data-mm-cats]');
          if (cats) cats.innerHTML = mmCats(menu);
          if (mmState.cat === 'fav') box.querySelector('[data-mm-list]').innerHTML = mmList(r, menu, picked(r.id));
        }
        return;
      }
      if (e.target.closest('button,a,input,select,textarea,label')) return;
      const card = e.target.closest('[data-dish]');
      if (card) openDish(r, menu, card.dataset.dish);
    });
    box.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-dish]')) {
        e.preventDefault();
        openDish(r, menu, e.target.dataset.dish);
      }
    });
  }
  // The quick view: a big photo (or the 3D view), the description, ingredients, the price, a note and the quantity.
  function openDish(r, menu, id) {
    const m = menu.find((x) => x.id === id);
    if (!m) return;
    document.querySelector('.mm-sheet')?.close();
    const inCart = picked(r.id).get(id) || 0;
    let qty = Math.max(1, inCart);
    const d = document.createElement('dialog');
    d.className = 'mm-sheet';
    d.setAttribute('aria-label', m.name);
    d.innerHTML = `<div class="mm-sheet-media">${m.image_url ? `<img src="${h(m.image_url)}" alt="${h(m.name)}" loading="lazy" decoding="async">` : `<span class="mm-sheet-ph">${mmIco('other', 48)}</span>`}${m.hit ? '<span class="mm-hit">Hit</span>' : ''}${m.available ? '' : `<span class="mm-soldout mm-sheet-sold">${h(mm('soldOut'))}</span>`}<button type="button" class="mm-sheet-x" data-x aria-label="${h(mm('close'))}">×</button></div>
<div class="mm-sheet-body"><h2>${h(m.name)}</h2><p class="mm-sheet-price">${money(m.price)}</p>${m.description ? `<p class="mm-sheet-desc">${h(m.description)}</p>` : ''}${m.ingredients ? `<p class="muted"><b>${h(mm('ingr'))}:</b> ${h(m.ingredients)}</p>` : ''}${m.allergens ? `<p class="muted"><b>${h(mm('allerg'))}:</b> ${h(m.allergens)}</p>` : ''}${m.model_3d_url ? `<button type="button" class="quiet mm-sheet-3d" data-3dv>${h(mm('view3d'))}</button>` : ''}
<label class="mm-sheet-note">${h(mm('note'))}<textarea data-note rows="2" maxlength="120" placeholder="${h(mm('notePh'))}">${h(noteOf(r.id, id))}</textarea></label>
<div class="mm-sheet-foot${m.available ? '' : ' off'}"><span class="mvp-qty"><button type="button" data-q="-1" aria-label="−" ${m.available ? '' : 'disabled'}>−</button><b data-qv>${qty}</b><button type="button" data-q="1" aria-label="+" ${m.available ? '' : 'disabled'}>+</button></span><button type="button" class="primary mm-sheet-add" data-add ${m.available ? '' : 'disabled'}><span data-add-l>${h(inCart ? mm('save') : mm('add'))}</span><b data-sum>${money(m.price * qty)}</b></button></div>
${inCart ? `<button type="button" class="link mm-sheet-remove" data-remove>${h(mm('remove'))}</button>` : ''}</div>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', async (e) => {
      if (e.target === d || e.target.closest('[data-x]')) return d.close();
      const q = e.target.closest('[data-q]');
      if (q) {
        qty = Math.max(1, Math.min(20, qty + Number(q.dataset.q)));
        d.querySelector('[data-qv]').textContent = qty;
        d.querySelector('[data-sum]').textContent = money(m.price * qty);
        return;
      }
      if (e.target.closest('[data-3dv]')) {
        d.close();
        return open3d(r, menu, id);
      }
      if (e.target.closest('[data-remove]')) {
        stepDish(r, menu, id, -(picked(r.id).get(id) || 0));
        return d.close();
      }
      if (e.target.closest('[data-add]')) {
        const before = picked(r.id).get(id) || 0,
          img = d.querySelector('.mm-sheet-media img'),
          at = centre(img || e.target.closest('[data-add]'));
        const after = stepDish(r, menu, id, qty - before);
        if (after) setNote(r.id, id, d.querySelector('[data-note]').value);
        if (after > before) flyToCart(at, img?.currentSrc || img?.src, false);
        if (after) say(mm('added')(m.name), 'success');
        d.close();
      }
    });
    d.showModal();
  }
  // "Bunga yarashadi": up to 3 dishes that go with the cart (drinks, sauces, desserts for mains; the restaurant's
  // hits / mains for a cart of drinks), never one that is already in it.
  function upsellHtml(r, menu, cart) {
    const inCart = new Set(cart.items.map((i) => i.id));
    const kinds = cart.items.map((i) => mmAuto(menu.find((m) => m.id === i.id) || { name: i.name }));
    const onlyDrinks = kinds.length && kinds.every((k) => k === 'drink' || k === 'dessert');
    const sauce = (m) => /(sous|sauce|соус|ketchup|кетчуп|mayonez|майонез|dip)/i.test(m.name);
    const free = menu.filter((m) => m.available && !inCart.has(m.id));
    const rank = onlyDrinks
      ? [(m) => m.hit && !['drink', 'dessert'].includes(mmAuto(m)), (m) => !['drink', 'dessert'].includes(mmAuto(m))]
      : [(m) => mmAuto(m) === 'drink' && !kinds.includes('drink'), sauce, (m) => mmAuto(m) === 'drink', (m) => mmAuto(m) === 'dessert' && !kinds.includes('dessert')];
    const pick = [];
    for (const test of rank) for (const m of free) if (pick.length < 3 && !pick.includes(m) && test(m)) pick.push(m);
    if (!pick.length) return '';
    return `<section class="mm-upsell"><h3>${h(mm('upsell'))}</h3><div class="mm-upsell-row">${pick.map((m) => `<div class="mm-up">${m.image_url ? `<img src="${h(m.image_url)}" alt="" width="56" height="56" loading="lazy" decoding="async">` : `<span class="mm-up-ph">${mmIco(mmAuto(m), 22)}</span>`}<div><b>${h(m.name)}</b><small>${money(m.price)}</small></div><button type="button" class="mm-up-add" data-upsell="${h(m.id)}" aria-label="+ ${h(m.name)}">+</button></div>`).join('')}</div></section>`;
  }
  // "Oldingi zakazni takrorlash": the account's last order (its dishes that are still on the menu) back in the cart.
  async function repeatCard(box, onlyRid) {
    if (!box || !me()) return;
    let list = [];
    try {
      list = await api('/api/orders');
    } catch {
      return;
    }
    if (!Array.isArray(list) || !box.isConnected) return;
    if (typeof loadCatalog === 'function') await loadCatalog().catch(() => null);
    const o = list
      .filter((x) => x.status !== 'cancelled' && (!onlyRid || x.restaurant_id === onlyRid))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    if (!o) return;
    let items = [];
    try {
      items = JSON.parse(o.items || '[]');
    } catch {}
    const menu = (state.menu || []).filter((m) => m.restaurant_id === o.restaurant_id && m.available);
    const ok = items.filter((i) => menu.some((m) => m.id === i.id));
    const r = (state.catalog || []).find((x) => x.id === o.restaurant_id);
    if (!ok.length || !r || !box.isConnected) return;
    box.innerHTML = `<button type="button" class="mm-repeat" data-repeat><span class="mm-repeat-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg></span><span><b>${h(mm('repeat'))}</b><small>${h(mm('repeatSub')(r.name, ok.reduce((n, i) => n + (Number(i.quantity) || 1), 0)))}</small></span></button>`;
    box.querySelector('[data-repeat]').onclick = () => {
      const other = cartRead();
      if (other && other.restaurantId !== r.id && other.items.length) {
        if (!confirm(c('cartOther'))) return;
        cartWrite(null);
      }
      menus.set(r.id, menu);
      const sel = picked(r.id);
      for (const i of ok) sel.set(i.id, Math.max(1, Math.min(20, (sel.get(i.id) || 0) + (Number(i.quantity) || 1))));
      for (const i of ok) if (i.note) setNote(r.id, i.id, i.note);
      if (typeof notify === 'function') notify(mm('repeatDone'));
      // Dishes on today's stop-list are skipped, and the guest is told.
      const skipped = items.filter((i) => !String(i.id).startsWith('discount:') && !ok.some((x) => x.id === i.id)).length;
      if (skipped) setTimeout(() => say(mm('repeatSkip')(skipped), 'info'), 400);
      location.hash = '#/cart';
    };
  }
  /*
   * The menu section: two buttons on top — "Oddiy menyu" (opens / hides the dish list) and "3D menyu" (the
   * full-screen 3D book). The list is not shown until asked for (no WebGL: the list is shown, no 3D button).
   */
  let menuListOpen = false;
  /*
   * Table QR menu: a guest who scans a table's QR (public/table-qr.js) lands on #/restaurant/<id>?table=<n>.
   * The table is kept for this browser session; the menu shows "Stol #n — Menyu" and the cart sends the order
   * to that table (POST /api/orders/quick with table: n — paid at the restaurant, no address, no delivery fee).
   */
  const TQ = { uz: ['Stol', 'Menyu', 'Buyurtma shu stolga keladi', 'Stolga buyurtma berish', 'Buyurtma stolingizga qabul qilindi!', 'To‘lov restoranda', 'Boshqa stol'], ru: ['Стол', 'Меню', 'Заказ придёт на этот стол', 'Заказать на стол', 'Заказ принят на ваш стол!', 'Оплата в ресторане', 'Другой стол'], en: ['Table', 'Menu', 'Your order comes to this table', 'Order to my table', 'Your table order is in!', 'Pay at the restaurant', 'Not my table'] };
  const tq = (i) => (TQ[lang()] || TQ.uz)[i];
  function tableOf(rid) {
    try {
      const x = JSON.parse(sessionStorage.getItem('rf-table') || 'null');
      return x && x.rid === rid && Number(x.n) > 0 ? Number(x.n) : 0;
    } catch {
      return 0;
    }
  }
  // Reads ?table=<n> from the hash (once) and keeps it for this restaurant.
  function catchTable(r) {
    const n = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('table'));
    if (!(Number.isInteger(n) && n >= 1 && n <= 500)) return 0;
    try {
      sessionStorage.setItem('rf-table', JSON.stringify({ rid: r.id, n }));
    } catch {}
    return n;
  }
  function tableBadge(r) {
    const n = tableOf(r.id);
    return n ? `<div class="tqr-badge" role="note"><b>${h(tq(0))} #${n} — ${h(tq(1))}</b><small>${h(tq(2))}</small>${window.RFTableService ? window.RFTableService.clientBar(r.id, n) : ''}<button type="button" class="tqr-badge-x" data-table-off aria-label="${h(tq(6))}">×</button></div>` : '';
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('[data-table-off]')) return;
    try {
      sessionStorage.removeItem('rf-table');
    } catch {}
    e.target.closest('.tqr-badge')?.remove();
  });
  function tableForm(r, subtotal, n) {
    return `<div class="mvp-mode-banner dine tqr-cart"><b>${h(tq(0))} #${n}</b><p>${h(tq(2))} · ${h(tq(5))}</p></div><form class="mvp-dlv form" data-table-order novalidate><label>${h(c('dlvName'))}<input name="name" autocomplete="name" required minlength="2" maxlength="60" value="${h(typed.name || me()?.name || '')}"></label>${phoneField()}<label>${h(c('dlvComment'))}<input name="comment" maxlength="300" placeholder="${h(c('dlvCommentPh'))}"></label>${promoField(r)}<dl class="mvp-cart-sum">${discRow}<div class="mvp-cart-total"><dt>${h(c('cartTotal'))}</dt><dd data-total>${money(subtotal)}</dd></div></dl><p class="mvp-dlv-msg" role="status" data-dlv-msg></p><button type="submit" class="primary mvp-cart-go">${h(tq(3))}</button></form>`;
  }
  function bindTable(r, n) {
    const f = document.querySelector('#content [data-table-order]');
    if (!f) return;
    if (window.RFPhone && f.querySelector('[data-rf-phone]')) window.RFPhone.bind(f);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const msg = f.querySelector('[data-dlv-msg]'),
        btn = f.querySelector('[type=submit]');
      const name = f.elements.name.value.trim(),
        phone = f.elements.phone?.value || '';
      typed.name = name;
      if (!phone) return ((msg.textContent = c('dlvPhoneBad')), f.querySelector('.rf-phone-local, [name=phone]')?.focus());
      if (!f.reportValidity()) return;
      const cart = cartRead();
      if (!cart?.items.length) return;
      btn.disabled = true;
      msg.textContent = '';
      try {
        const res = await api('/api/orders/quick', 'POST', { ...promoBody(r), restaurantId: r.id, table: n, name, phone, comment: f.elements.comment.value.trim(), items: cart.items.map(({ id, quantity, note }) => ({ id, quantity, ...(note ? { note } : {}) })) });
        cartWrite(null);
        window.RFPromo?.clear(r.id);
        try {
          localStorage.setItem('rf-mvp-contact', JSON.stringify({ name, phone }));
        } catch {}
        if (!res.demo && !me()) refreshMe().catch(() => null);
        say(tq(4), 'success');
        page(c('cartTitle'), `<section class="panel mvp-cart mvp-dlv-done"><h2>${h(res.demo ? c('dlvDemo') : tq(4))}</h2><p>${h(r.name)} · ${h(tq(0))} #${n}</p><dl class="mvp-cart-sum"><div class="mvp-cart-total"><dt>${h(c('cartTotal'))}</dt><dd>${money(res.total ?? res.subtotal)}</dd></div></dl><p class="muted">${h(tq(5))}</p><a class="primary" href="${hubHref(r, 'menu')}">${h(tq(1))}</a></section>`);
        cartBar();
      } catch (err) {
        msg.textContent = err?.message || String(err);
        btn.disabled = false;
      }
    };
  }
  const menuInner = (r, menu, sel) => tableBadge(r) + menuBody(r, menu, sel);
  const menuBody = (r, menu, sel) => {
    const gl = webgl(),
      open = menuListOpen || !gl;
    const modes = menu.length ? `<div class="mvp-menu-modes" role="group" aria-label="${h(c('menu'))}"><button type="button" class="mvp-mode" data-menu-list aria-pressed="${open}" aria-expanded="${open}">${h(c('menuList'))}</button>${gl ? `<button type="button" class="mvp-mode mvp-mode-3d" data-book3d>${h(c('menu3dBtn'))}</button>` : ''}</div>` : '';
    if (mmState.rid !== r.id) Object.assign(mmState, { rid: r.id, cat: '', q: '' });
    const book = menu.length && gl ? `<div class="mvp-menu-modes mm-modes"><button type="button" class="mvp-mode mvp-mode-3d" data-book3d>${h(c('menu3dBtn'))}</button></div>` : '';
    void modes;
    void open;
    // In the booking wizard the heading carries the wizard's own step number (1. Menyu → 2. Vaqt va stol).
    return `<h2>${wzOn(r) ? '1. ' : ''}${h(c('menu'))}</h2><p class="muted">${h(c('menuHint'))}</p><div data-mm-repeat></div>${book}${menu.length ? `<div class="mm-tools"><label class="mm-search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><input type="search" data-mm-q value="${h(mmState.q)}" placeholder="${h(mm('search'))}" aria-label="${h(mm('search'))}" autocomplete="off" enterkeyhint="search"></label><div class="mm-cats" data-mm-cats role="toolbar">${mmCats(menu)}</div></div><div class="mvp-menu mm-list" data-mm-list>${mmList(r, menu, sel)}</div>` : `<p>${h(c('noMenu'))}</p>`}<div data-mvp-picked>${pickedSummary(r, menu)}</div>`;
  };
  /*
   * One place that changes a dish's quantity: the card, the "Selected dishes" bar and the open checkout form follow
   * (the booking sends these dishes; the prepayment step then shows the bill, the advance and the rest).
   */
  function stepDish(r, menu, id, delta) {
    const sel = picked(r.id),
      m = menu.find((x) => x.id === id);
    if (!m?.available) return sel.get(id) || 0;
    menus.set(r.id, menu);
    const other = cartRead();
    if (delta > 0 && other && other.restaurantId !== r.id && other.items.length) {
      if (!confirm(c('cartOther'))) return sel.get(id) || 0;
      cartWrite(null);
    }
    const q = Math.max(0, Math.min(20, (sel.get(id) || 0) + delta));
    q ? sel.set(id, q) : sel.delete(id);
    const card = document.querySelector(`#mvpMenu [data-dish="${CSS.escape(id)}"]`);
    if (card) card.outerHTML = dishCard(m, sel);
    const bar = document.querySelector('#mvpMenu [data-mvp-picked]');
    if (bar) bar.innerHTML = pickedSummary(r, menu);
    document.querySelectorAll('[data-mvp-form-picked]').forEach((x) => (x.innerHTML = pickedSummary(r, menu)));
    return q;
  }
  /*
   * 3D: the dish's .glb in <model-viewer> (vendored, loaded only now; auto-rotate, drag to spin, pinch to zoom),
   * with the same − / + / Add controls. A model that cannot load leaves the photo and a short note.
   */
  // The 3D book's cart button: there is no cart page here — the book closes and the page shows the chosen dishes.
  // The book's closes the book and opens the cart page (#/cart) — the same items as here.
  let glOk = null;
  const webgl = () => {
    if (glOk === null)
      try {
        const cv = document.createElement('canvas');
        glOk = !!(cv.getContext('webgl2') || cv.getContext('webgl'));
      } catch {
        glOk = false;
      }
    return glOk;
  };
  function openBook3d(r, menu, button) {
    if (button.getAttribute('aria-busy') === 'true' || typeof menuBookData !== 'function') return;
    button.setAttribute('aria-busy', 'true');
    // At once, before the 3D code starts: a full-screen "preparing" layer (its spinner runs on the compositor,
    // so it keeps turning while the phone is busy) — the first open no longer looks frozen.
    const wait = document.createElement('div');
    wait.className = 'mvp-book-wait';
    wait.setAttribute('role', 'status');
    wait.innerHTML = `<span class="mvp-book-spin" aria-hidden="true"></span><b>${h(c('book3dWait'))}</b>`;
    document.body.append(wait);
    const unwait = () => setTimeout(() => wait.remove(), 350);
    const done = () => document.documentElement.classList.remove('rf-book-open');
    window
      .RF3DLoad?.()
      .then((api) =>
        api.fullscreenMenu.open({
          data: menuBookData(r, menu),
          lang: document.documentElement.lang,
          cartQuantity: (id) => picked(r.id).get(id) || 0,
          onCartChange: (dish, delta, at) => {
            const before = picked(r.id).get(dish.id) || 0;
            const changed = stepDish(r, menu, dish.id, delta) !== before;
            if (changed) flyToCart(at, menu.find((x) => x.id === dish.id)?.image_url, delta < 0);
            return changed;
          },
          origin: button,
          onClose: () => (done(), button.focus()),
        }),
      )
      .then(() => (unwait(), setTimeout(() => document.documentElement.classList.add('rf-book-open'), 450)))
      .catch(() => (wait.remove(), done(), say(c('book3dFail'))))
      .finally(() => button.removeAttribute('aria-busy'));
  }
  let viewerLoad = null;
  const loadViewer = () => (viewerLoad ??= import('/vendor/model-viewer-4.4.0.min.js'));
  async function open3d(r, menu, id) {
    const m = menu.find((x) => x.id === id);
    if (!m?.model_3d_url) return;
    let dlg = document.getElementById('mvp3d');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'mvp3d';
      dlg.className = 'mvp-done mvp-3d-dlg';
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
      dlg.addEventListener('close', () => (dlg.innerHTML = ''));
      document.body.append(dlg);
    }
    const controls = () => {
      const q = picked(r.id).get(id) || 0;
      return q ? `<span class="mvp-qty"><button type="button" data-q="-1" aria-label="−">−</button><b>${q}</b><button type="button" data-q="1" aria-label="+">+</button></span>` : `<button type="button" class="mvp-add" data-q="1" ${m.available ? '' : 'disabled'}>${h(c('add'))}</button>`;
    };
    dlg.innerHTML = `<div class="mvp-3d-stage"><p class="mvp-3d-wait">${h(c('loading3d'))}</p></div><h2>${h(m.name)}</h2><p class="mvp-price">${money(m.price)}</p><div class="mvp-3d-controls">${controls()}</div><p class="muted mvp-3d-hint">${h(c('hint3d'))}</p><button type="button" class="quiet" data-close>${h(c('close'))}</button>`;
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    dlg.querySelector('.mvp-3d-controls').onclick = (e) => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      stepDish(r, menu, id, Number(b.dataset.q));
      dlg.querySelector('.mvp-3d-controls').innerHTML = controls();
    };
    if (!dlg.open) dlg.showModal();
    const stage = dlg.querySelector('.mvp-3d-stage');
    try {
      await loadViewer();
      if (!dlg.open) return;
      const viewer = document.createElement('model-viewer');
      Object.assign(viewer, { src: m.model_3d_url, alt: m.name });
      for (const [k, v] of Object.entries({ 'camera-controls': '', 'auto-rotate': '', 'touch-action': 'pan-y', 'shadow-intensity': '1', 'interaction-prompt': 'auto', exposure: '1' })) viewer.setAttribute(k, v);
      if (m.image_url) viewer.setAttribute('poster', m.image_url);
      viewer.addEventListener('error', () => (stage.innerHTML = `${m.image_url ? `<img src="${h(m.image_url)}" alt="" loading="lazy" decoding="async">` : '<span class="mvp-dish-ph" aria-hidden="true"></span>'}<p class="muted">${h(c('fail3d'))}</p>`));
      viewer.addEventListener('load', () => stage.querySelector('.mvp-3d-wait')?.remove());
      stage.append(viewer);
    } catch {
      stage.innerHTML = `${m.image_url ? `<img src="${h(m.image_url)}" alt="" loading="lazy" decoding="async">` : '<span class="mvp-dish-ph" aria-hidden="true"></span>'}<p class="muted">${h(c('fail3d'))}</p>`;
    }
  }
  /*
   * Restaurant showcase (the owner picks it: "Sahifa ko‘rinishi", app_settings theme:<id>):
   *  - pizza          yellow; three pizzas peeking from the top, slowly spinning; arched name; chef + courier
   *  - classic_plate  yellow; a plate spinning between a still fork and knife; waitress + courier
   *  - cozy_lamp      black; a hanging lamp whose warm light goes off for ~1.5 s every 20 s; waiter + courier
   * Under the name exactly three round buttons: ← back, table-and-chairs pick a table, cube 2D/3D hall. The left character opens
   * the menu, the courier switches to delivery (with dishes already in the cart: straight to the cart's delivery
   * checkout). Dishes picked anywhere stay in the one cart, for a delivery or as the booking's pre-order.
   * Pictures: public/showcase/*.webp (scripts/build-showcase.py cut them from the uploaded photos).
   */
  const SHOW_THEMES = ['pizza', 'classic_plate', 'cozy_lamp'];
  // A restaurant that never picked a look (demo and existing ones) gets one by its kind: Amanda → classic plate,
  // pizza / Italian → pizza, café / bakery / coffee / lounge → cozy lamp, everyone else → classic plate.
  // Only an explicit "Oddiy" (default) keeps the plain page.
  const fallbackTheme = (r) => {
    const text = `${r?.name || ''} ${r?.cuisine || ''}`.toLowerCase();
    if (r?.id === AMANDA) return 'classic_plate';
    if (/pizz|pitsa|пицц|ital|pasta/.test(text)) return 'pizza';
    if (/caf[eé]|kafe|кафе|coffee|kofe|qahva|bakery|nonvoy|lounge|choyxona|чайхан|tea/.test(text)) return 'cozy_lamp';
    return 'classic_plate';
  };
  // Off: every restaurant has the same plain page (no picker in the restaurant form either, ui/restaurant.js).
  const THEMED_PAGES = false;
  const showTheme = (r) => (!THEMED_PAGES ? '' : SHOW_THEMES.includes(r?.visual_theme) ? r.visual_theme : r?.visual_theme === 'default' ? '' : fallbackTheme(r));
  const IMG = (n, cls, extra = '') => `<img class="${cls}" src="/showcase/${n}.webp" alt="" decoding="async" ${extra}>`;
  const decorLabel = () => ({ uz: 'Dekoratsiya', ru: 'Декор', en: 'Decor' })[lang()] || 'Dekoratsiya';
  // Dekoratsiya inside a restaurant (public/decor.js): its own screen with a back link to the restaurant.
  function decorView(r, seq) {
    hubOn(false);
    return window.RFDecor.restaurantView(r, seq, { head: subHead(r, decorLabel()), bookHref: showTheme(r) || BOOKING_WIZARD ? hubHref(r, 'booking') : hubHref(r) });
  }
  function showcase(r) {
    const theme = showTheme(r);
    if (!theme) return '';
    // The small DEMO badge says it; "[DEMO]" is not repeated in the big title.
    const name = h(isDemo(r) ? r.name.replace(/^\s*\[DEMO\]\s*/i, '') : r.name);
    const top =
      theme === 'pizza'
        ? `${IMG('pizza-pepperoni', 'sh-pz sh-pz-l')}${IMG('pizza-veggie', 'sh-pz sh-pz-c')}${IMG('pizza-pepperoni-2', 'sh-pz sh-pz-r')}`
        : theme === 'classic_plate'
          ? `${IMG('fork', 'sh-fork')}${IMG('plate', 'sh-plate')}${IMG('knife', 'sh-knife')}`
          : `<span class="sh-cord" aria-hidden="true"></span>${IMG('lamp', 'sh-lamp')}<span class="sh-cone" aria-hidden="true"></span><span class="sh-bulb" aria-hidden="true"></span>`;
    // The pizzeria's name on an arc under the centre pizza (SVG text on a path; the size follows the length).
    const size = Math.max(22, Math.min(46, Math.round(560 / Math.max(6, name.length))));
    const title =
      theme === 'pizza'
        ? `<h2 class="sh-title sh-arc"><svg viewBox="0 0 400 110" role="img" aria-label="${name}"><path id="shArc" d="M20,100 Q200,0 380,100" fill="none"/><text font-size="${size}" text-anchor="middle"><textPath href="#shArc" startOffset="50%">${name}</textPath></text></svg></h2>`
        : `<h2 class="sh-title">${name}</h2>`;
    const demo = isDemo(r) ? `<span class="sh-demo" title="${h(c('demo'))}">DEMO</span>` : '';
    const who = theme === 'pizza' ? 'chef' : theme === 'classic_plate' ? 'waitress' : 'waiter';
    // Line icons (Lucide style: 24-grid, stroke 2.2, 28 px) in the theme's ink colour (currentColor).
    const ICO = (d) => `<svg class="sh-ico" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const backIco = ICO('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>');
    // A table seen from above with a chair on each side.
    const tableIco = ICO('<rect x="7" y="7" width="10" height="10" rx="2.5"/><path d="M9.5 3.2h5"/><path d="M9.5 20.8h5"/><path d="M3.2 9.5v5"/><path d="M20.8 9.5v5"/>');
    const hallIco = ICO('<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>');
    return `<section class="rf-show show-${theme}" data-show-theme="${theme}"><div class="sh-top">${top}</div>${title}${demo}<nav class="sh-circles" aria-label="${name}"><button type="button" data-sh="back"><span class="sh-ring" aria-hidden="true">${backIco}</span><small>${h(c('shBack'))}</small></button><button type="button" data-sh="table"><span class="sh-ring" aria-hidden="true">${tableIco}</span><small>${h(c('shTable'))}</small></button><button type="button" data-sh="hall"><span class="sh-ring" aria-hidden="true">${hallIco}</span><small>${h(c('shHall'))}</small></button>${window.RFDecor ? `<button type="button" data-sh="decor"><span class="sh-ring" aria-hidden="true">${ICO('<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4"/>')}</span><small>${h(decorLabel())}</small></button>` : ''}</nav><div class="sh-chars"><button type="button" class="sh-char sh-left" data-sh="menu">${IMG(who, 'sh-who')}<span class="sh-pill">${h(c('shMenu'))}</span></button><button type="button" class="sh-char sh-right" data-sh="delivery">${IMG('courier', 'sh-who')}<span class="sh-pill">${h(c('shDlv'))}</span></button></div></section>`;
  }
  let shown = null; // the restaurant page on screen: { r, menu } (for relabel)
  let lastCheckout = null; // the open checkout: { form, ctx }
  /*
   * A themed restaurant is a hub: #/restaurant/<id> shows only the showcase (fits between the top bar and the
   * bottom menu, no scrolling), and each control opens its own screen with "← Orqaga" back to the hub:
   *   #/restaurant/<id>/booking   table booking (time, guests, table, confirmation — the hall plan)
   *   #/restaurant/<id>/hall      the 2D / 3D hall plan (opens in 3D when the restaurant has one)
   *   #/restaurant/<id>/menu      the menu (list and 3D book, + adds to the one cart)
   *   #/restaurant/<id>/delivery  delivery checkout with the cart's dishes (address, phone, fee, send)
   * The cart (localStorage rf-cart) is shared by all of them. Restaurants set to "Oddiy" keep the one-page layout.
   */
  const SUBVIEWS = ['booking', 'hall', 'menu', 'delivery', 'decor'];
  const hubHref = (r, v = '') => '#/restaurant/' + encodeURIComponent(r.id) + (v ? '/' + v : '');
  const subView = () => {
    const v = (location.hash.split('/')[3] || '').split('?')[0];
    return SUBVIEWS.includes(v) ? v : '';
  };
  const hubOn = (on) => document.body.classList.toggle('rf-hub-on', on);
  // The hub fills exactly the space between where it starts and the bottom menu (no scrolling; at least 470 px).
  function fitHub() {
    const show = document.querySelector('body.rf-hub-on .rf-show');
    if (!show) return;
    const nav = document.getElementById('mobileNav');
    const navTop = nav && !nav.hidden && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().top : innerHeight;
    const top = show.getBoundingClientRect().top + scrollY;
    show.style.setProperty('--rf-hub-h', Math.max(470, Math.round(navTop - top - 10)) + 'px');
    document.body.style.setProperty('--rf-hub-top', Math.round(show.getBoundingClientRect().top) + 'px');
  }
  window.addEventListener('resize', fitHub, { passive: true });
  window.addEventListener('hashchange', () => {
    if (!/^#\/restaurant\/[^/]+\/?$/.test(location.hash)) hubOn(false);
  });
  function subHead(r, title) {
    return `<div class="rf-subhead"><a class="rf-subback" href="${hubHref(r)}">${h(c('shBack'))}</a><div class="rf-subtitle"><b>${h(isDemo(r) ? r.name.replace(/^\s*\[DEMO\]\s*/i, '') : r.name)}</b>${isDemo(r) ? '<span class="sh-demo">DEMO</span>' : ''}</div></div><h2 class="rf-subh">${h(title)}</h2>`;
  }
  async function restaurant(r, menu, seq) {
    shown = { r, menu };
    menus.set(r.id, menu);
    if (subView() === 'decor' && window.RFDecor) return decorView(r, seq);
    // "Bron qilish" on every page theme (Oddiy included) and the hall button open the 4-step wizard.
    if (BOOKING_WIZARD && (subView() === 'booking' || subView() === 'hall')) return bookingWizard(r, menu, seq, subView() === 'hall' ? 2 : 1);
    const atTable = catchTable(r);
    if (atTable) {
      setMode('dinein');
      menuListOpen = true;
      if (showTheme(r)) return location.replace(hubHref(r, 'menu'));
    }
    if (showTheme(r)) return restaurantHub(r, menu, seq, subView());
    hubOn(false);
    const sel = picked(r.id);
    page(r.name, `${showcase(r)}<a class="link back rf-back3d" href="#/discover">${h(c('back'))}</a>${addressBlock(r)}${isDemo(r) ? `<p class="notice mvp-demo-note">${h(c('demo'))}</p>` : ''}${modeSwitch(r, getMode(r), true)}${!showTheme(r) && window.RFDecor ? `<a class="rf-dec-entry" href="${hubHref(r, 'decor')}">${h(decorLabel())}</a>` : ''}${r.cuisine ? `<p class="mvp-place">${h(r.cuisine)}</p>` : ''}${window.RFAmen ? window.RFAmen.chips(r.amenities) : ''}${window.RFBanquet ? `<div class="bq-row">${window.RFBanquet.button(r)}</div>` : ''}<p class="notice mvp-dlv-hint" data-dlv-hint hidden>${h(c('deliveryHint'))}${Number(r.delivery_fee) >= 0 ? ` · ${h(c('deliveryFee'))}: <b>${money(r.delivery_fee)}</b>` : ''}${r.delivery_minutes ? ` · ~${Number(r.delivery_minutes)} ${h(c('min'))}` : ''}</p>${BOOKING_WIZARD ? `<section class="panel mvp-step rfw-entry" id="mvpHall"><h2>${h(wt('title'))}</h2><ol class="rfw-mini">${wt('steps').map((x, i) => `<li><b>${i + 1}</b> ${h(x)}</li>`).join('')}</ol><a class="primary rfw-entry-go" href="${hubHref(r, 'booking')}">${h(wt('start'))}</a></section>` : `<section class="panel mvp-step" id="mvpHall"><h2>${h(c('hall'))}</h2><p class="muted">${h(c('hallHint'))}</p><div class="booking-panel" id="bookingPlan"><p>…</p></div></section>`}<section class="panel mvp-step" id="mvpMenu">${menuInner(r, menu, sel)}</section>${window.RFReviews ? `<section class="panel rf-rev" data-reviews><p class="muted">…</p></section>` : ''}`);
    window.RFReviews?.section(document.querySelector('#content [data-reviews]'), r.id);
    const box = document.getElementById('mvpMenu');
    menuExtras(box, r, menu);
    repeatCard(box.querySelector('[data-mm-repeat]'), r.id);
    // Delivery: no hall — the menu list opens and the dishes go to the cart (address and payment there).
    const applyMode = (mode) => {
      document.getElementById('mvpHall')?.toggleAttribute('hidden', mode === 'delivery');
      document.querySelector('[data-dlv-hint]')?.toggleAttribute('hidden', mode !== 'delivery');
      document.querySelectorAll('.mvp-modeswitch [data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      if (mode === 'delivery' && !menuListOpen) {
        menuListOpen = true;
        box.innerHTML = menuInner(r, menu, picked(r.id));
      }
    };
    document.querySelector('#content .mvp-modeswitch')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (!b) return;
      if (b.getAttribute('aria-disabled') === 'true') return say(c('dlvOff'), 'info');
      setMode(b.dataset.mode);
      applyMode(b.dataset.mode);
    });
    applyMode(getMode(r));
    // Showcase buttons and characters.
    document.querySelector('#content .rf-show')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sh]');
      if (!b) return;
      const go = (el) => el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const act = b.dataset.sh;
      if (act === 'back') return history.length > 1 ? history.back() : (location.hash = '#/discover');
      if (act === 'decor') return (location.hash = hubHref(r, 'decor'));
      if (act === 'table' || act === 'hall') {
        setMode('dinein');
        applyMode('dinein');
        go(document.getElementById(act === 'hall' ? 'clientFloorPlan' : 'mvpHall') || document.getElementById('mvpHall'));
        // 2D 3D when the restaurant has a 3D hall.
        if (act === 'hall') setTimeout(() => document.getElementById('view3dBtn')?.click(), 450);
        return;
      }
      if (act === 'menu') {
        if (!menuListOpen) {
          menuListOpen = true;
          box.innerHTML = menuInner(r, menu, picked(r.id));
        }
        return go(box);
      }
      if (act === 'delivery') {
        if (!canDeliver(r)) return say(c('dlvOff'), 'info');
        setMode('delivery');
        // Dishes already chosen go straight to the delivery checkout; otherwise the menu opens for delivery.
        if (picked(r.id).size) return (location.hash = '#/cart');
        applyMode('delivery');
        go(box);
      }
    });
    // The 3D menu's code is downloaded (not run) once the menu section is near the screen.
    if (webgl() && window.RF3DPrefetch && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        (window.requestIdleCallback || setTimeout)(() => window.RF3DPrefetch());
      }, { rootMargin: '600px' });
      io.observe(box);
    }
    box.addEventListener('click', (e) => {
      // The full-screen 3D menu book: − / + in the book change the same dishes as the cards here.
      const book = e.target.closest('[data-book3d]');
      if (book) return openBook3d(r, menu, book);
      const list = e.target.closest('[data-menu-list]');
      if (list) {
        menuListOpen = list.getAttribute('aria-pressed') !== 'true';
        list.setAttribute('aria-pressed', String(menuListOpen));
        list.setAttribute('aria-expanded', String(menuListOpen));
        box.querySelector('.mvp-menu')?.toggleAttribute('hidden', !menuListOpen);
        return;
      }
      const v = e.target.closest('[data-3d]');
      if (v) return open3d(r, menu, v.dataset['3d']);
      const b = e.target.closest('[data-step]');
      if (!b) return;
      const card = b.closest('[data-dish]'),
        img = card.querySelector('.mvp-dish-media img'),
        id = card.dataset.dish,
        step = Number(b.dataset.step),
        at = centre(img && step > 0 ? img : b),
        before = picked(r.id).get(id) || 0;
      const now = stepDish(r, menu, id, step);
      if (now !== before) flyToCart(at, img?.currentSrc || img?.src, step < 0);
      if (!before && now === 1) say(mm('added')(menu.find((m) => m.id === id)?.name || ''), 'success');
    });
    // "Davom etish / Bron qilish" on the cart page: straight to the hall (the dishes are already picked).
    let toHall = false;
    try {
      toHall = sessionStorage.getItem('rf-cart-go') === r.id;
      sessionStorage.removeItem('rf-cart-go');
    } catch {}
    if (toHall && BOOKING_WIZARD) return location.replace(hubHref(r, 'booking'));
    if (toHall) setTimeout(() => document.getElementById('mvpHall')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
    else if (atTable) setTimeout(() => box.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
    cartBar();
    await bookingPlan(r.id, r, seq);
  }

  /*
   * The 4-step booking wizard — #/restaurant/<id>/booking, the same for every page theme (Oddiy, Pitsa, Klassik
   * restoran, Shinam kafe and any future one), like the owner's setup wizard:
   *   1. Menyu          dishes (− / +, live subtotal) and the restaurant's own Dekoratsiyalar; "Taomsiz davom etish"
   *   2. Vaqt va stol   date, arrival time (the restaurant's lead-time rule), the 2D / 3D / 360° hall (ui/tables.js)
   *   3. Tasdiqlash     the summary (restaurant, time, table, guests, dishes, decorations, note) and the money:
   *                     Jami summa / Oldindan to‘lov (zaklad) / Qolgan summa (kassada) → "Bronni tasdiqlash"
   *   4. To‘lov         the 20-minute card-transfer window (countdown, amount, card + "Nusxalash", optional receipt,
   *                     "To‘lov qildim"), or — with no prepayment — the receipt with the QR code at once.
   * One page with four sections: the hall stays mounted while hidden, so the time and the table survive going back.
   */
  const BOOKING_WIZARD = true;
  const WZ = {
    uz: { title: 'Bron qilish', tgFirst: 'Bronni tasdiqlash uchun Telegram orqali kirish kerak bo‘ladi.', start: 'Bron qilish', steps: ['Menyu', 'Vaqt va stol', 'Tasdiqlash', 'To‘lov'], menuHint: 'Oldindan taom va dekoratsiya tanlashingiz mumkin — bu ixtiyoriy.', next1: 'Keyingi: Vaqt va stol', skip: 'Taomsiz davom etish', next2: 'Keyingi: Tasdiqlash', back: 'Orqaga', pickFirst: 'Avval zaldan stol tanlang.', decor: 'Dekoratsiyalar', decorHint: 'Restoranning o‘z bezaklari — bron bilan birga tayyorlanadi.', subtotal: 'Tanlanganlar', review: 'Bron tafsilotlari', restaurant: 'Restoran', when: 'Sana va vaqt', table: 'Stol', guests: 'Mehmonlar', dishes: 'Taomlar', decorL: 'Dekoratsiyalar', none: 'Tanlanmagan', note: 'Maxsus izoh (ixtiyoriy)', notePh: 'Masalan: deraza yonida, bolalar stuli kerak…', fee: 'Xizmat haqi', total: 'Jami summa', prepay: 'Oldindan to‘lov (zaklad)', rest: 'Qolgan summa (kassada to‘lanadi)', noPrepay: 'Oldindan to‘lov talab qilinmaydi — bron darhol tasdiqlanadi.', prepayNote: 'Tasdiqlagach, to‘lov uchun 20 daqiqa beriladi. To‘liq summani ham to‘lashingiz mumkin.', confirm: 'Bronni tasdiqlash', seats: 'kishilik', floor: 'qavat', done: 'Broningiz tasdiqlandi!', checking: 'To‘lov tekshirilmoqda — restoran tasdiqlagach, chek va QR-kod shu yerda ochiladi.', paid: 'To‘lov tasdiqlandi! Chek va QR-kod tayyor.', gone: 'Bron bekor qilindi (to‘lov vaqti tugadi yoki to‘lov topilmadi).', myBookings: 'Bronlarim', chosen: 'Tanlangan stol', edit: 'O‘zgartirish', guestsN: 'kishi' },
    ru: { title: 'Бронирование', tgFirst: 'Для подтверждения брони нужно будет войти через Telegram.', start: 'Забронировать', steps: ['Меню', 'Время и стол', 'Подтверждение', 'Оплата'], menuHint: 'Можно заранее выбрать блюда и декор — это необязательно.', next1: 'Далее: время и стол', skip: 'Продолжить без блюд', next2: 'Далее: подтверждение', back: 'Назад', pickFirst: 'Сначала выберите стол в зале.', decor: 'Декор', decorHint: 'Собственный декор ресторана — готовится к вашей брони.', subtotal: 'Выбрано', review: 'Детали брони', restaurant: 'Ресторан', when: 'Дата и время', table: 'Стол', guests: 'Гости', dishes: 'Блюда', decorL: 'Декор', none: 'Не выбрано', note: 'Особые пожелания (необязательно)', notePh: 'Например: у окна, нужен детский стул…', fee: 'Обслуживание', total: 'Итого', prepay: 'Предоплата (залог)', rest: 'Остаток (оплата на кассе)', noPrepay: 'Предоплата не нужна — бронь подтверждается сразу.', prepayNote: 'После подтверждения на оплату даётся 20 минут. Можно оплатить и всю сумму.', confirm: 'Подтвердить бронь', seats: 'мест', floor: 'этаж', done: 'Ваша бронь подтверждена!', checking: 'Оплата проверяется — после подтверждения рестораном здесь появятся чек и QR-код.', paid: 'Оплата подтверждена! Чек и QR-код готовы.', gone: 'Бронь отменена (время оплаты вышло или оплата не найдена).', myBookings: 'Мои брони', chosen: 'Выбранный стол', edit: 'Изменить', guestsN: 'гостей' },
    en: { title: 'Book a table', tgFirst: 'You will need to sign in with Telegram to confirm the booking.', start: 'Book a table', steps: ['Menu', 'Time & table', 'Confirm', 'Payment'], menuHint: 'You can pick dishes and decorations in advance — optional.', next1: 'Next: time & table', skip: 'Continue without food', next2: 'Next: confirm', back: 'Back', pickFirst: 'Pick a table in the hall first.', decor: 'Decorations', decorHint: 'The restaurant’s own decorations — prepared for your booking.', subtotal: 'Selected', review: 'Booking details', restaurant: 'Restaurant', when: 'Date & time', table: 'Table', guests: 'Guests', dishes: 'Dishes', decorL: 'Decorations', none: 'None', note: 'Special note (optional)', notePh: 'E.g. by the window, a high chair…', fee: 'Service fee', total: 'Total', prepay: 'Prepayment (deposit)', rest: 'Remaining (pay at the till)', noPrepay: 'No prepayment needed — the booking is confirmed at once.', prepayNote: 'After confirming you have 20 minutes to pay. You may also pay the full amount.', confirm: 'Confirm booking', seats: 'seats', floor: 'floor', done: 'Your booking is confirmed!', checking: 'Payment being checked — once the restaurant confirms, the receipt and QR code open here.', paid: 'Payment confirmed! Your receipt and QR code are ready.', gone: 'The booking was cancelled (payment time ran out or the payment was not found).', myBookings: 'My bookings', chosen: 'Chosen table', edit: 'Change', guestsN: 'guests' },
  };
  const wt = (k) => (WZ[lang()] || WZ.uz)[k];
  let wz = null; // { r, menu, step, ctx, res, note }
  let wzBuilding = false;
  const wzOn = (r) => !!(wz && wz.r === r && (wzBuilding || document.getElementById('rfWizard')));
  const wzDishTotal = (r, menu) => [...picked(r.id)].reduce((s, [id, q]) => s + (Number(menu.find((m) => m.id === id)?.price) || 0) * q, 0);
  const wzDecorRows = (r) => {
    const x = window.RFDecor?.picksOf?.(r.id),
      list = wz?.decor || [];
    return x ? Object.entries(x.items).map(([id, q]) => ({ d: list.find((d) => d.id === id), q })).filter((y) => y.d) : [];
  };
  const wzDecorTotal = (r) => wzDecorRows(r).reduce((s, y) => s + (Number(y.d.price) || 0) * y.q, 0);
  function wzMoney(r, ctx) {
    const subtotal = wzDishTotal(r, wz.menu) + wzDecorTotal(r),
      p = ctx?.prepay || {},
      min = Number(p.min) || 50000,
      // The least prepayment by the bill: the same steps as minAdvance() in app/deposits.ts.
      stepOf = (sum) => (sum <= 300000 ? 50000 : sum <= 1000000 ? 100000 : 200000 + 100000 * Math.max(0, Math.floor(sum / 2000000) - 1)),
      n = ctx?.tables?.length || 1;
    // The same rule as the server (app/api/bookings/quick): the bill is the pre-order, or the deposit itself.
    const required = Math.max(Number(p.deposit) || 0, n > 1 ? min * n : 0);
    const total = p.enabled ? Math.max(subtotal, required) : subtotal;
    const prepay = p.enabled && total > 0 ? Math.min(total, Math.max(required, min, stepOf(total))) : 0;
    // The restaurant's service fee is paid at the till with the rest (the same sum as on the receipt).
    const feePercent = Number(p.serviceFee) || 0,
      fee = Math.round((subtotal * feePercent) / 100),
      bill = Math.max(total, subtotal + fee);
    return { subtotal, total: bill, fee, feePercent, prepay, rest: Math.max(0, bill - prepay) };
  }
  function wzGo(n) {
    const root = document.getElementById('rfWizard');
    if (!root || !wz) return;
    if (wz.res && n < 4) return;
    if (n === 3 && !(wz.ctx && document.getElementById('specificBookingForm'))) {
      say(wt('pickFirst'), 'info');
      n = 2;
    }
    wz.step = n;
    root.querySelectorAll('[data-wz]').forEach((sec) => (sec.hidden = Number(sec.dataset.wz) !== n));
    root.querySelectorAll('[data-wz-pill]').forEach((li) => {
      const k = Number(li.dataset.wzPill);
      li.classList.toggle('is-done', k < n);
      li.classList.toggle('is-on', k === n);
      li.toggleAttribute('aria-current', k === n);
      li.querySelector('button').disabled = !!wz.res || k >= n;
    });
    root.querySelector('[data-wz-fill]').style.width = ((n - 1) / 3) * 100 + '%';
    if (n === 1) wzSub();
    if (n === 3) wzReview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function wzSub() {
    const el = document.querySelector('#rfWizard [data-wz-sub]');
    if (el && wz) el.textContent = money(wzDishTotal(wz.r, wz.menu) + wzDecorTotal(wz.r));
  }
  // Step 2: a table was chosen in the hall — the "Tanlangan stol" bar with "Keyingi: Tasdiqlash".
  function wzTablePicked(form, ctx) {
    wz.ctx = ctx;
    const tables = ctx.tables?.length ? ctx.tables : [ctx.table];
    const start = document.getElementById('planStart')?.value || '',
      end = document.getElementById('planEnd')?.value || '',
      date = document.getElementById('planDate')?.value || '';
    form.className = 'rfw-picked';
    form.innerHTML = `<p><span>${h(wt('chosen'))}</span><b>${tables.map((x) => '#' + x.number).join(', ')} · ${h(String(ctx.maxGuests || ctx.table.seats))} ${h(wt('seats'))}</b><small>${h(date)} · ${h(start)}–${h(end)}</small></p><button type="button" class="primary" data-wz-next3>${h(wt('next2'))}</button>`;
    form.querySelector('[data-wz-next3]').onclick = () => wzGo(3);
  }
  // Step 3: the summary card + the guest form (public/mvp.js checkoutForm) + the note.
  function wzReview() {
    const r = wz.r,
      ctx = wz.ctx,
      root = document.querySelector('#rfWizard [data-wz="3"]');
    const tables = ctx.tables?.length ? ctx.tables : [ctx.table];
    const date = document.getElementById('planDate')?.value || '',
      start = document.getElementById('planStart')?.value || '',
      end = document.getElementById('planEnd')?.value || '';
    const dishes = [...picked(r.id)].map(([id, q]) => ({ m: wz.menu.find((x) => x.id === id), q })).filter((x) => x.m);
    const decor = wzDecorRows(r);
    const m = wzMoney(r, ctx);
    const list = (rows) => (rows.length ? `<ul>${rows.map((x) => `<li><span>${h(x.name)} × ${x.q}</span><b>${money(x.sum)}</b></li>`).join('')}</ul>` : `<p class="muted">${h(wt('none'))}</p>`);
    const zone = ctx.zone ? ' · ' + ctx.zone : ctx.floor ? ` · ${ctx.floor}-${wt('floor')}` : '';
    root.querySelector('[data-wz-review]').innerHTML = `<article class="rfw-card"><h2>${h(wt('review'))}</h2><dl class="rfw-dl"><div><dt>${h(wt('restaurant'))}</dt><dd>${h(r.name)}</dd></div>${addressOf(r) ? `<div><dt>${h(at(0))}</dt><dd>${h(addressOf(r))}</dd></div>` : ''}<div><dt>${h(wt('when'))}</dt><dd>${h(date)} · ${h(start)}–${h(end)}</dd></div><div><dt>${h(wt('table'))}</dt><dd>${tables.map((x) => '#' + x.number).join(', ')} · ${h(String(ctx.maxGuests || ctx.table.seats))} ${h(wt('seats'))}${h(zone)}</dd></div></dl><h3>${h(wt('dishes'))}</h3>${list(dishes.map((x) => ({ name: x.m.name, q: x.q, sum: x.m.price * x.q })))}<h3>${h(wt('decorL'))}</h3>${list(decor.map((x) => ({ name: x.d.name, q: x.q, sum: x.d.price * x.q })))}<button type="button" class="link rfw-edit" data-wz-edit>${h(wt('edit'))}</button><dl class="rfw-money">${m.fee ? `<div><dt>${h(wt('fee'))} (${m.feePercent}%)</dt><dd>${money(m.fee)}</dd></div>` : ''}<div><dt>${h(wt('total'))}</dt><dd>${money(m.total)}</dd></div><div class="pre"><dt>${h(wt('prepay'))}</dt><dd>${money(m.prepay)}</dd></div><div class="rest"><dt>${h(wt('rest'))}</dt><dd>${money(m.rest)}</dd></div></dl><p class="rfw-paynote">${h(m.prepay ? wt('prepayNote') : wt('noPrepay'))}</p>${m.prepay ? `<p class="mvp-refund-rule">${h(c('refundRule'))}</p>` : ''}</article>`;
    root.querySelector('[data-wz-edit]').onclick = () => wzGo(1);
    const form = root.querySelector('[data-wz-form]');
    checkoutForm(form, { ...ctx, onBooked: wzBooked, note: () => (wz.note = form.querySelector('[data-wz-note]')?.value.trim() || '') });
    // The checkout's own slot / dishes lines are in the card above; its ✕ goes back to the hall (the table stays).
    form.querySelectorAll('.mvp-slot,.mvp-add-hint,[data-mvp-form-picked],[data-decor-sum]').forEach((el) => el.remove());
    const cancel = form.querySelector('[data-mvp-cancel]');
    if (cancel) {
      cancel.textContent = wt('back');
      cancel.onclick = (e) => (e.preventDefault(), wzGo(2));
    }
    const btn = form.querySelector('.mvp-confirm');
    btn.insertAdjacentHTML('beforebegin', `<label class="rfw-note">${h(wt('note'))}<textarea data-wz-note maxlength="300" rows="2" placeholder="${h(wt('notePh'))}">${h(wz.note || '')}</textarea></label>`);
    const label = () => (btn.disabled ? null : (btn.textContent = '' + wt('confirm')));
    label();
    new MutationObserver(() => !btn.disabled && !btn.textContent.includes(wt('confirm')) && label()).observe(btn, { childList: true });
  }
  // Booked: step 4 — the payment window, or the receipt and QR at once.
  function wzBooked(res) {
    wz.res = res;
    wzGo(4);
    const box = document.querySelector('#rfWizard [data-wz-pay]');
    if (res.demo) return done({ ...res, restaurantId: wz.r.id });
    if (res.payment) {
      box.innerHTML = '<div class="rfw-paybox"></div><div data-wz-after></div>';
      return payStep(res, { host: box.querySelector('.rfw-paybox'), onSent: () => wzWatch(res.id, box) });
    }
    wzReceipt(res.id, box, wt('done'));
  }
  function wzReceipt(id, box, title) {
    box.innerHTML = `<div class="rfw-done"><div class="mvp-done-check" aria-hidden="true">✓</div><h2>${h(title.replace(/^\s*/, ''))}</h2></div><div class="rfw-receipt" data-wz-receipt><p class="muted">…</p></div>`;
    if (window.RFReceipt?.mount) window.RFReceipt.mount(box.querySelector('[data-wz-receipt]'), id);
  }
  // After "To‘lov qildim": the state is asked every 8 s; the restaurant's opens the receipt here.
  function wzWatch(id, box) {
    const after = box.querySelector('[data-wz-after]');
    after.innerHTML = `<p class="rfw-checking">${h(wt('checking'))}</p>`;
    const tick = async () => {
      if (!box.isConnected) return;
      try {
        const s = await api('/api/bookings/p2p?status=1&id=' + encodeURIComponent(id));
        if (s.state === 'paid' || s.state === 'confirmed') return wzReceipt(id, box, wt('paid'));
        if (s.state === 'cancelled') return (after.innerHTML = `<p class="rfw-checking bad">${h(wt('gone'))}</p>`);
      } catch {}
      setTimeout(tick, 8000);
    };
    setTimeout(tick, 8000);
  }
  async function wzDecor(r, root) {
    const box = root.querySelector('[data-wz-decor]');
    if (!box || !window.RFDecor?.listOf) return box?.remove();
    try {
      wz.decor = await window.RFDecor.listOf(r.id);
    } catch {
      wz.decor = [];
    }
    if (!wz.decor.length || !box.isConnected) return box.remove();
    const draw = () => {
      const x = window.RFDecor.picksOf(r.id);
      const n = Object.values(x.items).reduce((s, q) => s + q, 0);
      box.querySelector('[data-wz-decor-n]').textContent = n ? `· ${n}` : '';
      box.querySelector('[data-wz-decor-list]').innerHTML = wz.decor
        .map((d) => {
          const q = x.items[d.id] || 0;
          return `<div class="rfw-dec${q ? ' on' : ''}" data-wz-dec="${h(d.id)}">${d.image ? `<img src="${h(d.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '<span class="rfw-dec-ph" aria-hidden="true"></span>'}<div><b>${h(d.name)}</b><small>${money(d.price)}</small></div><span class="rfw-qty"><button type="button" data-dq="-1" aria-label="−" ${q ? '' : 'disabled'}>−</button><b>${q}</b><button type="button" data-dq="1" aria-label="+">+</button></span></div>`;
        })
        .join('');
      wzSub();
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dq]');
      if (!b) return;
      const id = b.closest('[data-wz-dec]').dataset.wzDec,
        q = window.RFDecor.picksOf(r.id).items[id] || 0;
      window.RFDecor.setQty(r.id, id, Math.max(0, q + Number(b.dataset.dq)));
      draw();
    });
    draw();
    if (Object.keys(window.RFDecor.picksOf(r.id).items).length) box.open = true;
  }
  async function bookingWizard(r, menu, seq, first = 1) {
    hubOn(false);
    setMode('dinein');
    menuListOpen = true;
    wz = { r, menu, step: 1, ctx: null, res: null, note: '', decor: [] };
    const pills = wt('steps')
      .map((x, i) => `<li data-wz-pill="${i + 1}"><button type="button" data-wz-to="${i + 1}"><span class="rfw-num">${i + 1}</span><span class="rfw-lbl">${h(x)}</span></button></li>`)
      .join('');
    wzBuilding = true;
    page(
      r.name,
      `${subHead(r, wt('title'))}<div class="rfw" id="rfWizard"><nav class="rfw-head" aria-label="${h(wt('title'))}"><ol class="rfw-steps">${pills}</ol><div class="rfw-bar" aria-hidden="true"><span data-wz-fill></span></div></nav>` +
        `<section class="rfw-step" data-wz="1">${telegramMode() && !tgUser() ? `<p class="rfw-tg" role="note" data-wz-tg>${h(wt('tgFirst'))}</p>` : ''}<p class="muted rfw-hint">${h(wt('menuHint'))}</p><section class="panel mvp-step" id="mvpMenu">${menuInner(r, menu, picked(r.id))}</section>${window.RFDecor ? `<details class="panel rfw-decor" data-wz-decor><summary>${h(wt('decor'))} <small data-wz-decor-n></small></summary><p class="muted">${h(wt('decorHint'))}</p><div class="rfw-dec-list" data-wz-decor-list><p class="muted">…</p></div></details>` : ''}<div class="rfw-foot"><div class="rfw-sub"><small>${h(wt('subtotal'))}</small><b data-wz-sub>${money(0)}</b></div><button type="button" class="primary" data-wz-to="2">${h(wt('next1'))}</button><button type="button" class="link rfw-skip" data-wz-to="2">${h(wt('skip'))}</button></div></section>` +
        `<section class="rfw-step" data-wz="2" hidden><section class="panel mvp-step rf-sub" id="mvpHall"><h2 class="rf-sr">2. ${h(c('hall'))}</h2><p class="muted">${h(c('hallHint'))}</p><div class="booking-panel" id="bookingPlan"><p>…</p></div></section><div class="rfw-foot"><button type="button" class="quiet" data-wz-to="1">${h(wt('back'))}</button><button type="button" class="primary" data-wz-to="3">${h(wt('next2'))}</button></div></section>` +
        `<section class="rfw-step" data-wz="3" hidden><div data-wz-review></div><form class="form mvp-checkout" data-wz-form></form></section>` +
        `<section class="rfw-step" data-wz="4" hidden><div data-wz-pay></div></section></div>`,
    );
    wzBuilding = false;
    const root = document.getElementById('rfWizard');
    root.addEventListener('click', (e) => {
      const go = e.target.closest('[data-wz-to]');
      if (go && !go.disabled) return wzGo(Number(go.dataset.wzTo));
    });
    // Step 1: the same menu cards and − / + as the menu screen.
    const box = document.getElementById('mvpMenu');
    menuExtras(box, r, menu);
    repeatCard(box.querySelector('[data-mm-repeat]'), r.id);
    box.addEventListener('click', (e) => {
      const book = e.target.closest('[data-book3d]');
      if (book) return openBook3d(r, menu, book);
      const v = e.target.closest('[data-3d]');
      if (v) return open3d(r, menu, v.dataset['3d']);
      const b = e.target.closest('[data-step]');
      if (!b) return;
      const card = b.closest('[data-dish]'),
        img = card.querySelector('.mvp-dish-media img'),
        id = card.dataset.dish,
        step = Number(b.dataset.step),
        at = centre(img && step > 0 ? img : b),
        before = picked(r.id).get(id) || 0;
      const now = stepDish(r, menu, id, step);
      if (now !== before) flyToCart(at, img?.currentSrc || img?.src, step < 0);
      wzSub();
    });
    wzGo(first);
    wzDecor(r, root);
    cartBar();
    await bookingPlan(r.id, r, seq);
    if (first === 2) setTimeout(() => document.getElementById('view3dBtn')?.click(), 300);
  }

  async function restaurantHub(r, menu, seq, view) {
    // "Davom etish / Bron qilish" from the cart lands on the booking screen.
    try {
      if (!view && sessionStorage.getItem('rf-cart-go') === r.id) {
        sessionStorage.removeItem('rf-cart-go');
        location.replace(hubHref(r, 'booking'));
        return;
      }
    } catch {}
    hubOn(!view);
    if (!view) {
      page(r.name, `<div class="rf-hub">${showcase(r)}</div>`);
      scrollTo(0, 0);
      fitHub();
      requestAnimationFrame(fitHub);
      cartBar();
      document.querySelector('#content .rf-show')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sh]');
        if (!b) return;
        const act = b.dataset.sh;
        if (act === 'back') return (location.hash = '#/discover');
        if (act === 'decor') return (location.hash = hubHref(r, 'decor'));
        if (act === 'table') return (location.hash = hubHref(r, 'booking'));
        if (act === 'hall') return (location.hash = hubHref(r, 'hall'));
        if (act === 'menu') return (location.hash = hubHref(r, 'menu'));
        if (act === 'delivery') {
          if (!canDeliver(r)) return say(c('dlvOff'), 'info');
          setMode('delivery');
          location.hash = hubHref(r, 'delivery');
        }
      });
      // The 3D menu's code is downloaded in idle time, ready for the menu screen.
      if (webgl() && window.RF3DPrefetch) (window.requestIdleCallback || setTimeout)(() => window.RF3DPrefetch());
      return;
    }
    if (view === 'delivery') {
      setMode('delivery');
      const x = cartRead();
      if (x?.restaurantId === r.id && x.items.length) return cartPage(seq, { hub: r });
      const fee = Number(r.delivery_fee) || 0;
      page(r.name, `${subHead(r, c('shDlv'))}<section class="panel mvp-cart-empty rf-sub"><p class="mvp-cart-big" aria-hidden="true"></p><h2>${h(c('cartEmpty'))}</h2><p class="muted">${h(c('deliveryHint'))} · ${h(c('deliveryFee'))}: <b>${money(fee)}</b> · ${h(etaText(r))}</p><a class="primary" href="${hubHref(r, 'menu')}">${h(c('shMenu'))}</a></section>`);
      return cartBar();
    }
    if (view === 'menu') {
      menuListOpen = true;
      const next = `<div class="rf-sub-next"><a class="quiet" href="${hubHref(r, 'booking')}">${h(c('shTable'))}</a>${canDeliver(r) ? `<a class="primary" href="${hubHref(r, 'delivery')}">${h(c('shDlv'))}</a>` : ''}</div>`;
      page(r.name, `${subHead(r, c('shMenu'))}<section class="panel mvp-step rf-sub" id="mvpMenu">${menuInner(r, menu, picked(r.id))}</section>${next}`);
      const box = document.getElementById('mvpMenu');
      menuExtras(box, r, menu);
      repeatCard(box.querySelector('[data-mm-repeat]'), r.id);
      box.addEventListener('click', (e) => {
        const book = e.target.closest('[data-book3d]');
        if (book) return openBook3d(r, menu, book);
        const list = e.target.closest('[data-menu-list]');
        if (list) {
          menuListOpen = list.getAttribute('aria-pressed') !== 'true';
          list.setAttribute('aria-pressed', String(menuListOpen));
          list.setAttribute('aria-expanded', String(menuListOpen));
          box.querySelector('.mvp-menu')?.toggleAttribute('hidden', !menuListOpen);
          return;
        }
        const v = e.target.closest('[data-3d]');
        if (v) return open3d(r, menu, v.dataset['3d']);
        const b = e.target.closest('[data-step]');
        if (!b) return;
        const card = b.closest('[data-dish]'),
          img = card.querySelector('.mvp-dish-media img'),
          id = card.dataset.dish,
          step = Number(b.dataset.step),
          at = centre(img && step > 0 ? img : b),
          before = picked(r.id).get(id) || 0;
        const now = stepDish(r, menu, id, step);
      if (now !== before) flyToCart(at, img?.currentSrc || img?.src, step < 0);
      if (!before && now === 1) say(mm('added')(menu.find((m) => m.id === id)?.name || ''), 'success');
      });
      return cartBar();
    }
    // booking / hall: the hall plan with the time, guests, table choice and the checkout (tables.js bookingPlan).
    setMode('dinein');
    const hall = view === 'hall';
    page(r.name, `${subHead(r, hall ? c('shHall') : c('shTable'))}${window.RFAmen ? window.RFAmen.chips(r.amenities) : ''}${window.RFBanquet ? `<div class="bq-row">${window.RFBanquet.button(r)}</div>` : ''}<section class="panel mvp-step rf-sub" id="mvpHall"><h2 class="rf-sr">${h(c('hall'))}</h2><p class="muted">${h(c('hallHint'))}</p>${pickedSummary(r, menu) ? `<div data-mvp-picked>${pickedSummary(r, menu)}</div>` : ''}<div class="booking-panel" id="bookingPlan"><p>…</p></div></section>${window.RFReviews ? `<section class="panel rf-rev rf-sub" data-reviews><p class="muted">…</p></section>` : ''}`);
    window.RFReviews?.section(document.querySelector('#content [data-reviews]'), r.id);
    cartBar();
    await bookingPlan(r.id, r, seq);
    // 2D 3D: the hall screen opens in 3D where the restaurant has a 3D hall.
    if (hall) {
      document.getElementById('clientFloorPlan')?.scrollIntoView({ block: 'start' });
      setTimeout(() => document.getElementById('view3dBtn')?.click(), 300);
    }
  }

  /*
   * #/cart — the cart as its own page (top bar and bottom menu stay): the dishes with − / + and remove, the sum,
   * the money lines the booking will carry (total / paid / remaining — the advance is chosen at the payment step),
   * and "Davom etish / Bron qilish" → the restaurant's hall with these dishes already in the booking.
   */
  // Delivery checkout in the cart: name, phone, address (+ optional location pin and comment), the bill with
  // the delivery fee; POST /api/orders/quick sends it to the restaurant's Telegram and its dashboard.
  const dlv = { lat: null, lng: null };
  // "35–40 daqiqa (taxminan)": kitchen 15–20 min + the road from the restaurant to the pinned spot
  // (ui/restaurant.js deliveryText); the restaurant's own figure when it set one.
  const etaText = (r) => (Number(r.delivery_minutes) > 0 ? `~${Number(r.delivery_minutes)} ${c('min')}` : typeof deliveryText === 'function' ? deliveryText(r, dlv.lat ?? undefined, dlv.lng ?? undefined) : `15–20 ${c('min')}`);
  // "Promokod bormi?" + Sokin soatlar in the cart (public/promos.js): the discount row and the total follow it;
  // the server checks the code again and takes the same discount when the order is saved.
  const promoField = (r, opts) => (window.RFPromo ? window.RFPromo.field(r.id, opts) : '');
  const discRow = '<div class="mvp-disc" data-disc-row hidden><dt></dt><dd></dd></div>';
  function bindPromo(f, r, subtotal, fee = 0) {
    if (!window.RFPromo || !f) return;
    const upd = () => {
      const d = window.RFPromo.discountOn(r.id, subtotal),
        row = f.querySelector('[data-disc-row]');
      if (row) {
        row.hidden = !d.amount;
        row.querySelector('dt').textContent = d.label;
        row.querySelector('dd').textContent = '−' + money(d.amount);
      }
      const t = f.querySelector('[data-total]');
      if (t) t.textContent = money(subtotal - d.amount + fee);
    };
    window.RFPromo.bind(f, r.id, { subtotal: () => subtotal, onChange: upd });
    upd();
  }
  const promoBody = (r) => (window.RFPromo?.code(r.id) ? { promoCode: window.RFPromo.code(r.id) } : {});
  function deliveryForm(r, subtotal) {
    const fee = Number(r.delivery_fee) || 0;
    return `<form class="mvp-dlv form" data-dlv novalidate><label>${h(c('dlvName'))}<input name="name" autocomplete="name" required minlength="2" maxlength="60" value="${h(typed.name || me()?.name || '')}"></label>${phoneField()}<label>${h(c('dlvAddress'))}<textarea name="address" rows="2" required minlength="3" maxlength="300" placeholder="${h(c('dlvAddressPh'))}">${h(typed.address || '')}</textarea></label><button type="button" class="quiet mvp-dlv-pin" data-dlv-pin>${h(dlv.lat !== null ? c('dlvPinned') : c('dlvPin'))}</button><label>${h(c('dlvComment'))}<input name="comment" maxlength="300" placeholder="${h(c('dlvCommentPh'))}"></label>${promoField(r)}<dl class="mvp-cart-sum"><div><dt>${h(c('cartSubtotal'))}</dt><dd>${money(subtotal)}</dd></div><div><dt>${h(c('deliveryFee'))}</dt><dd>${money(fee)}</dd></div><div><dt>${h(c('deliveryTime'))}</dt><dd>${h(etaText(r))}</dd></div>${discRow}<div class="mvp-cart-total"><dt>${h(c('cartTotal'))}</dt><dd data-total>${money(subtotal + fee)}</dd></div></dl><p class="muted">${h(c('dlvPay'))}</p><p class="mvp-dlv-msg" role="status" data-dlv-msg></p><button type="submit" class="primary mvp-cart-go">${h(c('dlvSend'))}</button></form>`;
  }
  function bindDelivery(r) {
    const f = document.querySelector('#content [data-dlv]');
    if (!f) return;
    if (window.RFPhone && f.querySelector('[data-rf-phone]')) window.RFPhone.bind(f);
    f.querySelector('[data-dlv-pin]').onclick = (e) => {
      const b = e.currentTarget,
        msg = f.querySelector('[data-dlv-msg]');
      if (!navigator.geolocation) return (msg.textContent = c('dlvPinFail'));
      b.disabled = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          dlv.lat = Math.round(pos.coords.latitude * 1e6) / 1e6;
          dlv.lng = Math.round(pos.coords.longitude * 1e6) / 1e6;
          b.textContent = c('dlvPinned');
          b.disabled = false;
        },
        () => ((msg.textContent = c('dlvPinFail')), (b.disabled = false)),
        { timeout: 10000, maximumAge: 60000 },
      );
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const msg = f.querySelector('[data-dlv-msg]'),
        btn = f.querySelector('[type=submit]');
      const name = f.elements.name.value.trim(),
        phone = f.elements.phone?.value || '',
        address = f.elements.address.value.trim();
      typed.name = name;
      typed.address = address;
      if (!phone) return ((msg.textContent = c('dlvPhoneBad')), f.querySelector('.rf-phone-local, [name=phone]')?.focus());
      if (!f.reportValidity()) return;
      const cart = cartRead();
      if (!cart?.items.length) return;
      btn.disabled = true;
      btn.textContent = c('dlvSending');
      msg.textContent = '';
      try {
        const res = await api('/api/orders/quick', 'POST', { ...promoBody(r), restaurantId: r.id, name, phone, address, comment: f.elements.comment.value.trim(), lat: dlv.lat, lng: dlv.lng, items: cart.items.map(({ id, quantity, note }) => ({ id, quantity, ...(note ? { note } : {}) })) });
        cartWrite(null);
        window.RFPromo?.clear(r.id);
        try {
          localStorage.setItem('rf-mvp-contact', JSON.stringify({ name, phone }));
        } catch {}
        if (!res.demo && !me()) refreshMe().catch(() => null);
        page(c('cartTitle'), `<section class="panel mvp-cart mvp-dlv-done"><h2>${h(res.demo ? c('dlvDemo') : c('dlvDone'))}</h2><p>${h(r.name)}</p><dl class="mvp-cart-sum"><div><dt>${h(c('cartSubtotal'))}</dt><dd>${money(res.subtotal)}</dd></div><div><dt>${h(c('deliveryFee'))}</dt><dd>${money(res.fee)}</dd></div><div class="mvp-cart-total"><dt>${h(c('cartTotal'))}</dt><dd>${money(res.total)}</dd></div></dl><p class="muted">${h(c('dlvPay'))}</p><p class="mvp-eta">${h(c('eta'))}: <b>${h(etaText(r))}</b></p>${res.demo ? '' : `<p class="muted">${h(c('dlvDoneHint'))}</p><a class="primary" href="#/tracking/${encodeURIComponent(res.id)}">${h(c('track'))}</a> `}<a class="${res.demo ? 'primary' : 'quiet'}" href="#/discover">${h(c('toRestaurants'))}</a></section>`);
      } catch (err) {
        msg.textContent = err?.message || String(err);
        btn.disabled = false;
        btn.textContent = c('dlvSend');
      }
    };
  }
  async function cartPage(seq, opts = {}) {
    const x = cartRead();
    const hub = opts.hub || null; // the restaurant hub's delivery screen
    let r = null,
      menu = [];
    if (x && typeof loadCatalog === 'function') {
      await loadCatalog().catch(() => null);
      if (seq && typeof state !== 'undefined' && seq !== state.seq) return;
      r = state.catalog?.find((y) => y.id === x.restaurantId) || null;
      menu = (state.menu || []).filter((m) => m.restaurant_id === x.restaurantId);
    }
    const draw = (note) => {
      const cart = cartRead();
      if (hub && !cart?.items.length) return restaurantHub(hub, menu, seq, 'delivery');
      if (!cart?.items.length || !r) {
        page(c('cartTitle'), `<section class="panel mvp-cart-empty"><p class="mvp-cart-big" aria-hidden="true"></p><h2>${h(c('cartEmpty'))}</h2><p class="muted">${h(c('cartEmptyHint'))}</p><a class="primary" href="#/discover">${h(c('toRestaurants'))}</a></section>`);
        return cartBar();
      }
      const rows = cart.items.map((i) => ({ i, m: menu.find((y) => y.id === i.id) }));
      const tb = tableOf(r.id);
      const total = rows.reduce((s, { i, m }) => s + (Number(m?.price ?? i.price) || 0) * i.quantity, 0);
      const line = ({ i, m }) => {
        const name = m?.name || i.name || '—',
          price = Number(m?.price ?? i.price) || 0,
          img = m?.image_url || i.image;
        return `<li class="mvp-cart-row" data-cart-id="${h(i.id)}">${img ? `<img src="${h(img)}" alt="" width="64" height="64" loading="lazy" decoding="async">` : '<span class="mvp-dish-ph" aria-hidden="true"></span>'}<div class="mvp-cart-info"><b>${h(name)}</b><span class="muted">${money(price)} × ${i.quantity} = <b>${money(price * i.quantity)}</b></span>${i.note ? `<small class="mm-note">${h(mm('noteShort'))}: ${h(i.note)}</small>` : ''}</div><span class="mvp-qty"><button type="button" data-cart-step="-1" aria-label="− ${h(name)}">−</button><b>${i.quantity}</b><button type="button" data-cart-step="1" aria-label="+ ${h(name)}">+</button></span><button type="button" class="mvp-cart-del" data-cart-del aria-label="${h(c('cartRemove'))}: ${h(name)}" title="${h(c('cartRemove'))}">✕</button></li>`;
      };
      if (hub) setMode('delivery');
      page(
        hub ? r.name : `${c('cartTitle')} · ${getMode(r) === 'delivery' ? c('tagDlv') : c('tagDine')}`,
        `${hub ? subHead(r, c('shDlv')) : `<a class="link back" href="#/restaurant/${encodeURIComponent(r.id)}">${h(c('toMenu'))}</a>`}<section class="panel mvp-cart${hub ? ' rf-sub' : ''}">${hub ? '' : `<h2>${h(r.name)}</h2>`}${isDemo(r) && !hub ? `<p class="notice mvp-demo-note">${h(c('demo'))}</p>` : ''}${note ? `<p class="notice">${h(note)}</p>` : ''}<ul class="mvp-cart-list">${rows.map(line).join('')}</ul>${upsellHtml(r, menu, cart)}${tb && !hub ? tableForm(r, total, tb) : `${hub ? '' : modeSwitch(r, getMode(r))}${getMode(r) === 'delivery' ? `<div class="mvp-mode-banner dlv"><b>${h(c('dlvBanner'))}</b><p>${h(c('dlvBannerS'))}</p></div>${deliveryForm(r, total)}` : `<div class="mvp-mode-banner dine"><b>${h(c('dineBanner'))}</b><p>${h(c('dineBannerS'))}</p></div>${window.RFDecor?.summaryHtml(r.id) || ''}<dl class="mvp-cart-sum"><div><dt>${h(c('cartSubtotal'))}</dt><dd>${money(total)}</dd></div><div class="mvp-cart-total"><dt>${h(c('cartTotal'))}</dt><dd>${money(total)}</dd></div><div><dt>${h(c('cartPaid'))}</dt><dd>${money(0)}</dd></div><div><dt>${h(c('cartLeft'))}</dt><dd>${money(total)}</dd></div></dl><p class="muted mvp-cart-note">${h(c('cartDepositNote'))}</p><button type="button" class="primary mvp-cart-go" data-cart-go>${h(c('dineGo'))}</button>`}`}</section>`,
      );
      cartBar();
      window.RFDecor?.hydrateSummary(r.id);
      if (tb && !hub) bindTable(r, tb);
      else bindDelivery(r);
      bindPromo(document.querySelector('#content [data-dlv], #content [data-table-order]'), r, total, tb && !hub ? 0 : Number(r.delivery_fee) || 0);
    };
    // Prices and names from the menu as it is now; dishes gone or switched off leave the cart.
    let note = '';
    if (x && r && menu.length) {
      const ok = x.items.filter((i) => menu.find((m) => m.id === i.id)?.available);
      if (ok.length !== x.items.length) {
        menus.set(r.id, menu);
        const keep = new CartMap(r.id, ok.map((i) => [i.id, i.quantity]));
        keep.save();
        note = c('cartUnavailable');
        say(mm('repeatSkip')(x.items.length - ok.length), 'info');
      }
    }
    if (r) menus.set(r.id, menu);
    draw(note);
    const root = document.getElementById('content');
    root.onclick = (e) => {
      const sw = e.target.closest?.('.mvp-modeswitch [data-mode]');
      if (sw?.getAttribute('aria-disabled') === 'true') return say(c('dlvOff'), 'info');
      if (sw) {
        setMode(sw.dataset.mode);
        return draw('');
      }
      const up = e.target.closest?.('[data-upsell]');
      if (up && r) {
        if (stepDish(r, menu, up.dataset.upsell, 1)) say(mm('added')(menu.find((m) => m.id === up.dataset.upsell)?.name || ''), 'success');
        return draw('');
      }
      const row = e.target.closest?.('[data-cart-id]');
      if (e.target.closest?.('[data-cart-go]')) {
        try {
          sessionStorage.setItem('rf-cart-go', r.id);
        } catch {}
        location.hash = '#/restaurant/' + encodeURIComponent(r.id);
        return;
      }
      if (!row || !r) return;
      const id = row.dataset.cartId,
        sel = picked(r.id),
        b = e.target.closest('[data-cart-step]');
      if (b) {
        const q = Math.max(0, Math.min(20, (sel.get(id) || 0) + Number(b.dataset.cartStep)));
        q ? sel.set(id, q) : sel.delete(id);
      } else if (e.target.closest('[data-cart-del]')) sel.delete(id);
      else return;
      draw('');
      document.querySelector(`[data-cart-id="${CSS.escape(id)}"] [data-cart-step="${b?.dataset.cartStep || 1}"]`)?.focus();
    };
  }
  window.addEventListener('hashchange', () => {
    // Leaving the cart page drops its click handler; the bar shows again everywhere else.
    if (!/^#\/cart\b|^#\/restaurant\/[^/]+\/delivery\b/.test(location.hash)) {
      const root = document.getElementById('content');
      if (root) root.onclick = null;
    }
    cartBar();
    setTimeout(cartBar, 50);
  });
  window.addEventListener('storage', (e) => e.key === CART_KEY && cartBar());
  window.addEventListener('resize', () => cartBar(), { passive: true });

  // ---------- Step 3: checkout — time and guests; who books comes from Telegram ----------
  const normPhone = (v) => {
    const d = String(v || '').replace(/\D/g, '');
    return d.length === 9 ? '+998' + d : d.length === 12 && d.startsWith('998') ? '+' + d : '';
  };
  const telegramMode = () => window.MVP_CHECKOUT !== 'guest';
  // Country flag + dial code and the local digits (public/phone-input.js); a plain field if that script is missing.
  // At checkout the label asks for the number that works now; it starts from the Telegram number when known.
  const phoneField = (label = c('phone'), value = typed.phone || me()?.telegram?.phone || me()?.contactPhone || '') =>
    window.RFPhone
      ? window.RFPhone.html(value, typed.country || 'uz', lang(), label)
      : `<label>${h(label)}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 90 123 45 67" required value="${h(value)}"></label>`;
  const uzPhone = (v) => /^\+998\d{9}$/.test(v);
  const me = () => (typeof state !== 'undefined' ? state.user : null);
  const isOwner = (u) => u?.role === 'restaurant_owner' || !!u?.staff?.some?.((m) => m.role === 'manager');
  const tgUser = () => {
    const u = me();
    return u && u.telegram?.linked ? u : null;
  };
  const refreshMe = async () => {
    try {
      state.user = (await api('/api/me')).user;
      if (typeof navigation === 'function') navigation();
      if (typeof mobileNavigation === 'function') mobileNavigation();
    } catch {}
    return tgUser();
  };
  /*
   * Telegram sign-in at checkout. Inside the Mini App the signed launch data signs in at once; on the web the
   * bot opens (one tap "Start", one tap "Share my number") and this page polls until the bot approves —
   * the same flow as the regular "Sign in with Telegram". The tab is opened in the click itself so phones
   * do not block it.
   */
  async function telegramSignIn(msg, tab) {
    if (window.RFTelegram?.active) {
      await window.RFTelegram.signIn?.();
      return refreshMe();
    }
    // The sign-in / link modal (public/tg-auth.js): the bot button + a QR code for computers, 2-second checks.
    // The checkout waits here with its table, time and cart untouched, then goes on by itself.
    if (window.RFTgAuth) {
      if (tab && !tab.closed) tab.close();
      const ok = await window.RFTgAuth.open({ reason: 'booking' });
      if (!ok) {
        if (msg && document.body.contains(msg)) msg.textContent = c('tgFail');
        return null;
      }
      if (msg) msg.textContent = '';
      return refreshMe();
    }
    const start = await api('/api/auth/telegram-start', 'POST', {});
    if (tab && !tab.closed) tab.location.href = start.url;
    else window.open(start.url, '_blank', 'noopener');
    msg.innerHTML = `<span class="mvp-wait">${h(c('tgWait'))} <a href="${h(start.url)}" target="_blank" rel="noopener">${h(c('tgOpen'))}</a></span>`;
    const until = Date.now() + 10 * 60000;
    while (Date.now() < until) {
      await new Promise((r) => setTimeout(r, 2000));
      if (!document.body.contains(msg)) return null;
      if (document.visibilityState === 'hidden') continue;
      const r = await api('/api/auth/telegram-poll', 'POST', {}).catch((e) => ({ status: 'error', message: e.message }));
      if (r.status === 'approved') {
        msg.textContent = '';
        return refreshMe();
      }
      if (r.status === 'denied' || r.status === 'error') break;
    }
    msg.textContent = c('tgFail');
    return null;
  }
  // In the wizard the table choice only fills step 2's "Tanlangan stol" bar; the form itself is step 3.
  function checkout(form, ctx) {
    if (BOOKING_WIZARD && wz && wz.r.id === ctx.restaurant?.id && document.getElementById('rfWizard')) return wzTablePicked(form, ctx);
    return checkoutForm(form, ctx);
  }
  function checkoutForm(form, ctx) {
    lastCheckout = { form, ctx };
    const { restaurant: r, table: tb, menu } = ctx;
    const start = document.getElementById('planStart'),
      date = document.getElementById('planDate')?.value || '',
      end = document.getElementById('planEnd')?.value || '';
    const options = start ? [...start.options].map((o) => `<option value="${h(o.value)}" ${o.value === start.value ? 'selected' : ''}>${h(o.textContent)}</option>`).join('') : '';
    const max = ctx.maxGuests || tb.seats;
    // Several tables (ui/tables.js): all of them, the combined seats, a ✕ to take one out.
    const tables = ctx.tables?.length ? ctx.tables : [tb],
      many = tables.length > 1;
    const guests = Math.min(max, Number(typed.guests) || (many ? max : Math.min(2, max)));
    const tablesPill = many
      ? `<div class="mvp-tables"><b>${h(c('tablesSel')(tables.map((x) => '#' + x.number).join(', '), max))}</b><div class="mvp-table-chips">${tables.map((x) => `<button type="button" class="mvp-chip" data-untable="${h(x.id)}" aria-label="${h(c('removeTable'))} #${x.number}">#${x.number} · ${x.seats} ✕</button>`).join('')}</div></div>`
      : '';
    const tg = telegramMode(),
      u = tgUser();
    const who = tg
      ? u
        ? `<p class="mvp-who">${h(u.name || '')}</p>${phoneField(c('phoneActive'), typed.phone || u.telegram?.phone || u.contactPhone || '')}`
        : `<p class="mvp-who">${h(c('tgNote'))}</p>`
      : `<label>${h(c('name'))}<input name="name" autocomplete="name" minlength="2" maxlength="60" required value="${h(typed.name || me()?.name || '')}"></label>${phoneField(c('phoneActive'))}`;
    const label = tg && u ? '' + c('bookNow') : '' + c('tgBook');
    form.className = 'form mvp-checkout';
    form.noValidate = true;
    form.innerHTML = `${tablesPill}<p class="mvp-slot">${many ? '' : `<b>${tb.number}-${h(c('table'))}</b> · ${tb.seats} ${h(c('seats'))} · `} ${h(date)} · ${h(start?.value || '')}–${h(end)}</p><p class="mvp-add-hint">${h(c('addMore'))}</p>${who}<label>${h(c('guests'))}<input name="guests" type="number" inputmode="numeric" min="1" max="${max}" value="${guests}" required></label><div data-mvp-form-picked>${pickedSummary(r, menu)}</div>${window.RFDecor?.summaryHtml(r.id) || ''}${promoField(r, { booking: true, at: Date.parse(`${date}T${start?.value || '00:00'}:00+05:00`) })}<div class="mvp-confirm-row"><button class="primary mvp-confirm${tg && u ? '' : ' mvp-tg'}" type="button">${h(label)}</button><button class="quiet mvp-cancel" type="button" data-mvp-cancel>✕ ${h(c('cancelPick'))}</button></div><p class="form-message" role="status" data-mvp-msg></p>`;
    form.querySelectorAll('[data-untable]').forEach((b) => (b.onclick = () => ctx.onRemove?.(b.dataset.untable)));
    window.RFDecor?.hydrateSummary(r.id);
    // 10+ guests: the "Katta davra / Banket" inquiry is suggested (public/banquet.js).
    const guestsIn = form.elements.guests;
    const bqHint = () => {
      const big = Number(guestsIn?.value) >= 10 || (Number(max) < 10 && Number(guestsIn?.value) >= Number(max) && Number(max) >= 6);
      let el = form.querySelector('.bq-hint');
      if (big && window.RFBanquet && !el) guestsIn.closest('label').insertAdjacentHTML('afterend', window.RFBanquet.hint(r));
      else if (!big) el?.remove();
    };
    guestsIn?.addEventListener('input', bqHint);
    bqHint();
    window.RFPromo?.bind(form, r.id, { booking: true, subtotal: () => [...picked(r.id)].reduce((s, [id, q]) => s + (Number(menu.find((m) => m.id === id)?.price) || 0) * q, 0) });
    const remember = () => {
      if (form.elements.name) typed.name = form.elements.name.value;
      if (form.elements.phone) typed.phone = form.elements.phone.value || form.elements.phoneLocal?.value || '';
      const cc = form.querySelector('[data-rf-phone]')?.dataset.country;
      if (cc) typed.country = cc;
      typed.guests = form.elements.guests.value;
    };
    form.addEventListener('input', remember);
    if (window.RFPhone && form.querySelector('[data-rf-phone]')) window.RFPhone.bind(form, () => remember());
    // The time is the one chosen above the hall plan (start – end); no second picker here.
    // ✕ Bekor qilish: the table choice is dropped and the hall is shown again.
    form.querySelector('[data-mvp-cancel]').onclick = () => {
      remember();
      ctx.onCancel?.();
      document.getElementById('mvpHall')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    // Never a real form submit: the page must not reload and the chosen dishes must stay.
    form.onsubmit = (e) => {
      e.preventDefault();
      book(e);
    };
    form.querySelector('.mvp-confirm').onclick = (e) => {
      e.preventDefault();
      book(e);
    };
    // Enter in a field books too (the button is not a submit button, so the browser would not do it).
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input')) {
        e.preventDefault();
        book(e);
      }
    });
    let busy = false;
    const book = async () => {
      if (busy) return;
      remember();
      const msg = form.querySelector('[data-mvp-msg]'),
        btn = form.querySelector('.mvp-confirm');
      let name = '',
        phone = '';
      if (!tg) {
        // E.164 from the country selector ("+998993847384", "+15551234567").
        phone = form.querySelector('[data-rf-phone]') ? form.elements.phone.value : normPhone(form.elements.phone.value);
        name = form.elements.name.value.trim().replace(/\s+/g, ' ');
        if (name.length < 2) return (msg.textContent = c('badName'));
        if (!phone) return (msg.textContent = c('badPhone'));
      }
      // Telegram checkout: the working number typed over the Telegram one, Uzbek format only.
      let activePhone = '';
      if (tg && form.elements.phone) {
        activePhone = form.querySelector('[data-rf-phone]') ? form.elements.phone.value : normPhone(form.elements.phone.value);
        if (!uzPhone(activePhone)) return (msg.textContent = c('badUzPhone'));
      }
      // Without the sign-in modal (older script): the Telegram tab opens inside the click so the browser allows it.
      const tab = tg && !tgUser() && !window.RFTelegram?.active && !window.RFTgAuth ? window.open('', '_blank') : null;
      busy = true;
      btn.disabled = true;
      btn.innerHTML = `<span class="mvp-spin" aria-hidden="true"></span> ${h(c('booking'))}`;
      msg.textContent = '';
      const body = () => ({ ...(ctx.note?.() ? { note: ctx.note() } : {}), restaurantId: r.id, tableNumber: tb.number, tableId: tb.id, ...(many ? { extraTables: tables.slice(1).map((x) => ({ number: x.number, id: x.id })) } : {}), date, slot: start?.value, endSlot: document.getElementById('planEnd')?.value, guests: Number(form.elements.guests.value), ...(tg ? (activePhone ? { phone: activePhone } : {}) : { name, phone }), preorderItems: [...picked(r.id)].map(([id, quantity]) => ({ id, quantity, ...(noteOf(r.id, id) ? { note: noteOf(r.id, id) } : {}) })), ...(window.RFDecor?.payload(r.id) || {}), ...promoBody(r) });
      try {
        // HARD GATE: no booking request at all until this browser is signed in with a verified Telegram account
        // (the server refuses it anyway: app/booking-auth.ts). The table, time, dishes and decorations stay as they are.
        if (!tgUser() && !(await telegramSignIn(msg, tab))) return;
        let res;
        try {
          res = await api('/api/bookings/quick', 'POST', body());
        } catch (err) {
          // Signed in but no phone yet: inside the Mini App Telegram asks for it in one tap.
          if (err.status === 428 && window.RFTelegram?.active) {
            await window.RFTelegram.sharePhone?.();
            await refreshMe();
            res = await api('/api/bookings/quick', 'POST', body());
          } else if (err.status === 401) {
            if (!(await telegramSignIn(msg, null))) return;
            res = await api('/api/bookings/quick', 'POST', body());
          } else throw err;
        }
        if (!tg)
          try {
            localStorage.setItem('rf-mvp-contact', JSON.stringify({ name, phone }));
          } catch {}
        picks.delete(r.id);
        window.RFDecor?.clear(r.id);
        window.RFPromo?.clear(r.id);
        // The booking gave this browser a session (guest record): "Profil / Bronlarim" now shows it.
        if (!tg && !me() && !res.demo) refreshMe().catch(() => null);
        // Prepayment to the central card: the payment step instead of the success screen.
        if (ctx.onBooked) ctx.onBooked(res);
        else if (res.payment) payStep(res);
        else done({ ...res, restaurantId: r.id });
        ctx.reload?.();
      } catch (err) {
        tab?.close();
        msg.textContent = err.status === 428 ? c('tgPhone') : bookingError(err);
        // 409: the table went to another guest a moment ago — the hall map reloads so the busy table shows.
        if (err.status === 409) ctx.reload?.();
        if ((err.status === 429 && /ACTIVE_BOOKING_LIMIT/.test(err.message)) || /BOOKING_RESTRICTED/.test(err.message)) window.RFToast?.show(bookingError(err), 'error');
      } finally {
        busy = false;
        btn.disabled = false;
        btn.textContent = tg && tgUser() ? '' + c('bookNow') : '' + c('tgBook');
      }
    };
  }

  // ---------- Success: a clear summary card (no QR to scan at the door) ----------
  /*
   * "Oldindan to‘lov": the central card (copy button), the exact amount, the deadline and the receipt upload
   * (POST /api/bookings/p2p — the server refuses a picture used before). Opened after a booking that needs a
   * prepayment, and from the profile for a booking still waiting for it.
   */
  // Payment safety net (20-minute hold and expired bookings): call the restaurant, write to support.
  const helpRow = (phone, support) => {
    const tel = String(phone || '').replace(/[^\d+]/g, ''),
      tg = /^https:\/\/t\.me\/[A-Za-z0-9_]{4,32}$/.test(support || '') ? support : '';
    return tel.length >= 7 || tg ? `<div class="mvp-pay-help">${tel.length >= 7 ? `<a class="quiet" href="tel:${h(tel)}">${h(c('callRest'))}</a>` : ''}${tg ? `<a class="quiet" href="${h(tg)}" target="_blank" rel="noopener">${h(c('helpTg'))}</a>` : ''}</div>` : '';
  };
  // "Onlayn to‘lov": Click and Payme; a method without merchant keys yet shows "Tez orada" and cannot be pressed.
  const onlineRow = (online) => `<div class="mvp-online"><small>${h(c('onlineTitle'))}</small><div class="mvp-online-btns">${['click', 'payme']
    .map((p) => (online?.[p] ? `<button type="button" class="mvp-online-btn" data-online="${p}">${p === 'click' ? 'Click' : 'Payme'}</button>` : `<button type="button" class="mvp-online-btn" disabled aria-disabled="true">${p === 'click' ? 'Click' : 'Payme'}<span class="mvp-soon">${h(c('soon'))}</span></button>`))
    .join('')}</div></div>`;
  const fmtMoney = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const tashkentTime = (iso) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(11, 16);
  // A receipt photo is made small before it leaves the phone (≤ 1600 px JPEG) — quicker on mobile data.
  async function shrinkImage(file) {
    if (!file || !/^image\//.test(file.type) || file.size < 300000 || typeof createImageBitmap !== 'function') return file;
    try {
      const bmp = await createImageBitmap(file),
        k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)),
        cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.82));
      return blob && blob.size < file.size ? blob : file;
    } catch {
      return file;
    }
  }
  async function payStep(res, opts = {}) {
    let pay = res.payment;
    if (!pay)
      try {
        pay = await api('/api/bookings/p2p?id=' + encodeURIComponent(res.id));
      } catch (err) {
        return say(err.message);
      }
    let dlg = opts.host || document.getElementById('mvpPay');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'mvpPay';
      dlg.className = 'mvp-done mvp-pay';
      document.body.append(dlg);
    }
    // Full bill or an advance (the minimum for this bill, or a custom amount between the minimum and the bill).
    const total = Number(pay.total ?? pay.amount) || 0,
      min = Math.min(total, Number(pay.minDeposit ?? total) || total);
    const advance = min;
    // Click / Payme connected: no card, no receipt — the provider's webhook confirms the booking.
    const onlineOnly = pay.payee === 'online';
    const choice =
      min < total
        ? `<fieldset class="mvp-pay-choice"><legend>${h(c('payChoose'))}</legend><label><input type="radio" name="payMode" value="full" checked> ${h(c('payFull'))} — <b>${h(fmtMoney(total))} so‘m</b></label>${advance < total ? `<label><input type="radio" name="payMode" value="advance"> ${h(c('payAdvance'))} — <b>${h(fmtMoney(advance))} so‘m</b></label>` : ''}<label><input type="radio" name="payMode" value="custom"> ${h(c('payCustom'))}</label><input type="number" inputmode="numeric" data-custom min="${min}" max="${total}" step="1000" placeholder="${h(c('payRange')(fmtMoney(min), fmtMoney(total)))}" hidden><p class="mvp-pay-err" data-custom-err role="alert" hidden></p></fieldset>`
        : '';
    dlg.innerHTML = `<h2>${h(onlineOnly ? c('payTitle').replace(/\s*\(.*\)$/, '') : c('payTitle'))}</h2>${res.restricted ? `<p class="mvp-pay-warn">${h(res.restricted)}</p>` : ''}<p class="mvp-pay-why">${h(c(onlineOnly ? 'payWhyOnline' : 'payWhy'))}</p>${choice}<div class="mvp-pay-sum"><small>${h(c('payNow'))}</small><b data-now>${h(fmtMoney(total))} so‘m</b><small data-rest-line ${total > 0 ? '' : 'hidden'}>${h(c('payRest'))}: <b data-rest>0</b> so‘m${Number(pay.help?.serviceFee) > 0 ? ` + ${h(wt('fee'))} ${Number(pay.help.serviceFee)}%` : ''}</small></div>${onlineRow(pay.online)}${!onlineOnly && (pay.online?.click || pay.online?.payme) ? `<p class="muted mvp-click-hint">${h(c('onlineAuto'))}</p>` : ''}${pay.clickPayUrl ? `<a class="mvp-click-pay" data-click href="#" target="_blank" rel="noopener"></a><p class="muted mvp-click-hint">${h(c('clickHint'))}</p>` : ''}${pay.card ? `<div class="mvp-pay-card"><small>${h(pay.clickPayUrl ? c('payCardOr') : c('payCard'))}</small><b data-card>${h(pay.card)}</b><small>${h(c('payHolder'))}: <b>${h(pay.holder)}</b></small><button type="button" class="quiet mvp-pay-copy" data-copy>${h(c('payCopy'))}</button></div>` : ''}<p class="mvp-pay-until">${h(c('payUntil')(tashkentTime(pay.until)))}</p><p class="mvp-pay-left" data-countdown="${h(pay.until)}"></p>${helpRow(pay.help?.phone, pay.help?.support || me()?.supportTelegram)}<p class="mvp-refund-rule">${h(c('refundRule'))}</p>${onlineOnly ? '' : `<label class="mvp-pay-file">${h(c('payFile'))}<input type="file" accept="image/*" data-receipt></label><button type="button" class="primary mvp-pay-send" data-send>${h(c('paySend'))}</button>`}<p class="form-message" role="status" data-pay-msg></p><button type="button" class="quiet" data-close>${h(c('close'))}</button>`;
    const msg = dlg.querySelector('[data-pay-msg]');
    const customBox = dlg.querySelector('[data-custom]');
    const chosen = () => {
      const mode = dlg.querySelector('[name=payMode]:checked')?.value || 'full';
      if (mode === 'advance') return advance;
      if (mode === 'custom') return Math.round(Number(customBox.value) || 0);
      return total;
    };
    const showSplit = () => {
      const now = chosen(),
        ok = now >= min && now <= total;
      // Custom amount: never below the minimum deposit or above the bill — red hint and the send button off.
      const custom = dlg.querySelector('[name=payMode]:checked')?.value === 'custom';
      const err = dlg.querySelector('[data-custom-err]');
      if (err) {
        const typedSome = custom && customBox.value !== '';
        err.hidden = !custom || ok || !typedSome;
        err.textContent = now > total ? c('payMaxErr')(fmtMoney(total)) : c('payMinErr')(fmtMoney(min));
      }
      const sendBtn = dlg.querySelector('[data-send]');
      if (sendBtn && !sendBtn.dataset.busy) sendBtn.disabled = !ok;
      dlg.querySelector('[data-now]').textContent = (ok ? fmtMoney(now) : '—') + ' so‘m';
      // 1 tap in Click: the restaurant's link + the chosen amount + this booking's id.
      const click = dlg.querySelector('[data-click]');
      if (click) {
        if (ok) {
          const u = new URL(pay.clickPayUrl);
          u.searchParams.set('amount', String(now));
          u.searchParams.set('transaction_param', String(res.id));
          // After paying, Click sends the guest back to this booking's status on our site.
          u.searchParams.set('return_url', location.origin + '/' + lang() + '/#/bookings?payment_return=1&booking_id=' + res.id);
          click.href = u.toString();
        }
        click.toggleAttribute('aria-disabled', !ok);
        click.textContent = `${c('clickPay')} (${ok ? fmtMoney(now) : '—'} so‘m)`;
      }
      dlg.querySelector('[data-rest]').textContent = ok ? fmtMoney(total - now) : '—';
    };
    dlg.querySelectorAll('[name=payMode]').forEach((r) =>
      r.addEventListener('change', () => {
        if (customBox) customBox.hidden = r.value !== 'custom' || !r.checked;
        if (r.value === 'custom' && r.checked) customBox.focus();
        showSplit();
      }),
    );
    customBox?.addEventListener('input', showSplit);
    dlg.querySelector('[data-click]')?.addEventListener('click', (e) => {
      if (e.currentTarget.hasAttribute('aria-disabled')) e.preventDefault();
    });
    showSplit();
    // Click / Payme: a checkout link for the chosen sum; the signed webhook confirms the booking.
    dlg.querySelectorAll('[data-online]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (b.disabled) return;
        const now = chosen();
        if (!(now >= min && now <= total)) return;
        b.disabled = true;
        msg.textContent = c('onlineWait');
        try {
          const r = await api('/api/bookings/online-pay', 'POST', { id: res.id, provider: b.dataset.online, amount: now });
          location.href = r.url;
        } catch (err) {
          msg.textContent = err.message;
          b.disabled = false;
        }
      }),
    );
    if (opts.host) {
      // Inside the wizard: no dialog to close — "Bronlarim" instead.
      const b = dlg.querySelector('[data-close]');
      b.textContent = '' + wt('myBookings');
      b.onclick = () => (location.hash = '#/bookings');
    } else dlg.querySelector('[data-close]').onclick = () => dlg.close();
    const copyBtn = dlg.querySelector('[data-copy]');
    if (copyBtn) copyBtn.onclick = async (e) => {
      const btn = e.currentTarget,
        digits = String(pay.card).replace(/\s+/g, '');
      try {
        await navigator.clipboard.writeText(digits);
      } catch {
        const r = document.createRange();
        r.selectNodeContents(dlg.querySelector('[data-card]'));
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        document.execCommand?.('copy');
      }
      btn.textContent = c('payCopied');
    };
    const send = dlg.querySelector('[data-send]');
    if (send) send.onclick = async () => {
      // "To‘lov qildim": the screenshot is optional (made small first); the restaurant checks its card statement.
      const picked0 = dlg.querySelector('[data-receipt]').files?.[0];
      const file = picked0 ? (window.RFImage ? await window.RFImage.compress(picked0, 'receipt') : await shrinkImage(picked0)) : null;
      const deposit = chosen();
      if (!(deposit >= min && deposit <= total)) return (msg.textContent = c('payBad'));
      send.disabled = true;
      send.dataset.busy = '1';
      send.innerHTML = `<span class="mvp-spin" aria-hidden="true"></span> ${h(c('paySending'))}`;
      msg.textContent = '';
      try {
        const r = await fetch('/api/bookings/p2p?id=' + encodeURIComponent(res.id) + '&deposit=' + deposit, { method: 'POST', body: file || '', headers: { 'Content-Type': file?.type || 'application/octet-stream' } });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || data.message || 'Xatolik');
        dlg.querySelector('.mvp-pay-file').remove();
        send.remove();
        msg.innerHTML = `${h(c('paySent'))}${res.telegramLink ? `<br>${h(c('payTgHint'))} <a class="mvp-pass-link primary mvp-tg" href="${h(res.telegramLink)}" target="_blank" rel="noopener">${h(c('getPass'))}</a>` : ''}`;
        dlg.querySelectorAll('[data-countdown]').forEach((el) => el.remove());
        opts.onSent?.(data);
      } catch (err) {
        msg.textContent = err.message;
        delete send.dataset.busy;
        send.disabled = false;
        send.textContent = c('paySend');
      }
    };
    if (!opts.host && !dlg.open) dlg.showModal();
  }
  function done(res) {
    const dlg = document.createElement('dialog');
    dlg.className = 'mvp-done';
    dlg.setAttribute('aria-labelledby', 'mvpDoneTitle');
    const first = String(res.name || '').split(/\s+/)[0] || res.name;
    dlg.innerHTML = `<div class="mvp-done-check" aria-hidden="true">✓</div><h2 id="mvpDoneTitle">${h(res.demo ? c('doneDemo') : c('doneOk'))}</h2><div class="mvp-ticket"><span class="mvp-ticket-table">${res.tables?.length > 1 ? res.tables.map((n) => "#" + n).join(", ") : res.table}</span>${res.tables?.length > 1 ? `<small>${h(c("tablesSel")(res.tables.map((n) => "#" + n).join(", "), res.seatsTotal))}</small>` : ""}${res.tables?.length > 1 ? '' : `<span class="mvp-ticket-line">${h(c('reserved')(res.table, first, res.slot))}</span>`}<small>${h(res.restaurant)} · ${h(res.date)} · ${res.guests} ${h(c('guestsShort'))}</small></div>${window.RFInvite && res.restaurantId ? `<div class="rf-invite-row">${window.RFInvite.button({ rid: res.restaurantId, name: res.restaurant, date: res.date, slot: res.slot, end: res.endSlot, table: res.table, tables: res.tables, guests: res.guests })}</div>` : ''}${res.preorderItems?.length ? `<p class="mvp-done-meals">${res.preorderItems.map((i) => h(i.name) + ' ×' + i.quantity).join(', ')} · ${money(res.preorderTotal)}</p>` : ''}<p class="${res.demo ? 'notice' : 'muted'}" data-done-note>${h(res.demo ? c('doneDemoText') : res.customerNotified === true ? c('tgSent') : telegramMode() ? c('tgQueued') : res.notified ? c('doneText') : c('doneQueued'))}</p>${!res.demo && res.delivery === 'DELIVERY_FAILED' && res.id ? `<div class="rf-deliv" data-deliv><p class="rf-deliv-t">${h(DELIV[lang()].failed)}</p><button type="button" class="primary rf-deliv-btn" data-resend>${h(DELIV[lang()].resend)}</button><p class="rf-deliv-msg" data-resend-msg role="status"></p></div>` : ''}${res.telegramLink && !telegramMode() ? `<a class="primary mvp-tg mvp-pass-link" href="${h(res.telegramLink)}" target="_blank" rel="noopener">${h(c('getPass'))}</a><p class="muted mvp-pass-hint">${h(c('passHint'))}</p>` : ''}<button type="button" class="${(res.telegramLink && !telegramMode()) || (res.delivery === 'DELIVERY_FAILED' && !res.demo) ? 'quiet' : 'primary'}" data-close>${h(c('close'))}</button>`;
    document.body.append(dlg);
    const close = () => {
      dlg.close();
      dlg.remove();
    };
    dlg.querySelector('[data-close]').onclick = close;
    dlg.addEventListener('cancel', close);
    // "Telegram’ga qayta yuborish": "sent" only when the server says Telegram really took it.
    dlg.querySelector('[data-resend]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget,
        m = dlg.querySelector('[data-resend-msg]'),
        t = DELIV[lang()];
      b.disabled = true;
      m.className = 'rf-deliv-msg';
      m.textContent = '';
      try {
        let r;
        try {
          r = await api('/api/bookings/send-pass', 'POST', { id: res.id });
        } catch (err) {
          if (err.status !== 401 && !/TELEGRAM_NOT_LINKED|TELEGRAM_LOGIN|TELEGRAM_AUTH_REQUIRED/.test(err.message)) throw err;
          if (!(await telegramSignIn(m, null))) throw new Error(t.notLinked);
          r = await api('/api/bookings/send-pass', 'POST', { id: res.id });
        }
        if (r?.delivered !== true) throw new Error(t.failed);
        dlg.querySelector('[data-deliv]').innerHTML = `<p class="rf-deliv-ok">✓ ${h(t.sent)}</p>`;
        const note = dlg.querySelector('[data-done-note]');
        if (note) note.textContent = c('tgSent');
        window.RFToast?.show(t.sent, 'success');
      } catch (err) {
        m.className = 'rf-deliv-msg err';
        m.textContent = /DELIVERY_FAILED/.test(err.message) ? t.failed : /TELEGRAM_NOT_LINKED|TELEGRAM_LOGIN|TELEGRAM_AUTH_REQUIRED/.test(err.message) ? t.notLinked : err.message;
        b.disabled = false;
      }
    });
    dlg.showModal();
  }
  // Server codes of the booking gate (app/booking-auth.ts) in the guest's language.
  const GATE = {
    uz: { auth: 'Joy band qilish uchun avval Telegram orqali kiring.', limit: 'Sizda allaqachon 3 ta faol bron bor. Yangi bron uchun avvalgisidan birini bekor qiling yoki tashrifdan so‘ng qayta urinib ko‘ring.' },
    ru: { auth: 'Чтобы забронировать стол, сначала войдите через Telegram.', limit: 'У вас уже 3 активные брони. Отмените одну из них или забронируйте после визита.' },
    en: { auth: 'Sign in with Telegram first to book a table.', limit: 'You already have 3 active bookings. Cancel one or book again after your visit.' },
  };
  const RESTRICTED = { uz: (d) => `Siz 3 marta bronga kelmaganingiz uchun bron qilish vaqtincha cheklangan. ${d} dan keyin yana bron qilishingiz mumkin.`, ru: (d) => `Из-за трёх неявок бронирование временно ограничено. Вы снова сможете забронировать после ${d}.`, en: (d) => `Booking is paused after three no-shows. You can book again after ${d}.` };
  const restrictedText = (m) => {
    const iso = String(m).match(/BOOKING_RESTRICTED:(\S+)/)?.[1];
    const d = iso && Number.isFinite(Date.parse(iso)) ? new Date(Date.parse(iso) + 5 * 3600000).toISOString().replace('T', ' ').slice(0, 16) : '';
    return (RESTRICTED[lang()] || RESTRICTED.uz)(d);
  };
  const bookingError = (err) => (/BOOKING_RESTRICTED/.test(err?.message) ? restrictedText(err.message) : /ACTIVE_BOOKING_LIMIT/.test(err?.message) ? GATE[lang()].limit : /TELEGRAM_AUTH_REQUIRED|TELEGRAM_LOGIN/.test(err?.message) ? GATE[lang()].auth : err?.message || String(err));
  // Delivery of the QR pass to the guest's own Telegram (the server's answer, never a guess).
  const DELIV = {
    uz: { failed: 'Bron saqlandi, lekin chipta Telegram’ga yetib bormadi.', notLinked: 'Bron saqlandi. Chiptani olish uchun Telegram’ni ulang.', resend: 'Telegram’ga yuborish', sent: 'Chipta Telegram’ingizga yuborildi' },
    ru: { failed: 'Бронь сохранена, но билет не дошёл до Telegram.', notLinked: 'Бронь сохранена. Подключите Telegram, чтобы получить билет.', resend: 'Отправить в Telegram', sent: 'Билет отправлен вам в Telegram' },
    en: { failed: 'Your booking is saved, but the pass did not reach Telegram.', notLinked: 'Your booking is saved. Connect Telegram to get the pass.', resend: 'Send to Telegram', sent: 'The pass was sent to your Telegram' },
  };

  // ---------- UZ | RU | EN in the top bar (the concierge has the same switch) ----------
  const LANGS = ['uz', 'ru', 'en'];
  function syncLang() {
    const l = lang();
    const pl = document.querySelector('.mvp-prof-label');
    if (pl) pl.textContent = c('profBtn').replace(/^\s*/, '');
    document.querySelectorAll('.mvp-lang [data-site-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.siteLang === l)));
  }
  /*
   * "Profil / Bronlarim" (top bar, always visible): name, phone and Telegram status, then active and past
   * bookings (restaurant, table, date/time, dishes, status, cancel). A guest who booked with name + phone has
   * a session of this browser (POST /api/bookings/quick), so it opens without a password. Not signed in: the
   * name and phone saved in this browser and one-tap "Connect Telegram".
   */
  const groupOf = (b) => {
    try {
      const g = b.group_tables ? JSON.parse(b.group_tables) : null;
      return g?.tables?.length > 1 ? g : null;
    } catch {
      return null;
    }
  };
  const fmtDishes = (raw) => {
    try {
      return (JSON.parse(raw || '[]') || []).map((d) => `${d.name} × ${d.quantity}`).join(', ');
    } catch {
      return '';
    }
  };
  const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  /*
   * Full pages (inside #content, with the top bar and the bottom bar): Profile = the info card, then Help center
   * and Log out; My reservations = the booking list. openProfile (the old dialog) is kept for other callers.
   */
  const PF_ICO = (d, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // "Ilovani o'rnatish" on Profil (public/app-install.js RFApp): only when this device can install the app now;
  // × hides it on this device. The browser's own install prompt (or the iPhone steps) opens on tap.
  const PI = { uz: ['Ilovani o‘rnatish', 'Bosh ekranga qo‘shing — tezroq va to‘liq ekranda', 'Yopish'], ru: ['Установить приложение', 'На главный экран — быстрее и на весь экран', 'Закрыть'], en: ['Install the app', 'Add it to your home screen — faster, full screen', 'Close'] };
  function installCard(box) {
    if (!box) return;
    const draw = () => {
      let hidden = false;
      try {
        hidden = localStorage.getItem('rf-install-card-hidden') === '1';
      } catch {}
      if (hidden || !window.RFApp?.available?.()) return (box.hidden = true);
      const [title, sub, close] = PI[lang()] || PI.uz;
      box.hidden = false;
      box.innerHTML = `<button type="button" class="adm-card pf-install-go" data-install><div class="adm-card-top"><span class="adm-ico violet">${PF_ICO('<path d="M12 15V3M7 10l5 5 5-5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>')}</span></div><h2>${h(title)}</h2><p class="cab-card-sub">${h(sub)}</p></button><button type="button" class="pf-install-x" data-install-x aria-label="${h(close)}">×</button>`;
      box.querySelector('[data-install]').onclick = () => window.RFApp.install();
      box.querySelector('[data-install-x]').onclick = () => {
        try {
          localStorage.setItem('rf-install-card-hidden', '1');
        } catch {}
        box.hidden = true;
      };
    };
    draw();
    document.addEventListener('rf:install-ready', draw, { once: true });
  }
  async function profilePage(seq) {
    // The same hub as the admin pages (public/admin-hub.css, theme.css): a profile hero card, then the role's own
    // links (owner cabinet, courier online switch, partner links), then two cards — Yordam markazi and Chiqish.
    const chev = PF_ICO('<path d="m9 18 6-6-6-6"/>', 18);
    page(c('profTitle'), `<section class="mvp-page pf-page"><div class="adm-root cab-hub pf-hub"><header class="adm-head"><div><p class="adm-eyebrow">RESTAURANTFOODS</p><h1><span>${h(c('profTitle'))}</span></h1></div></header><section class="adm-hero pf-hero" data-prof><p class="muted">…</p></section><div class="mvp-prof-links pf-roles"><span data-prof-roles></span></div><div class="adm-grid pf-grid"><div class="pf-install" data-install-card hidden></div><a class="adm-card pf-help" href="#/help"><div class="adm-card-top"><span class="adm-ico cyan">${PF_ICO('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>')}</span><span class="adm-arrow">${chev}</span></div><h2>${h(c('helpCenter'))}</h2></a><button type="button" class="adm-card pf-logout" data-logout hidden><div class="adm-card-top"><span class="adm-ico rose">${PF_ICO('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>')}</span><span class="adm-arrow">${chev}</span></div><h2>${h(c('logout'))}</h2></button></div></div></section>`);
    const root = document.querySelector('#content .mvp-page');
    const u = me() || (await refreshMe().catch(() => null), me());
    if (!root.isConnected || (seq && typeof state !== 'undefined' && seq !== state.seq)) return;
    const out = root.querySelector('[data-logout]');
    out.hidden = !u;
    out.onclick = () => document.getElementById('logout')?.click();
    // Restaurant owners / managers: their dashboard; the admin: the admin panel; everyone else: the owners' way in.
    const roles = root.querySelector('[data-prof-roles]');
    if (roles)
      roles.outerHTML = isOwner(u)
        ? `<a class="mvp-prof-help mvp-prof-owner" href="#/manage">${h(c('ownerTab'))}</a>`
        : u?.role === 'admin'
          ? ''
          : u?.role === 'courier'
            ? '<div data-courier-online></div>'
            : u?.role === 'florist'
              ? ''
              : // Customers: no owner / admin sign-in here; only the partner page for restaurants that want to join.
                `<a class="mvp-prof-help" href="#/partner/restaurant">${h(c('partner'))}</a>`;
    if (u?.role === 'courier') courierToggle(root.querySelector('[data-courier-online]'));
    renderProfile(root, u);
    installCard(root.querySelector('[data-install-card]'));
  }
  // Delivery orders of this account (last 7 days): status, sum and the live tracking page (#/tracking/<id>).
  async function renderOrders(box) {
    let list = [];
    try {
      list = await api('/api/orders');
    } catch {
      return;
    }
    const week = Date.now() - 7 * 86400000;
    list = (Array.isArray(list) ? list : []).filter((o) => o.fulfillment === 'delivery' && Date.parse(o.created_at) > week).slice(0, 10);
    if (!list.length || !box.isConnected) return;
    const st = c('oStatus');
    box.innerHTML = `<section class="panel mvp-orders"><h2>${h(c('myOrders'))}</h2>${list
      .map((o) => `${o.handover_pin && o.delivery_status === 'picked_up' && window.RFHandover ? window.RFHandover.card(o.handover_pin) : ''}<article class="mvp-order"><div><b>${h(o.restaurant_name)}</b><span class="muted">${h(st[o.status] || o.status)} · ${money(o.total)}</span><small class="muted">${h(new Date(o.created_at).toLocaleString(lang() === 'en' ? 'en-GB' : 'ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</small></div>${['pending', 'confirmed'].includes(o.status) ? `<a class="quiet" href="#/tracking/${encodeURIComponent(o.id)}">${h(c('track'))}</a>` : ''}</article>`)
      .join('')}</section>`;
  }
  /*
   * Statistika — the owner's home (GET /api/manage/stats): period chips (today / 7 / 30 days), revenue,
   * orders, rating, top-selling dishes and the latest reviews; clean empty states for a new restaurant.
   */
  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  // Top-3 of the platform and this restaurant's place (GET /api/manage/stats → leaderboard).
  function leaderboard(lb) {
    if (!lb) return '';
    const medal = ['1', '2', '3'];
    const rows = lb.top.length ? `<ol class="mvp-lb">${lb.top.map((x, i) => `<li><span class="mvp-lb-m">${medal[i]}</span><b>${h(x.name)}</b><span>${x.rating != null ? '' + Number(x.rating).toFixed(1) : '—'}</span><span class="muted">${h(fill(c('lbServed'), { n: x.served }))}</span></li>`).join('')}</ol>` : `<p class="muted">${h(c('lbEmpty'))}</p>`;
    const mine = lb.mine ? (lb.mine <= 3 ? fill(c('lbMineTop'), { n: lb.mine }) : fill(c('lbMine'), { n: lb.mine, t: lb.total })) : c('lbMineNone');
    return `<section class="panel mvp-lb-card"><h2>${h(c('lbTitle'))}</h2>${rows}<p class="mvp-lb-mine${lb.mine && lb.mine <= 3 ? ' top' : ''}">${h(mine)}</p><p class="muted mvp-stats-note">${h(c('lbNote'))}</p></section>`;
  }
  async function ownerStats(seq) {
    let period = 'today',
      rid = '';
    try {
      period = ['today', 'week', 'month'].includes(localStorage.getItem('rf-stats-period')) ? localStorage.getItem('rf-stats-period') : 'today';
      rid = localStorage.getItem('rf-stats-restaurant') || '';
    } catch {}
    /*
     * The same hub as the admin pages (public/admin-hub.css, theme.css): #/stats is a hero card (revenue ring,
     * orders, rating, period switch) and three cards; each opens its own screen with "← Orqaga":
     * #/stats?v=kpi (the full figures), v=top (Top-3 of the platform), v=dishes (best sellers), v=reviews.
     * The figures are the same (GET /api/manage/stats); only the layout changed.
     */
    const view = ['kpi', 'top', 'dishes', 'reviews'].includes(new URLSearchParams(location.hash.split('?')[1] || '').get('v')) ? new URLSearchParams(location.hash.split('?')[1]).get('v') : '';
    const periods = () => `<div class="mvp-stats-periods adm-periods st-periods" role="group">${['today', 'week', 'month'].map((p) => `<button type="button" data-period="${p}" aria-pressed="${p === period}">${h(c({ today: 'stToday', week: 'stWeek', month: 'stMonth' }[p]))}</button>`).join('')}</div>`;
    const noEmoji = (t) => String(t).replace(/^[^\p{L}\p{N}]+/u, '');
    const I = PF_ICO;
    const chev = `<span class="adm-arrow">${I('<path d="m9 18 6-6-6-6"/>', 18)}</span>`;
    const ICO = {
      chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
      trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
      flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
      msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="m12 7 .9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.5 2.1-.3z"/>',
      back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    };
    const glow = (n, tone) => `<span class="adm-ico ${tone}">${I(ICO[n])}</span>`;
    const subHead = (title, icon, tone) => `<div class="adm-subhead"><a class="adm-back" href="#/stats">${h(c('shBack'))}</a></div><h1 class="adm-title">${glow(icon, tone)}<span>${h(noEmoji(title))}</span></h1>`;
    page(noEmoji(c('stTitle')), `<section class="mvp-stats st-page" data-stats><div class="adm-root cab-hub st-hub" data-stats-body><p class="muted">…</p></div></section>`);
    const root = document.querySelector('#content [data-stats]');
    const load = async () => {
      const body = root.querySelector('[data-stats-body]');
      body.setAttribute('aria-busy', 'true');
      let d;
      try {
        d = await api('/api/manage/stats?period=' + period + (rid ? '&restaurantId=' + encodeURIComponent(rid) : ''));
      } catch {
        body.innerHTML = `<p class="notice">${h(c('stLoadFail'))}</p>`;
        return;
      }
      if (!root.isConnected || (seq && typeof state !== 'undefined' && seq !== state.seq)) return;
      body.removeAttribute('aria-busy');
      if (!d.restaurant) {
        body.innerHTML = `<div class="panel mvp-stats-empty"><p class="mvp-cart-big" aria-hidden="true"></p><h2>${h(c('stNoRest'))}</h2><a class="primary" href="#/manage">${h(c('stAddRest'))}</a></div>`;
        return;
      }
      const stars = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
      const pick = d.restaurants.length > 1 ? `<select class="mvp-stats-rest" data-stats-rest aria-label="${h(d.restaurant.name)}">${d.restaurants.map((x) => `<option value="${h(x.id)}" ${x.id === d.restaurant.id ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select>` : `<p class="mvp-stats-name"><b>${h(d.restaurant.name)}</b></p>`;
      const empty = !d.count.total && !d.revenue.total;
      const kpis = `<div class="mvp-kpis">
          <article class="mvp-kpi rev"><small>${h(c('stRevenue'))}</small><strong>${money(d.revenue.total)}</strong><span>${h(fill(c('stRevenueSub'), { a: money(d.revenue.deposits), o: money(d.revenue.orders) }))}</span></article>
          <article class="mvp-kpi cnt"><small>${h(c('stCount'))}</small><strong>${d.count.total}</strong><span>${h(fill(c('stCountSub'), { b: d.count.bookings, o: d.count.orders }))}</span>${d.count.pending ? `<a href="#/zakazlar" class="mvp-kpi-link">${h(fill(c('stPending'), { n: d.count.pending }))}</a>` : ''}</article>
          <article class="mvp-kpi rat"><small>${h(c('stRating'))}</small><strong>${d.rating.average != null ? '★ ' + d.rating.average.toFixed(1) : '—'}</strong><span>${h(d.rating.count ? fill(c('stReviewsN'), { n: d.rating.count }) : c('stNoRating'))}</span></article>
        </div>`;
      const topList = `<section class="panel mvp-top"><h2>${h(c('stTop'))}</h2>${d.top.length ? `<ol>${d.top.map((x, i) => `<li><span class="mvp-top-n">${i + 1}</span><b>${h(x.name)}</b><span class="mvp-top-q">${h(fill(c('stQty'), { n: x.quantity }))}</span><span class="mvp-top-s">${money(x.revenue)}</span></li>`).join('')}</ol>` : `<p class="muted">${h(c('stTopEmpty'))}</p>`}</section>`;
      const reviews = `<section class="panel mvp-revs"><h2>${h(c('stReviews'))}</h2>${d.reviews.length ? d.reviews.map((x) => `<article><span class="mvp-stars" aria-label="${x.stars}/5">${stars(x.stars)}</span>${x.name ? ` <b>${h(x.name)}</b>` : ''} <small class="muted">${h(new Date(x.at).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'ru-RU', { timeZone: 'Asia/Tashkent' }))}</small>${x.comment ? `<p>${h(x.comment)}</p>` : ''}</article>`).join('') : `<p class="muted">${h(c('stReviewsEmpty'))}</p>`}</section>`;
      const note = `<p class="muted mvp-stats-note">${h(c('stNote'))}</p>`;
      // Owner only (the API sends breakdown: null to a manager): Bron / Yetkazib berish / Offline kassa and Naqd / Karta / O‘tkazma.
      const bd = d.breakdown;
      const split = (title, rows) => {
        const sum = rows.reduce((n, r) => n + (Number(r[1]) || 0), 0) || 1;
        return `<div class="st-split"><h3>${h(title)}</h3>${rows.map(([k, v, sub]) => `<div class="st-split-row"><span>${h(k)}${sub ? ` <small class="muted">${h(sub)}</small>` : ''}</span><b>${money(v)}</b><i style="--w:${Math.round(((Number(v) || 0) / sum) * 100)}%"></i></div>`).join('')}</div>`;
      };
      const breakdown = bd ? `<section class="panel st-breakdown">${split(c('stSrcT'), [[c('stSrcBook'), bd.source.booking], [c('stSrcDel'), bd.source.delivery], [c('stSrcWalk'), bd.source.walkIn, bd.walkIns ? fill(c('stSrcWalkN'), { n: bd.walkIns }) : '']])}${split(c('stPayT'), [[c('stCash'), bd.payment.cash], [c('stCard'), bd.payment.card], [c('stTransfer'), bd.payment.transfer], ...(bd.payment.online ? [[c('stOnline'), bd.payment.online]] : [])])}</section>` : '';
      const lb = d.leaderboard;
      if (view) {
        const screen = { kpi: [c('stTitle'), 'chart', 'violet', kpis + breakdown + note], top: [c('lbTitle'), 'trophy', 'amber', leaderboard(lb)], dishes: [c('stTop'), 'flame', 'orange', topList], reviews: [c('stReviews'), 'msg', 'violet', reviews] }[view];
        body.innerHTML = `${subHead(screen[0], screen[1], screen[2])}${view === 'top' ? '' : periods()}${d.restaurants.length > 1 ? pick : `<p class="st-hint st-name"><span class="st-rest">${h(d.restaurant.name)}</span></p>`}<div class="st-sub">${screen[3]}</div>`;
      } else {
        const name = d.restaurants.length > 1 ? pick : `<span class="st-rest">${h(d.restaurant.name)}</span>`;
        const ring = (() => {
          const R = 54,
            len = 2 * Math.PI * R,
            f = d.revenue.total > 0 ? Math.max(0.08, Math.min(1, (Number(d.revenue.orders) || 0) / d.revenue.total + 0.3)) : 0.04;
          return `<svg class="adm-ring-svg" viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id="stRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--rf-acc)"/><stop offset="1" style="stop-color:var(--rf-acc-hover)"/></linearGradient></defs><circle cx="64" cy="64" r="${R}" class="adm-ring-track"/><circle cx="64" cy="64" r="${R}" class="adm-ring-bar" style="stroke:url(#stRing)" stroke-dasharray="${(len * f).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 64 64)"/></svg>`;
        })();
        const lbPrev = lb?.top?.length ? `#1 ${h(lb.top[0].name)}` : h(c('lbEmpty') || '—');
        const mine = lb?.mine ? `#${lb.mine}${lb.total ? ' / ' + lb.total : ''}` : '—';
        body.innerHTML = `<header class="adm-head"><div><p class="adm-eyebrow">RESTAURANTFOODS</p><h1><span>${h(noEmoji(c('stTitle')))}</span></h1></div></header>
<section class="adm-hero st-hero" data-go="kpi" role="link" tabindex="0"><div class="adm-hero-top"><span class="adm-hero-t">${glow('chart', 'violet')}<b>${h(noEmoji(c('stTitle')))}</b>${name}</span>${chev}</div>
${d.restaurant.demo ? `<p class="st-hint">${h(c('demo'))}</p>` : ''}
<div class="adm-hero-body"><div class="adm-kpi" data-k="bk"><small>${h(c('stCount'))}</small><strong>${d.count.total}</strong></div><div class="adm-ring">${ring}<div class="adm-ring-in"><small>${h(c('stRevenue'))}</small><strong>${money(d.revenue.total)}</strong></div></div><div class="adm-kpi" data-k="dlv"><small>${h(c('stRating'))}</small><strong>${d.rating.average != null ? '★ ' + d.rating.average.toFixed(1) : '—'}</strong></div></div>
<p class="adm-hero-sub"><span>${h(fill(c('stRevenueSub'), { a: money(d.revenue.deposits), o: money(d.revenue.orders) }))}</span>${d.count.pending ? `<a href="#/zakazlar" class="mvp-kpi-link">${h(fill(c('stPending'), { n: d.count.pending }))}</a>` : ''}</p>
${empty ? `<p class="st-hint">${h(c('stEmpty')[period])}</p>` : ''}${periods()}</section>
<div class="adm-grid stats-grid">
<a class="adm-card" href="#/stats?v=top"><div class="adm-card-top">${glow('trophy', 'amber')}${chev}</div><h2>${h(noEmoji(c('lbTitle')))}</h2><ul class="adm-lines adm-counts"><li><span>${lbPrev}</span></li><li><span>${h({ ru: 'Ваше место', en: 'Your place' }[lang()] || 'Sizning o‘rningiz')}</span><b>${h(mine)}</b></li></ul></a>
<a class="adm-card" href="#/stats?v=dishes"><div class="adm-card-top">${glow('flame', 'orange')}${chev}</div><h2>${h(noEmoji(c('stTop')))}</h2><p class="cab-card-sub">${d.top.length ? `#1 <b>${h(d.top[0].name)}</b> · ${h(fill(c('stQty'), { n: d.top[0].quantity }))}` : h(c('stTopEmpty'))}</p></a>
${bd ? `<a class="adm-card st-wide" href="#/stats?v=kpi"><div class="adm-card-top">${glow('chart', 'violet')}${chev}</div><h2>${h(c('stSrcT'))}</h2><ul class="adm-lines adm-counts"><li><span>${h(c('stSrcBook'))}</span><b>${money(bd.source.booking)}</b></li><li><span>${h(c('stSrcDel'))}</span><b>${money(bd.source.delivery)}</b></li><li><span>${h(c('stSrcWalk'))}</span><b>${money(bd.source.walkIn)}</b></li></ul></a>` : ''}
<a class="adm-card st-wide" href="#/stats?v=reviews"><div class="adm-card-top">${glow('msg', 'violet')}${chev}</div><h2>${h(noEmoji(c('stReviews')))}</h2><p class="cab-card-sub">${d.rating.count ? h(fill(c('stReviewsN'), { n: d.rating.count })) : h(c('stReviewsEmpty'))}</p></a>
</div>`;
      }
      return void body.querySelector('[data-stats-rest]')?.addEventListener('change', (e) => {
        rid = e.target.value;
        try {
          localStorage.setItem('rf-stats-restaurant', rid);
        } catch {}
        load();
      });
      // The previous one-page layout (kept, not used).
      body.innerHTML = `${pick}${d.restaurant.demo ? `<p class="notice">${h(c('demo'))}</p>` : ''}${empty ? `<div class="mvp-stats-empty-line"><b>${h(c('stEmpty')[period])}</b><span class="muted">${h(c('stEmptySub'))}</span></div>` : ''}
        <div class="mvp-kpis">
          <article class="mvp-kpi rev"><small>${h(c('stRevenue'))}</small><strong>${money(d.revenue.total)}</strong><span>${h(fill(c('stRevenueSub'), { a: money(d.revenue.deposits), o: money(d.revenue.orders) }))}</span></article>
          <article class="mvp-kpi cnt"><small>${h(c('stCount'))}</small><strong>${d.count.total}</strong><span>${h(fill(c('stCountSub'), { b: d.count.bookings, o: d.count.orders }))}</span>${d.count.pending ? `<a href="#/zakazlar" class="mvp-kpi-link">${h(fill(c('stPending'), { n: d.count.pending }))}</a>` : ''}</article>
          <article class="mvp-kpi rat"><small>${h(c('stRating'))}</small><strong>${d.rating.average != null ? '' + d.rating.average.toFixed(1) : '—'}</strong><span>${h(d.rating.count ? fill(c('stReviewsN'), { n: d.rating.count }) : c('stNoRating'))}</span></article>
        </div>
        ${leaderboard(d.leaderboard)}
        <section class="panel mvp-top"><h2>${h(c('stTop'))}</h2>${d.top.length ? `<ol>${d.top.map((x, i) => `<li><span class="mvp-top-n">${i + 1}</span><b>${h(x.name)}</b><span class="mvp-top-q">${h(fill(c('stQty'), { n: x.quantity }))}</span><span class="mvp-top-s">${money(x.revenue)}</span></li>`).join('')}</ol>` : `<p class="muted">${h(c('stTopEmpty'))}</p>`}</section>
        <section class="panel mvp-revs"><h2>${h(c('stReviews'))}</h2>${d.reviews.length ? d.reviews.map((x) => `<article><span class="mvp-stars" aria-label="${x.stars}/5">${stars(x.stars)}</span>${x.name ? ` <b>${h(x.name)}</b>` : ''} <small class="muted">${h(new Date(x.at).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'ru-RU', { timeZone: 'Asia/Tashkent' }))}</small>${x.comment ? `<p>${h(x.comment)}</p>` : ''}</article>`).join('') : `<p class="muted">${h(c('stReviewsEmpty'))}</p>`}</section>
        <p class="muted mvp-stats-note">${h(c('stNote'))}</p>`;
      body.querySelector('[data-stats-rest]')?.addEventListener('change', (e) => {
        rid = e.target.value;
        try {
          localStorage.setItem('rf-stats-restaurant', rid);
        } catch {}
        load();
      });
    };
    root.onclick = (e) => {
      const b = e.target.closest('[data-period]');
      if (!b) {
        if (e.target.closest('.st-hero') && !e.target.closest('a,select,button')) location.hash = '#/stats?v=kpi';
        return;
      }
      if (b.dataset.period === period) return;
      period = b.dataset.period;
      try {
        localStorage.setItem('rf-stats-period', period);
      } catch {}
      root.querySelectorAll('[data-period]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      load();
    };
    await load();
  }
  // Admin dashboard: platform totals and every restaurant ranked (GET /api/admin/stats).
  async function platformStats(box) {
    if (!box) return;
    let period = 'today';
    try {
      period = ['today', 'week', 'month'].includes(localStorage.getItem('rf-admin-period')) ? localStorage.getItem('rf-admin-period') : 'today';
    } catch {}
    const draw = async () => {
      box.innerHTML = `<h2>${h(c('psTitle'))}</h2><div class="mvp-stats-periods" role="group">${['today', 'week', 'month'].map((p) => `<button type="button" data-period="${p}" aria-pressed="${p === period}">${h(c({ today: 'stToday', week: 'stWeek', month: 'stMonth' }[p]))}</button>`).join('')}</div><div data-ps><p class="muted">…</p></div>`;
      box.querySelector('.mvp-stats-periods').onclick = (e) => {
        const b = e.target.closest('[data-period]');
        if (!b || b.dataset.period === period) return;
        period = b.dataset.period;
        try {
          localStorage.setItem('rf-admin-period', period);
        } catch {}
        draw();
      };
      let d;
      try {
        d = await api('/api/admin/stats?period=' + period);
      } catch (e) {
        box.querySelector('[data-ps]').innerHTML = `<p class="notice">${h(e.message || c('stLoadFail'))}</p>`;
        return;
      }
      const t = d.totals,
        cols = c('psCols');
      box.querySelector('[data-ps]').innerHTML = `<div class="mvp-kpis"><article class="mvp-kpi rev"><small>${h(c('psRevenue'))}</small><strong>${money(t.revenue)}</strong><span>${h(fill(c('stRevenueSub'), { a: money(t.deposits), o: money(t.orderRevenue) }))}</span></article><article class="mvp-kpi cnt"><small>${h(c('psBookings'))}</small><strong>${t.bookings}</strong></article><article class="mvp-kpi cnt"><small>${h(c('psDelivery'))}</small><strong>${t.delivery}</strong><span>${h(c('psOrders'))}: ${t.orders}</span></article></div><h3>${h(c('psRank'))}</h3>${d.restaurants.length ? `<div class="mvp-table-wrap"><table class="mvp-rank"><thead><tr>${cols.map((x) => `<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${d.restaurants.map((r) => `<tr><td>${'#' + r.rank}</td><td><b>${h(r.name)}</b><small class="muted">${h(fill(c('lbServed'), { n: r.served }))}</small></td><td>${r.rating != null ? '' + Number(r.rating).toFixed(1) + ` <small class="muted">(${r.reviews})</small>` : '—'}</td><td>${r.periodOrders}</td><td>${money(r.periodRevenue)}</td></tr>`).join('')}</tbody></table></div><p class="muted mvp-stats-note">${h(c('lbNote'))} ${h(c('stNote'))}</p>` : `<p class="muted">${h(c('psNone'))}</p>`}`;
    };
    await draw();
  }
  // Users (admin): search, role, block; the blacklist (bans and repeated cancellations).
  async function usersPage(seq) {
    if (me()?.role !== 'admin') return page(c('usTitle'), `<p class="notice">403</p>`);
    page(c('usTitle'), `<div class="mvp-users-page"><section class="panel mvp-users"><input type="search" class="mvp-users-q" placeholder="${h(c('usSearch'))}" aria-label="${h(c('usSearch'))}"><p class="muted" data-admin-note>${h(c('usAdminNote'))}</p><div data-users><p class="muted">…</p></div></section><section class="panel mvp-bans"><h2>${h(c('bnTitle'))}</h2><div data-bans><p class="muted">…</p></div><form class="mvp-ban-add form" data-ban-add><h3>${h(c('bnAdd'))}</h3>${phoneField(c('bnPhone'), '')}<label>${h(c('bnReason'))}<input name="reason" maxlength="200"></label><button class="quiet" type="submit">${h(c('bnAdd'))}</button></form></section><section id="accountManagement" class="panel"></section></div>`);
    const root = document.querySelector('#content .mvp-users-page');
    const roles = c('usRoles'),
      st = c('usStatus'),
      myId = me()?.id;
    let timer = 0,
      canGrant = false,
      mainAdmin = '';
    const loadUsers = async (q = '') => {
      const box = root.querySelector('[data-users]');
      let d;
      try {
        d = await api('/api/admin/accounts' + (q ? '?q=' + encodeURIComponent(q) : ''));
      } catch (e) {
        box.innerHTML = `<p class="notice">${h(e.message)}</p>`;
        return;
      }
      if (seq && typeof state !== 'undefined' && seq !== state.seq) return;
      const list = d.accounts.filter((a) => !String(a.id).startsWith('guest:') || q);
      canGrant = !!d.canGrantAdmin;
      mainAdmin = d.mainAdmin || '';
      const note = root.querySelector('[data-admin-note]');
      if (note) note.textContent = canGrant ? c('usAdminGrantNote') : c('usAdminNote');
      box.innerHTML = list.length
        ? list
            .map((a) => {
              // The main administrator and yourself are never changed here; other admins only by the main one.
              const self = a.id === myId || a.id === mainAdmin || (a.role === 'admin' && !canGrant);
              const opts = ['customer', 'restaurant_owner', 'courier', 'florist', 'admin'].map((r) => `<option value="${r}" ${a.role === r ? 'selected' : ''} ${r === 'admin' && !canGrant ? 'disabled' : ''}>${h(roles[r])}</option>`).join('');
              return `<article class="mvp-user${a.role === 'admin' ? ' is-admin' : ''}" data-user="${h(a.id)}" data-name="${h(a.name || a.email || '')}"><div class="mvp-user-who"><b>${h(a.name || '—')} ${a.id === myId ? h(c('usYou')) : a.id === mainAdmin ? h(c('usAdminMain')) : ''}</b><small class="muted">${h([a.email, a.phone || a.contact_phone].filter(Boolean).join(' · ') || a.id)}</small><span class="badge ${a.status === 'suspended' ? 'warn' : 'ok'}">${h(st[a.status] || a.status)}</span>${noShowInfo(a)}</div><label class="mvp-user-role">${h(c('usRole'))}<select data-role data-old="${h(a.role)}" ${self ? 'disabled' : ''}>${opts}</select></label>${self ? '' : `<div class="mvp-user-acts"><button type="button" class="quiet" data-ustatus="${a.status === 'suspended' ? 'active' : 'suspended'}">${h(a.status === 'suspended' ? c('usUnblock') : c('usBlock'))}</button>${a.role === 'courier' ? `<button type="button" class="quiet" data-ucourier="${a.courier_approved ? '0' : '1'}">${h(a.courier_approved ? c('usCourierOff') : c('usCourierOn'))}</button>` : ''}${a.birth_date ? `<button type="button" class="quiet" data-ubirth>${h(c('usBirth'))}</button>` : ''}</div>`}</article>`;
            })
            .join('')
        : `<p class="muted">${h(c('usNone'))}</p>`;
    };
    // No-shows (app/no-show.ts): the count, the 7-day booking restriction and the administrator's reset.
    const NSL = { uz: { n: (k) => `${k} marta kelmagan`, until: (d) => `${d} gacha bron qila olmaydi`, reset: 'Cheklovni olib tashlash', q: 'Cheklov olib tashlanib, kelmaslik hisobi 0 qilinsinmi?', ok: 'Cheklov olib tashlandi' }, ru: { n: (k) => `Не пришёл ${k} раз`, until: (d) => `Без брони до ${d}`, reset: 'Снять ограничение', q: 'Снять ограничение и обнулить счётчик неявок?', ok: 'Ограничение снято' }, en: { n: (k) => `${k} no-show(s)`, until: (d) => `No bookings until ${d}`, reset: 'Lift restriction', q: 'Lift the restriction and reset the no-show count?', ok: 'Restriction lifted' } };
    const ns = (k) => (NSL[lang()] || NSL.uz)[k];
    const noShowInfo = (a) => {
      const n = Number(a.no_show_count) || 0;
      if (!n && !a.booking_restricted_until) return '';
      const until = a.booking_restricted_until ? new Date(Date.parse(a.booking_restricted_until) + 5 * 3600000).toISOString().replace('T', ' ').slice(0, 16) : '';
      return `<span class="badge warn ns-chip-row">${h(ns('n')(n))}</span>${until ? `<span class="badge warn">${h(ns('until')(until))}</span>` : ''}<button type="button" class="quiet ns-reset" data-ns-reset>${h(ns('reset'))}</button>`;
    };
    root.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ns-reset]');
      if (!b || !confirm(ns('q'))) return;
      b.disabled = true;
      try {
        await api('/api/admin/accounts', 'POST', { action: 'noshow_reset', id: b.closest('[data-user]').dataset.user });
        window.RFToast?.show(ns('ok'), 'success');
        loadUsers(root.querySelector('.mvp-users-q').value.trim());
      } catch (err) {
        b.disabled = false;
        window.RFToast?.show(err.message, 'error');
      }
    });
    const loadBans = async () => {
      const box = root.querySelector('[data-bans]');
      let d;
      try {
        d = await api('/api/admin/bans');
      } catch (e) {
        box.innerHTML = `<p class="notice">${h(e.message)}</p>`;
        return;
      }
      const kind = (k) => (k === 'ph' ? '' + c('bnPhone') : '' + c('bnTg'));
      box.innerHTML = `${d.bans.length ? d.bans.map((b) => `<article class="mvp-ban"><div><b>${h(b.who)}</b><small class="muted">${h(kind(b.kind))} · ${h(new Date(b.at).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' }))} · ${h(b.reason)}</small></div><button type="button" class="quiet" data-unban="${h(b.key)}">${h(c('bnUnban'))}</button></article>`).join('') : `<p class="muted">${h(c('bnNone'))}</p>`}${d.strikes.length ? `<h3>${h(c('bnStrikes'))}</h3>${d.strikes.map((x) => `<article class="mvp-ban"><div><b>${h(x.who)}</b><small class="muted">${h(kind(x.kind))} · ${x.count}×</small></div><button type="button" class="quiet" data-clear="${h(x.key)}">${h(c('bnClear'))}</button></article>`).join('')}` : ''}`;
    };
    root.querySelector('.mvp-users-q').addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => loadUsers(e.target.value.trim()), 350);
    });
    root.addEventListener('change', async (e) => {
      const sel = e.target.closest('[data-role]');
      if (!sel) return;
      const card = sel.closest('[data-user]'),
        id = card.dataset.user,
        old = sel.dataset.old,
        next = sel.value;
      const q = () => root.querySelector('.mvp-users-q').value.trim();
      // Super admin rights: typed confirmation, then grant; leaving "admin" takes them back first.
      let confirmWord = '';
      if (next === 'admin' || old === 'admin') {
        confirmWord = next === 'admin' ? prompt(fill(c('usAdminAsk'), { n: card.dataset.name || id })) || '' : 'ADMIN';
        if (next === 'admin' && confirmWord.trim().toUpperCase() !== 'ADMIN') {
          sel.value = old;
          return;
        }
        if (old === 'admin' && !confirm('→ ' + (c('usRoles')[next] || next) + '?')) {
          sel.value = old;
          return;
        }
      }
      sel.disabled = true;
      try {
        if (next === 'admin') await api('/api/admin/accounts', 'POST', { action: 'grant-admin', id, confirm: confirmWord.trim().toUpperCase() });
        else {
          if (old === 'admin') await api('/api/admin/accounts', 'POST', { action: 'revoke-admin', id, confirm: 'ADMIN' });
          if (next !== 'customer' || old !== 'admin') await api('/api/admin/accounts', 'POST', { action: 'role', id, role: next });
        }
        if (typeof notify === 'function') notify(c('usSaved'));
      } catch (err) {
        say(err.message);
      }
      loadUsers(q());
    });
    root.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ustatus],[data-ucourier],[data-ubirth],[data-unban],[data-clear]');
      if (!b) return;
      if (b.hasAttribute('data-ubirth') && !confirm(c('usBirthAsk'))) return;
      const uid = b.closest('[data-user]')?.dataset.user,
        user = b.dataset.ustatus || b.dataset.ucourier || b.hasAttribute('data-ubirth');
      b.disabled = true;
      try {
        if (b.dataset.ustatus) await api('/api/admin/accounts', 'POST', { action: 'status', id: uid, status: b.dataset.ustatus });
        else if (b.dataset.ucourier) await api('/api/admin/accounts', 'POST', { action: 'courier-permission', id: uid, approved: b.dataset.ucourier === '1' });
        else if (b.hasAttribute('data-ubirth')) await api('/api/admin/accounts', 'POST', { action: 'birth_reset', id: uid });
        else await api('/api/admin/bans', 'POST', { action: b.dataset.unban ? 'unban' : 'clear', key: b.dataset.unban || b.dataset.clear });
        if (user) loadUsers(root.querySelector('.mvp-users-q').value.trim());
        else loadBans();
      } catch (err) {
        say(err.message);
        b.disabled = false;
      }
    });
    const add = root.querySelector('[data-ban-add]');
    if (window.RFPhone) window.RFPhone.bind(add);
    add.onsubmit = async (e) => {
      e.preventDefault();
      const phone = add.elements.phone?.value;
      if (!phone) return;
      try {
        await api('/api/admin/bans', 'POST', { action: 'ban', phone, reason: add.elements.reason.value.trim() });
        add.reset();
        loadBans();
      } catch (err) {
        say(err.message);
      }
    };
    // "Akkauntlarni boshqarish" (partner invites, access requests, audit) moved here from the dashboard (ui/auth-ui.js adminAccounts).
    const accounts = typeof adminAccounts === 'function' ? adminAccounts(typeof state !== 'undefined' ? state.seq : seq).catch(() => null) : null;
    await Promise.all([loadUsers(), loadBans(), accounts]);
  }
  // Courier profile: online / offline (only online couriers get the 10-second Telegram offers).
  async function courierToggle(box) {
    if (!box) return;
    let d;
    try {
      d = await api('/api/delivery');
    } catch {
      return;
    }
    const draw = (on) => {
      box.innerHTML = `<section class="panel mvp-online"><h2>${h(c('onTitle'))}</h2><p class="mvp-online-state ${on ? 'on' : 'off'}">${h(on ? c('onOn') : c('onOff'))}</p><button type="button" class="${on ? 'quiet' : 'primary'}" data-online="${on ? '0' : '1'}">${h(on ? c('onGoOff') : c('onGoOn'))}</button><p class="muted">${h(c('onHint'))}</p></section>`;
      box.querySelector('[data-online]').onclick = async (e) => {
        e.currentTarget.disabled = true;
        try {
          // The shift switch (public/courier-shift.js): GPS for going online, the active-delivery guard for offline.
          const next = e.currentTarget.dataset.online === '1';
          if (window.RFCourierShift) return draw(await window.RFCourierShift.toggle(next));
          const r = await api('/api/delivery', 'POST', { action: 'online', online: next });
          draw(r.online);
        } catch (err) {
          say(err.message);
          draw(on);
        }
      };
    };
    if (d.approved) draw(!!d.online);
  }
  /*
   * Adding / editing a restaurant step by step (owner "Restoranim", admin "Restoranlar"):
   *   1. details (name, address, photo, hours…) → 2. floors and tables → 3. menu → 4. payment (optional).
   * The first step not done yet is open; finished steps fold up as "Bajarildi" (tap to edit again); later
   * steps stay locked. Step 1 is done once the restaurant is saved, 2 when it has a table, 3 when it has a
   * dish (checked again on "Keyingi qadam"), 4 when "Tayyor" is pressed (remembered per restaurant).
   * The page's own sections are only wrapped and moved, nothing else changes.
   */
  // Admin dashboard: restaurants waiting for approval, approved or rejected in one tap.
  async function pendingRestaurants(box) {
    if (!box) return;
    let d;
    try {
      d = await api('/api/manage');
    } catch {
      box.hidden = true;
      return;
    }
    const list = (d.restaurants || []).filter((r) => r.status === 'pending');
    box.hidden = false;
    box.innerHTML = `<h2>${h(c('apTitle'))} ${list.length ? `<span class="badge warn">${list.length}</span>` : ''}</h2>${list.length ? list.map((r) => `<article class="mvp-pend" data-rid="${h(r.id)}"><div><b>${h(r.name)}</b><small class="muted">${h([r.address, r.phone].filter(Boolean).join(' · '))}</small></div><div class="mvp-pend-acts"><button type="button" class="primary" data-ap="active">${h(c('apApprove'))}</button><button type="button" class="quiet" data-ap="rejected">${h(c('apReject'))}</button><a class="quiet" href="#/manage" data-ap-open>${h(c('apOpen'))}</a></div></article>`).join('') : `<p class="muted">${h(c('apNone'))}</p>`}`;
    box.onclick = async (e) => {
      const open = e.target.closest('[data-ap-open]');
      if (open) {
        try {
          if (typeof state !== 'undefined') state.managedRestaurant = open.closest('[data-rid]').dataset.rid;
        } catch {}
        return;
      }
      const b = e.target.closest('[data-ap]');
      if (!b) return;
      b.disabled = true;
      try {
        await api('/api/manage', 'POST', { action: 'restaurant_status', id: b.closest('[data-rid]').dataset.rid, status: b.dataset.ap });
        if (typeof notify === 'function') notify(c('apDone'));
        pendingRestaurants(box);
      } catch (err) {
        say(err.message);
        b.disabled = false;
      }
    };
  }
  // Admin, "Restoranlar": the selected restaurant's status with one-tap buttons above the steps.
  function statusBar(page, d, rid) {
    let bar = page.querySelector('.wz-status');
    const r = (d.restaurants || []).find((x) => x.id === rid);
    if (me()?.role !== 'admin' || !r) return bar?.remove();
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'wz-status';
      page.querySelector('.wz')?.before(bar);
    }
    const label = { pending: c('apBanner'), active: c('apActive'), paused: c('apPaused'), rejected: c('apRejected') }[r.status] || r.status;
    const acts = r.status === 'active' ? [['paused', c('apPause')]] : r.status === 'pending' ? [['active', c('apApprove')], ['rejected', c('apReject')]] : [['active', c('apActivate')]];
    bar.className = 'wz-status ' + r.status;
    bar.innerHTML = `<b>${h(label)}</b><div>${acts.map(([s, t], i) => `<button type="button" class="${i ? 'quiet' : 'primary'}" data-st="${s}">${h(t)}</button>`).join('')}</div>`;
    bar.onclick = async (e) => {
      const b = e.target.closest('[data-st]');
      if (!b) return;
      b.disabled = true;
      try {
        await api('/api/manage', 'POST', { action: 'restaurant_status', id: rid, status: b.dataset.st });
        r.status = b.dataset.st;
        const sel = page.querySelector('#restaurantForm select[name=status]');
        if (sel) sel.value = r.status;
        statusBar(page, d, rid);
      } catch (err) {
        say(err.message);
        b.disabled = false;
      }
    };
  }
  async function restaurantWizard(d) {
    const page = document.querySelector('#content .cabinet-page');
    const editor = document.getElementById('restaurantEditor');
    if (!page || !editor || page.classList.contains('view-orders')) return;
    // Step 5 "Dekoratsiya (ixtiyoriy)": the same manager as the standalone #/dekor-manage (public/decor.js).
    let decorPanel = document.getElementById('wzDecor');
    if (!decorPanel && window.RFDecor?.mountManager) {
      decorPanel = document.createElement('div');
      decorPanel.id = 'wzDecor';
      decorPanel.className = 'panel wz-decor';
    }
    const parts = [editor.closest('.panel'), document.getElementById('tableEditor'), document.getElementById('menuEditor')?.closest('.panel'), document.getElementById('payPanel'), ...(decorPanel ? [decorPanel] : [])];
    if (parts.slice(0, 4).some((x) => !x)) return;
    const STEPS = parts.length;
    let box = page.querySelector('.wz');
    if (!box) {
      box = document.createElement('div');
      box.className = 'wz';
      parts[0].before(box);
      box.innerHTML = `<div class="wz-top"><b>${h(c('wzTitle'))}</b><span data-wz-progress></span><div class="wz-bar"><i data-wz-bar></i></div></div><p class="notice wz-all" data-wz-all hidden>${h(c('wzAll'))}</p>`;
      parts.forEach((el, i) => {
        const step = document.createElement('section');
        step.className = 'wz-step';
        step.dataset.step = String(i + 1);
        step.innerHTML = `<button type="button" class="wz-head" data-wz-head><span class="wz-num">${i + 1}</span><b>${h(c('wzSteps')[i])}</b><span class="wz-state" data-wz-state></span></button><div class="wz-body"></div>${i ? `<div class="wz-foot"><p class="wz-msg" role="status" data-wz-msg></p><button type="button" class="primary" data-wz-next>${h(i === parts.length - 1 ? (i === 4 ? c('wzSkip') : c('wzFinish')) : c('wzNext'))}</button></div>` : ''}`;
        box.append(step);
        step.querySelector('.wz-body').append(el);
        el.hidden = false;
      });
      // The 3D hall offer and the rest stay below the steps.
      const h3 = document.getElementById('hall3dPanel');
      if (h3) box.after(h3);
    }
    const rid = document.getElementById('managedRestaurant')?.value || '';
    statusBar(page, d, rid);
    const key = 'rf-wz-pay:' + rid;
    const check = async (n, fresh = false) => {
      if (!rid) return false;
      if (n === 1) return true;
      if (n === 2) {
        try {
          return ((await api('/api/tables?edit=1&restaurantId=' + encodeURIComponent(rid))).tables || []).length > 0;
        } catch {
          return false;
        }
      }
      if (n === 3) {
        if (!fresh) return (d.menu || []).some((m) => m.restaurant_id === rid);
        try {
          const nd = await api('/api/manage');
          d.menu = nd.menu;
          return (nd.menu || []).some((m) => m.restaurant_id === rid);
        } catch {
          return false;
        }
      }
      if (n === 5) {
        // Done with at least one decoration (also added from the standalone Dekoratsiya card), or skipped / confirmed.
        try {
          if (localStorage.getItem('rf-wz-decor:' + rid) === '1') return true;
        } catch {}
        try {
          return ((await api('/api/decorations?all=1&restaurantId=' + encodeURIComponent(rid))).decorations || []).length > 0;
        } catch {
          return false;
        }
      }
      try {
        return localStorage.getItem(key) === '1';
      } catch {
        return false;
      }
    };
    const done = [];
    for (let n = 1; n <= STEPS; n++) done[n] = await check(n);
    const mountDecor = () => {
      if (!decorPanel || !rid || decorPanel.dataset.mounted === rid) return;
      decorPanel.dataset.mounted = rid;
      const r = (d.restaurants || []).find((x) => x.id === rid);
      window.RFDecor.mountManager(decorPanel, { id: rid, name: r?.name || '' }, {
        onChange: (list) => {
          if (list.length && !done[5]) {
            done[5] = true;
            paint();
          }
          const b = box.querySelector('.wz-step[data-step="5"] [data-wz-next]');
          if (b) b.textContent = list.length ? c('wzFinish') : c('wzSkip');
        },
      });
    };
    // The payment step is optional: once 1–3 are done nothing opens by itself (no jump to the Click settings).
    let open = [1, 2, 3].find((n) => !done[n]) || 0;
    const paint = () => {
      const count = done.filter(Boolean).length;
      box.querySelector('[data-wz-progress]').textContent = fill(c('wzProgress'), { n: count, t: STEPS });
      box.querySelector('[data-wz-bar]').style.width = (count / STEPS) * 100 + '%';
      box.querySelector('[data-wz-all]').hidden = count < STEPS;
      // The required steps (1–3) done: the Restoranim hub then shows "Restoranni o‘chirish" (public/cabinet-hub.js).
      box.dataset.wzCore = [1, 2, 3].every((n) => done[n]) ? '1' : '0';
      const first = Array.from({ length: STEPS }, (_, i) => i + 1).find((n) => !done[n]) || STEPS + 1;
      if (open === 5) mountDecor();
      box.querySelectorAll('.wz-step').forEach((step) => {
        const n = Number(step.dataset.step),
          locked = !done[n] && n > first;
        step.classList.toggle('done', !!done[n]);
        step.classList.toggle('locked', locked);
        step.classList.toggle('open', n === open);
        step.querySelector('[data-wz-state]').textContent = done[n] ? (n === open ? c('wzEdit') + ' ▾' : c('wzDone')) : locked ? c('wzLocked') : c('wzNow');
      });
    };
    // The dashboard tabs (Zal xaritasi / Menyu / Sozlamalar) open their step, unless it is still locked.
    const bar = page.querySelector('.cabinet-tabs');
    if (bar && !bar.dataset.wz) {
      bar.dataset.wz = '1';
      bar.addEventListener('click', (e) => {
        const n = { settings: 1, hall: 2, menu: 3 }[e.target.closest('[data-tab]')?.dataset.tab];
        const step = n && box.querySelector(`.wz-step[data-step="${n}"]`);
        if (!step || step.classList.contains('locked')) return;
        open = n;
        paint();
      }, true);
    }
    box.onclick = async (e) => {
      const head = e.target.closest('[data-wz-head]');
      if (head) {
        const n = Number(head.closest('.wz-step').dataset.step);
        if (head.closest('.wz-step').classList.contains('locked')) return say(c('wzLockedHint'), 'info');
        open = open === n ? 0 : n;
        paint();
        return;
      }
      const next = e.target.closest('[data-wz-next]');
      if (!next) return;
      const step = next.closest('.wz-step'),
        n = Number(step.dataset.step),
        msg = step.querySelector('[data-wz-msg]');
      next.disabled = true;
      msg.textContent = '';
      if (n === 4)
        try {
          localStorage.setItem(key, '1');
        } catch {}
      if (n === 5)
        try {
          localStorage.setItem('rf-wz-decor:' + rid, '1');
        } catch {}
      const ok = await check(n, true);
      next.disabled = false;
      if (!ok) {
        msg.textContent = n === 2 ? c('wzNeedTable') : c('wzNeedMenu');
        return;
      }
      done[n] = true;
      open = n < 3 ? [1, 2, 3].find((x) => !done[x]) || 0 : n === 3 ? 4 : n === 4 && STEPS > 4 ? 5 : 0;
      paint();
      box.querySelector(`.wz-step[data-step="${open || STEPS}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    paint();
  }
  async function bookingsPage(seq) {
    page(c('bkTitle'), `<section class="mvp-page"><div data-pay-return></div><div data-orders></div><div data-bk><p class="muted">…</p></div></section>`);
    const root = document.querySelector('#content .mvp-page');
    const u = me() || (await refreshMe().catch(() => null), me());
    if (!root.isConnected || (seq && typeof state !== 'undefined' && seq !== state.seq)) return;
    renderBookings(root, u);
    if (u) renderOrders(root.querySelector('[data-orders]'));
    paymentReturn(root, u);
  }
  /*
   * Back from the Click app (#/bookings?payment_return=1&booking_id=…): paid → a green confirmation; waiting for
   * the receipt check → a status card with a 1-tap receipt upload (on the browser that made the booking). The
   * state comes from GET /api/bookings/p2p?status=1 (works without the session — Click may open another browser).
   */
  async function paymentReturn(root, u, tries = 0) {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    const id = q.get('booking_id') || '';
    const box = root.querySelector('[data-pay-return]');
    if (q.get('payment_return') !== '1' || !/^[0-9a-f-]{36}$/.test(id) || !box) return;
    let st = 'unknown',
      online = false;
    try {
      ({ state: st, online } = await api('/api/bookings/p2p?status=1&id=' + encodeURIComponent(id)));
    } catch {}
    if (!root.isConnected) return;
    const mine = !!u;
    if (st === 'paid' || st === 'confirmed') box.innerHTML = `<div class="mvp-return ok" role="status"><b>${h(c('retPaid'))}</b></div>`;
    else if (st === 'wait' && online) {
      // The provider's webhook usually comes within seconds: look again for a minute.
      box.innerHTML = `<div class="mvp-return wait" role="status"><b>${h(c('retOnline'))}</b>${mine ? `<button type="button" class="primary" data-ret-upload>${h(c('payUpload'))}</button>` : ''}</div>`;
      if (tries < 20) setTimeout(() => root.isConnected && !document.getElementById('mvpPay')?.open && paymentReturn(root, u, tries + 1), 3000);
    } else if (st === 'wait' || st === 'review')
      box.innerHTML = `<div class="mvp-return wait" role="status"><b>${h(c('retWait'))}</b>${st === 'review' ? `<p>${h(c('retSent'))}</p>` : mine ? `<button type="button" class="primary" data-ret-upload>${h(c('retUpload'))}</button>` : `<p>${h(c('retOtherBrowser'))}</p>`}</div>`;
    else if (st === 'cancelled') box.innerHTML = `<div class="mvp-return bad" role="status"><b>${h(c('retCancelled'))}</b></div>`;
    else return;
    box.querySelector('[data-ret-upload]')?.addEventListener('click', () => payStep({ id }));
    if (tries && (st === 'paid' || st === 'confirmed')) renderBookings(root, u);
    if (!tries) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  async function openProfile() {
    let dlg = document.getElementById('mvpProfile');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'mvpProfile';
      dlg.className = 'mvp-profile';
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
      document.body.append(dlg);
    }
    dlg.innerHTML = `<div class="mvp-profile-in"><div class="mvp-profile-head"><h2>${h(c('profTitle'))}</h2><button type="button" class="mvp-x" data-close aria-label="${h(c('close'))}">×</button></div><div data-prof><p class="muted">…</p></div><h3>${h(c('bkTitle'))}</h3><div data-bk><p class="muted">…</p></div><div class="mvp-prof-links"><a class="mvp-prof-help" href="#/help" data-close-help>${h(c('helpCenter'))}</a><button type="button" class="mvp-prof-logout" data-logout hidden>${h(c('logout'))}</button></div></div>`;
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    dlg.querySelector('[data-close-help]').onclick = () => dlg.close();
    if (!dlg.open) dlg.showModal();
    const u = me() || (await refreshMe().catch(() => null), me());
    // Log out (the same as the old drawer button: ends the session, also a guest's browser session).
    const out = dlg.querySelector('[data-logout]');
    out.hidden = !u;
    out.onclick = () => {
      dlg.close();
      document.getElementById('logout')?.click();
    };
    renderProfile(dlg, u);
    renderBookings(dlg, u);
  }
  function renderProfile(dlg, u) {
    const box = dlg.querySelector('[data-prof]');
    if (u && box.classList.contains('pf-hero')) {
      const linked = u.telegram?.linked;
      // Restaurant staff: their staff role (their account itself is a customer one).
      const sr = typeof staffRole === 'function' ? staffRole(u) : '';
      const role = sr ? { uz: { chef: 'Oshpaz', hostess: 'Hostess', waiter: 'Ofitsiant', manager: 'Menejer' }, ru: { chef: 'Повар', hostess: 'Хостес', waiter: 'Официант', manager: 'Менеджер' }, en: { chef: 'Chef', hostess: 'Host', waiter: 'Waiter', manager: 'Manager' } }[lang()]?.[sr] || sr : String((c('usRoles') || {})[u.role] || u.role || '').replace(/\s*\(.*\)$/, '');
      const ico = (d) => PF_ICO(d, 16);
      box.innerHTML = `<div class="pf-top"><span class="pf-avatar">${PF_ICO('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', 34)}</span><div class="pf-who"><b class="pf-name">${h(u.name || '—')}</b><span class="pf-phone">${ico('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>')}${h(u.contactPhone || '—')}</span></div></div><div class="pf-badges">${role ? `<span class="pf-badge role">${ico('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>')}${h(role)}</span>` : ''}<span class="pf-badge tg ${linked ? 'on' : ''}">${ico(linked ? '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>' : '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>')}${h(c(linked ? 'tgLinked' : 'tgNotLinked').replace(/^[^\p{L}]+/u, ''))}</span></div>${linked ? '' : `<button type="button" class="primary mvp-tg mvp-prof-tg" data-tg>${h(c('tgConnect'))}</button>`}<p class="form-message" data-prof-msg></p>`;
    } else if (u) {
      const linked = u.telegram?.linked;
      box.innerHTML = `<dl class="mvp-prof-dl"><dt>${h(c('profName'))}</dt><dd>${h(u.name || '—')}</dd><dt>${h(c('profPhone'))}</dt><dd>${h(u.contactPhone || '—')}</dd></dl><p class="mvp-tg-state ${linked ? 'on' : ''}">${h(c(linked ? 'tgLinked' : 'tgNotLinked'))}</p>${linked ? '' : `<button type="button" class="primary mvp-tg mvp-prof-tg" data-tg>${h(c('tgConnect'))}</button>`}<p class="form-message" data-prof-msg></p>`;
    } else {
      box.innerHTML = `<p class="muted mvp-prof-note">${h(c('profGuest'))}</p><form class="form mvp-prof-form" novalidate><label>${h(c('profName'))}<input name="name" autocomplete="name" maxlength="60" value="${h(typed.name || '')}"></label>${phoneField()}<button type="submit" class="quiet">${h(c('profSave'))}</button></form><button type="button" class="primary mvp-tg mvp-prof-tg" data-tg>${h(c('tgConnect'))}</button><p class="form-message" data-prof-msg></p>`;
      const f = box.querySelector('form');
      if (window.RFPhone) window.RFPhone.bind(f);
      f.onsubmit = (e) => {
        e.preventDefault();
        typed.name = f.elements.name.value.trim();
        typed.phone = f.elements.phone.value || f.elements.phoneLocal?.value || '';
        typed.country = f.querySelector('[data-rf-phone]')?.dataset.country || typed.country;
        try {
          localStorage.setItem('rf-mvp-contact', JSON.stringify({ name: typed.name, phone: typed.phone }));
        } catch {}
        box.querySelector('[data-prof-msg]').textContent = c('profSaved');
      };
    }
    const tgBtn = box.querySelector('[data-tg]');
    if (tgBtn)
      tgBtn.onclick = async () => {
        const msg = box.querySelector('[data-prof-msg]');
        // The Telegram tab opens inside the click so the phone's browser allows it.
        const tab = window.RFTelegram?.active ? null : window.open('', '_blank');
        tgBtn.disabled = true;
        try {
          if (await telegramSignIn(msg, tab)) (location.hash === '#/account' ? profilePage() : openProfile());
        } catch (err) {
          tab?.close();
          msg.textContent = err.message || c('tgFail');
        } finally {
          tgBtn.disabled = false;
        }
      };
  }
  async function renderBookings(dlg, u) {
    const box = dlg.querySelector('[data-bk]');
    let rows = [];
    if (u)
      try {
        rows = await api('/api/bookings');
      } catch {}
    const day = today();
    const active = rows.filter((b) => ['pending', 'confirmed', 'seated'].includes(b.status) && b.date >= day);
    const past = rows.filter((b) => !active.includes(b));
    const item = (b) => {
      const dishes = fmtDishes(b.preorder_items);
      // Self-cancel until 1 hour before the start; then only the restaurant (its phone is shown).
      const live = ['pending', 'confirmed'].includes(b.status) && b.date >= day;
      const startMs = Date.parse(b.date + 'T' + String(b.slot).slice(0, 5) + ':00+05:00');
      const canCancel = live && startMs - Date.now() > 3600000;
      const late = live && !canCancel ? `<p class="mvp-bk-late">${h(c('lateCancel')(b.restaurant_phone || ''))}</p>` : '';
      const dep = c('dep')[b.deposit_status];
      // Prepaid booking: total / paid in advance / left to pay at the restaurant.
      let balance = '';
      try {
        const ps = b.p2p_state ? JSON.parse(b.p2p_state) : null;
        if (ps) {
          const tot = Number(ps.total ?? ps.amount) || 0,
            paid = Number(ps.paid) || 0;
          balance = `<ul class="mvp-balance">${[tot, paid, Math.max(0, tot - paid)].map((v, i) => `<li>${h(c('bal')[i])}: <b>${h(fmtMoney(v))} UZS</b></li>`).join('')}</ul>`;
        }
      } catch {}
      const left = b.status === 'pending' && b.payment_expires_at ? `<p class="mvp-pay-left" data-countdown="${h(b.payment_expires_at)}"></p>` : '';
      // The QR pass never gets lost: one big button (and a tap on the card) opens it, also after signing in again
      // (stored on the server, cached on the device by public/receipt.js for the door without signal).
      const unpaid = b.status === 'pending' && ['p2p_wait', 'pending'].includes(b.deposit_status); // no pass until the prepayment
      const receiptBtn = live && !unpaid && window.RFReceipt ? `<div class="mvp-bk-qr"><button type="button" class="primary mvp-bk-pass" data-pass-open="${h(b.id)}">${h(c('openPass'))}</button><button type="button" class="quiet mvp-bk-receipt" data-receipt-open="${h(b.id)}">${h(c('openReceipt'))}</button></div>` : '';
      const upload = b.status === 'pending' && b.deposit_status === 'p2p_wait' ? `<button type="button" class="primary mvp-bk-pay" data-pay="${h(b.id)}">${h(c('payUpload'))}</button>` : '';
      return `<li class="mvp-bk st-${h(b.status)}"><div class="mvp-bk-top"><b>${h(b.restaurant_name || '')}</b><span class="mvp-bk-st">${h(dep && (b.status === 'pending' || (b.status === 'cancelled' && ['expired', 'refunded', 'refund_due'].includes(b.deposit_status))) ? dep : c('st')[b.status] || b.status)}</span></div><div class="mvp-bk-line">${h(groupOf(b) ? groupOf(b).tables.map((n) => '#' + n).join(', ') : String(b.table_number) + '-' + c('table'))} · ${h(String(b.guests))} · ${h(b.date)} · ${h(b.slot)}${b.end_slot ? '–' + h(b.end_slot) : ''}</div>${dishes ? `<div class="mvp-bk-dish">${h(c('bkDishes'))}: ${h(dishes)}</div>` : ''}${window.RFReviews ? window.RFReviews.card(b) : ''}${live && window.RFInvite ? window.RFInvite.button({ rid: b.restaurant_id, name: b.restaurant_name, date: b.date, slot: b.slot, end: b.end_slot, table: b.table_number, tables: groupOf(b)?.tables, guests: b.guests }) : ''}${balance}${left}${(b.status === 'pending' && b.payment_expires_at) || b.deposit_status === 'expired' ? helpRow(b.restaurant_phone, me()?.supportTelegram) : ''}${receiptBtn}${upload}${late}${canCancel ? `<button type="button" class="quiet mvp-bk-cancel" data-cancel="${h(b.id)}"${['paid', 'p2p_paid', 'p2p_review'].includes(b.deposit_status) ? ' data-paid="1"' : ''}>${h(c('bkCancel'))}</button>` : ''}<p class="form-message" data-bk-msg></p></li>`;
    };
    const list = (title, xs) => (xs.length ? `<h4>${h(title)}</h4><ul class="mvp-bk-list">${xs.map(item).join('')}</ul>` : '');
    box.innerHTML = rows.length ? list(c('bkActive'), active) + list(c('bkPast'), past.slice(0, 20)) : `<p class="muted">${h(c('bkNone'))}</p><a class="primary mvp-pass-link" href="#/discover" data-close-go>${h(c('bkFind'))}</a>`;
    box.querySelector('[data-close-go]')?.addEventListener('click', () => dlg.close?.());
    box.querySelectorAll('[data-pay]').forEach((btn) => (btn.onclick = () => (dlg.close?.(), payStep({ id: btn.dataset.pay }))));
    box.querySelectorAll('[data-receipt-open]').forEach((btn) => (btn.onclick = () => window.RFReceipt.open(btn.dataset.receiptOpen)));
    box.querySelectorAll('[data-pass-open]').forEach((btn) => {
      btn.onclick = () => window.RFReceipt.open(btn.dataset.passOpen, { mode: 'pass' });
      // A tap anywhere on the booking card (not on its own buttons or links) opens the QR too.
      const card = btn.closest('.mvp-bk');
      if (card && !card.dataset.passTap) {
        card.dataset.passTap = '1';
        card.classList.add('mvp-bk-tap');
        card.addEventListener('click', (e) => {
          if (e.target.closest('button,a,input,label,select,textarea,details')) return;
          window.RFReceipt.open(btn.dataset.passOpen, { mode: 'pass' });
        });
      }
    });
    window.RFReceipt?.prefetch?.([...box.querySelectorAll('[data-pass-open]')].map((b) => b.dataset.passOpen));
    // The Telegram button "QR-kod va chekni ochish" lands on #/bookings?receipt=<id>.
    const want = (location.hash.match(/[?&]receipt=([0-9a-f-]{36})/) || [])[1];
    if (want && window.RFReceipt && !box.dataset.receiptShown) {
      box.dataset.receiptShown = '1';
      window.RFReceipt.open(want);
    }
    box.querySelectorAll('[data-cancel]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm(c(btn.dataset.paid ? 'bkCancelPaid' : 'bkCancelAsk'))) return;
        btn.disabled = true;
        try {
          const res = await api('/api/bookings', 'PATCH', { id: btn.dataset.cancel });
          const said = c('refundOut')[res?.refund] || '';
          if (said) (window.notify || alert)(said);
          renderBookings(dlg, u);
        } catch (err) {
          btn.disabled = false;
          btn.closest('li').querySelector('[data-bk-msg]').textContent = err.message;
        }
      };
    });
  }
  // Sun / moon (line icons, not emoji) next to UZ | RU | EN: light / dark theme (ui/restaurant.js setTheme, saved in localStorage).
  function themeButton(bar) {
    let b = bar.querySelector('.mvp-theme');
    if (!b) {
      bar.insertAdjacentHTML('beforeend', '<button type="button" class="mvp-theme"></button>');
      b = bar.querySelector('.mvp-theme');
      b.onclick = () => window.rfSetTheme?.(document.body.dataset.theme === 'light' ? 'dark' : 'light');
      document.addEventListener('rf-theme', () => themeButton(bar));
    }
    const light = document.body.dataset.theme === 'light';
    b.innerHTML = light ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    b.setAttribute('aria-label', c(light ? 'themeDark' : 'themeLight'));
    b.title = c(light ? 'themeDark' : 'themeLight');
  }
  // Bottom bar: "My reservations" opens the booking list (works for guests too), "Profile" opens the drawer.
  document.addEventListener('click', (e) => {
    // Profile and My reservations are full pages now (#/account, #/bookings); only the old drawer card is redirected.
    const a = e.target.closest?.('#drawer a.drawer-profile');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (typeof closeDrawer === 'function') closeDrawer();
    location.hash = '#/account';
  });
  function profileButton(bar) {
    if (bar.querySelector('.mvp-prof-btn')) return;
    bar.insertAdjacentHTML('beforeend', `<button type="button" class="mvp-prof-btn" aria-haspopup="dialog"><span aria-hidden="true"></span><span class="mvp-prof-label">${h(c('profBtn').replace(/^\s*/, ''))}</span></button>`);
    bar.querySelector('.mvp-prof-btn').onclick = () => openProfile();
  }
  // ?open=profile (the bot's "Mening profilim"): the profile opens once the page is ready.
  if (/[?&]open=profile\b/.test(location.search)) setTimeout(() => openProfile(), 1200);

  /*
   * Instant language switch on the restaurant page (applyLanguage): the hall plan is NOT rebuilt — its words are
   * translated in place (RF_I18N.retranslate) — while this page's own parts (headings, menu, the open checkout
   * form with what was typed) are drawn again in the new language. False when not on that page.
   */
  function relabel(from, to) {
    const plan = document.getElementById('bookingPlan');
    const menuBox = document.getElementById('mvpMenu');
    if (!shown || !plan?.isConnected || !menuBox) return false;
    const { r, menu } = shown;
    const back = document.querySelector('#content .link.back');
    if (back) back.textContent = c('back');
    const note = document.querySelector('.mvp-demo-note');
    if (note) note.textContent = c('demo');
    const hall = document.getElementById('mvpHall');
    if (hall) {
      hall.querySelector(':scope > h2').textContent = (document.getElementById('rfWizard') ? '2. ' : '') + c('hall');
      hall.querySelector(':scope > p.muted').textContent = c('hallHint');
    }
    menuBox.innerHTML = menuInner(r, menu, picked(r.id));
    RF_I18N.retranslate(plan, from, to);
    if (lastCheckout?.form?.isConnected) checkout(lastCheckout.form, lastCheckout.ctx);
    return true;
  }

  function langBar() {
    const bar = document.getElementById('topbar');
    if (!bar) return;
    if (bar.querySelector('.mvp-lang')) return (themeButton(bar), syncLang());
    bar.insertAdjacentHTML('beforeend', `<div class="mvp-lang" role="group" aria-label="Til / Язык / Language">${LANGS.map((l) => `<button type="button" data-site-lang="${l}">${l.toUpperCase()}</button>`).join('')}</div>`);
    bar.querySelector('.mvp-lang').onclick = async (e) => {
      const b = e.target.closest('[data-site-lang]');
      if (!b || b.dataset.siteLang === lang()) return;
      if (typeof applyLanguage === 'function') await applyLanguage(b.dataset.siteLang);
      else if (typeof RF_I18N !== 'undefined') RF_I18N.set(b.dataset.siteLang);
      syncLang();
    };
    // The round profile button is gone from the top bar: Profile lives in the bottom bar now (profileButton kept).
    themeButton(bar);
    syncLang();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', langBar, { once: true });
  else langBar();
  // The top bar's real height (Telegram, notches) for the bars that stick under it (the dashboard tabs).
  const topbarHeight = () => {
    const b = document.getElementById('topbar');
    if (b && !b.hidden) document.documentElement.style.setProperty('--rf-topbar-h', b.getBoundingClientRect().height + 'px');
  };
  window.addEventListener('resize', topbarHeight, { passive: true });
  window.addEventListener('hashchange', () => setTimeout(topbarHeight, 30));
  setTimeout(topbarHeight, 300);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cartBar, { once: true });
  else cartBar();

  // Live payment countdown ([data-countdown] = ISO deadline): HH:MM:SS, one ticker for every open card / dialog.
  const hms = (ms) => [3600000, 60000, 1000].map((u, i) => String(Math.floor((ms / u) % (i ? 60 : 1e6))).padStart(2, '0')).join(':');
  const tickCountdowns = () => {
    document.querySelectorAll('[data-countdown]').forEach((el) => {
      const end = Date.parse(el.dataset.countdown);
      if (!Number.isFinite(end)) return void (el.hidden = true);
      const ms = end - Date.now();
      el.classList.toggle('is-urgent', ms < 15 * 60000);
      el.textContent = ms > 0 ? '' + c('payLeft')(hms(ms)) : '' + c('payGone');
    });
  };
  setInterval(tickCountdowns, 1000);
  new MutationObserver(() => document.querySelector('[data-countdown]:empty') && tickCountdowns()).observe(document.documentElement, { childList: true, subtree: true });
  window.RFMvp = { home, restaurant, checkout, card, normPhone, syncLang, relabel, profilePage, bookingsPage, openProfile, cartPage, cartBar, ownerStats, platformStats, usersPage, courierToggle, restaurantWizard, pendingRestaurants };
})();
