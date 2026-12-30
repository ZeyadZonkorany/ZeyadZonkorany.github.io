function e(e){let t=e.getContext(`webgl`,{antialias:!1,depth:!1,alpha:!1});if(!t)return;let n=t.createProgram();for(let[e,r]of[[t.VERTEX_SHADER,`precision highp float;
attribute vec4 grain;
uniform vec2 size;
uniform float density;
uniform float time;
uniform float portrait;
uniform float light;
uniform vec3 cursor;
uniform vec2 drift;
varying lowp vec4 tint;

vec2 bezier(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  float s = 1. - t;
  return a*s*s*s + 3.*b*s*s*t + 3.*c*s*t*t + d*t*t*t;
}

void main() {
  float t = (time + 4.) * .42;
  float seed = grain.z;
  float spread = grain.w;
  // Each thread has its own phase, but the two folds hold the sheaf together.
  float p = grain.y * 2. - 1.;
  float u = fract(grain.x + time * .027 + .015 * sin(2. * p + t));
  float a = sin(t + p * 1.3);
  float b = cos(t * .81 - p * 1.7);
  float v = p + .1 * sin(4. * p + t) + .05 * sin(9. * p - t);
  vec2 top = vec2(.46 + .21 * v + .055 * b, -.42 + .124 * v + .055 * a);
  vec2 foot = vec2(-.48 + .19 * v - .07 * a, .43 + .16 * v + .045 * b);
  vec2 pos;
  if (u < .33) {
    pos = bezier(
      vec2(-1.24, -.41 + .25 * v + .16 * a),
      vec2(-.6, -.22 - .18 * v - .23 * b),
      top - vec2(.22 + .03 * v, .52 - .20 * v),
      top, u / .33);
  } else if (u < .66) {
    pos = bezier(
      top, top + vec2(.16 + .025 * v, .34 - .14 * v + .11 * b),
      foot - vec2(-.14 + .08 * v, .42 + .18 * v - .14 * a),
      foot, (u - .33) / .33);
  } else {
    pos = bezier(
      foot, foot + vec2(-.15 + .10 * v, .62 - .18 * v),
      vec2(.48 + .35 * a, .044 + .38 * v + .12 * b),
      vec2(1.41, .55 - .37 * v - .14 * a),
      (u - .66) / .34);
  }

  float dust = pow(spread, 7.);
  float twist = u * 15. + t + 2. * p;
  pos += .034 * vec2(cos(twist), sin(twist * 1.19 + t));
  pos += .015 * sin(3. * t + p * 13. + 27. * u) * vec2(sin(u * 19.), cos(u * 17.));
  pos += dust * (.1 + .45 * seed) * vec2(cos(seed * 228. + t), sin(210. * seed - t));
  float radius = mix(min(size.x * .268, size.y * .421), min(size.x * .45, size.y * .298), portrait);
  vec2 center = size * mix(vec2(.706, .504), vec2(.5, .61), portrait);
  vec2 point = center + radius * pos + drift * (1. + .5 * v);

  vec2 delta = point - cursor.xy;
  float reach = clamp(radius * .47, 92., 224.);
  float push = cursor.z * exp(-dot(delta, delta) * 1.65 / (reach * reach));
  point += push * (delta * (.61 + .22 * p) + vec2(-delta.y, delta.x) * .35);
  point.y -= push * (14. + 32. * spread);

  float lit = .5 + .5 * cos(15. * u - 2.1 * p - t);
  float warmth = .5 + .5 * sin(u * 8. + 1.2 * v + t * .35);
  vec3 cool = mix(vec3(.64,.77,.66), vec3(.67,.56,.64), light);
  vec3 copper = mix(vec3(1., .52, .30), vec3(.36, .74, .94), light);
  vec3 color = mix(cool, copper, warmth);
  color += .14 * (lit + push);
  float alpha = (.056 + .144 * lit + .125 * push) * (.45 + .55 * seed);
  alpha *= smoothstep(0., .21, u) * (1. - smoothstep(.8, 1., u));
  alpha *= 1. - .57 * dust;
  tint = vec4(color, alpha);
  gl_Position = vec4((point / size - .5) * vec2(2., -2.), 0., 1.);
  gl_PointSize = max(1., density * (1.28 + .54 * seed + .39 * dust));
}
`],[t.FRAGMENT_SHADER,`
  precision mediump float;
  varying lowp vec4 tint;
  void main() {
    vec2 d = gl_PointCoord - .5;
    float alpha = 1. - smoothstep(.015, .25, dot(d,d));
    gl_FragColor = vec4(tint.rgb, alpha * tint.a);
  }
`]]){let i=t.createShader(e);t.shaderSource(i,r),t.compileShader(i),t.attachShader(n,i),t.deleteShader(i)}if(t.linkProgram(n),!t.getProgramParameter(n,t.LINK_STATUS)){console.warn(`Ribbon unavailable`,t.getProgramInfoLog(n)),t.deleteProgram(n);return}t.useProgram(n);let r=.27,i=Math.min(38e4,Math.ceil(innerWidth*innerHeight*r*1.4)),a=new Float32Array(i*4),o=9483;for(let e=0;e<a.length;e++)o=o*16807%2147483647,a[e]=e%4==1?Math.floor(o/2147483647*154)/153:o/2147483647;let s=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,s),t.bufferData(t.ARRAY_BUFFER,a,t.STATIC_DRAW);let c=t.getAttribLocation(n,`grain`);t.enableVertexAttribArray(c),t.vertexAttribPointer(c,4,t.FLOAT,!1,0,0);let l=e=>t.getUniformLocation(n,e),u=l(`time`),d=l(`drift`),f=l(`cursor`);t.enable(t.BLEND),t.blendFunc(t.SRC_ALPHA,t.ONE);let p=0;return{resize(n,a,o,s,c){let u=Math.round(n*a*r);p=Math.min(i,u),e.width=Math.round(n*o),e.height=Math.round(a*o),t.viewport(0,0,e.width,e.height),t.uniform2f(l(`size`),n,a),t.uniform1f(l(`density`),o*Math.max(1,Math.sqrt(u/i))),t.uniform1f(l(`portrait`),Number(s)),t.uniform1f(l(`light`),Number(c)),e.style.mixBlendMode=c?`multiply`:`screen`;let d=Number(c);t.clearColor(d,d,d,1),t.blendEquation(c?t.FUNC_REVERSE_SUBTRACT:t.FUNC_ADD)},draw(e,n,r,i,a,o){t.uniform1f(u,e),t.uniform3f(f,n,r,i),t.uniform2f(d,a,o),t.clear(t.COLOR_BUFFER_BIT),t.drawArrays(t.POINTS,0,p)},dispose(){t.deleteBuffer(s),t.deleteProgram(n)}}}function t(t,n){let r=t.querySelector(`.ribbon-stage`),i=r.querySelector(`.ribbon`),a=t.querySelector(`.motion-toggle`),o=matchMedia(`(prefers-reduced-motion: reduce)`),s=e(i);if(!s){r.classList.add(`still`);return}let c=0,l=0,u=0,d=0,f=0,p=!0,m=!1,h=!1,g=0,_=0,v=0,y=0,b=0,x=!1,S=0,C=0;try{m=localStorage.getItem(`zonkor-motion`)===`paused`}catch{}let w=()=>{if(!c||!l||h)return;let e=(g/c-.5)*b,t=(_/l-.5)*b;s.draw(f,g,_,b,22*e,14*t+C*22)},T=e=>{let t=Math.min((e-d)/1e3,.05);d=e,f+=t;let n=1-Math.exp(-t*12);g+=(v-g)*n,_+=(y-_)*n,b+=(Number(x)-b)*(1-Math.exp(-t*5)),C+=(S-C)*n,w(),u=requestAnimationFrame(T)},E=()=>{cancelAnimationFrame(u),a.hidden=o.matches||h,a.classList.toggle(`paused`,m),a.title=m?`Play motion`:`Pause motion`,a.setAttribute(`aria-label`,a.title),o.matches?(b=C=0,w()):!m&&!h&&p&&!document.hidden&&(d=performance.now(),u=requestAnimationFrame(T))},D=()=>{if(h)return;c=t.clientWidth,l=t.clientHeight;let e=Math.min(window.devicePixelRatio,2,Math.sqrt(5e6/(c*l))),n=getComputedStyle(t).getPropertyValue(`--stacked`).trim()===`1`,i=document.documentElement.dataset.theme===`light`;s.resize(c,l,e,n,i),w(),r.classList.add(`ready`)},O=new ResizeObserver(D);O.observe(t);let k=new MutationObserver(D);k.observe(document.documentElement,{attributes:!0,attributeFilter:[`data-theme`]});let A=new IntersectionObserver(([e])=>{p=e.isIntersecting,E()});A.observe(t);let j=e=>{m||o.matches||!e.isPrimary||e.pointerType===`touch`&&e.target.closest(`a,button`)||(v=e.clientX,y=e.clientY+window.scrollY,b<.01&&(g=v,_=y,e.pointerType===`touch`&&(b=.55)),x=!0)},M=()=>{x=!1};t.addEventListener(`pointerdown`,j,{signal:n,passive:!0}),t.addEventListener(`pointermove`,j,{signal:n,passive:!0}),t.addEventListener(`pointerleave`,M,{signal:n}),t.addEventListener(`pointercancel`,M,{signal:n}),t.addEventListener(`pointerup`,e=>{e.pointerType===`touch`&&M()},{signal:n}),window.addEventListener(`scroll`,()=>{l&&(S=Math.min(1,window.scrollY/l))},{signal:n,passive:!0}),a.addEventListener(`click`,()=>{m=!m;try{localStorage.setItem(`zonkor-motion`,m?`paused`:`playing`)}catch{}E()},{signal:n}),o.addEventListener(`change`,E,{signal:n}),document.addEventListener(`visibilitychange`,E,{signal:n}),i.addEventListener(`webglcontextlost`,()=>{h=!0,r.classList.add(`still`),E()},{signal:n}),n.addEventListener(`abort`,()=>{cancelAnimationFrame(u),O.disconnect(),k.disconnect(),A.disconnect(),s.dispose()},{once:!0}),E()}export{t as setupHero};