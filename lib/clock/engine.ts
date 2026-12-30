import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, DirectionalLight, DoubleSide, Group, LatheGeometry,
  LinearFilter, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NearestFilter, ACESFilmicToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator,
  Points, RedFormat, RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, SphereGeometry, UnsignedByteType, Vector2, Vector3, WebGLRenderer,
} from "three";
import type { Bitset } from "@/lib/bitset";
import { SECONDS_PER_DAY } from "@/lib/time";
import { angleOf, clamp01, DAY, drawLabels, easeInOut, easeOut, lerpWindow, R, smooth, TAU, type Window } from "./geometry";

/**
 * The timepiece. Pure rendering: it knows seconds of the day and nothing about users, prices or React.
 * The dial face is one shader (all 86,400 positions, no per-second objects); the case is physically based metal
 * lit by a procedural studio. One requestAnimationFrame loop, no allocation per frame.
 */
export interface Layout { width: number; height: number; cx: number; cy: number; diameter: number }
export type Intro = "full" | "short" | "none";
export interface EngineOptions { now: () => number; quality?: "high" | "low"; onSlow?: () => void; onFirstFrame?: () => void; reducedMotion?: boolean; force?: boolean; plate?: boolean }

const GOLD = new Color("#D6B77A"), IVORY = new Color("#FFF4D9");
const FOV = 20; // about 68mm on full frame: no wide-angle distortion

