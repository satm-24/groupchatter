/* The pages for a chat between two people. Nothing here ranks anyone: each row just shows which way it leans. */
// Which rows have enough behind them to show, who leads each one, and by how much. `at` is person A's side of it, from 0 to 1.
function sideRows(R = S.report) {
  const [A, B] = R.people, thinOne = Math.min(A.msgs, B.msgs) < FAIR;
  return SIDE.map(q => {
    if (q.words && (R.mode === 'numbers' || R.lost) || q.id === 'media' && S.demo) return null;
    const a = q.n(A), b = q.n(B); if (a === undefined || b === undefined || Number.isNaN(a + b)) return null;   // guides made before this count existed
    if (q.time || q.size) {
      if (!a || !b || thinOne) return null;
      const at = q.time ? b / (a + b) : a / (a + b), even = Math.max(a, b) / Math.min(a, b) < (q.time ? 1.25 : 1.15);
      return { ...q, at, even, lead: even ? null : at > .5 ? A.i : B.i, gap: Math.abs(at - .5), va: q.v(a), vb: q.v(b) };
    }
    if (a + b < q.min || q.d && thinOne) return null;
    const x = q.d ? a / q.d(A) : a, y = q.d ? b / q.d(B) : b, at = x / (x + y);
    // Close enough to be luck counts as even.
    const even = Math.abs(at - .5) < .05 || (q.d ? Math.abs(x - y) < 1.3 * Math.sqrt((a + b) / (q.d(A) + q.d(B)) * (1 / q.d(A) + 1 / q.d(B))) : Math.abs(a - b) < 1.3 * Math.sqrt(a + b));
    return { ...q, at, even, lead: even ? null : at > .5 ? A.i : B.i, gap: Math.abs(at - .5), va: q.v(x), vb: q.v(y) };
  }).filter(Boolean);
}
const leanWords = r => r.even ? 'Pretty even' : `${nm(r.lead)}, ${r.gap < .12 ? 'by a little' : r.gap < .3 ? 'clearly' : 'by a mile'}`;
function lean(r) {
  const [A, B] = S.report.people, spot = Math.max(7, Math.min(93, 100 - r.at * 100)), who = r.even ? null : r.lead;
  return h('li', {}, h('h3', {}, r.t, why(howLong(r.how))),
    h('div', { class: 'wireline', 'aria-hidden': 'true' }, h('span', { class: r.even || r.lead === A.i ? 'v' : 'v dim' }, h('small', {}, short(nm(A.i), 14)), r.va),
      h('div', { class: 'wirebar' }, h('i', { class: 'mid' }), h('i', { class: r.even ? 'perch even' : 'perch', css: { left: spot + '%' } }, who === null ? null : birdOf(who))),
      h('span', { class: r.even || r.lead === B.i ? 'v' : 'v dim' }, h('small', {}, short(nm(B.i), 14)), r.vb)),
    proofOf(r),
    h('p', {}, h('strong', {}, leanWords(r)), h('span', { class: 'sr' }, `. ${nm(A.i)} ${r.va}, ${nm(B.i)} ${r.vb}.`)));
}
// In Receipts, a short quote from whoever leads. A chat that has ended keeps them folded away until you ask.
const QUOTED = { plans: 'plans', laughs: 'clown', sweet: 'sunny', slang: 'slang', caps: 'caps' };
function proofOf(r) {
  const a = S.report.awards.find(x => x.id === QUOTED[r.id]); if (r.even || !a || !a.quote || !a.rows || a.rows[0].who !== r.lead || S.show === 'hidden' || ended() && !S.everyone.quotes) return null;
  return h('blockquote', { class: 'quote', css: { 'margin-inline': 0 } }, a.quote.text, h('small', {}, day(a.quote.t)));
}
function sidePage() {
  const R = S.report, [A, B] = R.people, hi = A.share >= B.share ? A : B, lo = hi === A ? B : A, rows = sideRows();
  const lead = !lo.msgs ? `${nm(lo.i)} ${verb(lo.i, 'haven\'t', 'hasn\'t')} texted back in these dates.` : Math.abs(A.share - B.share) < .06 ? 'Dead even. You two are weirdly balanced.'
    : hi.share < .72 ? `${nm(hi.i)} ${verb(hi.i, 'send', 'sends')} a bit more of the texts, ${pct(hi.share)} to ${pct(lo.share)}.`
      : `${nm(hi.i)} ${verb(hi.i, 'do', 'does')} most of the singing, with ${pct(hi.share)} of the texts. ${nm(lo.i)} ${verb(lo.i, 'listen', 'listens')}${lo.given >= 5 ? `, and left ${plural(lo.given, 'reaction')}` : ''}.`;
  return section('side', 'paper', h('div', { class: 'pond' }, branch(A.i, B.i, A.share), h('div', {}, h('h2', {}, 'Side by side'), h('p', { class: 'lead' }, lead),
    rows.length > 0 && h('p', { css: { 'margin-top': '14px' } }, 'Below, the bird leans toward whoever does it more. When it\'s too close to call, nobody lands.'))),
    rows.length > 0 && h('ul', { class: 'leans' }, rows.map(lean)), R.mode === 'receipts' && ended() && R.awards.some(a => a.quote) && h('div', { class: 'row', css: { 'margin-top': '26px' } }, h('button', { class: 'btn', type: 'button', 'data-k': 'quotes', onclick: () => { S.everyone.quotes = !S.everyone.quotes; paintBook(); } }, S.everyone.quotes ? 'Hide the quotes' : 'Show a few quotes')), R.lost && langNote('plans, sweet texts and slang'), R.mode === 'numbers' && h('div', { css: { 'margin-top': '34px' } }, lockedNote('plans, slang or sweet texts here')));
}

