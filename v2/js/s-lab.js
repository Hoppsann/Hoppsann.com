// ========== 04 LAB ==========
// Behaviour for this section only. Loaded with defer after rullen.js, so
// window.Rullen (language, ASCII engine, addAnim) is ready here.
// Check that elements exist first: the file also loads where the section is missing.
(() => {
  const R = window.Rullen;
  if (!R) return;
  const { t } = R;

  // ---- "dra for å snu" under the head scan, gone after the first drag ----
  for (const stage of document.querySelectorAll('.lab-stage')) {
    const cv = stage.querySelector('canvas[data-face]');
    const hint = stage.querySelector('.lab-hint');
    if (!cv || !hint) continue;
    let x0 = null;
    cv.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    cv.addEventListener('pointermove', (e) => {
      if (x0 !== null && Math.abs(e.clientX - x0) > 12) { hint.classList.add('gone'); x0 = null; }
    });
    cv.addEventListener('pointerup', () => { x0 = null; });
  }

  // ---- Gaussian splat ----
  // An element with data-splat="/v2/splat/scene.json" becomes an "open the 3D scene"
  // button once that file names a scene. Nothing from Spark loads until someone clicks.
  const rows = [...document.querySelectorAll('[data-splat]')];
  if (!rows.length) return;

  // v2/splat/scene.json says which file to show: { "file": "/v2/splat/scene.spz" }.
  // Empty means no scene yet, and the boxes stay as plain ASCII.
  let conf = null;
  const check = async (row) => {
    if (row.dataset.ready) return;
    row.dataset.ready = '1';
    try {
      conf ??= fetch(row.dataset.splat).then((r) => (r.ok ? r.json() : {}));
      const url = (await conf).file;
      if (url) enable(row, url);
    } catch (e) { /* no scene */ }
  };

  function enable(row, url) {
    const box = row.querySelector('.lab-box');
    const txt = row.querySelector('.lab-txt, figcaption');
    const open = () => openScene(url);
    if (box) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lab-open';
      box.append(b);
      b.addEventListener('click', open);
      const f = () => { b.textContent = t('Åpne 3D-scenen', 'Open the 3D scene'); };
      f(); R.onLang.push(f);
    }
    if (txt) {
      const l = document.createElement('button');
      l.type = 'button';
      l.className = 'lab-link';
      txt.append(l);
      l.addEventListener('click', open);
      const f = () => { l.textContent = t('Se scenen i 3D', 'See the scene in 3D'); };
      f(); R.onLang.push(f);
    }
  }

  // look for the file only when the section is close
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); check(e.target); }
    }, { rootMargin: '600px' });
    rows.forEach((r) => io.observe(r));
  } else rows.forEach(check);

  // ---- the viewer: a dialog with a small orbit control ----
  let dlg = null;
  let stop = null;

  function openScene(url) {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'splat-dlg';
      dlg.innerHTML = '<div class="msg m"></div><div class="sbar"><span></span><button class="btn light" type="button"></button></div><span class="tip m"></span>';
      document.body.append(dlg);
      dlg.querySelector('.sbar button').addEventListener('click', () => dlg.close());
      dlg.addEventListener('close', () => { stop?.(); stop = null; dlg.querySelector('canvas')?.remove(); document.documentElement.style.overflow = ''; });
      const f = () => {
        dlg.querySelector('.sbar button').textContent = t('Lukk', 'Close');
        dlg.querySelector('.tip').textContent = R.fine ? t('dra for å snu · rull for å zoome', 'drag to turn · scroll to zoom') : t('dra for å snu · knip for å zoome', 'drag to turn · pinch to zoom');
      };
      f(); R.onLang.push(f);
      dlg.setAttribute('aria-label', 'Gaussian splat');
    }
    const msg = dlg.querySelector('.msg');
    msg.textContent = t('Laster scenen …', 'Loading the scene …');
    msg.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    dlg.showModal();
    start(url, msg).catch((e) => { console.error(e); msg.textContent = t('Klarte ikke å laste scenen.', "Couldn't load the scene."); });
  }

  async function start(url, msg) {
    const [THREE, { SparkRenderer, SplatMesh }] = await Promise.all([
      import('/v2/vendor/three.module.min.js'),
      import('/v2/vendor/spark.module.min.js'),
    ]);
    if (!dlg.open) return;
    const renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor(0x05081a, 1);
    const cv = renderer.domElement;
    dlg.prepend(cv);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(55, 1, 0.01, 500);
    scene.add(new SparkRenderer({ renderer }));
    const mesh = new SplatMesh({ url });
    mesh.quaternion.set(1, 0, 0, 0);   // most scanners save y-down; flip it upright
    scene.add(mesh);

    const size = () => {
      const w = dlg.clientWidth, h = dlg.clientHeight;
      renderer.setSize(w, h, false);
      cam.aspect = w / h; cam.updateProjectionMatrix();
    };
    size();
    addEventListener('resize', size);

    await mesh.initialized;
    if (!dlg.open) { renderer.dispose(); return; }
    const box = mesh.getBoundingBox(true).applyMatrix4(mesh.matrixWorld);
    const target = box.getCenter(new THREE.Vector3());
    const radius = Math.max(0.1, box.getSize(new THREE.Vector3()).length() / 2);
    // back far enough that the whole scene fits, also on a tall phone screen
    const fit = radius / Math.tan((cam.fov * Math.PI) / 360) / Math.min(1, cam.aspect);
    let yaw = 0, pitch = 0.15, dist = fit * 1.05, auto = !R.reduce;
    msg.hidden = true;

    // drag to turn, wheel or pinch to zoom
    const ptrs = new Map();
    let pinch = 0;
    cv.addEventListener('pointerdown', (e) => { ptrs.set(e.pointerId, e); cv.setPointerCapture(e.pointerId); auto = false; });
    cv.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      if (ptrs.size === 1) {
        yaw -= (e.clientX - p.clientX) * 0.008;
        pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - p.clientY) * 0.006));
      }
      ptrs.set(e.pointerId, e);
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch) dist = Math.max(radius * 0.3, Math.min(fit * 3, dist * pinch / d));
        pinch = d;
      }
    });
    const lift = (e) => { ptrs.delete(e.pointerId); pinch = 0; };
    cv.addEventListener('pointerup', lift);
    cv.addEventListener('pointercancel', lift);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); auto = false; dist = Math.max(radius * 0.3, Math.min(fit * 3, dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });

    let last = performance.now();
    renderer.setAnimationLoop((tm) => {
      if (auto) yaw += Math.min(50, tm - last) * 0.00012;
      last = tm;
      cam.position.set(
        target.x + dist * Math.cos(pitch) * Math.sin(yaw),
        target.y + dist * Math.sin(pitch),
        target.z + dist * Math.cos(pitch) * Math.cos(yaw),
      );
      cam.lookAt(target);
      renderer.render(scene, cam);
    });
    stop = () => {
      renderer.setAnimationLoop(null);
      removeEventListener('resize', size);
      mesh.dispose?.();
      renderer.dispose();
    };
  }
})();
