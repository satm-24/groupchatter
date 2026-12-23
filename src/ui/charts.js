/* The drawings inside the book. */

// Seats around a table, ordered so people who answer each other sit together.
function seatOrder(ids, M) {
  const o = ids.slice(), n = o.length, at = i => o[(i + n) % n];
  const score = () => { let s = 0; for (let i = 0; i < n; i++) s += M[o[i]][at(i + 1)]; return s; };
  let best = score();
  for (let pass = 0, moved = true; moved && pass < 20; pass++) {
    moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      [o[i], o[j]] = [o[j], o[i]];
      const v = score();
      if (v > best) { best = v; moved = true; } else [o[i], o[j]] = [o[j], o[i]];
    }
  }
  return o;
}

function lunchTable(ids, M, sel, onPick) {
  // On a phone the table is drawn taller, so names stay readable.
  const phone = innerWidth < 560, n = ids.length, W = phone ? 400 : 720, H = phone ? (n > 8 ? 620 : 500) : 600, cx = W / 2, cy = H / 2 - 8, big = n <= 8;
  const w = phone ? (big ? 58 : 44) : big ? 74 : n <= 11 ? 60 : 50, hh = w * 142 / 120, rx = W / 2 - w / 2 - 14, ry = H / 2 - hh / 2 - 26;
  const order = seatOrder(ids, M), seat = {};
  order.forEach((id, k) => { const a = -Math.PI / 2 + k / n * 2 * Math.PI; seat[id] = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  let max = 1; for (const a of ids) for (const b of ids) if (a !== b) max = Math.max(max, M[a][b]);
  const lines = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = order[i], b = order[j], v = M[a][b]; if (!v) continue;
    const on = sel === a || sel === b;
    lines.push({ on, el: s('path', { d: `M${seat[a]}Q${cx} ${cy} ${seat[b]}`, fill: 'none', stroke: on ? RED : INK, 'stroke-width': (1 + 13 * v / max).toFixed(1), 'stroke-linecap': 'round', opacity: sel === null ? (.16 + .6 * v / max).toFixed(2) : on ? 1 : .1 }) });
  }
  lines.sort((a, b) => a.on - b.on);
  return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'map', role: 'group', 'aria-label': 'Lunch table seating map' },
    s('ellipse', { cx, cy, rx: rx * .74, ry: ry * .7, fill: WHITE, stroke: INK, 'stroke-width': 3 }), lines.map(l => l.el),
    order.map(id => {
      const [x, y] = seat[id], face = portraitOf(id, { attrs: { x: x - w / 2, y: y - hh / 2, width: w, height: hh } });
      const g = s('g', { role: 'button', tabindex: 0, 'aria-pressed': sel === id ? 'true' : 'false', 'aria-label': nm(id), 'data-k': 'seat' + id }, face,
        s('rect', { x: x - w / 2, y: y - hh / 2, width: w, height: hh, fill: 'none', stroke: sel === id ? RED : INK, 'stroke-width': sel === id ? 6 : 2.5 }),
        s('text', { x, y: y + hh / 2 + 20, class: 'halo', 'font-size': phone ? (big ? 17 : 15) : big ? 19 : 16 }, short(nm(id), big && !phone ? 13 : 9)));
      g.addEventListener('click', () => onPick(sel === id ? null : id));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(sel === id ? null : id); } });
      return g;
    }));
}

