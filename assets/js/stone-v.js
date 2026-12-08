// The stone V from the brand mark, live in three.js: two rough stone arms split by a line of light.
// The pointer turns it; it renders only while on screen; mountStoneV() returns a dispose function.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

function noiseTexture(size = 512) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  // layered value noise -> cracked stone
  const rnd = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
  const smooth = (x, y, f, s) => {
    const xi = Math.floor(x * f), yi = Math.floor(y * f), xf = x * f - xi, yf = y * f - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = rnd(xi, yi, s), b = rnd(xi + 1, yi, s), c2 = rnd(xi, yi + 1, s), d = rnd(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c2 - a) * v + (a - b - c2 + d) * u * v;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = x / size, ny = y / size;
    let n = 0, amp = 0.5, f = 6;
    for (let o = 0; o < 5; o++) { n += smooth(nx, ny, f, o) * amp; amp *= 0.5; f *= 2.1; }
    const crack = Math.abs(smooth(nx, ny, 5, 9) + 0.5 * smooth(nx, ny, 11, 7) - 0.75) < 0.01 ? 0.25 : 1;
    const v = Math.max(0, Math.min(255, n * 255 * crack));
    const i = (y * size + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.45, 0.45);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,246,230,1)'); grd.addColorStop(0.25, 'rgba(255,236,205,.45)'); grd.addColorStop(1, 'rgba(255,236,205,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

export function mountStoneV(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0.1, 7.2);

  // stone material
  const bump = noiseTexture();
  const stone = new THREE.MeshStandardMaterial({ color: 0x46464b, roughness: 0.9, metalness: 0.05, bumpMap: bump, bumpScale: 2.2, roughnessMap: bump });

  // left arm outline (the right one is its mirror); inner edge = the slit of light
  const L = [[-1.62, 1.0], [-0.6, 1.0], [-0.045, -1.05], [-0.98, -1.05], [-1.36, 0.08]];
  const makeArm = (pts) => {
    const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.85, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, steps: 1 });
    geo.translate(0, 0, -0.425);
    return geo;
  };
  const group = new THREE.Group();
  const left = new THREE.Mesh(makeArm(L), stone);
  const right = new THREE.Mesh(makeArm(L.map(([x, y]) => [-x, y]).reverse()), stone);
  group.add(left, right);

  // the light inside the V
  const slitMat = new THREE.MeshBasicMaterial({ color: 0xfff6e6, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const slitGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.6, 1.0, 0), new THREE.Vector3(-0.53, 1.0, 0), new THREE.Vector3(0, -1.05, 0),
    new THREE.Vector3(0.6, 1.0, 0), new THREE.Vector3(0.53, 1.0, 0), new THREE.Vector3(0, -1.05, 0),
  ]);
  const slit = new THREE.Mesh(slitGeo, slitMat); group.add(slit);
  const slitFront = slit.clone(); slitFront.position.z = 0.49; group.add(slitFront);
  const slitBack = slit.clone(); slitBack.position.z = -0.49; group.add(slitBack);
  const gtex = glowTexture();
  const glows = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    for (const side of [-1, 1]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gtex, color: 0xffeccd, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.position.set(side * (0.57 * (1 - t)), 1.0 - 2.05 * t, 0.05);
      const sc = 0.55 + t * 0.35; sp.scale.set(sc, sc, 1);
      group.add(sp); glows.push(sp);
    }
  }
  // floor glow under the V
  const floor = new THREE.Sprite(new THREE.SpriteMaterial({ map: gtex, color: 0xffe6c2, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  floor.position.set(0, -1.75, -0.2); floor.scale.set(3.2, 0.5, 1); scene.add(floor);
  scene.add(group);

  // light
  scene.add(new THREE.AmbientLight(0xffffff, 0.12));
  const key = new THREE.DirectionalLight(0xfff3e0, 2.4); key.position.set(-2.5, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfc8ff, 0.5); rim.position.set(3, 1, -3); scene.add(rim);
  const inner = new THREE.PointLight(0xfff0d6, 9, 3.2, 1.6); inner.position.set(0, 0.0, 0.25); group.add(inner);
  const inner2 = new THREE.PointLight(0xfff0d6, 5, 2.4, 1.6); inner2.position.set(0, -0.85, 0.25); group.add(inner2);

  // pointer
  let tx = 0, ty = 0, rx = 0, ry = 0;
  const onMove = (e) => {
    const p = e.touches ? e.touches[0] : e;
    tx = (p.clientX / innerWidth - 0.5) * 2; ty = (p.clientY / innerHeight - 0.5) * 2;
  };
  addEventListener('pointermove', onMove, { passive: true });

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight || w;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  let visible = false, raf = 0;
  const clock = new THREE.Clock();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const t = clock.getElapsedTime();
    rx += (ty * 0.22 - rx) * 0.05; ry += (tx * 0.55 - ry) * 0.05;
    group.rotation.set(rx + Math.sin(t * 0.4) * 0.03, ry + Math.sin(t * 0.25) * 0.12, 0);
    group.position.y = Math.sin(t * 0.6) * 0.05;
    const pulse = 0.85 + Math.sin(t * 1.3) * 0.15;
    inner.intensity = 9 * pulse; slitMat.opacity = 0.8 + 0.2 * pulse;
    glows.forEach((g) => (g.material.opacity = 0.3 * pulse));
    renderer.render(scene, camera);
  };
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) { clock.start(); loop(); }
  });
  io.observe(host);
  host.classList.add('live');

  return () => {
    cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
    removeEventListener('pointermove', onMove);
    scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    bump.dispose(); gtex.dispose(); renderer.dispose(); renderer.domElement.remove();
  };
}
