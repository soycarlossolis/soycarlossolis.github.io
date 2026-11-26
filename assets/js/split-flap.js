/*
  Split-flap display for the homepage H1.

  The real, indexable H1 text lives in .flap-text and is never modified.
  This script only builds and animates the decorative .flap-board, which is
  aria-hidden. Settings come from hugo.toml → [params.heroFlap]:
    words    → data-words    (JSON array; words[0] is the indexed word)
    interval → data-interval (seconds each word stays on screen)
*/
(() => {
  // If anything goes wrong, show the plain H1 text again.
  const fallback = () => document.documentElement.classList.remove('flap-js');

  const board = document.querySelector('.flap-board');
  if (!board) return fallback();

  const title = board.closest('.flap-title');
  let words, rows;
  try {
    words = JSON.parse(board.dataset.words || '[]');
    rows = JSON.parse(board.dataset.rows || '[]');
  } catch (e) {
    return fallback(); // Bad config: keep the plain H1 text.
  }
  if (!words.length || rows.length !== 3) return fallback();

  const intervalMs = Math.max(0.5, parseFloat(board.dataset.interval) || 3) * 1000;
  const width = Math.max(...words.map((w) => [...w].length));
  // The physical order of the flaps. Each tile advances one position per flip
  // (wrapping at the end) until it reaches its target, like a real board.
  const CHARS = [...' AÁBCDEÉFGHIÍJKLMNÑOÓPQRSTUÚÜVWXYZ'];
  const HALF_MS = 50;        // duration of each half of one flip (~0.1 s per step)
  // "Reduce motion" is only honoured when hugo.toml sets respectReducedMotion = true.
  const respectReducedMotion = board.dataset.respectReducedMotion === 'true';
  const reduceMotion = respectReducedMotion &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pad = (word) => {
    const chars = [...word.toUpperCase()];
    while (chars.length < width) chars.push(' ');
    return chars;
  };

  const half = (cls, ch) => {
    const el = document.createElement('span');
    el.className = cls;
    const inner = document.createElement('span');
    inner.textContent = ch;
    el.appendChild(inner);
    return el;
  };

  const makeTile = (ch) => {
    const tile = document.createElement('span');
    tile.className = 'tile';
    tile.dataset.ch = ch;
    tile.append(half('half top', ch), half('half bottom', ch));
    return tile;
  };

  const makeRow = (chars, variable) => {
    const row = document.createElement('span');
    row.className = 'flap-row' + (variable ? ' flap-row--variable' : '');
    chars.forEach((ch) => row.appendChild(makeTile(ch)));
    return row;
  };

  // Build the board: fixed row, variable row, fixed row.
  board.style.setProperty('--cols', String(Math.max(width, ...rows.map((r) => [...r].length))));
  board.append(
    makeRow([...rows[0].toUpperCase()], false),
    makeRow(pad(words[0]), true),
    makeRow([...rows[2].toUpperCase()], false)
  );
  title.classList.add('flap-ready');

  if (words.length < 2) return;

  const tiles = [...board.querySelectorAll('.flap-row--variable .tile')];
  const setText = (el, ch) => { el.firstChild.textContent = ch; };

  // One physical flip from the tile's current character to `next`.
  const flipOnce = async (tile, next) => {
    const prev = tile.dataset.ch;
    const top = tile.querySelector('.top');
    const bottom = tile.querySelector('.bottom');

    // "Reduce motion" on: change the character instantly, without the flip.
    if (reduceMotion) {
      setText(top, next);
      setText(bottom, next);
      tile.dataset.ch = next;
      return;
    }

    const flapTop = half('half top flap', prev);
    const flapBottom = half('half bottom flap', next);
    flapBottom.style.transform = 'rotateX(90deg)';
    tile.append(flapTop, flapBottom);

    setText(top, next); // revealed behind the falling flap
    await flapTop.animate(
      [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)' }],
      { duration: HALF_MS, easing: 'ease-in', fill: 'forwards' }
    ).finished;
    await flapBottom.animate(
      [{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }],
      { duration: HALF_MS, easing: 'ease-out', fill: 'forwards' }
    ).finished;

    setText(bottom, next);
    flapTop.remove();
    flapBottom.remove();
    tile.dataset.ch = next;
  };

  // Advance through CHARS, one flap at a time, until the target shows.
  const flipTo = async (tile, target) => {
    if (tile.dataset.ch === target) return;
    let cursor = CHARS.indexOf(tile.dataset.ch);
    // Characters outside the board's set: jump straight to the target.
    if (reduceMotion || cursor === -1 || !CHARS.includes(target)) return flipOnce(tile, target);
    while (tile.dataset.ch !== target) {
      cursor = (cursor + 1) % CHARS.length;
      await flipOnce(tile, CHARS[cursor]);
    }
  };

  const showWord = (word) =>
    Promise.all(pad(word).map((ch, i) => flipTo(tiles[i], ch)));

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const whenVisible = () =>
    document.hidden
      ? new Promise((r) => document.addEventListener('visibilitychange', function on() {
          if (!document.hidden) { document.removeEventListener('visibilitychange', on); r(); }
        }))
      : Promise.resolve();

  // Infinite loop: words[0] → words[1] → … → last → back to words[0].
  (async () => {
    let i = 0;
    for (;;) {
      await wait(intervalMs);
      await whenVisible();
      i = (i + 1) % words.length;
      await showWord(words[i]);
    }
  })();
})();
