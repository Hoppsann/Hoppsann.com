// ========== 05 OM MEG ==========
// Behaviour for this section only. Loaded with defer after rullen.js, so
// window.Rullen (language, ASCII engine, addAnim) is ready here.
// Check that elements exist first: the file also loads where the section is missing.
//
// The picture slot shows the VW Beetle drawn in characters, in the same
// ASCII style as the hero. The silhouette is painted once on a hidden canvas
// and sampled; the road under it rolls slowly and the hubcaps turn.
// Once a real photo (<img>) is put in the figure, CSS hides this canvas and
// nothing is drawn.
(() => {
  const R = window.Rullen;
  const cv = document.getElementById('omBoble');
  if (!R || !cv) return;
  const fig = cv.closest('figure');
  if (fig?.querySelector('img')) return;

  const setAria = () => cv.setAttribute('aria-label', R.t('VW Boble tegnet med tegn', 'VW Beetle drawn in characters'));
  setAria(); R.onLang.push(setAria);

  // ---- the silhouette, facing left, in a 1000 x 460 box, ground at y 430 ----
  const MW = 1000, MH = 460;
  const WHEELS = [[205, 352, 78], [790, 352, 78]];
  const body = (g) => {
    g.beginPath();
    g.moveTo(330, 205);
    g.bezierCurveTo(372, 100, 450, 52, 545, 52);    // windscreen into the round roof
    g.bezierCurveTo(690, 54, 800, 130, 870, 220);   // roof falls into the back
    g.bezierCurveTo(920, 280, 945, 310, 945, 340);  // engine lid
    g.lineTo(945, 335); g.lineTo(60, 335);
    g.bezierCurveTo(40, 290, 60, 240, 130, 222);    // nose
    g.bezierCurveTo(210, 204, 290, 214, 330, 205);  // round bonnet
    g.closePath(); g.fill();
    g.fillRect(260, 340, 460, 22);                  // running board
  };
  const fenders = (g) => {
    g.beginPath();                                  // front: a long teardrop
    g.moveTo(30, 362); g.bezierCurveTo(36, 240, 140, 222, 225, 228);
    g.bezierCurveTo(320, 236, 348, 300, 342, 362); g.lineTo(30, 362); g.closePath(); g.fill();
    g.beginPath();                                  // rear
    g.moveTo(652, 362); g.bezierCurveTo(648, 280, 700, 240, 790, 242);
    g.bezierCurveTo(900, 246, 965, 296, 968, 362); g.closePath(); g.fill();
  };
  const glass = (g) => {
    g.beginPath();                                  // front side window
    g.moveTo(375, 210); g.bezierCurveTo(410, 120, 470, 82, 545, 80); g.lineTo(575, 80); g.lineTo(575, 210); g.closePath(); g.fill();
    g.beginPath();                                  // rear side window
    g.moveTo(600, 82); g.bezierCurveTo(690, 90, 760, 140, 800, 210); g.lineTo(600, 210); g.closePath(); g.fill();
  };
  // R = body (with fenders), G = glass, B = fenders, so they get an outline
  const mask = document.createElement('canvas');
  mask.width = MW; mask.height = MH;
  const mg = mask.getContext('2d', { willReadFrequently: true });
  mg.globalCompositeOperation = 'lighter';
  mg.fillStyle = '#f00'; body(mg); fenders(mg);
  mg.globalCompositeOperation = 'source-over';
  mg.fillStyle = '#f00'; body(mg); fenders(mg);   // plain red, no overlap glow
  mg.globalCompositeOperation = 'lighter';
  mg.fillStyle = '#00f'; fenders(mg);
  mg.fillStyle = '#0f0'; glass(mg);
  const px = mg.getImageData(0, 0, MW, MH).data;
  const at = (x, y) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= MW || y >= MH) return 0;
    const i = (y * MW + x) * 4;
    return (px[i] > 127 ? 1 : 0) | (px[i + 1] > 127 ? 2 : 0) | (px[i + 2] > 127 ? 4 : 0);
  };

  const WHITE = [244, 246, 255], PALE = [176, 196, 255], DEEP = [96, 128, 255];
  const ORANGE = R.hex('#ff8a4a');

  const draw = (time) => {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    // a finer grid than the hero, so the curves of the car read
    const cell = innerWidth < 900 ? { w: 4.2, h: 7, f: 6.8 } : { w: 4.8, h: 8, f: 7.6 };
    const s = Math.min((w * 0.84) / MW, (h * 0.74) / MH);
    const road = h * 0.86, ox = (w - MW * s) / 2, oy = road - 430 * s;
    const roll = time * 0.03;                // the road rolls past, slowly
    const spin = -time * 0.003;
    const d = Math.max(cell.w, cell.h) / s;  // one cell, in model units
    R.asciiDraw(cv, cell, (x, y) => {
      const mx = (x - ox) / s, my = (y - oy) / s;
      // road: dashes that roll under the car, fading out to the sides
      if (Math.abs(y - road) < cell.h / 2) {
        const fade = 1 - Math.abs(x / w - 0.5) * 1.7;
        if (fade <= 0) return null;
        return [...PALE, fade * 0.8, Math.floor((x + roll) / cell.w) % 7 < 4 ? '-' : ' '];
      }
      if (y > road && y < road + cell.h * 1.6 && mx > 60 && mx < 940) return [...DEEP, 0.4, '.'];
      // wheels: a dark tyre and a hubcap that turns
      for (const [cx, cy, r] of WHEELS) {
        const dx = mx - cx, dy = my - cy, dd = Math.hypot(dx, dy);
        if (dd < r) {
          if (dd < r * 0.5) {
            const spoke = Math.cos((Math.atan2(dy, dx) + spin) * 3) > 0.55;
            return [...WHITE, 1, dd < r * 0.16 ? '@' : spoke ? '#' : '+'];
          }
          return [...PALE, dd > r * 0.86 ? 0.7 : 0.35, dd > r * 0.86 ? '0' : '.'];
        }
      }
      const m = at(mx, my);
      if (!m) return null;
      if (Math.hypot(mx - 88, my - 262) < 20) return [...ORANGE, 1, '@'];   // headlight
      if (m & 2) {
        // glass: dark, with a few diagonal glints
        return ((mx + my * 0.7) / 34) % 7 < 0.9 ? [...WHITE, 0.8, '/'] : [...DEEP, 0.5, ':'];
      }
      // outlines where the fender meets the body and round the glass
      // a thin frame round the glass
      const below = at(mx, my - d) & 2;
      if (below || at(mx + d * 0.7, my) & 2 || at(mx - d * 0.7, my) & 2) return [...DEEP, 1, below ? '-' : '|'];
      // light from the top left: bright near the upper edges, dark low down
      const top = !at(mx - d * 1.5, my - d * 1.5), low = !at(mx + d * 1.2, my + d * 1.5);
      let v = 0.8 - (my - 60) / 900;
      if (top) v = 1;
      else if (low) v -= 0.2;
      const c = R.ramp([[0.3, DEEP], [0.7, PALE], [1, WHITE]], v);
      return [...c, 0.95, top ? '@' : low ? '+' : m & 4 ? '%' : '#'];
    });
  };

  R.addAnim(cv, draw);
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => draw(performance.now()), 120); });
})();
