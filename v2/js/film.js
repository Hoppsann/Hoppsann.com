// =========================================
// RULLEN — the 3D ribbon
//
// One ribbon follows a spline down the page and unrolls as you scroll.
// It changes what it is made of on the way, after the part of the
// page it runs through (data-rib on each section):
//   film  35mm film with the photos as frames
//   code  lines of this file's source sticking out from the path
//   mesh  a quad mesh like in Blender, with blue vertices
//   drone a small FPV drone (a tiny whoop) flies the path, with long trails
// Each sideways run gets one slow, full roll, and a small twist
// wave runs along it while you scroll.
//
// One world unit = one CSS pixel at z = 0, so the spline is built
// straight from page coordinates of the sections.
// =========================================
import * as THREE from '/v2/vendor/three.module.min.js';

const canvas = document.getElementById('film');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let dirty = true;

// ---------- film texture ----------
const FILM = (() => {
  const TW = 4080, TH = 320;            // 12 frames, stays under 4096 for phones
  const PITCH = 340, FX = 12, FY = 54, FW = 316, FH = 211;
  const FRAMES = ['meg', 'rosa-skog', 'tarn', 'fyr', 'furu', 'deichman', 'ku', 'vindmolle', 'opera', 'uthus', 'vintertre', 'betong'];
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  const imgs = FRAMES.map(() => null);
  let tex = null;

  function draw() {
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, TW, TH);
    g.fillStyle = '#20150e';
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#2d1d12';
    g.fillRect(0, 0, TW, 50);
    g.fillRect(0, TH - 50, TW, 50);
    FRAMES.forEach((name, i) => {
      const x = i * PITCH + FX;
      g.save();
      g.beginPath();
      g.roundRect(x, FY, FW, FH, 7);
      g.clip();
      g.fillStyle = '#0c0907';
      g.fillRect(x, FY, FW, FH);
      const im = imgs[i];
      if (im) {
        const s = Math.max(FW / im.width, FH / im.height);
        const w = im.width * s, h = im.height * s;
        // the portrait is tall: keep the face in the frame
        const oy = name === 'meg' ? -h * 0.06 : 0;
        g.drawImage(im, x + (FW - w) / 2, FY + (FH - h) / 2 + oy, w, h);
        if (i % 2) {
          // every other frame is a colour negative: invert, then the orange mask
          g.globalCompositeOperation = 'difference';
          g.fillStyle = '#fff';
          g.fillRect(x, FY, FW, FH);
          g.globalCompositeOperation = 'multiply';
          g.fillStyle = '#ff9a5a';
          g.fillRect(x, FY, FW, FH);
          g.globalCompositeOperation = 'source-over';
        }
      }
      g.restore();
      g.fillStyle = '#e8a05f';
      g.font = '600 12px "Geist Mono", monospace';
      g.fillText('HOPPSANN 400', x + 4, 50);
      g.fillText(`${String(i + 1).padStart(2, '0')}A  ▸`, x + FW - 52, 50);
      g.font = '500 10px "Geist Mono", monospace';
      g.fillText(`${String(i + 1).padStart(2, '0')}`, x + 4, TH - 41);
    });
    // sprocket holes: cut out, so the paper shows through
    g.globalCompositeOperation = 'destination-out';
    for (let x = 6; x < TW; x += 34) {
      g.beginPath(); g.roundRect(x, 12, 20, 24, 4); g.fill();
      g.beginPath(); g.roundRect(x, TH - 36, 20, 24, 4); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    if (tex) tex.needsUpdate = true;
    dirty = true;
  }
  FRAMES.forEach((name, i) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { imgs[i] = im; draw(); };
    im.src = `/v2/img/${name}-800.webp`;
  });
  return { c, TW, TH, draw, set tex(t) { tex = t; }, scale: 1 };
})();

