/* Starts everything up. */
// Going back or reloading would lose an open guide, so the browser asks first. A sandboxed frame can't ask, so the page around it does.
// All it ever hears from in here is one of two fixed words.
let guarded = false;
function guard(on) { if (on === guarded) return; guarded = on; if (!ONLINE && parent !== self) parent.postMessage(on ? 'open' : 'closed', '*'); }
addEventListener('beforeunload', e => { if (guarded && ONLINE) e.preventDefault(); });
// A file dropped beside the box would make the browser open it and throw the guide away.
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (S.view === 'import' && !S.busy && !(e.target.closest && e.target.closest('#drop,dialog')) && e.dataTransfer.files.length) takeFiles(e.dataTransfer.files); });
function render(where) {
  const app = $('app'); hideTip();
  const view = S.busy ? h('div', { class: 'sky busy' }, Birds.icon('mallard'), h('h2', {}, S.busy), h('p', { id: 'progress', role: 'status' }, S.demo ? 'One second' : 'Everything is happening on this computer'), h('button', { class: 'btn', type: 'button', onclick: stopReading }, 'Stop')) : { home, import: importer, book, safety }[S.view]();
  const k = !where && document.activeElement ? document.activeElement.getAttribute('data-k') : null;
  put(app, view);
  if (k) { const n = app.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) n.focus({ preventScroll: true }); }
  if (where === 'top') { scrollTo(0, 0); const t = app.querySelector('h1,h2'); if (t && render.ran) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  else if (where) { const t = $(where), top = t && t.querySelector('h2,h3'); if (t) t.scrollIntoView({ block: 'start' }); if (top) { top.tabIndex = -1; top.focus({ preventScroll: true }); } }
  render.ran = true; guard(S.view === 'book' && !S.demo && !S.busy);
}
// The tooltip has to live in the topmost layer to show over an open dialog.
document.addEventListener('focusin', e => { const d = e.target.closest('dialog'); (d || document.body).append(tip); });
document.addEventListener('pointerover', e => { const d = e.target.closest && e.target.closest('dialog'); const home = d || document.body; if (tip.parentNode !== home) home.append(tip); });
document.body.append(tip);
// The number of birds to a wire depends on the width, so redraw when it crosses over.
for (const w of [560, 900]) matchMedia(`(max-width:${w}px)`).addEventListener('change', () => { if (S.view === 'book' && S.report && !S.busy) paintBook(); });
render('top'); awake();