// The nearest book by length, so a big number means something.
function bookLength(n) {
  if (n < 1400) return null;
  const [len, name] = BOOKS.filter(b => b[0] <= n * 1.12).pop(), x = n / len;
  return x < 1.15 ? `about as long as ${name}` : x < 1.75 ? `longer than ${name}` : `about ${x < 10 ? (Math.round(x * 2) / 2).toString().replace('.5', ' and a half') : num(x)} times ${name}`;
}
const wordsFact = n => { const b = n ? bookLength(n) : null; return b && [`${num(n < 10000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000)} words`, `in all. That's ${b}.`]; };
const topTap = p => { if (!p.taps) return null; const n = p.taps.reduce((x, y) => x + y, 0), k = p.taps.indexOf(Math.max(...p.taps)); return n >= 10 && p.taps[k] >= n * .3 ? TAPS[k] : null; };
/* Things that happened between the two of them. Each is left out unless there's enough to back it up. */
function moments() {
  const R = S.report, P = R.pair, [A, B] = R.people, out = [], add = (big, text) => out.push([big, text]); if (!P) return out;
  if (R.first === S.first && !S.since) add(day(R.first), 'is the first text in this file.');
  if (P.days >= 3) add(plural(P.days, 'day'), `you both texted${P.run >= 3 ? `, with ${num(P.run)} of them in a row` : ''}.`);
  if (P.talk && P.talk.n >= 12) add(plural(P.talk.n, 'text'), `in your longest duet, on ${day(P.talk.from)}, without a half-hour gap.`);
  const w = wordsFact(R.words); if (w) add(...w);
  const tally = (d, does, what) => { const [x, y] = d; if (x + y < 14) return; const even = Math.abs(x - y) < 1.3 * Math.sqrt(x + y), i = x > y ? A.i : B.i, [hi, lo] = x > y ? [x, y] : [y, x]; even ? add('Even', `on who sends ${what}, ${num(x)} to ${num(y)}.`) : add(nm(i), `${verb(i, ...does)}, with ${what} ${num(hi)} times to ${num(lo)}.`); };
  tally(P.dawn || [0, 0], ['sing first', 'sings first'], 'the first text of the morning'); tally(P.dusk || [0, 0], ['have last call', 'has last call'], 'the last text of the night');
  if (R.jinx) add(plural(R.jinx.n, 'time'), 'you both sent the same words within a minute of each other. Same brain.');
  const ta = topTap(A), tb = topTap(B); if (ta && tb) add(ta === tb ? cap(ta.replace(/^a /, '')) : `${cap(ta.replace(/^a /, ''))} and ${tb.replace(/^a /, '')}`, ta === tb ? 'is what you both react with most.' : `are your go-to reactions, ${nm(A.i)} and ${nm(B.i)} in that order.`);
  for (const p of [A, B]) { const a = P.then[p.i], b = P.now[p.i]; if (a && b && a > b * 1.3 && a > 3e5) add(wait(b), `is how long ${verb(p.i, 'you take', nm(p.i) + ' takes')} to reply lately. It used to be ${wait(a)}.`); }
  if (P.hush && P.hush.to - P.hush.from > 4 * DAY && R.total >= 100 && Date.now() - R.last < 90 * DAY) add(plural(Math.round((P.hush.to - P.hush.from) / DAY), 'day'), `was the longest quiet. ${nm(P.hush.who)} came back first, on ${day(P.hush.to)}.`);
  return out;
}
function storyPage() {
  const all = moments(); if (all.length < 3) return null;
  return section('story', 'pine', h('h2', {}, 'Your story so far'), h('dl', { class: 'log' }, all.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))));
}
// What stands out about a group, as a strip under the birds.
function asides() {
  const R = S.report, C = R.crowd, out = [], add = (v, t) => out.push([v, t]);
  if (C) { add(plural(C.half, 'person', 'people'), `${C.half === 1 ? 'sends' : 'send'} half of all the texts.`); if (C.silent) add(plural(C.silent, 'person', 'people'), `${C.silent === 1 ? 'hasn\'t' : 'haven\'t'} texted in these dates. In a group this size, that's normal.`); if (C.regulars) add(plural(C.regulars, 'regular'), 'who turn up at least every other week.'); }
  const w = wordsFact(R.words); if (w) add(...w);
  if (R.jinx && !big()) add(plural(R.jinx.n, 'time'), `${nm(R.jinx.a)} and ${nm(R.jinx.b)} sent the same words within a minute of each other. Same brain.`);
  if (R.asked >= 20) add(pct(R.ignored / R.asked), 'of questions got nothing back for three hours. Tumbleweed.');
  return out.slice(0, 4);
}
