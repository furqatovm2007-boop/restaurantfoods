/*
 * Table QR menus (owner: Zal xaritasi editor; manager: Stollar): each table gets a QR code that opens
 *   <site>/#/restaurant/<id>?table=<n>
 * — the restaurant's menu with "Stol #n — Menyu" on top, and an order sent from there goes to that table.
 *   RFTableQR.open({ id, name }, tables, n)   a modal: restaurant + "Stol #n", the QR, "PNG yuklab olish" (a
 *                                              printable card) and "Barchasini chop etish" (one sheet, all tables)
 *   RFTableQR.printAll({ id, name }, tables)   the print sheet directly
 * The QR is drawn locally (vendor/qrcode-2.0.4.js, the same encoder as the receipts); nothing is sent anywhere.
 */
(() => {
  'use strict';
  const L = {
    uz: { table: 'Stol', title: 'Stol QR-menyusi', hint: 'Mehmon kamerani tutsa, shu stolning menyusi ochiladi va buyurtma shu stolga keladi.', png: 'PNG yuklab olish', print: 'Barchasini chop etish', close: 'Yopish', scan: 'Menyu uchun skanerlang', fail: 'QR kodni yaratib bo‘lmadi.' },
    ru: { table: 'Стол', title: 'QR-меню стола', hint: 'Гость наводит камеру — открывается меню этого стола, заказ приходит на этот стол.', png: 'Скачать PNG', print: 'Распечатать все', close: 'Закрыть', scan: 'Сканируйте для меню', fail: 'Не удалось создать QR-код.' },
    en: { table: 'Table', title: 'Table QR menu', hint: 'Guests scan it to open this table’s menu; their order comes to this table.', png: 'Download PNG', print: 'Print all tables', close: 'Close', scan: 'Scan for the menu', fail: 'Could not make the QR code.' },
  };
  const w = () => L[(document.documentElement.lang || 'uz').slice(0, 2)] || L.uz;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  let lib = null;
  const load = () =>
    (lib ??= window.qrcode
      ? Promise.resolve()
      : new Promise((ok, fail) => {
          const s = document.createElement('script');
          s.src = '/vendor/qrcode-2.0.4.js';
          s.onload = ok;
          s.onerror = () => ((lib = null), fail(new Error('QR')));
          document.head.append(s);
        }));
  const urlOf = (r, n) => `${location.origin}/#/restaurant/${encodeURIComponent(r.id)}?table=${n}`;
  function modules(text) {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr;
  }
  function svg(text, size) {
    const qr = modules(text),
      n = qr.getModuleCount(),
      q = 4,
      cell = size / (n + q * 2);
    let path = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${((c + q) * cell).toFixed(2)} ${((r + q) * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="QR"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  }
  // A printable card as a PNG: the restaurant, "Stol #n", the QR and a short line, on white.
  function png(r, n) {
    const W = 1000,
      H = 1350,
      cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#12131a';
    g.textAlign = 'center';
    g.font = '700 54px system-ui, sans-serif';
    g.fillText(String(r.name).slice(0, 34), W / 2, 120);
    g.font = '900 96px system-ui, sans-serif';
    g.fillStyle = '#059669';
    g.fillText(`${w().table} #${n}`, W / 2, 245);
    const qr = modules(urlOf(r, n)),
      m = qr.getModuleCount(),
      size = 760,
      cell = size / m,
      x0 = (W - size) / 2,
      y0 = 300;
    g.fillStyle = '#000';
    for (let rr = 0; rr < m; rr++) for (let cc = 0; cc < m; cc++) if (qr.isDark(rr, cc)) g.fillRect(Math.floor(x0 + cc * cell), Math.floor(y0 + rr * cell), Math.ceil(cell), Math.ceil(cell));
    g.fillStyle = '#6b665b';
    g.font = '600 40px system-ui, sans-serif';
    g.fillText(w().scan, W / 2, y0 + size + 90);
    g.font = '500 30px system-ui, sans-serif';
    g.fillText('RestaurantFoods', W / 2, y0 + size + 150);
    return new Promise((ok) => cv.toBlob(ok, 'image/png'));
  }
  async function download(r, n) {
    await load();
    const blob = await png(r, n);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${String(r.name).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'restoran'}-stol-${n}.png`;
    document.body.append(a);
    a.click();
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
  }
  async function printAll(r, tables) {
    try {
      await load();
    } catch {
      return window.RFToast?.show(w().fail, 'error');
    }
    const list = [...new Set(tables.map(Number).filter((n) => n > 0))].sort((a, b) => a - b);
    const cards = list.map((n) => `<section class="c"><h1>${esc(r.name)}</h1><h2>${esc(w().table)} #${n}</h2>${svg(urlOf(r, n), 240)}<p>${esc(w().scan)}</p></section>`).join('');
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.name)} — QR</title><style>*{box-sizing:border-box}body{margin:0;padding:10mm;font-family:system-ui,sans-serif;color:#12131a}main{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm}.c{border:1px dashed #bbb;border-radius:6mm;padding:6mm;text-align:center;break-inside:avoid}.c h1{margin:0;font-size:13pt}.c h2{margin:2mm 0;font-size:22pt;color:#059669}.c svg{width:100%;height:auto;max-width:60mm}.c p{margin:2mm 0 0;font-size:10pt;color:#6b665b}@media print{body{padding:6mm}}</style></head><body><main>${cards}</main><script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
    win.document.close();
  }
  async function open(r, tables, n) {
    try {
      await load();
    } catch {
      return window.RFToast?.show(w().fail, 'error');
    }
    document.querySelector('.tqr-dialog')?.close();
    const d = document.createElement('dialog');
    d.className = 'tqr-dialog';
    d.setAttribute('aria-label', `${w().title} — ${w().table} #${n}`);
    d.innerHTML = `<button type="button" class="tqr-x" data-x aria-label="${esc(w().close)}">×</button><p class="tqr-name">${esc(r.name)}</p><h2>${esc(w().table)} #${n}</h2><div class="tqr-code">${svg(urlOf(r, n), 240)}</div><p class="tqr-hint">${esc(w().hint)}</p><code class="tqr-url">${esc(urlOf(r, n))}</code><div class="tqr-actions"><button type="button" class="primary" data-png>${esc(w().png)}</button><button type="button" class="quiet" data-all>${esc(w().print)}</button></div>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-x]')) return d.close();
      if (e.target.closest('[data-png]')) download(r, n);
      if (e.target.closest('[data-all]')) printAll(r, tables);
    });
    d.showModal();
  }
  window.RFTableQR = { open, printAll, url: urlOf };
})();
