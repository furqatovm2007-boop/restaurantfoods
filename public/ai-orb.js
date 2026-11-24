/*
 * The AI assistant's face: a glowing fluid orb (cyan, violet, emerald) instead of the concierge character.
 * Same interface as concierge-avatar.js, so public/ai-chat.js drives it the same way:
 *   RFOrbViewer.mount(host, {ready}) → {mode(name), speak(analyserNode), level(v), gesture(), idle(), pause(), destroy()}
 * idle: a slow breathing float; listening / thinking / speaking: an organic ripple, and while the voice plays the
 * orb swells with its loudness (an AnalyserNode). The look is CSS (public/ai-chat.css .rf-orb*), so it stays crisp.
 */
(() => {
  'use strict';
  function mount(host, opts = {}) {
    host.innerHTML = '<div class="rf-orb" data-mode="idle" aria-hidden="true"><span class="rf-orb-glow"></span><span class="rf-orb-core"><i class="b1"></i><i class="b2"></i><i class="b3"></i></span><span class="rf-orb-ring r1"></span><span class="rf-orb-ring r2"></span><span class="rf-orb-shine"></span></div>';
    const orb = host.firstElementChild;
    let analyser = null,
      bins = null,
      raf = 0,
      manual = null,
      held = false,
      closed = false,
      smooth = 0;
    const setLevel = (v) => orb.style.setProperty('--lvl', v.toFixed(3));
    const loop = () => {
      raf = 0;
      if (closed || held) return;
      let v = 0;
      if (analyser) {
        bins ||= new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        for (let i = 2; i < Math.min(bins.length, 64); i++) sum += bins[i];
        v = Math.min(1, sum / (62 * 150));
      } else if (manual != null) v = manual;
      smooth += (v - smooth) * 0.25;
      setLevel(smooth);
      if (analyser || manual != null || smooth > 0.01) raf = requestAnimationFrame(loop);
    };
    const run = () => {
      if (!raf && !closed && !held) raf = requestAnimationFrame(loop);
    };
    requestAnimationFrame(() => opts.ready?.());
    return {
      mode(name) {
        orb.dataset.mode = ['listening', 'thinking', 'speaking'].includes(name) ? name : 'idle';
        orb.classList.remove('held');
        held = false;
        run();
      },
      speak(node) {
        analyser = node || null;
        bins = null;
        held = false;
        run();
      },
      level(v) {
        manual = v == null ? null : Math.max(0, Math.min(1, v));
        run();
      },
      gesture() {
        orb.classList.remove('pop');
        void orb.offsetWidth;
        orb.classList.add('pop');
      },
      idle() {
        orb.dataset.mode = 'idle';
        held = false;
        run();
      },
      pause() {
        held = true;
        analyser = null;
        cancelAnimationFrame(raf);
        raf = 0;
        smooth = 0;
        setLevel(0);
        orb.classList.add('held');
      },
      destroy() {
        closed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        analyser = null;
        host.innerHTML = '';
      },
    };
  }
  window.RFOrbViewer = { mount };
})();
