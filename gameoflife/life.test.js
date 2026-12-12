// Run with: node gameoflife/life.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const Life = require('./life.js');
const Prefs = require('./prefs.js');
const Patterns = require('./patterns.js');

const GLIDER = ['.O.', '..O', 'OOO'];
const LWSS = ['.O..O', 'O....', 'O...O', 'OOOO.'];
const MWSS = ['...O..', '.O...O', 'O.....', 'O....O', 'OOOOO.'];
const HWSS = ['...OO..', '.O....O', 'O......', 'O.....O', 'OOOOOO.'];

function place(grid, pattern, x, y) {
  pattern.forEach((line, dy) => [...line].forEach((ch, dx) => {
    if (ch === 'O') grid.cells[(y + dy) * grid.cols + x + dx] = 1;
  }));
  return grid;
}
const live = (grid) => {
  const out = [];
  grid.cells.forEach((v, i) => { if (v) out.push(`${i % grid.cols},${Math.floor(i / grid.cols)}`); });
  return out.sort();
};
const run = (grid, n, wrap) => {
  for (let i = 0; i < n; i++) {
    grid = Life.step(grid, wrap);
    if (!wrap) Life.absorbEdges(grid);
  }
  return grid;
};
const flipX = (p) => p.map((l) => [...l].reverse().join(''));
const flipY = (p) => [...p].reverse();
const turn = (p) => [...p[0]].map((_, i) => p.map((l) => l[i]).join(''));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok -', name); }

test('blinker oscillates and block is still (B3/S23)', () => {
  const blinker = place(Life.createGrid(40, 40), ['OOO'], 20, 20);
  assert.deepStrictEqual(live(run(blinker, 1, false)), ['21,19', '21,20', '21,21']);
  assert.deepStrictEqual(live(run(blinker, 2, false)), live(blinker));
  const block = place(Life.createGrid(40, 40), ['OO', 'OO'], 20, 20);
  assert.deepStrictEqual(live(run(block, 5, false)), live(block));
});

test('step matches a straightforward reference on random boards, both modes', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const wrap of [true, false]) {
    for (let trial = 0; trial < 50; trial++) {
      const cols = 3 + Math.floor(rand() * 20);
      const rows = 3 + Math.floor(rand() * 20);
      const g = Life.createGrid(cols, rows);
      g.cells.forEach((_, i) => { g.cells[i] = rand() < 0.4 ? 1 : 0; });
      const expected = Life.createGrid(cols, rows);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          let n = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              let nx = x + dx, ny = y + dy;
              if (wrap) { nx = (nx + cols) % cols; ny = (ny + rows) % rows; }
              if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) n += g.cells[ny * cols + nx];
            }
          }
          expected.cells[y * cols + x] = n === 3 || (n === 2 && g.cells[y * cols + x]) ? 1 : 0;
        }
      }
      assert.deepStrictEqual(live(Life.step(g, wrap)), live(expected));
    }
  }
});

test('wrap on: a glider leaves one side, comes back on the other, and returns home', () => {
  const start = place(Life.createGrid(20, 20), GLIDER, 2, 2);
  const mid = run(start, 4 * 17, true); // moved 17 cells down-right: straddles the seam
  assert.strictEqual(Life.population(mid), 5);
  assert.ok(mid.cells.slice(0, 20).some(Boolean), 'part of it is on the top row');
  assert.deepStrictEqual(live(run(start, 4 * 20, true)), live(start));
});

test('wrap off: gliders vanish at the outer edge with no debris', () => {
  let cases = 0;
  const shapes = [GLIDER, flipX(GLIDER), flipY(GLIDER), flipX(flipY(GLIDER))];
  for (const shape of shapes) {
    for (let phase = 0; phase < 4; phase++) {
      for (let x = 20; x < 30; x++) {
        for (const y of [20, 23, 41]) {
          let g = place(Life.createGrid(60, 70), shape, x, y);
          g = run(g, phase, false);
          assert.strictEqual(Life.population(run(g, 400, false)), 0);
          cases++;
        }
      }
    }
  }
  console.log(`   ${cases} glider runs`);
});

