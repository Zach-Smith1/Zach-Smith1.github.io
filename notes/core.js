// Web Notes logic that does not need the page: storage, appearance choices and plain-text handling.
(function (root) {
  'use strict';

  // The note keeps the storage keys of the first version of the app, so saved notes carry over.
  // `content` and `header` hold innerHTML; `theme` holds 'light' or 'dark'.
  const KEYS = { content: 'content', header: 'header', theme: 'theme' };

  // Appearance choices are saved under their own prefix: every page on the site shares one storage.
  const PREF_PREFIX = 'web-notes:';
  const CHOICES = {
    font: ['serif', 'sans', 'typewriter', 'handwritten'],
    size: ['small', 'medium', 'large'],
    spacing: ['tight', 'normal', 'relaxed'],
    width: ['narrow', 'medium', 'wide'],
    align: ['left', 'center', 'justified'],
  };
  const DEFAULTS = { font: 'serif', size: 'medium', spacing: 'normal', width: 'medium', align: 'left' };

  const WELCOME_TITLE = 'Welcome to Web Notes!';
  const TITLE_PLACEHOLDER = 'Your Title Here';

  // `getStorage` is a function because merely reading window.localStorage throws when blocked.
  function read(getStorage, key) {
    try {
      return getStorage().getItem(key);
    } catch (e) {
      return null;
    }
  }

  // Returns false when the value could not be saved (storage blocked or full).
  function write(getStorage, key, value) {
    try {
      getStorage().setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function remove(getStorage, key) {
    try {
      getStorage().removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadTheme(getStorage) {
    return read(getStorage, KEYS.theme) === 'dark' ? 'dark' : 'light';
  }

  function loadPrefs(getStorage) {
    const prefs = Object.assign({}, DEFAULTS);
    Object.keys(CHOICES).forEach((name) => {
      const value = read(getStorage, PREF_PREFIX + name);
      if (CHOICES[name].includes(value)) prefs[name] = value;
    });
    return prefs;
  }

  function savePref(getStorage, name, value) {
    return write(getStorage, PREF_PREFIX + name, value);
  }

  // Plain text as HTML that looks the same in a normal (collapsing white space) editor.
  function plainTextToHtml(text) {
    const html = text
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, '    ')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .split('\n')
      .map((line) => line
        // Spaces at either end of a line, and all but the last of a run, must not collapse.
        .replace(/^ +| +$/g, (spaces) => '&nbsp;'.repeat(spaces.length))
        .replace(/ {2,}/g, (spaces) => '&nbsp;'.repeat(spaces.length - 1) + ' '))
      .join('<br>');
    // A final <br> shows no new line unless something follows it (same trick as the Enter key).
    return html.endsWith('<br>') ? html + '​' : html;
  }

  // Drops the invisible helpers the editor adds.
  function cleanText(text) {
    return text.replace(/\r\n?/g, '\n').replace(/​/g, '').replace(/ /g, ' ');
  }

  function countWords(text) {
    return cleanText(text).split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  }

  function realTitle(title) {
    const text = cleanText(title).trim();
    return text === TITLE_PLACEHOLDER ? '' : text;
  }

  function textFile(title, note) {
    const heading = realTitle(title);
    const body = cleanText(note).replace(/\s+$/, '');
    return [heading, body].filter(Boolean).join('\n\n') + '\n';
  }

  function fileName(title) {
    const name = realTitle(title)
      .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[. ]+/, '')
      .slice(0, 60)
      .trim();
    return (name || 'web-note') + '.txt';
  }

  const api = {
    KEYS, PREF_PREFIX, CHOICES, DEFAULTS, WELCOME_TITLE, TITLE_PLACEHOLDER,
    read, write, remove, loadTheme, loadPrefs, savePref,
    plainTextToHtml, cleanText, countWords, textFile, fileName,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Notes = api;
})(this);
