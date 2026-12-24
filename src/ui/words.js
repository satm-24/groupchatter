/* What we noticed, and the word cloud. */

/* ---------- what we noticed ---------- */
function noticedPage() {
  const ps = present(); if (ps.length < 2) return null;
  return section('noticed', 'sky', h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'What we noticed', why('Each line comes from a real count, and only shows up when that person stands out from the rest of the chat. The jokes are ours. The numbers are yours.')),
    h('p', { class: 'lead' }, 'We watched quietly and took notes. Everybody has something.'))),
    h('ul', { class: 'noticed' }, ps.map(p => {
      const L = S.notes.get(p.i).lines, more = L.length - 3;
      return h('li', {}, birdOf(p.i), h('div', {}, h('h3', {}, nm(p.i)),
        L.length ? [h('p', { class: 'big' }, L[0].text), L.slice(1, 3).map(l => h('p', {}, l.text))] : h('p', { class: 'big' }, `Sent ${plural(p.msgs, 'text')}. Not enough to go on, which is suspicious in itself.`),
        L.length > 0 && h('button', { class: 'link', type: 'button', 'data-k': 'note' + p.i, onclick: () => profile(p.i) }, more > 0 ? `${num(more)} more on ${p.i ? nm(p.i) : 'you'}` : `See ${p.i ? 'the' : 'your'} full profile`)));
    })));
}

/* ---------- common calls ---------- */
const TOPIC_NAMES = ['Food', 'Sleep', 'Work', 'School', 'Money', 'Drinks', 'The gym', 'Pets', 'Love life', 'Shows and games', 'Getting places', 'The weather'];
const wordOf = v => v.own ? v.text : v.term;
// The person who says it most, and how much of it is them.
const topOf = v => { const n = Math.max(...v.by); return { who: v.by.indexOf(n), n, part: n / v.n }; };
const isOwned = v => v.n >= 4 && present().length > 2 && topOf(v).part >= .6;

// How much of the word falls in the last third of these dates, next to how much of the chat does.
function drift(v) {
  const R = S.report, cut = R.first + (R.last - R.first) * 2 / 3, all = R.weeks.map(w => [w.t, w.by.reduce((a, b) => a + b, 0)]);
  const chat = all.filter(w => w[0] + 3.5 * DAY > cut).reduce((a, w) => a + w[1], 0) / Math.max(1, R.total), word = v.bins.slice(12).reduce((a, b) => a + b, 0) / v.n;
  return R.last - R.first > 45 * DAY && chat > .08 && v.n >= 9 ? word / chat : 1;
}
function verdict(v) {
  const ps = present(), t = topOf(v), order = ps.map(p => p.i).sort((a, b) => v.by[b] - v.by[a]), d = drift(v), sayers = ps.filter(p => v.by[p.i] > 0).length, name = nm(t.who);
  if (ps.length > 1 && t.part === 1) return `Only ${t.who ? name + ' says' : 'you say'} this. ${num(v.n)} times, no takers.`;
  if (isOwned(v)) return `Basically ${t.who ? `${name}${/s$/i.test(name) ? '\'' : '\'s'}` : 'your'} word. Everyone else is borrowing it.`;
  if (d <= .4) return 'Dying out. It had a good run.';
  if (d >= 1.9) return 'On the rise. It has been everywhere lately.';
  if (ps.length > 3 && (v.by[order[0]] + v.by[order[1]]) / v.n >= .75) return `A ${nm(order[0])} and ${nm(order[1])} thing.`;
  if (ps.length > 2 && sayers === ps.length && t.part < 1.6 / ps.length) return 'Everybody says it, about evenly. It belongs to the chat now.';
  if (ps.length > 2 && sayers === ps.length) return `Everybody says it. ${t.who ? name + ' just says' : 'You just say'} it more.`;
  return `${t.who ? name + ' leads' : 'You lead'} with ${num(t.n)}.`;
}
// One plain sentence on how often it comes up.
function pace(v) {
  const days = Math.max(1, (S.report.last - S.report.first) / DAY), gap = days / v.n;
  return gap < .75 ? `about ${num(Math.max(2, v.n / days))} times a day` : gap < 1.5 ? 'about once a day' : gap < 11 ? `about every ${num(Math.max(2, gap))} days` : gap < 45 ? `about every ${num(Math.max(2, gap / 7))} weeks` : 'only now and then';
}