test('wrap off: light, middle and heavyweight spaceships vanish too', () => {
  for (const ship of [LWSS, MWSS, HWSS]) {
    for (const shape of [ship, flipX(ship), turn(ship), flipY(turn(ship))]) {
      for (let phase = 0; phase < 4; phase++) {
        let g = place(Life.createGrid(70, 70), shape, 31, 31);
        g = run(g, phase, false);
        assert.strictEqual(Life.population(run(g, 300, false)), 0);
      }
    }
  }
});

test('edge removal never reaches the visible area', () => {
  const visible = 8;
  const m = Life.margin(visible, false);
  const g = Life.createGrid(visible + 2 * m, visible + 2 * m);
  g.cells.fill(1);
  Life.absorbEdges(g);
  for (let y = m; y < m + visible; y++) {
    for (let x = m; x < m + visible; x++) assert.strictEqual(g.cells[y * g.cols + x], 1);
  }
});

test('resize keeps cells centred and survives a wrap on/off round trip', () => {
  const visible = place(Life.createGrid(39, 71), GLIDER, 10, 10);
  const wide = Life.resize(visible, 39 * 3, 71 * 3);
  assert.deepStrictEqual(live(Life.resize(wide, 39, 71)), live(visible));
  assert.deepStrictEqual(live(Life.resize(Life.resize(visible, 40, 72), 39, 71)), live(visible));
});

test('trails fade one level per generation and never change the cells', () => {
  let g = place(Life.createGrid(40, 40), ['OOO'], 20, 20);
  const trail = Life.createGrid(40, 40);
  const at = (x, y) => trail.cells[y * 40 + x];
  const advance = () => {
    const next = Life.step(g, false);
    const cells = live(next);
    Life.fade(trail, g, next, 3);
    assert.deepStrictEqual(live(next), cells);
    g = next;
  };
  advance();
  assert.strictEqual(at(20, 20), 3); // end of the blinker just died
  assert.strictEqual(at(21, 20), 0); // centre is alive
  advance();
  assert.strictEqual(at(20, 20), 0); // reborn
  assert.strictEqual(at(21, 19), 3);
  g.cells.fill(0);
  for (const left of [2, 1, 0, 0]) { advance(); assert.strictEqual(at(21, 19), left); }
  assert.strictEqual(Life.resize(trail, 44, 44).cells.reduce((a, b) => Math.max(a, b)), 0);
  trail.cells[41] = 3;
  assert.strictEqual(Life.resize(trail, 42, 42).cells[2 * 42 + 2], 3); // keeps the level
});

test('random fill stays inside the given area at about the asked density', () => {
  const g = Life.createGrid(300, 300);
  Life.scatter(g, { x: 100, y: 100, cols: 100, rows: 100 }, 0.25);
  const inside = live(g).filter((key) => key.split(',').every((v) => v >= 100 && v < 200));
  assert.strictEqual(inside.length, Life.population(g));
  assert.ok(inside.length > 2200 && inside.length < 2800, `got ${inside.length}`);
});

// A stand-in for localStorage that already holds other apps' data.
function fakeStorage(initial) {
  const data = new Map(Object.entries(initial));
  const storage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
  };
  return { data, get: () => storage };
}
const OTHERS = { content: '<p>note</p>', header: 'Title', theme: 'dark', 'wealth-watch:v1': '{}' };
const DEFAULTS = { theme: 'classic', wrap: false, speed: 1000, trails: false };

test('every setting is saved and loaded without touching other keys', () => {
  const fake = fakeStorage(OTHERS);
  // Web Notes' own "theme" key must not be mistaken for ours.
  assert.deepStrictEqual(Prefs.load(fake.get), DEFAULTS);
  assert.strictEqual(fake.data.size, Object.keys(OTHERS).length, 'loading must not write');
  for (const on of [true, false]) {
    for (const theme of Prefs.THEMES) {
      const chosen = { theme, wrap: on, speed: on ? 50 : 2000, trails: !on };
      Prefs.save(fake.get, chosen);
      assert.deepStrictEqual(Prefs.load(fake.get), chosen);
    }
  }
  for (const [key, value] of Object.entries(OTHERS)) assert.strictEqual(fake.data.get(key), value);
  assert.strictEqual(fake.data.size, Object.keys(OTHERS).length + 4);
});

