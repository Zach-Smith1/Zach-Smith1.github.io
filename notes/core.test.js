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
  assert.strictEqual(assets.length, 3);
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const fonts = Array.from(css.matchAll(/url\('(fonts\/[^'?]+)\?v=\d+'\)/g), (m) => 'notes/' + m[1]);
  assert.strictEqual(fonts.length, 6);
  assets.concat(fonts).forEach((file) => assert.ok(fs.existsSync(path.join(root, file)), file));
});

console.log(`${count} tests passed`);
