(function () {
  'use strict';

  const storage = () => window.localStorage;
  const byId = (id) => document.getElementById(id);

  // Look everything up before any saved HTML goes into the page, so it cannot shadow these ids.
  const title = byId('wn-title');
  const note = byId('wn-note');
  const welcome = byId('wn-welcome');
  const startButton = byId('wn-start');
  const aaButton = byId('wn-aa');
  const panel = byId('wn-panel');
  const choiceButtons = Array.from(panel.querySelectorAll('[data-pref]'));
  const themeButton = byId('wn-theme');
  const fullScreenButton = byId('wn-fullscreen');
  const downloadButton = byId('wn-download');
  const trashButton = byId('wn-trash');
  const confirmMessage = byId('wn-confirm');
  const warning = byId('wn-warning');
  const wordCount = byId('wn-words');
  const formatBar = byId('wn-format');
  const themeColor = document.querySelector('meta[name="theme-color"]');

  const prefs = Notes.loadPrefs(storage);
  let theme = Notes.loadTheme(storage);

  /* ---------- The note ---------- */

  // True from "Start writing" until the first save of the note.
  let newNote = false;

  function showEditor(showNote) {
    welcome.hidden = showNote;
    note.hidden = !showNote;
    title.contentEditable = String(showNote);
    downloadButton.disabled = !showNote;
    formatBar.hidden = !showNote;
    updateWordCount();
  }

  // Shows what is saved. Loading never writes, so a saved note is left exactly as it is.
  function showSaved() {
    const content = Notes.read(storage, Notes.KEYS.content);
    const header = Notes.read(storage, Notes.KEYS.header);
    newNote = false;
    title.innerHTML = header === null ? Notes.WELCOME_TITLE : header;
    note.innerHTML = content === null ? '' : content;
    showEditor(content !== null);
  }

  function startWriting() {
    if (Notes.read(storage, Notes.KEYS.header) === null) title.textContent = Notes.TITLE_PLACEHOLDER;
    newNote = true;
    showEditor(true);
    note.focus();
  }

  function save(element) {
    const key = element === title ? Notes.KEYS.header : Notes.KEYS.content;
    let saved = Notes.write(storage, key, element.innerHTML);
    if (element === note && newNote) {
      // Keep the title that goes with a new note, or a reload would bring back the welcome title.
      if (Notes.read(storage, Notes.KEYS.header) === null) {
        saved = Notes.write(storage, Notes.KEYS.header, title.innerHTML) && saved;
      }
      newNote = false;
    }
    warning.textContent = saved ? '' : 'Not saved: this browser is blocking storage or it is full.';
    if (element === note) updateWordCount();
  }

  let countQueued = false;
  function updateWordCount() {
    if (countQueued) return;
    countQueued = true;
    requestAnimationFrame(() => {
      countQueued = false;
      const words = note.hidden ? null : Notes.countWords(note.innerText);
      wordCount.textContent = words === null ? '' : `${words} ${words === 1 ? 'word' : 'words'}`;
    });
  }

  /* ---------- Typing, pasting and dropping ---------- */

  function select(range) {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  // Enter and Tab write the same markup as the first version of the app.
  function onKeyDown(event) {
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Tab')) return;
    const selection = window.getSelection();
    if (!selection.rangeCount) return;
    event.preventDefault();
    const range = selection.getRangeAt(0);
    let last;
    if (event.key === 'Enter') {
      range.deleteContents();
      range.insertNode(document.createElement('br'));
      range.collapse(false);
      last = document.createTextNode('​'); // gives the cursor somewhere to sit
    } else {
      last = document.createTextNode('    ');
    }
    range.insertNode(last);
    range.setStartAfter(last);
    range.collapse(true);
    select(range);
    save(event.currentTarget);
  }

  // Inserts at the cursor as plain text, keeping line breaks.
  function insertText(element, text) {
    if (!text) return;
    const html = Notes.plainTextToHtml(text);
    // execCommand keeps Undo working and fires `input`, which saves.
    if (document.execCommand('insertHTML', false, html)) return;
    const selection = window.getSelection();
    if (!selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(range.createContextualFragment(html));
    range.collapse(false);
    select(range);
    save(element);
  }

  function rangeAtPoint(x, y) {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    const position = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
    if (!position) return null;
    const range = document.createRange();
    range.setStart(position.offsetNode, position.offset);
    return range;
  }

  // The text being dragged, when the drag started inside the title or note.
  let dragged = null;

  document.addEventListener('dragstart', () => {
    const selection = window.getSelection();
    const inEditor = selection.rangeCount && !selection.isCollapsed &&
      (title.contains(selection.anchorNode) || note.contains(selection.anchorNode));
    dragged = inEditor ? selection.getRangeAt(0).cloneRange() : null;
  });
  document.addEventListener('dragend', () => { dragged = null; });

  function onDrop(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const text = event.dataTransfer.getData('text/plain');
    const target = rangeAtPoint(event.clientX, event.clientY);
    const source = dragged;
    dragged = null;
    if (!text || !target || !element.contains(target.startContainer)) return;
    if (source && source.isPointInRange(target.startContainer, target.startOffset)) return;
    element.focus();
    // Dragging within the page moves the text; holding Ctrl or Alt copies it.
    if (source && !event.ctrlKey && !event.altKey) {
      select(source);
      document.execCommand('delete');
    }
    target.collapse(true);
    select(target);
    insertText(element, text);
  }

  [title, note].forEach((element) => {
    element.addEventListener('input', () => save(element));
    element.addEventListener('keydown', onKeyDown);
    element.addEventListener('paste', (event) => {
      event.preventDefault();
      insertText(element, event.clipboardData.getData('text/plain'));
    });
    element.addEventListener('drop', onDrop);
    element.addEventListener('dragover', (event) => {
      // Without this a dropped file would be opened or embedded by the browser.
      if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    });
  });

  title.addEventListener('click', () => {
    if (title.textContent === Notes.TITLE_PLACEHOLDER) title.textContent = '';
  });
  startButton.addEventListener('click', startWriting);

  /* ---------- Appearance ---------- */

  function applyPrefs() {
    Object.assign(document.body.dataset, prefs);
    choiceButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(prefs[button.dataset.pref] === button.dataset.value));
    });
  }

  function applyTheme() {
    document.body.className = theme;
    const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    themeButton.title = label;
    themeButton.setAttribute('aria-label', label);
    themeColor.content = theme === 'dark' ? '#363837' : '#ffffff';
  }

  function showPanel(open) {
    panel.hidden = !open;
    aaButton.setAttribute('aria-expanded', String(open));
  }

  aaButton.addEventListener('click', () => showPanel(panel.hidden));
  choiceButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const { pref, value } = button.dataset;
      prefs[pref] = value;
      Notes.savePref(storage, pref, value);
      applyPrefs();
    });
  });

  themeButton.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    Notes.write(storage, Notes.KEYS.theme, theme);
    applyTheme();
  });

  /* ---------- Full screen ---------- */

  const page = document.documentElement;
  const enterFullScreen = page.requestFullscreen || page.webkitRequestFullscreen;
  const leaveFullScreen = document.exitFullscreen || document.webkitExitFullscreen;
  const isFullScreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);

  // Driven by the browser's own event, so the icon is right after Esc or the Android back gesture.
  function showFullScreenState() {
    const full = isFullScreen();
    const label = full ? 'Exit full screen' : 'Full screen';
    fullScreenButton.classList.toggle('wn-full', full);
    fullScreenButton.title = label;
    fullScreenButton.setAttribute('aria-label', label);
  }

  fullScreenButton.hidden = !enterFullScreen; // iPhones have no page full screen
  fullScreenButton.addEventListener('click', () => {
    const result = isFullScreen() ? leaveFullScreen.call(document) : enterFullScreen.call(page);
    if (result) result.catch(() => {});
  });
  document.addEventListener('fullscreenchange', showFullScreenState);
  document.addEventListener('webkitfullscreenchange', showFullScreenState);

  /* ---------- Download ---------- */

  downloadButton.addEventListener('click', () => {
    const file = new Blob([Notes.textFile(title.innerText, note.innerText)], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = Notes.fileName(title.innerText);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  /* ---------- Delete ---------- */

  let confirmTimer = null;

  function armTrash(armed) {
    clearTimeout(confirmTimer);
    confirmTimer = armed ? setTimeout(() => armTrash(false), 5000) : null;
    trashButton.classList.toggle('wn-armed', armed);
    confirmMessage.textContent = armed ? 'Delete this note? Tap the trash again to confirm.' : '';
  }

  trashButton.addEventListener('click', () => {
    if (confirmTimer === null) {
      showPanel(false);
      armTrash(true);
      return;
    }
    armTrash(false);
    // Only the note: the theme and appearance choices stay.
    Notes.remove(storage, Notes.KEYS.content);
    Notes.remove(storage, Notes.KEYS.header);
    warning.textContent = '';
    showSaved();
  });

  /* ---------- Closing the panel and cancelling delete ---------- */

  document.addEventListener('pointerdown', (event) => {
    if (!panel.contains(event.target) && !aaButton.contains(event.target)) showPanel(false);
    if (!trashButton.contains(event.target)) armTrash(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!panel.hidden) {
      showPanel(false);
      aaButton.focus();
    }
    armTrash(false);
  });

  applyTheme();
  applyPrefs();
  showFullScreenState();
  showSaved();
})();