const dialVert = /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const dialFrag = /* glsl */ `
precision highp float; precision highp sampler2D;
varying vec2 vP;
uniform sampler2D uState; uniform sampler2D uLabels;
uniform float uStart, uSpan, uNow, uNowOn, uSel, uSelOn, uHover, uHoverOn, uHoverSpan, uLabelA, uPx, uDim, uData, uPulse, uPulseA, uSweep, uSweepA, uRipple;
uniform vec2 uLight;
const float TAU = 6.28318530718;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
float band(float r, float a, float b, float w){ return smoothstep(a-w,a+w,r) * (1.-smoothstep(b-w,b+w,r)); }
float tick(float s, float sp, float hw, float pxS){ float d = abs(mod(s + sp*.5, sp) - sp*.5) / pxS; return 1.-smoothstep(hw-.5, hw+.6, d); }
float vis(float sp, float pxS){ return smoothstep(3.2, 7., sp / pxS); }
float state(float sec){ sec = mod(floor(sec), 86400.); return texelFetch(uState, ivec2(int(mod(sec,360.)), int(floor(sec/360.))), 0).r; }
float adist(float a, float b){ float d = abs(a-b); return min(d, TAU-d); }
void main(){
  float r = length(vP); if (r > .958) discard;
  float ang = atan(vP.x, vP.y); if (ang < 0.) ang += TAU;
  float px = uPx;                    // one device pixel in clock units
  float s = uStart + ang / TAU * uSpan;
  float pxS = px / (TAU * r) * uSpan; // seconds covered by one pixel here

  // --- dial: near-black enamel with a circular satin finish that answers the key light
  float sun = pow(abs(cos(ang - atan(uLight.x, uLight.y))), 14.);
  float inside = 1. - smoothstep(.695, .705, r);
  vec3 col = mix(vec3(.0125,.0125,.0128), vec3(.0060,.0060,.0064), inside);
  col += vec3(.030,.026,.019) * sun * smoothstep(.70,.93,r) * (1.-inside);
  col += vec3(.011,.010,.0085) * inside * smoothstep(.72,.0,r);
  col *= .93 + .14 * hash(vec2(floor(r*900.), 3.));
  // contact shadows cast by the case and the inner ring, longer away from the key light
  float away = dot(normalize(vP + 1e-5), uLight);
  col *= mix(.18, 1., smoothstep(.0, .045 + .035*max(away,0.), .950 - r));
  col *= mix(.35, 1., smoothstep(.0, .022 + .02*max(-away,0.), abs(r-.705)));

  vec3 ink = vec3(0.);
  if (uData > 0.) {
    vec3 graphite = vec3(.170,.172,.162), gold = vec3(.66,.455,.185), ivory = vec3(1.,.90,.70);
    float isDay = smoothstep(9000., 60000., uSpan);
    float isSec = 1. - smoothstep(70., 260., uSpan);
    float e = px*.8;
    // --- aggregated divisions. These describe time only; claims are drawn separately and exactly.
    float hours = tick(s, 3600., 1.1, pxS) * band(r, ${R.hourIn}, ${R.tickOut}, e) * vis(3600., pxS);
    float five = tick(s, 300., .62, pxS) * band(r, .897, ${R.tickOut}, e) * vis(300., pxS);
    float quarter = tick(s, 900., .72, pxS) * band(r, ${R.tickIn}, ${R.tickOut}, e) * vis(900., pxS);
    float mins = tick(s, 60., .7, pxS) * band(r, ${R.tickIn}, ${R.tickOut}, e) * vis(60., pxS);
    ink += graphite * max(max(five*.62, quarter*.9), mins*.95) * (1.-isSec);
    ink += gold * hours * .95 * (1.-isSec);
    // five-minute accents inside an hour
    ink += gold * .8 * tick(s, 300., 1., pxS) * band(r, ${R.hourIn}, ${R.tickOut}, e) * (1.-isDay) * (1.-isSec);
    // --- one cell per second once a second is wide enough to be honest about
    float cellPx = 1. / pxS, cv = smoothstep(9., 16., cellPx);
    if (cv > 0.) {
      float f = fract(s), sec = floor(s), st = state(sec);
      float half_ = min(.36, .5 - 1.5/cellPx);
      float body = 1. - smoothstep(half_-1./cellPx, half_+1./cellPx, abs(f-.5));
      float edge = body - (1. - smoothstep(half_-2.4/cellPx, half_-.6/cellPx, abs(f-.5)));
      float b = band(r, ${R.orbit}, ${R.tickOut}, e);
      float rim = b - band(r, ${R.orbit}+px*1.6, ${R.tickOut}-px*1.6, e);
      float outline = max(edge*b, rim*body);
      float grad = mix(.45, 1., smoothstep(${R.orbit}, ${R.tickOut}, r));
      if (st > .9) ink += (gold * 1.15 * grad * body * b + ivory*.18*outline) * cv;
      else if (st > .3) ink += gold * .30 * body * b * step(.5, fract((r*160. + f*3.))) * cv + graphite*outline*cv;
      else ink += graphite * (outline*.95 + body*b*.16) * cv;
      if (uHoverOn > 0. && uHoverSpan <= 1.5 && sec == floor(uHover)) ink += ivory * .5 * outline * uHoverOn * cv;
    }
    // --- hairline orbit the claims sit on
    ink += graphite * .42 * band(r, ${R.orbit}-px*.35, ${R.orbit}+px*.35, px*.6) * (1.-isSec);
    // --- hover light
    float ha = (uHover + uHoverSpan*.5 - uStart) / uSpan * TAU, hw = max(uHoverSpan / uSpan * TAU * .5, .018);
    float hd = adist(ang, ha);
    ink += ivory * .13 * uHoverOn * (1.-smoothstep(hw*.8, hw*1.25+.01, hd)) * band(r, .735, ${R.tickOut}, .02);
    ink *= 1. + 1.1*uHoverOn*exp(-pow(hd/(hw+.03),2.));
    // --- present: a short reflection trails the needle
    float na = (uNow - uStart) / uSpan * TAU;
    float back = mod(na - ang + TAU, TAU);
    float trail = exp(-back*5.5) * uNowOn;
    ink += vec3(1.,.80,.52) * trail * (.038 * smoothstep(.74,.90,r) * band(r, .74, ${R.tickOut}, .02) + .42 * band(r, ${R.orbit}-px, ${R.orbit}+px, px));
    // --- selected
    if (uSelOn > 0.) {
      float sa = (uSel + .5 - uStart) / uSpan * TAU, d = adist(ang, sa) * r / px;
      ink += vec3(1.,.74,.36) * uSelOn * (1.-smoothstep(.9, 2., d)) * band(r, .745, mix(.938, .835, isSec), e);
      if (isSec > .5 && floor(s) == uSel) ink += ivory * .55 * uSelOn * band(r, ${R.orbit}, ${R.tickOut}, e) * (step(.5-.36, fract(s)) * step(fract(s), .5+.36)) * (1.-step(.10, .5-abs(fract(s)-.5)-.14+.0) * band(r, ${R.orbit}+px*3., ${R.tickOut}-px*3., e));
      ink += vec3(.9,.6,.25) * uSelOn * .32 * exp(-d*d/160.) * band(r, .76, .938, .02) * (1.-isSec*.7);
    }
    // --- a claimed second happening now, or being sealed
    if (uPulseA > 0.) {
      float pd = adist(ang, (uPulse + .5 - uStart) / uSpan * TAU) * r;
      float rr = length(vec2(pd, r-${R.orbit}));
      ink += vec3(1.,.8,.45) * uPulseA * exp(-rr*rr*900.);
      ink += vec3(.9,.62,.28) * uPulseA * .5 * exp(-pow((rr - uRipple*.5)*38., 2.)) * (1.-uRipple) * band(r, .72, .94, .01);
    }
    if (uSweepA > 0.) {
      float bk = mod(uSweep - ang + TAU, TAU);
      ink += vec3(1.,.80,.46) * uSweepA * (exp(-bk*2.6)*.55*band(r, .80, .935, .02) + exp(-bk*14.)*1.1*band(r, .835, .935, .01));
    }
    // --- numerals
    vec4 lab = texture2D(uLabels, vP*.5/.96 + .5);
    ink += lab.rgb * lab.a * uLabelA * .62;
    ink *= uData * (1.-uDim);
  }
  col *= 1. - uDim*.5;
  gl_FragColor = vec4(col + ink, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const pipVert = /* glsl */ `