// ---------- code: this file's own source, one texture row per line ----------
// At Kode the ribbon is not a strip: it turns into lines of code that
// stick out from the path, like the left edge of an editor.
const CODE = await (async () => {
  const ROWS = 64, RH = 32, TW = 2048, TH = ROWS * RH, FONT = 22;
  let src = '';
  try { src = await (await fetch(import.meta.url)).text(); } catch (e) { /* offline: fall back below */ }
  let lines = src.split('\n').map((l, i) => [i + 1, l.replace(/\t/g, '  ').replace(/\s+$/, '')]).filter(([, l]) => l.trim() && !/^\s*\/\/ =+/.test(l));
  if (lines.length < 10) lines = [[1, 'const { path: curve, borders } = buildPath(W);'], [2, 'renderer.render(scene, camera);']];
  const start = Math.max(0, lines.findIndex(([, l]) => l.startsWith('function build')));
  lines = lines.slice(start).concat(lines.slice(0, start)).slice(0, ROWS);
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  const KW = /^(const|let|new|for|false|true|return|if|else|function|while|continue|await|async|of|import|from)$/;
  const widths = [];
  let tex = null, cw = 13.2;
  function draw() {
    g.clearRect(0, 0, TW, TH);
    g.font = `500 ${FONT}px "Geist Mono", monospace`;
    g.textBaseline = 'middle';
    cw = g.measureText('M').width;
    lines.forEach(([, line], r) => {
      const y = r * RH + RH / 2;
      let x = 0;
      const comment = line.indexOf('//');
      let col = 0;
      for (const tk of line.split(/('[^']*'|`[^`]*`|\d+(?:\.\d+)?|[A-Za-z_$][\w$]*|\s+|.)/).filter(Boolean)) {
        const inC = comment >= 0 && col >= comment;
        g.fillStyle = inC ? '#6e7781' : /^['`]/.test(tk) ? '#2fe0c8' : /^\d/.test(tk) ? '#f0c674' : KW.test(tk) ? '#ff7b52' : /^[\w$]/.test(tk) ? '#e6edf3' : '#8b949e';
        if (x + tk.length * cw < TW) g.fillText(tk, x, y);
        x += tk.length * cw;
        col += tk.length;
      }
      widths[r] = Math.min(TW, x);
    });
    if (tex) tex.needsUpdate = true;
    dirty = true;
  }
  return { c, TW, TH, RH, ROWS, draw, widths, get count() { return lines.length; }, get cw() { return cw; }, set tex(t) { tex = t; }, scale: 1 };
})();

// ---------- mesh: quads, white edges, blue vertices ----------
const MESH = (() => {
  const TW = 1024, TH = 256, CELL = 64;
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  function draw() {
    g.clearRect(0, 0, TW, TH);
    g.fillStyle = 'rgb(79 124 255 / .1)';
    g.fillRect(0, 0, TW, TH);
    g.strokeStyle = 'rgb(240 238 232 / .95)';
    g.lineWidth = 3;
    g.beginPath();
    for (let y = 1.5; y <= TH; y += CELL) { g.moveTo(0, y); g.lineTo(TW, y); }
    g.moveTo(0, TH - 1.5); g.lineTo(TW, TH - 1.5);
    for (let x = 1.5; x < TW; x += CELL) { g.moveTo(x, 0); g.lineTo(x, TH); }
    g.stroke();
    g.fillStyle = '#6f94ff';
    for (let x = 0; x < TW; x += CELL) {
      for (let y = 0; y <= TH; y += CELL) {
        const yy = Math.min(TH - 6, Math.max(0, y - 6));
        g.fillRect(Math.max(0, x - 6), yy, 12, 12);
      }
    }
    dirty = true;
  }
  return { c, TW, TH, draw, scale: 1 };
})();

// ---------- three ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  canvas.remove();
  throw e;
}
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 1, 30000);
scene.add(new THREE.HemisphereLight(0xfff3e4, 0x2a211b, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(-0.55, 0.75, 1);
scene.add(sun);

function makeTex(src) {
  const t = new THREE.CanvasTexture(src.c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const KINDS = {
  film: { src: FILM, mat: null },
  code: { src: CODE, mat: null },
  mesh: { src: MESH, mat: null },
};
KINDS.film.mat = new THREE.MeshStandardMaterial({ map: makeTex(FILM), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.05 });
KINDS.code.mat = new THREE.MeshBasicMaterial({ map: makeTex(CODE), transparent: true, depthWrite: false, side: THREE.DoubleSide });
KINDS.mesh.mat = new THREE.MeshStandardMaterial({ map: makeTex(MESH), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x101c40 });
FILM.tex = KINDS.film.mat.map;
CODE.tex = KINDS.code.mat.map;
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false });

FILM.draw(); CODE.draw(); MESH.draw();
document.fonts?.ready.then(() => { FILM.draw(); CODE.draw(); schedule(); });

let base = null;           // per sample: point, side vector, normal, twist, arc length
let ys = null;             // page y per sample, made monotonic
let segs = [];             // { kind, k0, k1, geo, mesh, shadow, half }
let width = 120, lastScroll = -1;

// ---------- path from the page layout ----------
function pageBox(el) {
  const r = el.getBoundingClientRect();
  return { top: r.top + scrollY, bottom: r.bottom + scrollY };
}

// The ribbon lives in a lane beside the content: the panel's side padding
// (--pad). It only leaves the lane to cross over to the other side, and
// does that in the empty space between two parts, never over text.
function lane(W) {
  const css = getComputedStyle(document.documentElement);
  const pad = parseFloat(css.getPropertyValue('--pad')) || 200;
  const gap = parseFloat(css.getPropertyValue('--gap')) || 10;
  const phone = W < 900;
  const min = gap + (phone ? 4 : 8), max = gap + pad - (phone ? 6 : 18);
  const xL = (min + max) / 2;
  return { pad, gap, min, max, xL, xR: W - xL, half: phone ? 13 : 38 };
}

// The path is drawn like a cable laid neatly on a table: straight down the
// lane, then a round quarter turn, straight across in the gap between two
// parts, and a round quarter turn back down into the other lane. The turns
// have a radius several times the strip's half width, so the strip never
// folds over itself on the inside of a bend.
function buildPath(W) {
  const L = lane(W);
  const { xL, xR } = L;
  const V = (x, y, z = 0) => new THREE.Vector3(x - W / 2, -y, z);
  const path = new THREE.CurvePath();
  let at = null;
  const moveTo = (x, y, z = 0) => { at = V(x, y, z); };
  const lineTo = (x, y, z = 0) => {
    const b = V(x, y, z);
    if (b.distanceTo(at) > 0.5) path.add(new THREE.LineCurve3(at, b));
    at = b;
  };
  const K = 0.5523;    // cubic bezier handle for a quarter circle
  // quarter turn: from going down to going sideways (dir +1 = right), or back
  const turnSide = (dir, R) => {
    const a = at, b = V(0, 0).set(a.x + dir * R, a.y - R, a.z);
    path.add(new THREE.CubicBezierCurve3(a, new THREE.Vector3(a.x, a.y - R * K, a.z), new THREE.Vector3(b.x - dir * R * K, b.y, b.z), b));
    at = b;
  };
  const turnDown = (dir, R) => {
    const a = at, b = new THREE.Vector3(a.x + dir * R, a.y - R, a.z);
    path.add(new THREE.CubicBezierCurve3(a, new THREE.Vector3(a.x + dir * R * K, a.y, a.z), new THREE.Vector3(b.x, b.y + R * K, b.z), b));
    at = b;
  };

  const hero = pageBox(document.getElementById('hero'));
  const secs = [...document.querySelectorAll('[data-side]')].map((el) => ({ el, side: el.dataset.side || 'L', ...pageBox(el) }));
  const borders = [];   // page y of the borders where the path does not cross
  if (!secs.length) { moveTo(xL, hero.bottom - 40); lineTo(xL, hero.bottom + 400); return { path, borders }; }
  if (W < 900) {
    // phone: straight down the left gutter, flat in z
    moveTo(xL, hero.bottom - 30);
    lineTo(xL, secs[secs.length - 1].bottom - 40);
    for (const s of secs) borders.push(s.top);
    return { path, borders };
  }
  // it comes up from behind the row of links at the bottom of the first screen
  const x0 = secs[0].side === 'R' ? xR : xL;
  moveTo(x0, hero.bottom - 120, -220);
  lineTo(x0, hero.bottom + 40, 0);
  const pad = (el, k) => parseFloat(getComputedStyle(el)[k]) || 120;
  secs.forEach((s, i) => {
    const x = s.side === 'R' ? xR : xL;
    const nx = secs[i + 1];
    if (!nx) { lineTo(x, s.bottom - 60); return; }
    const x2 = nx.side === 'R' ? xR : xL;
    if (x2 === x) { borders.push(nx.top); return; }   // same lane: just keep going down
    // cross in the gap between the parts, inside both paddings
    const yc = (s.bottom + nx.top) / 2;
    const R = Math.max(40, Math.min(170, pad(s.el, 'paddingBottom') * 0.85, pad(nx.el, 'paddingTop') * 0.85, Math.abs(x2 - x) / 2 - 10));
    const dir = x2 > x ? 1 : -1;
    lineTo(x, yc - R);
    turnSide(dir, R);
    lineTo(x2 - dir * R, yc);
    turnDown(dir, R);
  });
  return { path, borders };
}

// which material each stretch of the page asks for
function ribAt() {
  // a part's material starts where the ribbon is back in its lane after the
  // crossing, so it never changes halfway across the screen
  const marks = [...document.querySelectorAll('[data-rib]')].map((el) => {
    const top = pageBox(el).top;
    const into = el.dataset.side && innerWidth >= 900 ? (parseFloat(getComputedStyle(el).paddingTop) || 0) * 0.8 : 0;
    return { top: top + into, kind: el.dataset.rib };
  });
  return (y) => {
    let k = marks[0]?.kind || 'film';
    for (const m of marks) if (m.top <= y) k = m.kind;
    return KINDS[k] || k === 'drone' ? k : 'film';
  };
}

// ---------- build ribbon ----------
function build() {
  const W = innerWidth, H = innerHeight;
  lastW = W;
  CH = Math.round(H * 2);
  canvas.style.height = CH + 'px';
  renderer.setSize(W, CH, false);
  place(scrollY, H, W);

  width = lane(W).half * 2;
  const { path: curve, borders } = buildPath(W);
  const len = curve.getLength();
  const n = Math.max(2, Math.ceil(len / 7));
  const pts = curve.getSpacedPoints(n);
  const count = pts.length;

  base = new Float32Array(count * 11);
  ys = new Float32Array(count);
  const Z = new THREE.Vector3(0, 0, 1);
  const T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3();

  // find where the strip runs sideways
  const sideways = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(count - 1, i + 1)];
    T.subVectors(b, a).normalize();
    sideways[i] = Math.abs(T.x) > 0.35 ? 1 : 0;
  }
  const runs = [];
  // borders the path runs straight past (all of them on a phone) also get a turn
  for (const y of borders) {
    let k = 0;
    while (k < count - 1 && -pts[k].y < y) k++;
    if (k > 0 && k < count - 1) runs.push([k, k]);
  }
  for (let i = 0; i < count;) {
    if (sideways[i]) {
      let j = i;
      while (j < count && sideways[j]) j++;
      runs.push([i, j - 1]);
      i = j;
    } else i++;
  }
  runs.sort((a, b) => a[0] - b[0]);
  const arc = new Float32Array(count);
  for (let k = 1; k < count; k++) arc[k] = arc[k - 1] + pts[k].distanceTo(pts[k - 1]);
  // each run gets a turn, spread out well past the run itself. A full turn on
  // a wide screen; on a phone the strip is so thin that a full turn reads as
  // two pinches, so it only flips over once (half a turn) at each border.
  const reach = Math.max(500, H * 0.9);
  const turn = W < 900 ? Math.PI : Math.PI * 2;
  const twist = new Float32Array(count);
  runs.forEach(([a, b], r) => {
    const prev = r > 0 ? (arc[runs[r - 1][1]] + arc[a]) / 2 : 0;
    const next = r < runs.length - 1 ? (arc[b] + arc[runs[r + 1][0]]) / 2 : arc[count - 1];
    // a crossing turns on its straight stretch across, so the round corners stay
    // flat and clean; a border with no crossing turns over a long straight stretch
    const ext = b > a ? -Math.min(160, (arc[b] - arc[a]) * 0.15) : reach;
    const s0 = Math.max(prev, arc[a] - ext), s1 = Math.min(next, arc[b] + ext);
    const dir = r % 2 ? -1 : 1;
    for (let k = 0; k < count; k++) {
      if (arc[k] < s0) continue;
      // turns add up, so a half turn stays flipped until the next one
      const u = Math.min(1, (arc[k] - s0) / Math.max(1, s1 - s0));
      twist[k] += dir * turn * (u * u * u * (u * (u * 6 - 15) + 10));
    }
  });

  let maxY = -Infinity;
  for (let k = 0; k < count; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(count - 1, k + 1)];
    T.subVectors(b, a).normalize();
    S.crossVectors(T, Z);
    if (S.lengthSq() < 1e-6) S.set(1, 0, 0);
    S.normalize();
    N.crossVectors(S, T).normalize();
    const o = k * 11;
    base[o] = pts[k].x; base[o + 1] = pts[k].y; base[o + 2] = pts[k].z;
    base[o + 3] = S.x; base[o + 4] = S.y; base[o + 5] = S.z;
    base[o + 6] = N.x; base[o + 7] = N.y; base[o + 8] = N.z;
    base[o + 9] = twist[k]; base[o + 10] = arc[k];
    maxY = Math.max(maxY, -pts[k].y);
    ys[k] = maxY;
  }

  // split into stretches of the same material
  for (const s of segs) { if (s.geo) { scene.remove(s.mesh, s.shadow); s.geo.dispose(); } }
  segs = [];
  const kindOf = ribAt();
  let k0 = 0, kind = kindOf(ys[0]);
  for (let k = 1; k <= count; k++) {
    const kk = k < count ? kindOf(ys[k]) : null;
    if (kk === kind) continue;
    const k1 = Math.min(count - 1, k);          // share the joint sample, no gap
    segs.push(makeSeg(kind, k0, k1, arc));
    k0 = k1; kind = kk;
  }
  writeVerts(-Infinity, Infinity, reduce ? 0 : scrollY * 0.002);
  setupDrone();
  lastScroll = -1;
  dirty = true;
}

