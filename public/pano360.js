/*
 * 360° table view (Stol 360° ko‘rinishi): a full-screen, dependency-free WebGL panorama viewer.
 *   RFPano360.open({ url, title, onBook })   title e.g. "VIP Kabinka #2 · 6 kishi"; onBook → "Shu stolni band qilish"
 * The projection follows the photo's shape, so nothing is stretched:
 *  - about 2:1 (1.8–2.3) — an equirectangular 360° camera photo: a full sphere (look all around, up and down);
 *  - anything else (a phone "Panorama", usually 3:1–9:1) — a cylinder: the horizontal angle the photo covers
 *    is worked out from its shape (a phone panorama is ~68° tall), it loops when it covers the full circle,
 *    and looking up / down stops at the photo's edges.
 * Controls: drag (mouse / touch) with a little inertia, wheel / pinch zoom, a slow auto-rotate that stops at the
 * first touch, an optional gyroscope on phones, arrow keys, Esc / × closes. Without WebGL the older drag viewer
 * (public/growth.js RFGrowth.panorama) is used.
 */
(() => {
  'use strict';
  const L = {
    uz: { hint: 'barmoq bilan aylantiring', book: 'Shu stolni band qilish', close: 'Yopish', gyro: 'Giroskop', fail: '360° rasmni ochib bo‘lmadi.' },
    ru: { hint: 'поворачивайте пальцем', book: 'Забронировать этот стол', close: 'Закрыть', gyro: 'Гироскоп', fail: 'Не удалось открыть 360° фото.' },
    en: { hint: 'drag to look around', book: 'Book this table', close: 'Close', gyro: 'Gyroscope', fail: 'Could not open the 360° photo.' },
  };
  const w = () => L[(document.documentElement.lang || 'uz').slice(0, 2)] || L.uz;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D = Math.PI / 180;
  const PHONE_HALF_V = 34 * D; // half the vertical angle of a phone panorama

  /** The projection for an image of this size (exported for tests). */
  function projection(width, height) {
    const ratio = width / height;
    if (ratio >= 1.8 && ratio <= 2.3) return { kind: 'sphere', hCover: 2 * Math.PI, halfV: Math.PI / 2, loop: true };
    let hCover = ratio * 2 * Math.tan(PHONE_HALF_V);
    let halfV = PHONE_HALF_V;
    // Close to the full circle: it is a full circle (the vertical angle follows from the shape).
    if (hCover >= 2 * Math.PI * 0.9) {
      hCover = 2 * Math.PI;
      halfV = Math.atan(Math.PI / ratio);
    }
    return { kind: 'cylinder', hCover, halfV, loop: hCover >= 2 * Math.PI };
  }

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;
uniform sampler2D tex;uniform vec2 res;uniform float yaw,pitch,tanHalf,kind,hCover,tanV,loopIt;uniform vec3 bg;
const float PI=3.14159265359;
void main(){
  vec2 q=(gl_FragCoord.xy*2.-res)/res.y;
  vec3 d=normalize(vec3(q.x*tanHalf,q.y*tanHalf,-1.));
  float cp=cos(pitch),sp=sin(pitch);d=vec3(d.x,d.y*cp-d.z*sp,d.y*sp+d.z*cp);
  float cy=cos(yaw),sy=sin(yaw);d=vec3(d.x*cy+d.z*sy,d.y,-d.x*sy+d.z*cy);
  float a=atan(d.x,-d.z);float u;float v;
  if(kind<.5){u=a/(2.*PI)+.5;v=.5-asin(clamp(d.y,-1.,1.))/PI;}
  else{u=a/hCover+.5;v=.5-(d.y/length(d.xz))/(2.*tanV);}
  if(loopIt>.5)u=fract(u);
  if(u<0.||u>1.||v<0.||v>1.){gl_FragColor=vec4(bg,1.);return;}
  gl_FragColor=texture2D(tex,vec2(u,v));
}`;

  function load(url) {
    return new Promise((ok, fail) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => ok(img);
      img.onerror = () => fail(new Error('image'));
      img.src = url;
    });
  }

  let current = null;
  async function open({ url, title = '', onBook = null } = {}) {
    if (!url) return;
    current?.close();
    const t = w();
    const d = document.createElement('dialog');
    d.className = 'pano360';
    d.setAttribute('aria-label', title || '360°');
    d.innerHTML = `<canvas class="p360-canvas" tabindex="0" aria-label="${esc(title)} — 360°"></canvas><div class="p360-loading" aria-hidden="true"><i></i></div><div class="p360-top"><span class="p360-pill"><b>360°</b>${title ? `<span>${esc(title)}</span>` : ''}</span><button type="button" class="p360-x" data-x aria-label="${esc(t.close)}">×</button></div><p class="p360-hint" aria-hidden="true"><b>360°</b> · ${esc(t.hint)}</p><div class="p360-bottom">${'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches ? `<button type="button" class="p360-gyro" data-gyro aria-pressed="false" title="${esc(t.gyro)}" aria-label="${esc(t.gyro)}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M3 8a10 10 0 0 0 0 8M21 8a10 10 0 0 1 0 8"/></svg></button>` : ''}${onBook ? `<button type="button" class="primary p360-book" data-book>${esc(t.book)}</button>` : ''}</div>`;
    document.body.append(d);
    d.showModal();
    const canvas = d.querySelector('canvas');
    let raf = 0,
      gl = null,
      closed = false;
    const view = { yaw: 0, pitch: 0, fov: 75 * D, vy: 0, vp: 0, auto: !reduced(), dragging: false };
    let proj = projection(2, 1),
      uni = {},
      gyro = null;
    const close = () => {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      stopGyro();
      removeEventListener('resize', resize);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      if (d.open) d.close();
      d.remove();
      if (current?.d === d) current = null;
    };
    current = { d, close };
    d.addEventListener('cancel', (e) => (e.preventDefault(), close()));
    d.querySelector('[data-x]').onclick = close;
    d.querySelector('[data-book]')?.addEventListener('click', () => {
      close();
      onBook?.();
    });
    setTimeout(() => d.querySelector('.p360-hint')?.classList.add('gone'), 2000);

    let img;
    try {
      img = await load(url);
    } catch {
      close();
      return window.RFToast?.show(t.fail, 'error');
    }
    if (closed) return;
    gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) {
      close();
      return window.RFGrowth?.panorama?.(url, title);
    }
    proj = projection(img.naturalWidth, img.naturalHeight);
    // The texture: at most the GPU's limit (and 4096 px on phones, to stay light on memory).
    const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096, matchMedia('(pointer: coarse)').matches ? 4096 : 8192);
    let source = img;
    if (img.naturalWidth > max || img.naturalHeight > max) {
      const s = Math.min(max / img.naturalWidth, max / img.naturalHeight),
        c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s);
      c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      source = c;
    }
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      close();
      return window.RFGrowth?.panorama?.(url, title);
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    } catch {
      // A photo from another site without CORS cannot become a texture: the simple drag viewer shows it.
      close();
      return window.RFGrowth?.panorama?.(url, title);
    }
    for (const k of ['res', 'yaw', 'pitch', 'tanHalf', 'kind', 'hCover', 'tanV', 'loopIt', 'bg']) uni[k] = gl.getUniformLocation(prog, k);
    const light = document.body.dataset.theme === 'light';
    gl.uniform3f(uni.bg, ...(light ? [0.957, 0.941, 0.91] : [0.071, 0.075, 0.102]));
    gl.uniform1f(uni.kind, proj.kind === 'sphere' ? 0 : 1);
    gl.uniform1f(uni.hCover, proj.hCover);
    gl.uniform1f(uni.tanV, Math.tan(proj.halfV));
    gl.uniform1f(uni.loopIt, proj.loop ? 1 : 0);
    d.classList.add('ready');

    // Zoom range: the vertical field of view never shows past the photo's top and bottom on a cylinder.
    const fovMax = () => (proj.kind === 'sphere' ? 100 * D : Math.min(90 * D, 2 * proj.halfV * 0.98));
    const fovMin = 30 * D;
    view.fov = Math.min(view.fov, fovMax());
    function clampView() {
      view.fov = Math.max(fovMin, Math.min(fovMax(), view.fov));
      const room = Math.max(0, proj.halfV - view.fov / 2);
      view.pitch = Math.max(-room, Math.min(room, view.pitch));
      if (!proj.loop) {
        // Horizontal edges of a partial panorama: keep the view inside the photo.
        const aspect = canvas.width / Math.max(1, canvas.height),
          halfH = Math.atan(Math.tan(view.fov / 2) * aspect),
          roomH = Math.max(0, proj.hCover / 2 - halfH);
        if (view.yaw < -roomH || view.yaw > roomH) {
          view.yaw = Math.max(-roomH, Math.min(roomH, view.yaw));
          view.vy = -view.vy * 0.3;
          if (view.auto) view.autoDir = -(view.autoDir || 1);
        }
      }
    }
    function resize() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    addEventListener('resize', resize);
    resize();
    let last = performance.now();
    function frame(now) {
      if (closed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (view.auto) view.yaw += (view.autoDir || 1) * 4 * D * dt;
      else if (!view.dragging && !gyro) {
        view.yaw += view.vy * dt;
        view.pitch += view.vp * dt;
        const k = Math.pow(0.04, dt);
        view.vy *= k;
        view.vp *= k;
      }
      clampView();
      gl.uniform2f(uni.res, canvas.width, canvas.height);
      gl.uniform1f(uni.yaw, view.yaw);
      gl.uniform1f(uni.pitch, view.pitch);
      gl.uniform1f(uni.tanHalf, Math.tan(view.fov / 2));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    // ---- input ----
    const stopAuto = () => {
      view.auto = false;
      d.querySelector('.p360-hint')?.classList.add('gone');
    };
    const pts = new Map();
    let pinch = 0,
      lastMove = 0;
    canvas.addEventListener('pointerdown', (e) => {
      stopAuto();
      canvas.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      view.dragging = true;
      view.vy = view.vp = 0;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()],
          dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) view.fov *= pinch / Math.max(1, dist);
        pinch = dist;
        return;
      }
      if (gyro) return;
      const per = (2 * Math.tan(view.fov / 2)) / Math.max(1, canvas.clientHeight);
      const ry = dx * per,
        rp = dy * per;
      view.yaw += ry;
      view.pitch += rp;
      const now = performance.now(),
        el = Math.max(8, now - lastMove) / 1000;
      lastMove = now;
      view.vy = ry / el;
      view.vp = rp / el;
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = 0;
      if (!pts.size) {
        view.dragging = false;
        if (performance.now() - lastMove > 80) view.vy = view.vp = 0;
      }
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        stopAuto();
        view.fov *= Math.exp(e.deltaY * 0.0012);
      },
      { passive: false },
    );
    canvas.addEventListener('keydown', (e) => {
      const step = 6 * D;
      const m = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (m) {
        e.preventDefault();
        stopAuto();
        view.yaw += m[0];
        view.pitch += m[1];
      } else if (e.key === '+' || e.key === '=') view.fov *= 0.9;
      else if (e.key === '-') view.fov *= 1.1;
    });

    // ---- gyroscope (phones): turn the phone to look around ----
    function onOrient(e) {
      if (e.alpha == null) return;
      if (!gyro.base) gyro.base = { a: e.alpha, b: e.beta, yaw: view.yaw, pitch: view.pitch };
      let da = e.alpha - gyro.base.a;
      if (da > 180) da -= 360;
      if (da < -180) da += 360;
      view.yaw = gyro.base.yaw + da * D;
      view.pitch = gyro.base.pitch + (e.beta - gyro.base.b) * D;
    }
    function stopGyro() {
      if (!gyro) return;
      removeEventListener('deviceorientation', onOrient);
      gyro = null;
      d.querySelector('[data-gyro]')?.setAttribute('aria-pressed', 'false');
    }
    d.querySelector('[data-gyro]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      if (gyro) return stopGyro();
      stopAuto();
      try {
        if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return;
      } catch {
        return;
      }
      gyro = { base: null };
      addEventListener('deviceorientation', onOrient);
      b.setAttribute('aria-pressed', 'true');
    });
    canvas.focus({ preventScroll: true });
  }
  window.RFPano360 = { open, projection, close: () => current?.close() };
})();
