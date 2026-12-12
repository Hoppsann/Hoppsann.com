// ========== 03 FPV ==========
// Behaviour for this section only. Loaded with defer after rullen.js, so
// window.Rullen (language, ASCII engine, addAnim) is ready here.
// Check that elements exist first: the file also loads where the section is missing.
(() => {
  const R = window.Rullen;
  if (!R) return;

  // ---------- FPV videos: a file in data-video replaces the static ----------
  for (const fig of document.querySelectorAll('.vid[data-video]')) {
    const src = fig.dataset.video;
    if (!src) continue;
    const v = document.createElement('video');
    Object.assign(v, { src, muted: true, loop: true, playsInline: true, preload: 'metadata', controls: false });
    if (fig.dataset.poster) v.poster = fig.dataset.poster;
    v.setAttribute('aria-label', fig.querySelector('figcaption b')?.textContent || 'Video');
    const old = fig.querySelector('canvas');
    if (old) { R.removeAnim(old); old.replaceWith(v); }
    fig.classList.add('has');
    fig.querySelector('.soon')?.remove();
    if (!R.reduce) new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }).observe(v);
    v.addEventListener('click', () => (v.paused ? v.play() : v.pause()));
  }
})();
