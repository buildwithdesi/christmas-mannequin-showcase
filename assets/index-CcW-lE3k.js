(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const o of document.querySelectorAll('link[rel="modulepreload"]'))s(o);new MutationObserver(o=>{for(const n of o)if(n.type==="childList")for(const r of n.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&s(r)}).observe(document,{childList:!0,subtree:!0});function t(o){const n={};return o.integrity&&(n.integrity=o.integrity),o.referrerPolicy&&(n.referrerPolicy=o.referrerPolicy),o.crossOrigin==="use-credentials"?n.credentials="include":o.crossOrigin==="anonymous"?n.credentials="omit":n.credentials="same-origin",n}function s(o){if(o.ep)return;o.ep=!0;const n=t(o);fetch(o.href,n)}})();const _=`#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`,N=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 oColor;
uniform sampler2D uTexA;      // current plate
uniform sampler2D uTexB;      // incoming plate (crossfade target)
uniform sampler2D uTexDetail; // close-up texture
uniform float uMix;           // plate crossfade 0..1
uniform float uDetailMix;     // scene -> close-up 0..1
uniform vec2  uCamCenter;     // camera focus point, image space (uv, y down)
uniform float uCamZoom;       // camera zoom: 1 = full plate at rest, >1 = glided in
uniform float uNight;         // shader night grade 0..1
uniform float uSplit;         // surface split view 0..1
uniform float uBrightness;
uniform float uContrast;
uniform float uGrade;
uniform float uGlint;
uniform vec2  uMouse;         // uv space, y down
uniform float uCanvasAspect;
uniform float uImageAspect;
uniform vec4  uSafe;          // safe-area insets as canvas fractions: (left, top, right, bottom)