test('invalid or blocked storage falls back to the defaults', () => {
  const defaults = DEFAULTS;
  const bad = fakeStorage({
    [Prefs.KEYS.theme]: 'neon', [Prefs.KEYS.wrap]: 'yes', [Prefs.KEYS.trails]: 'true', [Prefs.KEYS.speed]: 'fast',
  });
  assert.deepStrictEqual(Prefs.load(bad.get), defaults);
  // empty, zero, negative, too fast, too slow, between two steps, not a whole number
  for (const speed of ['', '0', '-100', '1', '10100', '999999999', '7', '55', '150', '2050', '12.5', 'Infinity', 'NaN']) {
    const fake = fakeStorage({ [Prefs.KEYS.speed]: speed });
    assert.strictEqual(Prefs.load(fake.get).speed, 1000, `speed "${speed}"`);
  }
  const blocked = () => { throw new Error('SecurityError'); };
  assert.deepStrictEqual(Prefs.load(blocked), defaults);
  Prefs.save(blocked, defaults);
  assert.deepStrictEqual(Prefs.load(() => null), defaults);
  const full = () => ({ getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } });
  Prefs.save(full, defaults);
});

test('a first visit, or settings saved before this version, has trails off at 1 gen/s', () => {
  assert.deepStrictEqual(Prefs.load(fakeStorage({}).get), DEFAULTS);
  const earlier = fakeStorage({ [Prefs.KEYS.theme]: 'amber', [Prefs.KEYS.wrap]: 'on' });
  assert.deepStrictEqual(Prefs.load(earlier.get), { theme: 'amber', wrap: true, speed: 1000, trails: false });
  const html = fs.readFileSync(`${__dirname}/../gameoflife.html`, 'utf8');
  assert.ok(/id="trails" aria-pressed="false"/.test(html), 'the switch starts off in the page itself');
});

const label = (ms) => Math.round((1000 / ms) * 100) / 100; // as app.js shows it
const loadSpeed = (stored) => Prefs.load(fakeStorage({ [Prefs.KEYS.speed]: String(stored) }).get).speed;

test('two Slower clicks go from 1 gen/s to 0.5 and stop there, two Faster clicks go back', () => {
  const clicks = (button, ms, n) => Array.from({ length: n }, () => (ms = button(ms)));
  const down = clicks(Prefs.slower, 1000, 4);
  assert.deepStrictEqual(down, [1333, 2000, 2000, 2000]);
  assert.deepStrictEqual(down.map(label), [0.75, 0.5, 0.5, 0.5]);
  assert.deepStrictEqual(clicks(Prefs.faster, 2000, 2), [1333, 1000]);
  assert.strictEqual(label(1000), 1);
  // Faster than 1 gen/s the steps are as before.
  assert.deepStrictEqual(clicks(Prefs.faster, 1000, 3), [900, 800, 700]);
  assert.deepStrictEqual(clicks(Prefs.slower, 700, 3), [800, 900, 1000]);
  assert.deepStrictEqual(clicks(Prefs.faster, 200, 4), [100, 90, 80, 70]);
  assert.deepStrictEqual(clicks(Prefs.faster, 60, 4), [50, 45, 40, 35]);
});

test('every speed the buttons can reach is remembered, between the two limits', () => {
  const reached = [Prefs.SPEED.slowest];
  for (let ms = Prefs.SPEED.slowest; ms > Prefs.SPEED.fastest;) reached.push((ms = Prefs.faster(ms)));
  assert.strictEqual(Prefs.faster(Prefs.SPEED.fastest), Prefs.SPEED.fastest);
  // Slower walks back through the same steps.
  const back = [Prefs.SPEED.fastest];
  for (let ms = Prefs.SPEED.fastest; ms < Prefs.SPEED.slowest;) back.push((ms = Prefs.slower(ms)));
  assert.deepStrictEqual(back, reached.slice().reverse());
  for (const speed of back) {
    const fake = fakeStorage({});
    Prefs.save(fake.get, Object.assign({}, DEFAULTS, { speed }));
    assert.strictEqual(Prefs.load(fake.get).speed, speed);
  }
});