// lines of code: one quad per line, placed every few pixels of page height
function makeCodeSeg(k0, k1) {
  const phone = innerWidth < 900;
  const lh = phone ? 13 : 17;                 // line height on the page
  const k = lh / CODE.RH;                     // texture px -> page px
  // a line may reach from the film's left edge to the inner edge of the lane,
  // and the same distance the other way when it has rolled over
  const L = lane(innerWidth);
  const maxW = ((L.max - L.min) / 2 + L.half) / k;   // texture px
  const quads = [];
  let nextY = ys[k0] + lh, row = 0;
  for (let s = k0; s <= k1; s++) {
    if (ys[s] < nextY) continue;
    // only where the path runs down the lane: lines across a crossing fan out and look messy
    if (Math.abs(base[s * 11 + 3]) < 0.98) continue;
    nextY = ys[s] + lh;
    const r = row++ % CODE.count;
    // cut each line at its own length, so the edge is ragged like real code
    const rnd = Math.sin((s + 1) * 12.9898) * 43758.5453 % 1;
    const tw = Math.min(CODE.widths[r] || 0, maxW * (0.25 + 0.75 * Math.abs(rnd)));
    if (tw < CODE.cw * 4) continue;           // blank-ish line, leave a gap
    quads.push({ s, r, tw });
  }
  const pos = new Float32Array(quads.length * 12), uv = new Float32Array(quads.length * 8), idx = new Uint32Array(quads.length * 6);
  const lines = quads.map((q, i) => {
    const o = q.s * 11;
    // lines are left-aligned on the (invisible) film: they start at its left
    // edge, so pick the sign of the side vector that points to the right
    const sx = base[o + 3];
    const sign = Math.abs(sx) > 0.2 ? Math.sign(sx) : 1;
    const len = q.tw * k;
    const u1 = q.tw / CODE.TW, vTop = 1 - (q.r * CODE.RH) / CODE.TH, vBot = 1 - ((q.r + 1) * CODE.RH) / CODE.TH;
    uv.set([0, vTop, u1, vTop, 0, vBot, u1, vBot], i * 8);
    const a = i * 4;
    idx.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], i * 6);
    return { s: q.s, sign, len, h: lh * 0.92, half: width / 2 };
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  KINDS.code.mat.opacity = phone ? 0.85 : 0.9;
  const mesh = new THREE.Mesh(geo, KINDS.code.mat);
  mesh.frustumCulled = false;
  const shadow = new THREE.Object3D();
  scene.add(mesh);
  return { kind: 'code', k0, k1, geo, mesh, shadow, half: 0, lineK: quads.map((q) => q.s), lines };
}

