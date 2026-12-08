// Home opening: the AI clip of the stone V shattering is scrubbed by the scroll, three.js dust +
// sparks float on top, the camera flies through floating captions into white, and the site arrives.
// mountIntro(section) returns a dispose function (called by Barba's destroyPage).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function mountIntro(root, clip) {   // clip: optional promise of the clip's Blob, started early by site.js
  const q = (s) => root.querySelector(s);
  const scene = q('.intro-scene'), ai = q('video.intro-ai'), white = q('.intro-white'), dark = q('.intro-dark');
  const arrive = q('.intro-arrive'), hint = q('.intro-hint');
  const caps = [...root.querySelectorAll('.cap')].map((el) => ({ el, z: +el.dataset.z, x: +el.dataset.x, y: +el.dataset.y }));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let P = 0, opening = 0, vidT = -1, blobUrl = null, alive = true;

  // whole clip into memory first, so scrubbing never waits for the network
  (clip || fetch(ai.dataset.src).then((r) => r.blob())).then((b) => {
    if (!alive) return;
    blobUrl = URL.createObjectURL(b); ai.src = blobUrl; ai.load();
  }).catch(() => { ai.src = ai.dataset.src; });
  const onMeta = () => { vidT = -1; draw(P); };
  ai.addEventListener('loadedmetadata', onMeta);

  function draw(p) {
    if (reduce) p = 1;                       // reduced motion: no scroll film, the title and buttons are simply there
    const o = seg(p, 0.04, 0.74); opening = seg(p, 0.14, 0.55);
    if (ai.duration) {
      const t = o * (ai.duration - 0.05);
      if (Math.abs(t - vidT) > 0.02) { ai.currentTime = t; vidT = t; }
    }
    scene.style.transform = `scale(${1 + easeIO(seg(p, 0.66, 0.78)) * 0.5})`;

    const cam = ease(seg(p, 0.02, 0.74)) * 2900;
    for (const c of caps) {
      const z = c.z + cam;
      const vis = clamp((z + 820) / 380) * clamp(1 - (z - 80) / 260);   // nothing but the first caption at rest
      const blur = z > 0 ? z / 30 : Math.max(0, -z - 900) / 120;
      c.el.style.opacity = vis.toFixed(3);
      c.el.style.filter = `blur(${blur.toFixed(1)}px)`;
      c.el.style.transform = `translate(-50%, -50%) translate3d(${c.x}vw, ${c.y}vh, ${z}px)`;
    }
    // into white, then the white settles into the dark of the site, and the title lands
    white.style.opacity = easeIO(seg(p, 0.64, 0.78)) * (1 - easeIO(seg(p, 0.8, 0.92)));
    dark.style.opacity = easeIO(seg(p, 0.8, 0.92));
    const a = ease(seg(p, 0.86, 0.98));
    arrive.style.opacity = a;
    arrive.style.transform = `translateY(${(1 - a) * 40}px)`;
    arrive.style.pointerEvents = a > 0.5 ? 'auto' : 'none';
    hint.style.opacity = 1 - seg(p, 0, 0.05);
  }

  const st = ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (s) => { P = s.progress; draw(P); },
  });
  draw(0);
  // keyboard: the hero buttons are invisible until the end of the opening, so focusing one jumps there
  const onFocus = (e) => { if (e.target.closest('a') && arrive.style.pointerEvents === 'none') window.scrollTo(0, st.end); };
  arrive.addEventListener('focusin', onFocus);

  /* three.js: dust + sparks (skipped quietly where WebGL is not available) */
  const canvas = q('canvas.intro-fx');
  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false }); } catch (e) {}
  renderer?.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const s3 = new THREE.Scene();
  const cam3 = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
  cam3.position.z = 10;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.3, 'rgba(255,240,215,.6)'); rg.addColorStop(1, 'rgba(255,240,215,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const dot = new THREE.CanvasTexture(c);

  // a few motes of dust drifting slowly on a soft air current (each has its own phase and speed)
  const DUST = reduce ? 0 : 70;
  const dGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(DUST * 3), dVel = new Float32Array(DUST * 3), dPh = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dPos[i * 3] = (Math.random() - 0.5) * 20; dPos[i * 3 + 1] = (Math.random() - 0.5) * 12; dPos[i * 3 + 2] = Math.random() * 16 - 10;
    dVel[i * 3] = 0.0012 + Math.random() * 0.0018; dVel[i * 3 + 1] = 0.0006 + Math.random() * 0.0012; dPh[i] = Math.random() * 6.28;
  }
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const dMat = new THREE.PointsMaterial({ size: 0.045, map: dot, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xf2e6d2 });
  s3.add(new THREE.Points(dGeo, dMat));

  const SPARK = reduce ? 0 : 400;
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(SPARK * 3), sVel = new Float32Array(SPARK * 3), sLife = new Float32Array(SPARK);
  for (let i = 0; i < SPARK; i++) sPos[i * 3 + 2] = -999;
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const sMat = new THREE.PointsMaterial({ size: 0.07, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0 });
  s3.add(new THREE.Points(sGeo, sMat));
  let next = 0;
  const emit = (n) => {
    for (let k = 0; k < n && SPARK; k++) {
      const i = next; next = (next + 1) % SPARK;
      const t = Math.random(), side = Math.random() < 0.5 ? -1 : 1;
      sPos[i * 3] = side * (1 - t) * 1.4 * (0.3 + opening); sPos[i * 3 + 1] = 2.2 - t * 4.2; sPos[i * 3 + 2] = 0.5;
      const sp = 0.03 + Math.random() * 0.09;
      sVel[i * 3] = side * sp * (0.6 + Math.random()); sVel[i * 3 + 1] = (Math.random() - 0.3) * 0.06; sVel[i * 3 + 2] = Math.random() * 0.08;
      sLife[i] = 1;
    }
  };
  const resize = () => { renderer?.setSize(innerWidth, innerHeight, false); cam3.aspect = innerWidth / innerHeight; cam3.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  let lastP = 0, onScreen = true;
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; });
  io.observe(root);
  // idle: until the first scroll the V floats up and down forever and its light breathes.
  // As the scroll starts the V settles back to rest, then the layers fade onto the identical clip frame.
  const idle = q('.intro-idle'), floatEl = q('.idle-float'), floorEl = q('.idle-floor'), bloomEl = q('.idle-bloom');
  let idleShown = true;
  const idleTick = () => {
    const show = 1 - seg(P, 0.02, 0.035);
    if (show <= 0) { if (idleShown) { idle.style.visibility = 'hidden'; idleShown = false; } return; }
    if (!idleShown) { idle.style.visibility = ''; idleShown = true; }
    const k = reduce ? 0 : 1 - easeIO(seg(P, 0, 0.02));          // float strength
    const t = performance.now() / 1000;
    const bob = Math.sin(t * 1.05);                               // -1 up .. +1 down, ~6 s cycle
    const y = bob * innerHeight * 0.014 * k;
    const light = Math.sin(t * 0.62 + 1.3) * 0.6 + Math.sin(t * 1.9) * 0.15;   // slow, slightly irregular
    idle.style.opacity = show;
    floatEl.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) rotate(${(Math.sin(t * 0.7) * 0.22 * k).toFixed(3)}deg)`;
    floatEl.style.filter = `brightness(${(1 + light * 0.07 * k).toFixed(3)})`;
    // every extra goes to zero with k, so at rest the layers equal clip frame 0 exactly and the swap is invisible
    bloomEl.style.opacity = (k * (0.3 + light * 0.3)).toFixed(3);
    // the pool of light on the floor: full when the V comes down to it, weaker when it rises
    floorEl.style.opacity = (1 - k * 0.32 * (0.5 - 0.5 * bob)).toFixed(3);   // (no transform here: phones position this image with one)
  };

  const tick = () => {
    if (!onScreen || P >= 0.95) return;
    idleTick();
    if (reduce || !renderer) return;         // nothing to draw: the canvas stays empty
    cam3.position.z = 10 - ease(seg(P, 0.02, 0.8)) * 14;
    const tt = performance.now() / 1000;
    for (let i = 0; i < DUST; i++) {
      const ph = dPh[i];
      dPos[i * 3] += dVel[i * 3] + Math.sin(tt * 0.35 + ph) * 0.0022;
      dPos[i * 3 + 1] += dVel[i * 3 + 1] * Math.sin(tt * 0.22 + ph * 1.7) + 0.0004;
      if (dPos[i * 3] > 10) dPos[i * 3] = -10;
      if (dPos[i * 3 + 1] > 6) dPos[i * 3 + 1] = -6; else if (dPos[i * 3 + 1] < -6) dPos[i * 3 + 1] = 6;
      if (dPos[i * 3 + 2] > cam3.position.z) dPos[i * 3 + 2] -= 16;
    }
    dGeo.attributes.position.needsUpdate = true;
    dMat.opacity = 0.28 * (1 - seg(P, 0.68, 0.78));
    const speed = Math.abs(P - lastP) * 600; lastP = P;
    if (opening > 0.01 && opening < 0.98) emit(Math.min(10, Math.round(1 + speed * 5)));
    for (let i = 0; i < SPARK; i++) {
      if (sLife[i] <= 0) continue;
      sVel[i * 3 + 1] -= 0.0016;
      sPos[i * 3] += sVel[i * 3]; sPos[i * 3 + 1] += sVel[i * 3 + 1]; sPos[i * 3 + 2] += sVel[i * 3 + 2];
      sLife[i] -= 0.012; if (sLife[i] <= 0) sPos[i * 3 + 2] = -999;
    }
    sGeo.attributes.position.needsUpdate = true;
    sMat.opacity = 1 - seg(P, 0.66, 0.76);
    renderer.render(s3, cam3);
  };
  gsap.ticker.add(tick);

  return () => {
    alive = false;
    gsap.ticker.remove(tick); st.kill(); io.disconnect();
    removeEventListener('resize', resize); ai.removeEventListener('loadedmetadata', onMeta);
    arrive.removeEventListener('focusin', onFocus);
    ai.removeAttribute('src'); ai.load();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    dGeo.dispose(); sGeo.dispose(); dMat.dispose(); sMat.dispose(); dot.dispose(); renderer?.dispose();
  };
}