test('speeds saved by the earlier version that are now out of reach load as the nearest step', () => {
  for (let ms = 2100; ms <= 10000; ms += 100) assert.strictEqual(loadSpeed(ms), 2000, `${ms} ms`);
  const nearest = {
    1100: 1000, 1200: 1333, 1300: 1333, 1400: 1333, 1500: 1333, 1600: 1333, 1700: 2000, 1800: 2000, 1900: 2000,
  };
  for (const [saved, expected] of Object.entries(nearest)) {
    assert.strictEqual(loadSpeed(saved), expected, `${saved} ms`);
  }
  // Loading alone leaves what is stored as it was.
  const fake = fakeStorage({ [Prefs.KEYS.speed]: '5000' });
  Prefs.load(fake.get);
  assert.strictEqual(fake.data.get(Prefs.KEYS.speed), '5000');
});

test('every theme button on the page can be remembered', () => {
  const html = fs.readFileSync(`${__dirname}/../gameoflife.html`, 'utf8');
  const choices = [...html.matchAll(/data-theme-choice="(\w+)"/g)].map((match) => match[1]);
  assert.deepStrictEqual(choices, Prefs.THEMES);
});

// ---------- the Patterns button's pattern list ----------

// Known facts about each pattern, from the LifeWiki: cells = live cells as stored,
// period and (dx, dy) = how far it has moved after one period (y grows downward).
const FACTS = {
  pulsar: { cells: 48, period: 3, move: [0, 0] },
  pentadecathlon: { cells: 12, period: 15, move: [0, 0] },
  '112p51': { cells: 112, period: 51, move: [0, 0] },
  glider: { cells: 5, period: 4, move: [1, 1] },
  lwss: { cells: 9, period: 4, move: [-2, 0] },
  mwss: { cells: 11, period: 4, move: [-2, 0] },
  hwss: { cells: 13, period: 4, move: [-2, 0] },
  copperhead: { cells: 28, period: 10, move: [0, -1] },
  '10-engine-cordership': { cells: 212, period: 96, move: [-8, -8] },
  'r-pentomino': { cells: 5, settles: 1103, finalCells: 116 },
  acorn: { cells: 7, settles: 5206, finalCells: 633 },
  diehard: { cells: 7, settles: 130, finalCells: 0 },
  'pi-heptomino': { cells: 7, settles: 173, finalCells: 55 },
  'gosper-glider-gun': { cells: 36, period: 30, gliderEvery: 30 },
  'puffer-train': { cells: 44, period: 128, move: [0, -64], growsBy: 26 },
  'blinker-puffer': { cells: 37, period: 8, move: [-4, 0], growsBy: 3 },
};
const key = (x, y) => `${x},${y}`;
const cellSet = (grid) => new Set(live(grid));
const centred = (parsed, size) => {
  const grid = Life.createGrid(size, size);
  Patterns.place(grid, parsed, Math.floor((size - parsed.cols) / 2), Math.floor((size - parsed.rows) / 2));
  return grid;
};
const shiftSet = (set, dx, dy) => new Set([...set].map((k) => {
  const [x, y] = k.split(',').map(Number);
  return key(x + dx, y + dy);
}));
const sameSet = (a, b) => a.size === b.size && [...a].every((k) => b.has(k));
const advance = (grid, n) => { for (let i = 0; i < n; i++) grid = Life.step(grid, false); return grid; };

