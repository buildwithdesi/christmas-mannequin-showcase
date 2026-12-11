// Raw WebGL2 renderer: composites full-frame plates with crossfades,
// shader night grade, zoom into close-ups, and a 4-band surface split view.

export interface StudioSettings {
  itemBrightness: number; // 0.5 .. 1.5
  itemContrast: number;   // 0.5 .. 1.5
  sceneGrade: number;     // 0 .. 1 (warmth/saturation grade amount)
  wordmarkSize: number;   // px, applied by UI layer
  glint: number;          // 0 .. 1 hover specular glint strength
}

const VERT = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;

const FRAG = `#version 300 es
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
}`;

export class Renderer {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private locs = new Map<string, WebGLUniformLocation | null>();
  private textures = new Map<string, WebGLTexture>();
  private loading = new Map<string, Promise<WebGLTexture>>();
  texA: WebGLTexture | null = null;
  texB: WebGLTexture | null = null;
  texDetail: WebGLTexture | null = null;
  mixFactor = 0;
  detailMix = 0;
  camCenter: [number, number] = [0.5, 0.5];
  camZoom = 1;
  camRot = 0;
  night = 0;
  split = false;
  // Portrait scene band (top offset, height, plate window center Y, span
  // Y). The Durag Studio widens it while active: the back plates are
  // composed around the head, and the front band would crop them into a
  // sliver over a field of edge-sampled backdrop.
  bandWin: [number, number, number, number] = [0.14, 0.49, 0.48, 0.82];
  mouse: [number, number] = [0.5, 0.5];
  settings: StudioSettings = { itemBrightness: 1, itemContrast: 1, sceneGrade: 0.5, wordmarkSize: 28, glint: 0.6 };
  imageAspect = 16 / 9;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('WebGL2 not available');
    this.gl = gl;
    this.prog = this.buildProgram();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    });
  }

  private buildProgram(): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader error');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link error');
    return p;
  }

  private loc(name: string) {
    if (!this.locs.has(name)) this.locs.set(name, this.gl.getUniformLocation(this.prog, name));
    return this.locs.get(name)!;
  }

  loadTexture(url: string): Promise<WebGLTexture> {
    if (this.textures.has(url)) return Promise.resolve(this.textures.get(url)!);
    if (this.loading.has(url)) return this.loading.get(url)!;
    const gl = this.gl;
    const p = new Promise<WebGLTexture>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const ext = gl.getExtension('EXT_texture_filter_anisotropic');
        if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        this.textures.set(url, tex);
        resolve(tex);
      };
      img.onerror = () => reject(new Error('Failed to load ' + url));
      img.src = url;
    });
    this.loading.set(url, p);
    return p;
  }

  /** Crossfade to a new plate over ~700ms, timed to ride with the camera glide. */
  async showPlate(url: string) {
    const tex = await this.loadTexture(url);
    if (!this.texA) { this.texA = tex; this.texB = tex; this.mixFactor = 0; return; }
    if (this.texB === tex && this.mixFactor === 1) { /* already there */ }
    this.texA = this.currentPlateTexture();
    this.texB = tex;
    this.mixFactor = 0;
    this.animateUniform('mix', 700);
  }

  private currentPlateTexture(): WebGLTexture | null {
    return this.mixFactor >= 0.5 ? this.texB : this.texA;
  }

  private anims = new Map<string, { from: number; to: number; start: number; dur: number }>();
  private animateUniform(key: 'mix' | 'detail' | 'night', dur: number, to = 1) {
    const cur = key === 'mix' ? this.mixFactor : key === 'detail' ? this.detailMix : this.night;
    this.anims.set(key, { from: cur, to, start: performance.now(), dur });
  }
  zoomInDetail() { this.animateUniform('detail', 700); }
  zoomOutDetail() { this.animateUniform('detail', 550, 0); }
  setNight(on: boolean) { this.animateUniform('night', 500, on ? 1 : 0); }

  // ---------- Camera ----------
  private camAnim: { fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; start: number; dur: number; arc: number; rot: number } | null = null;
  /** Butter-smooth glide to a focus point (shader space) at a zoom level.
   *  The shader zooms around camCenter within the cover-fit base window, so
   *  the visible window's center is wc = c + (0.5 - c)/z, NOT c itself.
   *  Solve for the pivot c that centers the window on the focus, clamped so
   *  the window never leaves the plate: a shoes focus lands the feet low
   *  in frame, fully visible, instead of stopping at the legs.
   *  The camera has an ARM now: travel arcs instead of sliding straight —
   *  a lateral sway perpendicular to the travel direction (opts.arc, in
   *  image-space units) plus an optional roll (opts.rot, radians). Both
   *  follow sin(pi*t), so they are exactly 0 at departure and landing:
   *  the arc never disturbs where the camera lands. */
  glideTo(center: [number, number], zoom: number, dur = 800, opts: { arc?: number; rot?: number } = {}) {
    const cw = this.canvas.clientWidth || 1, ch = this.canvas.clientHeight || 1;
    const ca = cw / ch, ia = this.imageAspect;
    const portrait = ca < 0.8; // band constants come from this.bandWin (render + main.ts mirror it)
    const ba = ca / (portrait ? this.bandWin[1] : 1.0);
    const s: [number, number] = ba > ia ? [1, ia / ba] : [ba / ia, portrait ? this.bandWin[3] : 1]; // base window spans
    // Landscape rest window is lifted in the shader (coverUv); the solve
    // must pivot around that same shifted center or focus framing drifts.
    const liftY = portrait ? 0 : Math.min(0.030, Math.max(0, 0.5 - s[1] / 2));
    const solve = (f: number, span: number, baseCenter: number): number => {
      if (zoom <= 1.01) return baseCenter;
      const vis = span / zoom; // visible window span in image space
      const wc = Math.min(1 - vis / 2, Math.max(vis / 2, f)); // window center, kept in-frame
      return (wc - baseCenter / zoom) / (1 - 1 / zoom); // pivot that puts the window there
    };
    const tx = solve(center[0], s[0], 0.5);
    const ty = solve(center[1], s[1], portrait ? this.bandWin[2] : 0.5 - liftY);
    // Default arm: sway grows with travel distance, kept subtle so hover
    // glides feel like a steadicam lean, not a detour.
    const travel = Math.hypot(tx - this.camCenter[0], ty - this.camCenter[1]);
    const arc = opts.arc ?? Math.min(0.055, Math.max(0.008, travel * 0.22));
    this.camAnim = {
      fx: this.camCenter[0], fy: this.camCenter[1], fz: this.camZoom,
      tx, ty, tz: zoom,
      start: performance.now(), dur,
      arc, rot: opts.rot ?? 0,
    };
  }
  /** The big swing: a wide arc + a few degrees of roll, for moves that
   *  should feel like the camera travelling around the subject — the
   *  front -> back Durag Studio transition and durag switches. */
  swingTo(center: [number, number], zoom: number, dur = 950) {
    this.glideTo(center, zoom, dur, { arc: 0.13, rot: 0.052 });
  }
  glideHome(dur = 850) { this.glideTo([0.5, 0.5], 1, dur); }
  get cameraMoving() { return this.camAnim !== null; }

  private static easeInOutCubic(t: number) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  private tickAnims(now: number) {
    for (const [key, a] of this.anims) {
      const t = Math.min(1, (now - a.start) / a.dur);
      // crossfades glide in-out with the camera; detail/night use a soft ease-out
      const e = key === 'mix' ? Renderer.easeInOutCubic(t) : 1 - Math.pow(1 - t, 3);
      const v = a.from + (a.to - a.from) * e;
      if (key === 'mix') this.mixFactor = v;
      else if (key === 'detail') this.detailMix = v;
      else this.night = v;
      if (t >= 1) this.anims.delete(key);
    }
    if (this.camAnim) {
      const a = this.camAnim;
      const t = Math.min(1, (now - a.start) / a.dur);
      const e = Renderer.easeInOutCubic(t);
      // Arm sway: perpendicular to the travel direction, sin(pi*t) so it
      // eases in and out and is exactly 0 at the landing point.
      const sway = Math.sin(Math.PI * t);
      const dx = a.tx - a.fx, dy = a.ty - a.fy;
      const len = Math.hypot(dx, dy) || 1;
      const off = a.arc * sway;
      this.camCenter = [
        a.fx + dx * e + (-dy / len) * off,
        a.fy + dy * e + (dx / len) * off,
      ];
      this.camZoom = a.fz + (a.tz - a.fz) * e;
      this.camRot = a.rot * sway;
      if (t >= 1) { this.camAnim = null; this.camRot = 0; }
    }
  }

  render(now: number) {
    const gl = this.gl;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    gl.viewport(0, 0, w, h);
    this.tickAnims(now);
    gl.useProgram(this.prog);
    const bind = (unit: number, tex: WebGLTexture | null, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(this.loc(name), unit);
    };
    bind(0, this.texA, 'uTexA');
    bind(1, this.texB, 'uTexB');
    bind(2, this.texDetail ?? this.texA, 'uTexDetail');
    gl.uniform1f(this.loc('uMix'), this.mixFactor);
    gl.uniform1f(this.loc('uDetailMix'), this.detailMix);
    gl.uniform2f(this.loc('uCamCenter'), this.camCenter[0], this.camCenter[1]);
    gl.uniform1f(this.loc('uCamZoom'), this.camZoom);
    gl.uniform1f(this.loc('uCamRot'), this.camRot);
    gl.uniform1f(this.loc('uNight'), this.night);
    gl.uniform1f(this.loc('uSplit'), this.split ? 1 : 0);
    gl.uniform1f(this.loc('uBrightness'), this.settings.itemBrightness);
    gl.uniform1f(this.loc('uContrast'), this.settings.itemContrast);
    gl.uniform1f(this.loc('uGrade'), this.settings.sceneGrade);
    gl.uniform1f(this.loc('uGlint'), this.settings.glint);
    gl.uniform2f(this.loc('uMouse'), this.mouse[0], this.mouse[1]);
    gl.uniform1f(this.loc('uCanvasAspect'), w / h);
    gl.uniform1f(this.loc('uImageAspect'), this.imageAspect);
    // Portrait phones: scene band below the top chrome, plate window
    // trimmed so head + shoes clear the bottom selector sheet. The band
    // lives in this.bandWin; main.ts canvasToImage reads the same values.
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    const portrait = ch > 0 && cw / ch < 0.8;
    gl.uniform1f(this.loc('uBand'), portrait ? 0.5 : 1.0);
    gl.uniform4f(this.loc('uBandWin'), this.bandWin[0], this.bandWin[1], this.bandWin[2], this.bandWin[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
