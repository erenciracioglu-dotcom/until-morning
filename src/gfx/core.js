// Renderer, shared uniforms, sky model and the HDR post chain.
import * as THREE from '../../vendor/three.module.js';
import { noise3, clamp, lerp } from '../util.js';
import { DAWN_PAL } from '../regions.js';

const C = (h) => new THREE.Color(h);
export const U = {
  uTime: { value: 0 }, uZen: { value: C(0x0c1546) }, uMid: { value: C(0x3a3c92) }, uHor: { value: C(0xf08a5c) }, uMoonCol: { value: C(0xffe2b8) }, uMoonDir: { value: new THREE.Vector3(0, 0.3, 1).normalize() }, uMoonK: { value: 1 },
  uAcc: { value: C(0xffc06a) }, uSea: { value: C(0x101c4a) }, uFloorHi: { value: C(0xff9a66) }, uRock: { value: C(0x232a5e) }, uTop: { value: C(0x44508e) }, uHatch: { value: C(0xffc880) }, uFogD: { value: 0.0015 }, uDawn: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.25, 0.05, 1).normalize() }, uAurora: { value: 0 },
  uPl: { value: new THREE.Vector3() }, uPlK: { value: 1 }, uKint: { value: 0 }, uEcl: { value: 0 }, uNoise: { value: null }, uPulse: { value: 0 }, uPulseP: { value: new THREE.Vector3() },
};
export const common = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform float uTime,uMoonK,uFogD,uDawn,uAurora,uPlK,uKint,uEcl,uPulse; uniform vec3 uZen,uMid,uHor,uMoonCol,uMoonDir,uAcc,uSea,uFloorHi,uRock,uTop,uHatch,uSunDir,uPl,uPulseP; uniform sampler3D uNoise;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float n3(vec3 p){return textureLod(uNoise,p*.125,0.).r;}
float fb(vec3 p){return n3(p)*.55+n3(p*2.1+3.1)*.28+n3(p*4.3+7.7)*.17;}
vec3 skyBase(vec3 d){float h=d.y;vec3 c=mix(uHor,uMid,smoothstep(-.03,.2,h));c=mix(c,uZen,smoothstep(.08,.62,h));
 c=mix(c,uSea*.55,smoothstep(-.02,-.55,h));float m=max(dot(d,uMoonDir),0.);c+=uMoonCol*uMoonK*(pow(m,6.)*.07+pow(m,48.)*.2);
 float s=max(dot(d,uSunDir),0.);c+=uDawn*(vec3(1.,.42,.18)*pow(s,4.)*.55+vec3(1.,.78,.45)*pow(s,40.)*1.1);return c;}
vec3 fogIt(vec3 c,vec3 wp){vec3 v=wp-cameraPosition;float d=length(v);v/=d;float f=1.-exp(-pow(d*uFogD,1.35));vec3 fc=skyBase(normalize(vec3(v.x,max(v.y,.015),v.z)));
 float lo=smoothstep(24.,-4.,wp.y);c=mix(c,mix(uSea,fc,.3),lo*.7);return mix(c,fc,f);}
