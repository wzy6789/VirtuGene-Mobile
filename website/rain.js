(function () {
  'use strict';

  const section = document.getElementById('experience');
  const photo = section && section.querySelector('.rain-window img');
  if (!photo || !window.ResizeObserver) return;

  // Coordinates are fractions of each source photograph, before object-fit crops it.
  const wide = { cup: [.251, .707], panes: [[.002, .259], [.302, .668]], sill: .767, slope: .18 };
  const tall = { cup: [.331, .802], panes: [[.13, .864]], sill: .792, slope: .055 };
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'window-weather';
  canvas.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:-1';
  section.append(canvas);

  // These two brushes are shared by every frame. A bead has a dark rim and
  // an inverted catchlight, while vapor is a soft, almost transparent puff.
  function brush(stops) {
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 48;
    const paint = stamp.getContext('2d');
    const gradient = paint.createRadialGradient(23, 29, 0, 24, 24, 24);
    for (const [position, color] of stops) gradient.addColorStop(position, color);
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 48, 48);
    return stamp;
  }
  const bead = brush([[0, '#fff7ff'], [.28, '#f4e1ffcd'], [.68, '#421e586e'], [.86, '#ebd1ee99'], [1, '#ecdeff00']]);
  const mist = brush([[0, '#fff6ea'], [.27, '#fce2f39a'], [.65, '#ead9ef26'], [1, '#ddd5fc00']]);
  const droplets = Array.from({ length: 60 }, (_, index) => ({
    x: (index * .618034 + .17) % 1,
    y: Math.random(),
    offset: Math.random(),
    seconds: 4.5 + Math.random() * 8,
    size: .65 + Math.random() * .65
  }));
  let layout;
  let lastTime = -Infinity;

  function measure() {
    if (!photo.naturalWidth || !photo.clientWidth) return;
    const source = photo.naturalWidth > photo.naturalHeight ? wide : tall;
    const scale = Math.max(photo.clientWidth / photo.naturalWidth, photo.clientHeight / photo.naturalHeight);
    const width = photo.naturalWidth * scale;
    const height = photo.naturalHeight * scale;
    const [positionX, positionY] = getComputedStyle(photo).objectPosition.split(' ').map(parseFloat);
    const left = (photo.clientWidth - width) * positionX / 100;
    const top = (photo.clientHeight - height) * positionY / 100;
    const cupX = left + width * source.cup[0];
    const cupY = top + height * source.cup[1];
    const right = Math.min(photo.clientWidth, left + width * source.panes[source.panes.length - 1][1]);
    const bottom = Math.min(photo.clientHeight, top + height * Math.max(source.cup[1] + .01, source.sill));
    const density = Math.min(devicePixelRatio, 1.5, 1400 / right);
    canvas.width = Math.ceil(right * density);
    canvas.height = Math.ceil(bottom * density);
    canvas.style.width = right + 'px';
    canvas.style.height = bottom + 'px';
    ctx.setTransform(density, 0, 0, density, 0, 0);

    // Reserve the full text and letter areas even when a tab is animating.
    const safe = new Path2D();
    safe.rect(0, 0, right, bottom);
    const rect = section.getBoundingClientRect();
    for (const node of section.querySelectorAll('.experience-head, .feature-panel:not([hidden])')) {
      const box = node.getBoundingClientRect();
      safe.rect(box.left - rect.left, box.top - rect.top, box.width, box.height);
    }
    layout = { source, width, height, left, top, right, bottom, cupX, cupY, safe };
  }

  function drawWater(t) {
    const { source, width, height, left, top } = layout;
    const count = source === tall ? 30 : droplets.length;
    for (let i = 0; i < count; i++) {
      const drop = droplets[i];
      const [start, end] = source.panes[i % source.panes.length];
      const u = start + (end - start) * drop.x;
      const floor = source.sill - source.slope * u;
      const cycle = t / drop.seconds + drop.offset;
      const age = cycle % 1;
      const y0 = ((drop.y + Math.floor(cycle) * .381966) % 1) * (floor - .17);
      // Water clings until the bead grows heavy, then slips down the glass.
      const slip = Math.max(0, (age - .32) / .68);
      const travel = slip * slip * (floor - y0) * .96;
      const x = left + width * u + 1.1 * Math.sin(130 * travel + i);
      const y = top + height * (y0 + travel);
      const radius = drop.size * Math.min(2.7, height / 325) * (.48 + Math.min(age * 1.5, .5));
      const trail = Math.min(travel * height, radius * (6 + 13 * slip));
      const strength = Math.min(1, age * 6, (1 - age) * 9);
      if (y < 0 || x < 0 || x > layout.right) continue;
      if (trail > 1) {
        ctx.globalAlpha = .27 * strength;
        ctx.drawImage(mist, x - radius * .72, y - trail, radius * 1.44, trail * 1.15);
      }
      ctx.globalAlpha = .86 * strength;
      ctx.drawImage(bead, x - radius, y - radius * (1.3 + slip), radius * 2, radius * (2.3 + slip));
    }
  }

  function drawSteam(t) {
    const { cupX, cupY, height, width, source } = layout;
    const spread = width * (source === wide ? .041 : .087);
    const rise = height * (source === wide ? .2 : .115);
    // Follow parcels upward. Older vapor follows the earlier airflow, so the
    // plume curls and expands instead of swaying as one solid column.
    for (let strand = 0; strand < 3; strand++) {
      for (let i = 0; i < 48; i++) {
        const age = i / 48;
        const wind = t - age * (3.6 + strand * .23);
        const bend = Math.sin(wind * 2.1) + .48 * Math.cos(wind * 3.4 + strand);
        const x = cupX + spread * ((strand - 1) * .2 + age * (.23 + .48 * bend));
        const y = cupY - age * rise;
        const size = spread * (.16 + age * .64 + .05 * Math.sin(wind * 3 + strand));
        const pulse = .85 + .15 * Math.sin(wind * 3.6 + strand);
        ctx.globalAlpha = .092 * pulse * (1 - age) * Math.sin(Math.PI * Math.sqrt(age));
        ctx.drawImage(mist, x - size / 2, y - size, size, size * 2);
      }
    }
  }

  const resize = new ResizeObserver(measure);
  resize.observe(photo);
  resize.observe(section.querySelector('.experience-head'));
  photo.addEventListener('load', measure);
  window.addEventListener('astralframe', event => {
    if (!layout || !section.classList.contains('in-view') || document.documentElement.dataset.motion !== 'on') return;
    const { time, quality } = event.detail;
    if (time - lastTime < (quality < 1 ? 49 : 32)) return;
    lastTime = time;
    ctx.clearRect(0, 0, layout.right, layout.bottom);
    ctx.save();
    ctx.clip(layout.safe, 'evenodd');
    drawWater(time / 1000);
    drawSteam(time / 1000);
    ctx.restore();
  });
  window.addEventListener('astralpause', () => {
    lastTime = -Infinity;
    if (layout) ctx.clearRect(0, 0, layout.right, layout.bottom);
  });
})();
