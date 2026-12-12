(function () {
  'use strict';

  const root = document.documentElement;
  const hero = document.getElementById('hero');
  const evening = document.getElementById('daily');
  const visible = new Set();
  const pointer = { x: 0, y: 0, active: false, coarse: false, down: false, overUI: false, serial: 0 };
  const state = { pointer, time: 0, delta: 0, quality: 1 };
  const protectedArea = 'a,button,summary,input,label,h1,h2,h3,p,blockquote,.scene-stage,dialog,.site-nav';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let enabled = false;
  let frame = 0;
  let previous = 0;
  let slowFrames = 0;
  let lastInput = 0;
  function tick(now) {
    frame = 0;
    if (!enabled) return;
    const elapsed = previous ? now - previous : 16;
    previous = now;
    state.delta = Math.min(48, elapsed);
    state.time += state.delta;
    slowFrames = Math.max(0, slowFrames + (elapsed > 25 ? 1 : -1));
    if (slowFrames > 25) {
      state.quality = .68;
      slowFrames = 0;
    }
    if (pointer.coarse && !pointer.down && now - lastInput > 440) pointer.active = false;
    window.dispatchEvent(new CustomEvent('astralframe', { detail: state }));
    if (visible.size || now - lastInput < 1200) wake();
    else previous = 0;
  }

  function wake() {
    if (enabled && !frame) frame = requestAnimationFrame(tick);
  }

  function sync() {
    enabled = !document.hidden && !motion.matches && root.dataset.motion === 'on';
    visible.forEach(section => section.classList.toggle('in-view', enabled));
    if (enabled) {
      wake();
    } else {
      cancelAnimationFrame(frame);
      frame = previous = 0;
      pointer.active = pointer.down = false;
      window.dispatchEvent(new Event('astralpause'));
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else {
          visible.delete(entry.target);
          entry.target.classList.remove('in-view');
        }
      }
      sync();
    });
    observer.observe(hero);
    observer.observe(evening);
    observer.observe(document.getElementById('experience'));
  }

  function sample(event) {
    if (!enabled || !event.isPrimary) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.coarse = event.pointerType === 'touch';
    pointer.active = true;
    pointer.overUI = Boolean(event.target.closest(protectedArea)) || !getSelection().isCollapsed;
    if (event.target.matches('.button.primary,.scene-control')) {
      event.target.style.setProperty('--lit-x',event.offsetX+'px');
      event.target.style.setProperty('--lit-y',event.offsetY+'px');
    }
    if (event.type === 'pointerdown') {
      pointer.serial++;
      pointer.down = true;
    }
    if (event.type === 'pointerup') pointer.down = false;
    lastInput = performance.now();
    wake();
  }

  function leave() {
    pointer.active = pointer.down = false;
    lastInput = performance.now();
    wake();
  }

  for (const type of ['pointermove','pointerdown','pointerup']) {
    document.addEventListener(type, sample, { passive: true });
  }
  document.documentElement.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch') leave();
  });
  window.addEventListener('blur', leave);
  document.addEventListener('pointercancel', leave);
  document.addEventListener('scroll', leave, { passive: true });
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  if (motion.addEventListener) motion.addEventListener('change', sync);
  sync();
})();
