// The logbook as a modal book: what its pages of finds say, its keys and what is read out. How it looks, its other two
// tabs (the places, the settings) and what is pressed on them are book-spread.js's.
import { COLLECTIBLES, KIND_LABELS } from './collectibles.js';
import { CSS, HTML, createSpread } from './book-spread.js';

const TITLES = Object.fromEntries(COLLECTIBLES.map(({ id, title }) => [id, title]));
const DESCRIPTIONS = Object.fromEntries(COLLECTIBLES.map(({ id, description }) => [id, description]));
export function formatFoundDate(date, timeZone) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone }).format(date);
}

export function openBookIndex(pages) {
  let index = 0, latest = -Infinity;
  for (const [i, page] of pages.entries()) {
    if (!page.found) continue;
    const date = page.date ?? -Infinity;
    if (date >= latest) { latest = date; index = i; }
  }
  return index;
}

export function bookPage(pages, index, titles = TITLES, summoned = [], timeZone, leaving = []) {
  const count = pages.length, complete = count > 0 && pages.every(p => p.found === true);
  index = count ? Math.max(0, Math.min(count - 1, index)) : 0;
  const page = pages[index], found = page?.found === true;
  const placed = new Set(summoned).has(page?.id);
  const summon = !found ? { state: 'locked', label: 'Summon into the pool', hint: 'Find it first to summon it. The boat brings home what drifts in at sea.' }
    : new Set(leaving).has(page?.id) ? { state: 'leaving', label: 'A gull is coming', hint: 'A gull is taking it away.' }
    : placed ? { state: 'placed', label: 'Send it back', hint: 'A gull will take it away.' }
      : { state: 'ready', label: 'Summon into the pool', hint: 'Summon it to see it float in the pool.' };
  return { summon, index, count, position: `Page ${count ? index + 1 : 0} of ${count}`,
    state: found ? 'filled' : 'empty', title: page ? (found ? titles[page.id] ?? null : KIND_LABELS[page.kind] ?? null) : null,
    text: found ? page.date == null ? 'Found.' : `Found on ${formatFoundDate(page.date, timeZone)}.` : 'Not found yet.',
    description: found ? DESCRIPTIONS[page.id] ?? null : null, canPrev: index > 0, canNext: index < count - 1,
    complete, note: complete ? 'Every page is found.' : pages.some(p => p.shelf > 1) ? 'The first shelf is full. A second shelf is open.' : null };
}

/** summon: the pool's side of a found item (index.js); settings, sound, places, onSet: the other tabs' (book-spread.js);
 * now() -> the time, for the date on the settings' stamp; cue(type): something is heard (sound.js HEARD). */