function makeSeg(kind, k0, k1, arc) {
  if (kind === 'code') return makeCodeSeg(k0, k1);
  if (kind === 'drone') return { kind, k0, k1, geo: null };
  const K = KINDS[kind];
  const count = k1 - k0 + 1;
  const half = (width * K.src.scale) / 2;
  const pos = new Float32Array(count * 6);
  const uv = new Float32Array(count * 4);
  const idx = new Uint32Array(Math.max(0, count - 1) * 6);
  const uScale = 1 / (half * 2 * (K.src.TW / K.src.TH));
  for (let i = 0; i < count; i++) {
    const u = (arc[k0 + i] - arc[k0]) * uScale;
    uv.set([u, 1, u, 0], i * 4);
    if (i < count - 1) {
      const a = i * 2;
      idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 6), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(geo, K.mat);
  mesh.frustumCulled = false;
  const shadow = new THREE.Mesh(geo, shadowMat);
  shadow.frustumCulled = false;
  if (innerWidth < 900) shadow.position.set(3, -5, -20);
  else shadow.position.set(18, -30, -120);
  shadow.renderOrder = -1;
  shadow.visible = kind !== 'mesh';
  scene.add(shadow, mesh);
  return { kind, k0, k1, geo, mesh, shadow, half };
}

// ---------- the drone ----------
// A tiny whoop: four ducts, props, a canopy and a camera. It flies the
// path through the FPV part: it sits a bit below the middle of the screen,
// leans gently into the turns and leaves two
// thin trails from its back ducts.
const drone = (() => {
  const grp = new THREE.Group();
  const duct = new THREE.MeshStandardMaterial({ color: 0x55627c, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0xc9d3e6, roughness: 0.4 });
  const disc = new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2f5cff, roughness: 0.35, emissive: 0x0a1a55 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.6 });
  const prop = new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.4, transparent: true, opacity: 0.55 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff6a2b, emissive: 0xff5a1f, emissiveIntensity: 0.8 });
  const props = [];
  // local axes: x right, y up (thrust), nose towards -z
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.11, 28, 1, true), duct);
    d.position.set(x * 0.31, 0, z * 0.31);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.016, 6, 28), rimM);
    rim.rotation.x = Math.PI / 2; rim.position.set(x * 0.31, 0.055, z * 0.31);
    const p = new THREE.Group();
    // a blurred disc with two thin blades, like a spinning prop on video
    const dc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 28), disc);
    dc.rotation.x = -Math.PI / 2; p.add(dc);
    for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.04), prop);
      b.position.set(Math.cos(a) * 0.1, 0, -Math.sin(a) * 0.1);
      b.rotation.y = a; p.add(b);
    }
    p.position.set(x * 0.31, 0.03, z * 0.31);
    props.push(p);
    grp.add(d, rim, p);
  }
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.035, 0.06), grey);
    arm.rotation.y = a; arm.position.y = -0.03; grp.add(arm);
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.32), blue);
  canopy.position.set(0, 0.05, 0.02);
  const cam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.08), grey);
  cam.position.set(0, 0.07, -0.17); cam.rotation.x = 0.4;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12), duct);
  lens.rotation.x = Math.PI / 2 + 0.4; lens.position.set(0, 0.085, -0.22);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), orange);
  led.position.set(0, 0.06, 0.2);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), orange);
  ant.position.set(0, 0.14, 0.2); ant.rotation.x = -0.6;
  grp.add(canopy, cam, lens, led, ant);
  grp.visible = false;
  scene.add(grp);

  // two trails, one from each back duct, as thin strips that face the screen
  const M = 160;
  const trails = [0, 1].map(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const col = new Float32Array(M * 8);
    for (let j = 0; j < M; j++) {
      const u = j / (M - 1), a = (1 - u) ** 1.6 * 0.95;
      // white-blue at the drone, deeper blue further back
      const r = 0.62 - u * 0.45, g = 0.8 - u * 0.45, b = 1;
      col.set([r, g, b, a, r, g, b, a], j * 8);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    const idx = [];
    for (let j = 0; j < M - 1; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    mesh.frustumCulled = false; mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  return { grp, props, trails, M, on: false, t: 0, bob: 0, size: 100, seg: null, at: new THREE.Vector3(), up: new THREE.Vector3(0, 0, 1) };
})();

// the path at arc length s: point, side and normal turned by the twist
const _P = new THREE.Vector3(), _S = new THREE.Vector3(), _N = new THREE.Vector3();
function atArc(s, k0, k1, bank = null) {
  let lo = k0, hi = k1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (base[mid * 11 + 10] < s) lo = mid + 1; else hi = mid; }
  const kb = Math.max(k0 + 1, lo), ka = kb - 1;
  const oa = ka * 11, ob = kb * 11;
  const f = Math.max(0, Math.min(1, (s - base[oa + 10]) / Math.max(1e-3, base[ob + 10] - base[oa + 10])));
  const L = (i) => base[oa + i] + (base[ob + i] - base[oa + i]) * f;
  // the drone ignores the film's full rolls and only banks a little
  const th = bank === null ? L(9) : bank;
  const c = Math.cos(th), sn = Math.sin(th);
  _P.set(L(0), L(1), L(2));
  _S.set(L(3) * c + L(6) * sn, L(4) * c + L(7) * sn, L(5) * c + L(8) * sn).normalize();
  _N.set(L(6) * c - L(3) * sn, L(7) * c - L(4) * sn, L(8) * c - L(5) * sn).normalize();
  return th;
}

