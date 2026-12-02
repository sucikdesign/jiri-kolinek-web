/* Jiří Kolínek — landing page interactions (vanilla, no dependencies) */
(() => {
  'use strict';

  const doc = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let vh = window.innerHeight;
  let vw = window.innerWidth;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => 1 - Math.pow(1 - t, 3);

  /* ------------------------------------------------------------------
     Theme: light / dark. Follows the device until the visitor picks one;
     the choice is remembered. Other modules listen for 'themechange'.
     ------------------------------------------------------------------ */
  const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
  const store = {
    get() { try { return localStorage.getItem('jk-theme'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem('jk-theme', v); } catch (e) { /* private mode */ } }
  };
  const currentTheme = () => doc.getAttribute('data-theme') || (darkMQ.matches ? 'dark' : 'light');
  const themeMetas = $$('meta[name="theme-color"]');
  const syncTheme = () => {
    const t = currentTheme();
    doc.classList.toggle('is-dark', t === 'dark');
    $$('.theme-toggle').forEach(b => {
      b.setAttribute('aria-label', t === 'dark' ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim');
      b.setAttribute('aria-pressed', String(t === 'dark'));
    });
    if (doc.hasAttribute('data-theme')) themeMetas.forEach(m => m.setAttribute('content', t === 'dark' ? '#1a1a1a' : '#efeadb'));
    document.dispatchEvent(new CustomEvent('themechange', { detail: t }));
  };
  let themeAnimT;
  $$('.theme-toggle').forEach(b => b.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    if (!reduce.matches) { doc.classList.add('theme-anim'); clearTimeout(themeAnimT); themeAnimT = setTimeout(() => doc.classList.remove('theme-anim'), 650); }
    doc.setAttribute('data-theme', next);
    store.set(next);
    syncTheme();
  }));
  darkMQ.addEventListener?.('change', () => { if (!store.get()) { doc.removeAttribute('data-theme'); syncTheme(); } });
  syncTheme();

  /* ------------------------------------------------------------------
     Load choreography + intro
     1. plain screen in the theme colour, Jiří's signature draws itself
     2. "ROSTEME SPOLU" rises in the centre at 60 % of its hero size
     3. it glides and grows into its hero position while the screen
        dissolves into the gradient
     4. on landing, the portrait and the rest of the hero come in
     ------------------------------------------------------------------ */
  const intro = $('.intro');
  const waitFor = imgs => Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); })));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const reveal = () => {
    doc.classList.add('bg-in', 'is-loaded');
  };

  const runIntro = async () => {
    if (!intro || reduce.matches) {
      if (intro) intro.remove();
      doc.classList.remove('intro-active');
      await waitFor($$('.hero img'));
      requestAnimationFrame(reveal);
      return;
    }
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);

    // signature clone with its own mask id
    const src = $('[data-signature]');
    const sig = src.cloneNode(true);
    sig.removeAttribute('data-signature');
    sig.setAttribute('aria-hidden', 'true');
    sig.querySelector('mask').id = 'introSigMask';
    sig.querySelector('.sig__ink').setAttribute('mask', 'url(#introSigMask)');
    $('.intro__sig', intro).appendChild(sig);
    const pens = $$('.sig__pen path', sig).map(p => { const len = p.getTotalLength(); p.style.strokeDasharray = `${len} ${len}`; p.style.strokeDashoffset = len; p.style.visibility = 'hidden'; return { p, len }; });
    let total = 0; pens.forEach(o => { o.start = total; total += o.len; });

    let skipped = false;
    const skip = () => { skipped = true; };
    intro.addEventListener('click', skip);
    window.addEventListener('keydown', skip, { once: true });

    const tween = (dur, fn, curve = easeInOut) => new Promise(res => {
      const t0 = performance.now();
      const tick = now => {
        const p = skipped ? 1 : clamp((now - t0) / dur);
        fn(curve(p));
        p < 1 ? requestAnimationFrame(tick) : res();
      };
      requestAnimationFrame(tick);
    });

    await Promise.all([waitFor($$('.hero img')), document.fonts ? document.fonts.ready : null]);
    intro.classList.add('is-ready');
    await sleep(skipped ? 0 : 250);

    // 1 — signature
    await tween(1700, p => {
      const drawn = p * total;
      for (const o of pens) {
        const local = clamp((drawn - o.start) / o.len);
        o.p.style.strokeDashoffset = o.len * (1 - local);
        // round caps of an empty dash still paint a dot in Safari: hide until it starts drawing
        o.p.style.visibility = local > 0 ? '' : 'hidden';
      }
    });
    if (!skipped) await sleep(250);
    intro.classList.add('is-sig-out');

    // 2 — name rises in the centre at 60 % of its hero size
    const name = $('.intro__name', intro);
    const target = $('.hero__headline').getBoundingClientRect();
    Object.assign(name.style, { left: target.left + 'px', top: target.top + 'px', width: target.width + 'px' });
    const dx = window.innerWidth / 2 - (target.left + target.width / 2);
    const dy = window.innerHeight / 2 - (target.top + target.height / 2);
    const S = 0.6;
    name.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${S})`;
    if (!skipped) await sleep(300);
    intro.classList.add('is-name-in');
    if (!skipped) await sleep(1050);

    // 3 — glide into place while the screen dissolves into the gradient
    doc.classList.add('bg-in');
    intro.classList.add('is-bg-out');
    await tween(1350, p => {
      const s = S + (1 - S) * p;
      name.style.transform = `translate3d(${dx * (1 - p)}px, ${dy * (1 - p)}px, 0) scale(${s})`;
    }, t => t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);

    // 4 — hand over to the real headline, bring in the rest of the hero
    doc.classList.add('intro-done');
    requestAnimationFrame(() => {
      reveal();
      doc.classList.remove('intro-active');
      requestAnimationFrame(() => intro.remove());
    });
    window.removeEventListener('keydown', skip);
  };
  runIntro().catch(() => { if (intro) intro.remove(); doc.classList.remove('intro-active'); reveal(); });
  setTimeout(() => { if (!doc.classList.contains('is-loaded')) { if (intro) intro.remove(); doc.classList.remove('intro-active'); reveal(); } }, 9000); // safety net

  /* ------------------------------------------------------------------
     Split statement / quote text into words (keeps inline markup)
     ------------------------------------------------------------------ */
  const words = [];
  $$('[data-words]').forEach(el => {
    const walk = node => {
      Array.from(node.childNodes).forEach(child => {
        if (child.nodeType === 3) {
          const parts = child.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const s = document.createElement('span');
            s.className = 'w';
            s.textContent = p;
            frag.appendChild(s);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && !child.hasAttribute('aria-hidden')) {
          walk(child);
        }
      });
    };
    walk(el);
    words.push({ el, list: $$('.w', el) });
  });

  /* ------------------------------------------------------------------
     Reveal on enter
     ------------------------------------------------------------------ */
  // clipped elements ([data-mask]) are observed through their parent,
  // because a fully clipped box never reports as intersecting
  const ioMap = new Map();
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        (ioMap.get(e.target) || [e.target]).forEach(t => t.classList.add('is-in'));
        io.unobserve(e.target);
      }
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });
  $$('[data-reveal], [data-rule], [data-inview]').forEach(el => io.observe(el));
  $$('[data-mask]').forEach(el => {
    const host = el.parentElement;
    ioMap.set(host, [...(ioMap.get(host) || []), el]);
    io.observe(host);
  });

  /* ------------------------------------------------------------------
     Header: solid after hero, hide on fast scroll down
     ------------------------------------------------------------------ */
  const header = $('#header');
  const hero = $('.hero');
  let lastY = window.scrollY;

  /* ------------------------------------------------------------------
     Mobile menu
     ------------------------------------------------------------------ */
  const toggle = $('.menu-toggle');
  const menu = $('#menu');
  const setMenu = open => {
    doc.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-hidden', String(!open));
    $('.menu-toggle__label', toggle).textContent = open ? 'Zavřít' : 'Menu';
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) header.classList.remove('is-hidden');
  };
  toggle.addEventListener('click', () => setMenu(!doc.classList.contains('menu-open')));
  $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && doc.classList.contains('menu-open')) { setMenu(false); toggle.focus(); } });

  /* ------------------------------------------------------------------
     Active nav link
     ------------------------------------------------------------------ */
  const navLinks = $$('.nav a');
  const sections = navLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const navIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      navLinks.forEach(a => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + e.target.id)));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach(s => navIO.observe(s));

  /* ------------------------------------------------------------------
     Story: sticky year follows the active chapter
     ------------------------------------------------------------------ */
  const yearTrack = $('.story__year-track');
  const chapters = $$('[data-chapter]');
  const chIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const i = +e.target.dataset.chapter;
      chapters.forEach(c => c.classList.toggle('is-active', c === e.target));
      if (yearTrack) yearTrack.style.transform = `translateY(${-i * 0.8}em)`;
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  chapters.forEach(c => chIO.observe(c));

  /* ------------------------------------------------------------------
     Counters
     ------------------------------------------------------------------ */
  const countIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      countIO.unobserve(e.target);
      const el = e.target;
      const to = +el.dataset.count;
      if (reduce.matches) { el.textContent = to; return; }
      const t0 = performance.now();
      const dur = 1600;
      const tick = now => {
        const p = clamp((now - t0) / dur);
        el.textContent = Math.round(ease(p) * to);
        if (p < 1) requestAnimationFrame(tick);
      };
      el.textContent = '0';
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach(el => countIO.observe(el));

  /* ------------------------------------------------------------------
     Signature: stroke-drawing scrubbed by scroll
     ------------------------------------------------------------------ */
  const sig = $('[data-signature]');
  let pens = [];
  let penTotal = 0;
  if (sig) {
    pens = $$('.sig__pen path', sig).map(p => {
      const len = p.getTotalLength();
      p.style.strokeDasharray = `${len} ${len}`;
      p.style.strokeDashoffset = len;
      p.style.visibility = 'hidden';
      return { p, len, start: 0 };
    });
    pens.forEach(o => { o.start = penTotal; penTotal += o.len; });
  }
  let sigLast = -1;
  const drawSignature = progress => {
    if (!pens.length || Math.abs(progress - sigLast) < 0.0005) return;
    sigLast = progress;
    const drawn = progress * penTotal;
    for (const o of pens) {
      const local = clamp((drawn - o.start) / o.len);
      o.p.style.strokeDashoffset = o.len * (1 - local);
      o.p.style.visibility = local > 0 ? '' : 'hidden';
    }
  };

  /* ------------------------------------------------------------------
     Chart tooltip
     ------------------------------------------------------------------ */
  const tip = $('#chart-tip');
  const showTip = (seg, x, y) => {
    tip.innerHTML = `<b>${seg.dataset.val} %</b>${seg.dataset.name}, ${seg.dataset.year}`;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
    tip.classList.add('is-on');
  };
  $$('.chart__seg').forEach(seg => {
    seg.addEventListener('pointermove', e => showTip(seg, e.clientX, e.clientY));
    seg.addEventListener('pointerleave', () => tip.classList.remove('is-on'));
    seg.addEventListener('focus', () => { const r = seg.getBoundingClientRect(); showTip(seg, r.left + r.width / 2, r.top); });
    seg.addEventListener('blur', () => tip.classList.remove('is-on'));
  });
  window.addEventListener('scroll', () => tip.classList.remove('is-on'), { passive: true });

  /* ------------------------------------------------------------------
     Chart: percentage labels count up as the bars grow
     ------------------------------------------------------------------ */
  const chart = $('#chart');
  if (chart) {
    const labels = $$('.chart__seg', chart).map(seg => ({ seg, el: seg.querySelector('span'), to: parseFloat(seg.dataset.val.replace(',', '.')) }));
    const chartIO = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      chartIO.disconnect();
      if (reduce.matches) return;
      labels.forEach(l => { l.el.textContent = '0 %'; });
      const t0 = performance.now();
      const tick = now => {
        let running = false;
        labels.forEach(l => {
          const r = +getComputedStyle(l.seg).getPropertyValue('--r') || 0;
          const p = clamp((now - t0 - 150 - r * 140) / 1300);
          if (p < 1) running = true;
          l.el.textContent = Math.round(ease(p) * l.to) + ' %';
        });
        if (running) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { rootMargin: '0px 0px -12% 0px' });
    chartIO.observe(chart);
  }

  /* ------------------------------------------------------------------
     Ecosystem: measure edges for draw-in
     ------------------------------------------------------------------ */
  $$('.eco__svg .edge').forEach(p => p.style.setProperty('--len', Math.ceil(p.getTotalLength())));
  const killSMIL = () => $$('.eco__svg animateMotion').forEach(a => a.closest('rect').remove());
  if (reduce.matches) killSMIL();

  /* ------------------------------------------------------------------
     Scroll-driven frame (parallax, hero, words, signature, steps)
     ------------------------------------------------------------------ */
  const heroBg = $('[data-hero="bg"]');
  const heroCopy = $('.hero__copy');
  const heroPortrait = $('[data-hero="portrait"]');
  const parallax = $$('[data-parallax]').map(el => ({ el, k: parseFloat(el.dataset.parallax) || 0 }));
  const steps = $('[data-steps]');
  const stepEls = steps ? $$('.step', steps) : [];
  const stepBar = steps ? $('.steps__progress i', steps) : null;
  const vision = $('.vision');

  const progressOf = (el, startAt = 1, endAt = 0) => {
    // 0 when el top hits startAt*vh, 1 when it hits endAt*vh
    const r = el.getBoundingClientRect();
    return clamp((startAt * vh - r.top) / ((startAt - endAt) * vh));
  };

  let ticking = false;
  const frame = () => {
    ticking = false;
    const y = window.scrollY;
    const motion = !reduce.matches;

    // header state
    const heroH = hero.offsetHeight;
    header.classList.toggle('is-solid', y > heroH - 80);
    if (!doc.classList.contains('menu-open')) {
      header.classList.toggle('is-hidden', y > heroH && y > lastY + 4);
      if (y < lastY - 4) header.classList.remove('is-hidden');
    }
    lastY = y;

    // hero: layered parallax while the sheet slides over it
    if (motion && y < heroH * 1.1) {
      const p = clamp(y / heroH);
      heroBg.style.transform = `translate3d(0, ${p * 12}%, 0) scale(${1 + p * 0.08})`;
      if (heroCopy) heroCopy.style.transform = `translate3d(0, ${p * -22}vh, 0)`;
      heroPortrait.style.transform = `translate3d(0, ${p * 5}vh, 0) scale(${1 - p * 0.03})`;
    }

    // generic parallax
    if (motion) {
      for (const { el, k } of parallax) {
        const r = el.parentElement.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        const centre = r.top + r.height / 2 - vh / 2;
        el.style.transform = `translate3d(0, ${centre * k}px, 0)`;
      }
    }

    // word-by-word opacity scrub
    for (const { el, list } of words) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      const p = motion ? clamp((vh * 0.88 - r.top) / (r.height + vh * 0.38)) : 1;
      const lit = p * list.length * 1.15;
      list.forEach((w, i) => { w.style.setProperty('--o', (0.14 + 0.86 * clamp(lit - i)).toFixed(3)); });
    }

    // signature
    if (sig) {
      if (!motion) drawSignature(1);
      else {
        const r = sig.getBoundingClientRect();
        drawSignature(ease(clamp((vh * 0.92 - r.top) / (vh * 0.55))));
      }
    }

    // steps progress
    if (steps && stepBar) {
      const p = motion ? progressOf(steps, 0.85, 0.35) : 1;
      stepBar.style.setProperty('--p', p.toFixed(3));
      stepEls.forEach((s, i) => s.classList.toggle('is-on', p >= (i / stepEls.length) + 0.02 || (vw <= 1024 && s.getBoundingClientRect().top < vh * 0.75)));
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { vh = window.innerHeight; vw = window.innerWidth; onScroll(); });
  reduce.addEventListener?.('change', () => { if (reduce.matches) killSMIL(); onScroll(); });
  frame();

  /* ------------------------------------------------------------------
     Contact form: validates, posts to data-endpoint if set,
     otherwise opens a pre-filled e-mail to info@imperialvision.cz
     ------------------------------------------------------------------ */
  const form = $('#contact-form');
  if (form) {
    const status = $('.form__status', form);
    const msgs = {
      name: 'Prosím vyplňte jméno.',
      phone: 'Prosím zadejte telefon.',
      email: 'Prosím zadejte platný e-mail.'
    };
    const check = input => {
      const err = input.parentElement.querySelector('.field__err');
      let ok = input.checkValidity();
      if (input.name === 'phone') ok = ok && input.value.replace(/\D/g, '').length >= 9;
      input.setAttribute('aria-invalid', String(!ok));
      if (err) err.textContent = ok ? '' : msgs[input.name] || 'Povinné pole.';
      return ok;
    };
    ['name', 'phone', 'email'].forEach(n => form.elements[n].addEventListener('blur', e => check(e.target)));

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (form.elements.company.value) return; // honeypot
      const fields = ['name', 'phone', 'email'].map(n => form.elements[n]);
      const okFields = fields.map(check).every(Boolean);
      const consent = form.elements.consent.checked;
      if (!okFields || !consent) {
        status.classList.remove('is-ok');
        status.textContent = !okFields ? 'Zkontrolujte prosím zvýrazněná pole.' : 'Pro odeslání potvrďte souhlas se zpracováním údajů.';
        (fields.find(f => f.getAttribute('aria-invalid') === 'true') || form.elements.consent).focus();
        return;
      }
      const data = Object.fromEntries(new FormData(form));
      delete data.company;
      const endpoint = form.dataset.endpoint;
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      const btnLabel = btn.firstChild.textContent;
      btn.firstChild.textContent = 'Odesílám… ';
      try {
        if (endpoint) {
          const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
          if (!res.ok) throw new Error(res.status);
          status.textContent = 'Děkuji, zpráva dorazila. Ozvu se vám co nejdříve.';
          form.reset();
        } else {
          const body = [
            `Jméno: ${data.name}`, `Telefon: ${data.phone}`, `E-mail: ${data.email}`,
            `Zkušenosti: ${data.experience || '-'}`, '', data.message || ''
          ].join('\n');
          window.location.href = `mailto:info@imperialvision.cz?subject=${encodeURIComponent('Zájem o spolupráci — ' + data.name)}&body=${encodeURIComponent(body)}`;
          status.textContent = 'Děkuji! Otevírám váš e-mail s předvyplněnou zprávou.';
        }
        status.classList.add('is-ok');
      } catch (err) {
        status.classList.remove('is-ok');
        status.textContent = 'Odeslání se nepovedlo. Zavolejte prosím na +420 733 501 622.';
      } finally {
        btn.disabled = false;
        btn.firstChild.textContent = btnLabel;
      }
    });
  }

  /* ------------------------------------------------------------------
     Hero: pointer trail made of the Imperial Vision symbol.
     A staggered grid of small "V" marks (every other one turned 180°)
     fades in around the pointer;
     each mark grows and fades with the trail as it decays.
     ------------------------------------------------------------------ */
  const trail = $('.hero__trail');
  const heroStage = $('.hero__stage');
  if (trail && heroStage && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const ctx = trail.getContext('2d');
    const MARK = new Path2D('M602.386 11.382L446.251 468.783C443.668 476.364 432.937 476.364 430.354 468.783L418.426 433.692C416.935 429.303 416.935 424.536 418.426 420.147L478.843 243.138C481.825 234.402 483.337 225.246 483.337 216.006V16.8C483.337 7.518 475.819 0 466.537 0H321.637C312.355 0 304.837 7.518 304.837 16.8V216.279C304.837 225.498 306.349 234.675 309.331 243.411L394.024 491.61L416.221 556.668L419.35 565.845L419.476 566.223L472.921 722.82C475.252 729.624 481.636 734.202 488.818 734.202H532.267C539.449 734.202 545.854 729.624 548.164 722.82L787.291 22.218C791.008 11.319 782.902 0 771.394 0H618.283C611.101 0 604.696 4.578 602.386 11.382Z M0.923957 22.218L240.009 722.799C242.34 729.603 248.724 734.181 255.906 734.181H408.954C420.462 734.181 428.568 722.862 424.851 711.963L185.766 11.382C183.435 4.578 177.051 0 169.869 0H16.821C5.29196 0 -2.81404 11.319 0.923957 22.218Z');
    const MW = 788, MH = 734;      // symbol box
    const PITCH = 22;              // css px between marks
    const SIZE = 14;               // css px, mark width at full strength
    const RADIUS = 6.2;            // in grid steps
    const sprite = document.createElement('canvas');
    const sctx = sprite.getContext('2d');
    let dpr = 1, cols = 0, rows = 0, field = new Float32Array(0), raf = 0, last = null;

    // the mark, pre-rendered once per theme in the hero text colour
    const paintSprite = () => {
      const px = Math.ceil(SIZE * dpr * 2);
      sprite.width = px; sprite.height = Math.ceil(px * MH / MW);
      sctx.setTransform(px / MW, 0, 0, px / MW, 0, 0);
      sctx.clearRect(0, 0, MW, MH);
      sctx.fillStyle = currentTheme() === 'dark' ? '#ffffff' : '#271d17';   // from the theme, not a mid-transition colour
      sctx.fill(MARK);
    };
    const build = () => {
      const r = heroStage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      trail.width = Math.round(r.width * dpr); trail.height = Math.round(r.height * dpr);
      cols = Math.ceil(r.width / PITCH) + 1; rows = Math.ceil(r.height / PITCH) + 1;
      field = new Float32Array(cols * rows);
      paintSprite();
    };
    const pos = k => { const c = k % cols, row = (k / cols) | 0; return [c * PITCH + (row & 1 ? PITCH / 2 : 0), row * PITCH]; };

    const stamp = (x, y, power) => {
      const cy = Math.round(y / PITCH);
      for (let j = -Math.ceil(RADIUS); j <= Math.ceil(RADIUS); j++) {
        const yy = cy + j; if (yy < 0 || yy >= rows) continue;
        const off = yy & 1 ? PITCH / 2 : 0;
        const cx = Math.round((x - off) / PITCH);
        for (let i = -Math.ceil(RADIUS); i <= Math.ceil(RADIUS); i++) {
          const xx = cx + i; if (xx < 0 || xx >= cols) continue;
          const d = Math.hypot(xx * PITCH + off - x, yy * PITCH - y) / (RADIUS * PITCH); if (d > 1) continue;
          const v = power * (1 - d * d);
          const k = yy * cols + xx;
          if (v > field[k]) field[k] = v;
        }
      }
    };

    const draw = () => {
      raf = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, trail.width, trail.height);
      let alive = false;
      const ratio = MH / MW;
      for (let k = 0; k < field.length; k++) {
        const v = field[k];
        if (v < 0.02) { field[k] = 0; continue; }
        alive = true;
        const [x, y] = pos(k);
        const w = SIZE * (0.45 + 0.55 * Math.min(1, v)) * dpr, h = w * ratio;
        ctx.globalAlpha = Math.min(0.55, v * 0.7);
        const flip = ((k % cols) + ((k / cols) | 0)) & 1 ? -1 : 1;   // every other mark upside down
        ctx.setTransform(flip, 0, 0, flip, x * dpr, y * dpr);
        ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
        field[k] = v * 0.955;                        // decay (~1 s)
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (alive) raf = requestAnimationFrame(draw);
    };

    const onMove = e => {
      if (e.pointerType !== 'mouse' || reduce.matches) return;
      if (window.scrollY > heroStage.offsetHeight * 0.4) return;
      const r = heroStage.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (last) {   // fill the gap between events so fast moves leave a continuous trail
        const dx = x - last.x, dy = y - last.y, dist = Math.hypot(dx, dy);
        const steps = Math.min(12, Math.floor(dist / PITCH));
        for (let s = 1; s <= steps; s++) stamp(last.x + dx * s / (steps + 1), last.y + dy * s / (steps + 1), 1);
      }
      stamp(x, y, 1);
      last = { x, y };
      if (!raf) raf = requestAnimationFrame(draw);
    };

    build();
    heroStage.addEventListener('pointermove', onMove, { passive: true });
    heroStage.addEventListener('pointerleave', () => { last = null; });
    document.addEventListener('themechange', () => requestAnimationFrame(paintSprite));
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 200); });
  }

  /* ------------------------------------------------------------------
     Stat blocks: slight 3D tilt following the pointer
     ------------------------------------------------------------------ */
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    $$('.stat').forEach(stat => {
      const card = $('.stat__card', stat);
      stat.addEventListener('pointermove', e => {
        if (reduce.matches) return;
        const r = stat.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        stat.classList.add('is-tilting');
        card.style.setProperty('--ry', (x * 26).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (y * -26).toFixed(2) + 'deg');
        card.style.setProperty('--gx', ((x + 0.5) * 100).toFixed(1) + '%');
        card.style.setProperty('--gy', ((y + 0.5) * 100).toFixed(1) + '%');
      });
      stat.addEventListener('pointerleave', () => {
        stat.classList.remove('is-tilting');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--rx', '0deg');
      });
    });
  }

  /* ------------------------------------------------------------------
     Cursor: small accent square that trails the pointer
     ------------------------------------------------------------------ */
  const cursor = $('.cursor');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (cursor && finePointer.matches) {
    doc.classList.add('has-cursor');
    let tx = -100, ty = -100, cx = -100, cy = -100, raf = 0, shown = false;
    const lightZones = '.btn:not(:hover), .menu';
    const interactive = 'a, button, [role="button"], .chip, .chart__seg, label[for], input[type="checkbox"]';
    const loop = () => {
      const k = reduce.matches ? 1 : 0.2;   // the slight delay
      cx += (tx - cx) * k; cy += (ty - cy) * k;
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.1 ? requestAnimationFrame(loop) : 0;
    };
    document.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX; ty = e.clientY;
      if (!shown) { cx = tx; cy = ty; shown = true; cursor.classList.add('is-on'); }
      const t = e.target instanceof Element ? e.target : null;
      cursor.classList.toggle('is-light', !!(t && t.closest(lightZones)));
      cursor.classList.toggle('is-hover', !!(t && t.closest(interactive)));
      cursor.classList.toggle('is-text', !!(t && t.closest('input:not([type="checkbox"]):not([type="radio"]), textarea')));
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
    document.addEventListener('pointerup', () => cursor.classList.remove('is-down'));
    document.documentElement.addEventListener('mouseleave', () => { cursor.classList.remove('is-on'); shown = false; });
  }

  const yearEl = $('#footer-year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
})();