export function createBookView({ root, book, summon, signal, settings, sound, places, onSet, now, cue = () => {} }) {
  const ui = document.createElement('div');
  ui.className = 'book-ui';
  ui.innerHTML = `<style>${CSS}</style><dialog aria-labelledby="book-heading" data-tab="0"><h2 class="sr" id="book-heading">Book</h2>
<div class="sr" role="status" aria-live="polite"><p class="book-position"></p><p class="book-complete" hidden></p><p class="book-keep" hidden></p></div><p class="book-summon-hint sr" id="book-summon-hint" role="status" aria-live="polite"></p><div class="book-page sr" aria-live="polite" aria-atomic="true"><h3></h3><p></p><p class="book-description"></p></div>
${HTML}</dialog>`;
  const dialog = ui.querySelector('dialog'), position = ui.querySelector('.book-position'), page = ui.querySelector('.book-page');
  const title = page.querySelector('h3'), text = page.querySelector('p'), description = page.querySelector('.book-description'), complete = ui.querySelector('.book-complete'), keep = ui.querySelector('.book-keep');
  const summonButton = ui.querySelector('.book-summon'), hint = ui.querySelector('.book-summon-hint');
  const prev = ui.querySelector('.book-prev'), next = ui.querySelector('.book-next'), closeButton = ui.querySelector('.book-close');
  const on = (el, event, fn) => el.addEventListener(event, fn, { signal });
  const shown = new Map();
  function put(el, key, value) {   // write only when changed so live regions do not re-announce unchanged text
    let seen = shown.get(el);
    if (!seen) shown.set(el, seen = {});
    if (seen[key] === value) return;
    seen[key] = value;
    if (key === 'textContent' || key === 'hidden') el[key] = value;
    else if (key === 'state') el.dataset.state = value;
    else el.setAttribute(key, value);
  }
  let index = 0, opener = null, flags = '', keeps = null;
  const placedIds = pages => pages.filter(p => summon?.has(p.id)).map(p => p.id);
  const leavingIds = pages => pages.filter(p => summon?.leaving?.(p.id)).map(p => p.id);
  const foundFlags = pages => pages.map(p => `${p.found ? 1 : 0}${summon?.has(p.id) ? 1 : 0}${summon?.leaving?.(p.id) ? 1 : 0}:${p.date ?? ''}`).join('|');
  const modelOf = pages => bookPage(pages, index, TITLES, placedIds(pages), undefined, leavingIds(pages));
  function render(pages) {
    const model = modelOf(pages); index = model.index; flags = foundFlags(pages); keeps = book.keeps;
    const control = summon ? model.summon : bookPage([], 0).summon;
    put(summonButton, 'textContent', control.label); put(hint, 'textContent', control.hint);
    put(summonButton, 'aria-disabled', String(control.state !== 'ready' && control.state !== 'placed'));
    put(position, 'textContent', model.position); put(page, 'state', model.state);
    put(complete, 'textContent', model.note ?? ''); put(complete, 'hidden', model.note === null);
    put(keep, 'textContent', keeps ? '' : 'This browser is not keeping the book. It lasts while this page is open.'); put(keep, 'hidden', keeps);
    put(title, 'textContent', model.title ?? ''); put(title, 'hidden', model.title === null);
    put(text, 'textContent', model.text); put(description, 'textContent', model.description ?? ''); put(description, 'hidden', model.description === null);
    put(prev, 'aria-disabled', String(!model.canPrev)); put(next, 'aria-disabled', String(!model.canNext));
    spread?.show({ model: { ...model, summon: control }, pages, titles: TITLES, keeps, foot: keeps ? model.note : keep.textContent });
  }
  function close() {
    if (!dialog.open) return;
    dialog.close(); cue('bookShut');
    if (opener?.isConnected) opener.focus();
    opener = null;
  }
  const spread = createSpread({ dialog, settings, sound, places, onSet, close, cue, signal, today: () => formatFoundDate(now()).toUpperCase(), choose: (i) => { if (i !== index) cue('page'); index = i; render(book.pages); } });
  on(summonButton, 'click', () => {
    const pages = book.pages, model = modelOf(pages), id = pages[model.index]?.id;
    if (summon && model.summon.state === 'ready') { summon.request(id); render(book.pages); }
    else if (summon?.sendBack && model.summon.state === 'placed') { summon.sendBack(id); render(book.pages); }
  });
  on(prev, 'click', () => { if (index > 0) { index--; cue('page'); render(book.pages); } });
  on(next, 'click', () => { const pages = book.pages; if (index < pages.length - 1) { index++; cue('page'); render(pages); } });
  on(closeButton, 'click', close);
  // A key held before opening must still reach the world on release. A key pressed in the book stays the book's until it
  // is let go, even once the book has closed: its repeats reaching the world without its release would hold it down there.
  const bookKeys = new Set();
  window.addEventListener('keydown', e => { if (!dialog.open) { if (bookKeys.has(e.code)) e.stopImmediatePropagation(); return; } if (!e.repeat) bookKeys.add(e.code); e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } }, { signal, capture: true });
  window.addEventListener('keyup', e => { if (bookKeys.delete(e.code)) e.stopImmediatePropagation(); }, { signal, capture: true });
  window.addEventListener('blur', () => bookKeys.clear(), { signal });
  on(dialog, 'cancel', e => { e.preventDefault(); e.stopPropagation(); close(); });
  for (const event of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click', 'wheel']) {
    on(dialog, event, e => e.stopPropagation());
  }
  root.append(ui);
  if (signal.aborted) ui.remove();
  else signal.addEventListener('abort', () => { close(); ui.remove(); }, { once: true });
  return {
    /** from: what gets the focus back; tab: 0 the finds, 1 the places, 2 the settings. */
    open(from, tab = 0) {
      if (dialog.open || signal.aborted) return;
      opener = from; const pages = book.pages; index = openBookIndex(pages); render(pages); spread?.open(tab); dialog.showModal(); closeButton.focus(); cue('bookOpen');
    },
    close,
    frame(dt) { if (dialog.open) { const pages = book.pages; if (foundFlags(pages) !== flags || book.keeps !== keeps) render(pages); spread?.frame(dt); } },
    /** Laid out again: the words' size changed. */
    layout() { if (dialog.open) spread?.seat(); },
    get isOpen() { return dialog.open; },
    get index() { return index; },
  };
}
