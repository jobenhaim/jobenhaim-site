import * as THREE from "three";

/*
  Two hero options (switch with the pill at the top of the hero, or ?hero=waves|current):
  - waves:   3D ocean surface made of points; the cursor sends ripples through it
  - current: flat 2D field of short strokes drifting like water currents; they swirl around the cursor
*/

const hero = document.querySelector(".hero");
const glCanvas = document.querySelector(".hero__canvas:not(.hero__canvas--2d)");
const flatCanvas = document.querySelector(".hero__canvas--2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const buttons = [...document.querySelectorAll("[data-hero]")];

/* ---------- Shared pointer (smoothed), with an idle "ghost" so touch screens still see motion ---------- */
const pointer = { x: 0, y: 0, tx: 0, ty: 0, last: -1e9 }; // normalized -1..1
addEventListener("pointermove", (e) => {
  pointer.tx = (e.clientX / innerWidth) * 2 - 1;
  pointer.ty = -((e.clientY / innerHeight) * 2 - 1);
  pointer.last = performance.now();
}, { passive: true });
function stepPointer(t) {
  if (performance.now() - pointer.last > 4000) {
    // nobody is moving the mouse: drift slowly on our own
    pointer.tx = Math.sin(t * 0.21) * 0.55;
    pointer.ty = Math.cos(t * 0.17) * 0.35 - 0.1;
  }
  pointer.x += (pointer.tx - pointer.x) * 0.05;
  pointer.y += (pointer.ty - pointer.y) * 0.05;
}

/* =====================================================================
   OCEAN (WebGL)
   ===================================================================== */
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

function createOcean() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true });
  } catch (e) {
    return null; // no WebGL on this device
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const mouse = new THREE.Vector2();
  const uniforms = {
    uTime: { value: 0 },
    uMouse: { value: mouse },
    uColor: { value: new THREE.Color("#ecebe6") },
    uPixel: { value: renderer.getPixelRatio() },
  };
  const geo = new THREE.PlaneGeometry(34, 34, 230, 230);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: NOISE + /* glsl */ `
      uniform float uTime; uniform vec2 uMouse; uniform float uPixel; varying float vAlpha;
      void main(){
        vec3 p=position;
        float e=snoise(vec3(p.x*0.11,p.z*0.11,uTime*0.10))*0.85;
        e+=sin(p.x*0.32+uTime*0.55)*0.22+sin(p.z*0.45+uTime*0.42)*0.18;
        vec2 m=vec2(uMouse.x*9.0, 3.0-uMouse.y*7.0);
        float d=distance(p.xz,m);
        e+=sin(d*1.5-uTime*2.4)*0.32*exp(-d*0.32);
        p.y+=e;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=uPixel*2.0*(9.0/-mv.z);
        vAlpha=smoothstep(34.0,7.0,-mv.z)*(0.25+0.75*smoothstep(-0.8,1.1,e));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying float vAlpha;
      void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c); if(d>0.5) discard;
        gl_FragColor=vec4(uColor, vAlpha*smoothstep(0.5,0.2,d)); }`,
  });
  scene.add(new THREE.Points(geo, mat));
  camera.position.set(0, 3.0, 10);

  return {
    canvas: glCanvas,
    resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    frame(t) {
      mouse.set(pointer.x, pointer.y);
      uniforms.uTime.value = t;
      camera.position.x += (pointer.x * 0.8 - camera.position.x) * 0.03;
      camera.lookAt(0, 0.2, -3);
      renderer.render(scene, camera);
    },
  };
}

/* =====================================================================
   CURRENT (2D canvas, no WebGL)
   ===================================================================== */