`;
const FSQ = new THREE.BufferGeometry(); FSQ.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
export const fsVert = `varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}`;

function noiseTexture(N = 64) {
  const d = new Uint8Array(N * N * N), P = 8, h = new Float32Array(P * P * P * 8); // tileable value-noise fbm
  const oct = (per, seed) => { const g = new Float32Array(per ** 3); let a = seed; for (let i = 0; i < g.length; i++) { a = (Math.imul(a ^ (a >>> 15), 2246822519) + 374761393) | 0; g[i] = ((a ^ (a >>> 13)) >>> 0) / 4294967296; } return (x, y, z) => { x *= per; y *= per; z *= per; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const f = (a, b, c) => g[((i + a) % per) + per * (((j + b) % per) + per * ((k + c) % per))]; return lerp(lerp(lerp(f(0, 0, 0), f(1, 0, 0), u), lerp(f(0, 1, 0), f(1, 1, 0), u), v), lerp(lerp(f(0, 0, 1), f(1, 0, 1), u), lerp(f(0, 1, 1), f(1, 1, 1), u), v), w); }; };
  const o = [oct(8, 11), oct(16, 23), oct(32, 37)]; let i = 0; for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = x / N, b = y / N, c = z / N; d[i++] = clamp(o[0](a, b, c) * 0.6 + o[1](a, b, c) * 0.27 + o[2](a, b, c) * 0.13) * 255; }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export function mat(o) { return new THREE.ShaderMaterial({ uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: common + o.vs, fragmentShader: common + o.fs, transparent: !!o.transparent, depthWrite: o.depthWrite ?? !o.transparent, depthTest: o.depthTest ?? true, blending: o.add ? THREE.CustomBlending : o.blending || THREE.NormalBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, side: o.side ?? THREE.FrontSide }); }

// palettes are blended by hand, so travelling between lands and into the dawn is continuous
const KEYS = [['uZen', 'zen'], ['uMid', 'mid'], ['uHor', 'hor'], ['uMoonCol', 'moon'], ['uAcc', 'acc'], ['uSea', 'sea'], ['uFloorHi', 'floorHi'], ['uRock', 'rock'], ['uTop', 'top'], ['uHatch', 'hatch']], tc = C(0), sun = [C(DAWN_PAL.zen), C(DAWN_PAL.mid), C(DAWN_PAL.hor)], _w = C(0xffe6c8);
export function applyPalette(pal, dawn, eclipse) {
  for (const [u, k] of KEYS) U[u].value.set(pal[k]); U.uFogD.value = pal.fog; U.uAurora.value = pal.aurora * (1 - dawn); U.uMoonDir.value.set(...pal.moonDir).normalize(); U.uMoonK.value = (eclipse ? 0 : 1) * (1 - dawn * 0.75); U.uDawn.value = dawn; U.uKint.value = eclipse ? 1 : 0; U.uEcl.value = eclipse ? 1 - dawn : 0;
  if (dawn > 0) { U.uZen.value.lerp(sun[0], dawn); U.uMid.value.lerp(sun[1], dawn); U.uHor.value.lerp(sun[2], dawn); U.uSea.value.lerp(tc.set(0xc98a9a), dawn * 0.8); U.uFloorHi.value.lerp(tc.set(0xffe2b0), dawn); U.uRock.value.lerp(tc.set(0x5a4a72), dawn * 0.6); U.uTop.value.lerp(tc.set(0xc99a90), dawn * 0.6); U.uMoonCol.value.lerp(_w, dawn); U.uMoonDir.value.lerp(U.uSunDir.value, dawn).normalize(); }
}

export class Gfx {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.autoClear = false; this.r.info.autoReset = false; U.uNoise.value = noiseTexture();
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(72, 1, 0.3, 9000); this.q = 1; this.scale = 1; this.fsScene = new THREE.Scene(); this.fsCam = new THREE.Camera(); this.fsm = new THREE.Mesh(FSQ, null); this.fsm.frustumCulled = false; this.fsScene.add(this.fsm);
    const fs = (f, u) => new THREE.ShaderMaterial({ vertexShader: fsVert, fragmentShader: 'precision highp float;varying vec2 vUv;' + f, uniforms: u, depthTest: false, depthWrite: false });
    this.down = fs(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 s(vec2 o){vec3 c=texture(t,vUv+o*px).rgb;return c.r+c.g+c.b<1e4?clamp(c,0.,60.):vec3(0.);}
      float kw(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b)));}
      void main(){vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0)),f=s(vec2(-2,0)),g=s(vec2(2,0)),h=s(vec2(0,-2)),i=s(vec2(0,2)),j=s(vec2(-2,-2)),k=s(vec2(2,-2)),l=s(vec2(-2,2)),m=s(vec2(2,2));
      vec3 g0=(a+b+c+d)*.25,g1=(j+h+f+e)*.25,g2=(h+k+e+g)*.25,g3=(f+e+l+i)*.25,g4=(e+g+i+m)*.25;vec3 r;
      if(first>.5){float w0=kw(g0)*.5,w1=kw(g1)*.125,w2=kw(g2)*.125,w3=kw(g3)*.125,w4=kw(g4)*.125;r=(g0*w0+g1*w1+g2*w2+g3*w3+g4*w4)/(w0+w1+w2+w3+w4);float br=max(r.r,max(r.g,r.b));r*=smoothstep(.55,1.6,br)*.95+.05;}
      else r=g0*.5+(g1+g2+g3+g4)*.125;gl_FragColor=vec4(r,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = fs(`uniform sampler2D t,lo;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(lo,vUv+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y)));gl_FragColor=vec4(texture(t,vUv).rgb+c/16.*k,1.);}`, { t: { value: null }, lo: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.fin = fs(`uniform sampler2D t,bl;uniform vec2 res;uniform float uT,speed,flash,hurt,letter,fade,sat,bk,lens,lensR,grain;uniform vec3 fadeC,tint;uniform vec2 lensP;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 agx(vec3 v){const mat3 m=mat3(.842479,.0423282,.0423756,.0784336,.878469,.0784336,.0792237,.0791661,.879142);v=m*max(v,1e-6);v=clamp((log2(v)+12.47393)/16.5,0.,1.);vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
        float l=dot(v,vec3(.2126,.7152,.0722));v=pow(v,vec3(1.22))*1.04;v=l+(v-l)*sat;const mat3 n=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(n*v,0.,1.);}
      void main(){vec2 uv=vUv,c=uv-.5;float asp=res.x/res.y;
      if(lens>0.){vec2 q=(uv-lensP)*vec2(asp,1.);float r=length(q);float k=lens*lensR*lensR/(r*r+lensR*lensR*.35);uv-=q/vec2(asp,1.)*k*smoothstep(lensR*6.,lensR*1.1,r)*smoothstep(lensR*1.02,lensR*1.25,r);}
      vec3 col;float e=dot(c,c);if(speed>.01){col=vec3(0.);float n=h(gl_FragCoord.xy+uT);for(int i=0;i<10;i++){float a=(float(i)+n)/10.;vec2 o=c*a*speed*smoothstep(.05,.55,e)*.21;col+=vec3(texture(t,uv-o*1.12).r,texture(t,uv-o).g,texture(t,uv-o*.9).b);}col/=10.;}else col=texture(t,uv).rgb;
      col+=texture(bl,uv).rgb*bk;col*=1.-e*.62;col*=tint;col+=flash*vec3(1.,.86,.6)*(.25+.9*exp(-e*3.));col=agx(col);
      col=mix(col,vec3(.5,.04,.08)*(col.r*.5+.3),hurt*smoothstep(.08,.5,e));col+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*grain;
      float lb=letter*.115;col*=step(lb,vUv.y)*step(lb,1.-vUv.y);col=mix(col,fadeC,fade);gl_FragColor=vec4(col,1.);}`,
      { t: { value: null }, bl: { value: null }, res: { value: new THREE.Vector2() }, uT: { value: 0 }, speed: { value: 0 }, flash: { value: 0 }, hurt: { value: 0 }, letter: { value: 0 }, fade: { value: 0 }, fadeC: { value: C(0) }, tint: { value: new THREE.Vector3(1, 1, 1) }, sat: { value: 1.22 }, bk: { value: 0.12 }, lens: { value: 0 }, lensR: { value: 0.1 }, lensP: { value: new THREE.Vector2(0.5, 0.5) }, grain: { value: 0.028 } });
    this.mips = []; this.fx = this.fin.uniforms;
  }
  resize(w, h, pr) {
    this.r.setPixelRatio(1); const W = Math.max(320, Math.round(w * pr)), H = Math.max(200, Math.round(h * pr)); if (W === this.W && H === this.H) return; this.W = W; this.H = H; this.r.setSize(W, H, false); this.cam.aspect = w / h;
    this.rt?.dispose(); this.mips.forEach((m) => { m.d.dispose(); m.u.dispose(); }); const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: true, samples: this.msaa ?? 4 }); this.mips = []; let a = W, b = H; for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push({ d: new THREE.WebGLRenderTarget(a, b, o), u: new THREE.WebGLRenderTarget(a, b, o), w: a, h: b }); if (Math.min(a, b) < 12) break; } this.fx.res.value.set(W, H);
  }
  pass(m, target) { this.fsm.material = m; this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); }
  render() {
    const r = this.r; r.info.reset(); r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(this.scene, this.cam);
    let src = this.rt.texture, sw = this.W, sh = this.H; const M = this.mips; for (let i = 0; i < M.length; i++) { const u = this.down.uniforms; u.t.value = src; u.px.value.set(1 / sw, 1 / sh); u.first.value = i === 0 ? 1 : 0; this.pass(this.down, M[i].d); src = M[i].d.texture; sw = M[i].w; sh = M[i].h; }
    let lo = M[M.length - 1].d.texture; for (let i = M.length - 2; i >= 0; i--) { const u = this.up.uniforms; u.t.value = M[i].d.texture; u.lo.value = lo; u.px.value.set(1 / M[i + 1].w, 1 / M[i + 1].h); u.k.value = 0.92; this.pass(this.up, M[i].u); lo = M[i].u.texture; }
    this.fx.t.value = this.rt.texture; this.fx.bl.value = lo; this.fx.uT.value = U.uTime.value; this.pass(this.fin, null);
  }
}

// ------------------------------------------------------------------ sky dome
export function makeSky() {
  const m = mat({ side: THREE.BackSide, depthWrite: false, vs: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fs: `varying vec3 vD;
    float ring(vec3 d,vec3 ax,float c,float w){float x=dot(d,ax)-c;float f=fwidth(x);return smoothstep(f*(w+1.),f*w*.4,abs(x));}
    vec3 frameA(vec3 ax){return normalize(cross(ax,abs(ax.y)<.9?vec3(0,1,0):vec3(1,0,0)));}
    float scale(vec3 d,vec3 ax,float c,float dc,float n,float t){float x=dot(d,ax);float in1=step(c,x)*step(x,c+dc);vec3 a=frameA(ax),b=cross(ax,a);float an=(atan(dot(d,b),dot(d,a))+t)/6.28318*n;float f=fwidth(an);if(f>.5)f=.02;float k=abs(fract(an)-.5);float big=step(.5,abs(mod(floor(an),5.)-0.)<.5?1.:0.);float l=smoothstep(.5-f*1.4,.5,k+f*.2);return in1*l*mix(step(x,c+dc*.45),1.,big);}
    vec3 starL(vec3 d,float s,float dens,float sz){vec3 p=d*s,c=floor(p);vec3 r=h33(c);vec3 q=c+.25+r*.5;float D=length(cross(q,d));float b=pow(h13(c+7.),dens);float tw=.75+.25*sin(uTime*(1.+r.x*4.)+r.y*40.);vec3 col=mix(vec3(.65,.78,1.),vec3(1.,.82,.6),r.z);float w=sz*(.5+b);float px=fwidth(p.x)+fwidth(p.y)+fwidth(p.z);w=max(w,px*.5);return col*b*tw*smoothstep(w,0.,D)*step(.02,b);}
    vec3 aurora(vec3 d){if(d.y<.03)return vec3(0.);vec3 a=vec3(0.);float av=0.;float j=h13(vec3(gl_FragCoord.xy,fract(uTime)*17.));for(int i=0;i<26;i++){float f=(float(i)+j)/26.;float t=(.55+f*.8)/(d.y*1.6+.28);vec2 p=d.xz*t;float w=n3(vec3(p*1.1,uTime*.035))*2.-1.;float r=n3(vec3(p*2.9+w*1.7,uTime*.06+3.));float c=1.-abs(r*2.-1.);c=pow(smoothstep(.7,1.,c),2.);float s=.65+.35*n3(vec3(p*26.,uTime*.5));vec3 k=mix(vec3(.08,1.,.55),vec3(.55,.18,1.),smoothstep(.15,.85,f));a+=c*s*k*exp(-f*2.1);}return a*.16*smoothstep(.03,.22,d.y);}
    void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);float up=smoothstep(-.02,.2,d.y),nt=1.-uDawn;
      vec3 N=normalize(vec3(.5,.45,-.32));float b=dot(d,N);float band=exp(-b*b*8.);float f=fb(d*6.+vec3(0,uTime*.004,0));float f2=fb(d*15.+f*2.);float dust=smoothstep(.42,.62,f2);
      vec3 neb=mix(uMid*1.4,uAcc*.55+uHor*.25,smoothstep(.4,.7,f))*band*smoothstep(.32,.72,f)*(1.-.65*dust);c+=neb*.55*up*nt*(1.-uEcl*.4);
      vec3 st=starL(d,60.,20.,.13)*5.+starL(d.zxy+.3,110.,30.,.16)*3.2+starL(d.yzx,210.,18.,.2)*(.06+band*1.7)*(1.-dust*.6);c+=st*up*nt*2.2;
      // the engraved instrument of the night: scales and circles that turn with the hours
      float g=0.;float T=uTime*.012;vec3 a1=normalize(vec3(.35,.85,.4)),a2=normalize(vec3(sin(T)*.7,.55,cos(T)*.7)),a3=normalize(vec3(cos(T*.7+2.)*.8,.35,sin(T*.7+2.)*.8));
      g+=ring(d,a1,.52,.7)+ring(d,a1,.565,.4)+scale(d,a1,.52,.045,180.,T*2.)*.8+ring(d,a2,0.,.6)+ring(d,a2,.022,.3)*.6+scale(d,a2,0.,.022,240.,-T*3.)*.6+ring(d,a3,.25,.4)*.7+ring(d,a3,-.4,.4)*.5;
      c+=uHatch*g*(.16+.1*sin(uTime*.4+d.x*7.))*smoothstep(.02,.3,d.y)*nt;
      if(uMoonK>.01){float m=dot(d,uMoonDir),r=.066;float an=acos(min(m,1.));vec3 ma=normalize(cross(uMoonDir,vec3(0,1,0))),mb=cross(ma,uMoonDir);vec2 q=vec2(dot(d,ma),dot(d,mb))/r;float disc=smoothstep(r,r-.0022,an);float z=sqrt(max(0.,1.-dot(q,q)));float mare=fb(vec3(q*2.2,z)+5.);float cr=fb(vec3(q*6.,z*3.)+1.);vec3 mc=uMoonCol*(1.25-.62*smoothstep(.45,.62,mare)-.25*smoothstep(.5,.7,cr))*(.55+.45*z);c=mix(c,mc*2.1,disc*uMoonK);
        float hr=abs(an-r*1.45);c+=uHatch*uMoonK*(smoothstep(.0016,.0,hr)*.5+smoothstep(.001,.0,abs(an-r*1.62))*.35);float ta=atan(q.y,q.x)/6.28318*48.;c+=uHatch*uMoonK*.45*step(r*1.47,an)*step(an,r*1.6)*smoothstep(.42,.5,abs(fract(ta+uTime*.02)-.5));}
      if(uAurora>.01)c+=aurora(d)*uAurora*.62;
      if(uDawn>.01){float s=dot(d,uSunDir);float an=acos(min(s,1.));c+=vec3(1.,.72,.4)*uDawn*(smoothstep(.075,.066,an)*7.+exp(-an*7.)*.9);float ra=atan(d.y-uSunDir.y,dot(d,normalize(cross(uSunDir,vec3(0,1,0)))));c+=vec3(1.,.6,.35)*uDawn*pow(.5+.5*sin(ra*14.+sin(ra*5.+uTime*.1)*2.),3.)*exp(-an*2.4)*.32;}
      gl_FragColor=vec4(c,1.);}` });
  const g = new THREE.BoxGeometry(2, 2, 2), s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

// ------------------------------------------------------------------ water / cloud floor
export function makeFloor() {
  const g = new THREE.CircleGeometry(7000, 96); g.rotateX(-Math.PI / 2); const lights = Array.from({ length: 12 }, () => new THREE.Vector4()), u = { uKind: { value: 0 }, uLi: { value: lights }, uSteps: { value: 20 } };
  const vs = `varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
  const water = mat({ uniforms: u, vs, fs: `varying vec3 vP;uniform vec4 uLi[12];
    vec2 wav(vec2 p){float t=uTime;vec2 g=vec2(0.);float e=.6;for(int i=0;i<2;i++){vec3 q=vec3(p*(i==0?.05:.17),t*(i==0?.12:.22)+float(i)*4.);float a=n3(q),b=n3(q+vec3(e,0,0)),c=n3(q+vec3(0,e,0));g+=vec2(a-b,a-c)*(i==0?.55:.38);}return g;}
    void main(){vec3 V=vP-cameraPosition;float D=length(V);V/=D;vec2 g=wav(vP.xz)*1./(1.+D*.0035);vec3 N=normalize(vec3(g.x,1.,g.y));vec3 R=reflect(V,N);R.y=abs(R.y);float F=.03+.97*pow(1.-max(dot(-V,N),0.),5.);
      vec3 c=uSea*.35+skyBase(R)*(.12+.88*F);float m=max(dot(R,uMoonDir),0.);c+=uMoonCol*uMoonK*(pow(m,340.)*5.+pow(m,40.)*.22);
      for(int i=0;i<12;i++){if(uLi[i].w<=0.)continue;vec3 L=normalize(uLi[i].xyz-vP);float s=max(dot(R,L),0.);c+=uAcc*uLi[i].w*(pow(s,500.)*4.+pow(s,60.)*.12);}
      float pd=distance(vP,uPl);c+=vec3(1.,.62,.3)*uPlK*exp(-pd*pd*.0012)*.5*(.3+pow(max(dot(R,normalize(uPl-vP)),0.),30.)*3.);
      float con=abs(fract((g.x+g.y)*9.+vP.x*.004)-.5);c+=uHatch*.05*smoothstep(.06,.0,con)*exp(-D*.006);
      float s=max(dot(R,uSunDir),0.);c+=uDawn*vec3(1.,.7,.4)*(pow(s,200.)*5.+pow(s,16.)*.3);
      vec3 fc=skyBase(normalize(vec3(V.x,.012,V.z)));c=mix(c,fc,1.-exp(-pow(D*uFogD*.55,1.7)));gl_FragColor=vec4(c,1.);}` });
  const cloud = mat({ uniforms: u, vs, fs: `varying vec3 vP;uniform float uKind,uSteps;uniform vec4 uLi[12];
    float den(vec3 p){vec3 q=p*vec3(.016,.03,.016)+vec3(uTime*.006,0.,uTime*.004);float a=n3(q)*.62+n3(q*2.7+4.)*.27+n3(q*7.1+uTime*.01)*.13;float h=(p.y+22.)/36.;return smoothstep(0.,.22,a-.26-h*.46);}
    void main(){vec3 V=vP-cameraPosition;float D=length(V);V/=D;float top=12.,bot=-22.;vec3 p=vP;float st=min((top-bot)/max(-V.y,.055),210.)/uSteps;float j=h13(vec3(gl_FragCoord.xy,fract(uTime)*13.));p+=V*st*j;float a=0.;vec3 col=vec3(0.);vec3 L=uMoonDir;
      for(int i=0;i<40;i++){if(float(i)>=uSteps||a>.97)break;float d=den(p);if(d>.003){float l=den(p+L*9.+vec3(0,3.,0));float lit=exp(-l*2.2);float h=clamp((p.y+20.)/30.,0.,1.);vec3 s=mix(uSea*.42,mix(uSea,uFloorHi,.55)*1.05,lit*h);s+=uFloorHi*pow(max(dot(V,L),0.),6.)*lit*.55*uMoonK;
        float pd=distance(p,uPl);s+=vec3(1.,.6,.28)*uPlK*exp(-pd*pd*.0011)*.9*lit;
        for(int k=0;k<12;k++){if(uLi[k].w<=0.)continue;vec3 e=uLi[k].xyz-p;float q=dot(e,e);s+=uAcc*uLi[k].w*lit*900./(q+1800.)*.22;}
        float k2=1.-exp(-d*st*.16);col+=(1.-a)*k2*s;a+=(1.-a)*k2;}p+=V*st;}
      vec3 base=uSea*.3+uEcl*vec3(.5,.06,.02)*smoothstep(.6,.72,n3(vec3(vP.xz*.03,uTime*.05)));col+=(1.-a)*base;vec3 fc=skyBase(normalize(vec3(V.x,.012,V.z)));col=mix(col,fc,1.-exp(-pow(D*uFogD*.55,1.7)));gl_FragColor=vec4(col,1.);}` });
  const m = new THREE.Mesh(g, water); m.frustumCulled = false; m.renderOrder = -5; m.userData = { water, cloud, lights, u }; return m;
}
