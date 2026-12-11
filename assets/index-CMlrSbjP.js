(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const n of document.querySelectorAll('link[rel="modulepreload"]'))o(n);new MutationObserver(n=>{for(const c of n)if(c.type==="childList")for(const s of c.addedNodes)s.tagName==="LINK"&&s.rel==="modulepreload"&&o(s)}).observe(document,{childList:!0,subtree:!0});function t(n){const c={};return n.integrity&&(c.integrity=n.integrity),n.referrerPolicy&&(c.referrerPolicy=n.referrerPolicy),n.crossOrigin==="use-credentials"?c.credentials="include":n.crossOrigin==="anonymous"?c.credentials="omit":c.credentials="same-origin",c}function o(n){if(n.ep)return;n.ep=!0;const c=t(n);fetch(n.href,c)}})();const rt=`#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`,ct=`#version 300 es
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
uniform float uCamRot;        // camera roll during swing transitions (radians, 0 at rest)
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
  // camera: glide/zoom around the focus point in image space, with a
  // slight roll while a swing transition is mid-flight (uCamRot is 0 at
  // rest and at every landing, so focus framing is never disturbed)
  vec2 cd = base - uCamCenter;
  float cr = cos(uCamRot), sr = sin(uCamRot);
  cd = mat2(cr, -sr, sr, cr) * cd;
  vec2 iuv = uCamCenter + cd / uCamZoom;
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
}`;class F{constructor(e){this.canvas=e;const t=e.getContext("webgl2",{antialias:!1,depth:!1,stencil:!1});if(!t)throw new Error("WebGL2 not available");this.gl=t,this.prog=this.buildProgram();const o=t.createVertexArray();t.bindVertexArray(o);const n=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,n),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0),e.addEventListener("mousemove",c=>{const s=e.getBoundingClientRect();this.mouse=[(c.clientX-s.left)/s.width,(c.clientY-s.top)/s.height]})}gl;prog;locs=new Map;textures=new Map;loading=new Map;texA=null;texB=null;texDetail=null;mixFactor=0;detailMix=0;camCenter=[.5,.5];camZoom=1;camRot=0;night=0;split=!1;bandWin=[.14,.49,.48,.82];mouse=[.5,.5];settings={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:28,glint:.6};imageAspect=16/9;buildProgram(){const e=this.gl,t=(n,c)=>{const s=e.createShader(n);if(e.shaderSource(s,c),e.compileShader(s),!e.getShaderParameter(s,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(s)||"shader error");return s},o=e.createProgram();if(e.attachShader(o,t(e.VERTEX_SHADER,rt)),e.attachShader(o,t(e.FRAGMENT_SHADER,ct)),e.linkProgram(o),!e.getProgramParameter(o,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(o)||"link error");return o}loc(e){return this.locs.has(e)||this.locs.set(e,this.gl.getUniformLocation(this.prog,e)),this.locs.get(e)}loadTexture(e){if(this.textures.has(e))return Promise.resolve(this.textures.get(e));if(this.loading.has(e))return this.loading.get(e);const t=this.gl,o=new Promise((n,c)=>{const s=new Image;s.onload=()=>{const u=t.createTexture();t.bindTexture(t.TEXTURE_2D,u),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,s),t.generateMipmap(t.TEXTURE_2D),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR_MIPMAP_LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE);const g=t.getExtension("EXT_texture_filter_anisotropic");g&&t.texParameterf(t.TEXTURE_2D,g.TEXTURE_MAX_ANISOTROPY_EXT,4),this.textures.set(e,u),n(u)},s.onerror=()=>c(new Error("Failed to load "+e)),s.src=e});return this.loading.set(e,o),o}async showPlate(e){const t=await this.loadTexture(e);if(!this.texA){this.texA=t,this.texB=t,this.mixFactor=0;return}this.texB===t&&this.mixFactor,this.texA=this.currentPlateTexture(),this.texB=t,this.mixFactor=0,this.animateUniform("mix",700)}currentPlateTexture(){return this.mixFactor>=.5?this.texB:this.texA}anims=new Map;animateUniform(e,t,o=1){const n=e==="mix"?this.mixFactor:e==="detail"?this.detailMix:this.night;this.anims.set(e,{from:n,to:o,start:performance.now(),dur:t})}zoomInDetail(){this.animateUniform("detail",700)}zoomOutDetail(){this.animateUniform("detail",550,0)}setNight(e){this.animateUniform("night",500,e?1:0)}camAnim=null;glideTo(e,t,o=800,n={}){const c=this.canvas.clientWidth||1,s=this.canvas.clientHeight||1,u=c/s,g=this.imageAspect,w=u<.8,y=u/(w?this.bandWin[1]:1),k=y>g?[1,g/y]:[y/g,w?this.bandWin[3]:1],M=w?0:Math.min(.03,Math.max(0,.5-k[1]/2)),N=(st,at,j)=>{if(t<=1.01)return j;const J=at/t;return(Math.min(1-J/2,Math.max(J/2,st))-j/t)/(1-1/t)},G=N(e[0],k[0],.5),K=N(e[1],k[1],w?this.bandWin[2]:.5-M),ot=Math.hypot(G-this.camCenter[0],K-this.camCenter[1]),nt=n.arc??Math.min(.055,Math.max(.008,ot*.22));this.camAnim={fx:this.camCenter[0],fy:this.camCenter[1],fz:this.camZoom,tx:G,ty:K,tz:t,start:performance.now(),dur:o,arc:nt,rot:n.rot??0}}swingTo(e,t,o=950){this.glideTo(e,t,o,{arc:.13,rot:.052})}glideHome(e=850){this.glideTo([.5,.5],1,e)}get cameraMoving(){return this.camAnim!==null}static easeInOutCubic(e){return e<.5?4*e*e*e:1-Math.pow(-2*e+2,3)/2}tickAnims(e){for(const[t,o]of this.anims){const n=Math.min(1,(e-o.start)/o.dur),c=t==="mix"?F.easeInOutCubic(n):1-Math.pow(1-n,3),s=o.from+(o.to-o.from)*c;t==="mix"?this.mixFactor=s:t==="detail"?this.detailMix=s:this.night=s,n>=1&&this.anims.delete(t)}if(this.camAnim){const t=this.camAnim,o=Math.min(1,(e-t.start)/t.dur),n=F.easeInOutCubic(o),c=Math.sin(Math.PI*o),s=t.tx-t.fx,u=t.ty-t.fy,g=Math.hypot(s,u)||1,w=t.arc*c;this.camCenter=[t.fx+s*n+-u/g*w,t.fy+u*n+s/g*w],this.camZoom=t.fz+(t.tz-t.fz)*n,this.camRot=t.rot*c,o>=1&&(this.camAnim=null,this.camRot=0)}}render(e){const t=this.gl,o=Math.min(2,window.devicePixelRatio||1),n=Math.floor(this.canvas.clientWidth*o),c=Math.floor(this.canvas.clientHeight*o);(this.canvas.width!==n||this.canvas.height!==c)&&(this.canvas.width=n,this.canvas.height=c),t.viewport(0,0,n,c),this.tickAnims(e),t.useProgram(this.prog);const s=(y,k,M)=>{t.activeTexture(t.TEXTURE0+y),t.bindTexture(t.TEXTURE_2D,k),t.uniform1i(this.loc(M),y)};s(0,this.texA,"uTexA"),s(1,this.texB,"uTexB"),s(2,this.texDetail??this.texA,"uTexDetail"),t.uniform1f(this.loc("uMix"),this.mixFactor),t.uniform1f(this.loc("uDetailMix"),this.detailMix),t.uniform2f(this.loc("uCamCenter"),this.camCenter[0],this.camCenter[1]),t.uniform1f(this.loc("uCamZoom"),this.camZoom),t.uniform1f(this.loc("uCamRot"),this.camRot),t.uniform1f(this.loc("uNight"),this.night),t.uniform1f(this.loc("uSplit"),this.split?1:0),t.uniform1f(this.loc("uBrightness"),this.settings.itemBrightness),t.uniform1f(this.loc("uContrast"),this.settings.itemContrast),t.uniform1f(this.loc("uGrade"),this.settings.sceneGrade),t.uniform1f(this.loc("uGlint"),this.settings.glint),t.uniform2f(this.loc("uMouse"),this.mouse[0],this.mouse[1]),t.uniform1f(this.loc("uCanvasAspect"),n/c),t.uniform1f(this.loc("uImageAspect"),this.imageAspect);const u=this.canvas.clientWidth,g=this.canvas.clientHeight,w=g>0&&u/g<.8;t.uniform1f(this.loc("uBand"),w?.5:1),t.uniform4f(this.loc("uBandWin"),this.bandWin[0],this.bandWin[1],this.bandWin[2],this.bandWin[3]),t.drawArrays(t.TRIANGLES,0,3)}}const a=i=>document.getElementById(i),C=new URLSearchParams(location.search),X={itemBrightness:1,itemContrast:1,sceneGrade:.5,wordmarkSize:20,glint:.6};function lt(){try{return{...X,...JSON.parse(localStorage.getItem("da-studio")||"{}")}}catch{return{...X}}}let p=lt(),l,h=1,S="day",d=null;const P=[];let f=!1,b=0,x=null;const T=[.55,.38],L=()=>l.headFocus??[.53,.21],B=a("gl"),r=new F(B);r.settings=p;B.addEventListener("webglcontextlost",i=>{i.preventDefault(),a("ctxlost").style.display="flex"});function q(i){return S==="night"?i.plates.night?{url:i.plates.night,shaderNight:!1}:{url:i.plates.day,shaderNight:!0}:{url:i.plates.day,shaderNight:!1}}const v=i=>[i[0],1-i[1]];let m=0;function dt(i,e){if(!i)return e.items.find(t=>t.slot==="top")?.focus??[.5,.4];for(const t of["top","jewelry","shoes","pants"]){const o=i.items.find(c=>c.slot===t),n=e.items.find(c=>c.slot===t);if(n&&(!o||o.key!==n.key))return n.focus}return e.items.find(t=>t.slot==="top")?.focus??[.5,.4]}function ut(i,e){const t=++m;r.glideTo(v(dt(i,e)),2,800),window.setTimeout(()=>{t===m&&!d&&r.glideHome(850)},1150)}async function A(i){if(f)return;const e=l?l.outfits[h]:void 0;h=(i%l.outfits.length+l.outfits.length)%l.outfits.length;const t=l.outfits[h],{url:o,shaderNight:n}=q(t);e&&e!==t&&!d&&ut(e,t),await r.showPlate(o),r.setNight(n),mt()}async function O(i){if(f)return;S=i,a("moodBtn").textContent=S==="day"?"Night":"Day",a("moodBtn").classList.toggle("active",S==="night");const e=l.outfits[h],{url:t,shaderNight:o}=q(e);await r.showPlate(t),r.setNight(o)}async function I(i){d=i,x=null,document.body.classList.remove("durag-detail"),document.body.classList.add("detail-open"),m++,i.closeup?r.texDetail=await r.loadTexture(i.closeup):r.texDetail=null,r.glideTo(v(i.focus),i.closeup?2.4:2.9,1e3),r.zoomInDetail(),a("dSlot").textContent=i.slot,a("dName").textContent=i.name,a("dNote").textContent=`From ${l.outfits[h].label}`,a("dSpecSlot").textContent=i.slot,a("dSpecPrice").textContent=i.price??"—",a("dSpecSource").textContent=i.priceNote,a("dLink").innerHTML=i.link?`<a href="${i.link}" target="_blank" rel="noopener">See the real product ↗</a>`:"",a("fitName").textContent=i.name,a("detail").classList.add("open"),H()}function U(){if(document.body.classList.remove("detail-open","durag-detail"),!d&&!x){a("detail").classList.remove("open");return}d=null,x=null,r.zoomOutDetail(),f?(r.glideTo(v(T),1.12,850),a("fitName").textContent=`Durag Studio — ${l.durags[b].name}`):(r.glideHome(850),a("fitName").textContent=l.outfits[h].label),a("detail").classList.remove("open"),H(),Z()}function Y(i=b){d&&U();const e=++m;f=!0,b=(i%l.durags.length+l.durags.length)%l.durags.length,r.bandWin=[.14,.62,.5,.92],document.body.classList.add("studio-open");const t=l.durags[b];a("fitName").textContent=`Durag Studio — ${t.name}`,Q(),r.glideTo(v(L()),2.1,550),window.setTimeout(()=>{e===m&&f&&r.showPlate(t.plate)},300),window.setTimeout(()=>{e===m&&f&&r.swingTo(v(T),1.12,950)},430),H()}function E(){(x||d)&&U();const i=++m;f=!1,r.bandWin=[.14,.49,.48,.82],document.body.classList.remove("studio-open");const e=l.outfits[h],{url:t,shaderNight:o}=q(e);r.swingTo(v(T),1.7,480),window.setTimeout(()=>{i===m&&!f&&(r.showPlate(t),r.setNight(o))},250),window.setTimeout(()=>{i===m&&!f&&r.glideHome(950)},400),a("fitName").textContent=e.label,H()}function z(i){if(x){R(l.durags[(i%l.durags.length+l.durags.length)%l.durags.length]);return}const e=++m;b=(i%l.durags.length+l.durags.length)%l.durags.length;const t=l.durags[b];a("fitName").textContent=`Durag Studio — ${t.name}`,Z(),r.swingTo(v(T),1.38,430),window.setTimeout(()=>{e===m&&f&&r.showPlate(t.plate)},170),window.setTimeout(()=>{e===m&&f&&!x&&r.swingTo(v(T),1.12,800)},420)}async function R(i){x=i,d=null,b=l.durags.indexOf(i),document.body.classList.add("detail-open","durag-detail"),m++,r.texDetail=await r.loadTexture(i.closeup),r.glideTo(v(T),2.4,1e3),r.zoomInDetail(),a("dSlot").textContent="Durag — Digital Alchemy custom concept",a("dName").textContent=i.name,a("dNote").textContent="Durag Studio — shown on the Three Kings fit",a("dSpecSlot").textContent="Durag",a("dSpecPrice").textContent="—",a("dSpecSource").textContent=i.priceNote,a("dLink").innerHTML="",a("fitName").textContent=i.name,a("detail").classList.add("open"),Z()}function Q(){const i=a("duragRow");i.innerHTML="",l.durags.forEach((e,t)=>{const o=document.createElement("button");o.className="dthumb"+(t===b?" active":""),o.innerHTML=`<span class="im" style="background-image:url('${e.closeup}')"></span><span class="cap">${e.short}</span>`,o.title=e.name,o.onclick=()=>{x||t===b?R(e):z(t)},i.appendChild(o)})}function Z(){[...a("duragRow").children].forEach((e,t)=>e.classList.toggle("active",t===b))}function mt(){const i=a("outfitList");i.innerHTML="",l.outfits.forEach((t,o)=>{const n=document.createElement("button");n.className="opt"+(o===h?" active":""),n.textContent=t.label,n.onclick=()=>{A(o)},i.appendChild(n)}),d||(a("fitName").textContent=l.outfits[h].label),ft();const e=a("itemList");e.innerHTML="";for(const t of l.outfits[h].items){const o=document.createElement("button");o.className="opt item",o.innerHTML=`${t.name.length>42?t.name.slice(0,42)+"…":t.name} ${t.price?`<span class="price">${t.price}</span>`:""}`,o.title=t.name,o.onclick=()=>void I(t),o.onmouseenter=()=>{d||(m++,r.glideTo(v(t.focus),2,800))},o.onmouseleave=()=>{if(!d){const n=++m;window.setTimeout(()=>{n===m&&!d&&r.glideHome(800)},60)}},e.appendChild(o)}}function ft(){const i=a("thumbRow");i.innerHTML="";const e=l.outfits[h];for(const o of e.items){const n=document.createElement("button");n.className="thumb"+(d===o?" active":"");const c=o.closeup??e.plates.day;n.innerHTML=`<span class="im" style="background-image:url('${c}')"></span><span class="cap">${o.slot}</span>`,n.title=o.name,n.onclick=()=>void I(o),n.onmouseenter=()=>{d||(m++,r.glideTo(v(o.focus),2,800))},n.onmouseleave=()=>{if(!d){const s=++m;window.setTimeout(()=>{s===m&&!d&&r.glideHome(800)},60)}},i.appendChild(n)}const t=document.createElement("button");t.className="thumb durag-thumb"+(f?" active":""),t.innerHTML=`<span class="im" style="background-image:url('${e.plates.day}');background-position:50% 6%"></span><span class="cap">Durag</span>`,t.title="Durag Studio — custom durags",t.onclick=()=>Y(),t.onmouseenter=()=>{!d&&!f&&(m++,r.glideTo(v(L()),2,800))},t.onmouseleave=()=>{if(!d&&!f){const o=++m;window.setTimeout(()=>{o===m&&!d&&!f&&r.glideHome(800)},60)}},i.appendChild(t)}function H(){const i=a("thumbRow"),e=l.outfits[h];[...i.children].forEach((t,o)=>{t.classList.contains("durag-thumb")?t.classList.toggle("active",f):t.classList.toggle("active",d===e.items[o])})}function tt(){a("bagCount").textContent=P.length?`(${P.length})`:"";const i=a("bagLines");i.innerHTML=P.length?P.map(e=>`<div class="line">${e.name}<span>${e.price??"—"}</span></div>`).join(""):'<div class="empty">Nothing in the bag yet. Open an item and add it.</div>'}a("moodBtn").onclick=()=>{if(f){E();return}O(S==="day"?"night":"day")};a("randomBtn").onclick=()=>{if(f){E();return}it()};a("clearBtn").onclick=()=>{if(f){E();return}A(0)};a("bagBtn").onclick=()=>a("bag").classList.toggle("open");a("backBtn").onclick=()=>U();a("clearAll").onclick=()=>{if(U(),f){E();return}A(0)};a("exitStudio").onclick=()=>E();function W(i){if(x){const o=l.durags.length;R(l.durags[((b+i)%o+o)%o]);return}if(!d)return;const e=l.outfits[h].items,t=e.indexOf(d);I(e[((t+i)%e.length+e.length)%e.length])}a("prevItem").onclick=()=>W(-1);a("nextItem").onclick=()=>W(1);a("addBagBtn").onclick=()=>{d&&!P.includes(d)&&(P.push(d),tt())};function $(i){const e=B.getBoundingClientRect(),t=(i.clientX-e.left)/e.width,o=(i.clientY-e.top)/e.height,n=e.width/e.height,c=r.imageAspect;let s;if(n<.8){const[g,w,y,k]=r.bandWin,M=(o-g)/w;if(M<0||M>1)return null;const N=n/w,G=N>c?1:N/c;s=[.5+(t-.5)*G,y+(.5-M)*k]}else{const g=n>c?1:n/c,w=n>c?c/n:1,y=Math.min(.03,Math.max(0,.5-w/2));s=[.5+(t-.5)*g,.5-y-(o-.5)*w]}const u=[r.camCenter[0]+(s[0]-r.camCenter[0])/r.camZoom,r.camCenter[1]+(s[1]-r.camCenter[1])/r.camZoom];return[u[0],1-u[1]]}function et(i,e){if(!i)return null;let t=null,o=e;for(const n of l.outfits[h].items){const c=Math.hypot(n.focus[0]-i[0],n.focus[1]-i[1]);c<o&&(o=c,t=n)}return t}let D=null;B.addEventListener("mousemove",i=>{if(d||x||!l)return;if(f){const c=$(i),s=c!==null&&Math.hypot(c[0]-T[0],c[1]-T[1])<.3,u=s?"durag":null;if(u===D)return;if(D=u,s)m++,r.glideTo(v(T),1.7,800);else{const g=++m;window.setTimeout(()=>{g===m&&f&&!x&&D===null&&r.glideTo(v(T),1.12,800)},60)}return}const e=$(i),t=e!==null&&Math.hypot(e[0]-L()[0],e[1]-L()[1])<.11,o=t?null:et(e,.2),n=t?"durag":o?o.key:null;if(n!==D)if(D=n,t)m++,r.glideTo(v(L()),2,800);else if(o)m++,r.glideTo(v(o.focus),2,800);else{const c=++m;window.setTimeout(()=>{c===m&&!d&&D===null&&r.glideHome(800)},60)}});B.addEventListener("mouseleave",()=>{if(D=null,d||x)return;const i=++m;window.setTimeout(()=>{i!==m||d||x||(f?r.glideTo(v(T),1.12,800):r.glideHome(800))},60)});B.addEventListener("click",i=>{if(d||x)return;if(f){R(l.durags[b]);return}const e=$(i);if(e&&Math.hypot(e[0]-L()[0],e[1]-L()[1])<.13){Y();return}const t=et(e,.24),o=l.outfits[h].items.find(c=>c.slot==="top")??l.outfits[h].items[0],n=t??o;n&&I(n)});function it(){let i=h;for(;i===h&&l.outfits.length>2;)i=1+Math.floor(Math.random()*(l.outfits.length-1));A(i)}function V(){const i=(e,t)=>{a(e).value=String(t)};i("sBrightness",p.itemBrightness),a("vBrightness").textContent=p.itemBrightness.toFixed(2),i("sContrast",p.itemContrast),a("vContrast").textContent=p.itemContrast.toFixed(2),i("sGrade",p.sceneGrade),a("vGrade").textContent=p.sceneGrade.toFixed(2),i("sGlint",p.glint),a("vGlint").textContent=p.glint.toFixed(2),i("sWordmark",p.wordmarkSize),a("vWordmark").textContent=p.wordmarkSize+"px",a("wordmarkText").style.fontSize=p.wordmarkSize+"px",r.settings=p}function _(i,e){a(i).addEventListener("input",t=>{p={...p,[e]:parseFloat(a(i).value)},localStorage.setItem("da-studio",JSON.stringify(p)),V()})}_("sBrightness","itemBrightness");_("sContrast","itemContrast");_("sGrade","sceneGrade");_("sGlint","glint");_("sWordmark","wordmarkSize");a("studioReset").onclick=()=>{p={...X},localStorage.setItem("da-studio",JSON.stringify(p)),V()};a("studioCopy").onclick=()=>{navigator.clipboard?.writeText(JSON.stringify(p,null,2))};window.addEventListener("keydown",i=>{if(!(i.repeat&&i.code!=="Space"))switch(i.key.toLowerCase()){case"d":f?E():O("day");break;case"n":f?E():O("night");break;case"r":f?E():it();break;case"g":a("studio").classList.toggle("open");break;case"escape":d||x?U():f&&E(),a("bag").classList.remove("open");break;case"arrowright":x||d?W(1):f?z(b+1):A(h+1);break;case"arrowleft":x||d?W(-1):f?z(b-1):A(h-1);break;case" ":i.preventDefault(),r.split=!0,a("splitLabels").classList.add("on");break}});window.addEventListener("keyup",i=>{i.key===" "&&(r.split=!1,a("splitLabels").classList.remove("on"))});async function ht(){l=await(await fetch("assets/manifest.json")).json(),a("wordmarkText").textContent="DIGITAL ALCHEMY",C.get("mood")==="night"&&(S="night");const e=C.get("top");if(e){const s=l.outfits.findIndex(u=>u.id===e);s>=0&&(h=s)}C.get("studio")==="1"&&a("studio").classList.add("open"),(C.get("split")==="1"||C.get("stack")==="1")&&(r.split=!0,a("splitLabels").classList.add("on")),C.get("bag")==="1"&&a("bag").classList.add("open"),V(),await O(S),await A(h);for(const s of l.outfits){r.loadTexture(s.plates.day).catch(()=>{}),s.plates.night&&r.loadTexture(s.plates.night).catch(()=>{});for(const u of s.items)u.closeup&&r.loadTexture(u.closeup).catch(()=>{})}for(const s of l.durags)r.loadTexture(s.plate).catch(()=>{}),r.loadTexture(s.closeup).catch(()=>{});const t=C.get("detail");if(t){for(const s of l.outfits){const u=s.items.find(g=>g.key===t);if(u){l.outfits[h]!==s&&await A(l.outfits.indexOf(s)),await I(u);break}}if(!d){const s=l.durags.find(u=>u.id===t);s&&(f=!0,b=l.durags.indexOf(s),r.bandWin=[.14,.62,.5,.92],document.body.classList.add("studio-open"),a("fitName").textContent=`Durag Studio — ${s.name}`,Q(),await r.showPlate(s.plate),await R(s))}}const o=C.get("durag");if(o&&!x){const s=l.durags.findIndex(u=>u.id===o);Y(s>=0?s:0)}const n=C.get("focus");if(n&&!t&&!o)if(n==="head")r.glideTo(v(L()),2,800);else{const s=l.outfits[h].items.find(u=>u.slot===n);s&&r.glideTo(v(s.focus),2,800)}tt(),a("veil").classList.add("gone"),window.__ready=!0;const c=s=>{r.render(s),requestAnimationFrame(c)};requestAnimationFrame(c)}ht();
