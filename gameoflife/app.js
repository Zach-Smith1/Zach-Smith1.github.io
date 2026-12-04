// UI for the Game of Life page (gameoflife.html). Rules live in life.js.
// No build step: edit and reload, then bump the ?v= number in gameoflife.html.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const board = $('board');
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');

  const START_INTERVAL = 1000; // ms between generations
  const MAX_CELL = 50;
  const MIN_CELL = 2;
  const TRAIL_LENGTH = 6; // generations a dead cell keeps glowing
  const TRAIL_ALPHA = 0.35; // strength of the freshest trail
  const RANDOM_DENSITY = 0.25;

  const storage = () => window.localStorage;
  const prefs = Prefs.load(storage); // theme and wrap, remembered between visits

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
    state.interval = ms;
    if (state.playing) setPlaying(true); // restart the timer at the new speed
    requestDraw();
  }

  function faster() {
    const t = state.interval;
    if (t <= 5) return;
    changeInterval(t - (t <= 50 ? 5 : t <= 100 ? 10 : 100));
  }

  function slower() {
    const t = state.interval;
    changeInterval(t + (t < 50 ? 5 : t < 100 ? 10 : 100));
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

  function showThemePanel(open) {
    $('themePanel').hidden = !open;
    $('theme').setAttribute('aria-expanded', String(open));
    if (open) document.querySelector('[data-theme-choice][aria-pressed="true"]').focus();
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
    // A tap on the board while the theme panel is open only closes the panel.
    if (!$('themePanel').hidden) {
      showThemePanel(false);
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
        trails: true,
        generation: 0,
        interval: START_INTERVAL,
        playing: false,
        gridLines: false,
        wrap: false,
      };
      setTheme(prefs.theme);
      setTrails(true);
      setPlaying(false);
      setGridLines(false);
      setWrap(prefs.wrap);
    }, 300);
  }

  function openMenu() {
    setPlaying(false);
    showThemePanel(false);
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
    if (!$('themePanel').hidden) {
      showThemePanel(false);
      $('theme').focus();
    }
  });
  // Pressing anything else outside the theme panel closes it.
  document.addEventListener('pointerdown', (event) => {
    if ($('themePanel').hidden || event.target === canvas) return;
    if (!event.target.closest('#themePanel, #theme')) showThemePanel(false);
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
    random: randomFill,
    slower,
    faster,
    zoomOut: () => zoom(0.75),
    zoomIn: () => zoom(1.5),
    gridLines: () => setGridLines(!state.gridLines),
    wrap: () => {
      setWrap(!state.wrap);
      remember('wrap', state.wrap);
    },
    theme: () => showThemePanel($('themePanel').hidden),
    trails: () => setTrails(!state.trails),
    menu: openMenu,
  };
  Object.keys(actions).forEach((id) => {
    $(id).addEventListener('click', () => { if (state) actions[id](); });
  });

  // Covers window resizes, phone rotation and the bar changing height.
  if (window.ResizeObserver) new ResizeObserver(layout).observe(board);
  else window.addEventListener('resize', layout);
})();
