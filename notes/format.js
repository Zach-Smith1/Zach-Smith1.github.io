// The formatting toolbar: bold, italic, underline, highlight and text color for selected note text.
// Everything goes through the browser's own editing commands, so Undo works and each change
// fires `input`, which app.js saves.
(function () {
  'use strict';

  const byId = (id) => document.getElementById(id);

  // Loaded before app.js puts saved HTML into the page, so a note cannot shadow these ids.
  const title = byId('wn-title');
  const note = byId('wn-note');
  const bar = byId('wn-format');
  const swatches = byId('wn-swatches');
  const colorButton = byId('wn-color');
  const hint = byId('wn-hint');
  const buttons = Array.from(bar.querySelectorAll('[data-format]'));
  const colorChoices = Array.from(swatches.querySelectorAll('[data-color]'));

  // These also work without a selection: they apply to what is typed next.
  const TYPING_STYLES = ['bold', 'italic', 'underline'];

  /* ---------- The selection ---------- */

  // The last selection inside the note, in case a control takes it away.
  let savedRange = null;

  function select(range) {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  const inNote = (range) => Boolean(range) && note.contains(range.commonAncestorContainer);

  // The selection to format, put back if needed. Null unless it is entirely inside the note.
  function noteRange() {
    if (note.hidden) return null;
    const selection = window.getSelection();
    const live = selection.rangeCount ? selection.getRangeAt(0) : null;
    if (inNote(live) && document.activeElement === note) return live;
    const range = inNote(live) ? live : savedRange;
    if (!inNote(range)) return null;
    const copy = range.cloneRange();
    note.focus({ preventScroll: true });
    select(copy);
    return selection.getRangeAt(0);
  }

  // The text nodes with something selected in them, or the one holding the cursor.
  function selectedText(range) {
    if (range.collapsed) return [range.startContainer];
    const walker = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    const found = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!range.intersectsNode(node)) continue;
      const from = node === range.startContainer ? range.startOffset : 0;
      const to = node === range.endContainer ? range.endOffset : node.length;
      if (/[^\s​]/.test(node.data.slice(from, to))) found.push(node);
    }
    return found;
  }

  // The first answer that `look` gives for the node or one of its parents inside the note.
  function inherited(node, look) {
    for (let element = node; element && element !== note; element = element.parentNode) {
      if (element.nodeType !== Node.ELEMENT_NODE) continue;
      const answer = look(element);
      if (answer !== null) return answer;
    }
    return null;
  }

  const colorOf = (node) => inherited(node, (element) => {
    const value = element.style.color || element.getAttribute('color');
    return value ? Notes.textColorName(value) : null;
  }) || 'default';

  const isMarked = (node) => inherited(node, (element) => {
    const value = element.style.backgroundColor;
    return value && value !== 'transparent' ? Notes.isHighlight(value) : null;
  }) === true;

  // What the selection looks like now; `color` is null when it is mixed.
  function currentState(range) {
    const nodes = selectedText(range);
    const colors = new Set(nodes.map(colorOf));
    const state = {
      highlight: nodes.length > 0 && nodes.every(isMarked),
      color: colors.size === 1 ? colors.values().next().value : null,
    };
    TYPING_STYLES.forEach((name) => { state[name] = document.queryCommandState(name); });
    return state;
  }

  /* ---------- Applying ---------- */

  function run(command, value, useCss) {
    // Tags (<b>, <font>) rather than style="", except for the highlight, which only CSS can express.
    document.execCommand('styleWithCSS', false, Boolean(useCss));
    document.execCommand(command, false, value);
  }

  let hintTimer = null;
  function showHint(text) {
    clearTimeout(hintTimer);
    hint.textContent = text;
    if (text) hintTimer = setTimeout(() => showHint(''), 2500);
  }

  function showSwatches(open) {
    swatches.hidden = !open;
    colorButton.setAttribute('aria-expanded', String(open));
  }

  // The selection, if `format` can act on it. Otherwise says what to do and returns null:
  // with nothing selected, nothing may be formatted by accident.
  function target(format) {
    const range = noteRange();
    if (range && (!range.collapsed || TYPING_STYLES.includes(format))) return range;
    showHint('Select some text in the note first.');
    return null;
  }

  function apply(format, color) {
    const range = target(format);
    if (!range) return;
    showHint('');
    if (format === 'highlight') {
      run('hiliteColor', currentState(range).highlight ? 'transparent' : Notes.HIGHLIGHT.stored, true);
    } else if (format === 'color') {
      // Choosing the color the text already has takes it off again.
      const off = color === 'default' || currentState(range).color === color;
      run('foreColor', off ? Notes.PLAIN_COLOR : Notes.TEXT_COLORS[color].stored);
    } else if (format === 'clear') {
      run('removeFormat');
    } else {
      run(format);
    }
    refresh();
  }

  /* ---------- Showing the state ---------- */

  function refresh() {
    const selection = window.getSelection();
    const range = !note.hidden && selection.rangeCount ? selection.getRangeAt(0) : null;
    const state = inNote(range) ? currentState(range) : {};
    buttons.forEach((button) => {
      const name = button.dataset.format;
      if (name !== 'clear') button.setAttribute('aria-pressed', String(Boolean(state[name])));
    });
    colorButton.dataset.current = state.color || 'default';
    colorChoices.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.color === state.color));
    });
  }

  document.addEventListener('selectionchange', () => {
    const selection = window.getSelection();
    if (selection.rangeCount) {
      const range = selection.getRangeAt(0);
      if (inNote(range)) savedRange = range.cloneRange();
      else if (!bar.contains(range.commonAncestorContainer)) savedRange = null; // selected elsewhere
      if (range.collapsed) showSwatches(false);
    }
    refresh();
  });
  note.addEventListener('input', refresh);

  /* ---------- Controls ---------- */

  // Pressing a button must not move focus, or the selection and the phone keyboard are lost.
  bar.addEventListener('mousedown', (event) => event.preventDefault());

  buttons.forEach((button) => {
    button.addEventListener('click', () => apply(button.dataset.format));
  });
  colorButton.addEventListener('click', () => {
    if (!swatches.hidden) showSwatches(false);
    else if (target('color')) {
      showHint('');
      showSwatches(true);
    }
  });
  colorChoices.forEach((button) => {
    button.addEventListener('click', () => {
      showSwatches(false);
      apply('color', button.dataset.color);
    });
  });

  document.addEventListener('pointerdown', (event) => {
    if (!bar.contains(event.target)) showSwatches(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') showSwatches(false);
  });

  note.addEventListener('keydown', (event) => {
    const format = Notes.formatShortcut(event);
    if (!format) return;
    event.preventDefault();
    apply(format);
  });

  // The title stays unformatted, whether asked by shortcut or by a browser menu.
  title.addEventListener('keydown', (event) => {
    if (Notes.formatShortcut(event)) event.preventDefault();
  });
  title.addEventListener('beforeinput', (event) => {
    if (event.inputType.startsWith('format')) event.preventDefault();
  });

  /* ---------- Phones: the toolbar sits at the bottom, above the keyboard ---------- */

  const atBottom = () => getComputedStyle(bar).position === 'fixed';

  // Typing at the end of a long note must not happen behind the toolbar.
  function keepCursorVisible() {
    if (bar.hidden || !atBottom() || document.activeElement !== note) return;
    const selection = window.getSelection();
    if (!selection.rangeCount || !selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    const container = range.startContainer;
    const element = container.nodeType === Node.ELEMENT_NODE
      ? container.childNodes[range.startOffset] || container
      : container.parentNode;
    const rect = range.getClientRects()[0] ||
      (element !== note && element.getBoundingClientRect ? element.getBoundingClientRect() : null);
    if (!rect) return;
    const hidden = rect.bottom - (bar.getBoundingClientRect().top - 8);
    if (hidden > 0) window.scrollBy(0, hidden);
  }
  note.addEventListener('input', () => requestAnimationFrame(keepCursorVisible));
  note.addEventListener('keyup', () => requestAnimationFrame(keepCursorVisible));

  // Browsers that lay the keyboard over the page (instead of shrinking it) need the bar lifted.
  const viewport = window.visualViewport;
  if (viewport) {
    const lift = () => {
      const covered = viewport.scale > 1.01 ? 0 : window.innerHeight - viewport.height - viewport.offsetTop;
      document.documentElement.style.setProperty('--wn-keyboard', Math.max(0, Math.round(covered)) + 'px');
    };
    viewport.addEventListener('resize', () => {
      lift();
      requestAnimationFrame(keepCursorVisible);
    });
    viewport.addEventListener('scroll', lift);
  }

  refresh();
})();
