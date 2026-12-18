(() => {
  document.documentElement.classList.add('js-ready');

  // Navigation, current section, and reading progress.
  const toggle = document.getElementById('navToggle');
  const links = document.getElementById('navLinks');
  const progress = document.getElementById('progress');
  const navItems = [...links.querySelectorAll('a[href^="#"]')];
  const pageSections = navItems.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);

  function closeMenu() {
    links.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.querySelector('.sr-only').textContent = 'Open menu';
  }

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? 'Close menu' : 'Open menu';
    links.classList.toggle('is-open', open);
  });
  navItems.forEach(link => link.addEventListener('click', closeMenu));
  window.addEventListener('resize', () => { if (innerWidth > 800) closeMenu(); });

  let scrollQueued = false;
  function updateScrollState() {
    const root = document.documentElement;
    const range = root.scrollHeight - root.clientHeight;
    progress.style.width = `${range > 0 ? (root.scrollTop / range) * 100 : 0}%`;
    const current = pageSections.reduce((found, section) => section.getBoundingClientRect().top < 150 ? section.id : found, '');
    navItems.forEach(link => link.classList.toggle('is-active', link.getAttribute('href') === `#${current}`));
    scrollQueued = false;
  }
  window.addEventListener('scroll', () => {
    if (!scrollQueued) { requestAnimationFrame(updateScrollState); scrollQueued = true; }
  }, { passive: true });
  updateScrollState();

  // Scroll reveals: remove the hidden state on browsers without IntersectionObserver.
  const revealItems = document.querySelectorAll('.section-heading,.project-card,.current-marker,.current-copy,.story-note,.timeline li,.capability,.contact-main');
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -24px 0px' });
    revealItems.forEach(item => { item.classList.add('reveal'); revealObserver.observe(item); });
  } else {
    revealItems.forEach(item => item.classList.add('is-in'));
  }

  // Search and category filters work together.
  const cards = [...document.querySelectorAll('.project-card')];
  const filters = [...document.querySelectorAll('.filter')];
  const search = document.getElementById('projectSearch');
  const count = document.getElementById('count');
  const empty = document.getElementById('emptyState');
  let activeFilter = 'all';

  function applyProjectFilters() {
    const query = search.value.trim().toLocaleLowerCase();
    let visible = 0;
    cards.forEach(card => {
      const matchesCategory = activeFilter === 'all' || card.dataset.cat === activeFilter;
      const matchesSearch = !query || `${card.dataset.search} ${card.textContent}`.toLocaleLowerCase().includes(query);
      const show = matchesCategory && matchesSearch;
      card.classList.toggle('is-hidden', !show);
      if (show) { visible++; card.classList.add('is-in'); }
    });
    count.textContent = `${String(visible).padStart(2, '0')} ${visible === 1 ? 'project' : 'projects'}`;
    empty.hidden = visible > 0;
  }

  filters.forEach(button => button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    filters.forEach(filter => {
      const active = filter === button;
      filter.classList.toggle('is-active', active);
      filter.setAttribute('aria-pressed', String(active));
    });
    applyProjectFilters();
  }));
  search.addEventListener('input', applyProjectFilters);
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape') { search.value = ''; applyProjectFilters(); search.blur(); }
  });
  window.addEventListener('keydown', event => {
    if (event.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault(); search.focus();
    }
  });

  // A native dialog makes the project cards useful on both touch and keyboard.
  const dialog = document.getElementById('projectDialog');
  const dialogArt = document.getElementById('dialogArt');
  const dialogCategory = document.getElementById('dialogCategory');
  const dialogTitle = document.getElementById('dialogTitle');
  const dialogDescription = document.getElementById('dialogDescription');
  const dialogTags = document.getElementById('dialogTags');
  const dialogClose = document.getElementById('dialogClose');
  const dialogDone = document.getElementById('dialogDone');
  let previousFocus = null;

  function closeDialog() {
    dialog.close();
    if (previousFocus && previousFocus.isConnected) previousFocus.focus();
  }
  document.getElementById('grid').addEventListener('click', event => {
    const button = event.target.closest('[data-project-open]');
    if (!button) return;
    const card = button.closest('.project-card');
    const body = card.querySelector('.project-body');
    const art = card.querySelector('.project-art');
    previousFocus = button;
    dialogArt.replaceChildren(art.cloneNode(true));
    dialogCategory.textContent = card.querySelector('.project-meta span').textContent;
    dialogTitle.textContent = body.querySelector('h3').textContent;
    dialogDescription.textContent = body.querySelector(':scope > p').textContent;
    dialogTags.replaceChildren(...[...body.querySelectorAll('.tag-row span')].map(tag => tag.cloneNode(true)));
    dialog.showModal();
  });
  dialogClose.addEventListener('click', closeDialog);
  dialogDone.addEventListener('click', closeDialog);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeDialog();
  });

  // Conveyor model. The speed control and pause button affect the actual simulation.
  const canvas = document.getElementById('conveyor');
  const ctx = canvas.getContext('2d');
  const W = 560, H = 260;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const ui = {
    mode: document.getElementById('hmiMode'),
    state: document.querySelector('.console-state'),
    toggle: document.getElementById('simToggle'),
    toggleLabel: document.querySelector('#simToggle span:last-child'),
    toggleIcon: document.querySelector('.sim-icon'),
    speed: document.getElementById('speedControl'),
    speedValue: document.getElementById('speedValue'),
    led1: document.getElementById('ledPE1'), led2: document.getElementById('ledPE2'),
    pe1: document.getElementById('txtPE1'), pe2: document.getElementById('txtPE2'),
    motor: document.getElementById('txtMotor'), cycles: document.getElementById('txtCycles')
  };
  const BELT_Y = 174, L = 35, R = 525, PE1 = 95, PE2 = 465, PW = 78, PH = 45;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let consoleVisible = true;
  let x = PE1 - 18;
  let dir = 1, speed = 100, speedScale = 1;
  let dwell = 0, cycles = 0, paused = reducedMotion, phase = 0, last = performance.now();
  let loopActive = false, animationFrame = 0;

  function blocked(eye) { return x <= eye && x + PW >= eye; }
  function roundedRect(rx, ry, width, height, radius) {
    ctx.beginPath(); ctx.moveTo(rx + radius, ry); ctx.arcTo(rx + width, ry, rx + width, ry + height, radius);
    ctx.arcTo(rx + width, ry + height, rx, ry + height, radius); ctx.arcTo(rx, ry + height, rx, ry, radius);
    ctx.arcTo(rx, ry, rx + width, ry, radius); ctx.closePath();
  }
  function step(dt) {
    if (paused) return;
    if (dwell > 0) {
      dwell -= dt;
      if (dwell <= 0) dir = -dir;
      return;
    }
    const movement = dir * speed * speedScale * dt;
    x += movement;
    phase += movement;
    if (dir === 1 && x + PW >= PE2 + 18) { x = PE2 + 18 - PW; dwell = .55; }
    if (dir === -1 && x <= PE1 - 18) { x = PE1 - 18; dwell = .55; cycles++; }
  }
  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#111922'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(164,183,187,.055)'; ctx.lineWidth = 1;
    for (let gx = 0; gx <= W; gx += 24) { ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, H); ctx.stroke(); }
    for (let gy = 0; gy <= H; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy + .5); ctx.lineTo(W, gy + .5); ctx.stroke(); }

    // Conveyor frame, belt and roller marks.
    ctx.fillStyle = '#26343d';
    [L + 23, (L + R) / 2, R - 23].forEach(lx => ctx.fillRect(lx - 3, BELT_Y + 10, 6, 43));
    roundedRect(L, BELT_Y, R - L, 16, 8); ctx.fillStyle = '#2b3841'; ctx.fill();
    for (let rx = L + 13; rx < R - 5; rx += 29) {
      ctx.beginPath(); ctx.arc(rx, BELT_Y + 8, 5, 0, Math.PI * 2); ctx.fillStyle = '#596871'; ctx.fill();
      ctx.strokeStyle = '#a2aca9'; ctx.lineWidth = 1;
      const a = phase / 8; ctx.beginPath(); ctx.moveTo(rx, BELT_Y + 8); ctx.lineTo(rx + Math.cos(a) * 4, BELT_Y + 8 + Math.sin(a) * 4); ctx.stroke();
    }

    // Sensor posts and beams.
    [[PE1, 'PE · 01'], [PE2, 'PE · 02']].forEach(([eye, label]) => {
      const isBlocked = blocked(eye);
      ctx.fillStyle = '#d9e0d9'; roundedRect(eye - 11, 54, 22, 17, 3); ctx.fill();
      ctx.fillStyle = isBlocked ? '#f27050' : '#c9ff68'; ctx.beginPath(); ctx.arc(eye, 62, 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isBlocked ? 'rgba(242,112,80,.85)' : 'rgba(201,255,104,.42)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]); ctx.lineDashOffset = -now / 48;
      ctx.beginPath(); ctx.moveTo(eye, 72); ctx.lineTo(eye, BELT_Y - 27); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#829198'; ctx.font = '10px "DM Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(label, eye, 42);
    });

    // Pallet / load.
    const py = BELT_Y - PH;
    ctx.fillStyle = '#805735'; ctx.fillRect(x, BELT_Y - 9, PW, 9);
    ctx.fillStyle = '#c9ff68'; roundedRect(x + 6, py, PW - 12, PH - 9, 3); ctx.fill();
    ctx.fillStyle = 'rgba(16,23,32,.26)'; ctx.fillRect(x + 14, py + 8, PW - 28, 2); ctx.fillRect(x + 14, py + 15, PW - 28, 2);
    ctx.fillStyle = '#91a0a2'; ctx.font = '10px "DM Mono", monospace'; ctx.textAlign = 'center';
    const modeLabel = paused ? '■ SEQUENCE PAUSED' : dwell > 0 ? 'END SENSOR / DWELL' : dir > 0 ? 'FORWARD   ─────▶' : '◀─────   RETURN';
    ctx.fillText(modeLabel, (L + R) / 2, 119);

    const b1 = blocked(PE1), b2 = blocked(PE2);
    ui.led1.classList.toggle('on', b1); ui.led2.classList.toggle('on', b2);
    ui.pe1.textContent = b1 ? 'BLOCKED' : 'CLEAR'; ui.pe2.textContent = b2 ? 'BLOCKED' : 'CLEAR';
    ui.motor.textContent = paused || dwell > 0 ? 'STOP' : dir > 0 ? 'FWD' : 'REV';
    ui.cycles.textContent = String(cycles).padStart(2, '0');
    const currentMode = paused ? 'HOLD' : 'AUTO';
    if (ui.mode.textContent !== currentMode) ui.mode.textContent = currentMode;
    ui.state.classList.toggle('is-paused', paused);
    ui.toggle.setAttribute('aria-pressed', String(paused));
    ui.toggleLabel.textContent = paused ? 'Resume sequence' : 'Pause sequence';
    ui.toggleIcon.textContent = paused ? '▶' : 'Ⅱ';
  }
  function stopLoop() {
    loopActive = false;
    cancelAnimationFrame(animationFrame);
  }
  function startLoop() {
    if (paused || !consoleVisible || document.visibilityState !== 'visible' || loopActive) return;
    loopActive = true;
    last = performance.now();
    animationFrame = requestAnimationFrame(animate);
  }
  function animate(now) {
    if (paused || !consoleVisible || document.visibilityState !== 'visible') { stopLoop(); return; }
    const dt = Math.min((now - last) / 1000, .05); last = now;
    step(dt); draw(now);
    animationFrame = requestAnimationFrame(animate);
  }
  if ('IntersectionObserver' in window) {
    const consoleObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        consoleVisible = entry.isIntersecting;
        if (consoleVisible) startLoop(); else stopLoop();
      });
    }, { threshold: 0.01 });
    consoleObserver.observe(canvas);
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? startLoop() : stopLoop());
  ui.toggle.addEventListener('click', () => {
    paused = !paused;
    draw(performance.now());
    if (paused) stopLoop(); else startLoop();
  });
  ui.speed.addEventListener('input', () => {
    speedScale = Number(ui.speed.value);
    ui.speedValue.value = `${speedScale.toFixed(1)}×`;
    ui.speedValue.textContent = `${speedScale.toFixed(1)}×`;
  });
  draw(performance.now());
  startLoop();

  // Copy-to-email confirmation is intentionally brief.
  const copyEmail = document.getElementById('copyEmail');
  const emailAddress = 'yashasds25@gmail.com';
  copyEmail.addEventListener('click', async () => {
    const label = copyEmail.firstChild;
    try {
      await navigator.clipboard.writeText(emailAddress);
      label.textContent = 'Copied to clipboard ';
      copyEmail.classList.add('is-copied');
    } catch {
      label.textContent = 'Email listed above ';
      copyEmail.setAttribute('aria-label', 'Email address is listed above');
    }
    window.setTimeout(() => {
      label.textContent = 'Copy email ';
      copyEmail.classList.remove('is-copied');
    }, 2200);
  });
})();
