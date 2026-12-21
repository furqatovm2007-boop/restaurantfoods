/*
 * 2D hall plan — a premium architectural top view (dark emerald & gold) for every restaurant without a
 * 3D hall, the owner's drag & drop constructor, and the 3D hall offer / switch.
 *
 *  RFHallPlan.render(host, opts)   guest view: real-looking tables (duo with armchairs and a candle, round
 *                                  and rectangular tables with chairs, VIP U-sofa booths), the hall's own
 *                                  ambience (entrance, stage, bar, plants, windows — only what the owner
 *                                  placed), zone filters, pinch / wheel / +− zoom and drag to pan, neon
 *                                  states (free, selected, held 5 min, busy until …) and a glass preview
 *                                  card with the table's photo, capacity, amenities and "Shu stolni tanlash".
 *  RFHallPlan.editor(host, opts)   the owner places tables and ambience by dragging, sets seats, shape,
 *                                  zone and amenities, and saves everything in one request.
 *  RFHallPlan.hall3dPanel(host, r, user)  owner: the 3D hall offer (packages + request); admin: the switch
 *                                  "3D Zal Yoqilgan / 2D Standart Sxema" and the model / configuration.
 *  RFHallPlan.upsell(host, restaurants)   the same offer on the pricing page.
 *  RFHallPlan.leads(host)          admin: 3D hall requests.
 * Coordinates are percents of the hall (x, y as stored on the tables), drawn in a 1000-unit wide SVG.
 */