// Two people don't need a table. They get a seesaw: whoever texts more sits lower.
function seesaw(a, b, shareA) {
  const tilt = Math.max(-15, Math.min(15, (.5 - shareA) * 70)), r = tilt * Math.PI / 180, L = 235, cx = 360, cy = 330;
  const end = k => [cx + k * L * Math.cos(r), cy + k * L * Math.sin(r)];
  const sit = (id, k) => { const [x, y] = end(k), w = 128, hh = w * 142 / 120; return [portraitOf(id, { attrs: { x: x - w / 2, y: y - hh - 8, width: w, height: hh } }), s('rect', { x: x - w / 2, y: y - hh - 8, width: w, height: hh, fill: 'none', stroke: INK, 'stroke-width': 3 }), s('text', { x, y: y + (innerWidth < 560 ? 46 : 34), 'font-size': innerWidth < 560 ? 34 : 21 }, short(nm(id), 16))]; };
  const [x1, y1] = end(-1.18), [x2, y2] = end(1.18);
  return s('svg', { viewBox: '0 0 720 500', class: 'map', role: 'img', 'aria-label': `${nm(a)} sent ${pct(shareA)} of the texts, ${nm(b)} sent ${pct(1 - shareA)}` },
    s('path', { d: `M${cx} ${cy}L${cx - 58} 448H${cx + 58}Z`, fill: RED, stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('path', { d: `M${x1} ${y1}L${x2} ${y2}`, stroke: INK, 'stroke-width': 13, 'stroke-linecap': 'round' }), sit(a, -1), sit(b, 1));
}

function moodBars(people) {
  const max = Math.max(.02, ...people.map(p => Math.max(p.pos, p.neg)));
  const row = (label, face, neg, pos, cls) => h('li', { class: cls }, face, h('b', {}, label), h('div', { class: 'duo' }, neg, pos));
  const side = (v, n, cls, word) => hint(h('span', { class: cls }, h('i', { css: { width: (v / max * 76).toFixed(1) + '%' } }), pct(v)), () => [plural(n, word + ' text'), pct(v, 1) + ' of everything they sent']);
  return h('ul', { class: 'mood' },
    row('', h('span'), h('span', { class: 'neg' }, 'Grumpy'), h('span', { class: 'pos' }, 'Happy'), 'duohead'),
    people.map(p => row(nm(p.i), portraitOf(p.i), side(p.neg, p.negN, 'neg', 'grumpy'), side(p.pos, p.posN, 'pos', 'happy'))));
}

// Texts per week (or month, for long histories), with one person picked out in red.
function timeline(weeks, sel) {
  let bins = weeks, unit = 'Week of ';
  if (weeks.length > 110) {
    const m = new Map();
    for (const w of weeks) { const d = new Date(w.t), k = d.getFullYear() * 12 + d.getMonth(); if (!m.has(k)) m.set(k, { t: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), by: w.by.map(() => 0) }); w.by.forEach((v, i) => { m.get(k).by[i] += v; }); }
    bins = [...m.values()]; unit = '';
  }
  const sum = b => b.by.reduce((x, y) => x + y, 0), max = Math.max(1, ...bins.map(sum));
  const marks = []; let lastX = -1;
  bins.forEach((b, i) => {
    const d = new Date(b.t), p = i ? new Date(bins[i - 1].t) : null, x = i / bins.length;
    const months = bins.length > 60 ? 3 : bins.length > 20 ? 2 : 1;
    if ((!p || d.getMonth() !== p.getMonth()) && (unit === '' ? d.getMonth() === 0 || !p : d.getMonth() % months === 0 || !p) && (lastX < 0 || x - lastX > .09) && x < .95) { marks.push([x, d.toLocaleDateString('en-US', d.getMonth() === 0 || !p || unit === '' ? innerWidth < 560 ? { month: 'short' } : { month: 'short', year: 'numeric' } : { month: 'short' })]); lastX = x; }
  });
  return h('figure', { class: 'weeks' },
    h('div', { class: 'plot', role: 'img', 'aria-label': `Texts over time. The peak was ${num(max)}.` }, h('span', { class: 'peak' }, num(max) + ' at the peak'), bins.map(b => {
      const t = sum(b), v = sel === null ? 0 : b.by[sel];
      const col = h('div', { class: 'col' }, h('i', { css: { height: (t / max * 100).toFixed(2) + '%' } }, sel !== null && h('u', { css: { height: t ? (v / t * 100).toFixed(1) + '%' : '0' } })));
      return hint(col, () => [h('b', {}, unit ? unit + day(b.t) : day(b.t, { month: 'long', year: 'numeric' })), plural(t, 'text'), sel !== null && `${nm(sel)}: ${num(v)}`].filter(Boolean));
    })),
    h('div', { class: 'ax' }, marks.map(([x, t]) => h('span', { css: { left: (x * 100).toFixed(2) + '%' } }, t))));
}

function bellSchedule(people) {
  return h('div', { class: 'bell' }, people.map(p => {
    const max = Math.max(1, ...p.hours), peak = p.hours.indexOf(max);
    return [h('b', { 'aria-label': `${nm(p.i)}, busiest around ${hour(peak)}` }, nm(p.i)), p.hours.map((v, i) => hint(h('i', { css: { opacity: (v ? .1 + .9 * v / max : .05).toFixed(2) } }), () => [h('b', {}, `${nm(p.i)}, ${hour(i)}`), plural(v, 'text')]))];
  }), h('b'), Array.from({ length: 24 }, (_, i) => h('span', {}, i % 6 === 0 ? hour(i) : '')));
}

function standings(rows, A) {
  const vals = rows.map(r => r.score === null ? 0 : r.score), max = Math.max(...vals.map(Math.abs)) || 1;
  return h('div', {}, h('p', { class: 'small' }, A.unit), h('ul', { class: 'bars' }, rows.slice(0, 6).map((r, i) => h('li', { class: i ? '' : 'on' }, h('span', { class: 'n' }, nm(r.who)), h('span', { class: 'bar', css: { width: Math.max(1, Math.max(0, vals[i]) / max * 100).toFixed(1) + '%' } }), h('span', { class: 'v' }, r.score === null ? 'n/a' : A.v(r))))));
}

const starburst = () => { let d = ''; for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, r = i % 2 ? 50 : 59; d += (i ? 'L' : 'M') + (60 + r * Math.cos(a)).toFixed(1) + ' ' + (60 + r * Math.sin(a)).toFixed(1); } return s('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, s('path', { d: d + 'Z', fill: RED })); };
