// SIMPLE_MVP_MODE for the browser — keep equal to app/mvp.ts (tests/mvp.test.cjs checks both). With it on the
// site shows the 3-step booking flow (public/mvp.js) and hides flowers, the AI assistant, Call AI, Smart
// Vision and pricing from menus and the landing page. Set to false to bring every full screen back.
window.SIMPLE_MVP_MODE = true;
if (window.SIMPLE_MVP_MODE) document.documentElement.classList.add('rf-mvp');
// Who books (app/mvp.ts MVP_CHECKOUT): 'telegram' — sign in with Telegram at checkout; 'guest' — name and phone.
window.MVP_CHECKOUT = 'telegram';
// 💤 The customer AI assistant / concierge (chat and voice) — off for the launch (app/client-ai-flag.ts
// CLIENT_AI_ENABLED, keep equal). Off: public/ai-chat.js builds nothing (no ✦ AI button, robot or panel), the
// welcome tour skips its AI step and html.rf-no-client-ai hides any leftover. true brings it all back.
window.ENABLE_CLIENT_AI = false;
if (!window.ENABLE_CLIENT_AI) document.documentElement.classList.add('rf-no-client-ai');
// Onboarding the first restaurants (app/plans.ts FREE_ONBOARDING): no paywall, the owner's "Tariflar" screens are hidden.
window.RF_FREE_ONBOARDING = true;
// 4G speed: the staff-only scripts (Kassa, hall till, Smart Vision, door check-in, owner / manager / admin hubs,
// alerts, stop-list, menu import, daily report, late guests) are not downloaded by guests or the Telegram Mini App.
// app/site-html.ts lists them as <link rel="rf-lazy" href="/x.js?v=N">; ui/restaurant.js render() awaits
// RFLazy.staff() first for an owner, a staff member or the administrator (and for #/chek, which needs pos.js).
window.RFLazy = (() => {
  let loading = null;
  const one = (href) =>
    new Promise((ok) => {
      const s = document.createElement('script');
      s.src = href;
      s.async = false; // keep the listed order, like the deferred scripts they replace
      s.onload = s.onerror = () => ok();
      document.head.appendChild(s);
    });
  return {
    staff() {
      if (!loading) loading = Promise.all([...document.querySelectorAll('link[rel="rf-lazy"]')].map((l) => one(l.getAttribute('href'))));
      return loading;
    },
    needed(u) {
      return !!u && (u.role === 'admin' || u.role === 'restaurant_owner' || u.role === 'courier' || (Array.isArray(u.staff) && u.staff.length > 0));
    },
  };
})();