function setupDrone() {
  drone.seg = segs.find((s) => s.kind === 'drone') || null;
  drone.size = innerWidth < 900 ? 34 : 104;
  drone.grp.scale.setScalar(drone.size);
  if (!drone.seg) { drone.on = false; drone.grp.visible = false; for (const t of drone.trails) t.visible = false; }
}

const _T = new THREE.Vector3(), _Q = new THREE.Vector3(), _W = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1);
const _M4 = new THREE.Matrix4(), _q = new THREE.Quaternion();
function flyDrone(sy, H) {
  const sg = drone.seg;
  if (!sg) return;
  const { k0, k1 } = sg;
  const s0 = base[k0 * 11 + 10], s1 = base[k1 * 11 + 10];
  // the drone flies at about 60% down the screen
  const target = sy + H * 0.6;
  let lo = k0, hi = k1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ys[mid] < target) lo = mid + 1; else hi = mid; }
  const kb = Math.max(k0 + 1, lo), ka = kb - 1;
  const f = Math.max(0, Math.min(1, (target - ys[ka]) / Math.max(1e-3, ys[kb] - ys[ka])));
  const sHead = Math.max(s0 + 1, Math.min(s1 - 1, base[ka * 11 + 10] + (base[kb * 11 + 10] - base[ka * 11 + 10]) * f));
  // near the end of its stretch it shrinks away instead of parking
  const away = Math.max(0, Math.min(1, (target - (ys[k1] - H * 0.45)) / (H * 0.45)));
  const vis = away < 1 && sHead > s0 + 2 && -base[k0 * 11 + 1] < sy + H * 1.2;
  drone.on = vis;
  drone.grp.visible = vis;
  for (const t of drone.trails) t.visible = vis;
  if (!vis) return;

  // bank: lean a little into the turn, worked out over a long stretch so it
  // changes slowly. No full rolls.
  let turn = 0;
  for (let j = -4; j <= 4; j++) {
    const sa = Math.max(s0, Math.min(s1, sHead + j * 120 - 60)), sb = Math.max(s0, Math.min(s1, sHead + j * 120 + 60));
    atArc(sa, k0, k1, 0); const ax = _P.x, ay = _P.y;
    atArc((sa + sb) / 2, k0, k1, 0); const bx = _P.x, by = _P.y;
    atArc(sb, k0, k1, 0);
    const ux = bx - ax, uy = by - ay, vx = _P.x - bx, vy = _P.y - by;
    turn += Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  }
  const bank = Math.max(-0.45, Math.min(0.45, turn * 1.2));
  drone.bank = bank;

  // pose: nose along the path, top towards the screen, leaning by the bank
  atArc(sHead, k0, k1, bank);
  const P = _P.clone(), S = _S.clone(), N = _N.clone();
  atArc(Math.min(s1, sHead + 4), k0, k1, bank);
  _T.copy(_P).sub(P).normalize();
  if (_T.lengthSq() < 0.5) _T.set(0, -1, 0);
  _M4.makeBasis(S, N, _T.clone().negate());
  drone.grp.quaternion.setFromRotationMatrix(_M4);
  _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.32);
  drone.grp.quaternion.multiply(_q);
  drone.at.copy(P).addScaledVector(N, drone.size * 0.15);
  drone.up.copy(N);
  // shrink away in place: moving it back in z would pull it across the content
  drone.grp.scale.setScalar(drone.size * (1 - away * away));
  drone.grp.position.copy(drone.at).addScaledVector(drone.up, drone.bob * drone.size);

  // trails: start at the back ducts and run back along the path
  const L = Math.min(sHead - s0, H * 2.4);
  const wid = innerWidth < 900 ? 2.2 : 3.4;
  drone.trails.forEach((tr, side) => {
    tr.material.opacity = 1 - away;
    const pos = tr.geometry.attributes.position.array;
    const off = (side ? 1 : -1) * 0.31 * drone.size;
    let px = 0, py = 0, pz = 0;
    for (let j = 0; j < drone.M; j++) {
      const s = sHead - (L * j) / (drone.M - 1);
      atArc(s, k0, k1, bank * (1 - j / drone.M));
      // a little behind the drone, from its back ducts, rolling with it
      const x = _P.x + _S.x * off + _N.x * drone.size * 0.12;
      const y = _P.y + _S.y * off + _N.y * drone.size * 0.12;
      const z = _P.z + _S.z * off + _N.z * drone.size * 0.12;
      if (j === 0) { px = x; py = y; pz = z; }
      // the strip's width lies in the screen plane, across the trail
      _Q.set(px - x, py - y, pz - z);
      if (_Q.lengthSq() < 1e-6) _Q.set(0, 1, 0);
      _W.crossVectors(_Q.normalize(), _Z).normalize().multiplyScalar(wid * (1 - (j / drone.M) * 0.6));
      pos.set([x + _W.x, y + _W.y, z + _W.z, x - _W.x, y - _W.y, z - _W.z], j * 6);
      px = x; py = y; pz = z;
    }
    tr.geometry.attributes.position.needsUpdate = true;
  });
}

