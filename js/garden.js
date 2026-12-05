/* Jardín de Haad: el conejo camina por tres jardines. Coordenadas sobre imágenes de 1920x1080. */
(() => {
  const root = document.getElementById('garden');
  if (!root) return;
  const scene = root.querySelector('.scene');
  const bg = scene.querySelector('.bg');
  const spotsBox = scene.querySelector('.spots');
  const rabbit = scene.querySelector('.rabbit');
  const shadow = rabbit.querySelector('.rabbit-shadow');
  const VIEWS = {};
  ['back', 'front', 'side'].forEach(d => VIEWS[d] = { sit: rabbit.querySelector(`.sit.${d}`), jump: rabbit.querySelector(`.jump.${d}`) });
  const JUMP = { back: 1, front: 0.98, side: 0.88 };   // alto del salto respecto al conejo sentado
  const SIT = { back: 1, front: 1, side: 1 };
  const fade = root.querySelector('.fade');
  const title = document.getElementById('gardenTitle');
  const hint = document.getElementById('gardenHint');
  const stops = [...document.querySelectorAll('.stops [data-g]')];
  const map = document.getElementById('gardenMap');
  const view = document.getElementById('view-world');
  const touch = matchMedia('(pointer:coarse)').matches;

  const GARDENS = [
    { name: 'El bosque de hongos', img: 'assets/garden/hongos.jpg', far: 90, near: 330,
      path: [[870,1010],[1100,900],[1220,820],[1170,720],[1110,650],[1060,590]],
      spots: [
        { view: 'section-files', label: 'Haad Files', mouth: [620,640], x: 620, y: 566, stand: [760,760] },
        { view: 'section-behind', label: 'Behind The Art', mouth: [1625,715], x: 1625, y: 668, stand: [1410,815] },
        { view: 'section-diary', label: 'Diary', mouth: [135,665], x: 138, y: 628, stand: [450,840] }
      ] },
    { name: 'El jardín de ajedrez', img: 'assets/garden/ajedrez.jpg', far: 110, near: 330,
      path: [[960,1030],[960,700]],
      spots: [
        { view: 'section-art', label: 'Art', mouth: [200,560], x: 200, y: 458, stand: [430,800] },
        { go: 3, arrive: 0, label: 'Biblioteca secreta', verb: 'entrar a la biblioteca secreta', mouth: [1520,525], x: 1520, y: 456, stand: [1310,800] },
        { view: 'book', label: 'Contacto', mouth: [1637,735], x: 1637, y: 712, stand: [1420,945] }
      ] },
    { name: 'El bosque de los relojes', img: 'assets/garden/relojes.jpg', far: 95, near: 320,
      path: [[850,1010],[640,920],[720,870],[950,800],[930,750],[890,725]],
      spots: [
        { view: 'section-live', label: 'Live', mouth: [1370,780], x: 1370, y: 705, stand: [1130,885] },
        { view: 'section-who', label: 'Who is Haad?', mouth: [455,770], x: 458, y: 712, stand: [600,905] }
      ] },
    { name: 'La biblioteca secreta', img: 'assets/garden/biblioteca.jpg', far: 250, near: 340, inner: true,
      path: [[800,1030],[920,835]],
      spots: [
        { go: 1, arrive: 1, label: 'Volver al jardín', verb: 'volver al jardín', mouth: [430,720], x: 440, y: 560, stand: [610,890] },
        { view: 'section-poemario', open: true, label: 'Abrir el poemario', verb: 'abrir el poemario', mouth: [1345,560], x: 1345, y: 430, stand: [1060,945] }
      ] }
  ];
  const OUTDOORS = 3;

  let g = 0, G = GARDENS[0];
  const pos = { t: 0.06, dx: 0 };   // avance por el camino (0..1) y desvío lateral
  let goal = { ...pos };
  const iris = root.querySelector('.iris');
  let dive = null, cameFrom = null, smooth = 1;
  let dir = 'back', turnedAt = -1e4, hop = null, pending = null, changing = false, last = 0, running = false, titleTimer;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  // de espaldas al internarse, de frente al volver y de perfil (siempre mirando a donde va) hacia los lados
  let face = 1;
  const heading = (vx, vy) => Math.abs(vy) > Math.abs(vx) * 0.4 ? (vy < 0 ? 'back' : 'front') : Math.abs(vx) > 1 ? 'side' : null;
  function turn(d, vx) {
    const f = d === 'side' && vx ? Math.sign(vx) : face;
    if (d && (d !== dir || f !== face)) { dir = d; face = f; turnedAt = performance.now(); }
  }

  // punto del camino para un avance t (la altura baja de forma pareja)
  function pathPoint(t) {
    const p = G.path, y = lerp(p[0][1], p[p.length-1][1], t);
    for (let i = 0; i < p.length - 1; i++) {
      const [x1,y1] = p[i], [x2,y2] = p[i+1];
      if (y <= y1 && y >= y2) return [lerp(x1, x2, (y1 - y) / (y1 - y2 || 1)), y];
    }
    return [p[p.length-1][0], y];
  }
  const depth = t => lerp(1, G.far / G.near, t);
  function point(s) { const [x,y] = pathPoint(s.t); return [clamp(x + s.dx, 90, 1830), y]; }
  function fromXY(x, y) {
    const p = G.path, t = clamp((p[0][1] - y) / (p[0][1] - p[p.length-1][1]), 0, 1);
    const max = 760 * depth(t) + 120;
    return { t, dx: clamp(x - pathPoint(t)[0], -max, max) };
  }

  function load(index, startT) {
    g = index; G = GARDENS[g];
    closeBook(); if (G.inner) prepareBook();
    bg.src = G.img;
    root.style.setProperty('--paisaje', `url("${new URL(G.img, document.baseURI).href}")`);
    pos.t = startT; pos.dx = 0; goal = { ...pos }; dir = startT > 0.5 ? 'front' : 'back'; dive = null; cameFrom = null; hop = null; pending = null;
    spotsBox.textContent = '';
    G.spots.forEach(s => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'spot';
      b.style.left = s.x + 'px'; b.style.top = s.y + 'px';
      b.setAttribute('aria-label', s.label);
      b.innerHTML = `<span class="halo"><i></i><i></i><i></i><i></i></span><span class="tag">${s.label}</span>`;
      b.addEventListener('click', e => { e.stopPropagation(); visit(s); });
      s.el = b; spotsBox.appendChild(b);
    });
    stops.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.g === g)));
    title.textContent = G.name; title.classList.add('on');
    clearTimeout(titleTimer); titleTimer = setTimeout(() => title.classList.remove('on'), 2600);
  }

  function travel(index, startT = 0.06) {
    if (changing) return;
    if (index === g) return;
    changing = true; fade.classList.add('on');
    setTimeout(() => { load(index, startT); fade.classList.remove('on'); changing = false; }, 470);
  }
  const forward = () => { if (!G.inner) travel((g + 1) % OUTDOORS); };
  const back = () => { if (G.inner) visit(G.spots[0]); else if (g > 0) travel(g - 1, 0.9); };

  function walkTo(next) {
    const [ax,ay] = point(pos), [bx,by] = point(next);
    goal = { ...next, dir: heading(bx - ax, by - ay) };
  }
  function visit(spot) {
    map.hidden = true;
    walkTo(fromXY(...spot.stand));
    pending = { spot, at: performance.now() };
  }
  function enter(spot) {
    pending = null; hop = null; goal = { ...pos }; map.hidden = true;
    if (spot.open) return openBook(spot);
    dive = { spot, at: performance.now(), ms: 900 };
  }
  // el libro sale del atril y se queda flotando en la biblioteca
  const libro = document.getElementById('libro'), frameEl = document.getElementById('libroFrame');
  let bookReady = false;
  function prepareBook() {
    if (frameEl.dataset.srcLibro === undefined) return;
    frameEl.addEventListener('load', () => { bookReady = true; if (libro.classList.contains('on')) tell('abrir'); });
    frameEl.src = frameEl.dataset.srcLibro; delete frameEl.dataset.srcLibro;
  }
  const tell = (cmd, key) => { if (bookReady) frameEl.contentWindow.postMessage({ libro: cmd, key }, '*'); };
  function openBook(spot) {
    prepareBook();
    const [mx, my] = spot.mouth, vw = view.clientWidth, vh = view.clientHeight;
    const sx = cam.ox + cam.s * (cam.vx + cam.z * (mx - cam.vx)), sy = cam.oy + cam.s * (cam.vy + cam.z * (my - cam.vy));
    libro.style.setProperty('--fx', clamp(sx, 0, vw) - vw / 2 + 'px');
    libro.style.setProperty('--fy', sy - vh / 2 + 'px');
    void libro.offsetWidth;
    libro.classList.add('on'); view.querySelector('.garden').classList.add('leyendo');
    tell('abrir'); setTimeout(() => { if (libro.classList.contains('on')) frameEl.focus(); }, 1300);
  }
  function closeBook() {
    libro.classList.remove('on'); root.classList.remove('leyendo'); frameEl.blur();
  }
  libro.querySelector('.libro-cerrar').addEventListener('click', closeBook);
  addEventListener('message', e => { if (e.source === frameEl.contentWindow && e.data && e.data.libro === 'cerrar') closeBook(); });

  function closeIris(mx, my) {
    iris.style.left = (cam.ox + cam.s * (cam.vx + cam.z * (mx - cam.vx))) + 'px';
    iris.style.top = (cam.oy + cam.s * (cam.vy + cam.z * (my - cam.vy))) + 'px';
    iris.className = 'iris closing';
  }
  function finishDive(spot) {
    setTimeout(() => {
      if (spot.go !== undefined) return crossTo(spot);
      cameFrom = spot; window.showView(spot.view); iris.className = 'iris';
    }, 120);
  }
  // pasar a otro mundo: el conejo sale por la entrada que corresponde
  function crossTo(spot) {
    fade.style.transition = 'none'; fade.classList.add('on'); iris.className = 'iris';
    load(spot.go, 0);
    const out = G.spots[spot.arrive];
    Object.assign(pos, fromXY(...out.stand)); goal = { ...pos };
    dive = { spot: out, at: performance.now() + 350, ms: 850, out: true };
    camera(point(pos)[0], 0);
    setTimeout(() => { fade.style.transition = ''; fade.classList.remove('on'); }, 80);
  }

  function nearest() {
    const [x,y] = point(pos);
    let best = null, d = 190;
    G.spots.forEach(s => { const k = Math.hypot(s.stand[0] - x, (s.stand[1] - y) * 1.4); if (k < d) { d = k; best = s; } });
    return best;
  }

  function step(key, repeat) {
    if (changing || dive || libro.classList.contains('on')) return;
    pending = null; map.hidden = true;
    if (key === 'ArrowUp') turn('back'); else if (key === 'ArrowDown') turn('front'); else turn('side', key === 'ArrowLeft' ? -1 : 1);
    if (key === 'ArrowUp') {
      if (pos.t > 0.985 && !repeat) return forward();
      goal = { t: clamp(Math.min(goal.t + 0.07, pos.t + 0.14), 0, 1), dx: goal.dx * 0.85, dir };
    } else if (key === 'ArrowDown') {
      if (pos.t < 0.015 && !repeat) return back();
      goal = { t: clamp(Math.max(goal.t - 0.07, pos.t - 0.14), 0, 1), dx: goal.dx, dir };
    } else {
      const side = key === 'ArrowLeft' ? -1 : 1, max = 760 * depth(goal.t) + 120;
      const reach = 190 * Math.max(depth(goal.t), 0.45);
      goal = { t: goal.t, dx: clamp(clamp(goal.dx + side * reach * 0.6, pos.dx - reach, pos.dx + reach), -max, max), dir: 'side' };
    }
  }

  // cámara: llena la pantalla, acerca el paisaje al avanzar y sigue al conejo en pantallas angostas
  let cam = { s: 1, z: 1, ox: 0, oy: 0, vx: 960, vy: 600 };
  const phone = matchMedia('(max-width:760px) and (orientation:portrait)');
  function camera(x, dt) {
    const vw = root.clientWidth, vh = root.clientHeight;
    // en celular se ve mas paisaje (~la mitad del ancho) en lugar de llenar todo el alto
    const s = phone.matches ? Math.max(vw / 960, vh * 0.6 / 1080) : Math.max(vw / 1920, vh / 1080);
    const [vx, vy] = G.path[G.path.length-1];
    const z = 1 + 0.14 * pos.t;
    const fx = vx + z * (x - vx), left = vx - z * vx, right = vx + z * (1920 - vx);
    const follow = vw / vh < 1.5;
    const want = clamp(follow ? vw/2 - fx * s : (vw - 1920 * s) / 2, vw - right * s, -left * s);
    const ox = Math.abs(cam.s - s) > 1e-6 || !dt ? want : lerp(cam.ox, want, Math.min(1, dt / 220));
    const oy = (vh - 1080 * s) * (phone.matches ? 0.55 : 0.62);
    cam = { s, z, ox, oy, vx, vy };
    scene.style.transform = `translate(${ox}px,${oy}px) scale(${s}) translate(${vx}px,${vy}px) scale(${z}) translate(${-vx}px,${-vy}px)`;
    // en pantallas angostas, los escondites que quedan fuera se asoman por el borde
    G.spots.forEach(sp => {
      const half = Math.max(sp.el.offsetWidth, 120) / 2 * s * z + 6;
      const sx = ox + s * (vx + z * (sp.x - vx));
      const shift = clamp(sx, half, Math.max(half, vw - half)) - sx;
      sp.el.style.marginLeft = shift / (s * z) + 'px';
    });
  }
  function toScene(cx, cy) {
    const r = root.getBoundingClientRect();
    return [((cx - r.left - cam.ox) / cam.s - cam.vx) / cam.z + cam.vx, ((cy - r.top - cam.oy) / cam.s - cam.vy) / cam.z + cam.vy];
  }

  function frame(now) {
    if (!view.classList.contains('active')) { running = false; closeBook(); return; }
    const dt = Math.min(now - (last || now), 60); last = now;
    if (!hop) {
      const [ax,ay] = point(pos), [bx,by] = point(goal);
      const dist = Math.hypot(bx - ax, by - ay);
      if (dist > 4) {
        const stride = Math.max(115 * depth(pos.t), 46);
        const k = Math.min(1, stride / dist);
        hop = { from: { ...pos }, to: { t: lerp(pos.t, goal.t, k), dx: lerp(pos.dx, goal.dx, k) }, at: now, ms: 470 };
        turn(goal.dir || heading(bx - ax, by - ay), bx - ax);
      }
    }
    let air = 0, p = 1;
    if (hop) {
      p = Math.min(1, (now - hop.at) / hop.ms);
      const e = p - Math.sin(2 * Math.PI * p) / 11;   // arranca y cae con suavidad
      pos.t = lerp(hop.from.t, hop.to.t, e); pos.dx = lerp(hop.from.dx, hop.to.dx, e);
      air = Math.sin(Math.PI * p);
      if (p >= 1) hop = null;
    }
    let [x,y] = point(pos), h = G.near * depth(pos.t), alpha = 1, lift = air * h * 0.2;
    if (dive) {
      // el conejo se mete (o sale) por la entrada
      const q = clamp((now - dive.at) / dive.ms, 0, 1), k = dive.out ? 1 - q : q;
      const [mx,my] = dive.spot.mouth, m = k * k * (3 - 2 * k);
      if (now >= dive.at) turn(dive.out ? heading(x - mx, y - my) || 'front' : heading(mx - x, my - y) || 'back', dive.out ? x - mx : mx - x);
      air = Math.sin(Math.PI * k);
      x = lerp(x, mx, m); y = lerp(y, my, m); lift = air * h * 0.35;
      h *= lerp(1, 0.28, m); alpha = clamp((1 - k) / 0.3, 0, 1);
      if (!dive.out && q > 0.55 && !dive.iris) { dive.iris = true; closeIris(mx, my); }
      if (q >= 1) { const d = dive; dive = null; if (!d.out) finishDive(d.spot); }
    }
    rabbit.style.transform = `translate(${x}px,${y}px)`;
    rabbit.style.opacity = alpha;
    const blend = clamp((air - 0.25) / 0.3, 0, 1);
    const squash = hop || dive ? 1 + air * 0.035 - (p < 0.16 || p > 0.86 ? 0.045 : 0) * (hop ? 1 : 0) : 1 + Math.sin(now / 620) * 0.012;
    smooth += (squash - smooth) * Math.min(1, dt / 70);
    const turning = lerp(0.72, 1, clamp((now - turnedAt) / 170, 0, 1));   // pequeño giro al cambiar de vista
    // en diagonal se inclina un poco hacia donde salta; de perfil se levanta y baja con el salto
    const across = hop ? clamp((point(hop.to)[0] - point(hop.from)[0]) / 70, -1, 1) : 0;
    const tilt = dir === 'side' ? -face * air * 4 : across * air * 5;
    const mirror = dir === 'side' ? face : 1;
    for (const d in VIEWS) {
      const v = VIEWS[d], on = d === dir;
      v.sit.style.opacity = on ? 1 - clamp((blend - 0.5) * 2, 0, 1) : 0;
      v.jump.style.opacity = on ? clamp(blend * 2, 0, 1) : 0;
      if (!on) continue;
      v.sit.style.height = h * SIT[d] + 'px';
      v.jump.style.height = h * JUMP[d] + 'px';
      [v.sit, v.jump].forEach(i => i.style.transform = `translate(-50%,${-lift}px) rotate(${tilt}deg) scale(${(2 - smooth) * turning * mirror},${smooth})`);
    }
    shadow.style.transform = `scale(${h / G.near * 1.15 * (1 - air * 0.2)})`;
    camera(x, dt);

    const near = nearest();
    G.spots.forEach(s => s.el.classList.toggle('near', s === near));
    if (pending) {
      const arrived = !hop && Math.hypot(point(goal)[0] - x, point(goal)[1] - y) < 5;
      if (arrived || now - pending.at > 7000) enter(pending.spot);
    }
    const msg = near ? (touch ? (near.verb && !near.verb.startsWith('entrar') ? `Toca «${near.label}»` : `Toca «${near.label}» para entrar`) : `Enter para ${near.verb || 'entrar a ' + near.label}`)
      : G.inner ? (touch ? 'Acércate al libro morado o vuelve por la puerta' : 'Salta hasta el libro morado, o vuelve por la puerta')
      : pos.t > 0.985 ? (g < 2 ? (touch ? '▲ pasa al siguiente jardín' : '↑ pasa al siguiente jardín') : (touch ? '▲ vuelve al comienzo' : '↑ vuelve al comienzo'))
      : (touch ? 'Sigue al conejo: toca el paisaje' : 'Sigue al conejo: flechas ↑ ↓ ← → o clic en el paisaje');
    if (hint.textContent !== msg) hint.textContent = msg;
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || !view.classList.contains('active')) return;
    running = true; last = 0; goal = { ...pos }; hop = null; pending = null; dive = null; iris.className = 'iris';
    if (cameFrom && G.spots.includes(cameFrom)) dive = { spot: cameFrom, at: performance.now() + 250, ms: 850, out: true };
    cameFrom = null;
    camera(point(pos)[0], 0);
    requestAnimationFrame(frame);
  }

  root.addEventListener('click', e => {
    if (changing || dive) return;
    map.hidden = true; pending = null;
    const [x,y] = toScene(e.clientX, e.clientY);
    const farY = G.path[G.path.length-1][1];
    if (y < farY - 25) {
      if (pos.t > 0.985) return forward();
      walkTo({ t: 1, dx: 0 });
    } else walkTo(fromXY(x, y));
  });

  addEventListener('keydown', e => {
    if (!view.classList.contains('active') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (libro.classList.contains('on')) {
      if (e.key === 'Escape') closeBook(); else if (e.key.startsWith('Arrow')) { e.preventDefault(); tell('tecla', e.key); }
      return;
    }
    if (!map.hidden) { if (e.key === 'Escape') map.hidden = true; return; }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); step(e.key, e.repeat); }
    else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button,a'))) { const n = nearest(); if (n && !dive) enter(n); }
  });
  document.querySelectorAll('.pad [data-k]').forEach(b => {
    let timer;
    const stop = () => clearInterval(timer);
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); stop(); step(b.dataset.k, false);
      timer = setInterval(() => step(b.dataset.k, true), 280);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, stop));
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', e => { if (!e.detail) step(b.dataset.k, false); });   // teclado
  });
  stops.forEach(b => b.addEventListener('click', () => travel(+b.dataset.g)));
  // mapa de cuento: toca un lugar para viajar, o un destino para que el conejo te lleve
  function openMap() {
    map.querySelectorAll('img[data-src]').forEach(i => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
    map.querySelectorAll('[data-place]').forEach(p => p.classList.toggle('current', +p.dataset.place === g));
    pending = null; map.hidden = false;
  }
  function goTo(index, view) {
    map.hidden = true; closeBook();
    if (changing || dive) return;
    const arrive = () => { if (view) { const s = G.spots.find(x => x.view === view); if (s) visit(s); } };
    if (index === g) return arrive();
    travel(index);
    setTimeout(arrive, 700);
  }
  document.getElementById('mapBtn').addEventListener('click', () => { if (map.hidden) openMap(); else map.hidden = true; });
  map.querySelector('.map-close').addEventListener('click', () => { map.hidden = true; });
  map.querySelectorAll('[data-place]').forEach(p => {
    p.querySelector('.place-go').addEventListener('click', () => goTo(+p.dataset.place));
    p.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => goTo(+p.dataset.place, b.dataset.view)));
  });
  addEventListener('resize', () => { if (running) camera(point(pos)[0], 0); });
  new MutationObserver(start).observe(view, { attributes: true, attributeFilter: ['class'] });

  GARDENS.forEach(x => { new Image().src = x.img; });
  load(0, 0.06);
  start();
})();