attribute float aSec; uniform float uStart, uSpan, uSize, uScale, uAlpha, uNow; varying float vA; varying float vHot;
void main(){
  float k = (aSec + .5 - uStart) / uSpan; float a = k * 6.28318530718;
  vec3 p = vec3(sin(a)*${R.orbit}, cos(a)*${R.orbit}, .004);
  vA = uAlpha * step(0., k) * step(k, 1.) * smoothstep(70., 400., uSpan);
  float d = abs(aSec + .5 - uNow); vHot = exp(-d*d/8.);
  vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uScale / -mv.z * (1. + vHot*.8);
}`;
const pipFrag = /* glsl */ `precision highp float; varying float vA; varying float vHot;
void main(){ float d = length(gl_PointCoord-.5)*2.; float core = 1.-smoothstep(.26,.46,d); float glow = exp(-d*d*5.)*.30;
  vec3 c = mix(vec3(.62,.385,.135), vec3(1.,.86,.62), vHot); gl_FragColor = vec4(c*(core+glow), (core+glow)*vA);
  if (gl_FragColor.a < .004) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const dustVert = /* glsl */ `attribute float aS; uniform float uT, uScale; varying float vA;
void main(){ vec3 p = position; p.x += sin(uT*.021*(1.+aS) + aS*40.)*.10; p.y += mod(uT*.0035*(.4+aS) + aS*3., 3.4) - 1.7; p.z += sin(uT*.017 + aS*23.)*.12;
  vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (.004+.010*aS*aS)*uScale/-mv.z;
  vA = (.10+.34*aS) * smoothstep(1.9,-.6, distance(p.xy, vec2(-.8,.9))) * (.55+.45*sin(uT*.23+aS*60.)); }`;
const dustFrag = /* glsl */ `precision mediump float; varying float vA; void main(){ float d = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(1.,.90,.72), exp(-d*d*4.)*vA*.55*step(d,1.)); }`;

function canvas2d(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return { c, g: c.getContext("2d")! }; }

/** Concentric brushing plus fine engraving, one hour per tile, wrapped 24 times round the bezel. */
function bezelTextures() {
  const W = 1024, H = 128, { c, g } = canvas2d(W, H), rough = canvas2d(W, H);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = "#b4b4b4"; g.fillRect(0, 0, W, H);
  rough.g.fillStyle = "#8c8c8c"; rough.g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y++) { const v = 150 + rnd() * 90; g.fillStyle = `rgba(${v},${v},${v},.55)`; g.fillRect(0, y, W, 1); const q = 110 + rnd() * 90; rough.g.fillStyle = `rgba(${q},${q},${q},.6)`; rough.g.fillRect(0, y, W, 1); }
  for (let i = 0; i < 900; i++) { const v = rnd() * 255; g.fillStyle = `rgba(${v},${v},${v},.10)`; g.fillRect(rnd() * W, rnd() * H, 60 + rnd() * 400, 1); }
  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * W, hour = i === 0, long = i % 3 === 0, w = hour ? 13 : 5, y0 = hour ? 0.10 : long ? 0.34 : 0.56;
    for (const X of [x, x + W]) { g.fillStyle = "#141414"; g.fillRect(X - w / 2, H * y0, w, H * (0.9 - y0)); rough.g.fillStyle = "#f0f0f0"; rough.g.fillRect(X - w / 2, H * y0, w, H * (0.9 - y0)); }
  }
  const mk = (cv: HTMLCanvasElement) => { const t = new CanvasTexture(cv); t.wrapS = RepeatWrapping; t.repeat.set(24, 1); t.anisotropy = 8; return t; };
  const color = canvas2d(W, H); color.g.fillStyle = "#fff"; color.g.fillRect(0, 0, W, H);
  for (let i = 0; i < 12; i++) { const x = (i / 12) * W, hour = i === 0, long = i % 3 === 0, w = hour ? 13 : 5, y0 = hour ? 0.10 : long ? 0.34 : 0.56; for (const X of [x, x + W]) { color.g.fillStyle = "#2a2015"; color.g.fillRect(X - w / 2, H * y0, w, H * (0.9 - y0)); } }
  const map = mk(color.c); map.colorSpace = SRGBColorSpace;
  return { bump: mk(c), rough: mk(rough.c), map };
}

