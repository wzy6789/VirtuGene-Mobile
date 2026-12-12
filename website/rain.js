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
  // Each track keeps its phase across crops and orientation changes.
  const droplets = Array.from({ length: 60 }, (_, i) => ({
    x: (i * .618034 + .17) % 1,
    y: (i * .414214 + .07) % 1,
    offset: (i * .754878 + .21) % 1,
    seconds: 5.5 + (i * 3.73) % 8,
    size: .65 + (i * .483) % .65,
    hold: .2 + (i * .13) % .22
  }));
  let layout;
  let nextTime = 0;

  function ease(value) {
    const u = Math.min(1, Math.max(0, value));
    return u * u * (3 - 2 * u);
  }

  function measure() {
    if (!photo.naturalWidth || !photo.clientWidth || !photo.clientHeight) return;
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
    const pixelsX = Math.ceil(right * density);
    const pixelsY = Math.ceil(bottom * density);
    if (canvas.width !== pixelsX) canvas.width = pixelsX;
    if (canvas.height !== pixelsY) canvas.height = pixelsY;
    canvas.style.width = right + 'px';
    canvas.style.height = bottom + 'px';
    ctx.setTransform(pixelsX / right, 0, 0, pixelsY / bottom, 0, 0);

    // Reserve the full text and letter areas even when a tab is animating.
    const safe = new Path2D();
    safe.rect(0, 0, right, bottom);
    const guards = [];
    const rect = section.getBoundingClientRect();
    for (const node of section.querySelectorAll('.experience-head, .feature-panel:not([hidden])')) {
      const box = node.getBoundingClientRect();
      safe.rect(box.left - rect.left, box.top - rect.top, box.width, box.height);
      guards.push({ x1: box.left - rect.left, x2: box.right - rect.left,
        y1: box.top - rect.top, y2: box.bottom - rect.top });
    }
    const tracks = [];
    const count = source === tall ? 30 : droplets.length;
    for (let i = 0; i < count; i++) {
      const drop = droplets[i];
      const [start, end] = source.panes[i % source.panes.length];
      const u = start + (end - start) * drop.x;
      const x = left + width * u;
      if (x < -5 || x > right + 5) continue;
      tracks.push({
        drop, x, floor: height * (source.sill - source.slope * u),
        radius: drop.size * Math.min(2.7, height / 325),
        guards: guards.filter(box => x > box.x1 - 5 && x < box.x2 + 5)
      });
    }

    const spread = width * (source === wide ? .041 : .087);
    const rise = height * (source === wide ? .2 : .115);
    const steps = Math.max(16, Math.min(30, Math.ceil(rise / 6)));
    const vapor = [];
    if (cupX + spread > 0 && cupX - spread < right && cupY > 0) {
      for (let i = 0; i < steps; i++) {
        const age = (i + .5) / steps;
        const y = cupY - age * rise;
        let alpha = .085 * (48 / steps) * (1 - age) * Math.sin(Math.PI * Math.sqrt(age));
        // Let steam dissolve just below the letter on short portrait layouts.
        for (const box of guards) {
          if (cupX > box.x1 && cupX < box.x2 && box.y2 < cupY) alpha *= ease((y - box.y2) / (spread * .8));
        }
        if (alpha > .001) vapor.push({ age, y, alpha });
      }
    }
    layout = { height, top, right, bottom, cupX, safe, tracks, spread, vapor };
    nextTime = 0;
  }

  function drawWater(t) {
    const { height, top, tracks } = layout;
    for (const track of tracks) {
      const { drop, floor } = track;
      const cycle = t / drop.seconds + drop.offset;
      const age = cycle % 1;
      const y0 = ((drop.y + Math.floor(cycle) * .381966) % 1) * (floor - height * .17);
      // A bead clings, gathers weight, then slides along a slightly uneven track.
      const slip = Math.max(0, (age - drop.hold) / (1 - drop.hold));
      const travel = slip * slip * (1.65 - .65 * slip) * (floor - y0) * .97;
      const y = top + y0 + travel;
      if (y < -5 || y > layout.bottom + 5) continue;
      let strength = ease(age * 6) * ease((1 - age) * 7);
      for (const box of track.guards) {
        strength *= ease(Math.max(box.y1 - y, y - box.y2) / 17);
      }
      if (strength < .002) continue;
      const x = track.x + .82 * Math.sin(travel * .074 + drop.offset * 12);
      const radius = track.radius * (.5 + .5 * ease(age / drop.hold));
      const trail = Math.min(travel, radius * (5 + 12 * slip));
      if (trail > 1) {
        ctx.globalAlpha = .24 * strength * ease(trail / 7);
        ctx.drawImage(mist, x - radius * .61, y - trail, radius * 1.22, trail * 1.15);
      }
      ctx.globalAlpha = (.73 + .12 * Math.sin(drop.offset * 21 + travel * .049)) * strength;
      ctx.drawImage(bead, x - radius, y - radius * (1.3 + slip), radius * 2, radius * (2.3 + slip));
    }
  }

  function drawSteam(t) {
    const { cupX, spread, vapor } = layout;
    // Follow parcels upward. Older vapor follows the earlier airflow, so the
    // plume curls and expands instead of swaying as one solid column.
    for (let strand = 0; strand < 3; strand++) {
      for (const { age, y, alpha } of vapor) {
        const wind = t - age * (3.8 + strand * .27);
        const curl = Math.sin(wind * 1.64 + strand * .46);
        const pulse = Math.sin(wind * 2.67 + strand * 1.7);
        const x = cupX + spread * ((strand - 1) * .16 + age * (.24 + .44 * curl + .19 * pulse));
        const size = spread * (.17 + age * .62 + .043 * pulse);
        ctx.globalAlpha = alpha * (.83 + .17 * pulse);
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
    // Carry the frame remainder across refresh rates instead of rounding every
    // draw up to the next display refresh. Never catch up after an absence.
    const interval = 1000 / (quality < 1 ? 30 : 60);
    if (time + .6 < nextTime) return;
    nextTime = (time - nextTime >= interval ? time : nextTime) + interval;
    ctx.clearRect(0, 0, layout.right, layout.bottom);
    ctx.save();
    ctx.clip(layout.safe, 'evenodd');
    drawWater(time / 1000);
    drawSteam(time / 1000);
    ctx.restore();
  });
  window.addEventListener('astralpause', () => {
    nextTime = 0;
    if (layout) ctx.clearRect(0, 0, layout.right, layout.bottom);
  });
})();