(function () {
  'use strict';
  const tr = (s) => (typeof t === 'function' ? t(s) : s);
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const call = (...a) => (typeof api === 'function' ? api(...a) : Promise.reject(new Error('API')));
  const toast = (m) => (typeof notify === 'function' ? notify(m) : console.log(m));
  const sum = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m';
  const W = 1000;
  const ZONES = [
    ['all', '', 'Barcha stollar'],
    ['main', '', 'Asosiy zal'],
    ['terrace', '', 'Terassa'],
    ['vip', '', 'VIP Kabinalar'],
    ['window', '', 'Deraza oldi'],
  ];
  const ZONE_NAME = { main: 'Asosiy zal', terrace: 'Terassa', vip: 'VIP kabina', window: 'Deraza oldi' };
  const TAGS = { window: 'Deraza oldi', sofa: 'Yumshoq divan', charger: 'Quvvatlagich bor', quiet: 'Tinch burchak' };
  // Landmarks the owner placed (the 2D hall editor's "+ Orientir"): drawn as shapes with a plain text label.
  const SCENE = { entrance: ['', 'Asosiy kirish'], door: ['', 'Eshik'], stage: ['', 'Jonli musiqa / Sahna'], music: ['', 'Musiqa / DJ'], bar: ['', 'Bar'], kitchen: ['', 'Oshxona'], wc: ['', 'Hojatxona'], cashier: ['', 'Kassa'], kids: ['', 'Bolalar burchagi'], stairs: ['', 'Zinapoya'], column: ['', ''], wall: ['', ''], plant: ['', 'O‘simlik'], window: ['', 'Deraza tomon'], vip: ['', 'VIP hudud'] };
  const KIND_NAME = { '': 'Avtomatik (sig‘imga qarab)', round: 'Yumaloq', rect: 'To‘rtburchak', square: 'Kvadrat', booth: 'Kabina', vip: 'VIP Divan' };

  const heightOf = (d) => {
    const w = Number(d.width) || 0,
      l = Number(d.length) || 0;
    // The hall's real proportions (a 30 × 10 m hall is three times as wide as long); pinch / wheel zoom for detail.
    return w && l ? Math.round(Math.max(200, Math.min(5000, (W * l) / w))) : 640;
  };
  // Tables and landmarks to scale: ~75 drawing units per metre is the size they were drawn at.
  const scaleOf = (d) => {
    const w = Number(d.width) || 0;
    return w > 0 ? Math.max(0.55, Math.min(1.6, W / w / 75)) : 1;
  };
  const rotOf = (v) => (((Math.round(Number(v) / 45) * 45) % 360) + 360) % 360 || 0;
  const metaOf = (d, tb) => (d.meta || {})[String(tb.number)] || { zone: 'main', kind: '', tags: [] };
  const kindOf = (tb, m) => (m.kind === 'vip' || m.zone === 'vip' ? 'vip' : m.kind ? m.kind : (Number(tb.seats) || 2) <= 2 ? 'duo' : tb.shape === 'round' ? 'round' : 'rect');
  const inZone = (m, zone) => zone === 'all' || m.zone === zone || (zone === 'window' && (m.tags || []).includes('window'));
  const capacity = (n) => (n <= 2 ? '1–2' : Math.max(1, n - 2) + '–' + n);

  // ---------- drawing ----------
  const defs = `<defs>
    <pattern id="hpFloor" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" fill="#141416"/><path d="M0 22h44M22 0v44" stroke="rgba(255,255,255,.04)" stroke-width="1"/><path d="M0 0l44 44" stroke="rgba(255,255,255,.03)" stroke-width="1"/></pattern>
    <linearGradient id="hpWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b3a22"/><stop offset=".5" stop-color="#7a5232"/><stop offset="1" stop-color="#4a2f1b"/></linearGradient>
    <radialGradient id="hpMarble" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#3a3a3f"/><stop offset=".6" stop-color="#1f1f23"/><stop offset="1" stop-color="#141416"/></radialGradient>
    <linearGradient id="hpVelvet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a2f"/><stop offset="1" stop-color="#1c1c1f"/></linearGradient>
    <linearGradient id="hpGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="rgba(198,244,50,.10)"/><stop offset=".5" stop-color="rgba(198,244,50,.55)"/><stop offset="1" stop-color="rgba(198,244,50,.10)"/></linearGradient>
    <radialGradient id="hpCandle"><stop offset="0" stop-color="rgba(250,204,21,.9)"/><stop offset="1" stop-color="rgba(250,204,21,0)"/></radialGradient>
  </defs>`;
  const chair = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-11" y="-6" width="22" height="14" rx="5" class="hp-seat"/><path d="M-11 -5 Q0 -15 11 -5" class="hp-back"/></g>`;
  function drawTable(kind, seats) {
    const n = Math.max(1, Math.min(30, Number(seats) || 2));
    if (kind === 'duo')
      return {
        r: 50,
        svg: `<path d="M-30 -20 a20 20 0 0 0 0 40 h8 v-40z" class="hp-arm"/><path d="M30 -20 a20 20 0 0 1 0 40 h-8 v-40z" class="hp-arm"/><rect x="-21" y="-21" width="42" height="42" rx="10" class="hp-top hp-wood"/><circle cx="-9" cy="6" r="6" class="hp-plate"/><circle cx="9" cy="6" r="6" class="hp-plate"/><circle cx="0" cy="-8" r="11" fill="url(#hpCandle)"/><circle cx="0" cy="-8" r="3" class="hp-candle"/>`,
      };
    if (kind === 'round') {
      const R = Math.max(28, Math.min(58, 18 + n * 5));
      let out = '';
      for (let i = 0; i < n; i++) {
        const a = (360 * i) / n;
        out += `<g transform="rotate(${a})">${chair(0, -(R + 13), 0)}</g>`;
      }
      return { r: R + 26, svg: out + `<circle r="${R}" class="hp-top hp-marble"/><circle r="${R - 7}" class="hp-inlay"/>` };
    }
    if (kind === 'vip') {
      const w = 130 + n * 8,
        d = 100,
        hw = w / 2,
        hd = d / 2;
      return {
        r: Math.max(hw, hd) + 24,
        svg: `<rect x="${-hw - 14}" y="${-hd - 14}" width="${w + 28}" height="${d + 28}" rx="16" class="hp-vip-frame"/><path d="M${-hw} ${-hd} h${w} v${d} h-20 v${-(d - 20)} h${-(w - 40)} v${d - 20} h-20z" class="hp-sofa"/><rect x="${-hw * 0.5}" y="${-hd * 0.35}" width="${w * 0.5}" height="${d * 0.55}" rx="10" class="hp-top hp-marble"/><text y="${-hd - 22}" class="hp-vip-label" text-anchor="middle">VIP</text>`,
      };
    }
    if (kind === 'square') {
      // Square: chairs on all four sides.
      const per = Math.max(1, Math.ceil(n / 4)),
        side = Math.max(56, per * 32 + 14),
        hs = side / 2;
      let out = '',
        left = n;
      [[0, -1, 0], [1, 0, 90], [0, 1, 180], [-1, 0, -90]].forEach(([dx, dy, r]) => {
        const k = Math.min(per, left);
        left -= k;
        for (let i = 0; i < k; i++) {
          const off = -hs + ((i + 0.5) * side) / k;
          out += chair(dx ? dx * (hs + 13) : off, dy ? dy * (hs + 13) : off, r);
        }
      });
      return { r: hs + 30, svg: out + `<rect x="${-hs}" y="${-hs}" width="${side}" height="${side}" rx="8" class="hp-top hp-wood"/>` };
    }
    if (kind === 'booth') {
      // Booth: a sofa on each long side, the table between them.
      const w = Math.max(70, Math.ceil(n / 2) * 30 + 16),
        hw = w / 2;
      return {
        r: Math.max(hw, 56) + 18,
        svg: `<rect x="${-hw - 4}" y="-58" width="${w + 8}" height="24" rx="10" class="hp-sofa"/><rect x="${-hw - 4}" y="34" width="${w + 8}" height="24" rx="10" class="hp-sofa"/><rect x="${-hw}" y="-26" width="${w}" height="52" rx="8" class="hp-top hp-wood"/>`,
      };
    }
    // Rectangular: chairs along both long sides, one at each end from 6 seats.
    const ends = n >= 6 ? 2 : 0,
      top = Math.ceil((n - ends) / 2),
      bottom = n - ends - top,
      w = Math.max(64, Math.max(top, bottom) * 32 + 18),
      h = 52;
    let out = '';
    for (let i = 0; i < top; i++) out += chair(-w / 2 + ((i + 0.5) * w) / top, -h / 2 - 13, 0);
    for (let i = 0; i < bottom; i++) out += chair(-w / 2 + ((i + 0.5) * w) / bottom, h / 2 + 13, 180);
    if (ends) out += chair(-w / 2 - 13, 0, -90) + chair(w / 2 + 13, 0, 90);
    return { r: Math.max(w / 2, h / 2) + 28, svg: out + `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="8" class="hp-top ${n >= 6 ? 'hp-marble' : 'hp-wood'}"/>` };
  }
  // Half extents of each landmark's drawing (SVG units, before the zone scale): with the rotation they keep the
  // landmark inside the hall on the guest map, the same footprint rule as the editor (public/hall-editor.js).
  const SCENE_HALF = { entrance: [34, 30], door: [22, 18], stage: [95, 36], music: [34, 26], bar: [115, 43], kitchen: [120, 80], wc: [60, 55], cashier: [55, 18], kids: [90, 90], stairs: [45, 80], column: [16, 16], wall: [150, 6], plant: [22, 22], window: [110, 45] };
  const sceneLabel = (s, label) => (s.type === 'entrance' ? { ru: 'Вход', en: 'Entrance' }[(typeof RF_I18N !== 'undefined' && RF_I18N.lang) || ''] || 'Kirish' : tr(label));
  function drawScene(items, H, k = 1) {
    return items
      .map((s) => {
        const r = rotOf(s.rot),
          quarter = r % 180 === 90,
          [icon, label] = SCENE[s.type] || ['•', ''];
        let x = (s.x / 100) * W,
          y = (s.y / 100) * H;
        // Clamp by the rotated footprint (a quarter turn swaps width and height), so nothing crosses the wall.
        const half = s.type === 'vip' ? [W * 0.18, H * 0.14] : (SCENE_HALF[s.type] || [20, 20]).map((v) => v * k);
        const a = (r * Math.PI) / 180,
          ex = Math.abs(half[0] * Math.cos(a)) + Math.abs(half[1] * Math.sin(a)),
          ey = Math.abs(half[0] * Math.sin(a)) + Math.abs(half[1] * Math.cos(a));
        x = Math.min(Math.max(x, 6 + ex), Math.max(W / 2, W - 6 - ex));
        y = Math.min(Math.max(y, 6 + ey), Math.max(H / 2, H - 6 - ey));
        // A vertical stage / window / bar / wall writes its label along its length.
        const along = quarter && ['stage', 'window', 'bar', 'wall', 'cashier', 'kitchen', 'stairs'].includes(s.type);
        const shape = {
          entrance: `<path d="M-34 0 h68" class="hp-wall-gap"/><path d="M-30 0 A30 30 0 0 1 0 -30 L0 0" class="hp-door"/>`,
          stage: `<rect x="-95" y="-36" width="190" height="72" rx="16" class="hp-stage"/>`,
          bar: `<rect x="-115" y="-18" width="230" height="36" rx="12" class="hp-bar"/>${[-80, -40, 0, 40, 80].map((sx) => `<circle cx="${sx}" cy="34" r="9" class="hp-stool"/>`).join('')}`,
          plant: `<circle r="20" class="hp-pot"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="7" ry="15" transform="rotate(${a}) translate(0 -12)" class="hp-leaf"/>`).join('')}`,
          window: `<rect x="-110" y="-5" width="220" height="10" rx="5" fill="url(#hpGlass)" class="hp-window"/><rect x="-110" y="5" width="220" height="40" fill="url(#hpGlass)" opacity=".12"/>`,
          vip: `<rect x="${-W * 0.18}" y="${-H * 0.14}" width="${W * 0.36}" height="${H * 0.28}" rx="18" class="hp-vipzone"/>`,
          door: `<path d="M-22 0 h44" class="hp-wall-gap"/><path d="M-18 0 A18 18 0 0 1 0 -18 L0 0" class="hp-door"/>`,
          music: `<rect x="-34" y="-26" width="68" height="52" rx="10" class="hp-stage"/><circle r="12" class="hp-pot"/>`,
          kitchen: `<rect x="-120" y="-80" width="240" height="160" rx="14" class="hp-room"/>`,
          wc: `<rect x="-60" y="-55" width="120" height="110" rx="12" class="hp-room"/>`,
          cashier: `<rect x="-55" y="-18" width="110" height="36" rx="10" class="hp-bar"/>`,
          kids: `<rect x="-90" y="-90" width="180" height="180" rx="24" class="hp-vipzone"/>`,
          stairs: `<rect x="-45" y="-80" width="90" height="160" rx="8" class="hp-room"/>${[-60, -36, -12, 12, 36, 60].map((sy) => `<path d="M-45 ${sy} h90" class="hp-step"/>`).join('')}`,
          column: `<circle r="16" class="hp-column"/>`,
          wall: `<rect x="-150" y="-6" width="300" height="12" rx="4" class="hp-column"/>`,
        }[s.type];
        const text = `<text y="${along ? 4 : quarter && s.type !== 'vip' ? 4 : s.type === 'window' ? -14 : s.type === 'bar' ? -26 : s.type === 'plant' ? 38 : s.type === 'vip' ? -H * 0.14 + 22 : 4}" text-anchor="middle" class="hp-scene-label">${E(sceneLabel(s, label))}</text>`;
        return `<g class="hp-scene" data-sid="${E(s.id)}" transform="translate(${x} ${y}) scale(${s.type === 'vip' ? 1 : k})"><g transform="rotate(${r})">${shape || ''}</g>${along ? `<g transform="rotate(${r === 270 ? 90 : -90})">${text}</g>` : text}</g>`;
      })
      .join('');
  }
  function drawTables(d, tables, H, o) {
    return tables
      .map((tb) => {
        const m = metaOf(d, tb),
          kind = kindOf(tb, m),
          shape = drawTable(kind, tb.seats),
          st = m.walkin ? { state: 'walkin' } : o.statusOf ? o.statusOf(tb) : { state: 'free' },
          selected = o.selectedId === tb.id,
          dim = !inZone(m, o.zone || 'all'),
          x = (Number(tb.x) / 100) * W,
          y = (Number(tb.y) / 100) * H;
        const cls = ['hp-t', 'hp-' + (selected ? 'selected' : st.state), dim ? 'hp-dim' : '', tb.active === 0 || tb.active === false ? 'hp-off' : ''].join(' ');
        const badge = selected
          ? `<g class="hp-badge hp-badge-gold" transform="translate(0 ${-shape.r - 6})"><rect x="-46" y="-14" width="92" height="24" rx="12"/><text y="3" text-anchor="middle">✓ ${E(tr('Tanlandi'))}</text></g>`
          : st.state === 'held'
            ? `<g class="hp-badge hp-badge-amber" transform="translate(0 ${-shape.r - 6})"><rect x="-70" y="-14" width="140" height="24" rx="12"/><text y="3" text-anchor="middle">${E(tr('Band qilinmoqda'))}</text></g>`
            : st.state === 'busy'
              ? `<g class="hp-badge hp-badge-red" transform="translate(0 ${shape.r - 4})"><rect x="-62" y="-12" width="124" height="22" rx="11"/><text y="4" text-anchor="middle">${E(st.until || tr('Band'))}</text></g>`
              : st.state === 'walkin'
                ? `<g class="hp-badge hp-badge-amber" transform="translate(0 ${shape.r - 4})"><rect x="-62" y="-12" width="124" height="22" rx="11"/><text y="4" text-anchor="middle">${E(tr('Faqat jonli'))}</text></g>`
                : '';
        const label = `${tb.number}-stol, ${tb.seats} kishilik, ${tr(ZONE_NAME[m.zone] || 'Asosiy zal')}, ${st.state === 'busy' ? tr('band') + ' ' + (st.until || '') : st.state === 'walkin' ? tr('faqat jonli mehmonlar uchun') : st.state === 'held' ? tr('band qilinmoqda') : tr('bo‘sh')}`;
        return `<g class="${cls}" data-tid="${E(tb.id)}" transform="translate(${x} ${y}) scale(${o.k || 1})" tabindex="${dim ? -1 : 0}" role="button" aria-label="${E(label)}" aria-pressed="${selected}"><g class="hp-body">${selected ? `<circle r="${shape.r}" class="hp-ring"/>` : ''}<circle r="${shape.r - 8}" class="hp-halo"/>${rotOf(m.rot) && kind !== 'round' ? `<g transform="rotate(${rotOf(m.rot)})">${shape.svg}</g>` : shape.svg}<g class="hp-num"><circle r="15"/><text y="5" text-anchor="middle">${E(tb.number)}</text></g><text y="${kind === 'vip' ? 34 : 30}" text-anchor="middle" class="hp-cap">${E(tb.seats)} ${E(tr('kishi'))}</text></g>${badge}${o.onPano && tb.view_url ? `<g class="hp-360" transform="translate(${Math.round(shape.r * 0.72)} ${-Math.round(shape.r * 0.72)})" aria-hidden="true"><rect x="-21" y="-11" width="42" height="22" rx="11"/><text y="4" text-anchor="middle">360°</text></g>` : ''}</g>`;
      })
      .join('');
  }
  const floorRect = (H) => `<rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="22" fill="url(#hpFloor)" class="hp-floor"/><rect x="18" y="18" width="${W - 36}" height="${H - 36}" rx="16" class="hp-inner-wall"/>`;

  // ---------- zoom & pan (viewBox), shared by the guest view and the editor ----------
  function zoomable(svg, H, isDragging) {
    // A very wide hall (30 × 10 m) is not squeezed into a thin strip: the view keeps at least 0.55 height to width
    // and opens on its left part; one finger pans along the hall, pinch / wheel zooms.
    const A = Math.max(H / W, 0.55),
      Wmax = Math.min(W, H / A);
    let v = { x: 0, y: 0, w: Wmax, h: Wmax * A };
    const whole = () => v.w >= W && v.h >= H - 0.5;
    const apply = () => svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    const clamp = () => {
      v.w = Math.max(W / 4, Math.min(Wmax, v.w));
      v.h = v.w * A;
      v.x = Math.max(0, Math.min(W - v.w, v.x));
      v.y = Math.max(0, Math.min(H - v.h, v.y));
    };
    const zoom = (k, cx = v.x + v.w / 2, cy = v.y + v.h / 2) => {
      const w = v.w / k;
      v = { x: cx - ((cx - v.x) * w) / v.w, y: cy - ((cy - v.y) * w) / v.w, w, h: w * A };
      clamp();
      apply();
    };
    const toSvg = (e) => {
      const r = svg.getBoundingClientRect();
      return { x: v.x + ((e.clientX - r.left) / r.width) * v.w, y: v.y + ((e.clientY - r.top) / r.height) * v.h };
    };
    const pts = new Map();
    let start = null,
      moved = false,
      pinch = 0;
    svg.addEventListener('pointerdown', (e) => {
      if (isDragging?.()) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        start = { x: e.clientX, y: e.clientY, v: { ...v } };
        moved = false;
      }
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    svg.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || isDragging?.()) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()],
          dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) zoom(dist / pinch, ...Object.values(toSvg({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 })));
        pinch = dist;
        moved = true;
        return;
      }
      if (!start || whole()) return;
      const r = svg.getBoundingClientRect(),
        dx = e.clientX - start.x,
        dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      v = { ...v, x: start.v.x - (dx / r.width) * v.w, y: start.v.y - (dy / r.height) * v.h };
      clamp();
      apply();
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = 0;
      if (!pts.size) start = null;
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener(
      'wheel',
      (e) => {
        if (!e.ctrlKey && !e.metaKey && whole() && e.deltaY > 0) return;
        e.preventDefault();
        const p = toSvg(e);
        zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
      },
      { passive: false },
    );
    // A drag that panned the plan is not a tap on a table.
    svg.addEventListener('click', (e) => {
      if (moved) {
        e.stopPropagation();
        e.preventDefault();
        moved = false;
      }
    }, true);
    apply();
    return { zoom, fit: () => ((v = { x: 0, y: 0, w: Wmax, h: Wmax * A }), apply()), toSvg, get view() { return v; }, restore(prev) { if (prev) { v = { ...prev }; clamp(); apply(); } } };
  }

  // ---------- full screen ----------
  let fullHost = null;
  const lock = (on) => document.documentElement.classList.toggle('hp-lock', !!on);
  /** Leaves the full-screen plan (✕, Escape, Telegram's back button). True when it was open. */
  function exitFull() {
    if (!fullHost) return false;
    const { host, o } = fullHost;
    fullHost = null;
    lock(false);
    if (host.isConnected && host._hp) {
      host._hp.full = false;
      host._hp.view = null;
      render(host, o);
    }
    return true;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && fullHost && !e.defaultPrevented) {
      e.preventDefault();
      exitFull();
    }
  });

  // ---------- guest view ----------
  function render(host, o) {
    const d = o.d,
      H = heightOf(d),
      keep = host._hp || (host._hp = { zone: 'all', view: null, preview: null });
    const tables = o.tables;
    const zonesHere = new Set(tables.map((tb) => metaOf(d, tb).zone));
    const anyWindow = tables.some((tb) => (metaOf(d, tb).tags || []).includes('window'));
    const chips = ZONES.filter(([z]) => z === 'all' || zonesHere.has(z) || (z === 'window' && anyWindow));
    if (!chips.some(([z]) => z === keep.zone)) keep.zone = 'all';
    const scene = (d.scene || []).filter((s) => s.floor === o.floor);
    lock(keep.full);
    const fullbar = keep.full ? `<div class="hp2d-fullbar">${o.logo ? `<img src="${E(o.logo)}" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async">` : '<span aria-hidden="true"></span>'}<b>${E(o.title || tr('Restoran'))} — ${E(tr('Zal xaritasi'))}</b><button type="button" class="hp2d-exit" data-full>✕ ${E(tr('Kichraytirish'))}</button></div>` : '';
    host.innerHTML = `<div class="hp2d${keep.full ? ' hp-full' : ''}" ${keep.full ? `role="dialog" aria-modal="true" aria-label="${E((o.title || '') + ' — ' + tr('Zal xaritasi'))}"` : ''}>${fullbar}${chips.length > 1 ? `<div class="hp2d-filters" role="group" aria-label="${E(tr('Zonalar'))}">${chips.map(([z, i, n]) => `<button type="button" data-zone="${z}" aria-pressed="${keep.zone === z}">${i} ${E(tr(n))}</button>`).join('')}</div>` : ''}
      <div class="hp2d-stage">${keep.full ? '' : `<button type="button" class="hp2d-fullbtn" data-full>⛶ ${E(tr('To‘liq ekran'))}</button>`}<div class="hp2d-tools"><button type="button" data-zoom="in" aria-label="${E(tr('Yaqinlashtirish'))}">+</button><button type="button" data-zoom="out" aria-label="${E(tr('Uzoqlashtirish'))}">−</button><button type="button" data-zoom="fit" aria-label="${E(tr('Butun zal'))}">⤢</button></div>
      <svg class="hp2d-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="${E(o.floor + '-' + tr('qavat zal sxemasi'))}">${defs}${floorRect(H)}${drawScene(scene, H, scaleOf(d))}${drawTables(d, tables, H, { k: scaleOf(d), ...o, zone: keep.zone })}</svg>
      <p class="hp2d-legend"><span class="lg free"></span>${E(tr('Bo‘sh'))}<span class="lg selected"></span>${E(tr('Tanlangan'))}<span class="lg held"></span>${E(tr('Band qilinmoqda'))}<span class="lg busy"></span>${E(tr('Band'))}</p></div>
      <div class="hp2d-preview" data-preview hidden></div></div>`;
    const svg = host.querySelector('svg'),
      z = zoomable(svg, H);
    z.restore(keep.view);
    const remember = () => (keep.view = { ...z.view });
    // Full screen: the plan covers the whole screen (fixed, above everything) with the restaurant's name,
    // zones, zoom and ✕; a chosen table's card opens at the bottom without leaving it.
    host.querySelectorAll('[data-full]').forEach(
      (b) =>
        (b.onclick = () => {
          keep.full = !keep.full;
          keep.view = null;
          render(host, o);
        }),
    );
    if (keep.full) {
      fullHost = { host, o };
      host.querySelector('.hp2d-exit')?.focus({ preventScroll: true });
    } else if (fullHost?.host === host) fullHost = null;
    host.querySelectorAll('[data-zoom]').forEach((b) => (b.onclick = () => (b.dataset.zoom === 'fit' ? z.fit() : z.zoom(b.dataset.zoom === 'in' ? 1.4 : 1 / 1.4), remember())));
    svg.addEventListener('pointerup', remember);
    svg.addEventListener('wheel', remember);
    host.querySelectorAll('[data-zone]').forEach(
      (b) =>
        (b.onclick = () => {
          keep.zone = b.dataset.zone;
          remember();
          render(host, o);
        }),
    );
    const open = (g) => {
      const tb = tables.find((x) => x.id === g.dataset.tid);
      if (!tb || g.classList.contains('hp-dim')) return;
      window.RFTelegram?.haptic?.('light');
      keep.preview = tb.id;
      preview(host.querySelector('[data-preview]'), d, tb, o);
    };
    svg.addEventListener('click', (e) => {
      const g = e.target.closest?.('[data-tid]');
      if (g) open(g);
    });
    svg.addEventListener('keydown', (e) => {
      const g = e.target.closest?.('[data-tid]');
      if (g && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        open(g);
      }
    });
    if (keep.preview && tables.some((x) => x.id === keep.preview)) preview(host.querySelector('[data-preview]'), d, tables.find((x) => x.id === keep.preview), o, true);
  }
  function preview(box, d, tb, o, quiet) {
    const m = metaOf(d, tb),
      st = m.walkin ? { state: 'walkin' } : o.statusOf ? o.statusOf(tb) : { state: 'free' },
      zone = ZONES.find(([z]) => z === m.zone) || ZONES[1];
    const status = st.state === 'walkin' ? `<p class="hp2d-status held">${E(tr('Bu stol faqat restoranga kelgan (walk-in) mehmonlar uchun. Onlayn bron qilinmaydi.'))}</p>` : st.state === 'busy' ? `<p class="hp2d-status busy">${E(tr('Tanlangan vaqtda band'))}${st.until ? ': ' + E(st.until) : ''}</p>` : st.state === 'held' ? `<p class="hp2d-status held">${E(tr('Boshqa mijoz 5 daqiqaga ushlab turibdi'))}</p>` : `<p class="hp2d-status free">● ${E(tr('Tanlangan vaqtda bo‘sh'))}${st.later ? ' · ' + E(tr('boshqa vaqtda bron')) + ': ' + E(st.later) : ''}</p>`;
    const blocked = st.state === 'busy' || st.state === 'held' || st.state === 'walkin';
    box.hidden = false;
    box.innerHTML = `<article class="hp2d-card"><div class="hp2d-photo">${tb.image_url ? `<img src="${E(tb.image_url)}" alt="${E(tb.number + '-stol')}" loading="lazy" referrerpolicy="no-referrer">` : `<span>${E(tr('Stol rasmi hali qo‘shilmagan'))}</span>`}</div><div class="hp2d-card-body"><button type="button" class="hp2d-x" data-close aria-label="${E(tr('Yopish'))}">✕</button><h4>${E(tr('Stol'))} #${E(tb.number)} • ${capacity(Number(tb.seats) || 2)} ${E(tr('kishilik'))}</h4><p class="hp2d-zone">${zone[1]} ${E(tr(ZONE_NAME[m.zone] || 'Asosiy zal'))} · ${E(tb.floor)}-${E(tr('qavat'))}</p>${(m.tags || []).length ? `<div class="hp2d-tags">${m.tags.map((x) => `<span>${E(tr(TAGS[x]))}</span>`).join('')}</div>` : ''}${status}${tb.atmosphere ? `<p class="hp2d-note">${E(tb.atmosphere)}</p>` : ''}${o.onPano && tb.view_url ? `<button type="button" class="hp2d-360 p360-open" data-pano><span class="t360">360°</span> ${E(tr('360° ko‘rish'))}</button>` : ''}<button type="button" class="hp2d-choose" data-choose ${blocked ? 'disabled' : ''}>${E(tr(o.full || box.closest('.hp-full') ? 'Shu stolni bron qilish' : 'Shu stolni tanlash'))}</button></div></article>`;
    box.querySelector('[data-close]').onclick = () => {
      box.hidden = true;
      box.innerHTML = '';
      const keep = box.closest('.hp2d')?.parentElement?._hp;
      if (keep) keep.preview = null;
    };
    // 360° view of this table (public/pano360.js); its "Shu stolni band qilish" is the card's own choose button.
    box.querySelector('[data-pano]')?.addEventListener('click', () => o.onPano(tb, blocked ? null : () => box.querySelector('[data-choose]')?.click()));
    box.querySelector('[data-choose]').onclick = () => {
      const keep = box.closest('.hp2d')?.parentElement?._hp;
      if (keep?.full) {
        keep.full = false;
        lock(false);
        fullHost = null;
      }
      o.onChoose?.(tb);
    };
    // The choose button (not just the card) is brought into view, clear of the sticky wizard footer and the bottom
    // bar on phones: its scroll-margin-bottom in theme.css is the room those bars take.
    if (!quiet) (box.querySelector('[data-choose]') || box).scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }

  // ---------- owner constructor ----------
  function editor(host, o) {
    const d = o.d,
      H = heightOf(d);
    const tables = d.tables.map((tb) => ({ ...tb, ...metaOf(d, tb) }));
    let scene = (d.scene || []).map((s) => ({ ...s })),
      floor = 1,
      sel = null,
      dragging = null,
      dirty = false,
      busy = false,
      full = false,
      z = null,
      view = null;
    const meta = () => Object.fromEntries(tables.map((tb) => [String(tb.number), { zone: tb.zone, kind: tb.kind, tags: tb.tags || [], walkin: tb.walkin === true }]));
    const draw = () => {
      // The drawing reads kinds / zones from d.meta: keep it in step with the local edits.
      d.meta = meta();
      const list = tables.filter((tb) => tb.floor === floor),
        items = scene.filter((s) => s.floor === floor);
      const st = tables.find((x) => sel?.t === 'table' && x.id === sel.id),
        si = scene.find((x) => sel?.t === 'item' && x.id === sel.id);
      lock(full);
      host.innerHTML = `<div class="hp-editor${full ? ' hp-full' : ''}"><div class="hp-ed-head"><button type="button" class="quiet" data-back>← ${E(tr('Orqaga'))}</button><h2>${E(tr('2D Zal konstruktori'))}</h2><button type="button" class="quiet" data-ed-full>${full ? '✕ ' + E(tr('Kichraytirish')) : '⛶ ' + E(tr('To‘liq ekran'))}</button><button type="button" class="primary" data-save ${busy ? 'disabled' : ''}>${busy ? E(tr('Saqlanmoqda…')) : '' + E(tr('Saqlash'))}${dirty ? ' •' : ''}</button></div>
        <p class="muted">${E(tr('Stollarni va zal elementlarini barmoq yoki sichqoncha bilan suring. Stolni bosib shakli, sig‘imi, zonasi va qulayliklarini belgilang.'))}</p>
        ${d.floors > 1 ? `<div class="floor-tabs">${Array.from({ length: d.floors }, (_, i) => `<button type="button" data-ed-floor="${i + 1}" aria-pressed="${floor === i + 1}">${i + 1}-${E(tr('qavat'))}</button>`).join('')}</div>` : ''}
        <div class="hp-palette">${Object.entries(SCENE).map(([k, [i, n]]) => `<button type="button" data-add="${k}">${i} ${E(tr(n))}</button>`).join('')}</div>
        <div class="hp-ed-grid"><div class="hp2d-stage"><div class="hp2d-tools"><button type="button" data-zoom="in">+</button><button type="button" data-zoom="out">−</button><button type="button" data-zoom="fit">⤢</button></div><svg class="hp2d-svg hp-edit" viewBox="0 0 ${W} ${H}">${defs}${floorRect(H)}${drawScene(items, H)}${drawTables(d, list.map((tb) => ({ ...tb })), H, { selectedId: st?.id, statusOf: () => ({ state: 'free' }) }).replace(/data-tid/g, 'data-edit-tid data-tid')}</svg></div>
        <div class="hp-ed-side">${st ? tableForm(st) : si ? `<h3>${SCENE[si.type][0]} ${E(tr(SCENE[si.type][1]))}</h3><p class="muted">${E(tr('Rejada surib joylashtiring.'))}</p><button type="button" class="quiet danger" data-del-item>${E(tr('Olib tashlash'))}</button>` : `<p class="muted">${E(tr('Stol yoki elementni tanlang.'))}</p><p class="muted">${list.length} ${E(tr('ta stol'))} · ${items.length} ${E(tr('ta element'))}</p>${walkinSummary()}`}</div></div></div>`;
      const svg = host.querySelector('svg');
      z = zoomable(svg, H, () => !!dragging);
      z.restore(view);
      host.querySelectorAll('[data-zoom]').forEach((b) => (b.onclick = () => (b.dataset.zoom === 'fit' ? z.fit() : z.zoom(b.dataset.zoom === 'in' ? 1.4 : 1 / 1.4), (view = { ...z.view }))));
      host.querySelector('[data-back]').onclick = () => {
        if (dirty && !confirm(tr('Saqlanmagan o‘zgarishlar bekor qilinadi. Davom etasizmi?'))) return;
        lock(false);
        o.onBack?.();
      };
      host.querySelector('[data-save]').onclick = save;
      host.querySelector('[data-ed-full]').onclick = () => {
        full = !full;
        view = null;
        draw();
      };
      host.querySelectorAll('[data-ed-floor]').forEach((b) => (b.onclick = () => ((floor = Number(b.dataset.edFloor)), (sel = null), draw())));
      host.querySelectorAll('[data-add]').forEach(
        (b) =>
          (b.onclick = () => {
            if (scene.length >= 40) return toast(tr('Zal elementlari 40 tadan oshmasin.'));
            const id = 's' + Date.now().toString(36);
            scene.push({ id, type: b.dataset.add, floor, x: 50, y: b.dataset.add === 'entrance' ? 95 : b.dataset.add === 'window' ? 5 : 50 });
            sel = { t: 'item', id };
            dirty = true;
            draw();
          }),
      );
      host.querySelector('[data-del-item]')?.addEventListener('click', () => {
        scene = scene.filter((s) => s.id !== sel.id);
        sel = null;
        dirty = true;
        draw();
      });
      if (st) bindForm(st);
      // Drag & drop: tables and ambience items follow the finger; a short tap selects.
      svg.addEventListener('pointerdown', (e) => {
        const g = e.target.closest?.('[data-tid],[data-sid]');
        if (!g) return;
        e.preventDefault();
        const obj = g.dataset.tid ? tables.find((x) => x.id === g.dataset.tid) : scene.find((x) => x.id === g.dataset.sid);
        if (!obj) return;
        dragging = { g, obj, start: z.toSvg(e), x: obj.x, y: obj.y, moved: false, kind: g.dataset.tid ? 'table' : 'item' };
        svg.setPointerCapture?.(e.pointerId);
      });
      svg.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const p = z.toSvg(e),
          dx = ((p.x - dragging.start.x) / W) * 100,
          dy = ((p.y - dragging.start.y) / H) * 100;
        if (Math.abs(dx) + Math.abs(dy) > 0.6) dragging.moved = true;
        if (!dragging.moved) return;
        const lo = dragging.kind === 'table' ? 4 : 2,
          hi = dragging.kind === 'table' ? 96 : 98;
        dragging.obj.x = Math.round(Math.max(lo, Math.min(hi, dragging.x + dx)));
        dragging.obj.y = Math.round(Math.max(lo, Math.min(hi, dragging.y + dy)));
        dragging.g.setAttribute('transform', `translate(${(dragging.obj.x / 100) * W} ${(dragging.obj.y / 100) * H})`);
      });
      const end = () => {
        if (!dragging) return;
        const { obj, moved, kind } = dragging;
        dragging = null;
        view = { ...z.view };
        if (moved) dirty = true;
        sel = { t: kind, id: obj.id };
        draw();
      };
      svg.addEventListener('pointerup', end);
      svg.addEventListener('pointercancel', end);
    };
    /** The 70/30 rule: about 30% of the tables kept for guests who walk in. */
    const walkinSummary = () => {
      const n = tables.filter((tb) => tb.walkin).length,
        pct = tables.length ? Math.round((n / tables.length) * 100) : 0;
      return `<p class="hp-ed-ratio">${E(tr('Walk-in'))}: <b>${n} / ${tables.length}</b> ${E(tr('stol'))} (${pct}%) · ${E(tr('tavsiya ≈30%'))}</p>`;
    };
    const tableForm = (tb) => `<form class="form hp-ed-form" data-ed-form><h3>${E(tb.number)}-${E(tr('stol'))}</h3><label>${E(tr('SIG‘IMI (KISHI)'))}<input name="seats" type="number" min="1" max="30" value="${E(tb.seats)}"></label><label>${E(tr('STOL SHAKLI'))}<select name="kind">${Object.entries(KIND_NAME).map(([k, n]) => `<option value="${k}" ${tb.kind === k ? 'selected' : ''}>${E(tr(n))}</option>`).join('')}</select></label><label>${E(tr('JOYLASHUV'))}<select name="zone">${Object.entries(ZONE_NAME).map(([k, n]) => `<option value="${k}" ${tb.zone === k ? 'selected' : ''}>${E(tr(n))}</option>`).join('')}</select></label><fieldset class="hp-ed-tags"><legend>${E(tr('Qulayliklar'))}</legend>${Object.entries(TAGS).map(([k, n]) => `<label class="check"><input type="checkbox" name="tag" value="${k}" ${(tb.tags || []).includes(k) ? 'checked' : ''}> ${E(tr(n))}</label>`).join('')}</fieldset><label class="check hp-ed-walkin"><input type="checkbox" name="walkin" ${tb.walkin ? 'checked' : ''}> ${E(tr('Faqat jonli mehmonlar (Walk-in) uchun'))}</label><p class="muted">${E(tr('Bunday stol xaritada ko‘rinadi, lekin onlayn bron qilinmaydi — uni faqat hostess yoki ofitsiant restoranga kelgan mehmonga ochadi.'))}</p>${walkinSummary()}<p class="muted">${E(tr('Rasm va tavsifni “Rasm va tavsif” bo‘limida qo‘shasiz.'))}</p></form>`;
    const bindForm = (tb) => {
      const f = host.querySelector('[data-ed-form]');
      f.onchange = () => {
        tb.seats = Math.max(1, Math.min(30, Number(f.elements.seats.value) || tb.seats));
        tb.kind = f.elements.kind.value;
        tb.zone = f.elements.zone.value;
        tb.tags = [...f.querySelectorAll('[name=tag]:checked')].map((c) => c.value);
        tb.walkin = f.elements.walkin.checked;
        dirty = true;
        draw();
      };
      f.onsubmit = (e) => e.preventDefault();
    };
    const save = async () => {
      if (busy) return;
      busy = true;
      draw();
      try {
        await call('/api/tables', 'POST', { action: 'arrange', restaurantId: o.restaurantId, tables: tables.map((tb) => ({ id: tb.id, x: tb.x, y: tb.y, seats: Number(tb.seats), kind: tb.kind, zone: tb.zone, tags: tb.tags || [], walkin: tb.walkin === true })), scene });
        dirty = false;
        toast('' + tr('Zal xaritasi saqlandi.'));
        o.onSaved?.();
      } catch (e) {
        toast(e.message);
      } finally {
        busy = false;
        if (host.querySelector('.hp-editor')) draw();
      }
    };
    draw();
    host.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  // ---------- 3D hall & 360° table views: calculator + request (owner), switch (admin), requests (admin) ----------
  /*
   * "3D zal va 360° ko‘rinish" (server: app/hall-layout.ts, /api/hall3d):
   *   360° paket — up to 10 tables $100, up to 20 $200, up to 30 $300, +$10 for every table above 30;
   *   3D zal — $10 per m² (100 m² = $1 000).
   * The owner picks a service, types the tables / m², sees the exact USD estimate at once and sends
   * "Ariza yuborish" (restaurant, owner phone, service, quantity and price → admin panel + admin Telegram).
   * RFHallPlan.pricing(host) shows the same calculator without the request (public partner page).
   */
  const USD_PER_M2 = 10;
  const PANO = [
    [10, 100],
    [20, 200],
    [30, 300],
  ];
  const PANO_EXTRA = 10;
  const panoUsd = (n) => {
    n = Math.max(1, Math.round(n));
    const t = PANO.find(([up]) => n <= up);
    return t ? t[1] : PANO[PANO.length - 1][1] + (n - PANO[PANO.length - 1][0]) * PANO_EXTRA;
  };
  const usd = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const V = {
    uz: { title: '3D zal va 360° stol ko‘rinishi', sub: 'Mijozlar zalni 3D da aylanib yoki stoldan 360° ko‘rinishni ko‘rib bron qiladi — bronlar ko‘payadi. Narxni hisoblang va ariza yuboring.', pano: '360° paket', panoSub: 'Har bir stoldan 360° panorama', hall: '3D zal ($10/m²)', hallSub: 'Interaktiv 3D zal xaritasi', tables: 'Stollar soni', area: 'Maydon, m²', tier: (n) => `${n} tagacha stol`, extra: '30 dan ortiq: +$10 / stol', free: 'O‘zingiz telefonda tushirib yuklashingiz bepul; professional suratga olish va sozlash — paket narxida.', est: 'Taxminiy narx', phone: 'Telefon (ixtiyoriy)', phonePh: 'Bo‘sh qolsa — akkauntingizdagi raqam', note: 'Izoh (ixtiyoriy)', send: 'Ariza yuborish', sent: 'Arizangiz qabul qilindi — mutaxassisimiz siz bilan bog‘lanadi.', open: 'Ochiq ariza', rest: 'Restoran', need: (a, b) => `${a}–${b} oralig‘ida kiriting`, on3d: '3D zal ulangan — mijozlar zalingizni 3D ko‘rinishda ko‘rmoqda.', partner: 'Hamkor bo‘lgach, ariza Restoranim → “3D zal va 360°” bo‘limidan yuboriladi.', leads: '3D / 360° arizalar', none: 'Hozircha ariza yo‘q.', done: 'Bajarildi', reopen: 'Qayta ochish', back: 'Orqaga', noRest: 'Avval restoraningizni qo‘shing.', p3d: '3D dizayn hamkori — Legend Style Design', direct: 'To‘g‘ridan-to‘g‘ri bog‘lanish', call: 'Qo‘ng‘iroq', tg: 'Telegram' },
    ru: { title: '3D-зал и 360° вид со стола', sub: 'Гости осматривают зал в 3D или вид со стола в 360° и бронируют чаще. Рассчитайте цену и отправьте заявку.', pano: 'Пакет 360°', panoSub: '360° панорама с каждого стола', hall: '3D-зал ($10/м²)', hallSub: 'Интерактивная 3D-схема зала', tables: 'Количество столов', area: 'Площадь, м²', tier: (n) => `до ${n} столов`, extra: 'Больше 30: +$10 / стол', free: 'Снять на телефон и загрузить самим — бесплатно; профессиональная съёмка и настройка — в цене пакета.', est: 'Примерная цена', phone: 'Телефон (необязательно)', phonePh: 'Пусто — номер из аккаунта', note: 'Комментарий (необязательно)', send: 'Отправить заявку', sent: 'Заявка принята — специалист свяжется с вами.', open: 'Открытая заявка', rest: 'Ресторан', need: (a, b) => `Введите от ${a} до ${b}`, on3d: '3D-зал подключён — гости смотрят ваш зал в 3D.', partner: 'После подключения заявка отправляется из «Мой ресторан» → «3D-зал и 360°».', leads: 'Заявки 3D / 360°', none: 'Заявок пока нет.', done: 'Выполнено', reopen: 'Открыть снова', back: 'Назад', noRest: 'Сначала добавьте ресторан.', p3d: 'Партнёр по 3D-дизайну — Legend Style Design', direct: 'Связаться напрямую', call: 'Позвонить', tg: 'Telegram' },
    en: { title: '3D hall & 360° table view', sub: 'Guests walk through your hall in 3D or look around from a table in 360° — and book more. Get the price and send a request.', pano: '360° package', panoSub: 'A 360° panorama from every table', hall: '3D hall ($10/m²)', hallSub: 'Interactive 3D hall map', tables: 'Number of tables', area: 'Area, m²', tier: (n) => `up to ${n} tables`, extra: 'Above 30: +$10 / table', free: 'Shooting on your own phone and uploading is free; professional shooting and setup are in the package price.', est: 'Estimated price', phone: 'Phone (optional)', phonePh: 'Empty — your account’s number', note: 'Note (optional)', send: 'Send request', sent: 'Request received — our specialist will contact you.', open: 'Open request', rest: 'Restaurant', need: (a, b) => `Enter ${a}–${b}`, on3d: 'The 3D hall is on — guests see your hall in 3D.', partner: 'Once you are a partner, send the request from My restaurant → “3D hall & 360°”.', leads: '3D / 360° requests', none: 'No requests yet.', done: 'Done', reopen: 'Reopen', back: 'Back', noRest: 'Add your restaurant first.', p3d: '3D Design Partner — Legend Style Design', direct: 'Contact directly', call: 'Call', tg: 'Telegram' },
  };
  const vl = () => ((typeof RF_I18N !== 'undefined' && RF_I18N.lang) || document.documentElement.lang || 'uz').slice(0, 2);
  const v = (k) => (V[vl()] || V.uz)[k];
  const ICUBE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></svg>';
  const I360 = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/><circle cx="12" cy="12" r="3"/></svg>';
  /*
   * The 3D design partner — shown ONLY for the 3D hall service, below "Ariza yuborish" (which still logs the lead
   * for the admin). 360° requests have no partner contact: they go to the platform's admin Telegram only.
   * Icons: lucide Phone and Send.
   */
  const PARTNER_3D = { phone: '+998 95 330 07 00', tel: '+998953300700', tg: 'Legend_Style_Design' };
  const IPHONE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg>';
  const ISEND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>';
  const partner3d = () => `<div class="v3d-p3d" data-only="hall3d"><p class="v3d-p3d-h"><span>${E(v('direct'))}</span><b>${E(v('p3d'))}</b></p><div class="v3d-p3d-acts"><a class="v3d-p3d-btn call" href="tel:${PARTNER_3D.tel}" aria-label="${E(v('call'))}: ${E(PARTNER_3D.phone)}">${IPHONE}<span>${E(PARTNER_3D.phone)}</span></a><a class="v3d-p3d-btn tg" href="https://t.me/${PARTNER_3D.tg}" target="_blank" rel="noopener noreferrer" aria-label="${E(v('tg'))}: @${PARTNER_3D.tg}">${ISEND}<span>@${PARTNER_3D.tg}</span></a></div></div>`;
  const leadLine = (packages, lead) => (lead.package === 'pano360' ? `360° · ${lead.tables} ${vl() === 'ru' ? 'столов' : vl() === 'en' ? 'tables' : 'ta stol'} = ${usd(lead.usd)}` : lead.package === 'area' ? `3D · ${lead.area} m² × $${lead.area && lead.usd ? Math.round(lead.usd / lead.area) : USD_PER_M2} = ${usd(lead.usd)}` : `${tr(packages?.[lead.package]?.label || '')}`);
  /** The calculator: service cards, quantity, tiers, live estimate; with opts.submit the request form too. */
  function offerHtml(opts) {
    const { leads = [], restaurants = null, tables = 10, area = 100, submit = true, service = 'pano360' } = opts;
    const pend = (svc) => leads.find((l) => l.status === 'new' && (svc === 'pano360' ? l.package === 'pano360' : l.package !== 'pano360'));
    const sentRow = (l) => (l ? `<p class="v3d-sent">${E(v('sent'))} <span>${E(leadLine(null, l))}</span></p>` : '');
    return `<div class="v3d" data-v3d data-service="${service}">
<div class="v3d-head"><p class="eyebrow">VIP</p><h3>${E(v('title'))}</h3><p class="muted">${E(v('sub'))}</p></div>
<div class="v3d-pick" role="radiogroup" aria-label="${E(v('title'))}"><label class="v3d-opt"><input type="radio" name="v3dService" value="pano360" ${service === 'pano360' ? 'checked' : ''}><span class="v3d-ico">${I360}</span><span><b>${E(v('pano'))}</b><small>${E(v('panoSub'))}</small></span></label><label class="v3d-opt"><input type="radio" name="v3dService" value="hall3d" ${service === 'hall3d' ? 'checked' : ''}><span class="v3d-ico">${ICUBE}</span><span><b>${E(v('hall'))}</b><small>${E(v('hallSub'))}</small></span></label></div>
<form class="form v3d-form" data-v3d-form novalidate>
${restaurants && restaurants.length > 1 ? `<label>${E(v('rest'))}<select name="restaurantId">${restaurants.map((r) => `<option value="${E(r.id)}">${E(r.name)}</option>`).join('')}</select></label>` : ''}
<div class="v3d-pane" data-pane="pano360"><label>${E(v('tables'))}<input name="tables" type="number" inputmode="numeric" min="1" max="500" step="1" value="${E(tables)}"></label><ul class="v3d-tiers">${PANO.map(([up, price]) => `<li data-tier="${up}"><span>${E(v('tier')(up))}</span><b>${usd(price)}</b></li>`).join('')}<li data-tier="extra"><span>${E(v('extra'))}</span><b>+$${PANO_EXTRA}</b></li></ul><p class="v3d-note">${E(v('free'))}</p>${submit ? sentRow(pend('pano360')) : ''}</div>
<div class="v3d-pane" data-pane="hall3d"><label>${E(v('area'))}<input name="area" type="number" inputmode="numeric" min="10" max="5000" step="1" value="${E(area)}"></label>${submit ? sentRow(pend('hall3d')) : ''}</div>
<div class="v3d-est" aria-live="polite"><span>${E(v('est'))}</span><b data-v3d-usd>$0</b><small data-v3d-calc></small></div>
${submit ? `<details class="v3d-more"><summary>${E(v('phone'))} · ${E(v('note'))}</summary><label>${E(v('phone'))}<input name="phone" type="tel" inputmode="tel" maxlength="20" placeholder="${E(v('phonePh'))}"></label><label>${E(v('note'))}<textarea name="note" rows="2" maxlength="500"></textarea></label></details><button class="primary v3d-send" type="submit">${E(v('send'))}</button>${partner3d()}` : `<p class="muted v3d-partner">${E(v('partner'))}</p>${partner3d()}`}
</form></div>`;
  }
  function bindOffer(host, restaurantId, opts = {}) {
    const box = host.querySelector('[data-v3d]');
    if (!box) return;
    const f = box.querySelector('[data-v3d-form]');
    const svc = () => box.querySelector('[name=v3dService]:checked')?.value || 'pano360';
    const calc = () => {
      const s = svc();
      box.dataset.service = s;
      box.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== s));
      box.querySelectorAll('[data-only]').forEach((x) => (x.hidden = x.dataset.only !== s));
      const out = box.querySelector('[data-v3d-usd]'),
        how = box.querySelector('[data-v3d-calc]');
      let ok = false;
      if (s === 'pano360') {
        const n = Math.round(Number(f.elements.tables.value));
        ok = n >= 1 && n <= 500;
        out.textContent = ok ? usd(panoUsd(n)) : '—';
        how.textContent = !ok ? v('need')(1, 500) : n > 30 ? `$300 + ${n - 30} × $${PANO_EXTRA}` : v('tier')(PANO.find(([up]) => n <= up)[0]);
        const active = ok ? (n > 30 ? 'extra' : String(PANO.find(([up]) => n <= up)[0])) : '';
        box.querySelectorAll('[data-tier]').forEach((li) => li.classList.toggle('on', li.dataset.tier === active || (active === 'extra' && li.dataset.tier === '30')));
      } else {
        const m = Math.round(Number(f.elements.area.value));
        ok = m >= 10 && m <= 5000;
        out.textContent = ok ? usd(m * USD_PER_M2) : '—';
        how.textContent = ok ? `${m} m² × $${USD_PER_M2}` : v('need')(10, 5000);
      }
      const send = f.querySelector('.v3d-send');
      if (send) send.disabled = !ok;
    };
    box.querySelectorAll('[name=v3dService]').forEach((r) => (r.onchange = calc));
    f.addEventListener('input', calc);
    calc();
    if (!opts.submit) return (f.onsubmit = (e) => e.preventDefault());
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = f.querySelector('.v3d-send');
      b.disabled = true;
      const s = svc();
      try {
        const res = await call('/api/hall3d', 'POST', { action: 'lead', restaurantId: f.elements.restaurantId?.value || restaurantId, service: s, ...(s === 'pano360' ? { tables: Number(f.elements.tables.value) } : { area: Number(f.elements.area.value) }), phone: f.elements.phone.value.trim(), note: f.elements.note.value.trim() });
        toast('' + v('sent'));
        const leads = [res.lead, ...(opts.leads || [])];
        host.innerHTML = offerHtml({ ...opts, leads, service: s, tables: f.elements.tables.value, area: f.elements.area.value });
        bindOffer(host, restaurantId, { ...opts, leads });
      } catch (err) {
        toast(err.message);
        b.disabled = false;
      }
    };
  }
  const defaults = (r) => ({ tables: Math.max(1, Number(r?.tables) || 10), area: Math.max(10, Math.round((Number(r?.hall_width) || 0) * (Number(r?.hall_length) || 0)) || 100) });
  async function hall3dPanel(host, r, user) {
    if (!host || !r || r.is_demo || String(r.id).startsWith('rf-demo-')) return host && (host.hidden = true);
    let s;
    try {
      s = await call('/api/hall3d?restaurantId=' + encodeURIComponent(r.id));
    } catch {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    if (user?.role === 'admin') {
      host.innerHTML = `<h3>${E(tr('3D Zal (VIP xizmat)'))}</h3>${s.lead ? `<p class="notice">${E(tr('Ochiq ariza'))}: ${E(leadLine(s.packages, s.lead))}${s.lead.package === 'area' || s.lead.package === 'pano360' ? '' : ' · ' + sum(s.lead.price)} · ${E(s.lead.phone || '—')}${s.lead.note ? ' · ' + E(s.lead.note) : ''}</p>` : ''}<form class="form hall3d-admin" data-hall3d-admin><label class="switch-row"><input type="checkbox" name="enabled" ${s.hall3d.enabled ? 'checked' : ''}><span class="hall3d-switch" data-on="${E(tr('3D Zal Yoqilgan'))}" data-off="${E(tr('2D Standart Sxema'))}"></span></label><label>${E(tr('3D MODEL / KONFIGURATSIYA (https havola yoki izoh)'))}<textarea name="config" maxlength="2000" rows="3" placeholder="https://…/hall.glb">${E(s.hall3d.config || '')}</textarea></label><button class="primary" type="submit">${E(tr('Saqlash'))}</button></form>`;
      const f = host.querySelector('[data-hall3d-admin]');
      f.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const res = await call('/api/hall3d', 'POST', { action: 'set', restaurantId: r.id, enabled: f.elements.enabled.checked, config: f.elements.config.value });
          toast(res.hall3d.enabled ? '' + tr('3D Zal Yoqilgan') : '' + tr('2D Standart Sxema'));
        } catch (err) {
          toast(err.message);
        }
      };
      return;
    }
    host.innerHTML = `${s.hall3d.enabled ? `<p class="hall3d-on">${E(v('on3d'))}</p>` : ''}${offerHtml({ leads: s.leads || (s.lead ? [s.lead] : []), ...defaults(r) })}`;
    bindOffer(host, r.id, { submit: true, leads: s.leads || [], ...defaults(r) });
  }
  async function upsell(host, restaurants) {
    if (!host) return;
    host.hidden = true;
    const own = (restaurants || []).filter((r) => !r.is_demo && !String(r.id).startsWith('rf-demo-') && r.status !== 'deleted');
    if (!own.length) return;
    let s;
    try {
      s = await call('/api/hall3d?restaurantId=' + encodeURIComponent(own[0].id));
    } catch {
      return;
    }
    host.hidden = false;
    const o = { submit: true, leads: own.length === 1 ? s.leads || [] : [], restaurants: own, ...defaults(own[0]) };
    host.innerHTML = offerHtml(o);
    bindOffer(host, own[0].id, o);
  }
  /** Public partner page: the prices and the live calculator, without the request. */
  function pricing(host) {
    if (!host) return;
    const o = { submit: false, tables: 10, area: 100 };
    host.innerHTML = offerHtml(o);
    bindOffer(host, '', o);
  }
  /** #/xizmat-3d — the owner's "3D zal va 360°" screen (Restoranim hub card). */
  async function servicePage(seq) {
    if (typeof page !== 'function') return;
    page(v('title'), `<div class="adm-root v3d-page"><div class="adm-subhead"><a class="adm-back" href="#/manage">← ${E(v('back'))}</a></div><h1 class="adm-title"><span class="adm-ico violet">${ICUBE}</span><span>${E(v('title'))}</span></h1><section class="panel hall3d-panel" data-v3d-host><p class="muted">…</p></section></div>`);
    const host = document.querySelector('[data-v3d-host]');
    const d = await call('/api/manage').catch(() => null);
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    const own = (d?.restaurants || []).filter((r) => !r.is_demo && !String(r.id).startsWith('rf-demo-') && r.status !== 'deleted');
    if (!own.length) return (host.innerHTML = `<p class="notice">${E(v('noRest'))}</p>`);
    const first = own.find((r) => typeof state !== 'undefined' && r.id === state.managedRestaurant) || own[0];
    let s = { leads: [] };
    try {
      s = await call('/api/hall3d?restaurantId=' + encodeURIComponent(first.id));
    } catch {}
    if (typeof state !== 'undefined' && seq !== state.seq) return;
    const o = { submit: true, leads: s.leads || [], restaurants: own.length > 1 ? [first, ...own.filter((r) => r !== first)] : null, ...defaults(first) };
    host.innerHTML = `${s.hall3d?.enabled ? `<p class="hall3d-on">${E(v('on3d'))}</p>` : ''}${offerHtml(o)}`;
    bindOffer(host, first.id, o);
  }
  async function leads(host) {
    if (!host) return;
    let s;
    try {
      s = await call('/api/hall3d');
    } catch (e) {
      host.innerHTML = `<h3>${E(v('leads'))}</h3><p class="form-message">${E(e.message)}</p>`;
      return;
    }
    const draw = () => {
      host.innerHTML = `<h3>${E(v('leads'))}</h3>${s.leads.length ? `<ul class="hall3d-leads">${s.leads.map((l) => `<li class="${l.status}"><div><span class="v3d-tag ${l.package === 'pano360' ? 'pano' : 'hall'}">${l.package === 'pano360' ? '360°' : '3D'}</span> <b>${E(l.restaurantName)}</b> · ${E(leadLine(s.packages, l))}${l.package === 'area' || l.package === 'pano360' ? '' : ` · <strong>${sum(l.price)}</strong>`}<br><small>${E(new Date(l.createdAt).toLocaleString())} · ${E(l.phone || '—')}${l.note ? ' · ' + E(l.note) : ''}</small></div><button type="button" class="quiet" data-mark="${E(l.id)}" data-status="${l.status === 'new' ? 'done' : 'new'}">${l.status === 'new' ? '' + E(v('done')) : '' + E(v('reopen'))}</button></li>`).join('')}</ul><p class="muted">${E(tr('3D zalni yoqish: Restoranlarni boshqarish → restoran → “3D Zal (VIP xizmat)”.'))}</p>` : `<p class="muted">${E(v('none'))}</p>`}`;
      host.querySelectorAll('[data-mark]').forEach(
        (b) =>
          (b.onclick = async () => {
            try {
              const res = await call('/api/hall3d', 'POST', { action: 'mark', id: b.dataset.mark, status: b.dataset.status });
              s.leads = s.leads.map((l) => (l.id === res.lead.id ? res.lead : l));
              draw();
            } catch (e) {
              toast(e.message);
            }
          }),
      );
    };
    draw();
  }

  window.RFHallPlan = { render, editor, hall3dPanel, upsell, leads, pricing, servicePage, capacity, kindOf, metaOf, exitFull, card: preview, isFull: () => !!fullHost || !!document.querySelector('.hp-full') };
})();
