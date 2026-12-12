// =========================================
// RULLEN — hoppsann.com v2
// Film strip that unrolls as you scroll, language toggle,
// GitHub list, contact sheet and a small lightbox.
// =========================================
(() => {
  const $ = (id) => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- language ----------
  const LKEY = 'hoppsann-lang';
  let lang = 'no';
  const setLang = (l) => {
    lang = l;
    document.documentElement.lang = l === 'en' ? 'en' : 'no';
    for (const el of document.querySelectorAll('[data-en]')) {
      if (el.dataset.no === undefined) el.dataset.no = el.innerHTML;
      el.innerHTML = l === 'en' ? el.dataset.en : el.dataset.no;
    }
    for (const b of document.querySelectorAll('.lang button')) b.setAttribute('aria-pressed', b.dataset.l === l);
    try { localStorage.setItem(LKEY, l); } catch (e) { /* storage blocked */ }
    renderCode();
    updateShown();
  };
  document.querySelector('.lang').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) setLang(b.dataset.l);
  });
  const t = (no, en) => (lang === 'en' ? en : no);

  // ---------- film strip ----------
  const reel = $('reel');
  const stops = [...reel.querySelectorAll('.stop')];
  const f0 = $('f0'), f1 = $('f1'), f2 = $('f2'), mp = $('mp'), lamp = $('lamp'), tp = $('tp');
  let L = 0, ticking = false;

  const build = () => {
    const W = reel.clientWidth;
    const small = W < 700;
    const gx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gx')) + 20;
    const w = small ? 40 : 72;
    const xOf = (s) => (s.classList.contains('R') ? W - gx : gx);
    let d = `M${xOf(stops[0])} 0`;
    stops.forEach((s, i) => {
      const x = xOf(s), n = stops[i + 1], bottom = s.offsetTop + s.offsetHeight;
      if (!n) { d += ` V${bottom - 60}`; return; }
      const nx = xOf(n), y1 = bottom - 200, y2 = bottom + 20, k = small ? 70 : 110;
      d += ` V${y1} C${x} ${y1 + k} ${nx} ${y2 - k} ${nx} ${y2}`;
    });
    for (const p of [f0, f1, f2, mp]) p.setAttribute('d', d);
    f0.setAttribute('stroke-width', w);
    f1.setAttribute('stroke-width', w * 0.8);
    f1.setAttribute('stroke-dasharray', small ? '5 7' : '8 10');
    f2.setAttribute('stroke-width', w * 0.56);
    mp.setAttribute('stroke-width', w + 40);
    L = mp.getTotalLength();
    mp.style.strokeDasharray = L;
    // edge print, like the text on the rebate of a real negative
    let s = '', k = 1;
    while (s.length * (small ? 4.9 : 6.6) < L) { s += `HOPPSANN 400  ▸ ${String(k).padStart(2, '0')}A     `; k++; }
    tp.textContent = s;
    tp.parentNode.setAttribute('font-size', small ? 8 : 11);
    draw();
  };

  const draw = () => {
    ticking = false;
    if (!L) return;
    const r = reel.getBoundingClientRect();
    const p = reduce ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.62 - r.top) / r.height));
    mp.style.strokeDashoffset = L * (1 - p);
    const pt = mp.getPointAtLength(L * p);
    lamp.setAttribute('cx', pt.x);
    lamp.setAttribute('cy', pt.y);
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(draw); } }, { passive: true });
  const ro = new ResizeObserver(() => requestAnimationFrame(build));
  ro.observe(reel);

  // frame counter in the top bar
  const cnt = $('cnt');
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) cnt.textContent = e.target.dataset.n || '00A';
  }, { rootMargin: '-45% 0px -50% 0px' });
  stops.forEach((s) => io.observe(s));
  io.observe($('hero'));

  // hero glow follows the pointer a little
  const hero = $('hero');
  if (!reduce && matchMedia('(pointer:fine)').matches) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      hero.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5) * 40 + 'px');
      hero.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5) * 30 + 'px');
    });
  }

  // clock on the departure illustration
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

  // ---------- small photo sets under the featured frames ----------
  const own = (n, alt) => ({ small: `/v2/img/${n}-800.webp`, big: `/v2/img/${n}-1600.webp`, alt });
  const SETS = {
    ir: [own('opera', 'Operahuset fra vannet, infrarødt'), own('deichman', 'Deichman bibliotek, infrarødt'), own('tarn', 'To betongtårn mot svart himmel'), own('betong', 'Betongbalkonger, infrarødt')],
    farge: [own('furu', 'Furu på berg med rosa lyng'), own('vindmolle', 'Vindmølle over turkis landskap'), own('vintertre', 'Hvitt tre mot dyp blå himmel')],
  };
  for (const el of document.querySelectorAll('.mini')) {
    const set = SETS[el.dataset.set];
    el.style.gridTemplateColumns = `repeat(${set.length},minmax(0,1fr))`;
    el.innerHTML = set.map((p, i) => `<button type="button" data-i="${i}" aria-label="${esc(p.alt)}"><img src="${p.small}" alt="" loading="lazy"></button>`).join('');
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(set, +b.dataset.i); });
  }

  // ---------- contact sheet ----------
  const sheet = $('sheet'), moreBtn = $('moreBtn'), shown = $('shown');
  let photos = [own('fyr', 'Fyr mot blå himmel'), own('ku', 'Ku som beiter'), own('uthus', 'Rødt uthus ved en sti'), own('innsjo', 'Furuholme som speiler seg i vannet'), own('murbygg', 'Murbygård'), own('skyskraper', 'Skyskraper over gammel murfasade')];
  let count = 0;
  const updateShown = () => { if (photos.length) shown.textContent = t(`${count} av ${photos.length} bilder`, `${count} of ${photos.length} photos`); };
  const more = (n) => {
    const next = photos.slice(count, count + n);
    sheet.insertAdjacentHTML('beforeend', next.map((p, i) => `<button type="button" data-i="${count + i}" aria-label="${esc(p.alt || 'Bilde ' + (count + i + 1))}"><img src="${p.small}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${p.big}'"><span class="n m">${String(count + i + 1).padStart(3, '0')}</span></button>`).join(''));
    count += next.length;
    moreBtn.hidden = count >= photos.length;
    updateShown();
    requestAnimationFrame(build);
  };
  sheet.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(photos, +b.dataset.i); });
  moreBtn.addEventListener('click', () => more(24));
  fetch('/data/photos.json').then((r) => r.json()).then((d) => {
    photos = photos.concat((d.photos || []).map((p) => ({ small: p.thumb || '/img/gallery/thumbs/' + p.src.split('/').pop().replace(/\.[^.]+$/, '') + '.webp', big: p.src, alt: '' })));
  }).catch(() => {}).finally(() => more(14));

  // ---------- code from GitHub ----------
  const EXTRA = [
    { name: 'Imposter', homepage: 'https://imposter.hoppsann.com' },
  ];
  const OVERRIDES = { 'interactive-story': 'https://interactive-story.hoppsann.com' };
  const COLORS = { JavaScript: '#f1e05a', TypeScript: '#3178c6', HTML: '#e34c26', CSS: '#663399', Python: '#3572A5', Lua: '#000080', 'C#': '#178600', GDScript: '#355570' };
  const HIDE = ['Hoppsann.com'];
  let repos = null;
  const CK = 'hoppsann-repos-v2';
  const renderCode = () => {
    if (!repos) return;
    const el = $('code');
    const rows = EXTRA.concat(repos).filter((r) => !HIDE.includes(r.name)).map((r) => {
      const url = OVERRIDES[r.name] || r.homepage || r.html_url;
      const live = OVERRIDES[r.name] || r.homepage;
      return `<a href="${esc(url)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b><span class="ln m">${r.language ? `<i style="--c:${COLORS[r.language] || '#777'}"></i>${esc(r.language)}` : ''}${live ? ' · ' + t('live', 'live') : ''} ↗</span>${r.description ? `<p>${esc(r.description)}</p>` : ''}</a>`;
    });
    rows.push(`<a href="https://github.com/Hoppsann" target="_blank" rel="noopener"><b>github.com/Hoppsann</b><span class="ln m">${t('alt', 'all')} ↗</span></a>`);
    el.innerHTML = rows.join('');
    requestAnimationFrame(build);
  };
  const keep = (list) => list.filter((r) => !r.fork).sort((a, b) => (b.pushed_at || '').localeCompare(a.pushed_at || ''));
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
