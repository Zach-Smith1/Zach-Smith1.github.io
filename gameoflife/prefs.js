// The settings remembered between visits (theme and wrap edges), kept in
// localStorage like Web Notes. Every page on this site shares one storage area,
// so the keys are prefixed and nothing else in it is ever read or removed.
(function (root) {
  'use strict';

  const THEMES = ['classic', 'paper', 'terminal', 'amber', 'ocean']; // first = default
  const KEYS = { theme: 'game-of-life:theme', wrap: 'game-of-life:wrap' };

  // `getStorage` is a function because merely reading window.localStorage throws
  // when the browser blocks storage.
  function load(getStorage) {
    const prefs = { theme: THEMES[0], wrap: false };
    try {
      const storage = getStorage();
      const theme = storage.getItem(KEYS.theme);
      if (THEMES.includes(theme)) prefs.theme = theme;
      prefs.wrap = storage.getItem(KEYS.wrap) === 'on';
    } catch (e) { /* storage blocked: use the defaults */ }
    return prefs;
  }

  function save(getStorage, prefs) {
    try {
      const storage = getStorage();
      storage.setItem(KEYS.theme, prefs.theme);
      storage.setItem(KEYS.wrap, prefs.wrap ? 'on' : 'off');
    } catch (e) { /* blocked or full: the choice still lasts until reload */ }
  }

  const api = { THEMES, KEYS, load, save };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Prefs = api;
})(this);
