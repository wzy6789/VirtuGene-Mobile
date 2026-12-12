(function () {
  'use strict';

  // The two groups of fine loops cross like an engraved bookplate.
  const seal = document.querySelector('.book-seal').getContext('2d');
  if (seal) {
    seal.translate(300,300);
    const brass = seal.createLinearGradient(-206,-162,190,212);
    brass.addColorStop(0,'#7c4c32');
    brass.addColorStop(.38,'#c69659');
    brass.addColorStop(.55,'#875132');
    brass.addColorStop(.85,'#af7f45');
    brass.addColorStop(1,'#764324');
    seal.strokeStyle=seal.fillStyle=brass;
    for (const radius of [116,125,248,259]) {
      seal.lineWidth=radius===116 ? 3 : 1.65;
      seal.beginPath();
      seal.arc(0,0,radius,0,Math.PI*2);
      seal.stroke();
    }
    seal.lineWidth=1.45;
    for (let strand=0;strand<2;strand++) {
      seal.save();
      seal.rotate(Math.PI*strand/15);
      for (let i=0;i<45;i++) {
        seal.rotate(Math.PI*2/45);
        seal.beginPath();
        seal.ellipse(188,0,66,26,strand ? -.4 : .4,0,Math.PI*2);
        seal.stroke();
      }
      seal.restore();
    }
    for(let i=0;i<90;i++) {
      seal.rotate(Math.PI*2/90);
      seal.fillRect(264,-1.4,i%5===0?19:6,2.8);
    }
    seal.beginPath();
    seal.moveTo(-79,-43);
    seal.bezierCurveTo(-26,-61,-37,1,-3,54);
    seal.bezierCurveTo(26,-71,63,-64,85,-75);
    seal.bezierCurveTo(44,-36,40,-68,-3,87);
    seal.bezierCurveTo(-46,29,-38,-28,-79,-43);
    seal.fill();
  }

  const canvas = document.querySelector('.lake-lines');
  if (!canvas || !window.ResizeObserver) return;
  const section = canvas.closest('section');
  const pen = canvas.getContext('2d');
  const print = document.createElement('canvas');
  const ink = print.getContext('2d');
  if (!pen || !ink) return;
  let previous = -100;
  let width, height,scale;
  let seed = 0;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  }

  // Every ridge has its own profile. Keep the paper grain fixed while the water moves.
  function ridge(base,slope,hue,phase,trees) {
    ink.fillStyle = hue;
    ink.beginPath();
    ink.moveTo(0,710);
    for (let x=0;x<=1000;x+=2) {
      const y = base + slope*x + 34*Math.sin(x*.006+phase) +
        12*Math.sin(x*.021+phase) + 4*Math.cos(x*.044) + (random()-.5)*3;
      ink.lineTo(x,y);
      if (trees && random()>.28) {
        const h = (6+random()*24)*trees;
        ink.lineTo(x+1,y-h);
        ink.lineTo(x+3,y);
      }
    }
    ink.lineTo(1000,710);
    ink.closePath();
    ink.fill();
  }

  function stem(x,y,length,tilt) {
    ink.save();
    ink.translate(x,y);
    ink.rotate(tilt);
    ink.lineWidth=2;
    ink.strokeStyle='#171227';
    ink.beginPath();
    ink.moveTo(0,0);
    ink.quadraticCurveTo(-18,-length*.63,0,-length);
    ink.stroke();
    ink.fillStyle='#171227';
    for(let i=0;i<8;i++) {
      const t=.35+i*.078;
      const py=-t*length;
      const px=-36*t*(1-t);
      const sign=i%2===0?1:-1;
      const rx=sign*(13+random()*29);
      ink.beginPath();
      ink.moveTo(px,py);
      ink.quadraticCurveTo(px+rx*.4,py-50,px+rx,py-68);
      ink.quadraticCurveTo(px+rx*.59,py-12,px,py);
      ink.fill();
    }
    ink.restore();
  }

  function engrave() {
    seed = 84;
    ink.clearRect(0,0,1000,1000);
    for(let i=0;i<195;i++) {
      const x=random()*1000, y=random()*510;
      ink.fillStyle='rgba(255,237,206,'+(.15+random()*.54)+')';
      ink.beginPath();
      ink.arc(x,y,random()*1.65+.3,0,Math.PI*2);
      ink.fill();
    }
    ridge(425,.18,'#65587f',.7,0);
    ridge(615,-.17,'#574968',2.7,0);
    ridge(488,.185,'#453956',3.8,.39);
    ridge(712,-.16,'#372b4b',.6,.64);
    ridge(572,.18,'#2b233d',4,.76);
    ridge(850,-.22,'#231c33',1,.9);
    const water=ink.createLinearGradient(0,705,0,1000);
    water.addColorStop(0,'#a48ca6');
    water.addColorStop(.18,'#685f82');
    water.addColorStop(1,'#25213e');
    ink.fillStyle=water;
    ink.fillRect(0,705,1000,300);
    for(let i=0;i<950;i++) {
      const y=705+random()*295;
      ink.fillStyle=i%2?'#fae8ca28':'#24203b38';
      ink.fillRect(random()*1000,y,random()*74+1,.6+random()*1.4);
    }
    for(let i=0;i<16;i++){
      ink.fillStyle=random()>.25?'#f8cf92':'#ffe8b7';
      ink.fillRect(354+random()*159,683+random()*15,1+random()*4,1+random()*3);
    }
    for(let i=0;i<50;i++) {
      const x=random()<.6?random()*240:840+random()*170;
      stem(x,1050,110+random()*190,.12+(random()-.5)*.52);
    }
    for(let i=0;i<62000;i++) {
      ink.fillStyle=i%2?'#efdeee12':'#22192a0f';
      ink.fillRect(random()*1000,random()*1000,1.4,1.6);
    }
  }

  const drops=Array.from({length:96},()=>({
    x:random()*1040,y:random()*980,speed:random()*.55+.7,length:random()*34+10
  }));
  function draw(seconds) {
    pen.setTransform(1,0,0,1,0,0);
    pen.clearRect(0,0,width,height);
    pen.drawImage(print,0,0);
    pen.scale(width/1000,height/1000);
    for(let i=0;i<86;i++) {
      const y=i*3.28;
      const dx=Math.sin(i*31+seconds*.8)*(21+y*.31);
      const len=(.48+.44*Math.sin(seconds*.95+i*1.3))*(24+y*.26);
      pen.fillStyle=i%4===0?'#fff3d9ba':'#f5d7b58c';
      pen.fillRect(676+dx-len/2,707+y+Math.sin(seconds*2+i),len,1.3);
    }
    pen.strokeStyle='#f8e6e03e';
    pen.lineWidth=1.25;
    pen.beginPath();
    for(const d of drops) {
      const y=(d.y+seconds*213*d.speed)%984;
      const x=d.x-y*.065;
      pen.moveTo(x,y);
      pen.lineTo(x-d.length*.065,y+d.length);
    }
    pen.stroke();
  }

  function size() {
    scale = Math.min(2, devicePixelRatio);
    width=canvas.width=print.width=Math.max(1,Math.round(canvas.clientWidth*scale));
    height=canvas.height=print.height=Math.max(1,Math.round(canvas.clientHeight*scale));
    ink.setTransform(width/1000,0,0,height/1000,0,0);
    engrave();
    draw(0);
  }
  new ResizeObserver(size).observe(canvas);
  size();
  window.addEventListener('astralframe',({detail})=>{
    if (!section.classList.contains('in-view') || detail.time-previous < 42/detail.quality) return;
    previous=detail.time;
    draw(detail.time*.001);
  });
  window.addEventListener('astralpause',()=>draw(0));
})();
