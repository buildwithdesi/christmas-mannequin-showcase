(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const o of document.querySelectorAll('link[rel="modulepreload"]'))a(o);new MutationObserver(o=>{for(const n of o)if(n.type==="childList")for(const r of n.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&a(r)}).observe(document,{childList:!0,subtree:!0});function t(o){const n={};return o.integrity&&(n.integrity=o.integrity),o.referrerPolicy&&(n.referrerPolicy=o.referrerPolicy),o.crossOrigin==="use-credentials"?n.credentials="include":o.crossOrigin==="anonymous"?n.credentials="omit":n.credentials="same-origin",n}function a(o){if(o.ep)return;o.ep=!0;const n=t(o);fetch(o.href,n)}})();const P=`#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`,D=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 oColor;
uniform sampler2D uTexA;      // current plate
uniform sampler2D uTexB;      // incoming plate (crossfade target)
uniform sampler2D uTexDetail; // close-up texture
uniform float uMix;           // plate crossfade 0..1
uniform float uDetailMix;     // scene -> close-up 0..1
uniform float uZoom;          // plate zoom amount 0..1 (when detail has no close-up)
uniform vec2  uZoomCenter;    // image-space focus point (uv, y down)
uniform float uNight;         // shader night grade 0..1
uniform float uSplit;         // surface split view 0..1
uniform float uBrightness;
uniform float uContrast;
uniform float uGrade;
uniform float uGlint;
uniform vec2  uMouse;         // uv space, y down
uniform float uCanvasAspect;
uniform float uImageAspect;

