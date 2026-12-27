/* The charts inside the guide. */

// Spots around the pond, ordered so people who answer each other sit together.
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

function pondMap(ids, M, sel, onPick) {
  // On a phone the pond is drawn taller, so names stay readable.
  const phone = innerWidth < 560, n = ids.length, W = phone ? 400 : 720, H = phone ? (n > 8 ? 640 : 500) : 600, cx = W / 2, cy = H / 2 - 10, big = n <= 8;
  const r = phone ? (big ? 33 : 26) : big ? 47 : n <= 11 ? 39 : 33, rx = W / 2 - r - 16, ry = H / 2 - r - 28;
  const order = seatOrder(ids, M), seat = {};
  order.forEach((id, k) => { const a = -Math.PI / 2 + k / n * 2 * Math.PI; seat[id] = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  let max = 1; for (const a of ids) for (const b of ids) if (a !== b) max = Math.max(max, M[a][b]);
  const lines = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = order[i], b = order[j], v = M[a][b]; if (!v) continue;
    const on = sel === a || sel === b;
    lines.push({ on, v, el: s('path', { d: `M${seat[a]}Q${cx} ${cy} ${seat[b]}`, fill: 'none', stroke: on ? RED : INK, 'stroke-width': (1 + 13 * v / max).toFixed(1), 'stroke-linecap': 'round', opacity: sel === null ? (.14 + .5 * v / max).toFixed(2) : on ? 1 : .1 }) });
  }
  lines.sort((a, b) => a.on - b.on || a.v - b.v);
  // A big flock would be a solid knot of lines, so only the strongest show until someone is tapped.
  if (n > 8 && sel === null) lines.splice(0, lines.length - n * 2);
  const X = f => (cx + f * rx).toFixed(1), Y = f => (cy + f * ry).toFixed(1);
  return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'map', role: 'group', 'aria-label': 'Map of who answers who, drawn around a pond' },
    s('path', { d: `M${X(-.8)} ${Y(.06)}C${X(-.8)} ${Y(-.4)} ${X(-.4)} ${Y(-.62)} ${X(0)} ${Y(-.62)}S${X(.82)} ${Y(-.44)} ${X(.82)} ${Y(0)}S${X(.44)} ${Y(.68)} ${X(.04)} ${Y(.68)}S${X(-.8)} ${Y(.5)} ${X(-.8)} ${Y(.06)}Z`, fill: SKY }),
    lines.map(l => l.el),
    order.map(id => {
      const [x, y] = seat[id], on = sel === id, w = r * 1.42;
      const g = s('g', { role: 'button', tabindex: 0, 'aria-pressed': on ? 'true' : 'false', 'aria-label': `${nm(id)}, the ${birdName(id)}`, 'data-k': 'seat' + id },
        s('circle', { cx: x, cy: y, r, class: 'spot', fill: on ? OCHRE : PAPER, stroke: INK, 'stroke-width': 2.5 }), birdOf(id, { x: x - w / 2, y: y - w / 2, width: w, height: w }),
        s('text', { x, y: y + r + 21, 'font-size': phone ? (big ? 18 : 16) : big ? 20 : 17 }, short(nm(id), big ? (phone ? 11 : 15) : n <= 12 ? 12 : 10)));
      g.addEventListener('click', () => onPick(on ? null : id));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(on ? null : id); } });
      return g;
    }));
}

// Two people don't need a map. They share a branch, and whoever texts more weighs it down.
function branch(a, b, shareA) {
  const tilt = Math.max(-13, Math.min(13, (.5 - shareA) * 70)), t = tilt * Math.PI / 180, cx = 360, cy = 330, phone = innerWidth < 560;
  const at = k => [cx + k * 225 * Math.cos(t), cy + k * 225 * Math.sin(t)];
  const sit = (id, k) => {
    const [x, y] = at(k), B = Birds.LIST[S.birds[id]], low = B.box[1] + B.box[3], z = Math.min(200 / B.box[3], 190 / B.box[2]), foot = B.post ? low : 0;
    return [s('g', { transform: `translate(${(x - (B.box[0] + B.box[2] / 2) * z).toFixed(1)} ${(y - 7 - foot * z).toFixed(1)}) scale(${z.toFixed(2)})` }, B.post && Birds.post(B.box[1] - 6, low), Birds.shapes(S.birds[id])),
      s('text', { x, y: y + (phone ? 54 : 44), 'font-size': phone ? 34 : 23 }, short(nm(id), 16))];
  };
  return s('svg', { viewBox: '0 0 720 480', class: 'map', role: 'img', 'aria-label': `${nm(a)} sent ${pct(shareA)} of the texts, ${nm(b)} sent ${pct(1 - shareA)}` },
    s('path', { d: `M${cx - 17} ${cy + 2}H${cx + 17}L${cx + 24} 480H${cx - 24}Z`, fill: '#5B4030' }),
    s('path', { d: `M${at(-1.5)}L${at(1.5)}`, stroke: '#5B4030', 'stroke-width': 15, 'stroke-linecap': 'round' }), sit(a, -1), sit(b, 1));
}

/* Places words from biggest to smallest, each on a widening spiral until it finds a free spot.
 * Drawn at the real width of the screen, so words on a phone stay big enough to read and tap. */
