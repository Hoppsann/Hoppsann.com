// =========================================
// RULLEN — the 3D film strip
//
// A ribbon of 35mm film (sprocket holes, edge print, the photos
// as frames) follows a spline down the page. It unrolls as you
// scroll, rolls over slowly each time it crosses the page, and a
// small twist wave runs along it while you scroll.
//
// One world unit = one CSS pixel at z = 0, so the spline is built
// straight from page coordinates of the sections.
// =========================================
import * as THREE from '/v2/vendor/three.module.min.js';

const canvas = document.getElementById('film');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- film texture ----------
const TW = 4080, TH = 320;            // 12 frames, stays under 4096 for phones
const PITCH = 340, FX = 12, FY = 54, FW = 316, FH = 211;
const FRAMES = ['opera-maake', 'rosa-skog', 'tarn', 'fyr', 'furu', 'deichman', 'ku', 'vindmolle', 'opera', 'uthus', 'vintertre', 'betong'];

const tc = document.createElement('canvas');
tc.width = TW; tc.height = TH;
const g = tc.getContext('2d');
const imgs = FRAMES.map(() => null);

function drawFilm() {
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
      g.drawImage(im, x + (FW - w) / 2, FY + (FH - h) / 2, w, h);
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

    // edge print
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

const tex = new THREE.CanvasTexture(tc);
tex.colorSpace = THREE.SRGBColorSpace;
tex.wrapS = THREE.RepeatWrapping;
tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.05 });
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false });

let geo = null, mesh = null, shadow = null;
let base = null;           // per sample: point, side vector, normal, twist, arc length
let ys = null;             // page y per sample, made monotonic
let n = 0, width = 120;
let dirty = true, lastScroll = -1;

drawFilm();
FRAMES.forEach((name, i) => {
  const im = new Image();
  im.decoding = 'async';
  im.onload = () => { imgs[i] = im; drawFilm(); };
  im.src = `/v2/img/${name}-800.webp`;
});
document.fonts?.ready.then(drawFilm);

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
  const secs = [...document.querySelectorAll('#innhold, [data-side]')].map((el) => ({ el, side: el.dataset.side || 'L', ...pageBox(el) }));
  const pts = [P(W * 0.78, -260, 260), P(W * 0.84, hero.bottom * 0.28, 160), P(W * 0.42, hero.bottom - 60, 320)];

  secs.forEach((s, i) => {
    const x = s.side === 'R' ? xR : xL;
    const h = s.bottom - s.top;
    const z1 = (i % 2 ? -1 : 1) * 70;
    pts.push(P(x, s.top + 160, z1));
    if (h > 900) pts.push(P(x, s.top + h * 0.5, -z1 * 0.6));
    pts.push(P(x, s.bottom - 300, z1 * 0.5));
    const nx = secs[i + 1];
    if (!nx) { pts.push(P(x, s.bottom - 60, 40)); return; }
    const x2 = nx.side === 'R' ? xR : xL;
    if (x2 === x) {
      // same side twice: swing out over the page and back
      const dir = s.side === 'R' ? -1 : 1;
      pts.push(P(x + dir * Math.min(W * 0.32, 420), s.bottom - 40, 240));
    } else {
      pts.push(P(W * 0.5, s.bottom - 70, 300));
    }
  });
  return pts;
}

