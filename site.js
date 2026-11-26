/* Shared header, footer, accessibility settings and small helpers for every page.
   To add a page to the header, add it to PAGES. */
(() => {
  const PAGES = [
    { href: 'hardware.html', label: 'Hardware' },
    { href: 'ai.html', label: 'AI' },
    { href: 'dashboard.html', label: 'Dashboard' },
    { href: 'firmware.html', label: 'Firmware' },
    { href: 'build.html', label: 'Build guide' },
  ];
  // GitHub links are hidden while this is empty. Set it to the repository URL to show them again.
  const REPO = '';
  const NAME = 'A Microfluidic Electrochemical Platform for Non-Invasive Early Breast Cancer Detection via Nipple Aspirate Fluid Biomarker Profiling';
  const STATUS = 'Research prototype. Not a diagnostic device.';

  const html = document.documentElement;
  const here = location.pathname.split('/').pop() || 'index.html';
  const CONTACT = here === 'index.html' ? '#contact' : 'index.html#contact';
  const links = PAGES.map(p => `<a href="${p.href}"${p.href === here ? ' aria-current="page"' : ''}>${p.label}</a>`).join('');
  const mark = '<svg class="mark" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="26" height="18" rx="5"/><path d="M8 16h4c2 0 2-4 4-4s2 8 4 8 2-4 4-4"/><circle cx="16" cy="3.5" r="1.5"/></svg>';
  const logo = `<a class="logo" href="index.html" aria-label="Home: ${NAME}" title="${NAME}">${mark}</a>`;
  const footLogo = `<a class="logo foot-logo" href="index.html">${mark}<span class="word">${NAME}</span></a>`;
  const gh = !REPO ? '' : `<a class="gh-link" href="${REPO}" target="_blank" rel="noopener" aria-label="GitHub (opens in a new tab)"><svg viewBox="0 0 16 16" aria-hidden="true"><use href="#gh"/></svg><span>GitHub</span></a>`;
  const a11yIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="4.5" r="1.8"/><path d="M5 8.5c2.3.7 4.6 1 7 1s4.7-.3 7-1M12 9.5v5M12 14.5l-3 6M12 14.5l3 6"/></svg>';

  document.body.insertAdjacentHTML('afterbegin',
    `<a class="skip" href="#main">Skip to content</a>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">
      <symbol id="gh" viewBox="0 0 16 16"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></symbol>
    </svg>`);

  const headerSlot = document.getElementById('site-header');
  if (headerSlot) headerSlot.outerHTML = `
    <header class="header" id="header">
      <nav class="nav" aria-label="Main">
        ${logo}
        <div class="nav-links">${links}</div>
        ${gh}
        <button class="a11y-btn" id="a11yBtn" type="button" aria-expanded="false" aria-controls="a11yPop">${a11yIcon}<span>Accessibility</span></button>
        <a class="btn btn-primary" href="${CONTACT}">Contact us</a>
        <button class="menu-btn" id="menuBtn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobileMenu">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7h14M3 13h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        </button>
      </nav>
    </header>
    <div class="mobile-menu" id="mobileMenu"><a href="index.html">Home</a>${links}<a href="${CONTACT}">Contact us</a>${REPO ? `<a href="${REPO}" target="_blank" rel="noopener">GitHub ↗</a>` : ''}</div>
    <div class="a11y-pop" id="a11yPop" role="dialog" aria-labelledby="a11yTitle" hidden>
      <button class="a11y-close" type="button" id="a11yClose" aria-label="Close accessibility settings">×</button>
      <h2 id="a11yTitle">Accessibility</h2>
      <p>Saved on this device for every page.</p>
      <div class="toggle-list">
        <label class="toggle"><input type="checkbox" data-pref="hc"><span class="toggle-ui" aria-hidden="true"></span><span><b>High contrast</b> Stronger colors and borders</span></label>
        <label class="toggle"><input type="checkbox" data-pref="lg"><span class="toggle-ui" aria-hidden="true"></span><span><b>Larger text</b> Everything a bit bigger</span></label>
        <label class="toggle"><input type="checkbox" data-pref="rm"><span class="toggle-ui" aria-hidden="true"></span><span><b>Calm mode</b> Turns off motion and movement</span></label>
      </div>
    </div>`;

  const footerSlot = document.getElementById('site-footer');
  if (footerSlot) footerSlot.outerHTML = `
    <footer>
      <div class="wrap">
        <div class="foot-top">${footLogo}<nav aria-label="Footer"><a href="index.html">Home</a>${links}<a href="${CONTACT}">Contact</a>${REPO ? `<a href="${REPO}" target="_blank" rel="noopener">GitHub ↗</a>` : ''}</nav></div>
        <div class="foot-bot"><span>© 2026 Sujay Godala and Varun Balam${REPO ? ` · <a href="${REPO}" target="_blank" rel="noopener">Open source on GitHub</a>` : ''}</span><span>${STATUS} No patient samples.</span></div>
      </div>
    </footer>`;

  /* accessibility preferences (the head of each page applies them before paint) */
  const KEY = 'naf:a11y';
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage blocked */ }
  const apply = () => ['hc', 'lg', 'rm'].forEach(k => html.classList.toggle(k, !!prefs[k]));
  apply();
  document.querySelectorAll('[data-pref]').forEach(input => {
    input.checked = !!prefs[input.dataset.pref];
    input.addEventListener('change', () => {
      prefs[input.dataset.pref] = input.checked;
      try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage blocked */ }
      apply();
      if (input.dataset.pref === 'rm') document.querySelectorAll('.rv').forEach(el => el.classList.add('in'));
      dispatchEvent(new Event('resize'));
    });
  });
  const aBtn = document.getElementById('a11yBtn'), pop = document.getElementById('a11yPop');
  const setPop = open => {
    pop.hidden = !open; aBtn.setAttribute('aria-expanded', open);
    if (open) pop.querySelector('input').focus(); else aBtn.focus();
  };
  if (aBtn) {
    aBtn.addEventListener('click', () => setPop(pop.hidden));
    document.getElementById('a11yClose').addEventListener('click', () => setPop(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) setPop(false); });
    document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target) && !aBtn.contains(e.target)) { pop.hidden = true; aBtn.setAttribute('aria-expanded', false); } });
  }

  /* header turns dark over dark sections */
  const header = document.getElementById('header');
  const darkSecs = [...document.querySelectorAll('[data-header="dark"]')];
  const headerTheme = () => header && header.classList.toggle('dark',
    darkSecs.some(s => { const r = s.getBoundingClientRect(); return r.top <= 40 && r.bottom >= 40; }));
  addEventListener('scroll', headerTheme, { passive: true });
  addEventListener('resize', headerTheme);
  headerTheme();

  /* mobile menu */
  const menuBtn = document.getElementById('menuBtn'), menu = document.getElementById('mobileMenu');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => { const o = menu.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', o); });
    menu.addEventListener('click', e => { if (e.target.tagName === 'A') { menu.classList.remove('open'); menuBtn.setAttribute('aria-expanded', false); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('open')) { menu.classList.remove('open'); menuBtn.setAttribute('aria-expanded', false); menuBtn.focus(); } });
  }

  /* motion is off with the OS setting or calm mode */
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || html.classList.contains('rm');
  window.Site = { calm, REPO };

  /* count-up numbers */
  const nums = [...document.querySelectorAll('[data-count]')];
  if (!calm() && nums.length) {
    const fmt = (el, x) => (el.dataset.pre || '') + x.toFixed(+el.dataset.dec || 0) + (el.dataset.post || '');
    const co = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      co.unobserve(e.target);
      const el = e.target, end = parseFloat(el.dataset.count), t0 = performance.now(), dur = 1200;
      const step = now => { const k = Math.min((now - t0) / dur, 1); el.textContent = fmt(el, end * (1 - Math.pow(1 - k, 3))); if (k < 1 && !calm()) requestAnimationFrame(step); else el.textContent = fmt(el, end); };
      requestAnimationFrame(step);
    }), { threshold: .6 });
    nums.forEach(el => co.observe(el));
  }

  /* reveal on scroll */
  const rvs = document.querySelectorAll('.rv');
  if (calm()) rvs.forEach(el => el.classList.add('in'));
  else {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
    rvs.forEach(el => io.observe(el));
  }

  /* build cost from parts.js */
  if (window.Parts) document.querySelectorAll('[data-build-cost]').forEach(el => {
    const t = window.Parts.total();
    el.textContent = t == null ? 'TBD' : '~$' + Math.round(t);
    el.classList.toggle('tbd', t == null);
  });

  /* images marked data-zoom open full size in a dialog */
  const zooms = document.querySelectorAll('[data-zoom]');
  if (zooms.length) {
    document.body.insertAdjacentHTML('beforeend', `<dialog class="zoom" id="zoomDlg" aria-label="Full size image"><button type="button" class="zoom-close" aria-label="Close full size image">×</button><img alt=""><p></p></dialog>`);
    const dlg = document.getElementById('zoomDlg'), zImg = dlg.querySelector('img'), zCap = dlg.querySelector('p');
    zooms.forEach(btn => btn.addEventListener('click', () => {
      const img = btn.querySelector('img');
      zImg.src = btn.dataset.zoom; zImg.alt = img ? img.alt : ''; zCap.textContent = img ? img.alt : '';
      dlg.showModal();
    }));
    dlg.querySelector('.zoom-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  }

  /* print files: link only the files that are really in /print_files */
  const dlSlots = document.querySelectorAll('[data-print-files]');
  if (dlSlots.length && window.Parts) {
    const files = window.Parts.PRINT_FILES.flatMap(p => ['stl', 'gcode'].map(ext => ({ ...p, ext, href: `print_files/${p.file}.${ext}` })));
    Promise.all(files.map(f => fetch(f.href, { method: 'HEAD', cache: 'no-store' })
      .then(r => r.ok && !(r.headers.get('content-type') || '').includes('text/html'))
      .catch(() => false)))
      .then(ok => {
        const found = files.filter((_, i) => ok[i]);
        dlSlots.forEach(slot => {
          const style = slot.dataset.printFiles;
          if (!found.length) {
            slot.innerHTML = `<div class="dl-empty">The print files will be linked here as soon as they are added to <code>print_files/</code>.</div>`;
            return;
          }
          slot.innerHTML = style === 'inline'
            ? 'Print files: ' + found.map(f => `<a href="${f.href}" download>${f.label} .${f.ext} ↓</a>`).join(' ')
            : `<div class="dl-grid">${found.map(f => `<a class="dl" href="${f.href}" download><span><b>${f.label}</b><small>${f.ext === 'stl' ? '3D model' : 'Sliced, ready to print'}</small></span><span class="ext">.${f.ext} ↓</span></a>`).join('')}</div>`;
        });
      });
  }
})();