// Contain fit: the WHOLE plate is always in frame at rest (head and shoes
// never cropped). Returns image-space uv (y down) which may fall outside
// 0..1; that outside area is painted with the backdrop fill below.
vec2 containUv(vec2 uv){
  float ca = uCanvasAspect, ia = uImageAspect;
  vec2 s = (ca > ia) ? vec2(ia/ca, 1.0) : vec2(1.0, ca/ia);
  return (uv - 0.5*(1.0 - s)) / s;
}
// Safe-area contain fit: the plate is contained inside the canvas rect left
// after the UI safe insets (top fit-name chip, bottom thumbnail row, right
// selector panel), so at rest the full body sits clear of every overlay.
// vUv.y runs bottom->top, so the rect's low edge is the BOTTOM inset and
// its high edge is 1 - TOP inset.
vec2 framedUv(vec2 uv){
  vec2 lo = vec2(uSafe.x, uSafe.w);
  vec2 hi = vec2(1.0 - uSafe.z, 1.0 - uSafe.y);
  vec2 rect = hi - lo;
  vec2 p = (uv - lo) / rect; // 0..1 inside the safe rect
  float ca = uCanvasAspect * rect.x / rect.y, ia = uImageAspect;
  vec2 s = (ca > ia) ? vec2(ia/ca, 1.0) : vec2(1.0, ca/ia);
  return (p - 0.5*(1.0 - s)) / s;
}
float insideMask(vec2 iuv){
  vec2 d = max(max(-iuv, iuv - 1.0), 0.0);
  return 1.0 - smoothstep(0.0, 0.003, max(d.x, d.y));
}
// Elegant backdrop: the plate's own edges, heavily blurred via mip LOD,
// darkened and warmed toward deep mahogany.
vec3 backdrop(sampler2D tex, vec2 iuv){
  vec2 c = clamp(iuv, 0.0, 1.0);
  vec3 b = textureLod(tex, vec2(c.x, 1.0 - c.y), 6.0).rgb;
  b = mix(b, vec3(0.145, 0.09, 0.055), 0.45); // mahogany wash
  return b * 0.5;
}
vec3 samplePlate(sampler2D tex, vec2 iuv){
  vec3 inCol = texture(tex, vec2(iuv.x, 1.0 - iuv.y)).rgb;
  return mix(backdrop(tex, iuv), inCol, insideMask(iuv));
}
vec3 grade(vec3 c){
  // gentle editorial grade: saturation + slight warmth, amount = uGrade
  float l = dot(c, vec3(0.299,0.587,0.114));
  vec3 sat = mix(vec3(l), c, 1.0 + 0.25*uGrade);
  vec3 warm = sat * vec3(1.0+0.05*uGrade, 1.0, 1.0-0.04*uGrade);
  return warm;
}
vec3 nightGrade(vec3 c, vec2 uv){
  vec3 dark = c * 0.38;
  dark = (dark - 0.5) * 1.25 + 0.5;              // harsher contrast
  float d = distance(uv, vec2(0.5,0.45));
  float flash = smoothstep(0.85, 0.0, d) * 0.55; // direct flash pool
  dark += flash * vec3(0.9,0.92,1.0) * (0.35 + 0.65*dot(c,vec3(0.333)));
  float vig = smoothstep(1.05, 0.35, d);
  dark *= mix(0.55, 1.0, vig);
  return dark;
}
void main(){
  // image space: origin top-left, y down (UNPACK_FLIP_Y is false, so texture v=0 is the image top row)
  vec2 base = framedUv(vUv);
  // camera: glide/zoom around the focus point in image space
  vec2 iuv = uCamCenter + (base - uCamCenter) / uCamZoom;
  vec3 a = samplePlate(uTexA, iuv);
  vec3 b = samplePlate(uTexB, iuv);
  vec3 col = mix(a, b, uMix);
  // close-up crossfade (close-up shown full-frame, plain contain fit, no
  // safe insets and no camera: macros still fill the whole screen)
  vec3 det = samplePlate(uTexDetail, containUv(vUv));
  col = mix(col, det, uDetailMix);
  // studio tuning
  col = (col - 0.5) * uContrast + 0.5;
  col *= uBrightness;
  col = grade(col);
  // night grade (only the scene, not close-ups at full zoom)
  col = mix(col, nightGrade(col, vUv), uNight * (1.0 - uDetailMix*0.7));
  // hover specular glint
  if (uGlint > 0.001 && uDetailMix < 0.5) {
    float md = distance(vUv, vec2(uMouse.x, 1.0 - uMouse.y));
    float g = smoothstep(0.28, 0.0, md) * uGlint * 0.12;
    col += g * vec3(1.0, 0.98, 0.9);
  }
  // surface split view: 4 horizontal bands
  if (uSplit > 0.5) {
    float band = floor((1.0 - vUv.y) * 4.0); // band 0 at top, matches the on-screen labels
    vec3 raw = mix(a, b, uMix);
    if (band < 0.5)      col = raw;                                        // photograph
    else if (band < 1.5) col = vec3(dot(raw, vec3(0.299,0.587,0.114))) * vec3(0.9,0.95,1.1); // normals (luma)
    else if (band < 2.5) col = grade((raw-0.5)*uContrast+0.5) * uBrightness; // depth (grade pass)
    // band 3 = final (already computed)
    col = mix(col, col, 1.0);
    float line = smoothstep(0.0,0.004,abs(fract(vUv.y*4.0)-0.0)) ;
    col *= 0.85 + 0.15*line;
  }
  oColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;class y{constructor(e){this.canvas=e;const t=e.getContext("webgl2",{antialias:!1,depth:!1,stencil:!1});if(!t)throw new Error("WebGL2 not available");this.gl=t,this.prog=this.buildProgram();const s=t.createVertexArray();t.bindVertexArray(s);const o=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,o),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0),e.addEventListener("mousemove",n=>{const r=e.getBoundingClientRect();this.mouse=[(n.clientX-r.left)/r.width,(n.clientY-r.top)/r.height]})}gl;prog;locs=new Map;textures=new Map;loading=new Map;texA=null;texB=null;texDetail=null;mixFactor=0;detailMix=0;camCenter=[.5,.5];camZoom=1;night=0;split=!1;mouse=[.5,.5];settings={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:28,glint:.6};imageAspect=16/9;buildProgram(){const e=this.gl,t=(o,n)=>{const r=e.createShader(o);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(r)||"shader error");return r},s=e.createProgram();if(e.attachShader(s,t(e.VERTEX_SHADER,_)),e.attachShader(s,t(e.FRAGMENT_SHADER,N)),e.linkProgram(s),!e.getProgramParameter(s,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(s)||"link error");return s}loc(e){return this.locs.has(e)||this.locs.set(e,this.gl.getUniformLocation(this.prog,e)),this.locs.get(e)}loadTexture(e){if(this.textures.has(e))return Promise.resolve(this.textures.get(e));if(this.loading.has(e))return this.loading.get(e);const t=this.gl,s=new Promise((o,n)=>{const r=new Image;r.onload=()=>{const g=t.createTexture();t.bindTexture(t.TEXTURE_2D,g),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,r),t.generateMipmap(t.TEXTURE_2D),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR_MIPMAP_LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE);const x=t.getExtension("EXT_texture_filter_anisotropic");x&&t.texParameterf(t.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,4),this.textures.set(e,g),o(g)},r.onerror=()=>n(new Error("Failed to load "+e)),r.src=e});return this.loading.set(e,s),s}async showPlate(e){const t=await this.loadTexture(e);if(!this.texA){this.texA=t,this.texB=t,this.mixFactor=0;return}this.texB===t&&this.mixFactor,this.texA=this.currentPlateTexture(),this.texB=t,this.mixFactor=0,this.animateUniform("mix",700)}currentPlateTexture(){return this.mixFactor>=.5?this.texB:this.texA}anims=new Map;animateUniform(e,t,s=1){const o=e==="mix"?this.mixFactor:e==="detail"?this.detailMix:this.night;this.anims.set(e,{from:o,to:s,start:performance.now(),dur:t})}zoomInDetail(){this.animateUniform("detail",700)}zoomOutDetail(){this.animateUniform("detail",550,0)}setNight(e){this.animateUniform("night",500,e?1:0)}camAnim=null;glideTo(e,t,s=800){this.camAnim={fx:this.camCenter[0],fy:this.camCenter[1],fz:this.camZoom,tx:e[0],ty:e[1],tz:t,start:performance.now(),dur:s}}glideHome(e=850){this.glideTo([.5,.5],1,e)}get cameraMoving(){return this.camAnim!==null}static easeInOutCubic(e){return e<.5?4*e*e*e:1-Math.pow(-2*e+2,3)/2}tickAnims(e){for(const[t,s]of this.anims){const o=Math.min(1,(e-s.start)/s.dur),n=t==="mix"?y.easeInOutCubic(o):1-Math.pow(1-o,3),r=s.from+(s.to-s.from)*n;t==="mix"?this.mixFactor=r:t==="detail"?this.detailMix=r:this.night=r,o>=1&&this.anims.delete(t)}if(this.camAnim){const t=this.camAnim,s=Math.min(1,(e-t.start)/t.dur),o=y.easeInOutCubic(s);this.camCenter=[t.fx+(t.tx-t.fx)*o,t.fy+(t.ty-t.fy)*o],this.camZoom=t.fz+(t.tz-t.fz)*o,s>=1&&(this.camAnim=null)}}render(e){const t=this.gl,s=Math.min(2,window.devicePixelRatio||1),o=Math.floor(this.canvas.clientWidth*s),n=Math.floor(this.canvas.clientHeight*s);(this.canvas.width!==o||this.canvas.height!==n)&&(this.canvas.width=o,this.canvas.height=n),t.viewport(0,0,o,n),this.tickAnims(e),t.useProgram(this.prog);const r=(S,I,B)=>{t.activeTexture(t.TEXTURE0+S),t.bindTexture(t.TEXTURE_2D,I),t.uniform1i(this.loc(B),S)};r(0,this.texA,"uTexA"),r(1,this.texB,"uTexB"),r(2,this.texDetail??this.texA,"uTexDetail"),t.uniform1f(this.loc("uMix"),this.mixFactor),t.uniform1f(this.loc("uDetailMix"),this.detailMix),t.uniform2f(this.loc("uCamCenter"),this.camCenter[0],this.camCenter[1]),t.uniform1f(this.loc("uCamZoom"),this.camZoom),t.uniform1f(this.loc("uNight"),this.night),t.uniform1f(this.loc("uSplit"),this.split?1:0),t.uniform1f(this.loc("uBrightness"),this.settings.itemBrightness),t.uniform1f(this.loc("uContrast"),this.settings.itemContrast),t.uniform1f(this.loc("uGrade"),this.settings.sceneGrade),t.uniform1f(this.loc("uGlint"),this.settings.glint),t.uniform2f(this.loc("uMouse"),this.mouse[0],this.mouse[1]),t.uniform1f(this.loc("uCanvasAspect"),o/n),t.uniform1f(this.loc("uImageAspect"),this.imageAspect);const g=this.canvas.clientWidth,x=this.canvas.clientHeight;g>760&&g>0&&x>0?t.uniform4f(this.loc("uSafe"),0,88/x,384/g,150/x):t.uniform4f(this.loc("uSafe"),0,0,0,0),t.drawArrays(t.TRIANGLES,0,3)}}const a=i=>document.getElementById(i),p=new URLSearchParams(location.search),E={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:28,glint:.6};function G(){try{return{...E,...JSON.parse(localStorage.getItem("da-studio")||"{}")}}catch{return{...E}}}let m=G(),l,u=1,v="day",d=null;const w=[],A=a("gl"),c=new y(A);c.settings=m;A.addEventListener("webglcontextlost",i=>{i.preventDefault(),a("ctxlost").style.display="flex"});function M(i){return v==="night"?i.plates.night?{url:i.plates.night,shaderNight:!1}:{url:i.plates.day,shaderNight:!0}:{url:i.plates.day,shaderNight:!1}}let f=0;function F(i,e){if(!i)return e.items.find(t=>t.slot==="top")?.focus??[.5,.4];for(const t of["top","jewelry","shoes","pants"]){const s=i.items.find(n=>n.slot===t),o=e.items.find(n=>n.slot===t);if(o&&(!s||s.key!==o.key))return o.focus}return e.items.find(t=>t.slot==="top")?.focus??[.5,.4]}function O(i,e){const t=++f;c.glideTo(F(i,e),1.45,800),window.setTimeout(()=>{t===f&&!d&&c.glideHome(850)},1150)}async function h(i){const e=l?l.outfits[u]:void 0;u=(i%l.outfits.length+l.outfits.length)%l.outfits.length;const t=l.outfits[u],{url:s,shaderNight:o}=M(t);e&&e!==t&&!d&&O(e,t),await c.showPlate(s),c.setNight(o),z()}async function C(i){v=i,a("moodBtn").textContent=v==="day"?"Night":"Day",a("moodBtn").classList.toggle("active",v==="night");const e=l.outfits[u],{url:t,shaderNight:s}=M(e);await c.showPlate(t),c.setNight(s)}async function b(i){d=i,document.body.classList.add("detail-open"),f++,i.closeup?c.texDetail=await c.loadTexture(i.closeup):c.texDetail=null,c.glideTo(i.focus,i.closeup?2.4:2.9,1e3),c.zoomInDetail(),a("dSlot").textContent=i.slot,a("dName").textContent=i.name,a("dNote").textContent=`From ${l.outfits[u].label}`,a("dSpecSlot").textContent=i.slot,a("dSpecPrice").textContent=i.price??"—",a("dSpecSource").textContent=i.priceNote,a("dLink").innerHTML=i.link?`<a href="${i.link}" target="_blank" rel="noopener">See the real product ↗</a>`:"",a("fitName").textContent=i.name,a("detail").classList.add("open"),P()}function L(){if(document.body.classList.remove("detail-open"),!d){a("detail").classList.remove("open");return}d=null,c.zoomOutDetail(),c.glideHome(850),a("fitName").textContent=l.outfits[u].label,a("detail").classList.remove("open"),P()}function z(){const i=a("outfitList");i.innerHTML="",l.outfits.forEach((t,s)=>{const o=document.createElement("button");o.className="opt"+(s===u?" active":""),o.textContent=t.label,o.onclick=()=>{h(s)},i.appendChild(o)}),d||(a("fitName").textContent=l.outfits[u].label),X();const e=a("itemList");e.innerHTML="";for(const t of l.outfits[u].items){const s=document.createElement("button");s.className="opt item",s.innerHTML=`${t.name.length>42?t.name.slice(0,42)+"…":t.name} ${t.price?`<span class="price">${t.price}</span>`:""}`,s.title=t.name,s.onclick=()=>void b(t),s.onmouseenter=()=>{d||(f++,c.glideTo(t.focus,1.55,750))},s.onmouseleave=()=>{if(!d){const o=++f;window.setTimeout(()=>{o===f&&!d&&c.glideHome(800)},60)}},e.appendChild(s)}}function X(){const i=a("thumbRow");i.innerHTML="";const e=l.outfits[u];for(const t of e.items){const s=document.createElement("button");s.className="thumb"+(d===t?" active":"");const o=t.closeup??e.plates.day;s.innerHTML=`<span class="im" style="background-image:url('${o}')"></span><span class="cap">${t.slot}</span>`,s.title=t.name,s.onclick=()=>void b(t),s.onmouseenter=()=>{d||(f++,c.glideTo(t.focus,1.55,750))},s.onmouseleave=()=>{if(!d){const n=++f;window.setTimeout(()=>{n===f&&!d&&c.glideHome(800)},60)}},i.appendChild(s)}}function P(){const i=a("thumbRow"),e=l.outfits[u];[...i.children].forEach((t,s)=>t.classList.toggle("active",d===e.items[s]))}function D(){a("bagCount").textContent=w.length?`(${w.length})`:"";const i=a("bagLines");i.innerHTML=w.length?w.map(e=>`<div class="line">${e.name}<span>${e.price??"—"}</span></div>`).join(""):'<div class="empty">Nothing in the bag yet. Open an item and add it.</div>'}a("moodBtn").onclick=()=>void C(v==="day"?"night":"day");a("randomBtn").onclick=()=>U();a("clearBtn").onclick=()=>{h(0)};a("bagBtn").onclick=()=>a("bag").classList.toggle("open");a("backBtn").onclick=()=>L();a("clearAll").onclick=()=>{L(),h(0)};function R(i){if(!d)return;const e=l.outfits[u].items,t=e.indexOf(d);b(e[((t+i)%e.length+e.length)%e.length])}a("prevItem").onclick=()=>R(-1);a("nextItem").onclick=()=>R(1);a("addBagBtn").onclick=()=>{d&&!w.includes(d)&&(w.push(d),D())};A.addEventListener("click",()=>{if(d)return;const i=l.outfits[u].items.find(e=>e.slot==="top")??l.outfits[u].items[0];i&&b(i)});function U(){let i=u;for(;i===u&&l.outfits.length>2;)i=1+Math.floor(Math.random()*(l.outfits.length-1));h(i)}function k(){const i=(e,t)=>{a(e).value=String(t)};i("sBrightness",m.itemBrightness),a("vBrightness").textContent=m.itemBrightness.toFixed(2),i("sContrast",m.itemContrast),a("vContrast").textContent=m.itemContrast.toFixed(2),i("sGrade",m.sceneGrade),a("vGrade").textContent=m.sceneGrade.toFixed(2),i("sGlint",m.glint),a("vGlint").textContent=m.glint.toFixed(2),i("sWordmark",m.wordmarkSize),a("vWordmark").textContent=m.wordmarkSize+"px",a("wordmarkText").style.fontSize=m.wordmarkSize+"px",c.settings=m}function T(i,e){a(i).addEventListener("input",t=>{m={...m,[e]:parseFloat(a(i).value)},localStorage.setItem("da-studio",JSON.stringify(m)),k()})}T("sBrightness","itemBrightness");T("sContrast","itemContrast");T("sGrade","sceneGrade");T("sGlint","glint");T("sWordmark","wordmarkSize");a("studioReset").onclick=()=>{m={...E},localStorage.setItem("da-studio",JSON.stringify(m)),k()};a("studioCopy").onclick=()=>{navigator.clipboard?.writeText(JSON.stringify(m,null,2))};window.addEventListener("keydown",i=>{if(!(i.repeat&&i.code!=="Space"))switch(i.key.toLowerCase()){case"d":C("day");break;case"n":C("night");break;case"r":U();break;case"g":a("studio").classList.toggle("open");break;case"escape":L(),a("bag").classList.remove("open");break;case"arrowright":h(u+1);break;case"arrowleft":h(u-1);break;case" ":i.preventDefault(),c.split=!0,a("splitLabels").classList.add("on");break}});window.addEventListener("keyup",i=>{i.key===" "&&(c.split=!1,a("splitLabels").classList.remove("on"))});async function H(){l=await(await fetch("assets/manifest.json")).json(),a("wordmarkText").textContent="DIGITAL ALCHEMY",p.get("mood")==="night"&&(v="night");const e=p.get("top");if(e){const o=l.outfits.findIndex(n=>n.id===e);o>=0&&(u=o)}p.get("studio")==="1"&&a("studio").classList.add("open"),(p.get("split")==="1"||p.get("stack")==="1")&&(c.split=!0,a("splitLabels").classList.add("on")),p.get("bag")==="1"&&a("bag").classList.add("open"),k(),await C(v),await h(u);for(const o of l.outfits){c.loadTexture(o.plates.day).catch(()=>{}),o.plates.night&&c.loadTexture(o.plates.night).catch(()=>{});for(const n of o.items)n.closeup&&c.loadTexture(n.closeup).catch(()=>{})}const t=p.get("detail");if(t)for(const o of l.outfits){const n=o.items.find(r=>r.key===t);if(n){l.outfits[u]!==o&&await h(l.outfits.indexOf(o)),await b(n);break}}D(),a("veil").classList.add("gone"),window.__ready=!0;const s=o=>{c.render(o),requestAnimationFrame(s)};requestAnimationFrame(s)}H();