test('the pattern list has every pattern asked for, each once, with a name and group', () => {
  const ids = Patterns.ALL.map((p) => p.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  assert.deepStrictEqual(ids.slice().sort(), Object.keys(FACTS).sort());
  for (const id of ['112p51', '10-engine-cordership', 'r-pentomino', 'puffer-train', 'lwss', 'pulsar',
    'glider', 'gosper-glider-gun', 'acorn', 'pentadecathlon']) assert.ok(Patterns.byId(id), id);
  assert.deepStrictEqual(Patterns.GROUPS.map((g) => g.title),
    ['Oscillators', 'Spaceships', 'Methuselahs', 'Guns and puffers']);
  for (const p of Patterns.ALL) assert.ok(p.name && p.note && p.rle, p.id);
});

test('every pattern reads correctly: size matches its header, cell count is the known one', () => {
  assert.deepStrictEqual(Patterns.parse('#C comment\nx = 3, y = 2, rule = B3/S23\n2o$ob2o!').cells,
    [[0, 0], [1, 0], [0, 1], [2, 1], [3, 1]]); // $ starts a new row; a bare "o" is one cell
  assert.deepStrictEqual(Patterns.parse('x = 4, y = 3, rule = B3/S23\no2$3bo!').cells, [[0, 0], [3, 2]]);
  assert.throws(() => Patterns.parse('x = 1, y = 1\nz!'));
  assert.throws(() => Patterns.parse('o!'), /size/);
  for (const p of Patterns.ALL) {
    const parsed = Patterns.parse(p.rle);
    assert.ok(/rule = (B3\/S23|b3\/s23|23\/3)\s/i.test(p.rle), `${p.id} is a Life pattern`);
    assert.strictEqual(parsed.cells.length, FACTS[p.id].cells, `${p.id} cells`);
    assert.strictEqual(new Set(parsed.cells.map(([x, y]) => key(x, y))).size, parsed.cells.length, `${p.id} no repeats`);
    const xs = parsed.cells.map((c) => c[0]);
    const ys = parsed.cells.map((c) => c[1]);
    assert.deepStrictEqual([Math.min(...xs), Math.min(...ys)], [0, 0], `${p.id} touches the top-left`);
    assert.deepStrictEqual([Math.max(...xs) + 1, Math.max(...ys) + 1], [parsed.cols, parsed.rows], `${p.id} bounding box`);
  }
});

test('oscillators come back after exactly their period, and never sooner', () => {
  for (const id of ['pulsar', 'pentadecathlon', '112p51']) {
    const { period } = FACTS[id];
    let grid = centred(Patterns.parse(Patterns.byId(id).rle), 90);
    const start = cellSet(grid);
    for (let gen = 1; gen < period; gen++) {
      grid = Life.step(grid, false);
      assert.ok(!sameSet(cellSet(grid), start), `${id} repeats too early, at ${gen}`);
    }
    grid = Life.step(grid, false);
    assert.ok(sameSet(cellSet(grid), start), `${id} is back after ${period}`);
    assert.ok(sameSet(cellSet(advance(grid, period)), start), `${id} again after a second period`);
  }
});

test('spaceships repeat after their period, displaced by their known distance', () => {
  for (const id of ['glider', 'lwss', 'mwss', 'hwss', 'copperhead', '10-engine-cordership']) {
    const { period, move } = FACTS[id];
    const size = id === '10-engine-cordership' ? 260 : 60;
    let grid = centred(Patterns.parse(Patterns.byId(id).rle), size);
    const start = cellSet(grid);
    for (let gen = 1; gen < period; gen++) {
      grid = Life.step(grid, false);
      assert.strictEqual(Life.population(grid) > 0, true);
      assert.ok(!sameSet(cellSet(grid), shiftSet(start, move[0], move[1])), `${id} early, at ${gen}`);
    }
    grid = Life.step(grid, false);
    assert.ok(sameSet(cellSet(grid), shiftSet(start, move[0], move[1])), `${id} moved ${move} in ${period}`);
    grid = advance(grid, period);
    assert.ok(sameSet(cellSet(grid), shiftSet(start, 2 * move[0], 2 * move[1])), `${id} keeps going`);
  }
});

test('the Gosper gun fires one glider every 30 generations, and the gun itself is unchanged', () => {
  let grid = centred(Patterns.parse(Patterns.byId('gosper-glider-gun').rle), 170);
  const gun = cellSet(grid);
  for (let shot = 1; shot <= 4; shot++) {
    grid = advance(grid, 30);
    assert.strictEqual(Life.population(grid), 36 + 5 * shot, `after ${30 * shot} generations`);
    assert.ok([...gun].every((k) => cellSet(grid).has(k)), `gun is back after ${30 * shot} generations`);
  }
});

test('puffers keep their engine and leave a steady trail behind', () => {
  for (const id of ['puffer-train', 'blinker-puffer']) {
    const { period, move, growsBy, cells } = FACTS[id];
    const parsed = Patterns.parse(Patterns.byId(id).rle);
    let grid = centred(parsed, id === 'puffer-train' ? 420 : 220);
    const start = cellSet(grid);
    const edge = (set) => {
      const pts = [...set].map((k) => k.split(',').map(Number));
      return move[1] ? Math.min(...pts.map((c) => c[1])) : Math.min(...pts.map((c) => c[0]));
    };
    const first = edge(start);
    const pops = [];
    for (let n = 1; n <= 3; n++) {
      grid = advance(grid, period);
      const now = cellSet(grid);
      pops.push(now.size);
      // the front has moved on by one period's distance, every time...
      assert.strictEqual(edge(now), first + (move[1] || move[0]) * n, `${id} front after ${n} periods`);
      // ...and the starting pattern, moved along, is all still there.
      assert.ok([...shiftSet(start, move[0] * n, move[1] * n)].every((k) => now.has(k)), `${id} body after ${n}`);
    }
    assert.strictEqual(pops[2] - pops[1], growsBy, `${id} trail growth`);
    assert.strictEqual(pops[1] - pops[0], growsBy, `${id} trail growth`);
    assert.ok(pops[0] > cells);
  }
});

// Independent, sparse reference (a set of live cells) so the long runs stay quick.
function population(parsed, generations) {
  let alive = new Set(parsed.cells.map(([x, y]) => (x + 3000) * 100000 + (y + 3000)));
  const sizes = [alive.size];
  for (let gen = 1; gen <= generations; gen++) {
    const counts = new Map();
    for (const k of alive) {
      const x = Math.floor(k / 100000);
      const y = k % 100000;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx || dy) counts.set(k + dx * 100000 + dy, (counts.get(k + dx * 100000 + dy) || 0) + 1);
        }
      }
    }
    const next = new Set();
    counts.forEach((n, k) => { if (n === 3 || (n === 2 && alive.has(k))) next.add(k); });
    alive = next;
    sizes.push(alive.size);
  }
  return sizes;
}

