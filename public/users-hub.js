/*
 * Foydalanuvchilar (#/users) for the site administrator (SIMPLE_MVP_MODE) — the same hub as Dashboard and
 * Restoranlar (public/admin-hub.css + theme.css: obsidian dark / warm cream light):
 *   #/users                 hero "Foydalanuvchilar ro‘yxati" (total ring, active, partners, quick filters) and two
 *                           cards: Qora ro‘yxat, Akkauntlarni boshqarish
 *   #/users?v=list[&f=…]    the user list (search, note, roles, block, birthday reset) — public/mvp.js usersPage
 *   #/users?v=bans          the blacklist (blocked numbers and the block form)
 *   #/users?v=accounts      partner invites and account management (ui/auth-ui.js adminAccounts)
 * The page is drawn by usersPage exactly as before; this script only shows the part a screen needs (the others
 * are hidden, not removed) and adds the hub. The bottom bar is not touched.
 */
(() => {
  const COPY = {
    uz: { back: 'Orqaga', eyebrow: 'RESTAURANTFOODS · ADMIN', title: 'Foydalanuvchilar', sub: 'Akkauntlar, rollar va qora ro‘yxat', list: 'Foydalanuvchilar ro‘yxati', total: 'Jami foydalanuvchilar', active: 'Faol', partners: 'Hamkorlar', all: 'Barchasi', customer: 'Mijoz', owner: 'Restoran egasi', crew: 'Kuryer / Gulchi', bans: 'Qora ro‘yxat', banned: 'Bloklanganlar', bansEmpty: 'Qora ro‘yxat bo‘sh', accounts: 'Akkauntlarni boshqarish', accSub: 'Hamkor taklif qilish · Rollarni berish' },
    ru: { back: 'Назад', eyebrow: 'RESTAURANTFOODS · ADMIN', title: 'Пользователи', sub: 'Аккаунты, роли и чёрный список', list: 'Список пользователей', total: 'Всего пользователей', active: 'Активные', partners: 'Партнёры', all: 'Все', customer: 'Клиент', owner: 'Владелец', crew: 'Курьер / Флорист', bans: 'Чёрный список', banned: 'Заблокировано', bansEmpty: 'Чёрный список пуст', accounts: 'Управление аккаунтами', accSub: 'Пригласить партнёра · Выдать роль' },
    en: { back: 'Back', eyebrow: 'RESTAURANTFOODS · ADMIN', title: 'Users', sub: 'Accounts, roles and blacklist', list: 'User list', total: 'Total users', active: 'Active', partners: 'Partners', all: 'All', customer: 'Customer', owner: 'Owner', crew: 'Courier / Florist', bans: 'Blacklist', banned: 'Blocked', bansEmpty: 'Blacklist is empty', accounts: 'Account management', accSub: 'Invite a partner · Give roles' },
  };
  const lang = () => (typeof RF_I18N !== 'undefined' ? RF_I18N.lang : document.documentElement.lang || 'uz').slice(0, 2);
  const c = (k) => (COPY[lang()] || COPY.uz)[k];
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const P = {
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    ban: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m4.5 4.5 15 15"/>',
    cog: '<circle cx="9" cy="7" r="4"/><path d="M10 15H6a4 4 0 0 0-4 4v2"/><circle cx="18" cy="15" r="3"/><path d="m21.7 16.4-.9-.3M15.2 13.9l-.9-.3M16.6 18.7l.3-.9M19.1 12.2l.3-.9M19.6 18.7l-.4-1M16.8 12.3l-.4-1M14.3 16.6l1-.4M20.7 13.8l1-.4"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  };
  const I = (n, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  const glow = (n, tone) => `<span class="adm-ico ${tone}">${I(n)}</span>`;
  const arrow = () => `<span class="adm-arrow">${I('chev', 18)}</span>`;
  const VIEWS = { list: '.mvp-users', bans: '.mvp-bans', accounts: '#accountManagement' };
  // Quick filters of the list: which roles each one shows.
  const FILTERS = { customer: ['customer'], owner: ['restaurant_owner', 'owner'], crew: ['courier', 'florist'] };
  const param = (k) => new URLSearchParams(location.hash.split('?')[1] || '').get(k) || '';
  const active = () => typeof state !== 'undefined' && state.user?.role === 'admin' && !!globalThis.SIMPLE_MVP_MODE && /^#\/users\b/.test(location.hash);
  const head = (title, icon, tone) => `<div class="adm-subhead"><a class="adm-back" href="#/users">${I('back', 20)}${h(c('back'))}</a></div><h1 class="adm-title">${glow(icon, tone)}<span>${h(title)}</span></h1>`;
  const pills = (cur) => `<div class="mvp-stats-periods adm-periods uh-pills" role="group" aria-label="${h(c('list'))}">${[['', c('all')], ['customer', c('customer')], ['owner', c('owner')], ['crew', c('crew')]].map(([f, l]) => `<button type="button" data-uf="${f}"${cur === null ? '' : ` aria-pressed="${f === cur}"`}>${h(l)}</button>`).join('')}</div>`;
  const ring = (frac) => {
    const R = 54,
      len = 2 * Math.PI * R,
      f = Math.max(0.04, Math.min(1, frac || 0));
    return `<svg class="adm-ring-svg" viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id="uhRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--rf-acc)"/><stop offset="1" style="stop-color:var(--rf-acc-hover)"/></linearGradient></defs><circle cx="64" cy="64" r="${R}" class="adm-ring-track"/><circle cx="64" cy="64" r="${R}" class="adm-ring-bar" style="stroke:url(#uhRing)" stroke-dasharray="${(len * f).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 64 64)"/></svg>`;
  };

  async function hub(box) {
    const draw = (k, bans) => {
      const v = (x) => (k ? String(x) : '…');
      box.innerHTML = `<header class="adm-head"><div><p class="adm-eyebrow">${h(c('eyebrow'))}</p><h1><span>${h(c('title'))}</span></h1><p class="adm-sub">${h(c('sub'))}</p></div></header>
<section class="adm-hero" role="link" tabindex="0" aria-label="${h(c('list'))}"><div class="adm-hero-top"><span class="adm-hero-t">${glow('users', 'violet')}<b>${h(c('list'))}</b></span>${arrow()}</div>
<div class="adm-hero-body"><div class="adm-kpi" data-k="bk"><small>${h(c('active'))}</small><strong>${v(k?.active)}</strong></div><div class="adm-ring">${ring(k && k.total ? k.active / k.total : 0)}<div class="adm-ring-in"><small>${h(c('total'))}</small><strong>${v(k ? k.total + (k.capped ? '+' : '') : '')}</strong></div></div><div class="adm-kpi" data-k="dlv"><small>${h(c('partners'))}</small><strong>${v(k?.partners)}</strong></div></div>
${pills(null)}</section>
<div class="adm-grid uh-grid">
<a class="adm-card" href="#/users?v=bans"><div class="adm-card-top">${glow('ban', 'rose')}${arrow()}</div><h2>${h(c('bans'))}</h2><p class="cab-card-sub">${bans === undefined ? '…' : bans ? `${h(c('banned'))}: <b>${bans}</b>` : h(c('bansEmpty'))}</p></a>
<a class="adm-card" href="#/users?v=accounts"><div class="adm-card-top">${glow('cog', 'violet')}${arrow()}</div><h2>${h(c('accounts'))}</h2><p class="cab-card-sub">${h(c('accSub'))}</p></a>
</div>`;
    };
    draw(null);
    box.onclick = (e) => {
      const f = e.target.closest('[data-uf]');
      if (f) return void (location.hash = '#/users?v=list' + (f.dataset.uf ? '&f=' + f.dataset.uf : ''));
      if (e.target.closest('.adm-hero')) location.hash = '#/users?v=list';
    };
    box.onkeydown = (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.adm-hero')) {
        e.preventDefault();
        location.hash = '#/users?v=list';
      }
    };
    const [acc, bans] = await Promise.all([api('/api/admin/accounts').catch(() => null), api('/api/admin/bans').catch(() => null)]);
    if (!box.isConnected) return;
    const list = (acc?.accounts || []).filter((a) => !String(a.id).startsWith('guest:'));
    draw(acc ? { total: list.length, capped: (acc.accounts || []).length >= 200, active: list.filter((a) => a.status === 'active').length, partners: list.filter((a) => ['restaurant_owner', 'owner', 'courier', 'florist'].includes(a.role)).length } : { total: '—', active: '—', partners: '—' }, bans ? (bans.bans || []).length : undefined);
  }

  // The list's quick filter: cards whose role is not in the filter are hidden (the list itself is unchanged).
  function filterList(root) {
    const roles = FILTERS[param('f')];
    root.querySelectorAll('.mvp-user[data-user]').forEach((card) => {
      const role = card.querySelector('[data-role]')?.value || (card.classList.contains('is-admin') ? 'admin' : '');
      card.classList.toggle('uh-off', !!roles && !roles.includes(role));
    });
  }

  let observer = null;
  function apply() {
    if (!active()) return;
    const root = document.querySelector('#content .mvp-users-page');
    if (!root) return;
    const v = VIEWS[param('v')] ? param('v') : '';
    const key = v + '|' + param('f');
    if (root.dataset.uh === key) return v === 'list' && filterList(root);
    root.dataset.uh = key;
    root.classList.add('uh-on');
    root.classList.toggle('uh-menu', !v);
    root.querySelectorAll(':scope > .uh-box').forEach((el) => el.remove());
    Object.entries(VIEWS).forEach(([k, sel]) => root.querySelector(`:scope > ${sel}`)?.classList.toggle('uh-off', k !== v));
    if (!v) {
      root.insertAdjacentHTML('afterbegin', '<div class="adm-root cab-hub uh-box uh-hub"></div>');
      hub(root.querySelector(':scope > .uh-hub'));
    } else {
      const title = { list: c('list'), bans: c('bans'), accounts: c('accounts') }[v];
      const icon = { list: 'users', bans: 'ban', accounts: 'cog' }[v];
      const tone = { list: 'violet', bans: 'rose', accounts: 'violet' }[v];
      root.insertAdjacentHTML('afterbegin', `<div class="adm-root cab-head uh-box">${head(title, icon, tone)}${v === 'list' ? pills(param('f')) : ''}</div>`);
      const box = root.querySelector(':scope > .uh-box');
      box.onclick = (e) => {
        const f = e.target.closest('[data-uf]');
        if (f) location.hash = '#/users?v=list' + (f.dataset.uf ? '&f=' + f.dataset.uf : '');
      };
      if (v === 'list') filterList(root);
    }
    scrollTo(0, 0);
    if (!observer || observer.root !== root) {
      observer?.disconnect();
      observer = new MutationObserver(() => {
        if (!root.isConnected) return observer.disconnect();
        if (param('v') === 'list') filterList(root);
      });
      observer.root = root;
      observer.observe(root.querySelector('.mvp-users [data-users]') || root, { childList: true });
    }
  }
  const start = () => {
    const content = document.getElementById('content');
    if (!content) return;
    new MutationObserver(() => {
      const root = content.querySelector('.mvp-users-page');
      if (root && !root.dataset.uh) apply();
    }).observe(content, { childList: true });
    window.addEventListener('hashchange', () => setTimeout(apply, 0));
    apply();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.RFUsersHub = { apply };
})();
