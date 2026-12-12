// =========================================
// RULLEN — page behaviour (the 3D film lives in film.js)
// language switch, frame counter dial, tilting objects,
// GitHub list, light table and lightbox.
// =========================================
(() => {
  const $ = (id) => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer:fine)').matches;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- language ----------
  const LKEY = 'hoppsann-lang';
  let lang = 'no';
  const t = (no, en) => (lang === 'en' ? en : no);
  const langBtn = $('lang');
  const setLang = (l) => {
    lang = l;
    document.documentElement.lang = l;
    for (const el of document.querySelectorAll('[data-en]')) {
      if (el.dataset.no === undefined) el.dataset.no = el.innerHTML;
      el.innerHTML = l === 'en' ? el.dataset.en : el.dataset.no;
    }
    langBtn.setAttribute('aria-checked', l === 'en');
    langBtn.setAttribute('aria-label', l === 'en' ? 'Norsk' : 'English');
    $('dial').setAttribute('aria-label', t('Til toppen', 'Back to top'));
    try { localStorage.setItem(LKEY, l); } catch (e) { /* storage blocked */ }
    renderCode();
    updateShown();
  };
  langBtn.addEventListener('click', () => setLang(lang === 'en' ? 'no' : 'en'));

  // ---------- frame counter dial ----------
  let svg = '';
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const long = i % 5 === 0;
    const r1 = 46, r2 = long ? 38 : 42;
    svg += `<line x1="${50 + Math.sin(a) * r1}" y1="${50 - Math.cos(a) * r1}" x2="${50 + Math.sin(a) * r2}" y2="${50 - Math.cos(a) * r2}" stroke="#2b2a27" stroke-width="${long ? 1.6 : 0.8}"/>`;
    if (long) svg += `<text x="${50 + Math.sin(a) * 31}" y="${50 - Math.cos(a) * 31 + 3}" font-size="8" text-anchor="middle" font-family="Geist Mono, monospace" fill="${i === 0 ? '#e2361f' : '#2b2a27'}">${i}</text>`;
  }
  $('ticks').innerHTML = svg;
  const dial = $('dial');
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    dial.style.setProperty('--rot', (max > 0 ? -(scrollY / max) * 300 : 0) + 'deg');
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  dial.addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));

  // ---------- ASCII gradients ----------
  // The hero horizon and the contact planet are drawn as characters.
  // Brightness picks the character, the gradient picks its colour,
  // and the brightest band of the horizon spells out code.
  const RAMP = ' .,:;-~=+*<>{}[]/#%&@';
  const CODE = '<hoppsann/>{lager.ting()};';
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ramp = (stops, t) => {
    if (t <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const [t0, a] = stops[i - 1], [t1, b] = stops[i], k = (t - t0) / (t1 - t0);
        return a.map((v, j) => v + (b[j] - v) * k);
      }
    }
    return stops[stops.length - 1][1];
  };
  // r,g,b,alpha along the horizon, same stops as the old halftone
  const HORIZON = [[0, [11, 40, 110, 0.15]], [0.36, [11, 79, 174, 0.55]], [0.54, [...hex('#46c2d6'), 0.85]], [0.64, [...hex('#fff4e6'), 1]], [0.69, [...hex('#ffb07a'), 1]], [0.75, [...hex('#ff6b2c'), 0.95]], [0.83, [...hex('#e2361f'), 0.7]], [0.93, [120, 20, 10, 0]], [1, [0, 0, 0, 0]]];

  function asciiDraw(cv, cell, field) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = `500 ${cell.f}px "Geist Mono", ui-monospace, monospace`;
    g.textBaseline = 'top';
    let n = 0;
    for (let y = 0; y < h; y += cell.h) {
      for (let x = 0; x < w; x += cell.w, n++) {
        const c = field(x + cell.w / 2, y + cell.h / 2, n);
        if (!c || c[4] === ' ') continue;
        g.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${c[3].toFixed(2)})`;
        g.fillText(c[4], x, y);
      }
    }
  }

  const hero = $('hero'), heroCv = $('heroAscii'), dots = hero.querySelector('.dots');
  let mx = 0, my = 0;
  const heroField = () => {
    const cx = dots.offsetLeft + dots.offsetWidth / 2 + mx;
    const cy = dots.offsetTop + dots.offsetHeight / 2 + my;
    const rx = dots.offsetWidth / 2, ry = dots.offsetHeight / 2;
    const a = (5 * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    return (x, y, n) => {
      const dx = x - cx, dy = y - cy;
      const u = (dx * ca - dy * sa) / rx, v = (dx * sa + dy * ca) / ry;
      const t = Math.sqrt(u * u + v * v);
      if (t > 0.95) return null;
      const c = ramp(HORIZON, t);
      const lum = ((0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255) * c[3];
      // a little grain so the bands break up like print
      const j = lum + (Math.sin(n * 12.9898) * 43758.5453 % 1) * 0.12;
      const ch = t > 0.62 && t < 0.665 ? CODE[n % CODE.length] : RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.round(Math.abs(j) * (RAMP.length - 1))))];
      return [c[0], c[1], c[2], Math.min(1, c[3] + 0.1), ch];
    };
  };
  const cellFor = () => (innerWidth < 900 ? { w: 6.6, h: 11, f: 10 } : { w: 7.8, h: 13, f: 12 });
  let heroQueued = false;
  const drawHero = () => { heroQueued = false; asciiDraw(heroCv, cellFor(), heroField()); };
  const queueHero = () => { if (!heroQueued) { heroQueued = true; requestAnimationFrame(drawHero); } };

  const planet = $('planetAscii');
  const drawPlanet = () => {
    const w = planet.clientWidth, h = planet.clientHeight;
    asciiDraw(planet, cellFor(), (x, y, n) => {
      const dx = x / w - 0.5, dy = y / h - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy) * 2;
      if (r > 1) return null;
      // lit from the top right, darker toward the lower left limb
      const lit = Math.max(0, 0.55 + 0.6 * (dx - dy) - 0.35 * r * r);
      const k = Math.min(RAMP.length - 1, Math.round(lit * (RAMP.length - 1) + (Math.sin(n * 78.233) * 43758.5453 % 1) * 2));
      return [110, 30, 12, 0.55, RAMP[Math.max(0, k)]];
    });
  };

  const redrawAscii = () => { drawHero(); drawPlanet(); };
  document.fonts?.ready.then(redrawAscii);
  redrawAscii();
  let rw = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; redrawAscii(); } });

  // hero horizon follows the pointer a little
  if (!reduce && fine) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      mx = ((e.clientX - r.left) / r.width - 0.5) * 50;
      my = ((e.clientY - r.top) / r.height - 0.5) * 30;
      hero.style.setProperty('--mx', mx + 'px');
      hero.style.setProperty('--my', my + 'px');
      queueHero();
    });
  }

  // ---------- objects tilt toward the pointer ----------
  if (!reduce && fine) {
    for (const el of document.querySelectorAll('[data-tilt]')) {
      const sec = el.closest('section');
      sec.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / innerWidth;
        const y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
        el.style.setProperty('--ry', (x * 16).toFixed(2) + 'deg');
        el.style.setProperty('--rx', (-y * 12).toFixed(2) + 'deg');
      });
      sec.addEventListener('pointerleave', () => { el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); });
    }
  }

  // ---------- clock on the Neste gadget ----------
  const clock = $('clock');
  const tick = () => { const d = new Date(); clock.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  tick(); setInterval(tick, 30000);

  // ---------- lightbox ----------
  const lb = $('lb'), lbImg = $('lbImg'), lbN = $('lbN');
  let list = [], idx = 0;
  const show = () => { lbImg.src = list[idx].big; lbImg.alt = list[idx].alt || ''; lbN.textContent = `${idx + 1} / ${list.length}`; };
  const open = (l, i) => { list = l; idx = i; show(); if (lb.showModal) lb.showModal(); };
  const step = (d) => { idx = (idx + d + list.length) % list.length; show(); };
  $('lbX').onclick = () => lb.close();
  $('lbP').onclick = () => step(-1);
  $('lbNx').onclick = () => step(1);
  lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
  lb.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

  const own = (n, alt) => ({ small: `/v2/img/${n}-800.webp`, big: `/v2/img/${n}-1600.webp`, alt });
  const SETS = {
    ir: [own('opera-maake', 'Operaen med en måke, infrarødt'), own('deichman', 'Deichman bibliotek, infrarødt'), own('tarn', 'To betongtårn mot svart himmel'), own('opera', 'Operaen fra vannet, infrarødt'), own('betong', 'Betongbalkonger, infrarødt')],
    farge: [own('furu', 'Furu på berg med rosa lyng'), own('rosa-skog', 'Rosa skog'), own('vintertre', 'Hvitt tre mot dyp blå himmel'), own('vindmolle', 'Vindmølle over turkis landskap')],
  };
  for (const el of document.querySelectorAll('.prints')) {
    const set = SETS[el.dataset.set];
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(set, +b.dataset.i); });
  }

  // ---------- light table: strips of negatives ----------
  const glass = $('glass'), moreBtn = $('moreBtn'), shown = $('shown');
  let photos = [own('fyr', 'Fyr mot blå himmel'), own('ku', 'Ku som beiter'), own('uthus', 'Rødt uthus ved en sti'), own('innsjo', 'Furuholme som speiler seg i vannet'), own('murbygg', 'Murbygård'), own('skyskraper', 'Skyskraper over gammel murfasade'), own('vindmolle', 'Vindmølle i infrarødt'), own('opera', 'Operaen i infrarødt')];
  let count = 0;
  const per = () => (innerWidth < 900 ? 3 : 6);
  function updateShown() { if (photos.length) shown.textContent = t(`${count} av ${photos.length} bilder`, `${count} of ${photos.length} photos`); }
  const more = (rows) => {
    const n = per();
    let html = '';
    for (let r = 0; r < rows && count < photos.length; r++) {
      const next = photos.slice(count, count + n);
      const a = (Math.sin(count * 1.7) * 1.1).toFixed(2);
      html += `<div class="strip" style="--a:${a}deg">` + next.map((p, i) => `<button type="button" data-i="${count + i}" aria-label="${esc(p.alt || t('Bilde', 'Photo') + ' ' + (count + i + 1))}"><img src="${p.small}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${p.big}'"><span class="n m">${String(count + i + 1).padStart(2, '0')}A</span></button>`).join('') + '</div>';
      count += next.length;
    }
    glass.insertAdjacentHTML('beforeend', html);
    moreBtn.hidden = count >= photos.length;
    updateShown();
  };
  glass.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(photos, +b.dataset.i); });
  moreBtn.addEventListener('click', () => more(4));
  fetch('/data/photos.json').then((r) => r.json()).then((d) => {
    photos = photos.concat((d.photos || []).map((p) => ({ small: p.thumb || '/img/gallery/thumbs/' + p.src.split('/').pop().replace(/\.[^.]+$/, '') + '.webp', big: p.src, alt: '' })));
  }).catch(() => {}).finally(() => more(3));

  // ---------- code from GitHub ----------
  const EXTRA = [{ name: 'Imposter', homepage: 'https://imposter.hoppsann.com' }];
  const OVERRIDES = { 'interactive-story': 'https://interactive-story.hoppsann.com' };
  const COLORS = { JavaScript: '#e0c834', TypeScript: '#3178c6', HTML: '#e34c26', CSS: '#663399', Python: '#3572A5', Lua: '#000080', 'C#': '#178600', GDScript: '#355570' };
  const HIDE = ['Hoppsann.com'];
  let repos = null;
  const CK = 'hoppsann-repos-v2';
  function renderCode() {
    if (!repos) return;
    const rows = EXTRA.concat(repos).filter((r) => !HIDE.includes(r.name)).slice(0, 9).map((r) => {
      const live = OVERRIDES[r.name] || r.homepage;
      const url = live || r.html_url;
      return `<a href="${esc(url)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b><span class="ln m">${r.language ? `<i style="--c:${COLORS[r.language] || '#888'}"></i>${esc(r.language)}` : ''}${live ? (r.language ? ' · ' : '') + t('i drift', 'live') : ''} ↗</span>${r.description ? `<p>${esc(r.description)}</p>` : ''}</a>`;
    });
    $('code').innerHTML = rows.join('');
    $('repoN').textContent = t(`${rows.length} oppføringer`, `${rows.length} entries`);
  }
  const keep = (l) => l.filter((r) => !r.fork).sort((a, b) => (b.pushed_at || '').localeCompare(a.pushed_at || ''));
  (async () => {
    try {
      const c = JSON.parse(sessionStorage.getItem(CK));
      if (c && Date.now() - c.time < 600000) { repos = c.repos; return renderCode(); }
    } catch (e) { /* ignore */ }
    try {
      const r = await fetch('https://api.github.com/users/Hoppsann/repos?per_page=100&type=owner&sort=pushed', { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error(r.status);
      repos = keep(await r.json());
      try { sessionStorage.setItem(CK, JSON.stringify({ time: Date.now(), repos })); } catch (e) { /* ignore */ }
    } catch (e) {
      try { repos = keep((await (await fetch('/data/repos.json')).json()).repos || []); } catch (e2) { repos = []; }
    }
    renderCode();
  })();

  // ---------- start ----------
  let saved = null;
  try { saved = localStorage.getItem(LKEY); } catch (e) { /* ignore */ }
  if (saved === 'en') setLang('en');
})();
