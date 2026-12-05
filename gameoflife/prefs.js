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

  // Speed is the time between generations. Up to 1 gen/s (1000 ms), Faster and
  // Slower move it in steps of 5 ms up to 50, 10 ms up to 100 and 100 ms above
  // that. Below 1 gen/s there are only two steps: 0.75 and 0.5 gen/s.
  const SPEED = { start: 1000, fastest: 5, slowest: 2000 };
  const SLOW = [SPEED.start, 1333, SPEED.slowest];
  const stepUpFrom = (ms) => (ms < 50 ? 5 : ms < 100 ? 10 : 100);
  const stepDownFrom = (ms) => (ms <= 50 ? 5 : ms <= 100 ? 10 : 100);
  const faster = (ms) =>
    ms > SPEED.start ? SLOW[SLOW.indexOf(ms) - 1] : Math.max(SPEED.fastest, ms - stepDownFrom(ms));
  const slower = (ms) => {
    if (ms < SPEED.start) return ms + stepUpFrom(ms);
    return SLOW[Math.min(SLOW.indexOf(ms) + 1, SLOW.length - 1)];
  };

  // Earlier versions let Slower go on in 100 ms steps; this is the slowest of
  // those still accepted.
  const OLD_SLOWEST = 10000;

  // The speed to use for a stored value. Always one the two buttons can reach.
  function restoreSpeed(ms) {
    if (!Number.isInteger(ms)) return SPEED.start;
    if (ms >= SPEED.fastest && ms <= SPEED.start) {
      return ms % stepDownFrom(ms) === 0 ? ms : SPEED.start;
    }
    if (ms > SPEED.start && ms <= SPEED.slowest) { // the nearest of the three slow steps
      return SLOW.reduce((best, step) => (Math.abs(step - ms) < Math.abs(best - ms) ? step : best));
    }
    if (ms > SPEED.slowest && ms <= OLD_SLOWEST && ms % 100 === 0) return SPEED.slowest;
    return SPEED.start;
  }

  // `getStorage` is a function because merely reading window.localStorage throws
  // when the browser blocks storage.
  function load(getStorage) {
    const prefs = { theme: THEMES[0], wrap: false, speed: SPEED.start, trails: false };
    try {
      const storage = getStorage();
      const theme = storage.getItem(KEYS.theme);
      if (THEMES.includes(theme)) prefs.theme = theme;
      prefs.wrap = storage.getItem(KEYS.wrap) === 'on';
      prefs.speed = restoreSpeed(Number(storage.getItem(KEYS.speed)));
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
