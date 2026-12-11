(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const s of document.querySelectorAll('link[rel="modulepreload"]'))o(s);new MutationObserver(s=>{for(const n of s)if(n.type==="childList")for(const r of n.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&o(r)}).observe(document,{childList:!0,subtree:!0});function t(s){const n={};return s.integrity&&(n.integrity=s.integrity),s.referrerPolicy&&(n.referrerPolicy=s.referrerPolicy),s.crossOrigin==="use-credentials"?n.credentials="include":s.crossOrigin==="anonymous"?n.credentials="omit":n.credentials="same-origin",n}function o(s){if(s.ep)return;s.ep=!0;const n=t(s);fetch(s.href,n)}})();const Y=`#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`,q=`#version 300 es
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
uniform float uBand;          // 1 = full-height cover; <1 = portrait band mode
uniform vec4  uBandWin;       // band mode: (top offset, height, window center Y, window span Y) — screen/image fractions

// Contain fit (used for detail close-ups only): the whole macro is in frame.
vec2 containUv(vec2 uv){
  float ca = uCanvasAspect, ia = uImageAspect;
  vec2 s = (ca > ia) ? vec2(ia/ca, 1.0) : vec2(1.0, ca/ia);
  return (uv - 0.5*(1.0 - s)) / s;
}
// Cover fit (the scene): the plate fills the screen edge to edge, like a
// room you walked into — no box, no bars. The plates are composed wide
// (mannequin ~middle 60-80% of frame height), so the cover crop on wide
// screens still keeps head and shoes in frame. On portrait phones the
// scene fills a top band (uBand < 1) so the full body clears the bottom
// selector sheet; below the band the backdrop fill paints.
// NOTE: vUv.y runs bottom->top here; the returned space is flipped again
// at sample time in samplePlate.
vec2 coverUv(vec2 uv){
  float ia = uImageAspect;
  if (uBand < 0.999) {
    // Portrait band: the scene fills a rect starting below the top chrome
    // (uBandWin.x = top offset, .y = height, both screen fractions, y
    // down). Vertically it shows a window of the plate (center .z, span
    // .w, in y-up image space) trimmed of the emptiest ceiling/floor, so
    // head and shoes both land in the clear space above the bottom sheet.
    float byDown = (1.0 - uv.y - uBandWin.x) / uBandWin.y; // 0 top, 1 bottom of band
    if (byDown < 0.0 || byDown > 1.0) return vec2(0.5, -0.05); // outside band -> backdrop fill
    float ba = uCanvasAspect / uBandWin.y;   // band rect aspect
    float sx = ba > ia ? 1.0 : ba / ia;
    return vec2(0.5 + (uv.x - 0.5) * sx, uBandWin.z + (0.5 - byDown) * uBandWin.w);
  }
  float ca = uCanvasAspect;
  vec2 s = (ca > ia) ? vec2(1.0, ia/ca) : vec2(ca/ia, 1.0);
  // Rest-frame lift: shift the cover window a touch down-plate (content
  // up) so the mannequin's soles end clear of the bottom edge instead of
  // sitting on it. Capped so the window never leaves the plate — no
  // backdrop strip, no anamorphic squash. glideTo's camera solve and
  // main.ts canvasToImage mirror this exact center offset.
  float lift = min(0.030, max(0.0, 0.5 - 0.5 * s.y));
  return vec2(0.5 + (uv.x - 0.5) * s.x, 0.5 - lift + (uv.y - 0.5) * s.y);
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
  vec2 base = coverUv(vUv);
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
}`;class M{constructor(e){this.canvas=e;const t=e.getContext("webgl2",{antialias:!1,depth:!1,stencil:!1});if(!t)throw new Error("WebGL2 not available");this.gl=t,this.prog=this.buildProgram();const o=t.createVertexArray();t.bindVertexArray(o);const s=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,s),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0),e.addEventListener("mousemove",n=>{const r=e.getBoundingClientRect();this.mouse=[(n.clientX-r.left)/r.width,(n.clientY-r.top)/r.height]})}gl;prog;locs=new Map;textures=new Map;loading=new Map;texA=null;texB=null;texDetail=null;mixFactor=0;detailMix=0;camCenter=[.5,.5];camZoom=1;night=0;split=!1;mouse=[.5,.5];settings={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:28,glint:.6};imageAspect=16/9;buildProgram(){const e=this.gl,t=(s,n)=>{const r=e.createShader(s);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(r)||"shader error");return r},o=e.createProgram();if(e.attachShader(o,t(e.VERTEX_SHADER,Y)),e.attachShader(o,t(e.FRAGMENT_SHADER,q)),e.linkProgram(o),!e.getProgramParameter(o,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(o)||"link error");return o}loc(e){return this.locs.has(e)||this.locs.set(e,this.gl.getUniformLocation(this.prog,e)),this.locs.get(e)}loadTexture(e){if(this.textures.has(e))return Promise.resolve(this.textures.get(e));if(this.loading.has(e))return this.loading.get(e);const t=this.gl,o=new Promise((s,n)=>{const r=new Image;r.onload=()=>{const h=t.createTexture();t.bindTexture(t.TEXTURE_2D,h),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,r),t.generateMipmap(t.TEXTURE_2D),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR_MIPMAP_LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE);const f=t.getExtension("EXT_texture_filter_anisotropic");f&&t.texParameterf(t.TEXTURE_2D,f.TEXTURE_MAX_ANISOTROPY_EXT,4),this.textures.set(e,h),s(h)},r.onerror=()=>n(new Error("Failed to load "+e)),r.src=e});return this.loading.set(e,o),o}async showPlate(e){const t=await this.loadTexture(e);if(!this.texA){this.texA=t,this.texB=t,this.mixFactor=0;return}this.texB===t&&this.mixFactor,this.texA=this.currentPlateTexture(),this.texB=t,this.mixFactor=0,this.animateUniform("mix",700)}currentPlateTexture(){return this.mixFactor>=.5?this.texB:this.texA}anims=new Map;animateUniform(e,t,o=1){const s=e==="mix"?this.mixFactor:e==="detail"?this.detailMix:this.night;this.anims.set(e,{from:s,to:o,start:performance.now(),dur:t})}zoomInDetail(){this.animateUniform("detail",700)}zoomOutDetail(){this.animateUniform("detail",550,0)}setNight(e){this.animateUniform("night",500,e?1:0)}camAnim=null;glideTo(e,t,o=800){const s=this.canvas.clientWidth||1,n=this.canvas.clientHeight||1,r=s/n,h=this.imageAspect,f=r<.8,p=r/(f?.49:1),v=p>h?[1,h/p]:[p/h,f?.82:1],P=f?0:Math.min(.03,Math.max(0,.5-v[1]/2)),k=(z,W,I)=>{if(t<=1.01)return I;const U=W/t;return(Math.min(1-U/2,Math.max(U/2,z))-I/t)/(1-1/t)};this.camAnim={fx:this.camCenter[0],fy:this.camCenter[1],fz:this.camZoom,tx:k(e[0],v[0],.5),ty:k(e[1],v[1],f?.48:.5-P),tz:t,start:performance.now(),dur:o}}glideHome(e=850){this.glideTo([.5,.5],1,e)}get cameraMoving(){return this.camAnim!==null}static easeInOutCubic(e){return e<.5?4*e*e*e:1-Math.pow(-2*e+2,3)/2}tickAnims(e){for(const[t,o]of this.anims){const s=Math.min(1,(e-o.start)/o.dur),n=t==="mix"?M.easeInOutCubic(s):1-Math.pow(1-s,3),r=o.from+(o.to-o.from)*n;t==="mix"?this.mixFactor=r:t==="detail"?this.detailMix=r:this.night=r,s>=1&&this.anims.delete(t)}if(this.camAnim){const t=this.camAnim,o=Math.min(1,(e-t.start)/t.dur),s=M.easeInOutCubic(o);this.camCenter=[t.fx+(t.tx-t.fx)*s,t.fy+(t.ty-t.fy)*s],this.camZoom=t.fz+(t.tz-t.fz)*s,o>=1&&(this.camAnim=null)}}render(e){const t=this.gl,o=Math.min(2,window.devicePixelRatio||1),s=Math.floor(this.canvas.clientWidth*o),n=Math.floor(this.canvas.clientHeight*o);(this.canvas.width!==s||this.canvas.height!==n)&&(this.canvas.width=s,this.canvas.height=n),t.viewport(0,0,s,n),this.tickAnims(e),t.useProgram(this.prog);const r=(v,P,k)=>{t.activeTexture(t.TEXTURE0+v),t.bindTexture(t.TEXTURE_2D,P),t.uniform1i(this.loc(k),v)};r(0,this.texA,"uTexA"),r(1,this.texB,"uTexB"),r(2,this.texDetail??this.texA,"uTexDetail"),t.uniform1f(this.loc("uMix"),this.mixFactor),t.uniform1f(this.loc("uDetailMix"),this.detailMix),t.uniform2f(this.loc("uCamCenter"),this.camCenter[0],this.camCenter[1]),t.uniform1f(this.loc("uCamZoom"),this.camZoom),t.uniform1f(this.loc("uNight"),this.night),t.uniform1f(this.loc("uSplit"),this.split?1:0),t.uniform1f(this.loc("uBrightness"),this.settings.itemBrightness),t.uniform1f(this.loc("uContrast"),this.settings.itemContrast),t.uniform1f(this.loc("uGrade"),this.settings.sceneGrade),t.uniform1f(this.loc("uGlint"),this.settings.glint),t.uniform2f(this.loc("uMouse"),this.mouse[0],this.mouse[1]),t.uniform1f(this.loc("uCanvasAspect"),s/n),t.uniform1f(this.loc("uImageAspect"),this.imageAspect);const h=this.canvas.clientWidth,f=this.canvas.clientHeight,p=f>0&&h/f<.8;t.uniform1f(this.loc("uBand"),p?.5:1),t.uniform4f(this.loc("uBandWin"),.14,.49,.48,.82),t.drawArrays(t.TRIANGLES,0,3)}}const a=i=>document.getElementById(i),x=new URLSearchParams(location.search),S={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:20,glint:.6};function $(){try{return{...S,...JSON.parse(localStorage.getItem("da-studio")||"{}")}}catch{return{...S}}}let m=$(),l,d=1,b="day",u=null;const T=[],y=a("gl"),c=new M(y);c.settings=m;y.addEventListener("webglcontextlost",i=>{i.preventDefault(),a("ctxlost").style.display="flex"});function N(i){return b==="night"?i.plates.night?{url:i.plates.night,shaderNight:!1}:{url:i.plates.day,shaderNight:!0}:{url:i.plates.day,shaderNight:!1}}const C=i=>[i[0],1-i[1]];let g=0;function Z(i,e){if(!i)return e.items.find(t=>t.slot==="top")?.focus??[.5,.4];for(const t of["top","jewelry","shoes","pants"]){const o=i.items.find(n=>n.slot===t),s=e.items.find(n=>n.slot===t);if(s&&(!o||o.key!==s.key))return s.focus}return e.items.find(t=>t.slot==="top")?.focus??[.5,.4]}function V(i,e){const t=++g;c.glideTo(C(Z(i,e)),2,800),window.setTimeout(()=>{t===g&&!u&&c.glideHome(850)},1150)}async function w(i){const e=l?l.outfits[d]:void 0;d=(i%l.outfits.length+l.outfits.length)%l.outfits.length;const t=l.outfits[d],{url:o,shaderNight:s}=N(t);e&&e!==t&&!u&&V(e,t),await c.showPlate(o),c.setNight(s),j()}async function B(i){b=i,a("moodBtn").textContent=b==="day"?"Night":"Day",a("moodBtn").classList.toggle("active",b==="night");const e=l.outfits[d],{url:t,shaderNight:o}=N(e);await c.showPlate(t),c.setNight(o)}async function E(i){u=i,document.body.classList.add("detail-open"),g++,i.closeup?c.texDetail=await c.loadTexture(i.closeup):c.texDetail=null,c.glideTo(C(i.focus),i.closeup?2.4:2.9,1e3),c.zoomInDetail(),a("dSlot").textContent=i.slot,a("dName").textContent=i.name,a("dNote").textContent=`From ${l.outfits[d].label}`,a("dSpecSlot").textContent=i.slot,a("dSpecPrice").textContent=i.price??"—",a("dSpecSource").textContent=i.priceNote,a("dLink").innerHTML=i.link?`<a href="${i.link}" target="_blank" rel="noopener">See the real product ↗</a>`:"",a("fitName").textContent=i.name,a("detail").classList.add("open"),_()}function D(){if(document.body.classList.remove("detail-open"),!u){a("detail").classList.remove("open");return}u=null,c.zoomOutDetail(),c.glideHome(850),a("fitName").textContent=l.outfits[d].label,a("detail").classList.remove("open"),_()}function j(){const i=a("outfitList");i.innerHTML="",l.outfits.forEach((t,o)=>{const s=document.createElement("button");s.className="opt"+(o===d?" active":""),s.textContent=t.label,s.onclick=()=>{w(o)},i.appendChild(s)}),u||(a("fitName").textContent=l.outfits[d].label),J();const e=a("itemList");e.innerHTML="";for(const t of l.outfits[d].items){const o=document.createElement("button");o.className="opt item",o.innerHTML=`${t.name.length>42?t.name.slice(0,42)+"…":t.name} ${t.price?`<span class="price">${t.price}</span>`:""}`,o.title=t.name,o.onclick=()=>void E(t),o.onmouseenter=()=>{u||(g++,c.glideTo(C(t.focus),2,800))},o.onmouseleave=()=>{if(!u){const s=++g;window.setTimeout(()=>{s===g&&!u&&c.glideHome(800)},60)}},e.appendChild(o)}}function J(){const i=a("thumbRow");i.innerHTML="";const e=l.outfits[d];for(const t of e.items){const o=document.createElement("button");o.className="thumb"+(u===t?" active":"");const s=t.closeup??e.plates.day;o.innerHTML=`<span class="im" style="background-image:url('${s}')"></span><span class="cap">${t.slot}</span>`,o.title=t.name,o.onclick=()=>void E(t),o.onmouseenter=()=>{u||(g++,c.glideTo(C(t.focus),2,800))},o.onmouseleave=()=>{if(!u){const n=++g;window.setTimeout(()=>{n===g&&!u&&c.glideHome(800)},60)}},i.appendChild(o)}}function _(){const i=a("thumbRow"),e=l.outfits[d];[...i.children].forEach((t,o)=>t.classList.toggle("active",u===e.items[o]))}function G(){a("bagCount").textContent=T.length?`(${T.length})`:"";const i=a("bagLines");i.innerHTML=T.length?T.map(e=>`<div class="line">${e.name}<span>${e.price??"—"}</span></div>`).join(""):'<div class="empty">Nothing in the bag yet. Open an item and add it.</div>'}a("moodBtn").onclick=()=>void B(b==="day"?"night":"day");a("randomBtn").onclick=()=>X();a("clearBtn").onclick=()=>{w(0)};a("bagBtn").onclick=()=>a("bag").classList.toggle("open");a("backBtn").onclick=()=>D();a("clearAll").onclick=()=>{D(),w(0)};function F(i){if(!u)return;const e=l.outfits[d].items,t=e.indexOf(u);E(e[((t+i)%e.length+e.length)%e.length])}a("prevItem").onclick=()=>F(-1);a("nextItem").onclick=()=>F(1);a("addBagBtn").onclick=()=>{u&&!T.includes(u)&&(T.push(u),G())};function O(i){const e=y.getBoundingClientRect(),t=(i.clientX-e.left)/e.width,o=(i.clientY-e.top)/e.height,s=e.width/e.height,n=c.imageAspect;let r;if(s<.8){const f=(o-.14)/.49;if(f<0||f>1)return null;const p=s/.49,v=p>n?1:p/n;r=[.5+(t-.5)*v,.48+(.5-f)*.82]}else{const f=s>n?1:s/n,p=s>n?n/s:1,v=Math.min(.03,Math.max(0,.5-p/2));r=[.5+(t-.5)*f,.5-v-(o-.5)*p]}const h=[c.camCenter[0]+(r[0]-c.camCenter[0])/c.camZoom,c.camCenter[1]+(r[1]-c.camCenter[1])/c.camZoom];return[h[0],1-h[1]]}function H(i,e){if(!i)return null;let t=null,o=e;for(const s of l.outfits[d].items){const n=Math.hypot(s.focus[0]-i[0],s.focus[1]-i[1]);n<o&&(o=n,t=s)}return t}let L=null;y.addEventListener("mousemove",i=>{if(u||!l)return;const e=H(O(i),.2),t=e?e.key:null;if(t!==L)if(L=t,e)g++,c.glideTo(C(e.focus),2,800);else{const o=++g;window.setTimeout(()=>{o===g&&!u&&L===null&&c.glideHome(800)},60)}});y.addEventListener("mouseleave",()=>{if(L=null,u)return;const i=++g;window.setTimeout(()=>{i===g&&!u&&c.glideHome(800)},60)});y.addEventListener("click",i=>{if(u)return;const e=H(O(i),.24),t=l.outfits[d].items.find(s=>s.slot==="top")??l.outfits[d].items[0],o=e??t;o&&E(o)});function X(){let i=d;for(;i===d&&l.outfits.length>2;)i=1+Math.floor(Math.random()*(l.outfits.length-1));w(i)}function R(){const i=(e,t)=>{a(e).value=String(t)};i("sBrightness",m.itemBrightness),a("vBrightness").textContent=m.itemBrightness.toFixed(2),i("sContrast",m.itemContrast),a("vContrast").textContent=m.itemContrast.toFixed(2),i("sGrade",m.sceneGrade),a("vGrade").textContent=m.sceneGrade.toFixed(2),i("sGlint",m.glint),a("vGlint").textContent=m.glint.toFixed(2),i("sWordmark",m.wordmarkSize),a("vWordmark").textContent=m.wordmarkSize+"px",a("wordmarkText").style.fontSize=m.wordmarkSize+"px",c.settings=m}function A(i,e){a(i).addEventListener("input",t=>{m={...m,[e]:parseFloat(a(i).value)},localStorage.setItem("da-studio",JSON.stringify(m)),R()})}A("sBrightness","itemBrightness");A("sContrast","itemContrast");A("sGrade","sceneGrade");A("sGlint","glint");A("sWordmark","wordmarkSize");a("studioReset").onclick=()=>{m={...S},localStorage.setItem("da-studio",JSON.stringify(m)),R()};a("studioCopy").onclick=()=>{navigator.clipboard?.writeText(JSON.stringify(m,null,2))};window.addEventListener("keydown",i=>{if(!(i.repeat&&i.code!=="Space"))switch(i.key.toLowerCase()){case"d":B("day");break;case"n":B("night");break;case"r":X();break;case"g":a("studio").classList.toggle("open");break;case"escape":D(),a("bag").classList.remove("open");break;case"arrowright":w(d+1);break;case"arrowleft":w(d-1);break;case" ":i.preventDefault(),c.split=!0,a("splitLabels").classList.add("on");break}});window.addEventListener("keyup",i=>{i.key===" "&&(c.split=!1,a("splitLabels").classList.remove("on"))});async function K(){l=await(await fetch("assets/manifest.json")).json(),a("wordmarkText").textContent="DIGITAL ALCHEMY",x.get("mood")==="night"&&(b="night");const e=x.get("top");if(e){const n=l.outfits.findIndex(r=>r.id===e);n>=0&&(d=n)}x.get("studio")==="1"&&a("studio").classList.add("open"),(x.get("split")==="1"||x.get("stack")==="1")&&(c.split=!0,a("splitLabels").classList.add("on")),x.get("bag")==="1"&&a("bag").classList.add("open"),R(),await B(b),await w(d);for(const n of l.outfits){c.loadTexture(n.plates.day).catch(()=>{}),n.plates.night&&c.loadTexture(n.plates.night).catch(()=>{});for(const r of n.items)r.closeup&&c.loadTexture(r.closeup).catch(()=>{})}const t=x.get("detail");if(t)for(const n of l.outfits){const r=n.items.find(h=>h.key===t);if(r){l.outfits[d]!==n&&await w(l.outfits.indexOf(n)),await E(r);break}}const o=x.get("focus");if(o&&!t){const n=l.outfits[d].items.find(r=>r.slot===o);n&&c.glideTo(C(n.focus),2,800)}G(),a("veil").classList.add("gone"),window.__ready=!0;const s=n=>{c.render(n),requestAnimationFrame(s)};requestAnimationFrame(s)}K();