/** Softboxes in a black room. Warm key upper left, thin champagne rim strips, weak neutral fill. */
function studio(renderer: WebGLRenderer) {
  const s = new Scene(), geo = new PlaneGeometry(1, 1), mats: MeshBasicMaterial[] = [];
  const room = new MeshBasicMaterial({ color: new Color(0.018, 0.017, 0.016), side: BackSide });
  const sphere = new SphereGeometry(12, 24, 16); s.add(new Mesh(sphere, room));
  const box = (p: [number, number, number], w: number, h: number, c: [number, number, number], roll = 0) => {
    const m = new MeshBasicMaterial({ color: new Color(...c), side: DoubleSide }); mats.push(m);
    const q = new Mesh(geo, m); q.position.set(...p); q.scale.set(w, h, 1); q.lookAt(0, 0, 0); q.rotateZ(roll); s.add(q);
  };
  box([-5.2, 5.4, 4.6], 5.4, 3.0, [9.0, 7.9, 6.3], 0.2);
  box([-7.5, 0.6, 2.6], 0.6, 6, [5.5, 4.4, 3.0]);
  box([6.4, -3.6, 4.2], 4, 2.2, [0.75, 0.78, 0.85]);
  box([4.6, 6.6, 1.4], 5, 0.45, [14, 11.8, 8.6], -0.3);
  box([7.6, 2.2, -1.5], 0.4, 6, [10, 8.5, 6.3]);
  box([-3.5, -7.2, 1.2], 4.5, 0.35, [6.5, 5.4, 3.9], 0.2);
  box([0.5, 1.4, 9], 3.2, 0.5, [0.85, 0.75, 0.6]);
  const pm = new PMREMGenerator(renderer), rt = pm.fromScene(s, 0.018);
  pm.dispose(); geo.dispose(); sphere.dispose(); room.dispose(); mats.forEach((m) => m.dispose());
  return rt;
}

type Tween = { from: number; at: number; dur: number; done?: () => void };
export class ClockEngine {
  private renderer: WebGLRenderer; private scene = new Scene(); private camera = new PerspectiveCamera(FOV, 1, 0.05, 60);
  private clock = new Group(); private dial: ShaderMaterial; private pips: Points<BufferGeometry, ShaderMaterial>; private dust: Points<BufferGeometry, ShaderMaterial>;
  private needle = new Group(); private needleMats: (MeshPhysicalMaterial | MeshBasicMaterial)[] = []; private tip: Mesh<PlaneGeometry, MeshBasicMaterial>; private glint: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private light: DirectionalLight; private stateTex: DataTexture; private labelTex: CanvasTexture; private labelCanvas = canvas2d(16, 16);
  private layout: Layout = { width: 1, height: 1, cx: 0, cy: 0, diameter: 1 };
  private win: Window = DAY; private winFrom: Window = DAY; private winTo: Window = DAY; private zoom: Tween | null = null; private labelsFor: Window | null = null; private labelsDirty = true;
  private intro: { kind: Intro; at: number } = { kind: "none", at: 0 };
  private pointer = new Vector2(); private pointerCur = new Vector2(); private hover = { s: 0, span: 0, on: 0, cur: 0 }; private sel = { s: 0, on: 0, cur: 0 };
  private pulseT: { s: number; at: number; dur: number } | null = null; private sweepT: { to: number; at: number; dur: number } | null = null;
  private dimTo = 0; private dimCur = 0; private focusT = { s: 0, to: 0, cur: 0 };
  private raf = 0; private last = 0; private frames = 0; private slow = 0; private dpr = 1; private maxDpr: number; private running = false; private disposed = false; private lastDraw = 0;
  private a = new Vector3(); private b = new Vector3(); private envRT;
  private onVis = () => (document.hidden ? this.stop() : this.start());

