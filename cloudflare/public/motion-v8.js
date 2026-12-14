'use strict';
// Home-only enhancement. Business state, routes and network calls remain in existing modules.
(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const home = () => document.body.dataset.storeView === 'home';
  const stage = document.querySelector('.sf-cat-stage');
  const art = stage?.querySelector('picture');
  let tiltFrame = 0, lastX = 0, lastY = 0;
  function resetTilt() {
    cancelAnimationFrame(tiltFrame); tiltFrame = 0;
    if (art) art.style.transform = '';
  }
  stage?.addEventListener('pointermove', event => {
    if (!home() || motion.matches || !fine.matches || event.pointerType !== 'mouse' || !art) return;
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    lastX = Math.max(-1, Math.min(1, (event.clientX - r.left) / r.width * 2 - 1));
    lastY = Math.max(-1, Math.min(1, (event.clientY - r.top) / r.height * 2 - 1));
    if (!tiltFrame) tiltFrame = requestAnimationFrame(() => {
      tiltFrame = 0;
      art.style.transform = 'perspective(800px) rotateX(' + (-lastY * 3) + 'deg) rotateY(' + (lastX * 3) + 'deg) translate3d(' + (lastX * 4) + 'px,' + (lastY * 4) + 'px,0)';
    });
  });
  stage?.addEventListener('pointerleave', resetTilt);
  motion.addEventListener?.('change', resetTilt);
  fine.addEventListener?.('change', resetTilt);
  document.addEventListener('sf-store-view', resetTilt);

  // Animate the existing filter's resulting visible items, never its business state.
  const filters = document.querySelector('.sf-home-filters');
  let filterFrame = 0;
  const running = new Set();
  function clearAnimations() {
    cancelAnimationFrame(filterFrame); filterFrame = 0;
    for (const a of running) a.cancel();
    running.clear();
  }
  filters?.addEventListener('click', event => {
    if (!event.target.closest('[data-home-filter]') || !home() || motion.matches) return;
    clearAnimations();
    filterFrame = requestAnimationFrame(() => {
      filterFrame = 0;
      if (!home() || motion.matches) return;
      const cards = document.querySelectorAll('.intel-home-grid .intel-home-item:not([hidden])');
      Array.from(cards).slice(0, 8).forEach((card, i) => {
        if (typeof card.animate !== 'function') return;
        const a = card.animate([{ opacity: .72, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 240, delay: Math.min(i * 22, 110), easing: 'cubic-bezier(.22,.8,.24,1)' });
        running.add(a);
        a.onfinish = a.oncancel = () => running.delete(a);
      });
    });
  });
  motion.addEventListener?.('change', clearAnimations);
  document.addEventListener('sf-store-view', clearAnimations);
})();