function paintVocab() {
  const el = $('vocab'), R = S.report, C = S.cloud; if (!el) return;
  const note = 'The page only sees words from a fixed list we wrote: slang and everyday things like "gym" or "tacos". Anything else your chat repeats, like an inside joke, only shows in Receipts, and only while names are showing.';
  const head = (t, ...x) => h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Common calls', why(note, true)), t && h('p', { class: 'lead' }, t), x));
  if (R.mode === 'numbers') { paint(el, h('div', { class: 'wrap' }, head(''), lockedNote('word cloud'))); return; }
  const ps = present(); if (C.who !== null && !ps.some(p => p.i === C.who)) C.who = null;
  const count = v => C.who === null ? v.n : v.by[C.who];
  // A lone word that isn't on the list has to come up more before it earns a spot.
  const all = shownWords(R).filter(v => count(v) >= (v.own && !/\s/.test(v.text) ? 6 : 2)).sort((a, b) => count(b) - count(a) || b.n - a.n);
  if (!shownWords(R).length) { paint(el, h('div', { class: 'wrap' }, head('Nothing has come up often enough in these dates to call it a habit. Try a longer stretch.'))); return; }
  const list = all.slice(0, innerWidth < 560 ? 30 : 48), v = list.find(x => x.id === C.word) || list[0];
  const chip = (id, t) => h('button', { type: 'button', 'data-k': 'say' + id, 'aria-pressed': String(C.who === id), onclick: () => { C.who = id; C.word = null; paintVocab(); } }, t);
  const pick = id => { C.word = id; paintVocab(); if (innerWidth <= 900) { const c = el.querySelector('.call'); if (c) c.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } };
  const topics = TOPIC_NAMES.map((t, k) => { const by = ps.map(p => p.topics[k]), n = by.reduce((a, b) => a + b, 0), m = Math.max(...by); return { t, n, who: ps[by.indexOf(m)].i, part: m / n }; }).filter(x => x.n >= 5).sort((a, b) => b.n - a.n).slice(0, 6);
  const sigs = ps.map(p => ({ i: p.i, s: S.notes.get(p.i).sig })).filter(x => x.s.length), seen = new Set();
  const phrases = R.vocab.some(x => x.own);
  paint(el, h('div', { class: 'wrap' }, head('The words this chat runs on. Bigger means it comes up more. Tap one for its backstory.'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Whose words' }, chip(null, 'Everyone'), ps.map(p => chip(p.i, nm(p.i)))),
    h('div', { class: 'calls' }, h('div', {}, list.length ? cloud(list, count, v.id, isOwned, pick) : h('p', { class: 'lead' }, `${nm(C.who)} ${C.who ? 'hasn\'t' : 'haven\'t'} repeated anything enough to count. A rare bird.`),
        list.some(isOwned) && h('p', { class: 'small key2' }, h('em', {}, 'Red'), ' means it\'s mostly one person\'s word.')),
      v && callCard(v)),
    R.mode === 'gist' && h('div', { class: 'row small', css: { 'margin-top': '14px' } }, h('span', {}, 'Want your chat\'s own phrases and inside jokes in here, with examples? That takes Receipts.'), h('button', { class: 'link', type: 'button', 'data-k': 'more', onclick: privacyDialog }, 'Change what it reads')),
    R.mode === 'receipts' && phrases && S.show !== 'names' && h('p', { class: 'small', css: { 'margin-top': '20px' } }, 'Your chat\'s own phrases are hidden while names are, because they could give people away.'),
    sigs.length > 0 && ps.length > 1 && [h('h3', { class: 'sub' }, 'Everyone\'s catchphrase', why('The word each person uses most compared with everyone else, not just the word they use most.')),
      h('ul', { class: 'sigs' }, sigs.map(({ i, s }) => { const w = s.find(x => !seen.has(x.word)) || s[0]; seen.add(w.word); return h('li', {}, birdOf(i), h('div', {}, h('b', { class: 't' }, w.word), h('span', {}, h('strong', {}, nm(i)), w.mine === w.n ? `, all ${num(w.n)} of them` : `, ${num(w.mine)} of ${num(w.n)}`))); }))],
    topics.length > 1 && [h('h3', { class: 'sub' }, 'What it\'s usually about', why('Counts texts that mention something from a short list for each subject. Plenty of texts are about nothing at all, and those aren\'t counted.')),
      h('ul', { class: 'about' }, topics.map(x => h('li', {}, h('b', {}, x.t), h('span', { class: 'bar', css: { width: (x.n / topics[0].n * 100).toFixed(1) + '%' } }), h('span', {}, `${num(x.n)} texts, ${x.part > .5 ? 'mostly' : 'led by'} ${x.who ? nm(x.who) : 'you'}`))))]));
}

// Everything we know about one word.
function callCard(v) {
  const R = S.report, rows = present().map(p => ({ i: p.i, n: v.by[p.i] })).filter(r => r.n).sort((a, b) => b.n - a.n), most = rows[0].n, max = Math.max(1, ...v.bins), step = (R.last - R.first) / v.bins.length;
  const date = t => day(t, { month: 'short', day: 'numeric', ...(R.last - R.first > 300 * DAY ? { year: 'numeric' } : {}) });
  return h('div', { class: 'call', 'aria-live': 'polite' }, h('p', { class: 't' }, wordOf(v)), v.meaning && h('p', { class: 'latin' }, v.meaning),
    h('p', { class: 'verdict' }, verdict(v)),
    h('ul', { class: 'bars' }, rows.slice(0, 4).map((r, k) => h('li', { class: k ? '' : 'on' }, h('span', { class: 'n' }, nm(r.i)), h('span', { class: 'bar', css: { width: Math.max(1, r.n / most * 100).toFixed(1) + '%' } }), h('span', { class: 'v' }, num(r.n))))),
    h('div', { class: 'spark', role: 'img', 'aria-label': `How often it came up over time, from ${day(R.first)} to ${day(R.last)}` }, v.bins.map((n, k) => hint(h('i', {}, h('u', { css: { height: (n / max * 100).toFixed(1) + '%' } })), () => [h('b', {}, 'From ' + date(R.first + step * k)), plural(n, 'time')]))),
    h('p', { class: 'small' }, `Said ${plural(v.n, 'time')}, ${pace(v)}. ${R.whole ? 'First said by' : 'First in these dates:'} ${v.first.who || !R.whole ? nm(v.first.who) : 'you'}, ${date(v.first.t)}. Last heard ${date(v.last)}.`),
    S.show === 'names' && v.quotes.length > 0 && v.quotes.map(q => h('blockquote', { class: 'quote' }, q.text, h('small', {}, `${nm(q.who)}, ${day(q.t)}`))));
}
