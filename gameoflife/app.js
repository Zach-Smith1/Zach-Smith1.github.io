// UI for the Game of Life page (gameoflife.html). Rules live in life.js.
// No build step: edit and reload, then bump the ?v= number in gameoflife.html.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const board = $('board');
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');

  const MAX_CELL = 50;
  const MIN_CELL = 2;
  const TRAIL_LENGTH = 6; // generations a dead cell keeps glowing
  const TRAIL_ALPHA = 0.35; // strength of the freshest trail
  const RANDOM_DENSITY = 0.25;

  const storage = () => window.localStorage;
  const prefs = Prefs.load(storage); // theme, wrap, speed and trails, remembered between visits

  let state = null; // null while the start menu is showing
  let timer = null;
  let frame = 0;

  function defaultCellSize() {
    const { width, height } = window.screen;
    let size = Math.max(width, height) * 0.005;
    if (width < 900 || height < 900) size *= 2; // bigger cells on small screens
    return size;
  }

  // ---------- board ----------

  // Fit the visible board into the space above the control bar, then size the
  // simulated grid around it.
  function layout() {
    if (!state || !board.clientWidth || !board.clientHeight) return;
    const cols = Math.max(3, Math.floor(board.clientWidth / state.cell));
    const rows = Math.max(3, Math.floor(board.clientHeight / state.cell));
    const mx = Life.margin(cols, state.wrap);
    const my = Life.margin(rows, state.wrap);
    const width = cols + 2 * mx;
    const height = rows + 2 * my;

    if (!state.grid) {
      state.grid = Life.createGrid(width, height);
      state.trail = Life.createGrid(width, height);
    } else if (state.grid.cols !== width || state.grid.rows !== height) {
      state.grid = Life.resize(state.grid, width, height);
      state.trail = Life.resize(state.trail, width, height);
    }
    state.view = { cols, rows, x: mx, y: my };

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cols * state.cell * dpr);
    canvas.height = Math.round(rows * state.cell * dpr);
    canvas.style.width = canvas.width / dpr + 'px';
    canvas.style.height = canvas.height / dpr + 'px';
    draw();
  }

  function draw() {
    frame = 0;
    if (!state || !state.view) return;
    const { grid, trail, view, cell, colors } = state;
    const dpr = window.devicePixelRatio || 1;
    // Whole device pixels, so fractional cell sizes don't leave seams.
    const px = (i) => Math.round(i * cell * dpr);

    ctx.globalAlpha = 1;
    ctx.fillStyle = colors.board;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = colors.cell;
    const fill = (vx, vy) => ctx.fillRect(px(vx), px(vy), px(vx + 1) - px(vx), px(vy + 1) - px(vy));
    let total = 0;
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        const i = y * grid.cols + x;
        const alive = grid.cells[i];
        const glow = state.trails ? trail.cells[i] : 0;
        if (!alive && !glow) continue;
        total += alive;
        const vx = x - view.x;
        const vy = y - view.y;
        if (vx < 0 || vx >= view.cols || vy < 0 || vy >= view.rows) continue;
        ctx.globalAlpha = alive ? 1 : (TRAIL_ALPHA * glow) / TRAIL_LENGTH;
        fill(vx, vy);
      }
    }
    ctx.globalAlpha = 1;

    if (state.gridLines) {
      ctx.fillStyle = colors.grid;
      for (let x = 0; x <= view.cols; x++) ctx.fillRect(Math.min(px(x), canvas.width - 1), 0, 1, canvas.height);
      for (let y = 0; y <= view.rows; y++) ctx.fillRect(0, Math.min(px(y), canvas.height - 1), canvas.width, 1);
    }

    $('generation').textContent = state.generation;
    $('liveCells').textContent = total;
    $('speed').textContent = Math.round((1000 / state.interval) * 100) / 100 + ' gen/s';
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function nextGeneration() {
    if (!state || !state.grid) return;
    const before = state.grid;
    state.grid = Life.step(before, state.wrap);
    if (!state.wrap) Life.absorbEdges(state.grid);
    if (state.trails) Life.fade(state.trail, before, state.grid, TRAIL_LENGTH);
    state.generation++;
    requestDraw();
  }

  // ---------- controls ----------

  function setPlaying(playing) {
    state.playing = playing;
    clearInterval(timer);
    timer = playing ? setInterval(nextGeneration, state.interval) : null;

    const button = $('play');
    const name = playing ? 'Pause' : 'Play';
    button.classList.toggle('is-playing', playing);
    button.querySelector('.label').textContent = name;
    button.title = name;
    button.setAttribute('aria-label', name);
  }

  function changeInterval(ms) {
    if (ms === state.interval) return; // already as fast or as slow as it goes
    state.interval = ms;
    remember('speed', ms);
    if (state.playing) setPlaying(true); // restart the timer at the new speed
    requestDraw();
  }

  function clearBoard() {
    setPlaying(false);
    state.generation = 0;
    if (state.grid) {
      state.grid.cells.fill(0);
      state.trail.cells.fill(0);
    }
    requestDraw();
  }

  // A fresh random board over what is visible. Leaves play/pause as it was.
  function randomFill() {
    if (!state.view) return;
    state.generation = 0;
    state.grid.cells.fill(0);
    state.trail.cells.fill(0);
    Life.scatter(state.grid, state.view, RANDOM_DENSITY);
    requestDraw();
  }

  // Replaces the board with a classic pattern in the middle of what is visible.
  // If it would not fit, the board zooms out until it does (never in, so the
  // player's own zoom is kept for small patterns).
  function loadPattern(pattern) {
    if (!state.view) return;
    const parsed = parsedPatterns[pattern.id];
    const room = 2; // empty cells to leave around it
    const fits = Math.min(
      board.clientWidth / (parsed.cols + 2 * room),
      board.clientHeight / (parsed.rows + 2 * room)
    );
    let notice = '';
    if (fits < state.cell) {
      state.cell = Math.max(MIN_CELL, fits);
      layout();
      notice = `Zoomed out to fit the ${pattern.name}.`;
    }
    const { view, grid } = state;
    if (view.cols < parsed.cols || view.rows < parsed.rows) {
      notice = `The ${pattern.name} is bigger than the screen even fully zoomed out, so only its middle is in view.`;
    }
    state.generation = 0;
    grid.cells.fill(0);
    state.trail.cells.fill(0);
    Patterns.place(
      grid,
      parsed,
      view.x + Math.floor((view.cols - parsed.cols) / 2),
      view.y + Math.floor((view.rows - parsed.rows) / 2)
    );
    showNotice(notice);
    requestDraw();
  }

  let noticeTimer = null;
  function showNotice(text) {
    clearTimeout(noticeTimer);
    $('notice').textContent = text;
    $('notice').hidden = !text;
    if (text) noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 5000);
  }

  function zoom(factor) {
    const cell = state.cell * factor;
    if (cell > MAX_CELL || cell < MIN_CELL) return;
    state.cell = cell;
    layout();
  }

  function showToggle(id, on) {
    $(id).setAttribute('aria-pressed', String(on));
  }

  function setGridLines(on) {
    state.gridLines = on;
    showToggle('gridLines', on);
    requestDraw();
  }

  function setWrap(on) {
    state.wrap = on;
    showToggle('wrap', on);
    board.classList.toggle('wrapping', on);
    layout(); // wrap on: grid = visible board; off: grid grows around it again
  }

  function setTrails(on) {
    state.trails = on;
    showToggle('trails', on);
    if (!on && state.trail) state.trail.cells.fill(0);
    requestDraw();
  }

  // ---------- themes ----------

  // The colors of each theme are defined in styles.css; the canvas reads them.
  function setTheme(name) {
    $('game').dataset.theme = name;
    const css = getComputedStyle($('game'));
    const color = (property) => css.getPropertyValue(property).trim();
    state.colors = { board: color('--board'), cell: color('--cell'), grid: color('--grid') };
    document.querySelector('meta[name="theme-color"]').content = state.colors.board;
    document.querySelectorAll('[data-theme-choice]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === name));
    });
    requestDraw();
  }

  // The two pop-ups over the bar. Opening one closes the other.
  const PANELS = {
    theme: { panel: 'themePanel', button: 'theme' },
    patterns: { panel: 'patternPanel', button: 'random' },
  };
  const openPanel = () => Object.keys(PANELS).find((name) => !$(PANELS[name].panel).hidden);

  function showPanel(name, open) {
    Object.keys(PANELS).forEach((key) => {
      const on = open && key === name;
      $(PANELS[key].panel).hidden = !on;
      $(PANELS[key].button).setAttribute('aria-expanded', String(on));
    });
    if (!open) return;
    if (name === 'theme') {
      document.querySelector('[data-theme-choice][aria-pressed="true"]').focus();
      return;
    }
    // Long list: it scrolls inside the space above the bar instead of covering the bar.
    const panel = $('patternPanel');
    panel.style.maxHeight = Math.max(160, board.clientHeight - 16) + 'px';
    panel.scrollTop = 0;
    drawPreviews();
    panel.querySelector('.choice').focus();
  }

  // ---------- the list of patterns ----------

  const parsedPatterns = {};
  Patterns.ALL.forEach((pattern) => { parsedPatterns[pattern.id] = Patterns.parse(pattern.rle); });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function choiceButton(id, name, note, picture, wide) {
    const button = element('button', 'choice' + (wide ? ' wide' : ''));
    button.type = 'button';
    button.dataset.pattern = id;
    const text = element('span', 'text');
    text.append(element('span', 'name', name), element('span', 'note', note));
    button.append(picture, text);
    return button;
  }

  function buildPatternPanel() {
    const panel = $('patternPanel');
    const dice = element('span', 'preview');
    dice.setAttribute('aria-hidden', 'true');
    dice.innerHTML = '<svg class="icon"><use href="#i-random"></use></svg>';
    const random = choiceButton('random', 'Random fill', 'A scattering over the whole board', dice, true);
    const first = element('div', 'choices');
    first.append(random);
    panel.append(first);
    Patterns.GROUPS.forEach((group) => {
      const title = element('p', 'group-title', group.title);
      title.id = 'group-' + group.id;
      const list = element('div', 'choices');
      list.setAttribute('role', 'group');
      list.setAttribute('aria-labelledby', title.id);
      group.patterns.forEach((pattern) => {
        const preview = element('canvas', 'preview');
        preview.width = 64;
        preview.height = 64;
        preview.setAttribute('aria-hidden', 'true');
        const button = choiceButton(pattern.id, pattern.name, pattern.note, preview, false);
        if (pattern.by) button.title = `${pattern.name}, found by ${pattern.by}`;
        list.append(button);
      });
      panel.append(title, list);
    });
  }

  // Each picture fits the pattern into the small box; the big ones become a
  // faint blur, which still shows their shape.
  function drawPreviews() {
    if (!state || !state.colors) return;
    $('patternPanel').querySelectorAll('canvas.preview').forEach((canvas) => {
      const parsed = parsedPatterns[canvas.closest('[data-pattern]').dataset.pattern];
      const box = canvas.width - 8;
      let size = Math.min(box / parsed.cols, box / parsed.rows);
      size = size >= 2 ? Math.min(8, Math.floor(size)) : size;
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = state.colors.cell;
      const left = (canvas.width - parsed.cols * size) / 2;
      const top = (canvas.height - parsed.rows * size) / 2;
      parsed.cells.forEach(([x, y]) => g.fillRect(left + x * size, top + y * size, Math.max(size, 1), Math.max(size, 1)));
    });
  }

  // Called for the player's own choices only.
  function remember(name, value) {
    prefs[name] = value;
    Prefs.save(storage, prefs);
  }

  // ---------- drawing cells ----------

  let pointer = null; // { id, x, y } of the stroke in progress

  function cellAt(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.floor((event.clientX - rect.left) / state.cell),
      y: Math.floor((event.clientY - rect.top) / state.cell),
    };
  }

  function bringToLife(x, y) {
    const { view, grid } = state;
    if (x < 0 || y < 0 || x >= view.cols || y >= view.rows) return;
    grid.cells[(y + view.y) * grid.cols + x + view.x] = 1;
  }

  // Fill every cell between two points so that fast drags leave no gaps.
  function stroke(from, to) {
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
    for (let i = 0; i <= steps; i++) {
      bringToLife(
        Math.round(from.x + ((to.x - from.x) * i) / steps),
        Math.round(from.y + ((to.y - from.y) * i) / steps)
      );
    }
    requestDraw();
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!state || !state.view || event.button !== 0 || pointer) return;
    event.preventDefault();
    // A tap on the board while a panel is open only closes the panel.
    if (openPanel()) {
      showPanel(null, false);
      return;
    }
    const at = cellAt(event);
    pointer = { id: event.pointerId, x: at.x, y: at.y };
    try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* synthetic events */ }
    stroke(at, at);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const at = cellAt(event);
    stroke(pointer, at);
    pointer.x = at.x;
    pointer.y = at.y;
  });

  const endStroke = (event) => {
    if (pointer && event.pointerId === pointer.id) pointer = null;
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  // ---------- screens ----------

  function startGame() {
    $('home').classList.add('fade-out');
    $('start').disabled = true;
    setTimeout(() => {
      $('home').hidden = true;
      $('home').classList.remove('fade-out');
      $('start').disabled = false;
      $('game').hidden = false;
      state = {
        cell: defaultCellSize(),
        grid: null,
        trail: null,
        view: null,
        colors: null,
        trails: false,
        generation: 0,
        interval: prefs.speed,
        playing: false,
        gridLines: false,
        wrap: false,
      };
      setTheme(prefs.theme);
      setTrails(prefs.trails);
      setPlaying(false);
      setGridLines(false);
      setWrap(prefs.wrap);
    }, 300);
  }

  function openMenu() {
    setPlaying(false);
    showPanel(null, false);
    showNotice('');
    document.querySelector('meta[name="theme-color"]').content = '#000000';
    state = null;
    pointer = null;
    $('game').hidden = true;
    $('home').hidden = false;
  }

  // ---------- info windows ----------

  let opener = null;

  function openModal(name, from) {
    opener = from;
    $('modalBody').replaceChildren($(name).content.cloneNode(true));
    $('modal').hidden = false;
    $('modalBody').scrollTop = 0;
    $('modalClose').focus();
  }

  function closeModal() {
    $('modal').hidden = true;
    $('modalBody').replaceChildren();
    if (opener) opener.focus();
  }

  // ---------- wiring ----------

  $('start').addEventListener('click', startGame);
  document.querySelectorAll('[data-modal]').forEach((button) => {
    button.addEventListener('click', () => openModal(button.dataset.modal, button));
  });
  $('modalClose').addEventListener('click', closeModal);
  $('modal').addEventListener('click', (event) => {
    if (event.target === $('modal')) closeModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!$('modal').hidden) closeModal();
    const open = openPanel();
    if (open) {
      showPanel(null, false);
      $(PANELS[open].button).focus();
    }
  });
  // Pressing anything else outside an open panel closes it.
  document.addEventListener('pointerdown', (event) => {
    const open = openPanel();
    if (!open || event.target === canvas) return;
    if (!event.target.closest(`#${PANELS[open].panel}, #${PANELS[open].button}`)) showPanel(null, false);
  });
  buildPatternPanel();
  $('patternPanel').addEventListener('click', (event) => {
    const choice = event.target.closest('[data-pattern]');
    if (!choice || !state) return;
    showPanel(null, false);
    $('random').focus();
    if (choice.dataset.pattern === 'random') randomFill();
    else loadPattern(Patterns.byId(choice.dataset.pattern));
  });
  document.querySelectorAll('[data-theme-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!state) return;
      setTheme(button.dataset.themeChoice);
      remember('theme', button.dataset.themeChoice);
    });
  });

  const actions = {
    play: () => setPlaying(!state.playing),
    step: nextGeneration,
    clear: clearBoard,
    random: () => showPanel('patterns', openPanel() !== 'patterns'),
    slower: () => changeInterval(Prefs.slower(state.interval)),
    faster: () => changeInterval(Prefs.faster(state.interval)),
    zoomOut: () => zoom(0.75),
    zoomIn: () => zoom(1.5),
    gridLines: () => setGridLines(!state.gridLines),
    wrap: () => {
      setWrap(!state.wrap);
      remember('wrap', state.wrap);
    },
    theme: () => showPanel('theme', openPanel() !== 'theme'),
    trails: () => {
      setTrails(!state.trails);
      remember('trails', state.trails);
    },
    menu: openMenu,
  };
  Object.keys(actions).forEach((id) => {
    $(id).addEventListener('click', () => { if (state) actions[id](); });
  });

  // Covers window resizes, phone rotation and the bar changing height.
  if (window.ResizeObserver) new ResizeObserver(layout).observe(board);
  else window.addEventListener('resize', layout);
})();