// ---------- build ribbon ----------
function build() {
  const W = innerWidth, H = innerHeight;
  lastW = W;
  CH = Math.round(H * 2);
  canvas.style.height = CH + 'px';
  renderer.setSize(W, CH, false);
  place(scrollY, H, W);

  width = W < 900 ? 58 : 118;
  const curve = new THREE.CatmullRomCurve3(controlPoints(W), false, 'centripetal');
  const len = curve.getLength();
  n = Math.max(2, Math.ceil(len / 7));
  const pts = curve.getSpacedPoints(n);
  const count = pts.length;

  base = new Float32Array(count * 11);
  ys = new Float32Array(count);
  const Z = new THREE.Vector3(0, 0, 1);
  const T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3();

  // find where the strip runs sideways, and give each run one slow, full roll
  const sideways = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(count - 1, i + 1)];
    T.subVectors(b, a).normalize();
    sideways[i] = Math.abs(T.x) > 0.35 ? 1 : 0;
  }
  // collect the sideways runs, then give each one a full turn that is spread out
  // well past the run itself, so the strip rolls over slowly instead of flipping
  const runs = [];
  for (let i = 0; i < count;) {
    if (sideways[i]) {
      let j = i;
      while (j < count && sideways[j]) j++;
      runs.push([i, j - 1]);
      i = j;
    } else i++;
  }
  const arc = new Float32Array(count);
  for (let k = 1; k < count; k++) arc[k] = arc[k - 1] + pts[k].distanceTo(pts[k - 1]);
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

  let s = 0, maxY = -Infinity;
  for (let k = 0; k < count; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(count - 1, k + 1)];
    T.subVectors(b, a).normalize();
    S.crossVectors(T, Z);
    if (S.lengthSq() < 1e-6) S.set(1, 0, 0);
    S.normalize();
    N.crossVectors(S, T).normalize();
    if (k > 0) s += pts[k].distanceTo(pts[k - 1]);
    const o = k * 11;
    base[o] = pts[k].x; base[o + 1] = pts[k].y; base[o + 2] = pts[k].z;
    base[o + 3] = S.x; base[o + 4] = S.y; base[o + 5] = S.z;
    base[o + 6] = N.x; base[o + 7] = N.y; base[o + 8] = N.z;
    base[o + 9] = twist[k]; base[o + 10] = s;
    maxY = Math.max(maxY, -pts[k].y);
    ys[k] = maxY;
  }

  const pos = new Float32Array(count * 2 * 3);
  const uv = new Float32Array(count * 2 * 2);
  const idx = new Uint32Array((count - 1) * 6);
  const uScale = 1 / (width * (TW / TH));
  for (let k = 0; k < count; k++) {
    const u = base[k * 11 + 10] * uScale;
    uv.set([u, 1, u, 0], k * 4);
    if (k < count - 1) {
      const a = k * 2;
      idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], k * 6);
    }
  }

  if (geo) geo.dispose();
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));

  if (!mesh) {
    mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    shadow = new THREE.Mesh(geo, shadowMat);
    shadow.frustumCulled = false;
    shadow.position.set(18, -30, -120);
    shadow.renderOrder = -1;
    scene.add(shadow, mesh);
  } else {
    mesh.geometry = geo;
    shadow.geometry = geo;
  }
  writeVerts(-Infinity, Infinity, reduce ? 0 : scrollY * 0.002);
  lastScroll = -1;
  dirty = true;
}

// ---------- per frame ----------
// The canvas sits in the page (position:absolute), two screens tall, so
// the browser scrolls it together with everything else and it never lags
// behind. It is only moved and redrawn for a new stretch when you scroll
// near its edge. The camera eye still follows the viewport, so the
// perspective is the same as if the canvas were fixed.
let T = 0, CH = 0;

function place(sy, H, W) {
  const doc = document.documentElement.scrollHeight;
  T = Math.max(0, Math.min(sy - (CH - H) / 2, doc - CH));
  canvas.style.transform = `translate3d(0,${T}px,0)`;
}

function update() {
  const W = innerWidth, H = innerHeight;
  const sy = scrollY;
  if (sy < T + H * 0.2 || sy + H > T + CH - H * 0.2) place(sy, H, W);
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
  geo.setDrawRange(0, Math.max(0, shown - 1) * 6);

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
  const count = ys.length;
  const pos = geo.attributes.position.array;
  const nor = geo.attributes.normal.array;
  const half = width / 2;
  for (let k = 0; k < count; k++) {
    const o = k * 11;
    const py = -base[o + 1];
    if (py < top || py > bottom) continue;
    const th = base[o + 9] + 0.12 * Math.sin(base[o + 10] * 0.003 - phase);
    const c = Math.cos(th), s = Math.sin(th);
    const sx = base[o + 3] * c + base[o + 6] * s;
    const syv = base[o + 4] * c + base[o + 7] * s;
    const sz = base[o + 5] * c + base[o + 8] * s;
    const nx = base[o + 6] * c - base[o + 3] * s;
    const ny = base[o + 7] * c - base[o + 4] * s;
    const nz = base[o + 8] * c - base[o + 5] * s;
    const v = k * 6;
    pos[v] = base[o] + sx * half; pos[v + 1] = base[o + 1] + syv * half; pos[v + 2] = base[o + 2] + sz * half;
    pos[v + 3] = base[o] - sx * half; pos[v + 4] = base[o + 1] - syv * half; pos[v + 5] = base[o + 2] - sz * half;
    nor[v] = nor[v + 3] = nx; nor[v + 1] = nor[v + 4] = ny; nor[v + 2] = nor[v + 5] = nz;
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
}

function frame() {
  requestAnimationFrame(frame);
  if (!geo) return;
  if (scrollY !== lastScroll) { lastScroll = scrollY; update(); dirty = true; }
  if (dirty) { renderer.render(scene, camera); dirty = false; }
}

let pending = 0, lastW = 0;
const schedule = () => { clearTimeout(pending); pending = setTimeout(build, 120); };
new ResizeObserver(schedule).observe(document.body);
addEventListener('resize', () => { if (innerWidth !== lastW) schedule(); });
build();
frame();