  constructor(private canvas: HTMLCanvasElement, private o: EngineOptions) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !o.force, preserveDrawingBuffer: !!o.plate });
    this.renderer.toneMapping = ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0, 0);
    this.maxDpr = Math.min(window.devicePixelRatio || 1, o.quality === "low" ? 1.75 : 2); this.dpr = this.maxDpr;
    this.envRT = studio(this.renderer); this.scene.environment = this.envRT.texture;
    this.light = new DirectionalLight(new Color(1, 0.86, 0.66), 1.5); this.light.position.set(-3, 3.4, 3.2); this.scene.add(this.light);

    this.stateTex = new DataTexture(new Uint8Array(SECONDS_PER_DAY), 360, 240, RedFormat, UnsignedByteType);
    this.stateTex.minFilter = this.stateTex.magFilter = NearestFilter; this.stateTex.needsUpdate = true;
    this.labelTex = new CanvasTexture(this.labelCanvas.c); this.labelTex.colorSpace = SRGBColorSpace; this.labelTex.minFilter = LinearFilter; this.labelTex.generateMipmaps = false;
    const f = (v: number) => ({ value: v });
    this.dial = new ShaderMaterial({ vertexShader: dialVert, fragmentShader: dialFrag, uniforms: {
      uState: { value: this.stateTex }, uLabels: { value: this.labelTex }, uStart: f(0), uSpan: f(86400), uNow: f(0), uNowOn: f(1), uSel: f(0), uSelOn: f(0), uHover: f(0), uHoverOn: f(0), uHoverSpan: f(300),
      uLabelA: f(1), uPx: f(0.004), uDim: f(0), uData: f(o.plate ? 0 : 1), uPulse: f(0), uPulseA: f(0), uSweep: f(0), uSweepA: f(0), uRipple: f(0), uLight: { value: new Vector2(-0.66, 0.75) },
    } });
    const g = new PlaneGeometry(2, 2); this.clock.add(new Mesh(g, this.dial));
    this.buildCase();
    this.pips = new Points(new BufferGeometry(), new ShaderMaterial({ vertexShader: pipVert, fragmentShader: pipFrag, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uStart: f(0), uSpan: f(86400), uSize: f(0.05), uScale: f(1), uAlpha: f(1), uNow: f(0) } }));
    this.pips.frustumCulled = false; this.pips.visible = false; this.clock.add(this.pips);

    const n = o.quality === "low" ? 60 : 130, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    let q = 11; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { pos.set([(rnd() - 0.5) * 4.2, 0, (rnd() - 0.6) * 2.6], i * 3); seed[i] = rnd(); }
    const dg = new BufferGeometry(); dg.setAttribute("position", new BufferAttribute(pos, 3)); dg.setAttribute("aS", new BufferAttribute(seed, 1));
    this.dust = new Points(dg, new ShaderMaterial({ vertexShader: dustVert, fragmentShader: dustFrag, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uT: f(0), uScale: f(1) } }));
    this.dust.frustumCulled = false; this.dust.visible = !o.plate && !o.reducedMotion; this.scene.add(this.dust);

    // Needle: a tapered blade with a lit tip.
    const blade = new BufferGeometry();
    const w0 = 0.0038, w1 = 0.0013, y0 = 0.715, y1 = 0.944, z = 0.014, ridge = 0.004;
    blade.setAttribute("position", new BufferAttribute(new Float32Array([-w0, y0, z, 0, y0, z + ridge, 0, y1, z + ridge, -w0, y0, z, 0, y1, z + ridge, -w1, y1, z, 0, y0, z + ridge, w0, y0, z, w1, y1, z, 0, y0, z + ridge, w1, y1, z, 0, y1, z + ridge]), 3));
    blade.computeVertexNormals();
    const metal = new MeshPhysicalMaterial({ color: new Color("#fff1d2"), metalness: 1, roughness: 0.22, emissive: IVORY, emissiveIntensity: 0.55, side: DoubleSide, transparent: true });
    this.needle.add(new Mesh(blade, metal)); this.needleMats.push(metal);
    const shadow = new Mesh(new PlaneGeometry(0.016, 0.225), new MeshBasicMaterial({ map: this.glowTex(), color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }));
    shadow.position.set(0.007, 0.83, 0.003); this.needle.add(shadow); this.needleMats.push(shadow.material);
    const sprite = (size: number, color: Color, opacity: number) => new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map: this.glowTex(), color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
    this.tip = sprite(0.115, IVORY, 0.85); this.tip.position.set(0, R.orbit, 0.02); this.needle.add(this.tip);
    this.glint = sprite(0.085, IVORY, 0.55); this.clock.add(this.glint);
    this.needle.visible = this.glint.visible = !o.plate;
    this.clock.add(this.needle); this.scene.add(this.clock);
    document.addEventListener("visibilitychange", this.onVis);
  }

  private _glow?: CanvasTexture;
  private glowTex() {
    if (this._glow) return this._glow;
    const { c, g } = canvas2d(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.09, "rgba(255,255,255,.8)"); gr.addColorStop(0.25, "rgba(255,255,255,.2)"); gr.addColorStop(0.55, "rgba(255,255,255,.045)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return (this._glow = new CanvasTexture(c));
  }

  private buildCase() {
    const seg = this.o.quality === "low" ? 256 : 512;
    const lathe = (pts: [number, number][], m: MeshPhysicalMaterial) => {
      // Lathe spins around Y; turn it to face the viewer with the seam at 00.
      const geo = new LatheGeometry(pts.map(([r, z]) => new Vector2(r, z)), seg); geo.rotateX(Math.PI / 2);
      const mesh = new Mesh(geo, m); this.clock.add(mesh); return mesh;
    };
    const arc = (r0: number, z0: number, r1: number, z1: number, bulge: number, n = 10): [number, number][] =>
      Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [r0 + (r1 - r0) * t, z0 + (z1 - z0) * t + Math.sin(t * Math.PI) * bulge]; });
    const t = bezelTextures();
    const brushed = new MeshPhysicalMaterial({ color: new Color("#dcc49a"), metalness: 1, roughness: 0.40, roughnessMap: t.rough, bumpMap: t.bump, bumpScale: 0.9, map: t.map, anisotropy: 0.85, side: DoubleSide });
    const polished = new MeshPhysicalMaterial({ color: new Color("#ead3a8"), metalness: 1, roughness: 0.13, side: DoubleSide });
    const dark = new MeshPhysicalMaterial({ color: new Color("#6d5f4a"), metalness: 1, roughness: 0.34, anisotropy: 0.6, side: DoubleSide });
    const black = new MeshPhysicalMaterial({ color: new Color("#1b1a19"), metalness: 0.9, roughness: 0.42, side: DoubleSide });
    lathe([[0.934, 0.0], [0.952, 0.030]], dark);                      // rehaut, falling to the dial
    lathe(arc(0.952, 0.030, 0.9585, 0.0365, 0.0022), polished);       // inner chamfer
    lathe(arc(0.9585, 0.0365, 0.987, 0.0335, 0.0030, 14), brushed);   // brushed face, very slightly domed
    lathe(arc(0.987, 0.0335, 0.9985, 0.021, 0.0034), polished);       // outer chamfer
    lathe([[0.9985, 0.021], [1.0, 0.012], [1.0, -0.055], [0.985, -0.075]], brushed);
    lathe([[0.985, -0.075], [0.90, -0.085], [0.0, -0.085]], black);
    lathe(arc(0.6985, 0.001, 0.7025, 0.0115, 0.0016, 6), black);      // inner ring
    lathe(arc(0.7025, 0.0115, 0.7075, 0.0115, 0.0016, 6), dark);
    lathe(arc(0.7075, 0.0115, 0.7115, 0.001, 0.0016, 6), black);
  }

  // ------------------------------------------------------------ public controls
  setLayout(l: Layout) {
    if (l.width < 2 || l.height < 2 || l.diameter < 10) return;
    const changed = Math.abs(l.diameter - this.layout.diameter) > 1; this.layout = l;
    this.resize(); if (changed) this.labelsDirty = true;
    // Resizing empties the surface, so it must be painted again before the browser shows it.
    this.draw(performance.now());
  }
  setData(claimed: Bitset, pending: Bitset) {
    const d = this.stateTex.image.data as Uint8Array, idx: number[] = [];
    for (let i = 0; i < SECONDS_PER_DAY; i++) { const c = claimed.has(i); d[i] = c ? 255 : pending.has(i) ? 128 : 0; if (c) idx.push(i); }
    this.stateTex.needsUpdate = true;
    const g = new BufferGeometry(); g.setAttribute("aSec", new BufferAttribute(new Float32Array(idx), 1)); g.setAttribute("position", new BufferAttribute(new Float32Array(idx.length * 3), 3));
    this.pips.geometry.dispose(); this.pips.geometry = g; this.pips.visible = idx.length > 0;
    // Thousands of neighbours must read as density, not as a solid gold ring.
    this.pips.material.uniforms.uAlpha.value = Math.max(0.35, Math.min(1, 1400 / Math.max(1, idx.length)));
  }
  setWindow(w: Window, animate = true) {
    if (w.start === this.winTo.start && w.span === this.winTo.span) return;
    this.winFrom = this.win; this.winTo = w;
    if (!animate || this.o.reducedMotion) { this.win = w; this.zoom = null; this.labelsDirty = true; } else this.zoom = { from: 0, at: performance.now(), dur: 1100 };
  }
  setSelected(s: number | null) { if (s !== null) this.sel.s = s; this.sel.on = s === null ? 0 : 1; }
  setHover(s: number | null, span = 300) { if (s !== null) { this.hover.s = s; this.hover.span = span; } this.hover.on = s === null ? 0 : 1; }
  setPointer(nx: number, ny: number) { if (!this.o.reducedMotion) this.pointer.set(nx, ny); }
  /** Soft golden pulse at a second. Replaces any earlier pulse, so consecutive moments never queue up. */
  pulse(s: number, ms = 2200) { this.pulseT = { s, at: performance.now(), dur: ms }; }
  /** A light travels the ring and arrives at `s`. */
  sweep(s: number, ms = 1100) { if (!this.o.reducedMotion) this.sweepT = { to: s, at: performance.now(), dur: ms }; }
  dim(v: number) { this.dimTo = v; }
  /** Moves the camera gently toward a second. 0 is the resting view. */
  focus(s: number, amount: number) { this.focusT.s = s; this.focusT.to = this.o.reducedMotion ? 0 : amount; }
  play(kind: Intro) { this.intro = { kind: this.o.reducedMotion ? "none" : kind, at: performance.now() }; }
  skip() { if (this.intro.kind === "full") this.intro = { kind: "full", at: Math.min(this.intro.at, performance.now() - 2600) }; }

  /** Compiles shaders in the background where the browser can, so the page stays responsive. */
  async warm() { try { await this.renderer.compileAsync(this.scene, this.camera); } catch { /* they compile on first use instead */ } }
  start() { if (this.running || this.disposed || document.hidden) return; this.running = true; this.last = performance.now(); this.slow = 0; this.frames = 0; this.raf = requestAnimationFrame(this.loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  dispose() {
    this.disposed = true; this.stop(); document.removeEventListener("visibilitychange", this.onVis);
    const seen = new Set<unknown>();
    this.scene.traverse((o) => { const m = o as Mesh; if (!m.geometry) return; m.geometry.dispose();
      const mat = m.material as MeshPhysicalMaterial; if (seen.has(mat)) return; seen.add(mat);
      for (const k of ["map", "bumpMap", "roughnessMap"] as const) mat[k]?.dispose?.(); mat.dispose(); });
    this.stateTex.dispose(); this.labelTex.dispose(); this._glow?.dispose(); this.envRT.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
  }

  // ------------------------------------------------------------ frame
  private resize() { const { width, height } = this.layout; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(width, height, false); this.camera.aspect = width / height; }
  private loop = (t: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = t - this.last;
    // At rest nothing moves fast: 30 frames a second is enough and halves the GPU work.
    const busy = this.zoom || this.pulseT || this.sweepT || t - this.intro.at < 3700 || this.pointer.distanceToSquared(this.pointerCur) > 1e-5 || Math.abs(this.focusT.to - this.focusT.cur) > 0.002 || this.winTo.span === 60;
    if (!busy && t - this.lastDraw < 31) return;
    this.lastDraw = t; this.last = t;
    this.adapt(dt); if (!this.running || this.disposed) return;
    this.draw(t, Math.min(dt, 100) / 1000);
  };
  private adapt(dt: number) {
    if (dt > 1000 || this.o.force) return;
    if (++this.frames < 20) return; // ignore shader warm-up
    this.slow = this.slow * 0.94 + dt * 0.06;
    if (this.frames % 30) return;
    if (this.slow > 90 && this.dpr <= 1) { this.o.onSlow?.(); return; }
    if (this.slow > 40 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.resize(); }
    else if (this.slow < 20 && this.dpr < this.maxDpr) { this.dpr = Math.min(this.maxDpr, this.dpr + 0.15); this.resize(); }
  }
  private redrawLabels() {
    const size = Math.min(2048, Math.max(256, Math.round(this.layout.diameter * this.maxDpr)));
    const c = this.labelCanvas.c; if (c.width !== size) { c.width = c.height = size; this.labelTex.dispose(); }
    const g = this.labelCanvas.g; g.clearRect(0, 0, size, size);
    drawLabels(g, size / 2, size / 2, (size / 2) / 0.96, this.winTo, { dense: this.layout.diameter > 400 });
    this.labelTex.needsUpdate = true; this.labelsFor = this.winTo; this.labelsDirty = false;
  }

  private draw(t: number, dt = 0) {
    const u = this.dial.uniforms, L = this.layout, now = this.o.now(), k = (rate: number) => (dt ? 1 - Math.exp(-dt * rate) : 1);
    // zoom
    let labelA = 1;
    if (this.zoom) {
      const p = (t - this.zoom.at) / this.zoom.dur; this.win = lerpWindow(this.winFrom, this.winTo, easeInOut(p));
      labelA = p < 0.25 ? 1 - p / 0.25 : smooth(0.7, 1, p);
      if (p > 0.25 && this.labelsFor !== this.winTo) this.redrawLabels();
      if (p >= 1) { this.win = this.winTo; this.zoom = null; }
    } else if (this.labelsDirty || this.labelsFor !== this.winTo) this.redrawLabels();
    // eased state
    this.pointerCur.lerp(this.pointer, k(3.5)); this.hover.cur += (this.hover.on - this.hover.cur) * k(12); this.sel.cur += (this.sel.on - this.sel.cur) * k(9);
    this.dimCur += (this.dimTo - this.dimCur) * k(3.2); this.focusT.cur += (this.focusT.to - this.focusT.cur) * k(2.2);

    // intro progress
    const it = (t - this.intro.at) / 1000, full = this.intro.kind === "full";
    const cam = full ? easeInOut(clamp01((it - 0.15) / 2.75)) * 0.985 + easeOut(clamp01(it / 3.5)) * 0.015 : 1;
    const reveal = full ? smooth(0.0, 0.7, it) : this.intro.kind === "short" ? smooth(0, 0.5, it) : 1;
    const dataIn = full ? smooth(1.2, 2.3, it) : reveal, nowIn = full ? smooth(1.7, 2.6, it) : reveal;
    this.canvas.style.opacity = String(reveal);

    // camera: starts close on the upper bezel, settles head-on and centred on the slot
    const dist = L.height / L.diameter / Math.tan((FOV * Math.PI) / 360);
    const fa = angleOf(this.focusT.s, this.win), fo = this.focusT.cur;
    this.a.set(-0.42, 0.42, 1.02).lerp(this.b.set(Math.sin(fa) * 0.34 * fo, Math.cos(fa) * 0.34 * fo, dist * (1 - 0.30 * fo)), cam);
    if (cam < 1) this.a.z = 1.02 * Math.pow(dist / 1.02, cam);
    this.camera.position.copy(this.a);
    this.camera.up.set(0.10 * (1 - cam), 1, 0).normalize();
    this.b.set(-0.30, 0.90, 0).lerp(this.a.set(Math.sin(fa) * 0.34 * fo, Math.cos(fa) * 0.34 * fo, 0), cam);
    this.camera.lookAt(this.b);
    const ox = (L.width / 2 - L.cx) * cam, oy = (L.height / 2 - L.cy) * cam;
    this.camera.setViewOffset(L.width, L.height, ox, oy, L.width, L.height);
    this.camera.updateMatrixWorld();

    // 1.5 degrees at most
    this.clock.rotation.set(-this.pointerCur.y * 0.024, this.pointerCur.x * 0.026, 0);
    const drift = this.o.plate ? 0 : Math.sin(t * 0.00012) * 0.10;
    this.scene.environmentRotation.set(this.pointerCur.y * 0.10, -this.pointerCur.x * 0.16 + drift, full ? (1 - easeOut(clamp01(it / 3.2))) * 1.1 : 0);
    (u.uLight.value as Vector2).set(-0.66 + this.pointerCur.x * 0.25, 0.75 + this.pointerCur.y * 0.2);

    // data
    const w = this.win, inWin = now >= w.start && now < w.start + w.span ? 1 : 0;
    const uPx = 2 / (L.diameter * this.dpr) * (full && cam < 1 ? Math.max(0.35, cam) : 1);
    u.uStart.value = w.start; u.uSpan.value = w.span; u.uNow.value = now; u.uNowOn.value = inWin * nowIn; u.uPx.value = uPx; u.uDim.value = this.dimCur;
    u.uSel.value = this.sel.s; u.uSelOn.value = this.sel.cur * (this.sel.s >= w.start && this.sel.s < w.start + w.span ? 1 : 0);
    u.uHover.value = this.hover.s; u.uHoverSpan.value = this.hover.span; u.uHoverOn.value = this.hover.cur; u.uLabelA.value = labelA * (full ? smooth(1.0, 2.1, it) : 1);
    if (!this.o.plate) u.uData.value = full ? smooth(0.2, 1.4, it) : 1;
    const p = this.pips.material.uniforms, scale = (L.height * this.dpr) / (2 * Math.tan((FOV * Math.PI) / 360));
    p.uStart.value = w.start; p.uSpan.value = w.span; p.uNow.value = now; p.uScale.value = scale; p.uSize.value = Math.max(0.026, 9.5 / L.diameter);
    this.pips.visible = !this.o.plate && this.pips.geometry.attributes.aSec?.count > 0 && dataIn > 0.02 && this.dimCur < 0.95;
    // pulse, sweep
    if (this.pulseT) { const q = (t - this.pulseT.at) / this.pulseT.dur; u.uPulse.value = this.pulseT.s; u.uPulseA.value = q >= 1 ? 0 : smooth(0, 0.12, q) * (1 - smooth(0.35, 1, q)) * 1.1; u.uRipple.value = easeOut(q); if (q >= 1) this.pulseT = null; }
    if (this.sweepT) { const q = (t - this.sweepT.at) / this.sweepT.dur, to = angleOf(this.sweepT.to, w); u.uSweep.value = (((to - TAU * (1 - easeInOut(q))) % TAU) + TAU) % TAU; u.uSweepA.value = smooth(0, 0.1, q) * (1 - smooth(1, 1.5, q)) * 1.2; if (q > 1.5) { this.sweepT = null; u.uSweepA.value = 0; } }

    const na = angleOf(now, w); this.needle.rotation.z = -na; this.needle.visible = !this.o.plate && inWin * nowIn > 0.01;
    const no = nowIn * (1 - this.dimCur * 0.75);
    this.needleMats[0].opacity = no; this.needleMats[1].opacity = 0.6 * no; this.tip.material.opacity = 0.85 * no;
    // The inner ring carries one lap a minute, the way a small-seconds hand would.
    const sa = ((now % 60) / 60) * TAU; this.glint.position.set(Math.sin(sa) * 0.705, Math.cos(sa) * 0.705, 0.018); this.glint.material.opacity = 0.5 * no;
    const du = this.dust.material.uniforms; du.uT.value = t / 1000; du.uScale.value = scale;
    this.renderer.render(this.scene, this.camera);
    if (this.o.onFirstFrame) { const f = this.o.onFirstFrame; this.o.onFirstFrame = undefined; f(); }
  }
  /** Render one still at an exact moment. Used to bake the 2D plate. */
  still() { this.intro = { kind: "none", at: 0 }; this.draw(0); }
}
