(() => {
  const views = document.querySelectorAll('.view');
  const navLinks = document.querySelectorAll('[data-nav]');
  const enterBtn = document.getElementById('enterBtn');
  const entry = document.getElementById('entry');
  const portalFlash = document.getElementById('portalFlash');

  function setActiveNav(viewId) {
    const group = viewId === 'book' ? 'book' : 'home';
    document.querySelectorAll('.nav-link').forEach(link => {
      link.classList.toggle('active', link.dataset.nav === group);
    });
  }

  // Only the home view loads up front; other sections load when needed or once the page is idle.
  function hydrate(root = document) {
    root.querySelectorAll('[data-src]').forEach(el => {
      el.src = el.dataset.src;
      el.removeAttribute('data-src');
    });
    root.querySelectorAll('video[data-poster]').forEach(el => {
      el.poster = el.dataset.poster;
      el.removeAttribute('data-poster');
    });
  }

  function syncAutoplayVideos() {
    document.querySelectorAll('video[data-autoplay]').forEach(v => {
      if (v.closest('.view.active')) v.play().catch(() => {});
      else v.pause();
    });
  }

  let initSoundCloud = () => {};

  function afterLoad(fn) {
    const run = () => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 800));
    document.readyState === 'complete' ? run() : window.addEventListener('load', run, { once: true });
  }

  function showView(viewId, { silent } = {}) {
    const targetId = viewId === 'home' ? 'view-home' : viewId === 'world' ? 'view-world' : viewId === 'book' ? 'view-book' : viewId;
    views.forEach(v => v.classList.toggle('active', v.id === targetId));
    const targetView = document.getElementById(targetId);
    if (targetView) hydrate(targetView);
    if (targetId === 'section-diary' && window.loadDiary) window.loadDiary();
    if (targetId === 'section-files') initSoundCloud();
    const lazy = targetView && targetView.querySelector('[data-lazy]');
    if (lazy) { lazy.src = lazy.dataset.lazy; lazy.removeAttribute('data-lazy'); }
    syncAutoplayVideos();
    setActiveNav(viewId);
    if (!silent) location.hash = viewId;
  }

  function idFromHash() {
    const h = location.hash.replace('#', '');
    return h || 'home';
  }

  // Nav clicks
  navLinks.forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const target = link.dataset.nav;
      showView(target);
    });
  });

  window.showView = showView;

  // Entrada: el conejo sale saltando y pasamos al jardín
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let entering = false;

  async function enterWorld() {
    if (entering) return;
    entering = true;
    hydrate(document.getElementById('view-world'));
    const bunny = entry.querySelector('img'), looking = bunny.src;
    bunny.src = 'assets/garden/conejo-espalda-salto.webp';   // se voltea y salta hacia el jardín
    entry.classList.add('leaving');
    await sleep(650);
    portalFlash.classList.add('grow');
    await sleep(900);
    showView('world');
    portalFlash.classList.remove('grow');
    portalFlash.classList.add('shrink');
    await sleep(600);
    portalFlash.classList.remove('shrink');
    entry.classList.remove('leaving');
    bunny.src = looking;
    entering = false;
  }

  enterBtn.addEventListener('click', enterWorld);

  // Diary: CRT filter toggle
  const crtToggle = document.getElementById('crtToggle');
  const diaryPage = document.getElementById('diaryPage');
  if (crtToggle && diaryPage) {
    crtToggle.addEventListener('change', () => {
      diaryPage.classList.toggle('crt-on', crtToggle.checked);
    });
  }

  // ¿Quién es Haad?: el expediente se abre debajo
  const verExp = document.getElementById('verExpediente'), exp = document.getElementById('expediente');
  if (verExp) verExp.addEventListener('click', () => {
    exp.hidden = !exp.hidden;
    verExp.setAttribute('aria-expanded', String(!exp.hidden));
    verExp.textContent = exp.hidden ? 'Abrir el expediente secreto' : 'Cerrar el expediente';
    if (!exp.hidden) exp.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Diary: menu jumps to the matching panel and highlights it
  document.querySelectorAll('.diary-menu li').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.diary-menu li').forEach(li => li.classList.remove('active'));
      item.classList.add('active');

      const target = document.getElementById(item.dataset.target);
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.classList.remove('win--pulse');
      void target.offsetWidth;
      target.classList.add('win--pulse');
    });
  });

  // Haad Files: la caja de música
  const audioPlayBtn = document.getElementById('audioPlayBtn');
  const audioNowTitle = document.getElementById('audioNowTitle');
  const audioWaveform = document.getElementById('audioWaveform');
  const audioFilelist = document.getElementById('audioFilelist');

  const scIframe = document.getElementById('scPlayer');

  if (audioPlayBtn && audioFilelist) {
    // Build fake waveform bars once
    for (let i = 0; i < 40; i++) {
      const bar = document.createElement('span');
      bar.className = 'bar';
      bar.style.height = (20 + Math.random() * 80) + '%';
      bar.style.animationDelay = (Math.random() * 0.9) + 's';
      audioWaveform.appendChild(bar);
    }

    let scWidget = null;
    let scReady = false;
    let scStarted = false;
    let pendingFile = null;
    let isPlayingNow = false;

    function setPlayingUI(playing) {
      isPlayingNow = playing;
      audioPlayBtn.textContent = playing ? '⏸' : '▶';
      audioWaveform.classList.toggle('is-playing', playing);
    }

    function selectFile(file, { autoplay } = {}) {
      audioFilelist.querySelectorAll('.audio-file').forEach(f => f.classList.remove('is-playing'));
      file.classList.add('is-playing');
      audioNowTitle.textContent = file.dataset.title;
      if (scReady && file.dataset.sc) {
        scWidget.load(file.dataset.sc, { auto_play: !!autoplay, show_artwork: false });
      } else {
        pendingFile = file;
        initSoundCloud();
      }
    }

    initSoundCloud = () => {
      if (scStarted || !scIframe) return;
      scStarted = true;
      const api = document.createElement('script');
      api.src = 'https://w.soundcloud.com/player/api.js';
      api.onload = () => {
        scIframe.src = scIframe.dataset.scSrc;
        scWidget = SC.Widget(scIframe);
        scWidget.bind(SC.Widget.Events.READY, () => {
          scReady = true;
          if (pendingFile && pendingFile.dataset.sc) {
            scWidget.load(pendingFile.dataset.sc, { auto_play: true, show_artwork: false });
          }
          pendingFile = null;
        });
        scWidget.bind(SC.Widget.Events.PLAY, () => setPlayingUI(true));
        scWidget.bind(SC.Widget.Events.PAUSE, () => setPlayingUI(false));
        scWidget.bind(SC.Widget.Events.FINISH, () => setPlayingUI(false));
      };
      document.head.appendChild(api);
    };

    audioPlayBtn.addEventListener('click', () => {
      if (!scReady) return;
      isPlayingNow ? scWidget.pause() : scWidget.play();
    });

    audioFilelist.querySelectorAll('.audio-file').forEach(file => {
      file.addEventListener('click', () => selectFile(file, { autoplay: true }));
    });
  }

  // The remaining sections load once the page is idle.
  afterLoad(() => { setTimeout(() => hydrate(), 2000); });

  // Hash-based routing on load / back-forward
  window.addEventListener('hashchange', () => showView(idFromHash(), { silent: true }));

  const initial = idFromHash();
  showView(initial, { silent: true });
})();
