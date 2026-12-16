// ========== 03 FPV ==========
// Behaviour for this section only. Loaded with defer after rullen.js, so
// window.Rullen (language, ASCII engine, addAnim) is ready here.
// Check that elements exist first: the file also loads where the section is missing.
//
// Three parts:
//   1. the goggles: until a screen has a video it waits for a signal. Static,
//      then the picture locks: a field and a horizon that tilts a little, drawn
//      in characters. The OSD counts: timer up, battery down.
//   2. the videos: a file in data-video (and data-webm, data-poster) replaces
//      the goggles. Muted, looping, only plays on screen, click for sound.
//   3. the drone: a small 3D tiny whoop flies across the head as you scroll,
//      with a long fading trail. Three.js is only loaded when the section is near.
(() => {
  const R = window.Rullen;
  const sec = document.getElementById('fpv');
  if (!R || !sec) return;
  const phone = () => innerWidth <= 900;

  // ---------- 1. the goggles ----------
  // signal over one loop: 0 = static, 1 = clear picture
  const LOOP = 16000;
  const signalAt = (t) => {
    const c = t % LOOP;
    if (c < 2600) return 0;
    if (c < 4200) return (c - 2600) / 1600;
    if (c < 14200) return 1;
    if (c < 15400) return 1 - (c - 14200) / 1200;
    return 0;
  };
  const sm = (x) => x * x * (3 - 2 * x);
  const frac = (x) => x - Math.floor(x);

  function goggle(cv, kind, shift) {
    const sim = kind === 'sim';
    const fig = cv.closest('.vid');
    const el = (c) => fig.querySelector(c);
    const tm = el('.o-tm'), vo = el('.o-v'), rs = el('.o-rs');
    // battery: a full pack running down over about four minutes, then a new one
    const V0 = sim ? 16.8 : 4.2, V1 = sim ? 14.0 : 3.5, LOW = sim ? 14.4 : 3.6;
    let flown = 0, last = 0, osdAt = 0;
    const SKY = [[0, [10, 30, 120, 0]], [0.5, [...R.hex('#2f5cff'), 0.55]], [1, [...R.hex('#b9caff'), 0.9]]];

    return (now) => {
      // reduced motion: one still frame with the picture locked
      const t = R.reduce ? 8000 + shift * 0.1 : now + shift;
      const dt = last ? Math.min(200, now - last) : 0;
      last = now;
      const sig = sm(signalAt(t));
      if (sig > 0.5) flown += dt;

      // OSD, four times a second
      if (now - osdAt > 250 || R.reduce) {
        osdAt = now;
        const s = Math.floor(flown / 1000);
        if (tm) tm.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        const v = V0 - ((flown / 240000) % 1) * (V0 - V1);
        if (vo) { vo.textContent = `${v.toFixed(sim ? 1 : 2)}V`; vo.classList.toggle('lo', v < LOW); }
        if (rs) rs.innerHTML = sig < 0.3 ? (sim ? 'LQ&nbsp;--' : 'RSSI&nbsp;--') : (sim ? `LQ&nbsp;${97 + Math.floor(R.rnd(Math.floor(now / 900)) * 3)}` : `RSSI&nbsp;${62 + Math.floor(R.rnd(Math.floor(now / 700)) * 18)}`);
      }

      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      const cell = R.cellFor();
      // the craft: a slow roll and pitch, and the ground moving under it
      const ts = t / 1000;
      const roll = Math.sin(ts * 0.37) * 0.13 + Math.sin(ts * 0.91 + 1) * 0.05;
      const hz = -0.06 + Math.sin(ts * 0.29 + 2) * 0.05;
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const speed = sim ? 1.6 : 0.9;
      const yaw = Math.sin(ts * 0.21) * 0.6;
      const f = Math.floor(t / 120);
      // analog noise: the whoop's picture is rougher than the simulator's
      const grain = sim ? 0.1 : 0.22;
      const band = ((t * 0.12) % (h * 1.4)) - h * 0.2;
      const tear = R.rnd(Math.floor(t / 400)) > (sim ? 0.93 : 0.8) ? h * R.rnd(Math.floor(t / 400) + 7) : -999;
      const lh = cell.h / h;

      // the ground as a grid in perspective: a cell gets a line when a grid
      // line falls inside it, so every line is one character thin
      const groundAt = (sx, sy) => {
        const u = (sx - w / 2) / h, v = (sy - h / 2) / h;
        const d = -u * sr + v * cr - hz;
        if (d <= 0.002) return null;
        const z = 0.5 / d;
        return [z + ts * speed, (u * cr + v * sr) * z * 0.9 + yaw, d];
      };
      R.asciiDraw(cv, cell, (x, y, n) => {
        const noise = R.rnd(n * 1.37 + f * 0.731);
        // no signal: static with a rolling band
        if (noise >= sig) {
          const bnd = Math.exp(-(((y - band) / 30) ** 2));
          const st = R.rnd(n * 0.91 + f * 1.17) * 0.62 + bnd * 0.4;
          if (st < 0.5) return null;
          return [190, 205, 210, (0.06 + (st - 0.5) * 0.6) * (1 - sig * 0.5), st > 0.72 ? ':' : '.'];
        }
        // analog grain on the picture
        if (noise < grain * 0.35) return R.rnd(n + f * 3.1) > 0.5 ? [190, 205, 210, 0.18, '.'] : null;
        if (Math.abs(y - tear) < cell.h) return R.rnd(n * 7 + f) > 0.4 ? [160, 180, 200, 0.22, '~'] : null;
        const u = (x - w / 2) / h, v = (y - h / 2) / h;
        const d = -u * sr + v * cr - hz;
        if (Math.abs(d) < lh * 0.5) return [236, 242, 255, 0.95, '-'];
        if (d < 0) {
          // sky: a blue glow just over the horizon, then nearly empty
          const k = Math.exp(d * 9);
          if (R.rnd(n * 2.3) > k * 0.9 + 0.04) return null;
          const c = R.ramp(SKY, k);
          return [c[0], c[1], c[2], c[3] * 0.7, k > 0.55 ? ':' : '.'];
        }
        const a = groundAt(x, y - cell.h / 2), b = groundAt(x, y + cell.h / 2);
        const l = groundAt(x - cell.w / 2, y), r = groundAt(x + cell.w / 2, y);
        const near = Math.min(1, d * 2.6);
        if (d > 0.045 && a && b && Math.floor(a[0] / 2) !== Math.floor(b[0] / 2)) return [150 + near * 80, 220, 230, 0.25 + near * 0.6, '_'];
        if (d > 0.07 && l && r && Math.floor(l[1] * 1.6) !== Math.floor(r[1] * 1.6)) {
          const sl = u * cr + v * sr;
          return [120 + near * 80, 200, 225, 0.2 + near * 0.55, Math.abs(sl) < 0.08 ? '|' : sl < 0 ? '/' : '\\'];
        }
        // between the lines: a little texture, thicker close up
        return R.rnd(n * 5.1) < 0.12 + near * 0.2 ? [70, 130, 150, 0.12 + near * 0.25, '.'] : null;
      });
    };
  }

  // ---------- 0. the clip list ----------
  // /v2/video/videos.json lists the clips (see v2/video/README.md). With at
  // least one clip the two waiting goggles are replaced by real videos.
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const loadClips = () => fetch('/v2/video/videos.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : []))
    .then((j) => (Array.isArray(j) ? j : j.clips || []).filter((c) => c && (c.file || c.drive)))
    .catch(() => []);
  function buildClips(clips) {
    const row = sec.querySelector('.vrow');
    if (!row || !clips.length) return;
    row.classList.add('clips');
    row.textContent = '';
    for (const c of clips) {
      const base = (c.file || '').replace(/\.[^.]+$/, '');
      const ar = Number(c.ar) || 1.7778;
      const fig = document.createElement('figure');
      fig.className = 'vid' + (ar < 1 ? ' tall' : '');
      fig.style.setProperty('--ar', ar);
      if (c.drive) {
        // a Google Drive file (shared as "anyone with the link"): plays in Drive's own player
        fig.dataset.drive = c.drive; fig.dataset.ar = ar;
      } else {
        fig.dataset.video = '/v2/video/' + c.file;
        fig.dataset.webm = c.webm === false ? '' : '/v2/video/' + (c.webm || base + '.webm');
        fig.dataset.poster = c.poster === false ? '' : '/v2/video/' + (c.poster || base + '.jpg');
      }
      const meta = [c.place, c.date].filter(Boolean).join(' · ');
      fig.innerHTML = '<div class="scr">' + (c.drive ? (c.poster ? '<img class="dposter" src="/v2/video/' + esc(c.poster) + '" alt="" loading="lazy">' : '') + '<button class="vplay dplay" type="button">' + R.t('Spill', 'Play') + '</button>' : '') + '<span class="osd m" aria-hidden="true"><span>' + esc(c.tag || 'FPV') + '</span><i class="cross"></i></span></div>' +
        '<figcaption><b>' + esc(c.title) + '</b><span class="m">' + esc(meta) + '</span></figcaption>';
      row.append(fig);
    }
  }

  const setup = () => {
  const goggles = [];
  sec.querySelectorAll('canvas.goggle').forEach((cv, i) => {
    const fn = goggle(cv, cv.dataset.osd, i * 5300);
    goggles.push(cv);
    R.addAnim(cv, fn);
  });

  // ---------- 2. the videos ----------
  const vids = [];
  const box = sec.querySelector('.vbox');
  const openBox = (src, webm) => {
    if (!box?.showModal) return;
    const v = document.createElement('video');
    Object.assign(v, { controls: true, autoplay: true, playsInline: true, loop: true });
    if (webm) { const s = document.createElement('source'); s.src = webm; s.type = 'video/webm'; v.append(s); }
    const s = document.createElement('source'); s.src = src; s.type = 'video/mp4'; v.append(s);
    box.querySelector('video')?.remove();
    box.prepend(v);
    box.showModal();
  };
  if (box) {
    box.querySelector('.x')?.addEventListener('click', () => box.close());
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
    box.addEventListener('close', () => { const v = box.querySelector('video'); if (v) { v.pause(); v.remove(); } box.querySelector('iframe')?.remove(); });
  }

  // Google Drive clips: Drive's own player in the box (no autoplay or loop there)
  for (const fig of sec.querySelectorAll('.vid[data-drive]')) {
    const open = () => {
      if (!box?.showModal) return window.open('https://drive.google.com/file/d/' + fig.dataset.drive + '/view', '_blank', 'noopener');
      box.querySelector('video')?.remove(); box.querySelector('iframe')?.remove();
      const f = document.createElement('iframe');
      f.src = 'https://drive.google.com/file/d/' + encodeURIComponent(fig.dataset.drive) + '/preview';
      f.allow = 'autoplay; fullscreen'; f.allowFullscreen = true;
      f.style.setProperty('--ar', fig.dataset.ar || 1.7778);
      f.title = fig.querySelector('figcaption b')?.textContent || 'Video';
      box.prepend(f); box.showModal();
    };
    fig.querySelector('.scr').addEventListener('click', open);
    fig.classList.add('has');
  }

  for (const fig of sec.querySelectorAll('.vid')) {
    const src = fig.dataset.video;
    if (!src) continue;
    const webm = fig.dataset.webm;
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'none', controls: false });
    v.setAttribute('muted', '');
    v.setAttribute('aria-label', fig.querySelector('figcaption b')?.textContent || 'Video');
    if (fig.dataset.poster) v.poster = fig.dataset.poster;
    const cv = fig.querySelector('canvas.goggle');
    if (cv) { R.removeAnim(cv); cv.remove(); }
    fig.querySelector('.scr').prepend(v);
    fig.classList.add('has');
    const it = { fig, v, src, webm, loaded: false, ratio: 0, user: false };
    // sources go in only when the section is close, so nothing loads before
    it.load = () => {
      if (it.loaded) return;
      it.loaded = true;
      if (webm) { const s = document.createElement('source'); s.src = webm; s.type = 'video/webm'; v.append(s); }
      const s = document.createElement('source'); s.src = src; s.type = 'video/mp4'; v.append(s);
      v.load();
    };
    v.addEventListener('playing', () => fig.classList.add('playing'));
    v.addEventListener('pause', () => fig.classList.remove('playing'));
    v.addEventListener('click', () => openBox(src, webm));
    if (R.reduce) {
      // no autoplay: poster plus a small play button
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vplay';
      const lbl = () => { b.textContent = R.t('Spill', 'Play'); };
      lbl(); R.onLang.push(lbl);
      b.addEventListener('click', () => { it.load(); it.user = true; v.play().catch(() => {}); b.remove(); });
      fig.querySelector('.scr').append(b);
    }
    vids.push(it);
  }

  if (vids.length && 'IntersectionObserver' in window) {
    new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) vids.forEach((it) => it.load()); }, { rootMargin: '400px 0px' }).observe(sec);
    // play what is at least half on screen. On a phone only the most visible one.
    const pick = () => {
      if (R.reduce) return;
      const on = vids.filter((it) => it.ratio >= 0.5);
      const keep = phone() ? on.sort((a, b) => b.ratio - a.ratio).slice(0, 1) : on;
      for (const it of vids) {
        if (keep.includes(it)) { it.load(); it.v.play().catch(() => {}); }
        else if (!it.v.paused) it.v.pause();
      }
    };
    const io = new IntersectionObserver((es) => {
      for (const e of es) { const it = vids.find((x) => x.v === e.target); if (it) it.ratio = e.intersectionRatio; }
      pick();
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    vids.forEach((it) => io.observe(it.v));
  }
  };
  loadClips().then((c) => { buildClips(c); setup(); });

  // ---------- 3. the drone ----------
  const sky = sec.querySelector('.fpv-sky');
  if (!sky || !window.WebGLRenderingContext) return;
  let started = false;
  const near = new IntersectionObserver((es) => {
    if (started || !es.some((e) => e.isIntersecting)) return;
    started = true; near.disconnect();
    import('/v2/vendor/three.module.min.js').then(drone).catch(() => sky.remove());
  }, { rootMargin: '600px 0px' });
  near.observe(sec);

  function drone(THREE) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: sky, alpha: true, antialias: true }); } catch (e) { sky.remove(); return; }
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 10, 6000);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x0a1a3a, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-0.6, 0.8, 1);
    scene.add(sun);

    // the model: same tiny whoop as the ribbon had. Local axes: x right,
    // y up (thrust), nose towards -z.
    const grp = new THREE.Group();
    const duct = new THREE.MeshStandardMaterial({ color: 0x55627c, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0xc9d3e6, roughness: 0.4 });
    const disc = new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2f5cff, roughness: 0.35, emissive: 0x0a1a55 });
    const grey = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.6 });
    const prop = new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.4, transparent: true, opacity: 0.55 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xff6a2b, emissive: 0xff5a1f, emissiveIntensity: 0.8 });
    const props = [];
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.11, 28, 1, true), duct);
      d.position.set(x * 0.31, 0, z * 0.31);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.016, 6, 28), rimM);
      rim.rotation.x = Math.PI / 2; rim.position.set(x * 0.31, 0.055, z * 0.31);
      const p = new THREE.Group();
      const dc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 28), disc);
      dc.rotation.x = -Math.PI / 2; p.add(dc);
      for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.04), prop);
        b.position.set(Math.cos(a) * 0.1, 0, -Math.sin(a) * 0.1);
        b.rotation.y = a; p.add(b);
      }
      p.position.set(x * 0.31, 0.03, z * 0.31);
      props.push({ p, dir: x * z });
      grp.add(d, rim, p);
    }
    for (const a of [Math.PI / 4, -Math.PI / 4]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.035, 0.06), grey);
      arm.rotation.y = a; arm.position.y = -0.03; grp.add(arm);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.32), blue);
    canopy.position.set(0, 0.05, 0.02);
    const camB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.08), grey);
    camB.position.set(0, 0.07, -0.17); camB.rotation.x = 0.4;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12), duct);
    lens.rotation.x = Math.PI / 2 + 0.4; lens.position.set(0, 0.085, -0.22);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), orange);
    led.position.set(0, 0.06, 0.2);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), orange);
    ant.position.set(0, 0.14, 0.2); ant.rotation.x = -0.6;
    grp.add(canopy, camB, lens, led, ant);
    scene.add(grp);

    // two trails from the back ducts, thin strips in the screen plane that fade out
    const M = 140;
    const trails = [0, 1].map(() => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 6), 3).setUsage(THREE.DynamicDrawUsage));
      const col = new Float32Array(M * 8);
      for (let j = 0; j < M; j++) {
        const u = j / (M - 1), a = (1 - u) ** 1.7 * 0.9;
        const r = 0.62 - u * 0.45, g = 0.8 - u * 0.45, b = 1;
        col.set([r, g, b, a, r, g, b, a], j * 8);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
      const idx = [];
      for (let j = 0; j < M - 1; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });

    // ---- the path: built from where the head's text sits, so it flies
    // around "FPV" and over the gap, not through the words ----
    let curve = null, W = 0, H = 0, size = 80, yEnd = 0;
    const head = sec.querySelector('.sh'), h2 = head?.querySelector('h2'), lede = head?.querySelector('p');
    const rel = (el) => { const a = el.getBoundingClientRect(), b = sec.getBoundingClientRect(); return { l: a.left - b.left, r: a.right - b.left, t: a.top - b.top, b: a.bottom - b.top }; };
    const V = (x, y) => new THREE.Vector3(x, -y, 0);
    function layout() {
      W = sec.clientWidth;
      if (!W || !head || !h2) return;
      const hb = rel(head), hh = rel(h2), lp = lede ? rel(lede) : hb;
      const ph = phone();
      size = ph ? 34 : 70;
      // the canvas covers the top of the section down to just under the head
      H = Math.round(hb.b + (ph ? 30 : 60));
      sky.style.height = `${H}px`; sky.style.bottom = 'auto';
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ph ? 2 : 1.5));
      renderer.setSize(W, H, false);
      const z = (H / 2) / Math.tan((15 * Math.PI) / 180);
      cam.aspect = W / H; cam.position.set(W / 2, -H / 2, z); cam.lookAt(W / 2, -H / 2, 0);
      cam.near = z * 0.2; cam.far = z * 3;
      cam.updateProjectionMatrix();
      const top = hh.t, mid = (hh.t + hh.b) / 2;
      let pts;
      const link = head.querySelector('.sh-x');
      const lk = link ? rel(link) : { l: W, t: hb.b };
      if (ph) {
        // phone: in from the left over "FPV", a small dip in the space beside it
        // (above the YouTube link), out to the right
        const gapX = hh.r + (W - hh.r) * 0.45;
        pts = [V(-90, top - 34), V(hh.l + 60, top - 40), V(gapX, Math.min(lk.t - 26, top + 6)), V(W - 30, top - 30), V(W + 90, top - 50)];
      } else {
        // PC: over "FPV", along above the text, a dip into the open space
        // between the text and the YouTube link, and out to the right
        const dipX = lp.r + (lk.l - lp.r) * 0.5;
        pts = [V(-160, top - 30), V(hh.l + (hh.r - hh.l) * 0.5, top - 58), V(lp.r - 60, top - 40), V(dipX, mid + 4), V(lk.l + 30, top - 34), V(W + 180, top - 74)];
      }
      curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      yEnd = hb.b;
    }

    // scroll: the drone crosses while the head moves from the bottom of the
    // screen to near the top. It glides to its place, so it never jumps.
    let p = 0, pv = 0;
    const target = () => {
      const vh = innerHeight, top = sec.getBoundingClientRect().top;
      const start = vh * 1.0, end = vh * 0.12 - yEnd;
      return (start - top) / (start - end);
    };

    const _T = new THREE.Vector3(), _S = new THREE.Vector3(), _N = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1);
    const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.55);
    const _P = new THREE.Vector3(), _A = new THREE.Vector3(), _B = new THREE.Vector3(), _W = new THREE.Vector3(), _Q = new THREE.Vector3();
    const angle = (u) => { const tg = curve.getTangentAt(Math.max(0, Math.min(1, u))); return Math.atan2(tg.y, tg.x); };
    const len = () => curve.getLength();

    function frame(now) {
      if (!curve) return;
      const tp = R.reduce ? 0.42 : Math.max(-0.05, Math.min(1.05, target()));
      const k = R.reduce ? 1 : 0.08;
      pv = (tp - p) * k;
      p += pv;
      const u = Math.max(0, Math.min(1, p));
      const on = p > 0.001 && p < 0.999;
      grp.visible = on; trails.forEach((t) => { t.visible = on; });
      if (!on) { renderer.render(scene, cam); return; }

      // bank: lean into the turn, from how fast the heading changes. Gentle, no rolls.
      const L = len(), du = 90 / L;
      let turn = angle(u + du) - angle(u - du);
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      const bank = Math.max(-0.42, Math.min(0.42, -turn * 1.1));

      curve.getPointAt(u, _P);
      _T.copy(curve.getTangentAt(u)).normalize();
      _S.crossVectors(_T, _Z).normalize();
      const c = Math.cos(bank), s = Math.sin(bank);
      _A.copy(_S).multiplyScalar(c).addScaledVector(_Z, s);   // side, banked
      _N.copy(_Z).multiplyScalar(c).addScaledVector(_S, -s);  // up, banked
      _M.makeBasis(_A, _N, _B.copy(_T).negate());
      grp.quaternion.setFromRotationMatrix(_M).multiply(_qx);
      const bob = R.reduce ? 0 : Math.sin(now / 520) * 0.05 + Math.sin(now / 1330) * 0.03;
      grp.scale.setScalar(size);
      grp.position.copy(_P).addScaledVector(_Z, size * 0.4);
      grp.position.y += bob * size;
      for (const pr of props) pr.p.rotation.y += pr.dir * 0.9;

      // trails: back along the path, a long way, fading out
      const back = Math.min(u, (phone() ? 520 : 1100) / L);
      const wid = phone() ? 1.1 : 1.7;
      trails.forEach((tr, side) => {
        const pos = tr.geometry.attributes.position.array;
        const off = (side ? 1 : -1) * 0.31 * size;
        let px = 0, py = 0;
        for (let j = 0; j < M; j++) {
          const uj = u - (back * j) / (M - 1);
          curve.getPointAt(Math.max(0, uj), _P);
          const tg = curve.getTangentAt(Math.max(0, uj));
          _Q.crossVectors(tg, _Z).normalize();
          // the bank eases out along the trail
          const cb = Math.cos(bank * (1 - j / M));
          const x = _P.x + _Q.x * off * cb - _T.x * size * 0.28 * (j === 0 ? 1 : 1);
          const y = _P.y + _Q.y * off * cb - _T.y * size * 0.28 + (j === 0 ? bob * size : 0);
          if (j === 0) { px = x + tg.x; py = y + tg.y; }
          _W.set(px - x, py - y, 0);
          if (_W.lengthSq() < 1e-6) _W.set(1, 0, 0);
          _W.normalize();
          const ww = wid * (1 - (j / M) * 0.6);
          pos.set([x - _W.y * ww, y + _W.x * ww, 0, x + _W.y * ww, y - _W.x * ww, 0], j * 6);
          px = x; py = y;
        }
        tr.geometry.attributes.position.needsUpdate = true;
      });
      renderer.render(scene, cam);
    }

    layout();
    if ('ResizeObserver' in window) new ResizeObserver(() => { layout(); frame(performance.now()); }).observe(sec);
    document.fonts?.ready.then(layout);
    R.onLang.push(() => requestAnimationFrame(layout));

    if (R.reduce) {
      // no flying: draw it once, parked beside "FPV"
      p = 0.42; frame(0);
      return;
    }
    let vis = false, raf = 0;
    const loop = (now) => { raf = vis ? requestAnimationFrame(loop) : 0; frame(now); };
    new IntersectionObserver(([e]) => {
      vis = e.isIntersecting;
      if (vis && !raf) { p = Math.max(-0.05, Math.min(1.05, target())); raf = requestAnimationFrame(loop); }
    }, { rootMargin: '100px 0px' }).observe(sky);
  }
})();
