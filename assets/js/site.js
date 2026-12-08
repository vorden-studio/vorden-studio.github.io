// VORDEN STUDIO — Lenis on the GSAP ticker, Barba page transitions, per-page init/destroy.
// Contact details: fill these when the user gives them (empty = the channel shows as "soon").
const CONTACT = {
  whatsapp: '972505984098',   // digits only, with country code
  email: 'vordenstudio1@gmail.com',
  instagram: 'https://www.instagram.com/vorden.studio/',
  facebook: 'https://www.facebook.com/1374296162444003',
};
// Where the contact form sends a new lead: straight into the VORDEN owner app.
// The key is the public ("publishable") one; it can only call the one function that adds a lead.
const LEADS = { url: 'https://akjlojmxflzumnqlesin.supabase.co', key: 'sb_publishable_X0wUJtTL2mvhiZ7gskABQQ_DR880MA4' };

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
history.scrollRestoration = 'manual';
gsap.registerPlugin(ScrollTrigger);

const lenis = new Lenis({ lerp: 0.09, anchors: true });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

const isHe = () => document.documentElement.lang === 'he';

/* ---------- film modal (persistent, outside the Barba container) ---------- */
const modal = document.querySelector('.film-modal');
const modalVideo = modal.querySelector('video');
let lastFocus = null;
function openFilm() {
  if (!modalVideo.src) modalVideo.src = modalVideo.dataset.src;
  modal.classList.add('open');
  lastFocus = document.activeElement;
  modal.querySelector('.close').focus();
  lenis.stop();
  modalVideo.currentTime = 0;
  modalVideo.play().catch(() => {});
}
function closeFilm() {
  modal.classList.remove('open');
  modalVideo.pause();
  lenis.start();
  lastFocus?.focus({ preventScroll: true }); lastFocus = null;
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-film]')) { e.preventDefault(); openFilm(); }
  else if (e.target.closest('.film-modal .close') || e.target === modal) closeFilm();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) closeFilm(); });

/* ---------- mobile menu ---------- */
document.querySelector('.menu-btn')?.addEventListener('click', (e) => {
  const open = document.body.classList.toggle('menu-open');
  e.currentTarget.setAttribute('aria-expanded', String(open));
  open ? lenis.stop() : lenis.start();
});
document.querySelectorAll('.mobile-menu a').forEach((a) => a.addEventListener('click', () => {
  document.body.classList.remove('menu-open'); lenis.start();
  document.querySelector('.menu-btn')?.setAttribute('aria-expanded', 'false');
}));

/* ---------- per-page ---------- */
let cleanups = [];

// BlurText port (React Bits): words rise out of blur. Words only, so Hebrew letters stay joined.
function blurText(el, delay = 0) {
  if (el.dataset.split) return;
  el.dataset.split = '1';
  const parts = el.innerHTML.split(/(<br\s*\/?>)/i);
  el.innerHTML = parts.map((p) => /^<br/i.test(p) ? p
    : p.split(/(\s+)/).map((w) => (w.trim() ? `<span class="blur-word">${w}</span>` : w)).join('')).join('');
  const words = el.querySelectorAll('.blur-word');
  if (reduce) return;
  gsap.fromTo(words, { opacity: 0, filter: 'blur(14px)', y: 26 },
    { opacity: 1, filter: 'blur(0px)', y: 0, duration: 1.3, ease: 'expo.out', stagger: 0.07, delay,
      scrollTrigger: el.closest('.hero') ? undefined : { trigger: el, start: 'top 85%' } });
}

