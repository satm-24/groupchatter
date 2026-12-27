/* Builds the page piece by piece. Text always goes in as text, never as markup, so a
 * contact named "<img onerror=...>" is just an odd name. The browser enforces this too. */
const NS = 'http://www.w3.org/2000/svg';
function fill(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'css') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(5)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const h = (tag, attrs, ...kids) => fill(document.createElement(tag), attrs, kids);
const s = (tag, attrs, ...kids) => fill(document.createElementNS(NS, tag), attrs, kids);
const $ = id => document.getElementById(id);
const put = (el, ...kids) => { el.replaceChildren(...kids.flat(5).filter(k => k !== null && k !== undefined && k !== false)); return el; };

const INK = '#16352D', RED = '#B8391F', SKY = '#BFDDE3', MOSS = '#DCE9DD', OCHRE = '#EDB548', PAPER = '#F3F6F2';

const num = n => Math.round(n).toLocaleString('en-US');
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
const plural = (n, one, many) => num(n) + ' ' + (n === 1 ? one : many || one + 's');
const day = (t, o) => new Date(t).toLocaleDateString('en-US', o || { month: 'short', day: 'numeric', year: 'numeric' });
const hour = i => (i % 12 || 12) + (i < 12 ? ' am' : ' pm');
function wait(ms) {
  if (!ms) return 'n/a';
  const m = ms / 6e4;
  if (m < 1) return Math.max(1, Math.round(ms / 1e3)) + ' sec';
  if (m < 90) return Math.round(m) + ' min';
  return (m / 60).toFixed(1) + ' hr';
}
const iso = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* One tooltip for the whole page. Works on hover, keyboard focus and tap. */
const tip = h('div', { id: 'tip', role: 'tooltip', hidden: true });
let tipFor = null;
function showTip(el, content, x, y) {
  tipFor = el; put(tip, ...(Array.isArray(content) ? content : [content]).map(c => typeof c === 'string' ? h('span', {}, c) : c)); tip.hidden = false;
  const r = tip.getBoundingClientRect(), b = el.getBoundingClientRect();
  const cx = x === undefined ? b.left + b.width / 2 : x, top = y === undefined ? b.top : y;
  tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, cx - r.width / 2)) + 'px';
  tip.style.top = (top - r.height - 10 < 8 ? (y === undefined ? b.bottom : y) + 14 : top - r.height - 10) + 'px';
}
// Emptied as well as hidden, so a name from the last hover can't outlive "Erase everything".
const hideTip = () => { tip.hidden = true; tip.replaceChildren(); tip.removeAttribute('style'); tipFor = null; };
addEventListener('scroll', hideTip, { passive: true, capture: true });
addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
function hint(el, content) {
  const get = () => typeof content === 'function' ? content() : content;
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(el, get()); });
  el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideTip(); });
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) showTip(el, get()); });
  el.addEventListener('blur', hideTip);
  return el;
}
/* The little "?" used for every explanation. `lock` marks the ones about privacy. */
function why(text, lock) {
  const b = h('button', { type: 'button', class: lock ? 'why lock' : 'why', 'aria-label': lock ? 'Why this is private' : 'How this works', 'aria-description': text }, lock
    ? s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path', { d: 'M4 7V5a4 4 0 0 1 8 0v2h1v7H3V7zm2 0h4V5a2 2 0 0 0-4 0z', fill: 'currentColor' })) : '?');
  b.addEventListener('click', e => { e.stopPropagation(); if (tipFor === b && !tip.hidden && b.dataset.pin) { hideTip(); delete b.dataset.pin; } else { showTip(b, text); b.dataset.pin = 1; } });
  return hint(b, text);
}