function wordCloud(list, label, sel, onPick) {
  const W = Math.max(260, Math.min(1200, document.documentElement.clientWidth - 40)), phone = W < 520, words = list.slice(0, phone ? 32 : 60);
  const g = h('canvas').getContext('2d'), top = Math.max(...words.map(v => v.size)), low = Math.min(...words.map(v => v.size));
  const small = phone ? 18 : 21, flat = phone ? 1 : .4, room = phone ? 440 : 470;
  const lay = big => {
    const put = [];
    for (const v of words.slice().sort((a, b) => b.size - a.size)) {
      let z = small + (big - small) * (top === low ? .4 : (v.size - low) / (top - low));
      const face = () => { g.font = `800 ${z}px Vollkorn, Georgia, serif`; return g.measureText(v.w); };
      const fit = W * .9 / face().width; if (fit < 1) z *= fit;
      const m = face(), pad = phone ? 5 : 7, w = m.width + pad * 2, up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent, hh = Math.max(24, up + down + pad * 1.4);
      for (let a = 0; a < 900; a += .14) {
        const r = a * 1.9, x = Math.cos(a) * r - w / 2, y = Math.sin(a) * r * flat - hh / 2;
        if (x < -W / 2 || x + w > W / 2 || put.some(o => x < o.x + o.w && o.x < x + w && y < o.y + o.h && o.y < y + hh)) continue;
        put.push({ v, z, x, y, w, h: hh, tx: x + pad, ty: y + (hh + up - down) / 2 }); break;
      }
    }
    return put;
  };
  // Shrinks the biggest words until the cloud fits on one screen.
  let big = phone ? 62 : 124, put = lay(big);
  const tall = () => Math.max(...put.map(o => o.y + o.h)) - Math.min(...put.map(o => o.y));
  while (tall() > room && big > small * 1.7) put = lay(big *= .86);
  const y0 = Math.min(...put.map(o => o.y)) - 4, y1 = Math.max(...put.map(o => o.y + o.h)) + 4;
  return s('svg', { viewBox: `${-W / 2} ${y0.toFixed(1)} ${W} ${(y1 - y0).toFixed(1)}`, class: 'cloud', role: 'group', 'aria-label': label }, put.map((o, k) => {
    const on = sel === o.v.w;
    const el = s('g', { role: 'button', tabindex: 0, 'data-k': 'word' + o.v.w, 'aria-pressed': String(on), 'aria-label': `${o.v.w}, ${plural(o.v.size, 'text')}`, class: on ? 'on' : o.v.red ? 'one' : null, css: { '--at': Math.min(k * 14, 500) + 'ms' } },
      s('rect', { x: o.x.toFixed(1), y: o.y.toFixed(1), width: o.w.toFixed(1), height: o.h.toFixed(1), rx: 6 }), s('text', { x: o.tx.toFixed(1), y: o.ty.toFixed(1), 'font-size': o.z.toFixed(1) }, o.v.w));
    el.addEventListener('click', () => onPick(o.v.w));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(o.v.w); } });
    return el;
  }));
}

// `group` is one bar for everybody, for chats too big to go person by person.
function moodBars(people, group) {
  const max = Math.max(.02, ...(group ? [group] : people).map(p => Math.max(p.pos, p.neg)));
  const row = (label, bird, neg, pos, cls) => h('li', { class: cls }, bird, h('b', {}, label), h('div', { class: 'duo' }, neg, pos));
  const side = (v, n, cls, word) => hint(h('span', { class: cls }, h('i', { css: { width: (v / max * 76).toFixed(1) + '%' } }), pct(v)), () => [plural(n, word + ' text'), pct(v, 1) + ' of the texts it could judge']);
  return h('ul', { class: 'mood' },
    row('', h('span'), h('span', { class: 'neg' }, 'Squawks (grumpy)'), h('span', { class: 'pos' }, 'Songs (happy)'), 'duohead'),
    group && row('Everyone', Birds.icon('pigeon'), side(group.neg, group.negN, 'neg', 'grumpy'), side(group.pos, group.posN, 'pos', 'happy')),
    people.map(p => row(nm(p.i), birdOf(p.i), side(p.neg, p.negN, 'neg', 'grumpy'), side(p.pos, p.posN, 'pos', 'happy'))));
}

// Texts per week (or month, for long histories), with one person picked out in yellow.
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

// `all` adds a row for the whole chat, for groups too big to give everyone a row.
function bellSchedule(people, all) {
  const rows = [...(all ? [['Everyone', all]] : []), ...people.map(p => [nm(p.i), p.hours])];
  return h('div', { class: 'bell' }, rows.map(([name, hours]) => {
    const max = Math.max(1, ...hours), peak = hours.indexOf(max);
    return [h('b', { 'aria-label': `${name}, busiest around ${hour(peak)}` }, name), hours.map((v, i) => hint(h('i', { css: { opacity: (v ? .1 + .9 * v / max : .05).toFixed(2) } }), () => [h('b', {}, `${name}, ${hour(i)}`), plural(v, 'text')]))];
  }), h('b'), Array.from({ length: 24 }, (_, i) => h('span', {}, i % 6 === 0 ? hour(i) : '')));
}

function standings(rows, A) {
  const vals = rows.map(r => r.score === null ? 0 : r.score), max = Math.max(...vals.map(Math.abs)) || 1;
  return h('div', { class: 'standings' }, h('p', {}, A.unit), h('ul', { class: 'bars' }, rows.slice(0, 6).map((r, i) => h('li', { class: i ? '' : 'on' }, h('span', { class: 'n' }, nm(r.who)), h('span', { class: 'bar', css: { width: Math.max(1, Math.max(0, vals[i]) / max * 100).toFixed(1) + '%' } }), h('span', { class: 'v' }, r.score === null ? 'n/a' : A.v(r))))));
}
