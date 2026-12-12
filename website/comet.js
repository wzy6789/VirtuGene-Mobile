// The page clock owns input, motion preferences and frame scheduling.
(function () {
  'use strict';

  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');
  if (!pen) return;
  canvas.className = 'comet-light';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;user-select:none';
  document.body.append(canvas);

  const nav = document.getElementById('site-nav');
  const path = [];
  const dust = [];
  const pulses = [];
  let top = 0;
  let dirty;
  let last;
  let serial = 0;
  let onPaper = false;
  let pageMoved = true;
  let opacity = 0;
  let moonX = 0;
  let moonY = 0;

  // Prepare all soft light textures once. Strokes remain crisp at any pixel ratio.
  function sprite(color, star) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 128;
    const ctx = tile.getContext('2d');
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, color);
    glow.addColorStop(.16, color + 'a6');
    glow.addColorStop(.48, color + '38');
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
    if (star) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(64, 0);
      ctx.quadraticCurveTo(66, 61, 116, 64);
      ctx.quadraticCurveTo(66, 67, 64, 128);
      ctx.quadraticCurveTo(62, 67, 12, 64);
      ctx.quadraticCurveTo(62, 61, 64, 0);
      ctx.fill();
    }
    return tile;
  }

  const night = {
    core: '#fff9f2', edge: '#e3b8ff', gold: '#fbc8bc',
    aura: sprite('#c6a0ff'), spark: sprite('#fff4ef', true)
  };
  const paper = {
    core: '#763786', edge: '#a863c4', gold: '#b97943',
    aura: sprite('#9a54bd'), spark: sprite('#8c4594', true)
  };

  function erase() {
    if (!dirty) return;
    pen.clearRect(dirty.left, dirty.top, dirty.right - dirty.left, dirty.bottom - dirty.top);
    dirty = null;
  }

  function cover(x, y, radius) {
    if (!dirty) dirty = { left: x, right: x, top: y, bottom: y };
    dirty.left = Math.min(dirty.left, Math.floor(x - radius));
    dirty.top = Math.min(dirty.top, Math.floor(y - radius));
    dirty.right = Math.max(dirty.right, Math.ceil(x + radius));
    dirty.bottom = Math.max(dirty.bottom, Math.ceil(y + radius));
  }

  function clear() {
    erase();
    path.length = dust.length = pulses.length = 0;
    opacity = 0;
    last = null;
    pageMoved = true;
  }

  function resize() {
    clear();
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt(3600000 / (width * height)));
    canvas.width = Math.ceil(width * ratio);
    canvas.height = Math.ceil(height * ratio);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    pen.scale(ratio, ratio);
    pen.lineCap = pen.lineJoin = 'round';
    top = nav ? Math.ceil(nav.getBoundingClientRect().bottom) : 0;
    pen.beginPath();
    pen.rect(0, top, width, height - top);
    pen.clip();
  }

  function stamp(texture, x, y, radius, alpha) {
    pen.globalAlpha = alpha;
    pen.drawImage(texture, x - radius, y - radius, radius * 2, radius * 2);
    cover(x, y, radius + 2);
  }

  function shed(x, y, time, strength, coarse, burst) {
    const angle = Math.random() * 2 * Math.PI;
    const spread = burst ? 22 + Math.random() * 66 : 4 + Math.random() * 20;
    dust.push({
      x, y, time, strength,
      dx: Math.cos(angle) * spread,
      dy: Math.sin(angle) * spread - 7,
      radius: Math.random() < .25 ? 5 + Math.random() * 5 : 1.8 + Math.random() * 2.8,
      life: 270 + Math.random() * (burst ? 320 : 225)
    });
    if (dust.length > (coarse ? 12 : 24)) dust.shift();
  }

  function emit(pointer, time, distance) {
    const { x, y, coarse, overUI } = pointer;
    if (pointer.serial !== serial && !overUI) {
      if (pulses.length === 2) pulses.shift();
      pulses.push({ x, y, time, radius: coarse ? 56 : 87 });
      for (let n = 0; n < (coarse ? 7 : 13); n++) shed(x, y, time, 1, coarse, true);
    }
    if (!last || distance > 160 || !distance || overUI) return;
    const tail = path[path.length - 1];
    const speed = Math.min(1, distance / Math.max(1, time - last.time));
    const point = { x, y, time, strength: .34 + speed * .66 };
    if (tail && time - tail.time < 11 && distance < 5) return;
    path.push(point);
    if (path.length > (coarse ? 12 : 24)) path.shift();
    if (distance > 2.5) {
      const n = distance > 25 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const t = Math.random();
        shed(x + t * (last.x - x), y + t * (last.y - y), time, point.strength, coarse, false);
      }
    }
  }

  // Offset the filaments across the normal of the actual pointer path.
  // The curl opens towards the tail and collapses to a single point at the tip.
  function ribbon(time, lifetime, side, width, color, alpha) {
    const count = path.length;
    if (count < 2) return;
    const head = path[count - 1];
    const fade = 1 - (time - head.time) / lifetime;
    const tail = path[0];
    const gradient = pen.createLinearGradient(tail.x, tail.y, head.x, head.y);
    gradient.addColorStop(0, color + '00');
    gradient.addColorStop(.42, color + 'a0');
    gradient.addColorStop(1, color);
    pen.globalAlpha = fade * alpha;
    pen.strokeStyle = gradient;
    pen.lineWidth = width;
    pen.beginPath();
    let px, py;
    for (let i = 0; i < count; i++) {
      const point = path[i];
      const before = path[Math.max(0, i - 1)];
      const after = path[Math.min(count - 1, i + 1)];
      const dx = after.x - before.x;
      const dy = after.y - before.y;
      const age = (time - point.time) / lifetime;
      const wave = Math.sin(point.time * .016 + side * .6) * 6 + 4;
      const bend = side * wave * Math.sin(age * Math.PI) * point.strength / Math.max(1, Math.hypot(dx, dy));
      const x = point.x - dy * bend;
      const y = point.y + dx * bend;
      if (!i) pen.moveTo(x, y);
      else pen.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      px = x;
      py = y;
      if (!side) cover(x, y, 18);
    }
    pen.lineTo(head.x, head.y);
    pen.stroke();
  }

  function draw(event) {
    const { time, delta, pointer, quality = 1 } = event.detail;
    const { x, y, active, coarse, overUI } = pointer;
    const live = active && y > top;
    const lifetime = (coarse ? 205 : 300) * quality;
    while (path.length && time - path[0].time >= lifetime) path.shift();
    const moved = !last || x !== last.x || y !== last.y;
    const pressed = pointer.serial !== serial;
    const strength = live ? (overUI ? .12 : 1) : 0;
    const resting = !path.length && !dust.length && !pulses.length;
    if (resting && !live && !opacity) {
      serial = pointer.serial;
      return;
    }
    if (resting && live && !moved && !pressed && !pageMoved &&
        opacity === strength && Math.abs(moonX - x) + Math.abs(moonY - y) < .25) return;

    erase();
    if (live && (pageMoved || moved)) {
      const surface = document.elementFromPoint(x, y);
      onPaper = !!surface?.closest('#experience,#memory,#gallery,#download');
      pageMoved = false;
    }
    const palette = onPaper ? paper : night;
    if (live && (moved || pressed)) {
      const distance = last ? Math.hypot(last.x - x, last.y - y) : 0;
      if (!last || distance > 160 || (last.overUI && !overUI)) {
        moonX = x;
        moonY = y;
        path.length = 0;
      }
      emit(pointer, time, distance);
      last = { x, y, time, overUI };
    }
    serial = pointer.serial;
    if (!live) last = null;
    const follow = 1 - Math.exp(-delta / 53);
    if (live) {
      moonX += (x - moonX) * follow;
      moonY += (y - moonY) * follow;
    }
    opacity += (strength - opacity) * follow;
    if (Math.abs(opacity - strength) < .005) opacity = strength;
    const ink = overUI ? .22 : 1;
    if (path.length > 1) {
      if (quality === 1) ribbon(time, lifetime, 0, 5, palette.edge, ink * .14);
      ribbon(time, lifetime, 1, .9, palette.edge, ink * .88);
      ribbon(time, lifetime, -1, .78, palette.gold, ink * .74);
      ribbon(time, lifetime, 0, 1.35, palette.core, ink * .98);
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const grain = dust[i];
      const t = (time - grain.time) / grain.life;
      if (t >= 1) {
        dust.splice(i, 1);
        continue;
      }
      const drift = 1 - (1 - t) ** 2;
      stamp(palette.spark, grain.x + grain.dx * drift, grain.y + grain.dy * drift,
        grain.radius * (1 - t * .45), (1 - t) * grain.strength * ink);
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const pulse = pulses[i];
      const t = (time - pulse.time) / 590;
      if (t >= 1) {
        pulses.splice(i, 1);
        continue;
      }
      const radius = pulse.radius * (1 - (1 - t) ** 3);
      cover(pulse.x, pulse.y, radius + 4);
      stamp(palette.aura, pulse.x, pulse.y, 28 + radius, .55 * (1 - t) ** 2);
      for (const sign of [-1, 1]) {
        pen.globalAlpha = .9 * (1 - t) ** 1.5;
        pen.strokeStyle = sign < 0 ? palette.core : palette.gold;
        pen.lineWidth = 1.55 - t;
        pen.beginPath();
        pen.ellipse(pulse.x, pulse.y, radius, radius * .6, sign * (.35 - t * .2), 0, 2 * Math.PI);
        pen.stroke();
      }
    }
    if (opacity > 0) {
      const veil = overUI ? Math.min(.12, opacity) : opacity;
      stamp(palette.aura, moonX, moonY, coarse ? 58 : 92, veil * .31);
      stamp(palette.spark, moonX, moonY, coarse ? 18 : 15, veil * .9);
      if (live && !overUI && Math.hypot(x - moonX, y - moonY) > 12) {
        stamp(palette.spark, x, y, 7, opacity);
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('scroll', () => { pageMoved = true; }, { passive: true });
  window.addEventListener('astralframe', draw);
  window.addEventListener('astralpause', clear);
})();
