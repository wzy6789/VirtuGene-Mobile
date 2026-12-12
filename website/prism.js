(function () {
  'use strict';

  const studio = document.getElementById('gallery');
  const image = studio?.querySelector('.relic-image');
  const canvas = studio?.querySelector('.prism');
  const ctx = canvas?.getContext('2d');
  if (!ctx || !image || !window.ResizeObserver) return;

  // Only the visible length of the gold wire, measured on the 1774 × 887 plate.
  // The two glints fade behind the sphere instead of circling over its back.
  const wire = [
    [135,406],[112,426],[91,448],[80,465],[75,479],[75,492],[80,505],
    [91,517],[107,526],[128,533],[158,538],[192,542],[236,542],[281,538],
    [331,530],[390,515],[454,497],[520,474],[584,450],[652,421],[713,391],
    [774,352],[821,318],[852,290],[868,270],[876,254],[877,242],[873,232],
    [862,224],[846,218],[820,215],[793,214],[743,217]
  ];
  let length = 0;
  wire.forEach((point, i) => {
    if (i) length += Math.hypot(point[0]-wire[i-1][0], point[1]-wire[i-1][1]);
    point.push(length);
  });

  function brush(rgb) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 64;
    const paint = tile.getContext('2d');
    const light = paint.createRadialGradient(32,32,0,32,32,32);
    light.addColorStop(0,'#fffef9');
    light.addColorStop(.16,rgb+'ce');
    light.addColorStop(.47,rgb+'48');
    light.addColorStop(1,rgb+'00');
    paint.fillStyle = light;
    paint.fillRect(0,0,64,64);
    return tile;
  }
  const gold = brush('#ffc37d'), opal = brush('#d8b5ff');
  const dust = Array.from({length:22}, (_,i) => {
    const r = 82 + (i*113)%206;
    return { x:463 + r*Math.cos(i*2.4), y:389 + r*Math.sin(i*2.4), speed:.32+i%5*.08 };
  });
  let layout, next = 0, last = 0, bloom = 0, dx = 0, dy = 0, reach = 0;

  function measure() {
    if (!image.naturalWidth) return;
    const box = image.getBoundingClientRect();
    const {width:w, height:h} = box;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 1.6, 1220/Math.max(w,h));
    if (canvas.width !== Math.ceil(w*ratio)) canvas.width = Math.ceil(w*ratio);
    if (canvas.height !== Math.ceil(h*ratio)) canvas.height = Math.ceil(h*ratio);
    const scale = Math.max(w/1774,h/887);
    const [u,v] = getComputedStyle(image).objectPosition.split(' ').map(parseFloat);
    const x = (w-1774*scale)*u/100, y = (h-887*scale)*v/100;
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    layout = { w,h,x,y,scale,left:box.left+scrollX,top:box.top+scrollY,small:w<520 || matchMedia('(pointer:coarse)').matches };
  }
  const sizes = new ResizeObserver(measure);
  for (const node of [image,studio,document.body]) sizes.observe(node);
  image.addEventListener('load',measure);
  studio.addEventListener('attune',() => {
    if (studio.classList.contains('in-view')) bloom = 1;
  });

  function glow(tile,x,y,w,h,alpha) {
    ctx.globalAlpha = Math.min(1,alpha);
    ctx.drawImage(tile,x-w,y-h,w*2,h*2);
  }
  function glint(f, size, power) {
    const distance = length*f;
    let i = 1;
    while (wire[i][2] < distance) i++;
    const a = wire[i-1], b = wire[i];
    const t = (distance-a[2])/(b[2]-a[2]);
    const x = a[0]+(b[0]-a[0])*t, y = a[1]+(b[1]-a[1])*t;
    const light = Math.min(1,f*12,(1-f)*12)*power;
    glow(gold,x,y,32*size,32*size,.63*light);
    glow(gold,x,y,22*size,2.5*size,light);
    glow(opal,x,y,2.5*size,15*size,light);
    glow(gold,x,y,5*size,5*size,light);
  }

  window.addEventListener('astralframe',({detail}) => {
    if (!layout || !studio.classList.contains('in-view')) return;
    const {time,pointer,quality} = detail;
    const {w,h,x,y,top,left,scale,small} = layout;
    if (time+.5 < next || top+h<scrollY || top>scrollY+innerHeight) return;
    const interval = 1000/(quality < 1 ? 30 : 60);
    next = (time-next>=interval ? time : next)+interval;
    const dt = Math.min(65,time-last), t = time*.001;
    last = time;
    const px = pointer.x+scrollX-left, py = pointer.y+scrollY-top;
    const inside = pointer.active && px>=0 && px<w && py>=0 && py<h;
    const ease = 1-Math.exp(-dt/165);
    reach += ((inside ? 1 : 0)-reach)*ease;
    dx += ((inside ? (px-x)/scale-463 : 0)-dx)*ease;
    dy += ((inside ? (py-y)/scale-389 : 0)-dy)*ease;
    const shift = 1/Math.max(330,Math.hypot(dx,dy));
    const pulse = 4*bloom*(1-bloom);
    bloom *= Math.exp(-dt/330);

    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    ctx.globalCompositeOperation = 'lighter';
    glow(opal,463+dx*shift*190,389+dy*shift*190,127,103,.23*reach);
    glow(gold,463+dx*shift*21,389+dy*shift*28,82,118,.08+.06*Math.sin(t*1.25)+.14*reach+.27*pulse);
    glow(opal,332-dx*shift*68,140-dy*shift*39,75,39,.18*reach+.13*pulse);
    glint((t/19+.32)%1,1+.32*pulse,.91);
    glint((t/19+.82)%1,.65,.67);
    const count = Math.floor((small ? 10 : dust.length)*quality);
    for (let i=0;i<count;i++) {
      const mote = dust[i], angle = t*mote.speed+i;
      const blink = (.5+.5*Math.sin(angle*2))**3;
      const r = 2.8+blink*3+pulse*2;
      glow(i%3 ? gold : opal,mote.x+Math.sin(angle)*12,mote.y+Math.cos(angle*.78)*14,r,r,.12+.67*blink+.14*pulse);
    }
    ctx.restore();
  });
  window.addEventListener('astralpause',() => {
    next = last = reach = dx = dy = bloom = 0;
    if (layout) ctx.clearRect(0,0,layout.w,layout.h);
  });
})();