vec2 coverUv(vec2 uv){
  float ca = uCanvasAspect, ia = uImageAspect;
  vec2 s = vec2(1.0);
  if (ca > ia) { s = vec2(1.0, ia/ca); } else { s = vec2(ca/ia, 1.0); }
  return (uv - 0.5) * s + 0.5;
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
  vec2 tuv = vec2(coverUv(vUv).x, 1.0 - coverUv(vUv).y);
  // plate zoom (detail fallback: zoom into the plate itself); uZoomCenter is in image space (y down)
  vec2 zuv = uZoomCenter + (tuv - uZoomCenter) / (1.0 + uZoom*2.2);
  vec3 a = texture(uTexA, zuv).rgb;
  vec3 b = texture(uTexB, zuv).rgb;
  vec3 col = mix(a, b, uMix);
  // close-up crossfade
  vec3 det = texture(uTexDetail, tuv).rgb;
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
    if (band < 0.5)      col = raw;                                        // plate
    else if (band < 1.5) col = vec3(dot(raw, vec3(0.299,0.587,0.114))) * vec3(0.9,0.95,1.1); // shadow/luma
    else if (band < 2.5) col = grade((raw-0.5)*uContrast+0.5) * uBrightness; // grade
    // band 3 = final (already computed)
    col = mix(col, col, 1.0);
    float line = smoothstep(0.0,0.004,abs(fract(vUv.y*4.0)-0.0)) ;
    col *= 0.85 + 0.15*line;
  }
  oColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;class R{constructor(e){this.canvas=e;const t=e.getContext("webgl2",{antialias:!1,depth:!1,stencil:!1});if(!t)throw new Error("WebGL2 not available");this.gl=t,this.prog=this.buildProgram();const a=t.createVertexArray();t.bindVertexArray(a);const o=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,o),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0),e.addEventListener("mousemove",n=>{const r=e.getBoundingClientRect();this.mouse=[(n.clientX-r.left)/r.width,(n.clientY-r.top)/r.height]})}gl;prog;locs=new Map;textures=new Map;loading=new Map;texA=null;texB=null;texDetail=null;mixFactor=0;detailMix=0;zoom=0;zoomCenter=[.5,.4];night=0;split=!1;mouse=[.5,.5];settings={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:28,glint:.6};imageAspect=16/9;buildProgram(){const e=this.gl,t=(o,n)=>{const r=e.createShader(o);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(r)||"shader error");return r},a=e.createProgram();if(e.attachShader(a,t(e.VERTEX_SHADER,P)),e.attachShader(a,t(e.FRAGMENT_SHADER,D)),e.linkProgram(a),!e.getProgramParameter(a,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(a)||"link error");return a}loc(e){return this.locs.has(e)||this.locs.set(e,this.gl.getUniformLocation(this.prog,e)),this.locs.get(e)}loadTexture(e){if(this.textures.has(e))return Promise.resolve(this.textures.get(e));if(this.loading.has(e))return this.loading.get(e);const t=this.gl,a=new Promise((o,n)=>{const r=new Image;r.onload=()=>{const g=t.createTexture();t.bindTexture(t.TEXTURE_2D,g),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,r),t.generateMipmap(t.TEXTURE_2D),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR_MIPMAP_LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE);const w=t.getExtension("EXT_texture_filter_anisotropic");w&&t.texParameterf(t.TEXTURE_2D,w.TEXTURE_MAX_ANISOTROPY_EXT,4),this.textures.set(e,g),o(g)},r.onerror=()=>n(new Error("Failed to load "+e)),r.src=e});return this.loading.set(e,a),a}async showPlate(e){const t=await this.loadTexture(e);if(!this.texA){this.texA=t,this.texB=t,this.mixFactor=0;return}this.texB===t&&this.mixFactor,this.texA=this.currentPlateTexture(),this.texB=t,this.mixFactor=0,this.animateUniform("mix",240)}currentPlateTexture(){return this.mixFactor>=.5?this.texB:this.texA}anims=new Map;animateUniform(e,t,a=1){const o=e==="mix"?this.mixFactor:e==="detail"?this.detailMix:e==="zoom"?this.zoom:this.night;this.anims.set(e,{from:o,to:a,start:performance.now(),dur:t})}zoomInDetail(){this.animateUniform("detail",460),this.animateUniform("zoom",460)}zoomOutDetail(){this.animateUniform("detail",380,0),this.animateUniform("zoom",380,0)}setNight(e){this.animateUniform("night",400,e?1:0)}tickAnims(e){for(const[t,a]of this.anims){const o=Math.min(1,(e-a.start)/a.dur),n=1-Math.pow(1-o,3),r=a.from+(a.to-a.from)*n;t==="mix"?this.mixFactor=r:t==="detail"?this.detailMix=r:t==="zoom"?this.zoom=r:this.night=r,o>=1&&this.anims.delete(t)}}render(e){const t=this.gl,a=Math.min(2,window.devicePixelRatio||1),o=Math.floor(this.canvas.clientWidth*a),n=Math.floor(this.canvas.clientHeight*a);(this.canvas.width!==o||this.canvas.height!==n)&&(this.canvas.width=o,this.canvas.height=n),t.viewport(0,0,o,n),this.tickAnims(e),t.useProgram(this.prog);const r=(g,w,S)=>{t.activeTexture(t.TEXTURE0+g),t.bindTexture(t.TEXTURE_2D,w),t.uniform1i(this.loc(S),g)};r(0,this.texA,"uTexA"),r(1,this.texB,"uTexB"),r(2,this.texDetail??this.texA,"uTexDetail"),t.uniform1f(this.loc("uMix"),this.mixFactor),t.uniform1f(this.loc("uDetailMix"),this.detailMix),t.uniform1f(this.loc("uZoom"),this.texDetail?0:this.zoom),t.uniform2f(this.loc("uZoomCenter"),this.zoomCenter[0],this.zoomCenter[1]),t.uniform1f(this.loc("uNight"),this.night),t.uniform1f(this.loc("uSplit"),this.split?1:0),t.uniform1f(this.loc("uBrightness"),this.settings.itemBrightness),t.uniform1f(this.loc("uContrast"),this.settings.itemContrast),t.uniform1f(this.loc("uGrade"),this.settings.sceneGrade),t.uniform1f(this.loc("uGlint"),this.settings.glint),t.uniform2f(this.loc("uMouse"),this.mouse[0],this.mouse[1]),t.uniform1f(this.loc("uCanvasAspect"),o/n),t.uniform1f(this.loc("uImageAspect"),this.imageAspect),t.drawArrays(t.TRIANGLES,0,3)}}const s=i=>document.getElementById(i),f=new URLSearchParams(location.search),E={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:28,glint:.6};function U(){try{return{...E,...JSON.parse(localStorage.getItem("da-studio")||"{}")}}catch{return{...E}}}let l=U(),c,d=1,m="day",v=null;const p=[],b=s("gl"),u=new R(b);u.settings=l;b.addEventListener("webglcontextlost",i=>{i.preventDefault(),s("ctxlost").style.display="flex"});function L(i){return m==="night"?i.plates.night?{url:i.plates.night,shaderNight:!1}:{url:i.plates.day,shaderNight:!0}:{url:i.plates.day,shaderNight:!1}}async function h(i){d=(i%c.outfits.length+c.outfits.length)%c.outfits.length;const e=c.outfits[d],{url:t,shaderNight:a}=L(e);await u.showPlate("/"+t),u.setNight(a),_()}async function T(i){m=i,s("moodBtn").textContent=m==="day"?"Night":"Day",s("moodBtn").classList.toggle("active",m==="night");const e=c.outfits[d],{url:t,shaderNight:a}=L(e);await u.showPlate("/"+t),u.setNight(a)}async function A(i){v=i,u.zoomCenter=i.focus,i.closeup?u.texDetail=await u.loadTexture("/"+i.closeup):u.texDetail=null,u.zoomInDetail(),s("dSlot").textContent=i.slot,s("dName").textContent=i.name,s("dPrice").textContent=i.price??"",s("dNote").textContent=i.priceNote,s("dLink").innerHTML=i.link?`<a href="${i.link}" target="_blank" rel="noopener">See the real product ↗</a>`:"",s("detail").classList.add("open")}function C(){v=null,u.zoomOutDetail(),s("detail").classList.remove("open")}function _(){const i=s("outfitList");i.innerHTML="",c.outfits.forEach((t,a)=>{const o=document.createElement("button");o.className="opt"+(a===d?" active":""),o.textContent=t.label,o.onclick=()=>{h(a)},i.appendChild(o)});const e=s("itemList");e.innerHTML="";for(const t of c.outfits[d].items){const a=document.createElement("button");a.className="opt item",a.innerHTML=`${t.name.length>42?t.name.slice(0,42)+"…":t.name} ${t.price?`<span class="price">${t.price}</span>`:""}`,a.title=t.name,a.onclick=()=>void A(t),e.appendChild(a)}}function k(){s("bagCount").textContent=p.length?`(${p.length})`:"";const i=s("bagLines");i.innerHTML=p.length?p.map(e=>`<div class="line">${e.name}<span>${e.price??"—"}</span></div>`).join(""):'<div class="empty">Nothing in the bag yet. Open an item and add it.</div>'}s("moodBtn").onclick=()=>void T(m==="day"?"night":"day");s("randomBtn").onclick=()=>M();s("clearBtn").onclick=()=>{h(0)};s("bagBtn").onclick=()=>s("bag").classList.toggle("open");s("backBtn").onclick=()=>C();s("addBagBtn").onclick=()=>{v&&!p.includes(v)&&(p.push(v),k())};b.addEventListener("click",()=>{if(v)return;const i=c.outfits[d].items.find(e=>e.slot==="top")??c.outfits[d].items[0];i&&A(i)});function M(){let i=d;for(;i===d&&c.outfits.length>2;)i=1+Math.floor(Math.random()*(c.outfits.length-1));h(i)}function y(){const i=(e,t)=>{s(e).value=String(t)};i("sBrightness",l.itemBrightness),s("vBrightness").textContent=l.itemBrightness.toFixed(2),i("sContrast",l.itemContrast),s("vContrast").textContent=l.itemContrast.toFixed(2),i("sGrade",l.sceneGrade),s("vGrade").textContent=l.sceneGrade.toFixed(2),i("sGlint",l.glint),s("vGlint").textContent=l.glint.toFixed(2),i("sWordmark",l.wordmarkSize),s("vWordmark").textContent=l.wordmarkSize+"px",s("wordmarkText").style.fontSize=l.wordmarkSize+"px",u.settings=l}function x(i,e){s(i).addEventListener("input",t=>{l={...l,[e]:parseFloat(s(i).value)},localStorage.setItem("da-studio",JSON.stringify(l)),y()})}x("sBrightness","itemBrightness");x("sContrast","itemContrast");x("sGrade","sceneGrade");x("sGlint","glint");x("sWordmark","wordmarkSize");s("studioReset").onclick=()=>{l={...E},localStorage.setItem("da-studio",JSON.stringify(l)),y()};s("studioCopy").onclick=()=>{navigator.clipboard?.writeText(JSON.stringify(l,null,2))};window.addEventListener("keydown",i=>{if(!(i.repeat&&i.code!=="Space"))switch(i.key.toLowerCase()){case"d":T("day");break;case"n":T("night");break;case"r":M();break;case"g":s("studio").classList.toggle("open");break;case"escape":C(),s("bag").classList.remove("open");break;case"arrowright":h(d+1);break;case"arrowleft":h(d-1);break;case" ":i.preventDefault(),u.split=!0,s("splitLabels").classList.add("on");break}});window.addEventListener("keyup",i=>{i.key===" "&&(u.split=!1,s("splitLabels").classList.remove("on"))});async function B(){c=await(await fetch("/assets/manifest.json")).json(),s("wordmarkText").textContent="DIGITAL ALCHEMY",f.get("mood")==="night"&&(m="night");const e=f.get("top");if(e){const o=c.outfits.findIndex(n=>n.id===e);o>=0&&(d=o)}f.get("studio")==="1"&&s("studio").classList.add("open"),(f.get("split")==="1"||f.get("stack")==="1")&&(u.split=!0,s("splitLabels").classList.add("on")),f.get("bag")==="1"&&s("bag").classList.add("open"),y(),await T(m),await h(d);for(const o of c.outfits)o.plates.night&&u.loadTexture("/"+o.plates.night).catch(()=>{});const t=f.get("detail");if(t)for(const o of c.outfits){const n=o.items.find(r=>r.key===t);if(n){c.outfits[d]!==o&&await h(c.outfits.indexOf(o)),await A(n);break}}k(),s("veil").classList.add("gone"),window.__ready=!0;const a=o=>{u.render(o),requestAnimationFrame(a)};requestAnimationFrame(a)}B();
