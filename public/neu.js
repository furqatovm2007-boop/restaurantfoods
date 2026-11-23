/*
 * Soft UI (public/neu.css): every primary action gets a round glowing icon badge on the left.
 * The leading emoji of the label moves into the badge; a label without one gets ✓ (confirm / book) or ➤ (send).
 * Blue for send / Telegram / Click / pay; green for everything else. Buttons drawn or relabelled later are
 * handled too (MutationObserver); a button that already has its badge is left alone.
 */
(() => {
  if (!window.SIMPLE_MVP_MODE) return;
  const BLUE = /telegram|click|yubor|send|отправ|оплат|to[‘'ʻ]?la|pay|✈|💳/i;
  const SKIP = '.floor-tabs,.mobile-nav,.mvp-modeswitch,.mvp-stats-periods,.cabinet-tabs,.wz-head,[data-table],.hall3d-pkg,.rf-map,.mvp-lang';
  const EMOJI = /^\s*((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:️|‍(?:\p{Extended_Pictographic}))*)\s*/u;
  function badge(btn) {
    if (btn.querySelector(':scope > .neu-ico') || btn.closest(SKIP) || btn.children.length > 1) return;
    const text = btn.textContent || '';
    if (!text.trim()) return;
    const blue = BLUE.test(text);
    const m = EMOJI.exec(text);
    const ico = document.createElement('span');
    ico.className = 'neu-ico ' + (blue ? 'blue' : 'green');
    ico.setAttribute('aria-hidden', 'true');
    ico.textContent = m ? m[1] : blue ? '➤' : '✓';
    // Only plain-text labels are rewritten (an inner element keeps its own markup).
    if (m && btn.children.length === 0) btn.textContent = text.slice(m[0].length);
    btn.prepend(ico);
  }
  const scan = (root) => root.querySelectorAll?.('.primary').forEach(badge);
  const start = () => {
    scan(document);
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        scan(document);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
