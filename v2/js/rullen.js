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

  // ---------- hero glow follows the pointer a little ----------
  const hero = $('hero');
  if (!reduce && fine) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      hero.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5) * 50 + 'px');
      hero.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5) * 30 + 'px');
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