test('methuselahs settle after their known number of generations, at their known size', () => {
  for (const id of ['diehard', 'pi-heptomino', 'r-pentomino', 'acorn']) {
    const { settles, finalCells } = FACTS[id];
    const sizes = population(Patterns.parse(Patterns.byId(id).rle), settles + 120);
    assert.ok(sizes.slice(settles, settles + 20).every((n) => n === finalCells), `${id} is at ${finalCells} from ${settles}`);
    assert.notStrictEqual(sizes[settles - 1], finalCells, `${id} not settled one generation sooner`);
  }
  // The grid engine agrees with the sparse reference where it is cheap to compare.
  const parsed = Patterns.parse(Patterns.byId('diehard').rle);
  const sizes = population(parsed, 130);
  let grid = centred(parsed, 160);
  for (let gen = 1; gen <= 130; gen++) {
    grid = Life.step(grid, false);
    assert.strictEqual(Life.population(grid), sizes[gen], `diehard generation ${gen}`);
  }
});

test('every pattern can be placed in the middle of a board and keeps its shape', () => {
  for (const p of Patterns.ALL) {
    const parsed = Patterns.parse(p.rle);
    const grid = Life.createGrid(parsed.cols + 11, parsed.rows + 7);
    Patterns.place(grid, parsed, 5, 3);
    assert.strictEqual(Life.population(grid), parsed.cells.length, p.id);
    parsed.cells.forEach(([x, y]) => assert.strictEqual(grid.cells[(3 + y) * grid.cols + 5 + x], 1, p.id));
  }
  // Cells that do not fit are dropped instead of wrapping round or throwing.
  const small = Life.createGrid(4, 4);
  Patterns.place(small, Patterns.parse(Patterns.byId('pulsar').rle), -3, -3);
  assert.ok(Life.population(small) > 0 && Life.population(small) < 48);
  const html = fs.readFileSync(`${__dirname}/../gameoflife.html`, 'utf8');
  assert.ok(/id="patternPanel"/.test(html) && /aria-controls="patternPanel"/.test(html), 'the panel is wired to the Patterns button');
  assert.ok(/patterns\.js\?v=\d+/.test(html), 'the page loads patterns.js');
});

console.log(`${passed} tests passed`);
