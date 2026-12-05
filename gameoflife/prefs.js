// The settings remembered between visits (theme, wrap edges, speed and fading
// trails), kept in localStorage like Web Notes. Every page on this site shares one storage area,
// so the keys are prefixed and nothing else in it is ever read or removed.
(function (root) {
  'use strict';

  const THEMES = ['classic', 'paper', 'terminal', 'amber', 'ocean']; // first = default
  const KEYS = {
    theme: 'game-of-life:theme',
    wrap: 'game-of-life:wrap',
    speed: 'game-of-life:speed', // ms between generations
    trails: 'game-of-life:trails',
  };

  // Speed is the time between generations. Faster and Slower move it in steps of
  // 5 ms up to 50, 10 ms up to 100 and 100 ms above that.
  const SPEED = { start: 1000, fastest: 5, slowest: 10000 };
  const stepUpFrom = (ms) => (ms < 50 ? 5 : ms < 100 ? 10 : 100);
  const stepDownFrom = (ms) => (ms <= 50 ? 5 : ms <= 100 ? 10 : 100);
  const faster = (ms) => Math.max(SPEED.fastest, ms - stepDownFrom(ms));
  const slower = (ms) => Math.min(SPEED.slowest, ms + stepUpFrom(ms));
  // Only a value those two buttons can reach.
  const isSpeed = (ms) =>
    Number.isInteger(ms) && ms >= SPEED.fastest && ms <= SPEED.slowest && ms % stepDownFrom(ms) === 0;

  // `getStorage` is a function because merely reading window.localStorage throws
  // when the browser blocks storage.
  function load(getStorage) {
    const prefs = { theme: THEMES[0], wrap: false, speed: SPEED.start, trails: false };
    try {
      const storage = getStorage();
      const theme = storage.getItem(KEYS.theme);
      if (THEMES.includes(theme)) prefs.theme = theme;
      prefs.wrap = storage.getItem(KEYS.wrap) === 'on';
      const speed = Number(storage.getItem(KEYS.speed));
      if (isSpeed(speed)) prefs.speed = speed;
      prefs.trails = storage.getItem(KEYS.trails) === 'on';
    } catch (e) { /* storage blocked: use the defaults */ }
    return prefs;
  }

  function save(getStorage, prefs) {
    try {
      const storage = getStorage();
      storage.setItem(KEYS.theme, prefs.theme);
      storage.setItem(KEYS.wrap, prefs.wrap ? 'on' : 'off');
      storage.setItem(KEYS.speed, String(prefs.speed));
      storage.setItem(KEYS.trails, prefs.trails ? 'on' : 'off');
    } catch (e) { /* blocked or full: the choice still lasts until reload */ }
  }

  const api = { THEMES, KEYS, SPEED, faster, slower, load, save };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Prefs = api;
})(this);
