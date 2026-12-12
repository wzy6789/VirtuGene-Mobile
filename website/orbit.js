(function () {
  'use strict';

  const section = document.getElementById('daily');
  const dial = section.querySelector('.orrery');
  const pearl = dial.querySelector('.orbit-jewel');
  const tracks = dial.querySelectorAll('.orbit-band:not(.foreground)');
  // Signed periods in seconds. The names, focus rings and hit targets stand still.
  const periods = [55, -41, 29];
  const origins = [46, 85, 19];
  let lastPaint = -Infinity;
  let x = 0;
  let y = 0;

  window.addEventListener('astralframe', event => {
    if (!section.classList.contains('in-view')) return;
    const { time, pointer, quality } = event.detail;
    if (time - lastPaint < (quality < 1 ? 49 : 32)) return;
    lastPaint = time;
    tracks.forEach((track, index) => {
      const travel = origins[index] + time / (periods[index] * 10);
      track.style.setProperty('--travel', travel % 100 + '%');
    });

    const lightX = pointer.active ? 14 * (pointer.x / window.innerWidth - .5) : 0;
    const lightY = pointer.active ? 12 * (pointer.y / window.innerHeight - .5) : 0;
    x += (lightX - x) * .16;
    y += (lightY - y) * .16;
    pearl.style.setProperty('--spec-x', x.toFixed(2) + '%');
    pearl.style.setProperty('--spec-y', y.toFixed(2) + '%');
  });

  window.addEventListener('astralpause', () => {
    lastPaint = -Infinity;
    x = y = 0;
    for (const track of tracks) track.style.removeProperty('--travel');
    pearl.style.removeProperty('--spec-x');
    pearl.style.removeProperty('--spec-y');
  });
})();
