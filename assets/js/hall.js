// Chapter 2, the stone hall: the scroll scrubs the camera's walk into the hall (AI clip), the clip settles onto the
// sharp still of the bare wall, and then each sentence is cut into the wall, strike by strike, from a real carved
// still: every strike opens one piece of a letter, throws a few chips of the wall's own stone and leaves a small
// cloud of dust hanging. The scroll only says how far the cutting should be; the strikes follow at a chisel's pace.
// mountHall(section) returns a dispose function.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const rnd = (a, b) => a + Math.random() * (b - a);
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

const WALK_END = 0.3;                 // the walk in takes the first 30% of the scroll
const LINES_FROM = 0.33, LINES_TO = 0.985;
const TOP = 0.409868, HEIGHT = 0.219737;   // the strip of the frame the sentences sit in (see ai/build-ch2.ps1)
const PACE = 22;                     // strikes a second inside a letter (smaller bites than before, with rests between letters)
const ROWS = 17;                      // points down the break in the stone
const FLOOR = 0.622;                  // where the wall meets the polished floor, as a part of the frame height

export function mountHall(root) {
  const q = (s) => root.querySelector(s);
  const frame = q('.hall-frame'), clip = q('video.hall-clip'), wall = q('.hall-wall'), cv = q('canvas.hall-dust');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lines = [...root.querySelectorAll('img.hall-line')].map((img) => {
    const el = document.createElement('canvas');           // the letters alone, cut out of the carved still
    el.className = 'hall-line hall-cut'; el.style.left = img.style.left; el.style.width = img.style.width;
    img.after(el);
    return { img, el, left: parseFloat(img.style.left) / 100, width: parseFloat(img.style.width) / 100,
      strikes: null, ends: null, shown: 0, target: 0, wait: 0, drawn: -1,
      rows: new Float32Array(ROWS), from: new Float32Array(ROWS), to: new Float32Array(ROWS), e: 1, dur: 0.1, ya: 0, yb: 1 };
  });
  const span = (LINES_TO - LINES_FROM) / lines.length;

  let P = 0, vidT = -1, blobUrl = null, alive = true, asked = false;
  let puffImg = null, puffCv = null; const chipSprites = [];

  /* ---------- preparing a sentence: keep only the letters, and find where each strike lands ---------- */
  function prepare(l) {
    const cw = l.img.naturalWidth, ch = l.img.naturalHeight;
    const sx = Math.round(l.left * wall.naturalWidth), sy = Math.round(TOP * wall.naturalHeight);
    const a = document.createElement('canvas'); a.width = cw; a.height = ch;
    const ax = a.getContext('2d', { willReadFrequently: true });
    ax.drawImage(l.img, 0, 0); const A = ax.getImageData(0, 0, cw, ch).data;
    ax.clearRect(0, 0, cw, ch); ax.drawImage(wall, sx, sy, cw, ch, 0, 0, cw, ch);
    const B = ax.getImageData(0, 0, cw, ch).data;

    // how much each pixel of the carved still differs from the bare wall: that is the cut
    const m = ax.createImageData(cw, ch), M = m.data;
    const col = new Uint16Array(cw), top = new Uint16Array(cw).fill(ch), bot = new Uint16Array(cw);
    for (let y = 0, i = 0; y < ch; y++) for (let x = 0; x < cw; x++, i += 4) {
      const d = Math.abs((A[i] * 3 + A[i + 1] * 6 + A[i + 2]) - (B[i] * 3 + B[i + 1] * 6 + B[i + 2])) / 10;
      M[i] = M[i + 1] = M[i + 2] = 255; M[i + 3] = 255 * clamp((d - 10) / 24);
      if (d > 36 && A[i + 3] > 200) { col[x]++; if (y < top[x]) top[x] = y; if (y > bot[x]) bot[x] = y; }
    }
    ax.putImageData(m, 0, 0);
    // spread the cut a little so the soft shading round each letter comes along, then keep just that of the still
    const b = document.createElement('canvas'); b.width = cw; b.height = ch; const bx = b.getContext('2d');
    bx.filter = `blur(${Math.round(ch * 0.022)}px)`; for (let k = 0; k < 5; k++) bx.drawImage(a, 0, 0);
    l.el.width = cw; l.el.height = ch; const ex = l.el.getContext('2d');
    ex.drawImage(l.img, 0, 0); ex.globalCompositeOperation = 'destination-in'; ex.drawImage(b, 0, 0);

    // letters = runs of columns with ink in them
    const runs = []; let s = -1, gap = 0;
    for (let x = 0; x <= cw; x++) {
      const ink = x < cw && col[x] >= 3;
      if (ink) { if (s < 0) s = x; gap = 0; } else if (s >= 0 && (++gap > ch * 0.018 || x === cw)) {
        if (x - gap - s > ch * 0.012) runs.push([s, x - gap + 1]); s = -1; gap = 0;
      }
    }
    let y0 = ch, y1 = 0; for (let x = 0; x < cw; x++) if (col[x] >= 3) { y0 = Math.min(y0, top[x]); y1 = Math.max(y1, bot[x]); }
    const inkH = Math.max(8, y1 - y0);
    if (runs.length < 4) { runs.length = 0; for (let x = cw * 0.1; x < cw * 0.9; x += inkH * 0.5) runs.push([x, x + inkH * 0.5]); }
    // strikes go from right to left; a wide letter takes a few
    // a gap clearly wider than the usual one between letters is a space between words
    const gaps = runs.slice(1).map((r, i) => r[0] - runs[i][1]).sort((g1, g2) => g1 - g2);
    const wordGap = Math.max((gaps[gaps.length >> 1] || 0) * 2.2, inkH * 0.16);
    const strikes = [], ends = [0];
    for (let r = runs.length - 1; r >= 0; r--) {
      const [a0, a1] = runs[r], n = Math.max(1, Math.round((a1 - a0) / (inkH * 0.3)));
      const edgeL = r > 0 ? (runs[r - 1][1] + a0) / 2 : a0 - inkH * 0.3;      // middle of the gap to the next letter
      const word = r > 0 && a0 - runs[r - 1][1] > wordGap;                    // this letter closes a word
      for (let k = 0; k < n; k++) {
        const x1 = a1 - (a1 - a0) * k / n, x0 = a1 - (a1 - a0) * (k + 1) / n;
        let t = ch, bt = 0;
        for (let x = Math.floor(x0); x < x1; x++) if (col[x] >= 3) { t = Math.min(t, top[x]); bt = Math.max(bt, bot[x]); }
        if (bt <= t) { t = y0; bt = y1; }
        const lastOf = k === n - 1;
        const jag = lastOf ? Math.min(inkH * 0.1, (a0 - edgeL) * 0.7) : inkH * 0.13;
        strikes.push({ x0: x0 / cw, x1: x1 / cw, y0: t / ch, y1: bt / ch,
          edge: (lastOf ? edgeL : x0) / cw, jag: jag / cw,
          lean: (lastOf ? jag * 0.5 : inkH * 0.2) / cw,                       // the break leans, its top ahead of its foot
          rest: !lastOf || r === 0 ? 1 : word ? 3.2 : 1.7,                    // the breath after it: none inside a letter, one after a letter, a longer one after a word
          pow: k === 0 ? 1.25 : 0.7 + hash(r, k) * 0.35 });                   // the first bite of a letter is the hard one
      }
      ends.push(strikes.length);                                              // how many strikes finish each letter
    }
    l.strikes = strikes; l.ends = ends; snap(l);
  }

  // chips: little shards cut from the picture of the wall itself, lit from the top left
  function makeChips() {
    for (let k = 0; k < 7; k++) {
      const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
      const n = 4 + (k % 3); x.beginPath();
      for (let j = 0; j < n; j++) {
        const an = (j / n) * Math.PI * 2 + hash(k, j) * 0.7, r = 7 + hash(j, k + 9) * 8;
        x[j ? 'lineTo' : 'moveTo'](16 + Math.cos(an) * r, 16 + Math.sin(an) * r * (0.6 + hash(k, 3) * 0.4));
      }
      x.closePath(); x.clip();
      x.drawImage(wall, wall.naturalWidth * (0.2 + hash(k, 1) * 0.6), wall.naturalHeight * (0.42 + hash(k, 2) * 0.16), 60, 60, 0, 0, 32, 32);
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = 'rgba(222,206,180,.3)'; x.fillRect(0, 0, 32, 32);          // freshly broken stone is paler
      const g = x.createLinearGradient(6, 6, 26, 26);
      g.addColorStop(0, 'rgba(255,244,222,.45)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)');
      x.fillStyle = g; x.fillRect(0, 0, 32, 32);
      chipSprites.push(c);
    }
  }

  const ready = (im) => (im.complete && im.naturalWidth ? Promise.resolve() : new Promise((res) => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); }));
  const load = () => {
    if (asked) return; asked = true;
    [wall, ...lines.map((l) => l.img)].forEach((im) => { im.loading = 'eager'; });
    puffImg = new Image(); puffImg.src = new URL('../img/hall-puff.webp', import.meta.url).href;
    ready(wall).then(async () => {
      if (!alive || !wall.naturalWidth) return;
      makeChips();
      for (const l of lines) {                 // one at a time, so the page never stalls
        await ready(l.img); if (!alive) return;
        if (l.img.naturalWidth) prepare(l);
        await new Promise((r) => setTimeout(r, 30));
      }
      draw(P);
    });
    if (reduce) return;
    // the clip is fetched whole into memory a little before the chapter arrives, so scrubbing never waits for the network
    fetch(clip.dataset.src).then((r) => r.blob()).then((b) => {
      if (!alive) return;
      blobUrl = URL.createObjectURL(b); clip.src = blobUrl; clip.load();
    }).catch(() => { clip.src = clip.dataset.src; });
  };
  const onMeta = () => { vidT = -1; draw(P); };
  clip.addEventListener('loadedmetadata', onMeta);

  /* ---------- chips and dust ---------- */
  const cx = cv.getContext('2d'); const chips = [], puffs = [], motes = [];
  let W = 0, H = 0, dpr = 1, dirty = false;
  const size = () => {
    dpr = Math.min(1.5, devicePixelRatio || 1); W = frame.clientWidth; H = frame.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  };
  const gone = (m) => m.o.shown < m.n;                         // the strike that threw it has been undone: it goes quickly
  const floorAt = (y, u) => Math.max(y + 4 * u, H * (FLOOR + rnd(0.004, 0.045)));   // lands a little in front of the wall, never above where it started
  // one blow of the chisel. It works leftwards, so the stone leaves ahead of it: to the left and a little up, then down.
  function burst(l, s, calm = 1) {
    const u = H / 810, pow = s.pow * calm;                       // everything scales with the picture and with the blow
    const fx = (v) => (l.left + l.width * v) * W, fy = (v) => (TOP + HEIGHT * v) * H;
    const o = l, n = l.shown + 1;                                // which strike this is, to know when it is undone
    // the chisel bites at the leading (left) lip of the piece, at one height, not across the whole of it
    const hy = rnd(s.y0, s.y1), hh = (s.y1 - s.y0) * 0.25;
    const px = () => fx(s.x0 + (s.x1 - s.x0) * Math.random() ** 2 * 0.6);
    const py = () => fy(clamp(hy + rnd(-hh, hh), s.y0, s.y1));
    const ang = rnd(0.1, 0.9);                                   // one blow, one direction: radians above the leftward horizontal
    const dir = (spread) => ang + rnd(-spread, spread);
    const nc = Math.round(rnd(3, 6.5) * pow);
    for (let i = 0; i < nc && chips.length < 160; i++) {
      const big = Math.random() ** 2.2;                          // many crumbs, now and then a real shard
      const back = Math.random() < 0.2;                          // a few spit back off the cut face
      const th = dir(0.5), sp = rnd(100, 300) * u * (1 - 0.5 * big) * (back ? -0.45 : 1), y = py();
      chips.push({ o, n, x: px(), y, vx: -Math.cos(th) * sp, vy: -Math.sin(th) * Math.abs(sp),
        g: rnd(1400, 1800) * u, d: rnd(0.9, 1.6) + (1 - big) * 1.2, fl: floorAt(y, u),
        r: rnd(0, 6.28), vr: (Math.random() < 0.5 ? -1 : 1) * rnd(5, 14) * (1 - 0.6 * big),
        s: (3 + 9 * big) * u, k: Math.floor(Math.random() * chipSprites.length), t: 0, life: rnd(1.6, 2.2), b: 0, rest: 0 });
    }
    if (puffs.length < 60 && calm > 0.3) {                       // the kick: a small tight jet of dust off the chisel
      const th = dir(0.3), sp = rnd(80, 170) * u;
      puffs.push({ o, n, x: px(), y: py(), vx: -Math.cos(th) * sp, vy: -Math.sin(th) * sp, d: 4.5, sink: 6 * u,
        r: rnd(0, 6.28), vr: rnd(-0.8, 0.8), s0: rnd(14, 22) * u, s1: rnd(60, 95) * u, k: Math.floor(Math.random() * 3),
        t: 0, life: rnd(0.55, 0.9), a: rnd(0.4, 0.55) * Math.min(1, pow), up: 12 });
    }
    if (puffs.length < 60 && calm > 0.6 && (s.pow > 1.1 || Math.random() < 0.6)) {   // what hangs: slow, sinking towards the floor
      puffs.push({ o, n, x: px() - rnd(0, 14) * u, y: py(), vx: rnd(-26, 4) * u, vy: rnd(-10, 6) * u, d: 1.2, sink: rnd(10, 22) * u,
        r: rnd(0, 6.28), vr: rnd(-0.2, 0.2), s0: rnd(36, 56) * u, s1: rnd(140, 220) * u, k: Math.floor(Math.random() * 3),
        t: 0, life: rnd(2.2, 3.2), a: rnd(0.38, 0.6), up: 4 });
    }
    const nm = Math.round(10 * pow);
    for (let i = 0; i < nm && motes.length < 400; i++) {
      const grit = Math.random() < 0.45;                         // heavy grit goes with the chips, the fine dust hangs
      const th = dir(grit ? 0.6 : 1.1), sp = (grit ? rnd(80, 260) : rnd(10, 70)) * u, y = py();
      motes.push({ o, n, x: px(), y, vx: -Math.cos(th) * sp, vy: -Math.sin(th) * sp,
        g: (grit ? rnd(1000, 1500) : rnd(50, 130)) * u, d: grit ? rnd(1.5, 2.5) : rnd(2.5, 4), fl: floorAt(y, u),
        s: Math.max(0.8, (0.9 + 1.5 * Math.random() ** 2) * u * (grit ? 1.25 : 1)), a: grit ? 0.5 : 0.35,
        t: 0, life: grit ? rnd(0.7, 1.3) : rnd(1.4, 2.6), rest: 0 });
    }
  }
  function paint(dt) {
    const u = H / 810, floorY = H * FLOOR;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    if (!puffCv && puffImg && puffImg.naturalWidth) {            // once: take the smoke sprites a step down from cream towards stone
      puffCv = document.createElement('canvas'); puffCv.width = puffImg.naturalWidth; puffCv.height = puffImg.naturalHeight;
      const p = puffCv.getContext('2d'); p.drawImage(puffImg, 0, 0);
      p.globalCompositeOperation = 'source-atop'; p.fillStyle = 'rgba(112,101,86,.35)'; p.fillRect(0, 0, puffCv.width, puffCv.height);
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const m = puffs[i]; m.t += dt * (gone(m) ? 8 : 1); const k = m.t / m.life;
      if (k >= 1) { puffs.splice(i, 1); continue; }
      const d = Math.exp(-m.d * dt); m.vx *= d; m.vy *= d;       // still air: thrown out fast, then it hangs and sinks slowly
      m.x += m.vx * dt; m.y += (m.vy + m.sink) * dt; m.r += m.vr * dt;
      if (!puffCv) continue;
      const sz = m.s0 + (m.s1 - m.s0) * (1 - Math.pow(1 - k, 2.2));
      if (m.y > floorY - sz * 0.15) m.y = floorY - sz * 0.15;    // dust does not go through the floor
      const near = clamp(1 - (floorY - m.y) / (sz * 0.6));       // close to the floor it flattens and spreads
      cx.globalAlpha = m.a * Math.min(1, k * m.up) * Math.pow(1 - k, 1.5);
      cx.translate(m.x, m.y); cx.scale(1 + near * 0.4, 1 - near * 0.45); cx.rotate(m.r);
      cx.drawImage(puffCv, m.k * 256, 0, 256, 256, -sz / 2, -sz / 2, sz, sz);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    cx.fillStyle = '#cdbda2';
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]; m.t += dt * (gone(m) ? 8 : m.rest ? 2.5 : 1); const k = m.t / m.life;
      if (k >= 1) { motes.splice(i, 1); continue; }
      if (!m.rest) {
        const d = Math.exp(-m.d * dt);
        m.vx *= d; m.vy = m.vy * d + m.g * dt; m.x += m.vx * dt; m.y += m.vy * dt;
        if (m.y >= m.fl) { m.y = m.fl; m.rest = 1; }             // grit lands and stays; it does not fall through the floor
      }
      cx.globalAlpha = m.a * (1 - k); cx.fillRect(m.x, m.y, m.s, m.s);
    }
    for (let i = chips.length - 1; i >= 0; i--) {
      const m = chips[i]; m.t += dt * (gone(m) ? 8 : m.rest ? 1.6 : 1); const k = m.t / m.life;
      if (k >= 1) { chips.splice(i, 1); continue; }
      if (!m.rest) {
        const d = Math.exp(-m.d * dt);
        m.vx *= d; m.vy = m.vy * d + m.g * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.r += m.vr * dt;
        if (m.y >= m.fl && m.vy > 0) {                           // the floor: one dull hop, then it lies there
          m.y = m.fl;
          if (m.b || m.vy < 220 * u) m.rest = 1;
          else { m.b = 1; m.vy *= -rnd(0.16, 0.28); m.vx *= 0.5; m.vr *= 0.35; }
        }
      }
      cx.globalAlpha = Math.min(1, (1 - k) * 3.5);
      cx.translate(m.x, m.y); if (m.rest) cx.scale(1, 0.55);     // lying on the floor, seen at a low angle
      cx.rotate(m.r); const sz = m.s * 2;
      cx.drawImage(chipSprites[m.k], -sz / 2, -sz / 2, sz, sz);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    cx.globalAlpha = 1;
  }

  // where the break rests after k strikes: a slow wander plus a little grit, leaning over the height of the letter
  function edgeAt(l, k, out) {
    if (k <= 0 || k >= l.strikes.length) { out.fill(k <= 0 ? 1.03 : -0.03); return; }
    const s = l.strikes[k - 1], h = Math.max(0.02, s.y1 - s.y0);
    for (let j = 0; j < ROWS; j++) {
      const y = j / (ROWS - 1), f = y * 5, a = Math.floor(f), w = f - a, sm = w * w * (3 - 2 * w);
      const slow = hash(k, a + 20) + (hash(k, a + 21) - hash(k, a + 20)) * sm;
      out[j] = s.edge + ((slow - 0.5) * 1.1 + (hash(k, j) - 0.5) * 0.4) * s.jag + s.lean * (clamp((y - s.y0) / h) - 0.5);
    }
  }
  function aim(l, first, dur) {                 // strikes landed: the break runs to its new place
    const cap = l.strikes[first].x1 + 0.012;    // it starts at the lip of the bite, not out on bare stone
    for (let j = 0; j < ROWS; j++) l.from[j] = Math.min(l.rows[j], cap);
    const s = l.strikes[l.shown - 1]; l.ya = s.y0; l.yb = Math.max(s.y0 + 0.02, s.y1);
    edgeAt(l, l.shown, l.to); l.e = 0; l.dur = dur;
  }
  function snap(l) { edgeAt(l, l.shown, l.to); l.rows.set(l.to); l.e = 1; l.drawn = -1; }   // no motion: back scroll, reduced motion
  // what is cut so far: everything to the right of a ragged break in the stone
  function show(l, dt = 0) {
    if (l.e >= 1 && l.drawn === l.shown) return;
    if (l.e < 1) {
      l.e = Math.min(1, l.e + dt / l.dur);
      for (let j = 0; j < ROWS; j++) {
        const v = clamp((j / (ROWS - 1) - l.ya) / (l.yb - l.ya));           // 0 at the top of the letter, 1 at its foot
        const k = clamp(l.e * 1.5 - v * 0.5);                                // the top opens first, the break runs down
        l.rows[j] = l.from[j] + (l.to[j] - l.from[j]) * (1 - Math.pow(1 - k, 4));   // bites hard, then settles (never past its place)
      }
    }
    if (l.e >= 1) {
      l.drawn = l.shown;
      if (l.shown <= 0) { l.el.style.clipPath = 'inset(0 0 0 100%)'; return; }
      if (l.shown >= l.strikes.length) { l.el.style.clipPath = 'none'; return; }
    }
    const pts = ['100% 0%', '100% 100%'];
    for (let j = ROWS - 1; j >= 0; j--) pts.push(`${(l.rows[j] * 100).toFixed(2)}% ${(j * 100 / (ROWS - 1)).toFixed(2)}%`);
    l.el.style.clipPath = `polygon(${pts.join(',')})`;
  }

  function draw(p) {
    if (reduce) p = 1;                          // reduced motion: the wall with the last sentence, no film
    if (clip.duration) {
      const t = seg(p, 0, WALK_END) * (clip.duration - 0.05);
      if (Math.abs(t - vidT) > 0.02) { clip.currentTime = t; vidT = t; }
    }
    wall.style.opacity = seg(p, WALK_END - 0.02, WALK_END + 0.012).toFixed(3);
    lines.forEach((l, i) => {
      const t = (p - LINES_FROM - i * span) / span;          // 0..1 inside this sentence's part of the scroll
      const last = i === lines.length - 1;
      const on = t > 0 && (t < 1 || last);
      const out = last ? 0 : seg(t, 0.85, 1);                // the stone closes again (the last sentence stays)
      l.el.style.opacity = on && l.strikes ? (1 - out).toFixed(3) : 0;
      // the scroll hands over whole letters, so the chisel always has a phrase to play and never stops half way through one
      l.target = on && l.strikes ? l.ends[Math.round(seg(t, 0.03, 0.5) * (l.ends.length - 1))] : 0;
      if (reduce && l.strikes && l.drawn !== l.target) { l.shown = l.target; snap(l); show(l); }
    });
  }

  const st = ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (s) => { P = s.progress; draw(P); },
  });
  // start fetching when the chapter is about two screens away
  const near = ScrollTrigger.create({ trigger: root, start: 'top 300%', onEnter: load });
  if (root.getBoundingClientRect().top < innerHeight * 3) load();

  addEventListener('resize', size); size();
  let onScreen = false, then = 0;
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) size(); });
  io.observe(root);
  const tick = () => {
    const now = performance.now(), dt = Math.min(0.05, (now - then) / 1000 || 0.016); then = now;
    if (!onScreen || reduce) return;
    for (const l of lines) {
      if (!l.strikes) continue;
      if (l.target < l.shown) { l.shown = l.target; l.wait = 0; snap(l); }   // scrolling back: the stone just closes
      else if (l.target === l.shown) l.wait = Math.max(0, l.wait - dt);      // a rest runs out even while waiting for the scroll
      else if ((l.wait -= dt) <= 0) {
        const first = l.shown;
        const calm = clamp(1 - (l.target - l.shown - 6) / 30);               // 1: strolling, 0: the scroll is racing past
        let guard = 0;
        while (l.wait <= 0 && l.shown < l.target && guard++ < 6) {
          const s = l.strikes[l.shown], lag = l.target - l.shown;
          if (W && calm > 0.05) burst(l, s, calm);                           // before shown moves on: the debris remembers its strike
          l.shown++;
          const beat = rnd(0.82, 1.22) * (1 + (s.rest - 1) * calm);          // taps inside a letter, a breath after it, a longer one after a word
          l.wait += beat / (PACE + Math.max(0, lag - 8) * 2.5);              // far behind the scroll: hurry up
        }
        aim(l, first, 0.06 + 0.08 * calm);                                   // in a hurry the break moves faster too
      }
      show(l, dt);
    }
    const busy = chips.length + puffs.length + motes.length;
    if (busy || dirty) { paint(dt); dirty = busy > 0; }
  };
  gsap.ticker.add(tick);
  draw(0);

  return () => {
    alive = false;
    gsap.ticker.remove(tick); st.kill(); near.kill(); io.disconnect();
    removeEventListener('resize', size); clip.removeEventListener('loadedmetadata', onMeta);
    clip.removeAttribute('src'); clip.load();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    lines.forEach((l) => l.el.remove());
  };
}
