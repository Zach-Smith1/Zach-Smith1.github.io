// Conway's Game of Life rules (B3/S23) on a flat byte grid. No DOM in here, so
// it can be tested with plain Node: `node gameoflife/life.test.js`.
(function (root) {
  'use strict';

  // With wrap off, the simulated area extends one screen beyond each side of the
  // visible board (3x as wide and tall), and never less than this many cells.
  const MIN_MARGIN = 16;
  // A live cell this close to the hidden outer edge gets removed...
  const EDGE_BAND = 2;
  // ...along with the rest of its cluster, looking this far in from the edge.
  // Must stay below MIN_MARGIN so that visible cells are never touched.
  const EDGE_DEPTH = 12;

  function createGrid(cols, rows) {
    return { cols, rows, cells: new Uint8Array(cols * rows) };
  }

  // One synchronous generation. With `wrap`, opposite edges are neighbours;
  // without it, everything outside the grid is dead.
  function step(grid, wrap) {
    const { cols, rows, cells } = grid;
    const next = createGrid(cols, rows);
    const empty = new Uint8Array(cols);

    for (let y = 0; y < rows; y++) {
      const row = cells.subarray(y * cols, (y + 1) * cols);
      const upY = y > 0 ? y - 1 : wrap ? rows - 1 : -1;
      const downY = y < rows - 1 ? y + 1 : wrap ? 0 : -1;
      const up = upY < 0 ? empty : cells.subarray(upY * cols, (upY + 1) * cols);
      const down = downY < 0 ? empty : cells.subarray(downY * cols, (downY + 1) * cols);

      for (let x = 0; x < cols; x++) {
        const l = x > 0 ? x - 1 : wrap ? cols - 1 : -1;
        const r = x < cols - 1 ? x + 1 : wrap ? 0 : -1;
        let n = up[x] + down[x];
        if (l >= 0) n += up[l] + row[l] + down[l];
        if (r >= 0) n += up[r] + row[r] + down[r];
        if (n === 3 || (n === 2 && row[x])) next.cells[y * cols + x] = 1;
      }
    }
    return next;
  }

  // Makes things that reach the outer edge vanish. A plain dead border turns an
  // arriving glider into a leftover block; removing the whole cluster at once
  // (cells within 2 of each other) leaves nothing behind.
  function absorbEdges(grid) {
    const { cols, rows, cells } = grid;
    const depth = (x, y) => Math.min(x, y, cols - 1 - x, rows - 1 - y);
    const stack = [];
    const take = (x, y) => {
      if (cells[y * cols + x]) {
        cells[y * cols + x] = 0;
        stack.push(x, y);
      }
    };

    for (let y = 0; y < rows; y++) {
      const inBandRow = y < EDGE_BAND || y >= rows - EDGE_BAND;
      for (let x = 0; x < cols; x++) {
        if (!inBandRow && x === EDGE_BAND) x = Math.max(x, cols - EDGE_BAND);
        take(x, y);
      }
    }
    while (stack.length) {
      const y = stack.pop();
      const x = stack.pop();
      for (let ny = Math.max(0, y - 2); ny <= Math.min(rows - 1, y + 2); ny++) {
        for (let nx = Math.max(0, x - 2); nx <= Math.min(cols - 1, x + 2); nx++) {
          if (depth(nx, ny) < EDGE_DEPTH) take(nx, ny);
        }
      }
    }
    return grid;
  }

  // New grid of another size with the old one centred in it. Cells that no
  // longer fit are dropped.
  function resize(grid, cols, rows) {
    const next = createGrid(cols, rows);
    // trunc (not floor) so that growing and then shrinking lands back exactly.
    const dx = Math.trunc((cols - grid.cols) / 2);
    const dy = Math.trunc((rows - grid.rows) / 2);
    for (let y = 0; y < grid.rows; y++) {
      const ny = y + dy;
      if (ny < 0 || ny >= rows) continue;
      for (let x = 0; x < grid.cols; x++) {
        const nx = x + dx;
        if (nx >= 0 && nx < cols) next.cells[ny * cols + nx] = grid.cells[y * grid.cols + x];
      }
    }
    return next;
  }

  // Trails are only for show: a grid of the same size holding how much glow is
  // left on each dead cell. A cell that just died starts at `length` and loses
  // one per generation.
  function fade(trail, before, after, length) {
    const glow = trail.cells;
    for (let i = 0; i < glow.length; i++) {
      if (after.cells[i]) glow[i] = 0;
      else if (before.cells[i]) glow[i] = length;
      else if (glow[i]) glow[i]--;
    }
  }

  // Sets each cell inside `area` ({ x, y, cols, rows }) alive or dead at random.
  function scatter(grid, area, density, random = Math.random) {
    for (let y = area.y; y < area.y + area.rows; y++) {
      for (let x = area.x; x < area.x + area.cols; x++) {
        grid.cells[y * grid.cols + x] = random() < density ? 1 : 0;
      }
    }
  }

  function population(grid) {
    let total = 0;
    for (let i = 0; i < grid.cells.length; i++) total += grid.cells[i];
    return total;
  }

  // Hidden cells on each side of a visible span of `visible` cells.
  function margin(visible, wrap) {
    return wrap ? 0 : Math.max(visible, MIN_MARGIN);
  }

  const api = { createGrid, step, absorbEdges, resize, fade, scatter, population, margin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Life = api;
})(this);