// ---------- per frame ----------
// The canvas sits in the page (position:absolute), two screens tall, so
// the browser scrolls it together with everything else and it never lags
// behind. It is only moved and redrawn for a new stretch when you scroll
// near its edge. The camera eye still follows the viewport, so the
// perspective is the same as if the canvas were fixed.
let T = 0, CH = 0;

function place(sy, H) {
  const doc = document.documentElement.scrollHeight;
  T = Math.max(0, Math.min(sy - (CH - H) / 2, doc - CH));
  canvas.style.transform = `translate3d(0,${T}px,0)`;
}

function update() {
  const W = innerWidth, H = innerHeight;
  const sy = scrollY;
  if (sy < T + H * 0.2 || sy + H > T + CH - H * 0.2) place(sy, H);
  const count = ys.length;
  // how much is unrolled: up to a bit below the bottom of the screen.
  // The shape itself stays still (all vertices were written in build).
  let shown = count;
  if (!reduce) {
    const limit = sy + H * 0.9;
    let lo = 0, hi = count - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ys[mid] < limit) lo = mid + 1; else hi = mid; }
    shown = lo;
  }
  for (const s of segs) {
    if (!s.geo) continue;
    if (s.lineK) {
      let n = 0;
      while (n < s.lineK.length && s.lineK[n] < shown) n++;
      s.geo.setDrawRange(0, n * 6);
      continue;
    }
    const q = Math.max(0, Math.min(s.k1, shown - 1) - s.k0);
    s.geo.setDrawRange(0, q * 6);
  }
  flyDrone(sy, H);

  // off-axis projection: eye in front of the viewport, frustum covering the canvas
  const near = 10, D = (H / 2) / Math.tan(THREE.MathUtils.degToRad(15));
  const ey = -(sy + H / 2);
  camera.position.set(0, ey, D);
  camera.rotation.set(0, 0, 0);
  camera.updateMatrixWorld();
  const k = near / D;
  camera.projectionMatrix.makePerspective((-W / 2) * k, (W / 2) * k, (-T - ey) * k, (-T - CH - ey) * k, near, 30000);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

