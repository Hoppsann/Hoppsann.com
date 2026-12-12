// ========== 01 FOTO ==========
// Justified rows on /v2/foto/: every photo in a row gets the same height, the
// width follows its format, so rows have straight edges and nothing is cropped.
// Photos read left to right. rullen.js still fills the grids and runs the
// lightbox; this file only sizes what it puts there.
// Loaded with defer after rullen.js. Does nothing where there is no .grid.
(() => {
  const R = window.Rullen;
  const grids = [...document.querySelectorAll('.grid')];
  if (!R || !grids.length) return;

  // width / height of our own photos (the 800 px files), by name
  const OWN = { betong: 4 / 3, deichman: 3 / 4, furu: 3 / 4, fyr: 3 / 4, innsjo: 4 / 3, ku: 4 / 3, murbygg: 3 / 4, opera: 4 / 3, 'opera-maake': 4 / 3, 'rosa-skog': 3 / 4, skyskraper: 3 / 4, tarn: 3 / 4, uthus: 3 / 4, vindmolle: 4 / 3, vintertre: 3 / 4 };
  const ratios = new Map();           // file name without extension -> width / height
  const key = (src) => (src || '').split('/').pop().replace(/(-800|-1600)?\.[^.]+$/, '');
  for (const k in OWN) ratios.set(k, OWN[k]);

  const ratioOf = (img) => {
    const r = ratios.get(key(img.getAttribute('src')));
    if (r) return r;
    if (img.naturalWidth) return img.naturalWidth / img.naturalHeight;
    return 1;                         // a guess until it loads, then we lay out again
  };

  function layout(grid) {
    const items = [...grid.children].filter((b) => b.tagName === 'BUTTON');
    if (!items.length) return;
    grid.classList.add('jg');
    const W = grid.clientWidth - 1;  // a pixel of slack so rounding never wraps a row
    if (W <= 0) return;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const phone = innerWidth <= 900;
    const big = grid.classList.contains('big');
    const target = big ? (phone ? 190 : 360) : (phone ? 160 : 280);
    const rs = items.map((b) => {
      const img = b.querySelector('img');
      if (!ratios.has(key(img.getAttribute('src'))) && !img.complete) img.addEventListener('load', () => queue(grid), { once: true });
      return ratioOf(img);
    });
    // A set (.big) is complete, so its last row fills the width too. The long
    // "all photos" list grows with "Show more", so there the last row stays short.
    // Pick the row breaks that keep every row closest to the target height
    // (shortest path over break points). The last row may stay short instead
    // of stretching, but an almost empty last row costs extra, so three photos
    // never leave one alone on its own line.
    const n = rs.length, MAX = 9;
    const best = new Array(n + 1).fill(Infinity), from = new Array(n + 1).fill(0);
    best[0] = 0;
    for (let j = 1; j <= n; j++) {
      let sum = 0;
      for (let i = j - 1; i >= 0 && j - i <= MAX; i--) {
        sum += rs[i];
        const h = (W - gap * (j - i - 1)) / sum;
        let cost;
        if (j === n && h > target && !big) {
          const used = sum * target + gap * (j - i - 1);
          cost = 0.5 * ((W - used) / W * target) ** 2;
        } else cost = (h - target) ** 2;
        if (best[i] + cost < best[j]) { best[j] = best[i] + cost; from[j] = i; }
      }
    }
    for (let j = n; j > 0; j = from[j]) {
      const i = from[j];
      let sum = 0; for (let k = i; k < j; k++) sum += rs[k];
      const h = Math.min(j === n && !big ? target : Infinity, (W - gap * (j - i - 1)) / sum);
      for (let k = i; k < j; k++) { items[k].style.width = (rs[k] * h).toFixed(2) + 'px'; items[k].style.height = h.toFixed(2) + 'px'; }
    }
  }

  const pending = new Set();
  let raf = 0;
  function queue(g) {
    pending.add(g);
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; for (const x of pending) layout(x); pending.clear(); });
  }

  // sizes of the old gallery photos, so rows are right before the thumbnails load
  fetch('/data/photos.json').then((r) => r.json()).then((d) => {
    for (const p of d.photos || []) if (p.width && p.height) ratios.set(key(p.thumb || p.src), p.width / p.height);
    grids.forEach(queue);
  }).catch(() => {});

  for (const g of grids) {
    new MutationObserver(() => queue(g)).observe(g, { childList: true }); // "Show more" adds photos
    let w = 0;                        // only the width matters; our own sizing changes the height
    new ResizeObserver(() => { if (g.clientWidth !== w) { w = g.clientWidth; queue(g); } }).observe(g);
    queue(g);
  }
})();
