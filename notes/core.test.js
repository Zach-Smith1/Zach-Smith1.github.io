// Run with: node notes/core.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Notes = require('./core.js');

function fakeStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  const store = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  return { data, get: () => store };
}
const blocked = () => { throw new Error('SecurityError'); };

let count = 0;
function test(name, fn) {
  fn();
  count += 1;
  console.log('ok - ' + name);
}

test('the note keeps the storage keys of the first version', () => {
  assert.deepStrictEqual(Notes.KEYS, { content: 'content', header: 'header', theme: 'theme' });
});

test('theme is dark only when saved as dark', () => {
  assert.strictEqual(Notes.loadTheme(fakeStorage({ theme: 'dark' }).get), 'dark');
  assert.strictEqual(Notes.loadTheme(fakeStorage({ theme: 'purple' }).get), 'light');
  assert.strictEqual(Notes.loadTheme(fakeStorage().get), 'light');
  assert.strictEqual(Notes.loadTheme(blocked), 'light');
});

test('appearance choices are saved under their own prefix and touch nothing else', () => {
  const others = { content: 'a<br>b', header: 'h', theme: 'dark', 'wealth-watch:v1': '{}', 'game-of-life:wrap': 'on' };
  const store = fakeStorage(others);
  assert.deepStrictEqual(Notes.loadPrefs(store.get), Notes.DEFAULTS);
  assert.deepStrictEqual(Object.fromEntries(store.data), others, 'loading must not write');
  Notes.savePref(store.get, 'font', 'handwritten');
  Notes.savePref(store.get, 'align', 'justified');
  assert.deepStrictEqual(Notes.loadPrefs(store.get),
    Object.assign({}, Notes.DEFAULTS, { font: 'handwritten', align: 'justified' }));
  assert.deepStrictEqual(Object.fromEntries(store.data),
    Object.assign({ 'web-notes:font': 'handwritten', 'web-notes:align': 'justified' }, others));
});

test('bad, blocked or full storage does not throw', () => {
  const bad = fakeStorage({ 'web-notes:font': 'wingdings', 'web-notes:size': '', 'web-notes:width': 'wide' });
  assert.deepStrictEqual(Notes.loadPrefs(bad.get), Object.assign({}, Notes.DEFAULTS, { width: 'wide' }));
  assert.deepStrictEqual(Notes.loadPrefs(blocked), Notes.DEFAULTS);
  assert.strictEqual(Notes.read(blocked, 'content'), null);
  assert.strictEqual(Notes.write(blocked, 'content', 'x'), false);
  assert.strictEqual(Notes.remove(blocked, 'content'), false);
  assert.strictEqual(Notes.savePref(blocked, 'size', 'large'), false);
  const full = () => ({ setItem: () => { throw new Error('QuotaExceededError'); } });
  assert.strictEqual(Notes.write(full, 'content', 'x'), false);
});

test('pasted text keeps line breaks and indentation, and markup stays text', () => {
  const html = Notes.plainTextToHtml;
  assert.strictEqual(html('one\r\ntwo\rthree\n\nfour'), 'one<br>two<br>three<br><br>four');
  assert.strictEqual(html('  in  side '), '&nbsp;&nbsp;in&nbsp; side&nbsp;');
  assert.strictEqual(html('\tx'), '&nbsp;&nbsp;&nbsp;&nbsp;x');
  assert.strictEqual(html('<img src=x onerror=1> & </b>'), '&lt;img src=x onerror=1&gt; &amp; &lt;/b&gt;');
  assert.strictEqual(html('end\n'), 'end<br>​');
});

test('word count ignores invisible helpers and bare punctuation', () => {
  assert.strictEqual(Notes.countWords(''), 0);
  assert.strictEqual(Notes.countWords('​  '), 0);
  assert.strictEqual(Notes.countWords("one two\n​three - don't, café 42!"), 6);
});

test('character count includes spaces but not line breaks or zero-width characters', () => {
  const count = Notes.countCharacters;
  assert.strictEqual(count(''), 0);
  assert.strictEqual(count('\n\u200B\r\n\uFEFF\u2060\u00AD'), 0);
  assert.strictEqual(count('two words'), 9);
  assert.strictEqual(count(' a\u00A0\u00A0b '), 6);
  assert.strictEqual(count('ab\n\u200Bcd\r\nef'), 6);
});

test('an emoji or accented letter counts once, with or without the browser segmenter', () => {
  // family, flag, thumbs up with a skin tone, heart with a variation selector, decomposed \u00E9
  const text = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u{1F1FA}\u{1F1F8}\u{1F44D}\u{1F3FD}\u2764\uFE0Fe\u0301';
  assert.strictEqual(Notes.countCharacters(text), 5);
  assert.strictEqual(Notes.countCharacters(text, null), 5);
  assert.strictEqual(Notes.countCharacters('a \u{1F600}\n\u200Bb', null), 4);
});

test('the footer shows words and characters', () => {
  assert.strictEqual(Notes.countLabel(''), '0 words \u00B7 0 characters');
  assert.strictEqual(Notes.countLabel('a'), '1 word \u00B7 1 character');
  assert.strictEqual(Notes.countLabel('two\n\u200Bwords'), '2 words \u00B7 8 characters');
});

