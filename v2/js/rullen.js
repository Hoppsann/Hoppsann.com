// =========================================
// RULLEN — page behaviour (the 3D ribbon lives in film.js)
// Shared by the front page and the Foto, Kode and Lab pages.
// Everything checks that its element exists first.
// =========================================
(() => {
  const $ = (id) => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer:fine)').matches;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const onLang = [];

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
    langBtn?.setAttribute('aria-checked', l === 'en');
    langBtn?.setAttribute('aria-label', l === 'en' ? 'Norsk' : 'English');
    $('dial')?.setAttribute('aria-label', t('Til toppen', 'Back to top'));
    try { localStorage.setItem(LKEY, l); } catch (e) { /* storage blocked */ }
    onLang.forEach((f) => f());
  };
  langBtn?.addEventListener('click', () => setLang(lang === 'en' ? 'no' : 'en'));

  // ---------- titles hop like the Hoppsann name, only while the pointer is on the letters ----------
  // Each text node becomes a hidden-for-eyes copy (for screen readers) + letter spans (aria-hidden).
  // Runs again after a language switch, since that replaces the heading's HTML.
  const hopTitles = () => {
    for (const h of document.querySelectorAll('h1:not(.hop), h2, h3')) {
      if (h.querySelector('.hopw')) continue;
      if (h.dataset.en !== undefined && h.dataset.no === undefined) h.dataset.no = h.innerHTML;
      let n = 0;
      const walk = (node) => {
        for (const c of [...node.childNodes]) {
          if (c.nodeType === 1) { walk(c); continue; }
          if (c.nodeType !== 3 || !c.data.trim()) continue;
          const frag = document.createDocumentFragment();
          const vh = document.createElement('span');
          vh.className = 'vh';
          vh.textContent = c.data.replace(/­/g, '');
          const vis = document.createElement('span');
          vis.setAttribute('aria-hidden', 'true');
          for (const part of c.data.split(/(\s+|­)/)) {
            if (!part) continue;
            if (/^(\s+|­)$/.test(part)) { vis.append(part); continue; }
            const w = document.createElement('span');
            w.className = 'hw';
            for (const ch of part) {
              const l = document.createElement('span');
              n++;
              l.className = 'hl' + (n % 3 === 0 ? ' t' : n % 2 ? ' o' : '');
              l.textContent = ch;
              w.append(l);
            }
            vis.append(w);
          }
          frag.append(vh, vis);
          c.replaceWith(frag);
        }
      };
      walk(h);
      const wrap = document.createElement('span');
      wrap.className = 'hopw';
      wrap.append(...h.childNodes);
      h.append(wrap);
    }
  };
  hopTitles();
  onLang.push(hopTitles);

  // ---------- frame counter dial: turns as you scroll, click for the top ----------
  const dial = $('dial');
  if (dial) {
    let svg = '';
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const long = i % 5 === 0;
      const r1 = 46, r2 = long ? 38 : 42;
      svg += `<line x1="${50 + Math.sin(a) * r1}" y1="${50 - Math.cos(a) * r1}" x2="${50 + Math.sin(a) * r2}" y2="${50 - Math.cos(a) * r2}" stroke="#2b2a27" stroke-width="${long ? 1.6 : 0.8}"/>`;
      if (long) svg += `<text x="${50 + Math.sin(a) * 31}" y="${50 - Math.cos(a) * 31 + 3}" font-size="8" text-anchor="middle" font-family="Familjen Grotesk, sans-serif" fill="${i === 0 ? '#e2361f' : '#2b2a27'}">${i}</text>`;
    }
    $('ticks').innerHTML = svg;
    const turn = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      dial.style.setProperty('--rot', (max > 0 ? -(scrollY / max) * 300 : 0) + 'deg');
    };
    addEventListener('scroll', turn, { passive: true });
    turn();
    dial.addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));
  }

  // ---------- on the first screen of the front page the big name is the logo ----------
  const heroEl = document.querySelector('.hero:not(.phead)');
  if (heroEl) {
    const topFlag = () => document.documentElement.classList.toggle('at-top', scrollY < heroEl.offsetHeight * 0.55);
    addEventListener('scroll', topFlag, { passive: true });
    topFlag();
  }

  // ---------- the top nav shows which part you are in ----------
  const navLinks = [...document.querySelectorAll('.top nav a[href^="#"]')];
  const parts = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if (parts.length) {
    let cur = null;
    const spy = () => {
      // the part that covers the line 40% down the screen
      const y = innerHeight * 0.4;
      let hit = null;
      for (const el of parts) { const r = el.getBoundingClientRect(); if (r.top <= y && r.bottom > y) hit = el; }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) hit = parts[parts.length - 1];
      if (hit === cur) return;
      cur = hit;
      for (const a of navLinks) {
        if (hit && a.getAttribute('href') === '#' + hit.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
    };
    addEventListener('scroll', spy, { passive: true });
    spy();
  }

  // ---------- ASCII ----------
  // Gradients, the face scan and the little animations are drawn as characters.
  // Brightness picks the character, the gradient picks its colour.
  const RAMP = ' .,:;-~=+*<>{}[]/#%&@';
  const rnd = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const pick = (v) => RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.round(v * (RAMP.length - 1))))];
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ramp = (stops, x) => {
    if (x <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (x <= stops[i][0]) {
        const [t0, a] = stops[i - 1], [t1, b] = stops[i], k = (x - t0) / (t1 - t0);
        return a.map((v, j) => v + (b[j] - v) * k);
      }
    }
    return stops[stops.length - 1][1];
  };
  const cellFor = () => (innerWidth < 900 ? { w: 6.6, h: 11, f: 10 } : { w: 7.8, h: 13, f: 12 });

  function asciiDraw(cv, cell, field) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = `500 ${cell.f}px ui-monospace, Menlo, Consolas, monospace`;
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

  // hero: a horizon drawn in characters, rising behind the bottom of the portrait.
  // Sub pages get the same horizon low in the corner.
  const HORIZON = [[0, [11, 40, 110, 0.15]], [0.36, [11, 79, 174, 0.55]], [0.54, [...hex('#46c2d6'), 0.85]], [0.63, [...hex('#eef6ff'), 1]], [0.655, [...hex('#ff8a4a'), 1]], [0.68, [...hex('#7fa2ff'), 0.9]], [0.78, [...hex('#2f5cff'), 0.6]], [0.93, [10, 30, 120, 0]], [1, [0, 0, 0, 0]]];
  const hero = $('hero'), heroCv = $('heroAscii'), hasMe = !!hero?.querySelector('.me');
  let mx = 0, my = 0;
  const heroField = () => {
    const w = heroCv.clientWidth, h = heroCv.clientHeight, phone = innerWidth < 900;
    let cx, cy, rx, ry;
    if (hasMe && phone) { cx = 0.55 * w; cy = 1.0 * h; rx = 1.05 * w; ry = 0.9 * h; }
    // desktop: a wide, flat planet whose bright rim sits low, under the chin and
    // shoulders, so the face stays clear
    else if (hasMe) { cx = 0.6 * w; cy = 1.3 * h; rx = 1.05 * w; ry = 0.82 * h; }
    else { cx = 0.8 * w; cy = 1.45 * h; rx = 0.55 * w; ry = 1.1 * h; }
    cx += mx; cy += my;
    const a = (-4 * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    // phone: a flatter horizon under the face, so the portrait stays clean
    const flat = hasMe && phone;
    // phone: the horizon starts where the portrait has faded out, so the
    // characters never cover the face; the calm inside is under the text
    const me = hero.querySelector('.me');
    const span = 0.26 * h;
    // on short phones the text starts higher up: keep the bright rim above the name
    const y0 = flat ? Math.min(me.offsetTop + me.offsetHeight * 0.97, hero.querySelector('.hin').offsetTop - span * 0.4) - span * 0.3 : 0;
    return (x, y, n) => {
      const dx = x - cx, dy = y - cy;
      const u = (dx * ca - dy * sa) / rx, v = (dx * sa + dy * ca) / ry;
      const q = (x - 0.5 * w - mx) / w;
      const r = flat ? Math.max(0, 0.93 - ((y - y0 - my) / span) * 0.93 + 0.3 * q * q) : Math.sqrt(u * u + v * v);
      if (r > 0.93) return null;
      const c = ramp(HORIZON, r);
      const lum = ((0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255) * c[3];
      // the outer haze thins out into single characters, so the band reads as one calm line
      if (r > 0.7 && rnd(n * 1.73) < (r - 0.7) * 3.2) return null;
      const ch = pick(Math.abs(lum + rnd(n) * 0.12));
      const k = r < 0.6 ? (flat ? 0.25 + r : 0.45 + r * 0.9) : 1;   // calmer inside the planet, so text on it stays readable
      return [c[0], c[1], c[2], Math.min(1, c[3] + 0.1) * Math.min(1, k), ch];
    };
  };
  let heroQueued = false;
  const drawHero = () => { heroQueued = false; if (heroCv) asciiDraw(heroCv, cellFor(), heroField()); };
  const queueHero = () => { if (!heroQueued) { heroQueued = true; requestAnimationFrame(drawHero); } };
  if (hero && heroCv && !reduce && fine) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      mx = ((e.clientX - r.left) / r.width - 0.5) * 40;
      my = ((e.clientY - r.top) / r.height - 0.5) * 30;
      queueHero();
    });
  }

  // contact: the same horizon as the hero, low at the bottom, rim just above the last line
  const planet = $('planetAscii');
  const drawPlanet = () => {
    if (!planet) return;
    const w = planet.clientWidth, h = planet.clientHeight;
    const base = planet.parentElement.querySelector('.base');
    const yRim = (base ? base.offsetTop : h) - 90;
    const span = Math.min(300, h * 0.42);
    const y0 = yRim - span * 0.3;
    asciiDraw(planet, cellFor(), (x, y, n) => {
      if (y < y0 || y > yRim + 70) return null;
      const q = (x - 0.62 * w) / w;
      const r = Math.max(0, 0.93 - ((y - y0) / span) * 0.93 + 0.55 * q * q);
      if (r > 0.93) return null;
      if (r > 0.7 && rnd(n * 1.73) < (r - 0.7) * 3.2) return null;
      const c = ramp(HORIZON, r);
      const lum = ((0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255) * c[3];
      // under the rim it fades out before the last line, so the text there stays clean
      const k = Math.max(0, Math.min(1, 1 - (y - yRim - 6) / 64));
      return [c[0], c[1], c[2], Math.min(1, c[3] + 0.1) * k * 0.85, pick(Math.abs(lum + rnd(n) * 0.12))];
    });
  };

  // copy the email address
  for (const b of document.querySelectorAll('button[data-copy]')) {
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); } catch (e) { location.href = 'mailto:' + b.dataset.copy; return; }
      b.textContent = t('Kopiert', 'Copied');
      setTimeout(() => { b.textContent = t('Kopier', 'Copy'); }, 1800);
    });
  }

  // a warm glow in the top corner of a dark section
  const drawGlow = (cv) => {
    const w = cv.clientWidth, h = cv.clientHeight;
    asciiDraw(cv, cellFor(), (x, y, n) => {
      const dx = (x - w * 0.92) / (w * 0.55), dy = (y + h * 0.05) / (h * 0.55);
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r > 1) return null;
      const c = ramp([[0, [...hex('#b9ccff'), 0.9]], [0.35, [...hex('#2f5cff'), 0.7]], [0.7, [...hex('#13287a'), 0.45]], [1, [5, 10, 40, 0]]], r);
      if (rnd(n * 2.3) > 0.55 + (1 - r) * 0.4) return null;
      return [c[0], c[1], c[2], c[3] * 0.38, pick((1 - r) * 0.8 + rnd(n) * 0.15)];
    });
  };

  // ---------- the moving pictures in Verksted (and the FPV screens) ----------
  // Each one draws a frame from a time value. They only run while on screen.
  // These are drawn as pixels and shapes, not characters.
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const prep = (cv) => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return null;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    return { g, w, h };
  };
  // draw a small image (cols x rows, one colour per cell) scaled up to the canvas
  const buf = document.createElement('canvas');
  function blockDraw(cv, cols, rows, field, smooth) {
    const P = prep(cv);
    if (!P) return;
    buf.width = cols; buf.height = rows;
    const bg = buf.getContext('2d');
    const img = bg.createImageData(cols, rows), d = img.data;
    for (let r = 0, n = 0; r < rows; r++) for (let c = 0; c < cols; c++, n++) {
      const v = field(c, r, n);
      if (!v) continue;
      d[n * 4] = v[0]; d[n * 4 + 1] = v[1]; d[n * 4 + 2] = v[2]; d[n * 4 + 3] = v[3] * 255;
    }
    bg.putImageData(img, 0, 0);
    P.g.imageSmoothingEnabled = !!smooth;
    P.g.drawImage(buf, 0, 0, P.w, P.h);
  }
  const anims = new Map();
  const ANIM = {
    // Gaussian splatting: a cloud of soft, stretched, see-through blobs that
    // together make a shape, turning slowly, drawn back to front
    splat(cv) {
      const N = 150, cols = [hex('#2fe0c8'), hex('#f07aa6'), hex('#ffb27a'), hex('#eef4ff'), hex('#4f7cff')];
      const S = Array.from({ length: N }, (_, i) => {
        // points on a lumpy sphere (a stone, a bush), a few loose ones outside
        const u = rnd(i + 1) * 2 - 1, t = rnd(i + 7) * Math.PI * 2, rr = 0.62 + 0.18 * rnd(i + 13) + (i % 11 === 0 ? 0.3 : 0);
        const q = Math.sqrt(1 - u * u);
        return { x: q * Math.cos(t) * rr, y: u * rr * 0.85, z: q * Math.sin(t) * rr, s: 0.06 + rnd(i + 19) * 0.09, a: rnd(i + 23) * Math.PI, e: 0.3 + rnd(i + 29) * 0.5, c: cols[Math.floor(rnd(i + 31) * (u > 0.2 ? 4 : 5))] };
      });
      return (tm) => {
        const P = prep(cv);
        if (!P) return;
        const { g, w, h } = P, yaw = tm * 0.00025, cy = Math.cos(yaw), sy = Math.sin(yaw), R = Math.min(w, h) * 0.42;
        const pts = S.map((p) => ({ p, x: p.x * cy + p.z * sy, z: -p.x * sy + p.z * cy })).sort((a, b) => a.z - b.z);
        g.globalCompositeOperation = 'lighter';
        for (const { p, x, z } of pts) {
          const k = 1 / (1.6 - z * 0.5), px = w / 2 + x * R * k, py = h / 2 - p.y * R * k, rad = p.s * R * k * 1.4;
          g.save();
          g.translate(px, py); g.rotate(p.a + yaw * 0.5); g.scale(1, p.e);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
          const al = 0.22 + 0.25 * (z + 1) / 2;
          gr.addColorStop(0, `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${al})`);
          gr.addColorStop(1, `rgba(${p.c[0]},${p.c[1]},${p.c[2]},0)`);
          g.fillStyle = gr;
          g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.fill();
          g.restore();
        }
        g.globalCompositeOperation = 'source-over';
      };
    },
    // rigid bodies: boxes fall, land and stack, then the pile is cleared
    boxes(cv) {
      let boxes = [], next = 0, off = null;
      const U = 8;   // one grid unit in px
      const fills = ['#2f5cff', '#e3e1db', '#4f7cff', '#ff6a2b', '#1d3fc4', '#c9c7c1'];
      const run = (tm) => {
        const cols = Math.floor(cv.clientWidth / U), rows = Math.floor(cv.clientHeight / U) - 1;
        const ground = new Array(cols).fill(rows);
        if (tm > next) {
          const bw = 4 + Math.floor(rnd(tm) * 6), bh = 3 + Math.floor(rnd(tm + 1) * 4);
          boxes.push({ x: Math.floor(rnd(tm + 2) * Math.max(1, cols - bw)), y: -bh, w: bw, h: bh, v: 0, rest: false, f: fills[boxes.length % fills.length] });
          next = tm + 650;
        }
        for (const b of boxes) {
          if (b.rest) for (let i = b.x; i < b.x + b.w; i++) ground[i] = Math.min(ground[i], Math.round(b.y));
        }
        for (const b of boxes) {
          if (b.rest) continue;
          b.v = Math.min(1.6, b.v + 0.12);
          let floor = rows;
          for (let i = b.x; i < b.x + b.w; i++) floor = Math.min(floor, ground[i]);
          b.y += b.v;
          if (b.y + b.h >= floor) { b.y = floor - b.h; b.rest = true; for (let i = b.x; i < b.x + b.w; i++) ground[i] = b.y; }
        }
        if (Math.min(...ground) < 4) boxes = [];
        return rows;
      };
      return (tm) => {
        // skip ahead so the card never starts empty
        if (off === null) {
          if (!cv.clientWidth) return;
          let t = 0;
          while (t < 15000 && boxes.filter((b) => b.rest).length < 8) { run(t); t += 50; }
          off = t - tm;
        }
        const rows = run(tm + off);
        const P = prep(cv);
        if (!P) return;
        const { g, w } = P;
        g.fillStyle = 'rgba(244,243,239,.35)';
        g.fillRect(0, rows * U, w, 1);
        for (const b of boxes) {
          const x = b.x * U + 1, y = b.y * U + 1, bw = b.w * U - 2, bh = b.h * U - 2;
          g.fillStyle = b.f;
          g.beginPath(); g.roundRect(x, y, bw, bh, 3); g.fill();
          g.fillStyle = 'rgba(0,0,0,.18)';          // a little shade on the right and bottom
          g.fillRect(x + bw - 4, y + 3, 4, bh - 3); g.fillRect(x + 3, y + bh - 4, bw - 3, 4);
        }
      };
    },
    // local AI: a picture comes out of the noise, like a diffusion model
    diffuse(cv) {
      let lum = null;
      const S = 64;
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = S;
        const g = c.getContext('2d');
        const s = Math.max(S / im.width, S / im.height);
        g.drawImage(im, (S - im.width * s) / 2, (S - im.height * s) / 2 - S * 0.08, im.width * s, im.height * s);
        const d = g.getImageData(0, 0, S, S).data;
        lum = new Float32Array(S * S);
        for (let i = 0; i < lum.length; i++) lum[i] = d[i * 4] / 255;
      };
      im.src = '/v2/img/meg-800.webp';
      return (tm) => {
        if (!lum) return;
        const cyc = (tm % 9000) / 9000;
        const noise = Math.max(0, 1 - cyc * 1.6) ** 1.5;      // 1 = pure noise, 0 = done
        const f = Math.floor(tm / 90);
        blockDraw(cv, S, S, (c, r, n) => {
          const v = Math.max(0, Math.min(1, lum[n] * (1 - noise) + rnd(n + f * 131) * noise));
          const col = ramp([[0, [8, 12, 30, 1]], [0.6, [...hex('#7d9dff'), 1]], [1, [...hex('#eef4ff'), 1]]], v);
          return [col[0], col[1], col[2], 1];
        }, false);
      };
    },
    // analog FPV video with no signal: grey snow and a rolling band
    static(cv) {
      return (tm) => {
        const cols = 120, rows = 75, band = ((tm * 0.03) % (rows * 1.4)) - rows * 0.2;
        const f = Math.floor(tm / 70);
        blockDraw(cv, cols, rows, (c, r, n) => {
          const b = Math.exp(-(((r - band) / 6) ** 2));
          const v = rnd(n * 1.37 + f * 0.731) * 0.7 + b * 0.3;
          return [200 * v, 210 * v, 215 * v, 0.12 + v * 0.2];
        }, false);
      };
    },
  };

  // the 3D scan of my head: a shaded depth render of the point cloud
  function faceAnim(cv) {
    let pts = null, yaw = Math.PI, pitch = -0.08, drag = null, auto = true, swing = 0;
    fetch('/v2/data/face.bin').then((r) => r.arrayBuffer()).then((b) => { pts = new Int16Array(b); });
    cv.style.touchAction = 'pan-y';
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; auto = false; swing = 0; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.012; pitch = Math.max(-0.7, Math.min(0.7, drag.pitch + (e.clientY - drag.y) * 0.008)); });
    const up = () => { drag = null; setTimeout(() => { if (!drag) auto = true; }, 2500); };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    let last = 0;
    return (tm) => {
      if (!pts) return;
      // the scan looks down -z: swing around the front, slowly
      if (auto && !reduce) { swing += Math.min(50, tm - last) * 0.0006; yaw += (Math.PI + 0.75 * Math.sin(swing) - yaw) * 0.08; }
      last = tm;
      // the scan as it is: a cloud of points, brighter the closer they are
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d');
      const img = g.createImageData(W, H), d = img.data;
      const zb = new Float32Array(W * H).fill(-9);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sc = Math.min(W, H) * 0.5 * 0.86;
      const n = pts.length / 6, q = 1 / 32767;
      const dot = Math.max(2, Math.round(Math.min(W, H) / 300));
      for (let i = 0; i < n; i++) {
        const o = i * 6;
        const x = pts[o] * q, y = pts[o + 1] * q, z = pts[o + 2] * q;
        if (y < -0.88) continue;
        const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
        const y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
        const t = Math.max(0, Math.min(1, (z2 + 0.95) / 1.85));
        const l = t * t;
        const col = l < 0.45 ? mix(FD, FM, l / 0.45) : mix(FM, FH, (l - 0.45) / 0.55);
        const px = Math.floor(W / 2 + x1 * sc), py = Math.floor(H / 2 - y1 * sc);
        for (let dy = 0; dy < dot; dy++) for (let dx = 0; dx < dot; dx++) {
          const X = px + dx, Y = py + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const k = Y * W + X;
          if (z2 <= zb[k]) continue;
          zb[k] = z2;
          d[k * 4] = col[0]; d[k * 4 + 1] = col[1]; d[k * 4 + 2] = col[2]; d[k * 4 + 3] = 90 + 165 * t;
        }
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.putImageData(img, 0, 0);
    };
  }
  const FD = hex('#1a2c7a'), FM = hex('#3d66f0'), FH = hex('#f2f5ff');

  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
    for (const e of es) { const a = anims.get(e.target); if (a) a.on = e.isIntersecting; }
  }, { rootMargin: '100px' }) : null;
  for (const cv of document.querySelectorAll('canvas[data-ascii], canvas[data-face]')) {
    const kind = cv.dataset.ascii;
    if (kind === 'glow') continue;
    const fn = cv.hasAttribute('data-face') ? faceAnim(cv) : ANIM[kind]?.(cv);
    if (!fn) continue;
    anims.set(cv, { fn, on: !io });
    io?.observe(cv);
  }
  let lastT = 0;
  const loop = (tm) => {
    requestAnimationFrame(loop);
    if (tm - lastT < (innerWidth < 900 ? 90 : 50)) return;   // 10-20 fps is plenty for characters
    lastT = tm;
    for (const a of anims.values()) if (a.on) a.fn(tm);
  };
  let looping = false;
  const startLoop = () => {
    if (looping || !anims.size) return;
    if (reduce) { for (const a of anims.values()) a.fn(1000); setTimeout(() => { for (const a of anims.values()) a.fn(2000); }, 800); }
    else { looping = true; requestAnimationFrame(loop); }
  };
  startLoop();
  // a section script adds its own animated canvas: fn(timeMs) draws one frame
  const addAnim = (cv, fn) => {
    anims.set(cv, { fn, on: !io });
    io?.observe(cv);
    if (reduce) { fn(1000); return; }
    startLoop();
  };
  const removeAnim = (cv) => { anims.delete(cv); io?.unobserve(cv); };

  const redrawAscii = () => {
    drawHero(); drawPlanet();
    for (const cv of document.querySelectorAll('canvas[data-ascii="glow"]')) drawGlow(cv);
  };
  onLang.push(redrawAscii);   // the text height changes, and the horizon sits just above the name
  document.fonts?.ready.then(redrawAscii);
  redrawAscii();
  let rw = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; redrawAscii(); } });

  // ---------- lightbox ----------
  const lb = $('lb'), lbImg = $('lbImg'), lbN = $('lbN');
  let list = [], idx = 0;
  const show = () => { lbImg.src = list[idx].big; lbImg.alt = list[idx].alt || ''; lbN.textContent = `${idx + 1} / ${list.length}`; };
  const open = (l, i) => { if (!lb) return; list = l; idx = i; show(); if (lb.showModal) lb.showModal(); };
  const step = (d) => { idx = (idx + d + list.length) % list.length; show(); };
  if (lb) {
    $('lbX').onclick = () => lb.close();
    $('lbP').onclick = () => step(-1);
    $('lbNx').onclick = () => step(1);
    lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
  }

  // ---------- photos ----------
  const own = (n, alt) => ({ small: `/v2/img/${n}-800.webp`, big: `/v2/img/${n}-1600.webp`, alt });
  const SETS = {
    ir: [own('opera-maake', 'Operaen med en måke, infrarødt'), own('deichman', 'Deichman bibliotek, infrarødt'), own('tarn', 'To betongtårn mot svart himmel'), own('opera', 'Operaen fra vannet, infrarødt'), own('betong', 'Betongbalkonger, infrarødt')],
    farger: [own('rosa-skog', 'Rosa skog sett nedenfra'), own('furu', 'Furu på berg med rosa lyng'), own('vintertre', 'Hvitt tre mot dyp blå himmel'), own('vindmolle', 'Vindmølle over turkis landskap')],
    varme: [own('fyr', 'Fyrtårn mot blå himmel'), own('uthus', 'Rødt uthus ved en sti'), own('ku', 'Ku som beiter'), own('innsjo', 'Furuholme som speiler seg i vannet'), own('murbygg', 'Murbygård'), own('skyskraper', 'Skyskraper over gammel murfasade')],
  };
  for (const el of document.querySelectorAll('[data-set]')) {
    const set = SETS[el.dataset.set];
    if (!set) continue;
    el.innerHTML = set.map((p, i) => `<button type="button" data-i="${i}" aria-label="${esc(p.alt)}"><img src="${p.small}" alt="" loading="lazy" decoding="async"></button>`).join('');
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(set, +b.dataset.i); });
    const label = $(el.dataset.set + 'N');
    if (label) { const f = () => { label.textContent = t(`${set.length} bilder`, `${set.length} photos`); }; f(); onLang.push(f); }
  }
  const ownCount = Object.values(SETS).reduce((a, s) => a + s.length, 0);

  // every photo from the old gallery
  let photos = [], shownN = 0;
  const all = $('allPhotos'), moreBtn = $('moreBtn'), shownEl = $('shown'), photoN = $('photoN');
  const updateShown = () => {
    if (shownEl && photos.length) shownEl.textContent = t(`${shownN} av ${photos.length} bilder`, `${shownN} of ${photos.length} photos`);
    if (photoN && photos.length) photoN.textContent = t(`${photos.length + ownCount} bilder i alt`, `${photos.length + ownCount} photos in all`);
  };
  onLang.push(updateShown);
  const more = (n) => {
    const next = photos.slice(shownN, shownN + n);
    all.insertAdjacentHTML('beforeend', next.map((p, i) => `<button type="button" data-i="${shownN + i}" aria-label="${esc(t('Bilde', 'Photo') + ' ' + (shownN + i + 1))}"><img src="${p.small}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${p.big}'"></button>`).join(''));
    shownN += next.length;
    if (moreBtn) moreBtn.hidden = shownN >= photos.length;
    updateShown();
  };
  if (all || photoN) {
    fetch('/data/photos.json').then((r) => r.json()).then((d) => {
      photos = (d.photos || []).map((p) => ({ small: p.thumb || '/img/gallery/thumbs/' + p.src.split('/').pop().replace(/\.[^.]+$/, '') + '.webp', big: p.src, alt: '' }));
      if (all) more(innerWidth < 900 ? 18 : 36); else updateShown();
    }).catch(() => {});
    all?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(photos, +b.dataset.i); });
    moreBtn?.addEventListener('click', () => more(36));
  }

  // ---------- code from GitHub ----------
  const repoList = $('repos'), repoN = $('repoN');
  const COLORS = { JavaScript: '#e0c834', TypeScript: '#3178c6', HTML: '#e34c26', CSS: '#663399', Python: '#3572A5', 'C#': '#178600' };
  const HIDE = ['Hoppsann.com'];
  let repos = null;
  const CK = 'hoppsann-repos-v2';
  function renderCode() {
    if (!repos) return;
    const rows = repos.filter((r) => !HIDE.includes(r.name));
    if (repoN) repoN.textContent = t(`${rows.length} offentlige repoer`, `${rows.length} public repos`);
    if (!repoList) return;
    repoList.innerHTML = rows.map((r) => {
      const live = r.homepage;
      return `<a href="${esc(live || r.html_url)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b><span class="ln m">${r.language ? `<i style="--c:${COLORS[r.language] || '#888'}"></i>${esc(r.language)}` : ''}${live ? (r.language ? ' · ' : '') + t('i drift', 'live') : ''}</span>${r.description ? `<p>${esc(r.description)}</p>` : ''}</a>`;
    }).join('');
  }
  onLang.push(renderCode);
  const keep = (l) => l.filter((r) => !r.fork).sort((a, b) => (b.pushed_at || '').localeCompare(a.pushed_at || ''));
  if (repoList || repoN) (async () => {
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

  // ---------- shared helpers for the section scripts (js/s-*.js) ----------
  // Those load after this file (defer keeps the order), so window.Rullen is ready.
  window.Rullen = {
    $, esc, reduce, fine, onLang,
    t: (no, en) => t(no, en), lang: () => lang,
    // ASCII engine: asciiDraw(canvas, cellFor(), (x, y, n) => [r, g, b, a, char])
    asciiDraw, cellFor, pick, ramp, hex, rnd, RAMP, blockDraw, prep,
    addAnim, removeAnim,
  };

  // ---------- start ----------
  let saved = null;
  try { saved = localStorage.getItem(LKEY); } catch (e) { /* ignore */ }
  if (saved === 'en') setLang('en');
})();
