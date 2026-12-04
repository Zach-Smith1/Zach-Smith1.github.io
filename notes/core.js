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

  // Splits text into characters as a reader sees them (an emoji is one), where the browser can.
  const SEGMENTER = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;

  // Characters seen: spaces count; line breaks and zero-width characters do not.
  function countCharacters(text, segmenter = SEGMENTER) {
    return text
      .replace(/[\u00AD\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '')
      .split(/[\r\n\u2028\u2029]+/)
      .reduce((total, line) => {
        if (segmenter) return total + Array.from(segmenter.segment(line)).length;
        // Older browsers: fold accents, skin tones, joined emoji and flags into one each.
        const folded = line
          .replace(/\u200D.|\p{M}|[\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]/gu, '')
          .replace(/[\u{1F1E6}-\u{1F1FF}]{2}/gu, 'F');
        return total + Array.from(folded).length;
      }, 0);
  }

  // The footer line, for example "2 words, 11 characters" (with a middle dot).
  function countLabel(text) {
    const some = (number, thing) => `${number} ${thing}${number === 1 ? '' : 's'}`;
    return `${some(countWords(text), 'word')} \u00B7 ${some(countCharacters(text), 'character')}`;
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

  // Colors a note can store. A note always holds the `stored` value (the light-theme shade);
  // styles.css shows the `dark` shade of it in the dark theme.
  const TEXT_COLORS = {
    red: { stored: '#c0261c', dark: '#ff9d95' },
    orange: { stored: '#9a4d00', dark: '#ffb866' },
    green: { stored: '#1c7331', dark: '#86dc96' },
    blue: { stored: '#1a5fd0', dark: '#a6c8ff' },
    purple: { stored: '#7b3fb5', dark: '#d9b8ff' },
  };
  const HIGHLIGHT = { stored: '#fff1a3', dark: '#55480a' };
  // Stored by "default color" to override a color; shown as the theme's own text color.
  const PLAIN_COLOR = '#010203';

  // '#rrggbb' and 'rgb(r, g, b)' (how the browser rewrites it inside style="") as 'r,g,b'.
  function rgbKey(value) {
    const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value || '');
    if (hex) return hex.slice(1).map((part) => parseInt(part, 16)).join(',');
    const rgb = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/i.exec(value || '');
    return rgb ? rgb.slice(1).join(',') : null;
  }

  // The palette name of a stored color, or 'default' for anything else.
  function textColorName(value) {
    const key = rgbKey(value);
    return Object.keys(TEXT_COLORS).find((name) => rgbKey(TEXT_COLORS[name].stored) === key) || 'default';
  }

  function isHighlight(value) {
    return rgbKey(value) === rgbKey(HIGHLIGHT.stored);
  }

  // Cmd/Ctrl + B, I or U.
  function formatShortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return null;
    return { b: 'bold', i: 'italic', u: 'underline' }[String(event.key).toLowerCase()] || null;
  }

  const api = {
    KEYS, PREF_PREFIX, CHOICES, DEFAULTS, WELCOME_TITLE, TITLE_PLACEHOLDER,
    TEXT_COLORS, HIGHLIGHT, PLAIN_COLOR,
    read, write, remove, loadTheme, loadPrefs, savePref,
    plainTextToHtml, cleanText, countWords, countCharacters, countLabel, textFile, fileName,
    textColorName, isHighlight, formatShortcut,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Notes = api;
})(this);