test('the text file is the title plus the note with its line breaks', () => {
  assert.strictEqual(Notes.textFile('Shift list', 'a\n​  b\n\nc\n\n'), 'Shift list\n\na\n  b\n\nc\n');
  assert.strictEqual(Notes.textFile('Your Title Here', 'only the note'), 'only the note\n');
  assert.strictEqual(Notes.textFile('', ''), '\n');
});

test('file names are safe', () => {
  assert.strictEqual(Notes.fileName('Menu: spring/summer?'), 'Menu spring summer.txt');
  assert.strictEqual(Notes.fileName('..​'), 'web-note.txt');
  assert.strictEqual(Notes.fileName('Your Title Here'), 'web-note.txt');
  assert.strictEqual(Notes.fileName('x'.repeat(200)).length, 64);
});

test('the page offers exactly the choices the code accepts, and every asset it names exists', () => {
  const root = path.join(__dirname, '..');
  const page = fs.readFileSync(path.join(root, 'notes.html'), 'utf8');
  Object.entries(Notes.CHOICES).forEach(([name, values]) => {
    const found = Array.from(page.matchAll(new RegExp(`data-pref="${name}" data-value="([^"]+)"`, 'g')), (m) => m[1]);
    assert.deepStrictEqual(found, values, name);
  });
  const assets = Array.from(page.matchAll(/(?:src|href)="(notes\/[^"?]+)\?v=\d+"/g), (m) => m[1]);
  assert.strictEqual(assets.length, 4);
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const fonts = Array.from(css.matchAll(/url\('(fonts\/[^'?]+)\?v=\d+'\)/g), (m) => 'notes/' + m[1]);
  assert.strictEqual(fonts.length, 6);
  assets.concat(fonts).forEach((file) => assert.ok(fs.existsSync(path.join(root, file)), file));
});

test('stored colors are recognised however the browser writes them', () => {
  assert.strictEqual(Notes.textColorName('#c0261c'), 'red');
  assert.strictEqual(Notes.textColorName('#C0261C'), 'red');
  assert.strictEqual(Notes.textColorName('rgb(26, 95, 208)'), 'blue');
  ['', null, 'red', '#000000', Notes.PLAIN_COLOR].forEach((value) => {
    assert.strictEqual(Notes.textColorName(value), 'default', String(value));
  });
  assert.strictEqual(Notes.isHighlight('rgb(255, 241, 163)'), true);
  assert.strictEqual(Notes.isHighlight('rgb(255, 255, 0)'), false);
  assert.strictEqual(Notes.isHighlight('transparent'), false);
});

test('only Cmd or Ctrl with B, I or U is a formatting shortcut', () => {
  const key = (k, mods) => Notes.formatShortcut(Object.assign({ key: k }, mods));
  assert.strictEqual(key('b', { ctrlKey: true }), 'bold');
  assert.strictEqual(key('I', { metaKey: true }), 'italic');
  assert.strictEqual(key('u', { ctrlKey: true }), 'underline');
  assert.strictEqual(key('b', {}), null);
  assert.strictEqual(key('z', { metaKey: true }), null);
  assert.strictEqual(key('i', { ctrlKey: true, shiftKey: true }), null);
  assert.strictEqual(key('u', { ctrlKey: true, altKey: true }), null);
});

// WCAG contrast ratio of two #rrggbb colors.
function contrast(a, b) {
  const light = (hex) => [1, 3, 5].reduce((sum, at, i) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  }, 0);
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

test('every color is readable on the page and on the highlight, in both themes', () => {
  const readable = (text, background) => {
    const ratio = contrast(text, background);
    assert.ok(ratio >= 4.5, `${text} on ${background} is ${ratio.toFixed(2)}`);
  };
  const colors = Object.values(Notes.TEXT_COLORS);
  ['#000000'].concat(colors.map((c) => c.stored)).forEach((text) => {
    readable(text, '#ffffff');
    readable(text, Notes.HIGHLIGHT.stored);
  });
  ['#ffffff'].concat(colors.map((c) => c.dark)).forEach((text) => {
    readable(text, '#363837');
    readable(text, Notes.HIGHLIGHT.dark);
  });
});

test('the styles and the toolbar match the colors the code stores', () => {
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const page = fs.readFileSync(path.join(__dirname, '..', 'notes.html'), 'utf8');
  const asRgb = (hex) => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;
  Object.entries(Notes.TEXT_COLORS).forEach(([name, { stored, dark }]) => {
    assert.ok(css.includes(`[color='${stored}' i]`), name);
    assert.ok(css.includes(`[style*='color: ${asRgb(stored)}'] { color: var(--wn-${name}) !important; }`), name);
    assert.ok(css.includes(`--wn-${name}: ${stored};`), name);
    assert.ok(css.includes(`--wn-${name}: ${dark};`), name);
  });
  assert.ok(css.includes(`[style*='background-color: ${asRgb(Notes.HIGHLIGHT.stored)}']`));
  assert.ok(css.includes(`--wn-mark: ${Notes.HIGHLIGHT.stored};`));
  assert.ok(css.includes(`--wn-mark: ${Notes.HIGHLIGHT.dark};`));
  assert.ok(css.includes(`[color='${Notes.PLAIN_COLOR}']`));
  const swatches = Array.from(page.matchAll(/<button [^>]*data-color="([^"]+)"/g), (m) => m[1]);
  assert.deepStrictEqual(swatches, ['default'].concat(Object.keys(Notes.TEXT_COLORS)));
});

console.log(`${count} tests passed`);
