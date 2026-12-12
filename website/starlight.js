(function () {
  'use strict';

  const root = document.documentElement;
  const hero = document.getElementById('hero');
  const evening = document.getElementById('daily');
  const fireflies = evening.querySelector('.fireflies');
  const ctx = fireflies.getContext('2d');
  const visible = new Set();
  const pointer = {
    x: 0, y: 0, active: false, coarse: false, down: false, overUI: false,
    paper: false, serial: 0, press: null, updated: -Infinity
  };
  const state = { pointer, time: 0, delta: 0, quality: 1 };
  const protectedArea = 'a,button,summary,input,textarea,select,label,h1,h2,h3,p,blockquote,figcaption,fieldset,.hero-message,.audition,.persona,.keepsake,.planner,.scene-stage,dialog,.site-nav';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let enabled = false;
  let frame = 0;
  let previous = 0;
  let slowTime = 0;
  let stableTime = 0;
  let hitDirty = false;
  let surface = null;
  let lit = null;
  let litX = 0, litY = 0, localX = 0, localY = 0;
  let centerX = 0, centerY = 0;
  let lastInput = 0;
  let lastPaint = 0, eveningY = 0, clearing = 0, shore = 0;
  let fireflyX = 0, fireflyY = 0, reach = 0;
  const motes = Array.from({length: 40}, (_, i) => ({
    x: (i * .61803399 + .27) % 1,
    y: (i * .41421356 + .61) % 1,
    speed: .4 + (i % 7) * .12,
    size: i % 6 === 0 ? 26 : 8 + (i % 4) * 3
  }));
  const ember = document.createElement('canvas');
  ember.width = ember.height = 64;
  const brush = ember.getContext('2d');
  const halo = brush.createRadialGradient(32,32,0,32,32,32);
  halo.addColorStop(0,'#fff9eb');
  halo.addColorStop(.09,'#fff1ce');
  halo.addColorStop(.2,'#ffd6b599');
  halo.addColorStop(1,'#ffc9bd00');
  brush.fillStyle = halo;
  brush.fillRect(0,0,64,64);

  const focus = evening.querySelector('.daily-focus');
  const pages = evening.querySelector('.world-pages');
  function measureShore() {
    const box = evening.getBoundingClientRect();
    eveningY = box.top + scrollY;
    clearing = focus.getBoundingClientRect().bottom - box.top;
    shore = pages.getBoundingClientRect().top - box.top;
    if (fireflies.width !== Math.round(box.width)) fireflies.width = Math.round(box.width);
    if (fireflies.height !== Math.round(box.height)) fireflies.height = Math.round(box.height);
  }
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(measureShore);
    for (const layer of [evening, focus, pages, document.body]) observer.observe(layer);
  } else {
    measureShore();
    window.addEventListener('resize', measureShore);
  }

  function eveningLight() {
    if (!ctx || !visible.has(evening)) return;
    const interval = 1000 / (state.quality < 1 ? 24 : 40);
    const elapsed = state.time - lastPaint;
    if (elapsed < interval - .5) return;
    lastPaint = elapsed >= interval*2 ? state.time : lastPaint + interval;
    const w = fireflies.width, h = fireflies.height;
    const seconds = state.time / 1000;
    ctx.clearRect(0,0,w,h);
    const count = Math.floor((w < 760 || pointer.coarse ? 16 : motes.length) * state.quality);
    const follow = 1 - Math.exp(-Math.min(70,elapsed) / 130);
    fireflyX += (pointer.x - fireflyX) * follow;
    fireflyY += (pointer.y + scrollY - eveningY - fireflyY) * follow;
    reach += ((pointer.active && !pointer.overUI ? 1 : 0) - reach) * follow;
    for (let i=0; i<count; i++) {
      const mote = motes[i];
      const phase = seconds * mote.speed + i;
      const x = mote.x*w + Math.sin(phase*.71)*19 + Math.sin(phase*1.4)*5;
      const y = clearing + 24 + mote.y*(shore-clearing-48) + Math.cos(phase*.64)*12;
      const dx = fireflyX - x, dy = fireflyY - y;
      const near = reach * Math.max(0,1-(dx*dx + dy*dy)/22000) ** 2;
      const flicker = (.5+.5*Math.sin(phase)) ** 3;
      const radius = mote.size * (.36 + .18*flicker + .24*near);
      ctx.globalAlpha = .09 + .56*flicker + .34*near;
      ctx.drawImage(ember,x+(.22*dx-.11*dy)*near-radius,y+(.22*dy+.11*dx)*near-radius,2*radius,2*radius);
    }
  }

  function tick(now) {
    frame = 0;
    if (!enabled) return;
    const elapsed = previous ? now - previous : 16;
    previous = now;
    state.delta = Math.min(48, elapsed);
    state.time += state.delta;
    // Measure sustained frame pressure, not an isolated tab switch or a scroll.
    slowTime = Math.max(0, slowTime + (elapsed > 25 ? state.delta : -state.delta * 2));
    stableTime = elapsed < 21 ? stableTime + elapsed : 0;
    if (slowTime > 850 && state.quality === 1) {
      state.quality = .72;
      stableTime = 0;
    } else if (state.quality < 1 && stableTime > 4500) {
      state.quality = 1;
      slowTime = 0;
    }
    if (pointer.coarse && !pointer.down && now - lastInput > 440) pointer.active = false;
    if (hitDirty && pointer.active) {
      trackSurface(document.elementFromPoint(pointer.x, pointer.y));
      hitDirty = false;
    }
    if (lit && pointer.active) {
      const follow = 1 - Math.exp(-state.delta / 48);
      if (Math.abs(litX-localX)+Math.abs(litY-localY) > .3) {
        litX += (localX-litX)*follow;
        litY += (localY-litY)*follow;
        lit.style.setProperty('--lit-x', litX.toFixed(1)+'px');
        lit.style.setProperty('--lit-y', litY.toFixed(1)+'px');
      }
    }
    eveningLight();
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
      pointer.press = null;
      reach = 0;
      surface = lit = null;
      ctx?.clearRect(0,0,fireflies.width,fireflies.height);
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
    observer.observe(document.getElementById('gallery'));
    observer.observe(evening);
    observer.observe(document.getElementById('experience'));
  }

  function trackSurface(target) {
    surface = target;
    pointer.paper = !!target?.closest('#memory,#download');
    pointer.overUI = !target || !!target.closest(protectedArea) || getSelection()?.isCollapsed === false;
    const button = target?.closest('.button.primary,.scene-control,.memory-switch');
    if (button !== lit) {
      lit = button;
      if (lit) {
        centerX = lit.clientWidth * .5;
        centerY = lit.clientHeight * .5;
        litX = litY = 0;
        lit.style.removeProperty('--lit-x');
        lit.style.removeProperty('--lit-y');
      }
    }
    if (lit && hitDirty) {
      const rect = lit.getBoundingClientRect();
      localX = pointer.x - rect.left - centerX;
      localY = pointer.y - rect.top - centerY;
    }
  }

  function sample(event) {
    if (!enabled || !event.isPrimary) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.coarse = event.pointerType === 'touch';
    pointer.active = true;
    pointer.updated = state.time;
    hitDirty = false;
    trackSurface(event.target);
    if (lit) {
      localX = event.offsetX - centerX;
      localY = event.offsetY - centerY;
    }
    if (event.type === 'pointerdown') {
      if (!pointer.overUI && event.button === 0) {
        pointer.serial++;
        pointer.press = { x: pointer.x, y: pointer.y, pageY: event.pageY, time: state.time, lake: hero.contains(surface) };
      }
      pointer.down = true;
    }
    if (event.type === 'pointerup') pointer.down = false;
    lastInput = performance.now();
    wake();
  }

  function leave() {
    pointer.active = pointer.down = false;
    surface = lit = null;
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
  document.addEventListener('scroll', () => {
    if (!pointer.active) return;
    if (pointer.coarse) return leave();
    hitDirty = true;
    lastInput = performance.now();
    wake();
  }, { passive: true });
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  if (motion.addEventListener) motion.addEventListener('change', sync);
  sync();
})();