function initPage(container) {
  container.querySelectorAll('[data-blur]').forEach((el) => blurText(el, parseFloat(el.dataset.blur) || 0));

  container.querySelectorAll('[data-reveal]').forEach((el) => {
    if (reduce) return;
    gsap.to(el, { opacity: 1, y: 0, duration: 1.2, ease: 'expo.out', delay: parseFloat(el.dataset.reveal) || 0,
      scrollTrigger: el.closest('.hero') ? undefined : { trigger: el, start: 'top 88%' } });
  });

  // hero video: slow parallax + fade on scroll, pause when out of view
  const hero = container.querySelector('.hero');
  if (hero && !reduce) {
    const v = hero.querySelector('video');
    gsap.to(v, { yPercent: 18, scale: 1.08, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onLeave: () => v.pause(), onEnterBack: () => v.play().catch(() => {}) });
    v.play().catch(() => {});
  }

  // card light follows the pointer
  container.querySelectorAll('.card').forEach((c) => {
    const move = (e) => { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`); };
    c.addEventListener('pointermove', move);
    cleanups.push(() => c.removeEventListener('pointermove', move));
  });

  // home opening (AI clip scrubbed by the scroll)
  const introEl = container.querySelector('.intro');
  if (introEl) {
    // the clip starts downloading now, next to the scripts, so the scroll can drive it sooner
    const clip = fetch(introEl.querySelector('video.intro-ai').dataset.src).then((r) => r.blob());
    clip.catch(() => {});
    const mine = cleanups;                                          // a new page replaces this array
    import('./intro.js').then((m) => {
      if (cleanups !== mine || !introEl.isConnected) return;
      cleanups.push(m.mountIntro(introEl, clip));
      ScrollTrigger.refresh();
    }).catch((err) => console.warn('intro not loaded', err));
  }

  // chapter 2: the stone hall (walk in, then the sentences are carved into the wall)
  const hallEl = container.querySelector('.hall');
  if (hallEl) {
    const mine = cleanups;
    import('./hall.js').then((m) => {
      if (cleanups !== mine || !hallEl.isConnected) return;
      cleanups.push(m.mountHall(hallEl));
      ScrollTrigger.refresh();
    }).catch((err) => console.warn('hall not loaded', err));
  }

  // floating stone objects (services): each bobs like the V, its light breathes, and it turns a little with the scroll
  container.querySelectorAll('[data-obj]').forEach((el, i) => {
    const fl = el.querySelector('.svc-float'), glow = el.querySelector('.svc-glow'), pool = el.querySelector('.svc-pool');
    if (reduce) return;                                             // static image, as it is in the CSS
    const side = (el.closest('.flip') ? -1 : 1) * (document.documentElement.dir === 'rtl' ? -1 : 1);
    const c01 = (v) => Math.min(1, Math.max(0, v));
    const out = (v) => 1 - Math.pow(1 - v, 3);
    let p = 0, live = false;
    const st = ScrollTrigger.create({
      trigger: el, start: 'top bottom', end: 'bottom top',
      onUpdate: (s) => { p = s.progress; }, onToggle: (s) => { live = s.isActive; },
    });
    const tick = () => {
      if (!live) return;
      const t = performance.now() / 1000 + i * 1.9;                 // each object on its own phase
      const bob = Math.sin(t * 1.05);                               // -1 up .. +1 down
      const light = Math.sin(t * 0.62 + 1.3) * 0.6 + Math.sin(t * 1.9) * 0.15;
      const e = p - 0.5;                                            // -0.5 entering .. +0.5 leaving
      const arrive = out(c01(p / 0.34));
      const y = bob * innerHeight * 0.012 - e * 70;
      fl.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) rotateY(${(side * e * -24).toFixed(2)}deg) rotateX(${(e * 7).toFixed(2)}deg) scale(${(0.84 + 0.16 * arrive).toFixed(4)})`;
      fl.style.opacity = out(c01(p / 0.2)).toFixed(3);
      glow.style.opacity = (0.2 + light * 0.17).toFixed(3);
      pool.style.opacity = ((0.72 + bob * 0.28) * arrive).toFixed(3);   // brighter as the object comes down to it
      pool.style.transform = `scaleX(${(1 - bob * 0.06).toFixed(4)})`;
    };
    gsap.ticker.add(tick);
    cleanups.push(() => { gsap.ticker.remove(tick); st.kill(); });
  });

  // 3D stone V
  const stoneEl = container.querySelector('.stone-canvas');
  if (stoneEl) {
    import('./stone-v.js').then((m) => {
      if (!stoneEl.isConnected) return;
      const dispose = m.mountStoneV(stoneEl);
      cleanups.push(dispose);
    }).catch((err) => console.warn('3D V not loaded', err));
  }

  // process slider
  const sw = container.querySelector('.process .swiper');
  if (sw) {
    const s = new Swiper(sw, {
      slidesPerView: 1.15, spaceBetween: 16, speed: 900, grabCursor: true,
      navigation: { prevEl: container.querySelector('.p-prev'), nextEl: container.querySelector('.p-next') },
      pagination: { el: container.querySelector('.p-bar'), type: 'progressbar' },
      breakpoints: { 640: { slidesPerView: 2.1, spaceBetween: 20 }, 1024: { slidesPerView: 3.2, spaceBetween: 24 } },
      a11y: { enabled: true },
    });
    cleanups.push(() => s.destroy(true, true));
  }

  // contact channels + form
  container.querySelectorAll('[data-channel]').forEach((a) => {
    const k = a.dataset.channel;
    const val = CONTACT[k];
    if (!val) { a.classList.add('pending'); a.querySelector('small').textContent = isHe() ? 'בקרוב' : 'soon'; return; }
    if (k === 'whatsapp') a.href = `https://wa.me/${val}`;
    else if (k === 'email') { a.href = `mailto:${val}`; a.querySelector('small').textContent = val; }
    else a.href = val;
  });
  const form = container.querySelector('form.lead-form');
  if (form) {
    const button = form.querySelector('button[type="submit"]');
    const onSubmit = (e) => {
      e.preventDefault();
      if (button.disabled) return;
      const d = new FormData(form);
      const note = form.querySelector('.form-note');
      const name = String(d.get('name') || '').trim();
      const phone = String(d.get('phone') || '').trim();
      if (!name || phone.replace(/\D/g, '').length < 7) { note.textContent = isHe() ? 'רק שם וטלפון, ונחזור אליכם.' : 'Just a name and a phone, and we will call back.'; return; }
      const need = d.getAll('need').join(', ');
      const msg = String(d.get('msg') || '').trim();
      const text = isHe()
        ? `היי VORDEN, אני ${name} (${phone}). מעניין אותי: ${need || '-'}. ${msg}`
        : `Hi VORDEN, I'm ${name} (${phone}). Interested in: ${need || '-'}. ${msg}`;
      // If the lead cannot be saved, the visitor still reaches us: a WhatsApp link with the message written.
      const fallback = () => {
        note.textContent = isHe() ? 'משהו השתבש בשליחה. אפשר לשלוח לנו ישר: ' : 'Something went wrong. You can message us directly: ';
        const a = document.createElement('a');
        a.href = CONTACT.whatsapp
          ? `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(text)}`
          : `mailto:${CONTACT.email}?subject=${encodeURIComponent('VORDEN STUDIO')}&body=${encodeURIComponent(text)}`;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = CONTACT.whatsapp ? (isHe() ? 'וואטסאפ' : 'WhatsApp') : (isHe() ? 'אימייל' : 'email');
        note.append(a);
      };
      button.disabled = true;
      note.textContent = isHe() ? 'שולח...' : 'Sending...';
      fetch(`${LEADS.url}/rest/v1/rpc/site_lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: LEADS.key },
        body: JSON.stringify({ name, phone, need, msg, trap: String(d.get('company_site') || '') }),
        keepalive: true,
      })
        .then((r) => (r.ok ? r.json() : false))
        .then((saved) => {
          if (saved !== true) return fallback();
          form.reset();
          note.textContent = isHe() ? 'תודה, קיבלנו. נחזור אליכם בהקדם.' : 'Thank you, we got it. We will be in touch soon.';
        })
        .catch(fallback)
        .finally(() => { button.disabled = false; });
    };
    form.addEventListener('submit', onSubmit);
    cleanups.push(() => form.removeEventListener('submit', onSubmit));
  }

  ScrollTrigger.refresh();
}

function destroyPage() {
  ScrollTrigger.getAll().forEach((st) => st.kill());
  cleanups.forEach((fn) => { try { fn(); } catch (e) {} });
  cleanups = [];
}

function setActiveNav(ns) {
  document.querySelectorAll('.nav a[data-ns], .mobile-menu a[data-ns]').forEach((a) => {
    if (a.dataset.ns === ns) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function updateHead(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  document.title = doc.title;
  ['meta[name="description"]', 'link[rel="canonical"]', 'link[rel="alternate"]', 'meta[property^="og:"]'].forEach((sel) => {
    document.head.querySelectorAll(sel).forEach((n) => n.remove());
    doc.head.querySelectorAll(sel).forEach((n) => document.head.appendChild(n.cloneNode(true)));
  });
  // the language button points at the same page in the other language
  const nl = doc.querySelector('.nav .lang'), ol = document.querySelector('.nav .lang');
  if (nl && ol) ol.setAttribute('href', nl.getAttribute('href'));
}

const curtain = document.querySelector('.curtain');
barba.use(barbaPrefetch);
barba.init({
  preventRunning: true,
  timeout: 6000,
  prevent: ({ el }) => el.classList?.contains('lang') || el.hasAttribute('data-film'),
  transitions: [{
    name: 'stone-curtain',
    once({ next }) {
      setActiveNav(next.namespace);
      initPage(next.container);
      return gsap.from(next.container, { autoAlpha: 0, duration: 1, ease: 'power2.out' });
    },
    leave() {
      lenis.stop();
      if (reduce) return gsap.to(curtain, { scaleY: 1, duration: 0.01 });
      return gsap.to(curtain, { scaleY: 1, transformOrigin: 'bottom', duration: 0.75, ease: 'expo.inOut' });
    },
    // Barba keeps the old page in the document until the new one has entered: take it out of the layout now
    afterLeave({ current }) { destroyPage(); current.container.style.display = 'none'; },
    beforeEnter({ next }) {
      lenis.scrollTo(0, { immediate: true, force: true });
      updateHead(next.html);
      setActiveNav(next.namespace);
      initPage(next.container);
    },
    enter() {
      return gsap.to(curtain, { scaleY: 0, transformOrigin: 'top', duration: reduce ? 0.01 : 0.85, ease: 'expo.inOut' });
    },
    after({ next }) {
      lenis.start();
      ScrollTrigger.refresh();
      next.container.querySelector('h1')?.focus({ preventScroll: true });
    },
  }],
});
