(function () {
  'use strict';

  const canvas = document.querySelector('.crystal');
  const hero = canvas.closest('.hero');
  const reflection = hero.querySelector('.caustic');
  const gl = canvas.getContext('webgl2', {
    alpha: true, antialias: true, depth: true, powerPreference: 'low-power'
  });
  if (!gl || !window.ResizeObserver) return;

  // One half-twist joins the two rims. All coordinates and lighting are analytic.
  const vertex = `#version 300 es
    precision highp float;
    uniform vec2 turn;
    uniform float clock, aspect, zoom;
    uniform int kind;
    uniform float strand;
    out vec3 position;
    out vec3 normal;
    out vec2 uv;
    const float tau=6.283185307;

    mat2 spin(float a) {
      return mat2(cos(a),sin(a),-sin(a),cos(a));
    }

    vec3 loom(float u,float v) {
      float t=u*tau;
      float phase=.075*sin(clock*.34);
      float twist=.5*t-.8+phase+.47*sin(t*2.+.51);
      float width=.268+.04*cos(2.*t-.1);
      float edge=width*v;
      float r=.68+.039*cos(3.*t+.76)+edge*cos(twist);
      vec3 p=vec3(r*cos(t),r*sin(t),.335*sin(t*2.+.25)+edge*sin(twist));
      p.z+=.085*(1.-v*v)*sin(t*2.+.4);
      p.yz=spin(1.79+turn.y)*p.yz;
      p.xz=spin(-1.70+turn.x)*p.xz;
      p.xy=spin(.46)*p.xy;
      p.x-=.085;
      p.y+=.072;
      return p;
    }

    void main() {
      float u=float(gl_VertexID / 2)/384.;
      float v=float(gl_InstanceID + gl_VertexID%2)/24.-1.;
      if (kind==1) {
        v=strand;
        u=float(gl_VertexID)/384.;
      }
      if (kind==2) {
        float orbit=mod(.4 + float(gl_VertexID)*.61 + clock*.043,2.);
        u=fract(orbit);
        v=orbit<1.?strand:-strand;
        gl_PointSize=24.+14.*sin(clock*1.1+float(gl_VertexID));
      }
      vec3 p=loom(u,v);
      vec3 U=loom(u+.00015,v)-loom(u-.00015,v);
      vec3 V=loom(u,v+.001)-loom(u,v-.001);
      normal=normalize(cross(U,V));
      position=p;
      uv=vec2(u,v);
      float lens=3.8-p.z;
      gl_Position=vec4(p.x*3.8*zoom/aspect,p.y*3.8*zoom,-p.z,lens);
    }
  `;

  const fragment = `#version 300 es
    precision highp float;
    precision highp int;
    in vec3 position, normal;
    in vec2 uv;
    uniform vec2 turn, point;
    uniform float clock, light;
    uniform int kind;
    out vec4 color;
    const float tau=6.283185307;
    float glow(float x, float width) {
      return exp(-abs(x)*width);
    }
    vec3 reflectors(vec3 r) {
      float s=sin(.54*clock)*.098+.06 + turn.x*.6;
      float soft=glow(r.y+.45*r.x+.06-s,6.);
      float fall=glow(r.z-.15*r.y+.59+s,12.);
      float tube=glow(r.x-.28*r.y-.52,34.);
      float warmer=glow(r.y-.29*r.x-.67+s,50.);
      float strip=glow(r.z+.32*r.x-.54-s,65.);
      return soft*vec3(.43,.30,.72)+fall*vec3(.81,.80,1.18)
          +tube*vec3(.74,.70,1.)+warmer*vec3(1.4,.88,.58)+strip*vec3(1.,.83,1.);
    }
    void main() {
      if (kind==2) {
        vec2 d=abs(gl_PointCoord-.5);
        float r=length(d);
        float spark=exp(-r*10.)+.7*exp(-min(d.x,d.y)*180.-r*7.);
        color=vec4(vec3(1.,.87,.69)*spark,spark);
        return;
      }
      float u=uv.x, v=uv.y;
      vec3 V=normalize(vec3(0.,0.,3.8)-position);
      vec3 N=normalize(normal);
      if(dot(V,N)<0.) N=-N;
      float face=clamp(dot(V,N),0.,1.);
      float fresnel=pow(1.-face,3.);
      float rim=pow(abs(v),19.);
      float a=tau*u;
      float lightBand=pow(.5+.5*cos(a*3.+.5*v+clock*.68),14.);
      float local=light*exp(-4.5*distance(position.xy,point));
      vec3 R=reflect(-V,N);
      float flutes=(v+1.)*17.;
      float density=clamp(1.-fwidth(flutes)*.5,0.,1.);
      float furrow=sin(tau*flutes)*density;
      vec3 reflection=reflectors(normalize(R+vec3(furrow*.058,furrow*.032,0.)));
      float silk=pow(.5+.5*cos(tau*flutes),6.)*density;
      float depth=smoothstep(-.62,.62,position.z);
      vec3 base=mix(vec3(.105,.062,.185),vec3(.37,.265,.55),.48+.35*sin(a*3.+v*1.2+turn.x)+.17*furrow);
      vec3 glass=base*(.78+.22*face)+reflection*.86;
      glass+=vec3(.57,.49,.77)*fresnel;
      glass+=vec3(.99,.87,1.)*(.13*silk+.14*lightBand+.17*rim+.28*local);
      glass*=.52+.57*depth;
      if(kind==1) {
        float strength=abs(v)>1.1 ? .56 : .95;
        glass=mix(vec3(.49,.37,.55),vec3(1.4,1.2,1.),.3+lightBand+local+depth*.35)*strength;
      }
      color=vec4(glass,1.);
    }
  `;

  let program, uniforms;
  function compile(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }

  let width = 1, height = 1, left = 0, top = 0, quality = 1;
  let yaw = 0, pitch = 0, illumination = 0, previous = 0;
  let gesture = 0, lastClick = 0;
  function size() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    top = rect.top + scrollY;
    left = rect.left;
    const dpr = Math.min(2,devicePixelRatio,1500/Math.max(width,height))*quality;
    canvas.width = Math.max(1,Math.round(width*dpr));
    canvas.height = Math.max(1,Math.round(height*dpr));
    gl.viewport(0,0,canvas.width,canvas.height);
  }

  function setup() {
    program = gl.createProgram();
    compile(gl.VERTEX_SHADER,vertex);
    compile(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    uniforms = {};
    for (const name of ['clock','turn','aspect','zoom','strand','kind','light','point']) {
      uniforms[name]=gl.getUniformLocation(program,name);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    size();
  }

  function render(time,x,y) {
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.turn,yaw,pitch);
    gl.uniform2f(uniforms.point,x,y);
    gl.uniform1f(uniforms.clock,time);
    gl.uniform1f(uniforms.light,illumination);
    gl.uniform1f(uniforms.aspect,width/height);
    gl.uniform1f(uniforms.zoom,.89);
    gl.uniform1i(uniforms.kind,0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,770,48);
    gl.uniform1i(uniforms.kind,1);
    for (const edge of [-1,1,-1.035,1.035,-1.18,1.18]) {
      gl.uniform1f(uniforms.strand,edge);
      gl.drawArrays(gl.LINE_STRIP,0,385);
    }
    gl.uniform1i(uniforms.kind,2);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS,0,3);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function draw({detail}) {
    if (!hero.classList.contains('in-view') || gl.isContextLost()) return;
    if (!uniforms) {
      try { setup(); } catch (error) {
        window.removeEventListener('astralframe',draw);
        console.warn(error.message);
        return;
      }
    }
    if (quality!==detail.quality) { quality=detail.quality;size(); }
    const {time,pointer}=detail;
    const elapsed=time-previous;
    if (elapsed < (quality<1?30:14)) return;
    previous=time;
    const t=time*.001, mix=1-Math.exp(-Math.min(elapsed,60)/220);
    const x=2*(pointer.x-left-width/2)/height;
    const y=1-2*(pointer.y+scrollY-top)/height;
    const active=pointer.active && !pointer.overUI && Math.abs(y)<1.25 && Math.abs(x)<1.25;
    if(pointer.serial!==lastClick){
      lastClick=pointer.serial;
      if(active) gesture=.24;
    }
    gesture*=1-mix*.36;
    yaw+=((active?x*.24:.115*Math.sin(t*.37))+gesture-yaw)*mix;
    pitch+=((active?-y*.21:.09*Math.sin(t*.49))-pitch)*mix;
    illumination+=((active?1:0)-illumination)*mix;
    render(t,x,y);
    reflection.style.setProperty('--reflection',(yaw*15).toFixed(2)+'%');
    if (!canvas.classList.contains('ready')) canvas.classList.add('ready');
  }
  new ResizeObserver(size).observe(canvas);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    uniforms=null;
    canvas.classList.remove('ready');
  });
  canvas.addEventListener('webglcontextrestored',()=>{uniforms=null;});
  window.addEventListener('astralframe',draw);
  window.addEventListener('astralpause',()=>{
    canvas.classList.remove('ready');
    reflection.style.removeProperty('--reflection');
  });
})();
