// The classic patterns offered by the Patterns button, and a reader for the RLE
// text they are stored in. No DOM in here, so it can be tested with plain Node:
// `node gameoflife/life.test.js`.
//
// Source of the pattern data: the LifeWiki pattern collection
// (https://conwaylife.com/patterns/, one file per pattern, named on
// https://conwaylife.com/wiki/). conwaylife.com refuses scripted downloads, so the
// files were copied from a public GitHub mirror of that collection
// (JKomskis/GameOfLife, patterns/). The RLE text below is unchanged. Each
// pattern is checked against its known size, period and speed in life.test.js.
(function (root) {
  'use strict';

  const GROUPS = [
    {
      id: "oscillators",
      title: "Oscillators",
      patterns: [
        {
          id: "pulsar", name: "Pulsar", note: "Period 3", by: "John Conway",
          rle: "x = 13, y = 13, rule = B3/S23\n2b3o3b3o2b2$o4bobo4bo$o4bobo4bo$o4bobo4bo$2b3o3b3o2b2$2b3o3b3o2b$o4bob\no4bo$o4bobo4bo$o4bobo4bo2$2b3o3b3o!",
        },
        {
          id: "pentadecathlon", name: "Pentadecathlon", note: "Period 15", by: "John Conway",
          rle: "x = 10, y = 3, rule = B3/S23\n2bo4bo2b$2ob4ob2o$2bo4bo!",
        },
        {
          id: "112p51", name: "112P51", note: "Period 51", by: "Nicolay Beluchenko",
          rle: "x = 37, y = 37, rule = 23/3\n15b2o3b2o15b3$6b2o21b2o6b$6b2o21b2o6b2$3b2o27b2o3b$3b2o9b2o5b2o9b2o3b$\n9b3ob2o7b2ob3o9b$8bobo15bobo8b$8b2o17b2o8b$8bo19bo8b2$8bo19bo8b$7b2o\n19b2o7b$o6bo21bo6bo$o35bo4$o35bo$o6bo21bo6bo$7b2o19b2o7b$8bo19bo8b2$8b\no19bo8b$8b2o17b2o8b$8bobo15bobo8b$9b3ob2o7b2ob3o9b$3b2o9b2o5b2o9b2o3b$\n3b2o27b2o3b2$6b2o21b2o6b$6b2o21b2o6b3$15b2o3b2o!",
        },
      ],
    },
    {
      id: "spaceships",
      title: "Spaceships",
      patterns: [
        {
          id: "glider", name: "Glider", note: "c/4 diagonal", by: "Richard K. Guy",
          rle: "x = 3, y = 3, rule = B3/S23\nbob$2bo$3o!",
        },
        {
          id: "lwss", name: "LWSS", note: "Lightweight, c/2", by: "John Conway",
          rle: "x = 5, y = 4, rule = B3/S23\nbo2bo$o4b$o3bo$4o!",
        },
        {
          id: "mwss", name: "MWSS", note: "Middleweight, c/2", by: "John Conway",
          rle: "x = 6, y = 5, rule = B3/S23\n3bo2b$bo3bo$o5b$o4bo$5o!",
        },
        {
          id: "hwss", name: "HWSS", note: "Heavyweight, c/2", by: "John Conway",
          rle: "x = 7, y = 5, rule = B3/S23\n3b2o2b$bo4bo$o6b$o5bo$6o!",
        },
        {
          id: "copperhead", name: "Copperhead", note: "c/10", by: "'zdr'",
          rle: "x = 8, y = 12, rule = B3/S23\nb2o2b2o$3b2o$3b2o$obo2bobo$o6bo2$o6bo$b2o2b2o$2b4o2$3b2o$3b2o!",
        },
        {
          id: "10-engine-cordership", name: "10-engine Cordership", note: "c/12 diagonal", by: "Dean Hickerson",
          rle: "x = 88, y = 88, rule = 23/3\n42bo45b$42bo45b$44bo5bo37b$43bo6bobo35b$42bo3bo2bo38b$43bo2bobob2o36b$\n48bob2o36b$62b2o24b$62b2o24b7$70b2o16b$26b2o2bo39b2o16b$29bobo56b$28bo\n59b2$30b2o56b2$31b2o55b$30bo47b2o8b$28b2ob2o45b2o8b$31b2o55b$16bo12bo\n58b$16bo22b3o46b$18bo5bo13bo49b$17bo6bobo10bo4b2o44b$16bo3bo2bo12bo3bo\n47b$17bo2bobob2o10bo2bo4bo41b2o$22bob2o10bo3bo3bo32bo8b2o$37b2obob3o\n31bobo9b$40bo47b$41b4o31bo2bo8b$30b3o10b2o33b2o8b$29bo3bo45bo8b$28bo4b\no54b$27bo3bo56b$27bo2bob3o53b$27bo7bo52b$2o2bo24bo3bobo40b2o10b$3bobo\n23bo3bob2o41bo9b$2bo28b3ob2o39b2o10b2$4b2o82b2$5b2o81b$4bo83b$2b2ob2o\n52bobo6bobo17b$5b2o51bo9bobo17b$3bo55bo2bo6bo18b$61b3o24b5$51bo36b$50b\nobo35b2$50bo2bo34b$7b2o43b2o34b$7b2o44bo34b5$50b2o36b$52bo35b$15b2o33b\n2o36b$15b2o71b5$33bobo6bobo43b$32bo9bobo43b$23b2o8bo2bo6bo44b$23b2o10b\n3o50b7$31b2o55b$31b2o!",
        },
      ],
    },
    {
      id: "methuselahs",
      title: "Methuselahs",
      patterns: [
        {
          id: "r-pentomino", name: "R-pentomino", note: "Settles at gen 1103",
          rle: "x = 3, y = 3, rule = B3/S23\nb2o$2ob$bo!",
        },
        {
          id: "acorn", name: "Acorn", note: "Settles at gen 5206", by: "Charles Corderman",
          rle: "x = 7, y = 3, rule = B3/S23\nbo5b$3bo3b$2o2b3o!",
        },
        {
          id: "diehard", name: "Diehard", note: "Vanishes at gen 130",
          rle: "x = 8, y = 3, rule = B3/S23\n6bob$2o6b$bo3b3o!",
        },
        {
          id: "pi-heptomino", name: "Pi-heptomino", note: "Settles at gen 173",
          rle: "x = 3, y = 3, rule = B3/S23\n3o$obo$obo!",
        },
      ],
    },
    {
      id: "guns",
      title: "Guns and puffers",
      patterns: [
        {
          id: "gosper-glider-gun", name: "Gosper glider gun", note: "Period 30", by: "Bill Gosper",
          rle: "x = 36, y = 9, rule = B3/S23\n24bo11b$22bobo11b$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o14b$2o8b\no3bob2o4bobo11b$10bo5bo7bo11b$11bo3bo20b$12b2o!",
        },
        {
          id: "puffer-train", name: "Puffer train", note: "Puffer 1, c/2", by: "Bill Gosper",
          rle: "x = 27, y = 7, rule = b3/s23\nb3o6bo5bo6b3ob$o2bo5b3o3b3o5bo2bo$3bo4b2obo3bob2o4bo3b$3bo19bo3b$3bo2b\no13bo2bo3b$3bo2b2o11b2o2bo3b$2bo3b2o11b2o3bo!",
        },
        {
          id: "blinker-puffer", name: "Blinker puffer", note: "c/2", by: "Robert Wainwright",
          rle: "x = 9, y = 18, rule = B3/S23\n3bo5b$bo3bo3b$o8b$o4bo3b$5o4b4$b2o6b$2ob3o3b$b4o4b$2b2o5b2$5b2o2b$3bo\n4bo$2bo6b$2bo5bo$2b6o!",
        },
      ],
    },
  ];

  // Reads RLE text (comment lines, the "x = ..., y = ..." header and the run-length
  // body ending in "!") into { cols, rows, cells: [[x, y], ...] } for live cells.
  function parse(text) {
    let cols = 0;
    let rows = 0;
    let body = '';
    String(text).split(/\r?\n/).forEach((line) => {
      const header = /^\s*x\s*=\s*(\d+)\s*,\s*y\s*=\s*(\d+)/i.exec(line);
      if (header) { cols = Number(header[1]); rows = Number(header[2]); }
      else if (!/^\s*#/.test(line)) body += line.replace(/\s+/g, '');
    });
    const cells = [];
    let x = 0;
    let y = 0;
    let run = '';
    for (const ch of body) {
      if (ch >= '0' && ch <= '9') { run += ch; continue; }
      const n = run ? Number(run) : 1;
      run = '';
      if (ch === 'b') x += n;
      else if (ch === 'o') {
        for (let i = 0; i < n; i++) cells.push([x + i, y]);
        x += n;
      } else if (ch === '$') { y += n; x = 0; }
      else if (ch === '!') break;
      else throw new Error('Unexpected "' + ch + '" in RLE');
    }
    if (!cols || !rows) throw new Error('RLE has no size header');
    return { cols, rows, cells };
  }

  const ALL = GROUPS.reduce((all, group) => all.concat(group.patterns), []);
  const byId = (id) => ALL.find((pattern) => pattern.id === id);

  // Brings the pattern's cells to life with its top-left corner at (x, y).
  // Cells that fall outside the grid are dropped.
  function place(grid, parsed, x, y) {
    parsed.cells.forEach(([cx, cy]) => {
      const gx = x + cx;
      const gy = y + cy;
      if (gx >= 0 && gy >= 0 && gx < grid.cols && gy < grid.rows) grid.cells[gy * grid.cols + gx] = 1;
    });
  }

  const api = { GROUPS, ALL, byId, parse, place };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Patterns = api;
})(this);
