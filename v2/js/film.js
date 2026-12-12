// =========================================
// RULLEN — the 3D ribbon
//
// One ribbon follows a spline down the page and unrolls as you scroll.
// It changes what it is made of on the way, after the part of the
// page it runs through (data-rib on each section):
//   film  35mm film with the photos as frames
//   code  lines of this file's source sticking out from the path
//   mesh  a quad mesh like in Blender, with orange vertices
//   race  an FPV racing line with gates to fly through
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
  if (lines.length < 10) lines = [[1, "const curve = new THREE.CatmullRomCurve3(controlPoints(W), false, 'centripetal');"], [2, 'renderer.render(scene, camera);']];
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

// ---------- mesh: quads, white edges, orange vertices ----------
const MESH = (() => {
  const TW = 1024, TH = 256, CELL = 64;
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  function draw() {
    g.clearRect(0, 0, TW, TH);
    g.fillStyle = 'rgb(255 138 61 / .1)';
    g.fillRect(0, 0, TW, TH);
    g.strokeStyle = 'rgb(240 238 232 / .95)';
    g.lineWidth = 3;
    g.beginPath();
    for (let y = 1.5; y <= TH; y += CELL) { g.moveTo(0, y); g.lineTo(TW, y); }
    g.moveTo(0, TH - 1.5); g.lineTo(TW, TH - 1.5);
    for (let x = 1.5; x < TW; x += CELL) { g.moveTo(x, 0); g.lineTo(x, TH); }
    g.stroke();
    g.fillStyle = '#ff8a3d';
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

// ---------- racing line: neon edges, chevrons, like an FPV track ----------
const RACE = (() => {
  const TW = 1024, TH = 256;
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  function draw() {
    g.clearRect(0, 0, TW, TH);
    g.fillStyle = 'rgb(10 14 22 / .55)';
    g.fillRect(0, 22, TW, TH - 44);
    g.fillStyle = '#2fe0c8';
    g.fillRect(0, 10, TW, 12);
    g.fillRect(0, TH - 22, TW, 12);
    g.strokeStyle = '#ff6a2b';
    g.lineWidth = 16;
    g.lineJoin = 'miter';
    for (let x = 40; x < TW; x += 128) {
      g.beginPath(); g.moveTo(x, 70); g.lineTo(x + 56, TH / 2); g.lineTo(x, TH - 70); g.stroke();
    }
    dirty = true;
  }
  return { c, TW, TH, draw, scale: 0.9 };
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
  race: { src: RACE, mat: null },
};
KINDS.film.mat = new THREE.MeshStandardMaterial({ map: makeTex(FILM), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.05 });
KINDS.code.mat = new THREE.MeshBasicMaterial({ map: makeTex(CODE), transparent: true, depthWrite: false, side: THREE.DoubleSide });
KINDS.mesh.mat = new THREE.MeshStandardMaterial({ map: makeTex(MESH), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x332015 });
KINDS.race.mat = new THREE.MeshBasicMaterial({ map: makeTex(RACE), transparent: true, depthWrite: false, side: THREE.DoubleSide });
const gateMats = [new THREE.MeshStandardMaterial({ color: 0xff6a2b, emissive: 0x5a1a00, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: 0x2fe0c8, emissive: 0x0a3a34, roughness: 0.5 })];
FILM.tex = KINDS.film.mat.map;
CODE.tex = KINDS.code.mat.map;
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false });

FILM.draw(); CODE.draw(); MESH.draw(); RACE.draw();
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

function controlPoints(W) {
  const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pad')) || 190;
  const xL = pad / 2, xR = W - pad / 2;
  const wx = (x) => x - W / 2;
  const P = (x, y, z) => new THREE.Vector3(wx(x), -y, z);

  const hero = pageBox(document.getElementById('hero'));
  const secs = [...document.querySelectorAll('[data-side]')].map((el) => ({ el, side: el.dataset.side || 'L', ...pageBox(el) }));
  // the ribbon rises out of the horizon at the bottom of the first screen
  if (W < 900) {
    // phone: stay in the left gutter so the content stays clear, roll at each new part
    const pts = [P(xL, hero.bottom - 30, 120)];
    secs.forEach((s, i) => {
      const z = (i % 2 ? -1 : 1) * 60;
      pts.push(P(xL + (i % 2 ? 6 : -6), s.top + (s.bottom - s.top) * 0.35, z));
      pts.push(P(xL + (i % 2 ? -6 : 6), s.bottom - 40, -z * 0.5));
    });
    return pts;
  }
  const pts = [P(W * 0.66, hero.bottom * 0.62, -420), P(W * 0.56, hero.bottom * 0.8, -60), P(W * 0.4, hero.bottom - 40, 300)];

  secs.forEach((s, i) => {
    const x = s.side === 'R' ? xR : xL;
    const h = s.bottom - s.top;
    const z1 = (i % 2 ? -1 : 1) * 70;
    pts.push(P(x, s.top + 160, z1));
    if (h > 900) pts.push(P(x, s.top + h * 0.5, -z1 * 0.6));
    pts.push(P(x, Math.max(s.top + 200, s.bottom - 300), z1 * 0.5));
    const nx = secs[i + 1];
    if (!nx) { pts.push(P(x, s.bottom - 60, 40)); return; }
    const x2 = nx.side === 'R' ? xR : xL;
    if (x2 === x) {
      const dir = s.side === 'R' ? -1 : 1;
      pts.push(P(x + dir * Math.min(W * 0.32, 420), s.bottom - 40, 240));
    } else {
      pts.push(P(W * 0.5, s.bottom - 70, 300));
    }
  });
  return pts;
}

// which material each stretch of the page asks for
function ribAt() {
  const marks = [...document.querySelectorAll('[data-rib]')].map((el) => ({ top: pageBox(el).top, kind: el.dataset.rib }));
  return (y) => {
    let k = marks[0]?.kind || 'film';
    for (const m of marks) if (m.top <= y) k = m.kind;
    return KINDS[k] ? k : 'film';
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

  width = W < 900 ? 42 : 118;
  const curve = new THREE.CatmullRomCurve3(controlPoints(W), false, 'centripetal');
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
  if (W < 900) {
    // no sideways runs on a phone: roll once around every border between parts
    for (const el of document.querySelectorAll('[data-side]')) {
      const y = pageBox(el).top;
      let k = 0;
      while (k < count - 1 && -pts[k].y < y) k++;
      if (k > 0 && k < count - 1) runs.push([k, k]);
    }
  }
  for (let i = 0; i < count && W >= 900;) {
    if (sideways[i]) {
      let j = i;
      while (j < count && sideways[j]) j++;
      runs.push([i, j - 1]);
      i = j;
    } else i++;
  }
  const arc = new Float32Array(count);
  for (let k = 1; k < count; k++) arc[k] = arc[k - 1] + pts[k].distanceTo(pts[k - 1]);
  // each run gets a full turn, spread out well past the run itself
  const reach = Math.max(500, H * 0.9);
  const twist = new Float32Array(count);
  runs.forEach(([a, b], r) => {
    const prev = r > 0 ? (arc[runs[r - 1][1]] + arc[a]) / 2 : 0;
    const next = r < runs.length - 1 ? (arc[b] + arc[runs[r + 1][0]]) / 2 : arc[count - 1];
    const s0 = Math.max(prev, arc[a] - reach), s1 = Math.min(next, arc[b] + reach);
    const dir = r % 2 ? -1 : 1;
    for (let k = 0; k < count; k++) {
      if (arc[k] < s0 || arc[k] > s1) continue;
      const u = (arc[k] - s0) / Math.max(1, s1 - s0);
      twist[k] = dir * Math.PI * 2 * (u * u * u * (u * (u * 6 - 15) + 10));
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
  for (const s of segs) { scene.remove(s.mesh, s.shadow, ...s.gates); s.geo.dispose(); }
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
  lastScroll = -1;
  dirty = true;
}

// lines of code: one quad per line, placed every few pixels of page height
function makeCodeSeg(k0, k1) {
  const phone = innerWidth < 900;
  const lh = phone ? 13 : 17;                 // line height on the page
  const k = lh / CODE.RH;                     // texture px -> page px
  const maxW = (phone ? 24 : 56) * CODE.cw;   // cut long lines (texture px)
  const quads = [];
  let nextY = ys[k0] + lh, row = 0;
  for (let s = k0; s <= k1; s++) {
    if (ys[s] < nextY) continue;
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
    // grow toward the middle of the page: pick the sign of the side vector that does that
    const want = base[o] < 0 ? 1 : -1;
    const sx = base[o + 3];
    const sign = Math.abs(sx) > 0.2 ? want * Math.sign(sx) : 1;
    const len = q.tw * k;
    const u1 = q.tw / CODE.TW, vTop = 1 - (q.r * CODE.RH) / CODE.TH, vBot = 1 - ((q.r + 1) * CODE.RH) / CODE.TH;
    // text reads left to right: on the right-hand side it ends at the path
    const right = want < 0;
    uv.set(right ? [u1, vTop, 0, vTop, u1, vBot, 0, vBot] : [0, vTop, u1, vTop, 0, vBot, u1, vBot], i * 8);
    const a = i * 4;
    idx.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], i * 6);
    return { s: q.s, sign, len, h: lh * 0.92 };
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  KINDS.code.mat.opacity = phone ? 0.6 : 0.9;  // it runs under text on a phone
  const mesh = new THREE.Mesh(geo, KINDS.code.mat);
  mesh.frustumCulled = false;
  const shadow = new THREE.Object3D();
  scene.add(mesh);
  return { kind: 'code', k0, k1, geo, mesh, shadow, half: 0, gates: [], lineK: quads.map((q) => q.s), lines };
}

function makeSeg(kind, k0, k1, arc) {
  if (kind === 'code') return makeCodeSeg(k0, k1);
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
  shadow.position.set(18, -30, -120);
  shadow.renderOrder = -1;
  shadow.visible = kind !== 'mesh' && kind !== 'race';
  scene.add(shadow, mesh);
  // FPV: square gates the line flies through
  const gates = [];
  if (kind === 'race') {
    const step = 560, size = half * 2 * 1.9, bar = Math.max(5, half * 0.16);
    let next = arc[k0] + step * 0.5, n = 0;
    for (let k = k0; k <= k1; k++) {
      if (arc[k] < next || arc[k1] - arc[k] < step * 0.3) continue;
      next += step;
      const o = k * 11;
      const grp = new THREE.Group();
      const m = gateMats[n++ % 2];
      const h = new THREE.BoxGeometry(size + bar, bar, bar), v = new THREE.BoxGeometry(bar, size + bar, bar);
      for (const [geom, x, y] of [[h, 0, size / 2], [h, 0, -size / 2], [v, size / 2, 0], [v, -size / 2, 0]]) {
        const b = new THREE.Mesh(geom, m);
        b.position.set(x, y, 0);
        grp.add(b);
      }
      // face the gate along the line: its normal is the tangent
      const S = new THREE.Vector3(base[o + 3], base[o + 4], base[o + 5]);
      const N = new THREE.Vector3(base[o + 6], base[o + 7], base[o + 8]);
      const Tn = new THREE.Vector3().crossVectors(S, N).normalize();
      grp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(S, N, Tn));
      grp.rotateZ(base[o + 9] + 0.3);
      grp.position.set(base[o], base[o + 1], base[o + 2]);
      grp.userData.k = k;
      scene.add(grp);
      gates.push(grp);
    }
  }
  return { kind, k0, k1, geo, mesh, shadow, half, gates };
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
  const phase = reduce ? 0 : sy * 0.002;

  // how much is unrolled: up to a bit below the bottom of the screen
  let shown = count;
  if (!reduce) {
    const limit = sy + H * 0.9;
    let lo = 0, hi = count - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ys[mid] < limit) lo = mid + 1; else hi = mid; }
    shown = lo;
  }
  writeVerts(T - 200, T + CH + 200, phase);
  for (const s of segs) {
    if (s.lineK) {
      let n = 0;
      while (n < s.lineK.length && s.lineK[n] < shown) n++;
      s.geo.setDrawRange(0, n * 6);
      continue;
    }
    const q = Math.max(0, Math.min(s.k1, shown - 1) - s.k0);
    s.geo.setDrawRange(0, q * 6);
    for (const gt of s.gates) gt.visible = gt.userData.k < shown;
  }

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
        const th = base[o + 9] + 0.12 * Math.sin(base[o + 10] * 0.003 - phase);
        const c = Math.cos(th), sn = Math.sin(th);
        const dx = (base[o + 3] * c + base[o + 6] * sn) * l.sign;
        const dyv = (base[o + 4] * c + base[o + 7] * sn) * l.sign;
        const dz = (base[o + 5] * c + base[o + 8] * sn) * l.sign;
        // the path direction T = N x S, the text's height runs along it
        const nx = base[o + 6], ny = base[o + 7], nz = base[o + 8], sx = base[o + 3], sy = base[o + 4], sz = base[o + 5];
        const tx = (ny * sz - nz * sy) * l.h / 2, ty = (nz * sx - nx * sz) * l.h / 2, tz = (nx * sy - ny * sx) * l.h / 2;
        const x = base[o] - dx * 8, y = base[o + 1] - dyv * 8, z = base[o + 2] - dz * 8;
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
      const th = base[o + 9] + 0.12 * Math.sin(base[o + 10] * 0.003 - phase);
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

function frame() {
  requestAnimationFrame(frame);
  if (!segs.length) return;
  if (scrollY !== lastScroll) { lastScroll = scrollY; update(); dirty = true; }
  if (dirty) { renderer.render(scene, camera); dirty = false; }
}

let pending = 0, lastW = 0;
const schedule = () => { clearTimeout(pending); pending = setTimeout(build, 120); };
new ResizeObserver(schedule).observe(document.body);
addEventListener('resize', () => { if (innerWidth !== lastW) schedule(); });
build();
frame();
