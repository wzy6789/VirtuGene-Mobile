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
  let ink = 1;
  let dustDistance = 0;
  let smoothSpeed = 0;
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
    smoothSpeed = dustDistance = 0;
    ink = 1;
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
    const spread = burst ? 18 + Math.random() * 56 : 3 + Math.random() * 17;
    dust.push({
      x, y, time, strength,
      dx: Math.cos(angle) * spread,
      dy: Math.sin(angle) * spread * (burst ? .68 : 1) - 9,
      radius: Math.random() < .23 ? 5 + Math.random() * 5 : 1.6 + Math.random() * 2.8,
      life: 330 + Math.random() * (burst ? 380 : 280)
    });
    if (dust.length > (coarse ? 12 : 24)) dust.shift();
  }

  function emit(pointer, time, distance, quality) {
    const { x, y, coarse, overUI, press } = pointer;
    if (pointer.serial !== serial && press && time-press.time < 150) {
      if (pulses.length === 2) pulses.shift();
      pulses.push({ x:press.x, y:press.y, time, radius: coarse ? 59 : 85 });
      for (let n = 0; n < (coarse ? 7 : 12); n++) shed(press.x, press.y, time, 1, coarse, true);
    }
    if (!last || distance > 160 || !distance || overUI || last.overUI) return;
    const dt = Math.max(1, time-last.time);
    const speed = Math.min(1, distance/dt);
    smoothSpeed += (speed-smoothSpeed)*(1-Math.exp(-dt/41));
    const strength = .3 + smoothSpeed*.7;
    // Replace only the uncommitted tip between samples. The tail keeps its
    // span at 60, 120 and 144 Hz, while the tip stays under the pointer.
    const step = coarse ? 20 : 14;
    const prior = path[path.length-2];
    if (prior && time-prior.time < step) path.pop();
    path.push({ x, y, time, strength });
    if (path.length > (coarse ? 12 : 24)) path.shift();
    const spacing = (coarse ? 18 : 12) / quality;
    dustDistance += distance;
    for (let i=0; i<3 && dustDistance>=spacing; i++) {
      dustDistance -= spacing;
      const t = Math.min(1,dustDistance/distance);
      shed(x + t*(last.x-x), y + t*(last.y-y), time, strength, coarse, false);
    }
    dustDistance %= spacing;
  }

  // Offset the filaments across the normal of the actual pointer path.
  // The curl opens towards the tail and collapses to a single point at the tip.
  function ribbon(time, lifetime, side, width, color, alpha) {
    const count = path.length;
    if (count < 2) return;
    const head = path[count - 1];
    const fade = (1 - (time - head.time) / lifetime) ** 1.6;
    const tail = path[0];
    const gradient = pen.createLinearGradient(tail.x, tail.y, head.x, head.y);
    gradient.addColorStop(0, color + '00');
    gradient.addColorStop(.42, color + 'a0');
    gradient.addColorStop(1, color);
    pen.globalAlpha = fade * alpha * (.6+.4*head.strength);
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
      const wave = Math.sin(point.time * .011 + side * .55) * 5 + 5;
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
    const lifetime = (coarse ? 214 : 307) * quality;
    while (path.length && time - path[0].time >= lifetime) path.shift();
    const moved = !last || x !== last.x || y !== last.y || overUI !== last.overUI;
    const pressed = pointer.serial !== serial;
    const strength = live && !overUI ? 1 : 0;
    const resting = !path.length && !dust.length && !pulses.length;
    if (resting && !live && !opacity) {
      serial = pointer.serial;
      return;
    }
    if (resting && live && !moved && !pressed && onPaper===pointer.paper &&
        opacity === strength && Math.abs(moonX - x) + Math.abs(moonY - y) < .25) return;

    erase();
    if (live) onPaper = pointer.paper;
    const palette = onPaper ? paper : night;
    if (live && (moved || pressed)) {
      const distance = last ? Math.hypot(last.x - x, last.y - y) : 0;
      if (!last || distance > 160 || (last.overUI && !overUI)) {
        moonX = x;
        moonY = y;
        path.length = 0;
        smoothSpeed = dustDistance = 0;
      }
      emit(pointer, time, distance, quality);
      last = { x, y, time, overUI };
    }
    serial = pointer.serial;
    if (!live) last = null;
    const follow = 1 - Math.exp(-delta / 44);
    if (live) {
      moonX += (x - moonX) * follow;
      moonY += (y - moonY) * follow;
    }
    opacity += (strength - opacity) * (1-Math.exp(-delta/(live ? 63 : 112)));
    if (Math.abs(opacity - strength) < .005) opacity = strength;
    ink += ((overUI ? .06 : 1)-ink)*(1-Math.exp(-delta/(overUI ? 33 : 85)));
    if (path.length > 1) {
      if (quality === 1) ribbon(time, lifetime, 0, 6, palette.edge, ink * .14);
      ribbon(time, lifetime, 1, .94, palette.edge, ink * .85);
      ribbon(time, lifetime, -1, .8, palette.gold, ink * .78);
      ribbon(time, lifetime, 0, 1.25, palette.core, ink * .94);
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const grain = dust[i];
      const t = (time - grain.time) / grain.life;
      if (t >= 1) {
        dust.splice(i, 1);
        continue;
      }
      const drift = 1 - (1 - t) ** 2;
      const glimmer = .75+.25*Math.sin(t*10+grain.dx);
      stamp(palette.spark, grain.x + grain.dx * drift, grain.y + grain.dy * drift,
        grain.radius * (1 - t * .5), glimmer * (1 - t*t) * grain.strength * ink);
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const pulse = pulses[i];
      const t = (time - pulse.time) / 760;
      if (t >= 1) {
        pulses.splice(i, 1);
        continue;
      }
      const radius = pulse.radius * (1 - (1 - t) ** 2.35);
      cover(pulse.x, pulse.y, radius + 4);
      stamp(palette.aura, pulse.x, pulse.y, 28 + radius, .49 * (1 - t) ** 2);
      for (let ring=0; ring<2; ring++) {
        const progress = (t - ring*.12)/(1-ring*.12);
        if (progress <= 0) continue;
        const r = ring ? pulse.radius*.78*(1-(1-progress)**2.1) : radius;
        pen.globalAlpha = (ring ? .62 : .88) * (1-progress)**1.7;
        pen.strokeStyle = ring ? palette.gold : palette.core;
        pen.lineWidth = 1.45 - progress;
        pen.beginPath();
        pen.ellipse(pulse.x, pulse.y, r, r * (.68-progress*.29), -.07, 0, 2 * Math.PI);
        pen.stroke();
      }
    }
    if (opacity > 0) {
      const veil = opacity * ink;
      stamp(palette.aura, moonX, moonY, coarse ? 54 : 86, veil * .3);
      stamp(palette.spark, moonX, moonY, coarse ? 18 : 14, veil * .92);
      if (live && !overUI && Math.hypot(x - moonX, y - moonY) > 12) {
        stamp(palette.spark, x, y, 7, opacity);
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('astralframe', draw);
  window.addEventListener('astralpause', clear);
})();