// place the two edge vertices (and their normal) of each sample between page y `top` and `bottom`
function writeVerts(top, bottom, phase) {
  for (const sg of segs) {
    if (!sg.geo) continue;
    if (sg.lines) {
      // each line sticks out along the film's side vector, so the lines roll
      // around the path exactly like the film does
      const pos = sg.geo.attributes.position.array;
      let touched = false;
      sg.lines.forEach((l, i) => {
        const o = l.s * 11;
        const py = -base[o + 1];
        if (py < top || py > bottom) return;
        touched = true;
        // same roll as the film: the side vector turns around the path
        const th = base[o + 9];
        const c = Math.cos(th), sn = Math.sin(th);
        const dx = (base[o + 3] * c + base[o + 6] * sn) * l.sign;
        const dyv = (base[o + 4] * c + base[o + 7] * sn) * l.sign;
        const dz = (base[o + 5] * c + base[o + 8] * sn) * l.sign;
        // the path direction T = N x S, the text's height runs along it
        const nx = base[o + 6], ny = base[o + 7], nz = base[o + 8], sx = base[o + 3], sy = base[o + 4], sz = base[o + 5];
        const tx = (ny * sz - nz * sy) * l.h / 2, ty = (nz * sx - nx * sz) * l.h / 2, tz = (nx * sy - ny * sx) * l.h / 2;
        // start at the film's left edge, so the line turns around the film's middle
        const x = base[o] - dx * l.half, y = base[o + 1] - dyv * l.half, z = base[o + 2] - dz * l.half;
        const ex = x + dx * l.len, ey = y + dyv * l.len, ez = z + dz * l.len;
        // top edge is the one against the scroll direction (T points down the page)
        pos.set([x - tx, y - ty, z - tz, ex - tx, ey - ty, ez - tz, x + tx, y + ty, z + tz, ex + tx, ey + ty, ez + tz], i * 12);
      });
      if (touched) sg.geo.attributes.position.needsUpdate = true;
      continue;
    }
    const pos = sg.geo.attributes.position.array;
    const nor = sg.geo.attributes.normal.array;
    const half = sg.half;
    let touched = false;
    for (let k = sg.k0; k <= sg.k1; k++) {
      const o = k * 11;
      const py = -base[o + 1];
      if (py < top || py > bottom) continue;
      touched = true;
      const th = base[o + 9];
      const c = Math.cos(th), s = Math.sin(th);
      const sx = base[o + 3] * c + base[o + 6] * s;
      const syv = base[o + 4] * c + base[o + 7] * s;
      const sz = base[o + 5] * c + base[o + 8] * s;
      const nx = base[o + 6] * c - base[o + 3] * s;
      const ny = base[o + 7] * c - base[o + 4] * s;
      const nz = base[o + 8] * c - base[o + 5] * s;
      const v = (k - sg.k0) * 6;
      pos[v] = base[o] + sx * half; pos[v + 1] = base[o + 1] + syv * half; pos[v + 2] = base[o + 2] + sz * half;
      pos[v + 3] = base[o] - sx * half; pos[v + 4] = base[o + 1] - syv * half; pos[v + 5] = base[o + 2] - sz * half;
      nor[v] = nor[v + 3] = nx; nor[v + 1] = nor[v + 4] = ny; nor[v + 2] = nor[v + 5] = nz;
    }
    if (touched) {
      sg.geo.attributes.position.needsUpdate = true;
      sg.geo.attributes.normal.needsUpdate = true;
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!segs.length) return;
  if (scrollY !== lastScroll) { lastScroll = scrollY; update(); dirty = true; }
  if (drone.on && !reduce && now - drone.t > (innerWidth < 900 ? 40 : 25)) {
    const dt = Math.min(0.1, (now - drone.t) / 1000);
    drone.t = now;
    for (const [i, p] of drone.props.entries()) p.rotation.y += (i % 2 ? -1 : 1) * dt * 38;
    drone.bob = Math.sin(now * 0.004) * 0.06;
    drone.grp.position.copy(drone.at).addScaledVector(drone.up, drone.bob * drone.size);
    dirty = true;
  }
  if (dirty) { renderer.render(scene, camera); dirty = false; }
}

let pending = 0, lastW = 0;
const schedule = () => { clearTimeout(pending); pending = setTimeout(build, 120); };
new ResizeObserver(schedule).observe(document.body);
addEventListener('resize', () => { if (innerWidth !== lastW) schedule(); });
build();
frame();
