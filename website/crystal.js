(function () {
  'use strict';

  const canvas = document.querySelector('.crystal');
  const hero = canvas.closest('.hero');
  const photo = hero.querySelector('.hero-art img');
  const art = photo.parentElement;
  // The wing shader feathers its own rim. Avoid a multisample buffer for
  // the full-screen photograph and the handful of sub-pixel highlights.
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl || !window.ResizeObserver) return;

  // The backplate and the two optical surfaces share source-space coordinates.
  // Their curved rims are measured on the desktop and portrait art respectively.
  const leftOuter = [[52,209],[102,245],[159,319],[214,401],[260,506],[298,594]];
  const leftInner = [[52,209],[146,199],[234,220],[295,267],[340,343],[371,429],[412,527],[447,594]];
  const rightInner = [[920,37],[849,77],[728,116],[617,157],[539,207],[489,287],[446,398],[403,500],[351,553],[297,594]];
  const rightOuter = [[920,37],[894,123],[843,217],[780,291],[689,347],[595,405],[546,484],[496,594]];

  function point(curve, t) {
    const f = t * (curve.length - 1);
    const i = Math.min(curve.length - 2, Math.floor(f));
    const k = f - i;
    return [0, 1].map(axis => {
      const a = curve[Math.max(0,i-1)][axis];
      const b = curve[i][axis];
      const c = curve[i+1][axis];
      const d = curve[Math.min(i+2,curve.length-1)][axis];
      return b + .5*k*((c-a) + k*((2*a-5*b+4*c-d) + k*(3*(b-c)+d-a)));
    });
  }

  // A lenticular cross-section twists along each rim. The root is fixed to the lake.
  function wing(inner, outer, side) {
    const positions = [];
    const rows = 88;
    const segments = 32;
    for (let i=0; i<rows; i++) {
      const rims = [i, i+1].map(row => {
        const t = row / rows;
        return { t, a:point(inner,t), b:point(outer,t) };
      });
      for (let j=0; j<=segments; j++) {
        const v = j/segments;
        for (const { t, a, b } of rims) {
          const x = a[0] + (b[0]-a[0])*v;
          const y = a[1] + (b[1]-a[1])*v;
          const taper = Math.sin(Math.PI*t);
          const depth = (54*Math.sin(Math.PI*v) + side*(v-.5)*120*Math.cos(t*4)) * taper;
          if (i && !j && t === i/rows) positions.push(x,y,depth,t,v,side);
          positions.push(x,y,depth,t,v,side);
          if (i<rows-1 && j===segments && t === (i+1)/rows) positions.push(x,y,depth,t,v,side);
        }
      }
    }
    return positions;
  }

  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 params;
    uniform vec2 source, origin, view;
    uniform vec4 crop;
    uniform bool portrait;
    out vec2 uv;
    out vec3 shape;
    out vec3 surface;
    void main() {
      vec2 xy = position.xy;
      if (portrait) {
        xy += vec2(-8.5 + 15.*smoothstep(370.,595.,xy.y),26.+.035*xy.y);
      }
      uv = (xy+origin)/source;
      shape = params;
      float lift = 1.-params.x;
      float yaw = view.x * .24;
      float pitch = view.y * .13;
      vec3 local = vec3(xy-vec2(394.,594.),position.z);
      vec3 spun = vec3(local.x*cos(yaw)+local.z*sin(yaw),local.y,local.z*cos(yaw)-local.x*sin(yaw));
      spun.yz = mat2(cos(pitch),-sin(pitch),sin(pitch),cos(pitch))*spun.yz;
      float perspective = 1900./(1900.-spun.z);
      vec2 shift = (spun.xy*perspective-local.xy)*lift + vec2(17.*view.x,10.*view.y)*lift;
      surface = vec3(xy+shift, spun.z);
      vec2 screen = ((uv+shift/source)-crop.xy)/crop.zw;
      gl_Position = vec4(screen.x*2.-1.,1.-screen.y*2.,0.,1.);
    }`;

  const glass = `#version 300 es
    precision highp float;
    uniform sampler2D art, water;
    uniform vec2 view, pointer;
    uniform float time, power;
    in vec2 uv;
    in vec3 shape, surface;
    out vec4 outputColor;
    void main() {
      vec3 N = normalize(cross(dFdx(surface),dFdy(surface)));
      if(N.z<0.) N = -N;
      float t=shape.x, v=shape.y;
      float phase=(v*38.+t*8.)*6.283185;
      float ribs = sin(phase)*(1.-smoothstep(1.8,4.2,fwidth(phase)));
      N.xy+=.036*vec2(ribs,-ribs);
      vec3 H = normalize(vec3(view.x*.6-.37,view.y*.45-.38,1.));
      float spec = pow(max(0.,dot(normalize(N),H)),26.);
      vec3 tint=texture(art,uv).rgb;
      vec2 shift=(N.xy-view*.24)*.026;
      vec3 refraction=vec3(texture(water,uv+shift*1.06).r,texture(water,uv+shift).g,texture(water,uv+shift*.94).b);
      float rim=min(v,1.-v);
      float line=exp(-rim*72.);
      // Warm glints from the lake and cooler skylight roll in opposite directions.
      float light=pow(max(0.,cos(8.6*t+1.7*v-time*.76+view.x*2.6+shape.z*.5)),24.);
      float sky=pow(max(0.,cos(6.1*t-2.2*v+time*.52+view.y*1.8)),14.);
      float reach=exp(-length((uv-pointer)*vec2(5.,4.))*2.)*power;
      vec3 sheen=vec3(1.,.87,.74)*(.36*spec+.36*line+.19*light+.21*reach);
      sheen+=vec3(.49,.55,1.)*(.11*sky+.13*sky*line);
      float caustic=pow(max(0.,cos(5.*v-7.*t+view.x*8.+view.y*4.)),70.);
      sheen+=vec3(1.,.87,.7)*caustic*reach*.69;
      sheen += vec3(.27,.18,.38)*max(0.,ribs)*(.10+reach*.65+light*.39);
      vec3 base=mix(tint,refraction,.068);
      vec3 color=base+sheen*(1.-base*.79);
      outputColor=vec4(color,smoothstep(0.,max(.0001,fwidth(v)*1.25),rim));
    }`;

  const fullScreen = `#version 300 es
    precision highp float;
    uniform vec4 crop;
    out vec2 uv;
    void main(){
      vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      uv=crop.xy+p*crop.zw;
      gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);
    }`;

  const lake = `#version 300 es
    precision highp float;
    uniform sampler2D art, water;
    uniform vec2 source, pointer, anchor;
    uniform vec3 waveA, waveB;
    uniform float time, power;
    in vec2 uv;
    out vec4 outputColor;
    float swell(vec3 hit, vec2 aspect) {
      float age=hit.z;
      if(age>2.6) return 0.;
      float d=length((uv-hit.xy)*aspect*vec2(1.,2.45));
      float front=d-.245*age;
      float falloff=exp(-abs(front)*28.-age*1.45)*smoothstep(0.,.075,age);
      return sin(192.*front)*falloff;
    }
    void main(){
      vec2 aspect=vec2(source.x/source.y,1.);
      float y=uv.y-anchor.y;
      vec3 rgb=texture(water,uv).rgb;
      if (y>-.007) {
        float wave=swell(waveA,aspect)+swell(waveB,aspect);
        float breeze=sin(uv.y*531.+sin(uv.x*19.+time*.83)*2.+time*1.78);
        float ripples=sin(uv.y*1230.+uv.x*24.-time*1.3);
        float river=exp(-abs(uv.x-anchor.x)*6.8);
        // Protect the silhouette of the irises along the near shore.
        float margin=source.x>source.y ? .345+.22*smoothstep(.73,.93,uv.y)
                                      : .08+.22*smoothstep(.72,.96,uv.y);
        float openWater=smoothstep(margin-.04,margin+.09,uv.x);
        float amplitude=smoothstep(.0,.075,y)*openWater;
        float refraction=sin(uv.x*53.+breeze*1.2-time*.62);
        vec2 drift=vec2(breeze*.0014+ripples*.0006,wave*.010+breeze*.0006+refraction*.00029);
        vec3 reflection=texture(art,uv+drift*amplitude).rgb;
        rgb=mix(rgb,reflection,smoothstep(-.006,.0,y));
        float glints=smoothstep(.56,.97,breeze*ripples)*(.54+.46*refraction);
        rgb+=vec3(1.,.78,.62)*(.24*river*glints+.31*max(0.,wave))*amplitude;
      }
      float footprint=length((uv-anchor)*aspect*vec2(1.,5.));
      rgb+=vec3(1.,.81,.66)*exp(-footprint*12.)*(.17+.025*sin(time*1.3));
      rgb+=vec3(.34,.23,.46)*power*exp(-length((pointer-uv)*aspect)*11.)*.42;
      outputColor=vec4(rgb,1.);
    }`;

  // One point pass, from the photographed arc down to the lake.
  // Positions are in texture coordinates so they follow the responsive crop.
  const stars = `#version 300 es
    precision highp float;
    uniform vec4 crop, titleBox, actionBox;
    uniform vec2 source, pointer, view, anchor;
    uniform float time, power, scale;
    uniform bool portrait, smallScreen;
    out vec3 light;
    out vec2 flare;
    float margin(vec2 p, vec4 box) {
      vec2 edge=max(box.xy-p,p-box.zw);
      return smoothstep(.0,.045,max(edge.x,edge.y));
    }
    void main() {
      float i=float(gl_VertexID);
      vec3 seed=fract(vec3(.75487767,.56984029,.41421356)*i+vec3(.09,.14,.52));
      float phase=time*(.64+.86*seed.z)+seed.x*31.;
      float twinkle=pow(.5+.5*sin(phase),3.);
      float warm=seed.y;
      float intensity, size;
      float depth=0.;
      vec2 uv;
      flare=vec2(0.);
      if(i<2.) {
        float t=fract(time*(.052+.012*i)+.27+i*.53);
        uv=portrait ? vec2(.24+.68*t,.361-.156*t+.083*t*t)
                    : vec2(.43+.52*t,.244-.39*t+.228*t*t);
        intensity=smoothstep(.0,.13,t)*(1.-smoothstep(.80,1.,t))*(.54+.38*twinkle);
        size=29.+twinkle*15.;
        flare=vec2(.9,.56);
        warm=.85;
      } else if(i<(smallScreen ? 7. : 16.)) {
        float shimmer=time*(1.+seed.x)+i*15.;
        uv=anchor+vec2((seed.y-.5)*(portrait ? .58 : .42)+.013*sin(shimmer),.01+seed.z*.203);
        intensity=(.12+.64*twinkle)*(.62+.38*cos(shimmer*2.));
        size=18.+14.*twinkle;
        flare=vec2(1.,.05);
        warm=1.;
      } else if(i<(smallScreen ? 18. : 47.)) {
        depth=.4+.6*seed.z;
        uv=vec2(portrait ? .04+.90*seed.x : .32+.66*seed.x,.3+.44*seed.y);
        uv+=vec2(.021*sin(phase*.4),.038*cos(phase*.32)+.008*sin(phase*.87))*depth;
        size=7.+depth*8.+twinkle*6.;
        intensity=.14+.46*twinkle;
        flare=vec2(.21,.18)*twinkle;
      } else {
        depth=.08+.14*seed.z;
        uv=vec2(seed.x,seed.y*(portrait ? .356 : .251));
        float bright=step(.91,seed.z);
        size=6.+4.*seed.z+bright*13.*twinkle;
        intensity=.13+.37*twinkle+.17*bright;
        flare=vec2(.74,.97)*bright*twinkle;
      }
      vec2 aspect=vec2(source.x/source.y,1.);
      vec2 toLight=(pointer-uv)*aspect;
      float proximity=power*(1.-smoothstep(.0,.205,length(toLight)));
      uv+=depth*(view*.011+vec2(toLight.y,-toLight.x)*proximity*.19)/aspect;
      vec2 screen=(uv-crop.xy)/crop.zw;
      intensity*=margin(screen,titleBox)*margin(screen,actionBox);
      intensity*=smoothstep(.035,.135,screen.y);
      light=mix(vec3(.74,.70,1.),vec3(1.,.77,.54),warm)*intensity*(1.+1.4*proximity);
      gl_PointSize=max(4.,size*scale*(1.+.42*proximity));
      gl_Position=vec4(screen.x*2.-1.,1.-screen.y*2.,0.,1.);
    }`;
  const spark = `#version 300 es
    precision highp float;
    in vec3 light;
    in vec2 flare;
    out vec4 outputColor;
    void main() {
      vec2 p=abs(gl_PointCoord*2.-1.);
      float r2=dot(p,p);
      float heart=exp(-r2*96.)+.23*exp(-r2*7.);
      vec2 rays=exp(-p.yx*41.)*(1.-p)*(1.-p);
      outputColor=vec4(light*(heart+dot(flare,rays)),1.);
    }`;

  function program(vs, fs) {
    const result = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(result,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(result));
    gl.useProgram(result);
    gl.uniform1i(gl.getUniformLocation(result,'art'),0);
    gl.uniform1i(gl.getUniformLocation(result,'water'),1);
    const uniforms={};
    for (const key of ['source','origin','view','crop','portrait','time','power','pointer','anchor','waveA','waveB','scale','smallScreen','titleBox','actionBox']) {
      uniforms[key]=gl.getUniformLocation(result,key);
    }
    return {program:result,u:uniforms};
  }

  let background, crystal, glints, meshes, textures;
  function initialize(){
    background=program(fullScreen,lake);
    crystal=program(vertex,glass);
    glints=program(stars,spark);
    meshes=[wing(leftInner,leftOuter,-1),wing(rightInner,rightOuter,1)].map(vertices=>{
      const vao=gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
      for (let i=0; i<2; i++){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
      }
      gl.bindVertexArray(null);
      return {vao,count:vertices.length/6};
    });
    textures=[gl.createTexture(),gl.createTexture()];
  }

  let activeSource='',loaded=false,portrait=false;
  let preparing=false, needsResize=true;
  const title = hero.querySelector('h1'), actions = hero.querySelector('.actions');
  const smallInput = matchMedia('(pointer: coarse)');
  let titleBox,actionBox,compact=false;
  let heroTop=0,heroWidth=1,heroHeight=1,crop=[0,0,1,1],quality=1;
  const scene=[0,0], anchor=[0,0];
  function resize(){
    const rect=art.getBoundingClientRect();
    const bounds=hero.getBoundingClientRect();
    heroTop=bounds.top+scrollY;
    heroWidth=bounds.width;
    heroHeight=bounds.height;
    const ratio=Math.min(devicePixelRatio,1.5,2050/heroWidth)*quality;
    const width=Math.round(heroWidth*ratio),height=Math.round(heroHeight*ratio);
    if(canvas.width!==width) canvas.width=width;
    if(canvas.height!==height) canvas.height=height;
    gl.viewport(0,0,canvas.width,canvas.height);
    const scale=Math.max(rect.width/scene[0],rect.height/scene[1]);
    const [alignX,alignY]=getComputedStyle(photo).objectPosition.split(' ').map(s=>parseFloat(s)/100);
    const w=scene[0]*scale,h=scene[1]*scale;
    crop=[(bounds.left-rect.left+(w-rect.width)*alignX)/w,(bounds.top-rect.top+(h-rect.height)*alignY)/h,heroWidth/w,heroHeight/h];
    function safeBox(element) {
      const box=element.getBoundingClientRect();
      return [(box.left-bounds.left)/heroWidth,(box.top-bounds.top)/heroHeight,
        (box.right-bounds.left)/heroWidth,(box.bottom-bounds.top)/heroHeight];
    }
    titleBox=safeBox(title);
    const message=safeBox(hero.querySelector(".hero-message"));
    titleBox[0]=Math.min(titleBox[0],message[0]);
    titleBox[2]=Math.max(titleBox[2],message[2]);
    titleBox[3]=message[3];
    actionBox=safeBox(actions);
    compact=heroWidth<760 || smallInput.matches;
    needsResize=false;
  }

  async function prepare(){
    if (!photo.naturalWidth || !textures || gl.isContextLost()) return;
    const src=photo.currentSrc;
    if ((loaded || preparing) && src===activeSource) return;
    preparing=true;
    activeSource=src;
    loaded=false;
    canvas.classList.remove('ready');
    portrait=photo.naturalHeight>photo.naturalWidth;
    const clear=new Image();
    clear.src=portrait?canvas.dataset.waterPhone:canvas.dataset.water;
    try { await Promise.all([clear.decode(),photo.decode()]); }
    catch { if (activeSource === src) preparing=false; return; }
    if (src!==activeSource || gl.isContextLost()) return;
    if (src!==photo.currentSrc) { preparing=false; return; }
    scene[0]=photo.naturalWidth;
    scene[1]=photo.naturalHeight;
    anchor[0]=portrait ? .43 : .646;
    anchor[1]=portrait ? .684 : .717;
    for (const [index,img] of [photo,clear].entries()){
      gl.activeTexture(gl.TEXTURE0+index);
      gl.bindTexture(gl.TEXTURE_2D,textures[index]);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    }
    needsResize=true;
    loaded=true;
    preparing=false;
  }

  let lastDraw=0,serial=0,strength=0;
  let yaw=0,pitch=0;
  const waves=[[0,0,-100],[0,0,-100]],cursor=[0,0];
  function bind(layer,seconds) {
    gl.useProgram(layer.program);
    const u=layer.u;
    gl.uniform2fv(u.source,scene);
    gl.uniform4fv(u.crop,crop);
    gl.uniform1f(u.time,seconds);
    gl.uniform1f(u.power,strength);
    gl.uniform2fv(u.pointer,cursor);
    return u;
  }

  function draw({detail}){
    if (!loaded || !hero.classList.contains('in-view')) return;
    const {pointer,time}=detail;
    // Let the cursor paint at native cadence but decouple the full lake pass.
    // 120/144 Hz screens take two ticks while moving, 60/90 Hz take one.
    // Only resize when we can fill the new buffer in the same frame.
    if (quality!==detail.quality) { quality=detail.quality; needsResize=true; }
    const spacing=quality<1 ? 23 : time-pointer.updated>640 ? 15 : 10;
    if (!needsResize && time-lastDraw<spacing) return;
    if (needsResize) resize();
    const dt=Math.min(time-lastDraw,60);
    lastDraw=time;
    const x=pointer.x/heroWidth, y=(pointer.y+scrollY-heroTop)/heroHeight;
    const hovering=pointer.active && y>0 && y<1;
    const k=1-Math.exp(-dt/195);
    const seconds=time*.001;
    const chase=strength<.01 ? 1 : 1-Math.exp(-dt/76);
    strength+=((hovering&&!pointer.overUI?1:0)-strength)*(1-Math.exp(-dt/150));
    yaw+=((hovering?(x-.5)*1.46:Math.sin(seconds*.42)*.12)-yaw)*k;
    pitch+=((hovering?(y-.5)*1.12:Math.cos(seconds*.33)*.09)-pitch)*k;
    if (hovering) {
      cursor[0]+=(crop[0]+x*crop[2]-cursor[0])*chase;
      cursor[1]+=(crop[1]+y*crop[3]-cursor[1])*chase;
    }
    if (pointer.serial!==serial) {
      serial=pointer.serial;
      const press=pointer.press;
      if (press?.lake && time-press.time<180) {
        const impact=waves[serial%2];
        impact[0]=crop[0]+press.x/heroWidth*crop[2];
        impact[1]=Math.max(anchor[1]+.018,crop[1]+(press.pageY-heroTop)/heroHeight*crop[3]);
        impact[2]=press.time*.001;
      }
    }
    const lakeUniforms=bind(background,seconds);
    gl.uniform3f(lakeUniforms.waveA,waves[0][0],waves[0][1],seconds-waves[0][2]);
    gl.uniform3f(lakeUniforms.waveB,waves[1][0],waves[1][1],seconds-waves[1][2]);
    gl.uniform2fv(lakeUniforms.anchor,anchor);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const glassUniforms=bind(crystal,seconds);
    gl.uniform2f(glassUniforms.view,yaw,pitch);
    gl.uniform1i(glassUniforms.portrait,portrait);
    gl.uniform2f(glassUniforms.origin,portrait?0:690,portrait?505:80);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for (const mesh of meshes) {
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,mesh.count);
    }
    gl.bindVertexArray(null);
    const points=bind(glints,seconds);
    gl.uniform2f(points.view,yaw,pitch);
    gl.uniform2fv(points.anchor,anchor);
    gl.uniform1i(points.portrait,portrait);
    gl.uniform1i(points.smallScreen,compact);
    gl.uniform1f(points.scale,canvas.width/heroWidth*(compact ? .78 : 1));
    gl.uniform4fv(points.titleBox,titleBox);
    gl.uniform4fv(points.actionBox,actionBox);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArrays(gl.POINTS,0,Math.floor((compact?77:176)*quality));
    gl.disable(gl.BLEND);
    if (!canvas.classList.contains('ready')) canvas.classList.add('ready');
  }
  function start(){
    try { initialize(); }
    catch { canvas.classList.remove('ready');return; }
    prepare();
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    loaded=preparing=false;
    canvas.classList.remove('ready');
  });
  canvas.addEventListener('webglcontextrestored',start);
  photo.addEventListener('load',()=>{ if (textures) prepare(); });
  const sizes=new ResizeObserver(()=>{needsResize=true;});
  for (const node of [hero,art,title,actions]) sizes.observe(node);
  window.addEventListener('astralframe',draw);
  window.addEventListener('astralpause',()=>{
    strength=yaw=pitch=0;
    waves[0][2]=waves[1][2]=-100;
    canvas.classList.remove('ready');
  });
  // The static artwork alone is sufficient when motion is disabled.
  window.addEventListener('astralframe',start,{once:true});
})();
