(function () {
  'use strict';

  const canvas = document.querySelector('.crystal');
  const hero = canvas.closest('.hero');
  const photo = hero.querySelector('.hero-art img');
  const art = photo.parentElement;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: false, powerPreference: 'low-power' });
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
      float ribs = sin((v*38.+t*8.)*6.283185);
      N.xy+=.036*vec2(ribs,-ribs);
      vec3 H = normalize(vec3(view.x*.6-.37,view.y*.45-.38,1.));
      float spec = pow(max(0.,dot(normalize(N),H)),26.);
      vec3 tint=texture(art,uv).rgb;
      vec2 shift=(N.xy-view*.24)*.026;
      vec3 refraction=vec3(texture(water,uv+shift*1.06).r,texture(water,uv+shift).g,texture(water,uv+shift*.94).b);
      float line=exp(-min(v,1.-v)*100.);
      float light=pow(max(0.,cos(9.8*t+1.9*v-time*.82+view.x*3.1)),25.);
      float reach=exp(-length((uv-pointer)*vec2(5.,4.))*2.)*power;
      vec3 sheen=vec3(1.,.87,.74)*(.43*spec+.58*line+.24*light+.36*reach);
      float caustic=pow(max(0.,cos(5.*v-7.*t+view.x*8.+view.y*4.)),70.);
      sheen+=vec3(1.,.87,.7)*caustic*reach;
      sheen += vec3(.27,.18,.38)*max(0.,ribs)*(.10+reach+light*.32);
      vec3 color=mix(tint,refraction,.085)+sheen*(1.06-tint*.48);
      outputColor=vec4(color,1.);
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
    uniform vec2 source, pointer, impact, anchor;
    uniform float time, power, age;
    in vec2 uv;
    out vec4 outputColor;
    void main(){
      vec2 aspect=vec2(source.x/source.y,1.);
      float y=uv.y-anchor.y;
      vec3 rgb=texture(water,uv).rgb;
      if (y>-.007) {
        float d=length((uv-impact)*aspect*vec2(1.,2.35));
        float front=d-age*.255;
        float wave=sin(185.*front)*exp(-abs(front)*24.-age*1.5)*step(0.,age);
        float breeze=sin(uv.y*531.+sin(uv.x*19.+time*.83)*2.+time*1.78);
        float ripples=sin(uv.y*1230.+uv.x*24.-time*1.3);
        float river=exp(-abs(uv.x-anchor.x)*6.8);
        // Protect the silhouette of the irises along the near shore.
        float margin=source.x>source.y ? .26+y*.98 : .025+y*.42;
        float openWater=smoothstep(margin-.04,margin+.09,uv.x);
        float amplitude=smoothstep(.0,.075,y)*openWater;
        vec2 drift=vec2(breeze*.0018+ripples*.0008,wave*.013+breeze*.0007);
        vec3 reflection=texture(art,uv+drift*amplitude).rgb;
        rgb=mix(rgb,reflection,smoothstep(-.006,.0,y));
        rgb+=vec3(1.,.77,.56)*(.16*river*pow(max(0.,breeze*ripples),4.)+.38*max(0.,wave))*amplitude;
      }
      float footprint=length((uv-anchor)*aspect*vec2(1.,5.));
      rgb+=vec3(1.,.81,.66)*exp(-footprint*12.)*(.17+.025*sin(time*1.3));
      rgb+=vec3(.34,.23,.46)*power*exp(-length((pointer-uv)*aspect)*11.)*.52;
      outputColor=vec4(rgb,1.);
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
    for (const key of ['source','origin','view','crop','portrait','time','power','pointer','impact','anchor','age']) {
      uniforms[key]=gl.getUniformLocation(result,key);
    }
    return {program:result,u:uniforms};
  }

  let background, crystal, meshes, textures;
  function initialize(){
    background=program(fullScreen,lake);
    crystal=program(vertex,glass);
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
  let preparing=false;
  let heroTop=0,heroWidth=1,heroHeight=1,crop=[0,0,1,1],quality=1;
  const scene=[0,0], anchor=[0,0];
  function resize(){
    const rect=art.getBoundingClientRect();
    const bounds=hero.getBoundingClientRect();
    heroTop=bounds.top+scrollY;
    heroWidth=bounds.width;
    heroHeight=bounds.height;
    const ratio=Math.min(devicePixelRatio,1.5,2050/heroWidth)*quality;
    canvas.width=Math.round(heroWidth*ratio);
    canvas.height=Math.round(heroHeight*ratio);
    gl.viewport(0,0,canvas.width,canvas.height);
    const scale=Math.max(rect.width/scene[0],rect.height/scene[1]);
    const [alignX,alignY]=getComputedStyle(photo).objectPosition.split(' ').map(s=>parseFloat(s)/100);
    const w=scene[0]*scale,h=scene[1]*scale;
    crop=[(bounds.left-rect.left+(w-rect.width)*alignX)/w,(bounds.top-rect.top+(h-rect.height)*alignY)/h,heroWidth/w,heroHeight/h];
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
    if (src!==photo.currentSrc || gl.isContextLost()) return;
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
    resize();
    loaded=true;
    preparing=false;
  }

  let lastDraw=0,serial=0,strength=0,impactTime=-100;
  let yaw=0,pitch=0;
  const impact=[0,0],cursor=[0,0];
  function draw({detail}){
    if (!hero.classList.contains('in-view')) return;
    if (!loaded) return;
    if (quality!==detail.quality) { quality=detail.quality; resize(); }
    const {pointer,time}=detail;
    if (time-lastDraw < (quality<1?30:14)) return;
    const dt=Math.min(time-lastDraw,60);
    lastDraw=time;
    const x=pointer.x/heroWidth,y=(pointer.y+scrollY-heroTop)/heroHeight;
    const hovering=pointer.active && y>0 && y<1;
    const k=1-Math.exp(-dt/220);
    const seconds=time*.001;
    strength+=((hovering&&!pointer.overUI?1:0)-strength)*k;
    yaw+=((hovering?(x-.5)*1.85:Math.sin(seconds*.48)*.14)-yaw)*k;
    pitch+=((hovering?(y-.5)*1.28:Math.cos(seconds*.36)*.11)-pitch)*k;
    cursor[0]=crop[0]+x*crop[2];
    cursor[1]=crop[1]+y*crop[3];
    if (pointer.serial!==serial) {
      serial=pointer.serial;
      if (hovering && !pointer.overUI) {
        impact[0]=cursor[0];impact[1]=Math.max(anchor[1]+.018,cursor[1]);
        impactTime=seconds;
      }
    }

    function bind(layer){
      gl.useProgram(layer.program);
      const u=layer.u;
      gl.uniform2fv(u.source,scene);
      gl.uniform4fv(u.crop,crop);
      gl.uniform1f(u.time,seconds);
      gl.uniform1f(u.power,strength);
      gl.uniform2fv(u.pointer,cursor);
      return u;
    }
    const lakeUniforms=bind(background);
    gl.uniform2fv(lakeUniforms.impact,impact);
    gl.uniform2fv(lakeUniforms.anchor,anchor);
    gl.uniform1f(lakeUniforms.age,seconds-impactTime);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const glassUniforms=bind(crystal);
    gl.uniform2f(glassUniforms.view,yaw,pitch);
    gl.uniform1i(glassUniforms.portrait,portrait);
    gl.uniform2f(glassUniforms.origin,portrait?0:690,portrait?505:80);
    for (const mesh of meshes){
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,mesh.count);
    }
    gl.bindVertexArray(null);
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
  new ResizeObserver(()=>{if(loaded) resize()}).observe(hero);
  window.addEventListener('astralframe',draw);
  window.addEventListener('astralpause',()=>canvas.classList.remove('ready'));
  // The static artwork alone is sufficient when motion is disabled.
  window.addEventListener('astralframe',start,{once:true});
})();