function createCurrent() {
  const ctx = flatCanvas.getContext("2d");
  let w = 0, h = 0, dpr = 1, gap = 24;
  // Per-stick state, eased every frame so nothing ever jumps:
  // px/py = position, ux/uy = current direction (unit vector), kk = current cursor influence, fade = static
  let sticks = null;
  return {
    canvas: flatCanvas,
    resize(nw, nh) {
      w = nw; h = nh; dpr = Math.min(devicePixelRatio, 2);
      flatCanvas.width = w * dpr; flatCanvas.height = h * dpr;
      gap = w < 760 ? 22 : 26;
      const cols = Math.ceil(w / gap), rows = Math.ceil(h / gap), n = cols * rows;
      sticks = { n, px: new Float32Array(n), py: new Float32Array(n), ux: new Float32Array(n), uy: new Float32Array(n), kk: new Float32Array(n), fade: new Float32Array(n) };
      let i = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++, i++) {
          const x = (c + 0.5) * gap, y = (r + 0.5) * gap;
          sticks.px[i] = x; sticks.py[i] = y;
          sticks.ux[i] = 1; sticks.uy[i] = 0;
          // fade toward the bottom-left so the name stays readable
          sticks.fade[i] = 1 - 0.65 * Math.max(0, (y / h - 0.55) / 0.45) * Math.max(0, 1 - x / (w * 0.75));
        }
      }
      sticks.fresh = true;
    },
    frame(t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      const mx = (pointer.x + 1) * 0.5 * w;
      const my = (1 - pointer.y) * 0.5 * h;
      const radius = Math.min(w, h) * 0.28;
      const r2 = radius * radius;
      const ease = sticks.fresh ? 1 : 0.08; // first frame: start already aligned
      sticks.fresh = false;
      const { n, px, py, ux, uy, kk, fade } = sticks;
      for (let i = 0; i < n; i++) {
        const x = px[i], y = py[i];
        // slow flow field, like water moving
        const a = Math.sin(x * 0.0042 + t * 0.32) * 1.3 + Math.cos(y * 0.0055 - t * 0.24) * 1.3 + Math.sin((x + y) * 0.002 + t * 0.1);
        let tx = Math.cos(a), ty = Math.sin(a);
        // around the cursor the strokes curl into a whirl (blend as vectors, never as angles → no wrap-around flips)
        const dx = x - mx, dy = y - my;
        const d2 = dx * dx + dy * dy;
        const d = Math.sqrt(d2) || 1;
        const k = Math.exp(-d2 / r2) * Math.min(1, d / 18); // calm right at the centre where direction is undefined
        let sx = -dy / d, sy = dx / d; // tangent around the cursor
        // a stick has no head or tail: pick whichever tangent sign agrees with the flow
        if (sx * tx + sy * ty < 0) { sx = -sx; sy = -sy; }
        tx += (sx - tx) * k; ty += (sy - ty) * k;
        let tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        // ease the stick toward its target, taking the short way round (sticks are symmetric)
        let cx = ux[i], cy = uy[i];
        if (cx * tx + cy * ty < 0) { tx = -tx; ty = -ty; }
        cx += (tx - cx) * ease; cy += (ty - cy) * ease;
        tl = Math.hypot(cx, cy) || 1; cx /= tl; cy /= tl;
        ux[i] = cx; uy[i] = cy;
        const kv = (kk[i] += (k - kk[i]) * ease);

        const half = (5 + 11 * kv) * 0.5;
        ctx.strokeStyle = `rgba(236,235,230,${(0.16 + 0.7 * kv) * fade[i]})`;
        ctx.lineWidth = 1 + kv * 0.6;
        ctx.beginPath();
        ctx.moveTo(x - cx * half, y - cy * half);
        ctx.lineTo(x + cx * half, y + cy * half);
        ctx.stroke();
      }
    },
  };
}

/* =====================================================================
   Runtime
   ===================================================================== */
const makers = { waves: createOcean, current: createCurrent };
const built = {};
let active = null;
const clock = new THREE.Clock();

function resize() {
  active?.resize(hero.clientWidth, hero.clientHeight);
}

function setConcept(name) {
  if (!makers[name]) name = "waves";
  if (!built[name]) built[name] = makers[name]();
  if (!built[name]) name = "current", built[name] = built[name] || makers.current(); // WebGL missing → 2D fallback
  active = built[name];
  [glCanvas, flatCanvas].forEach((c) => (c.hidden = c !== active.canvas));
  resize();
  buttons.forEach((b) => b.classList.toggle("is-active", b.dataset.hero === name));
  try { localStorage.setItem("hero", name); } catch (e) {}
  const url = new URL(location.href);
  url.searchParams.set("hero", name);
  history.replaceState(null, "", url);
  if (reduced) active.frame(12);
}

buttons.forEach((b) => b.addEventListener("click", () => setConcept(b.dataset.hero)));
addEventListener("resize", resize);

let stored = null;
try { stored = localStorage.getItem("hero"); } catch (e) {}
setConcept(new URLSearchParams(location.search).get("hero") || stored || "waves");

let visible = true;
new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(hero);

if (!reduced) {
  const loop = () => {
    requestAnimationFrame(loop);
    if (!visible || document.hidden) return;
    const t = clock.getElapsedTime();
    stepPointer(t);
    active.frame(t);
  };
  requestAnimationFrame(loop);
}
