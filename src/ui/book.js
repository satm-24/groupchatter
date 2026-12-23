/* The yearbook itself. */
const TABS = [['class', 'Class photo'], ['super', 'Superlatives'], ['mood', 'Mood'], ['lunch', 'Lunch table'], ['when', 'When you text'], ['vocab', 'Vocabulary'], ['cards', 'Report cards'], ['shared', 'Shared chats']];
const present = () => S.report.people.filter(p => p.msgs > 0);
const wonBy = i => S.report.awards.filter(a => a.rows && a.rows[0].who === i).sort((a, b) => AWARD_ORDER.indexOf(a.id) - AWARD_ORDER.indexOf(b.id));
const rangeWords = () => ({ 30: 'the past 30 days', 182: 'the past 6 months', 365: 'the past year', all: 'all time' })[S.range] || `${day(S.from)} to ${day(S.to)}`;
const goTo = id => { const el = $(id); if (el) { el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } };

/* Redraw a part of the page without losing the keyboard's place. */
function paint(el, kids) {
  const k = document.activeElement && el.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null;
  hideTip(); put(el, kids);
  if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) n.focus({ preventScroll: true }); }
}
function book() {
  setTimeout(() => { paintBar(); paintBook(); }, 0);
  return [h('div', { class: 'white' }, topBar()), S.demo && h('div', { class: 'inkbg' }, h('p', { class: 'wrap small', css: { 'padding-block': '9px', 'max-width': '1240px' } }, 'This is a sample. Everyone here is made up.')),
    h('div', { id: 'bar' }), h('div', { id: 'book' })];
}
function paintBar() {
  const bar = $('bar'); if (!bar) return;
  const rooms = S.rooms.filter(r => !r.tooBig);
  paint(bar, [h('div', { class: 'wrap' },
    h('select', { class: 'pickchat', 'aria-label': 'Chat', 'data-k': 'chat', onchange: e => pickRoom(Number(e.target.value)) }, S.rooms.map((r, k) => !r.tooBig && h('option', { value: r.id, selected: r.id === S.room }, roomName(r, k)))),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Dates' }, RANGES.map(([k, t]) => h('button', { type: 'button', 'data-k': 'r' + k, 'aria-pressed': String(S.range === k), onclick: () => { S.range = k; if (k === 'custom') paintBar(); else askReport(); } }, t))),
    S.range === 'custom' && h('div', { class: 'dates' }, ['from', 'to'].map(w => h('input', { type: 'date', class: 'field', 'data-k': w, 'aria-label': w === 'from' ? 'From date' : 'To date', value: iso(S[w]), min: iso(S.first), max: iso(Date.now()),
      onchange: e => { const t = new Date(e.target.value + (w === 'from' ? 'T00:00:00' : 'T23:59:59')).getTime(); if (!t) return; S[w] = t; if (S.from > S.to) { if (w === 'from') S.to = t + DAY - 1; else S.from = t - DAY + 1000; } askReport(); } }))),
    h('select', { class: 'field', 'aria-label': 'How names are shown', 'data-k': 'names', onchange: e => { S.show = e.target.value; paintBar(); paintBook(); } }, [['names', 'Names shown'], ['initials', 'Initials only'], ['hidden', 'Names hidden']].map(([v, t]) => h('option', { value: v, selected: S.show === v }, t))),
    h('button', { class: 'lockpill', type: 'button', 'data-k': 'priv', onclick: privacyDialog }, LOCK(), MODES[S.mode].name)),
    h('nav', { class: 'wrap', 'aria-label': 'Sections' }, h('div', { class: 'tabs', css: { width: '100%' } }, TABS.map(([id, t]) => h('a', { href: '#' + id, onclick: e => { e.preventDefault(); goTo(id); } }, t))))]);
}
const section = (id, cls, ...kids) => h('section', { id, class: cls + ' page' }, h('div', { class: 'wrap' }, kids));
function paintBook() {
  const el = $('book'); if (!el) return;
  if (!S.report.total) { paint(el, section('class', 'pink', h('h2', {}, 'Nobody showed up to picture day'), h('p', { class: 'lead' }, 'There are no texts in these dates. The last one was ' + day(S.last) + '.'), h('div', { class: 'row', css: { 'margin-top': '22px' } }, h('button', { class: 'btn go', type: 'button', onclick: () => { S.range = 'all'; askReport(); } }, 'Show all dates')))); return; }
  if (S.seat !== null && !S.report.people[S.seat].msgs) S.seat = null;
  if (S.who !== null && !S.report.people[S.who].msgs) S.who = null;
  S.guess = S.guess || newBallot();
  const order = ballotOrder(); if (!order.includes(S.guess.at)) S.guess.at = order[0];
  paint(el, [classPage(), h('section', { id: 'super', class: 'butter page' }), moodPage(), h('section', { id: 'lunch', class: 'sky page' }), h('section', { id: 'when', class: 'pink page' }), vocabPage(), h('section', { id: 'cards', class: 'white page' }), h('section', { id: 'shared', class: 'sky page' }), endPage()]);
  paintSuper(); paintLunch(); paintWhen(); paintCards(); paintShared();
}

/* ---------- class photo ---------- */
function classPage() {
  const R = S.report, here = present(), n = R.people.length, room = theRoom(), k = S.rooms.indexOf(room);
  const change = R.before ? (R.total - R.before) / R.before : null;
  const facts = [
    [num(R.total), change === null ? 'texts sent' : `texts, ${Math.abs(change) < .02 ? 'about the same as' : `${change > 0 ? 'up' : 'down'} ${pct(Math.abs(change))} on`} the same stretch before`],
    [plural(R.streak, 'day'), 'longest streak without a quiet day'],
    [num(R.busiest.n), 'texts on ' + day(R.busiest.t, { month: 'long', day: 'numeric' }) + ', the busiest day'],
    R.mode === 'numbers' ? [num(R.activeDays), 'days with at least one text'] : [num(R.planCount), 'plans floated']];
  const cols = n <= 2 ? 2 : n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : 5;
  return section('class', 'pink', h('div', { class: 'class' },
    h('div', {}, h('h1', { tabindex: -1, id: 'title', css: { 'font-size': 'clamp(40px,5.2vw,74px)' } }, roomName(room, k)),
      h('p', { class: 'lead' }, `${plural(n, 'person', 'people')}, ${rangeWords()}. Tap a face for the full story.`),
      h('dl', { class: 'facts' }, facts.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
      h('div', { class: 'row', css: { 'margin-top': '30px' } }, h('button', { class: 'btn go', type: 'button', onclick: shareDialog }, 'Make a page to share'))),
    h('div', { class: 'grid', css: { '--cols': cols } }, R.people.map(p => {
      const w = p.msgs ? wonBy(p.i)[0] : null;
      return h('button', { class: p.msgs ? 'tile' : 'tile away', type: 'button', 'data-k': 'tile' + p.i, onclick: () => profile(p.i) }, portraitOf(p.i), nm(p.i), h('em', {}, !p.msgs ? 'Not pictured' : w ? AWARDS[w.id].title.replace('MOST LIKELY TO SHOUT', 'Most likely to shout') : pct(p.share) + ' of the chat'));
    }))));
}
function profile(i) {
  const p = S.report.people[i], words = S.report.mode !== 'numbers', box = dialog('prof');
  const draw = () => {
    const wins = p.msgs ? wonBy(i) : [], facts = [[num(p.msgs), `texts, ${pct(p.share)} of the chat`], [wait(p.reply), 'usual time to reply'],
      ...(words ? [[`${pct(p.pos)} / ${pct(p.neg)}`, 'happy / grumpy texts'], [num(p.plans), 'plans started'], [p.answered ? `${num(p.downs)} / ${num(p.maybes)}` : 'n/a', 'said yes / said maybe'], [num(p.cancels), 'times cancelled']] : [[num(p.starts), 'times they revived the chat'], [num(p.given), 'reactions given']])];
    const speaks = [['Gen Z', p.z], ['millennial', p.m], ['old school', p.x]].sort((a, b) => b[1] - a[1])[0];
    const face = portraitOf(i, { attrs: { preserveAspectRatio: 'xMidYMid slice' } }); if (draw.flash) face.classList.add('flash');
    const field = h('input', { class: 'field', type: 'text', maxlength: 40, 'aria-label': 'Rename', value: S.alias[i] || S.names[i] });
    const rename = () => { S.alias[i] = field.value.trim().slice(0, 40); paintBar(); paintBook(); draw(); };
    put(box, face, h('div', { class: 'in' }, h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×'), h('h2', { class: 'name' }, nm(i)),
      wins.length ? h('ul', { class: 'say2' }, wins.slice(0, 5).map(a => h('li', { class: 'hand' }, AWARDS[a.id].title))) : h('p', { class: 'hand' }, p.msgs ? 'Shows up. Asks for nothing.' : 'Not pictured. No texts in these dates.'),
      p.msgs > 0 && h('dl', { class: 'facts' }, facts.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
      words && p.slang.length > 0 && h('p', { css: { 'margin-top': '18px' } }, h('strong', {}, 'Says a lot: '), p.slang.slice(0, 4).map(x => '"' + x[0] + '"').join(', '), speaks[1] > 4 && `. Speaks fluent ${speaks[0]}.`),
      words && p.emoji.length > 0 && h('p', {}, h('strong', {}, 'Top emoji: '), p.emoji.map(x => x[0]).join(' ')),
      h('div', { class: 'row', css: { 'margin-top': '18px' } }, h('button', { class: 'btn', type: 'button', onclick: () => { S.retake[i] = (S.retake[i] || 0) + 1; draw.flash = true; draw(); draw.flash = false; paintBook(); box.querySelector('.btn').focus(); } }, 'Retake photo')),
      i > 0 && S.show === 'names' && h('form', { class: 'rename', onsubmit: e => { e.preventDefault(); rename(); } }, field, h('button', { class: 'btn', type: 'button', onclick: rename }, 'Rename'))));
  };
  draw(); box.showModal();
}
function dialog(cls) {
  const d = h('dialog', { class: 'dlg' }), inner = h('div', { class: cls }); d.append(inner);
  d.addEventListener('close', () => { d.remove(); hideTip(); }); d.addEventListener('click', e => { if (e.target === d) d.close(); });
  $('dialogs').append(d);
  inner.showModal = () => d.showModal(); inner.close = () => d.close();
  // Tooltips have to sit inside an open dialog to show above it.
  d.append(h('span', { hidden: true })); return inner;
}

/* ---------- superlatives ---------- */
const newBallot = () => ({ at: null, picks: {}, all: false });
const ballotOrder = () => AWARD_ORDER.filter(id => S.report.awards.some(a => a.id === id && a.rows));
const award = id => S.report.awards.find(a => a.id === id);
function paintSuper() {
  const el = $('super'), G = S.guess, order = ballotOrder(); if (!el) return;
  if (!order.length) { paint(el, h('div', { class: 'wrap' }, h('h2', {}, 'Superlatives'), h('p', { class: 'lead' }, 'Not enough texts in these dates to hand out awards fairly. Try a longer stretch.'))); return; }
  const id = G.at, a = award(id), A = AWARDS[id], picked = G.picks[id], open = picked !== undefined || G.all, win = a.rows[0];
  const done = order.filter(x => G.picks[x] !== undefined), right = done.filter(x => G.picks[x] === award(x).rows[0].who).length;
  const at = order.indexOf(id), step = k => { G.at = order[(at + k + order.length) % order.length]; paintSuper(); };
  const n = present().length, cols = n <= 4 ? Math.max(3, n) : n <= 8 ? 4 : 5;
  const locked = S.report.awards.filter(x => x.locked).length;
  paint(el, h('div', { class: 'wrap' },
    h('div', { class: 'ballot' },
      h('div', {}, h('h2', {}, open ? A.title : A.ask, why(A.how + (A.small ? SMALL : ''))),
        h('p', { class: 'lead', role: 'status' }, open ? A.proof(win) : 'Tap who you think it is.'),
        done.length > 0 && !G.all && h('p', { class: 'hand', css: { 'margin-top': '20px' } }, `You've called ${right} of ${done.length}`),
        h('div', { class: 'row nav' }, h('button', { class: open ? 'btn go' : 'btn', type: 'button', 'data-k': 'next', onclick: () => step(1) }, open ? 'Next award' : 'Skip this one'), !G.all && h('button', { class: 'link', type: 'button', 'data-k': 'all', onclick: () => { G.all = true; paintSuper(); } }, 'Just show me who won'))),
      open ? h('div', { class: 'result' },
          h('div', { class: 'winner' }, portraitOf(win.who), picked !== undefined && h('div', { class: 'stamp' }, starburst(), h('b', {}, picked === win.who ? 'You called it' : 'Nope!'))),
          h('div', {}, h('p', { class: 'name' }, nm(win.who)), standings(a.rows, A), a.quote && S.show !== 'hidden' && h('blockquote', { class: 'quote', css: { margin: '18px 0 0' } }, a.quote.text, h('small', {}, day(a.quote.t)))))
        : h('div', { class: 'grid', css: { '--cols': cols } }, a.rows.slice().sort((x, y) => x.who - y.who).map(r => h('button', { class: 'tile', type: 'button', 'data-k': 'guess' + r.who, onclick: () => { G.picks[id] = r.who; paintSuper(); const b = el.querySelector('[data-k=next]'); if (b) b.focus({ preventScroll: true }); } }, portraitOf(r.who), nm(r.who))))),
    h('ul', { class: 'wall', 'aria-label': 'All awards' }, order.map(x => {
      const w = award(x).rows[0].who, shown = G.all || G.picks[x] !== undefined;
      return h('li', {}, h('button', { type: 'button', 'data-k': 'wall' + x, 'aria-current': x === id ? 'true' : null, onclick: () => { G.at = x; paintSuper(); const t = el.getBoundingClientRect(); if (t.top < -200) goTo('super'); } }, shown ? portraitOf(w) : h('i', { 'aria-hidden': 'true' }, '?'), h('span', {}, AWARDS[x].title, h('b', {}, shown ? nm(w) : 'Not opened'))));
    })),
    locked > 0 && h('p', { class: 'small', css: { 'margin-top': '22px' } }, `${locked} more awards need the words, like who says maybe and who cancels. `, h('button', { class: 'link', type: 'button', onclick: privacyDialog }, 'Change what it reads'))));
}

/* ---------- mood ---------- */
const lockedNote = what => h('div', { class: 'note' }, h('p', {}, `You picked Just the numbers, so the words were never opened and there's no ${what}.`), h('button', { class: 'link', type: 'button', onclick: privacyDialog }, 'Change what it reads'));
function moodPage() {
  const head = h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Mood', why('Each text gets a small score from its words and emoji. Slang counts: "you ate that" is good, "mid" is bad. Plain texts like "ok, on my way" count as neither. Sarcasm can fool it, and anything about illness, loss or a crisis is left out.')), S.report.mode !== 'numbers' && h('p', { class: 'lead' }, moodLine())));
  return section('mood', 'white', head, S.report.mode === 'numbers' ? lockedNote('mood score') : moodBars(present().slice().sort((a, b) => b.mood - a.mood)));
}
function moodLine() {
  const ps = present().filter(p => p.msgs >= 20); if (ps.length < 2) return 'Share of texts that read as happy or grumpy. The rest are neither.';
  const T = S.report.total, pos = ps.reduce((x, p) => x + p.posN, 0) / T, neg = ps.reduce((x, p) => x + p.negN, 0) / T, up = ps.slice().sort((a, b) => b.pos - a.pos)[0], dn = ps.slice().sort((a, b) => b.neg - a.neg)[0];
  return `${nm(up.i)} ${up.i ? 'has' : 'have'} the most happy texts and ${nm(dn.i)} ${dn.i ? 'has' : 'have'} the most grumpy ones. As a group you run ${pct(pos)} happy and ${pct(neg)} grumpy.`;
}

/* ---------- lunch table ---------- */
function paintLunch() {
  const el = $('lunch'), R = S.report, ids = present().map(p => p.i); if (!el) return;
  if (ids.length < 2) { paint(el, h('div', { class: 'wrap' }, h('h2', {}, 'Lunch table'), h('p', { class: 'lead' }, 'Only one person texted in these dates, so they\'re eating alone.'))); return; }
  if (ids.length === 2) {
    const [a, b] = ids, A = R.people[a], B = R.people[b], hi = A.share >= B.share ? A : B, tie = Math.abs(A.share - B.share) < .03;
    paint(el, h('div', { class: 'wrap lunch' }, seesaw(a, b, A.share), h('div', {}, h('h2', {}, 'Who carries it'), h('p', { class: 'lead' }, tie ? 'Dead even. You two are weirdly balanced.' : `${nm(hi.i)} ${hi.i ? 'sends' : 'send'} ${pct(hi.share)} of the texts.`),
      h('ul', { class: 'pairs', css: { 'margin-top': '20px' } }, [['Starts the conversation', A.starts, B.starts, num], ['Usual time to reply', A.reply, B.reply, wait], ['Double texts', A.doubles, B.doubles, num], ['Gets the laughs', A.laughs, B.laughs, num]].map(([t, x, y, f]) => h('li', {}, t, h('b', {}, `${nm(a)} ${f(x)}, ${nm(b)} ${f(y)}`)))))));
    return;
  }
  const M = R.reply.map((row, i) => row.map((v, j) => v + R.reply[j][i])), pairs = [];
  for (const i of ids) for (const j of ids) if (i < j) pairs.push([i, j, M[i][j]]);
  pairs.sort((a, b) => b[2] - a[2]);
  const sel = S.seat, mine = sel === null ? null : ids.filter(j => j !== sel).map(j => [j, R.reply[sel][j], R.reply[j][sel]]).sort((a, b) => b[1] - a[1]);
  const fan = sel === null ? null : ids.filter(j => j !== sel).sort((a, b) => R.reply[b][sel] / Math.max(1, R.people[b].msgs) - R.reply[a][sel] / Math.max(1, R.people[a].msgs))[0];
  paint(el, h('div', { class: 'wrap lunch' }, lunchTable(ids, M, sel, i => { S.seat = i; paintLunch(); }),
    h('div', {}, h('h2', {}, 'Lunch table', why('Whoever answers each other most sits together. A line is a reply: one person texting within 30 minutes of the other, plus reactions. Thicker means more.')),
      sel === null ? [h('p', { class: 'lead' }, `${nm(pairs[0][0])} and ${nm(pairs[0][1])} are inseparable. Tap anyone to see who they sit with.`), h('h3', { css: { 'margin-top': '24px' } }, 'Closest pairs'), h('ul', { class: 'pairs' }, pairs.slice(0, 5).map(([i, j, v]) => h('li', {}, `${nm(i)} and ${nm(j)}`, h('b', {}, plural(v, 'reply', 'replies')))))]
        : [h('p', { class: 'lead' }, `${nm(sel)} mostly ${sel ? 'answers' : 'answer'} ${nm(mine[0][0])}. ${nm(fan)} ${fan ? 'pays' : 'pay'} the most attention to ${sel ? nm(sel) : 'you'}.`), h('h3', { css: { 'margin-top': '24px' } }, `Who ${nm(sel)} ${sel ? 'replies' : 'reply'} to`), h('ul', { class: 'pairs' }, mine.slice(0, 7).map(([j, v]) => h('li', {}, nm(j), h('b', {}, num(v))))), h('button', { class: 'link', type: 'button', onclick: () => { S.seat = null; paintLunch(); } }, 'Show everyone')])));
}

/* ---------- when ---------- */
function paintWhen() {
  const el = $('when'), R = S.report, ps = present(); if (!el) return;
  const chip = (id, t) => h('button', { type: 'button', 'data-k': 'who' + id, 'aria-pressed': String(S.who === id), onclick: () => { S.who = id; paintWhen(); } }, t);
  const tot = Array.from({ length: 24 }, (_, i) => ps.reduce((x, p) => x + p.hours[i], 0)), peak = tot.indexOf(Math.max(...tot));
  paint(el, h('div', { class: 'wrap' }, h('div', { class: 'head', css: { 'margin-bottom': '18px' } }, h('div', {}, h('h2', {}, 'When you text'), h('p', { class: 'lead' }, `The chat peaks around ${hour(peak)}. Pick someone to see how much of it is them.`))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Highlight a person' }, chip(null, 'Everyone'), ps.map(p => chip(p.i, nm(p.i)))),
    timeline(R.weeks, S.who),
    h('h3', { class: 'sub' }, 'Bell schedule', why('Darker means more texts in that hour. Each row is shaded on its own scale, so a quiet person\'s pattern still shows. Times are in your time zone.')), bellSchedule(ps)));
}

/* ---------- vocabulary ---------- */
const GEN = { z: 'Gen Z', m: 'Millennial', x: 'Old school' };
function vocabPage() {
  const V = S.report.vocab;
  const top = v => { const i = v.by.indexOf(Math.max(...v.by)); return h('div', { class: 'who' }, h('span', {}, h('strong', {}, nm(i)), h('br'), `${num(v.by[i])} of ${num(v.n)}`), portraitOf(i)); };
  return section('vocab', 'butter', h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Vocabulary', why('Only words on our own slang list are counted, about 130 of them from three generations. No other words are ever listed here.', true)), h('p', { class: 'lead' }, 'The words this chat runs on, who says each one most, and what they mean if you\'re the parent in the group.'))),
    S.report.mode === 'numbers' ? lockedNote('vocabulary') : V.length ? h('ul', { class: 'vocab' }, V.map(v => h('li', {}, h('div', {}, h('span', { class: 't' }, v.term), h('p', {}, v.meaning, '. ', h('span', { class: 'small' }, GEN[v.gen] + '.'))), top(v)))) : h('p', {}, 'No slang in these dates. Very mature of you.'));
}

/* ---------- report cards ---------- */
const COLS = [
  ['msgs', 'Texts', p => p.msgs, num], ['share', 'Share', p => p.share, v => pct(v)], ['wpm', 'Words per text', p => p.wpm, v => v.toFixed(1), 1], ['mood', 'Mood score', p => p.mood * 100, v => (v > 0 ? '+' : '') + v.toFixed(0), 1], ['pos', 'Happy', p => p.pos, v => pct(v), 1], ['neg', 'Grumpy', p => p.neg, v => pct(v), 1],
  ['plans', 'Plans started', p => p.plans, num, 1], ['downs', 'Said yes', p => p.downs, num, 1], ['maybes', 'Said maybe', p => p.maybes, num, 1], ['cancels', 'Cancelled', p => p.cancels, num, 1],
  ['laughs', 'Laughs earned', p => p.laughs, num], ['given', 'Reactions given', p => p.given, num], ['reply', 'Reply time', p => p.reply, wait], ['doubles', 'Double texts', p => p.doubles, num], ['starts', 'Revived the chat', p => p.starts, num], ['kills', 'Last word', p => p.kills, num], ['night', 'After midnight', p => p.night, v => pct(v)], ['media', 'Photos sent', p => p.media, num]];
const cols = () => COLS.filter(c => !(c[4] && S.report.mode === 'numbers') && !(c[0] === 'media' && S.demo));
function paintCards() {
  const el = $('cards'); if (!el) return;
  const cs = cols(), [key, dir] = S.sort, sc = cs.find(c => c[0] === key) || cs[0];
  const rows = present().sort((a, b) => ((sc[2](a) || 0) - (sc[2](b) || 0)) * dir);
  const best = Object.fromEntries(cs.map(c => [c[0], Math.max(...rows.map(p => c[2](p) || 0))]));
  const copy = h('button', { class: 'btn', type: 'button', onclick: async () => { const ok = await copyText(tsv(cs, rows)); copy.textContent = ok ? 'Copied. Paste it into a spreadsheet' : 'Your browser blocked copying'; } }, 'Copy for a spreadsheet');
  paint(el, h('div', { class: 'wrap' }, h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Report cards'), h('p', { class: 'lead' }, `Every number behind the awards, for ${rangeWords()}. Tap a heading to sort. The highest in each column is marked.`)), copy),
    h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Report cards table' }, h('table', { class: 'cards' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Name'), cs.map(c => h('th', { scope: 'col', 'aria-sort': c === sc ? (dir < 0 ? 'descending' : 'ascending') : null }, h('button', { type: 'button', 'data-k': 'sort' + c[0], onclick: () => { S.sort = [c[0], c === sc ? -dir : -1]; paintCards(); } }, c[1]))))),
      h('tbody', {}, rows.map(p => h('tr', {}, h('td', {}, nm(p.i)), cs.map(c => { const v = c[2](p); return h('td', { class: v && v === best[c[0]] && rows.length > 1 ? 'top1' : null }, v === null ? 'n/a' : c[3](v)); }))))))));
}
// A name that starts with = + - or @ could run as a formula once pasted, so it gets a quote mark.
const cell = v => { const t = String(v).replace(/[\t\r\n]+/g, ' '); return /^[=+\-@]/.test(t) && !/^[+-]?[\d.,]+%?$/.test(t) ? "'" + t : t; };
const tsv = (cs, rows) => [['Name', ...cs.map(c => c[1])], ...rows.map(p => [nm(p.i), ...cs.map(c => { const v = c[2](p); return v === null ? '' : c[3](v); })])].map(r => r.map(cell).join('\t')).join('\n');
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* fall through to the older way */ }
  const a = h('textarea', { value: t, css: { position: 'fixed', opacity: 0 } }); document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); return ok;
}

/* ---------- shared chats ---------- */
function paintShared() {
  const el = $('shared'); if (!el) return;
  const O = S.overlap;
  if (!O) { paint(el, h('div', { class: 'wrap' }, h('h2', {}, 'Shared chats'))); return; }
  const here = O.people.filter(p => p.here).sort((a, b) => b.groups.length - a.groups.length || b.solo - a.solo), used = O.groups.map((g, i) => i).filter(i => here.some(p => p.groups.includes(i))).slice(0, 14);
  const solo = here.length === 1, title = i => { const r = S.rooms.find(x => x.id === O.groups[i].id); return roomName(r, S.rooms.indexOf(r)); };
  const head = h('h2', {}, 'Shared chats', why('Counts the group chats on your phone that you and this person are both in. It uses the member lists only and doesn\'t open those chats. Groups you\'re not in can\'t be seen.', true));
  if (!used.length) { paint(el, h('div', { class: 'wrap' }, head, h('p', { class: 'lead' }, 'You don\'t share any group chats with ' + (solo ? nm(1) : 'these people') + '.'))); return; }
  if (solo) { paint(el, h('div', { class: 'wrap' }, head, h('p', { class: 'lead' }, `You and ${nm(1)} are in ${plural(used.length, 'group chat')} together.`), h('ul', { class: 'chats' }, used.map(i => h('li', {}, h('button', { type: 'button', disabled: S.rooms.find(r => r.id === O.groups[i].id).tooBig, onclick: () => pickRoom(O.groups[i].id) }, h('b', {}, title(i)), h('span', { class: 'small when' }, plural(O.groups[i].size, 'person', 'people')), h('span', { class: 'c' }, num(O.groups[i].count)))))))); return; }
  const most = here[0], tied = here.filter(p => p.groups.length === most.groups.length).length > 1;
  const everyone = O.people.slice(0, 5), others = everyone.some(p => !p.here);
  paint(el, h('div', { class: 'wrap sharing' }, h('div', {}, head, h('p', { class: 'lead' }, most.groups.length < 2 ? 'This is the only group chat you share with any of them.' : tied ? `The most you share with anyone here is ${plural(most.groups.length, 'group chat')}. Tap a chat to open its yearbook.` : `You and ${outsider(most.name, 0)} are in ${plural(most.groups.length, 'group chat')} together, more than anyone else here. Tap a chat to open its yearbook.`),
      others && [h('h3', { css: { 'margin-top': '28px' } }, 'Across all your chats'), h('ul', { class: 'pairs' }, everyone.map((p, k) => h('li', {}, outsider(p.name, k), h('b', {}, plural(p.groups.length, 'shared group')))))]),
    h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Shared group chats table' }, h('table', { class: 'dots' }, h('thead', {}, h('tr', {}, h('th'), used.map(i => h('th', { scope: 'col' }, h('button', { type: 'button', onclick: () => { if (O.groups[i].id !== S.room) pickRoom(O.groups[i].id); } }, title(i)))), h('th', { scope: 'col' }, 'Total'))),
      h('tbody', {}, here.map((p, k) => h('tr', {}, h('th', { scope: 'row' }, outsider(p.name, k)), used.map(i => h('td', {}, h('i', { class: p.groups.includes(i) ? '' : 'no', role: 'img', 'aria-label': p.groups.includes(i) ? 'Yes' : 'No' }))), h('td', { class: 'sum' }, num(p.groups.length)))))))));
}
const endPage = () => section('end', 'inkbg', h('h2', {}, S.demo ? 'Now do your own chat' : 'All done?'), h('p', { class: 'lead' }, S.demo ? 'You need a Mac that gets your texts, or an iPhone backup on a PC.' : 'Erase everything here, then delete the copy of chat.db from your Desktop and empty the Trash.'),
  h('div', { class: 'row', css: { 'margin-top': '26px' } }, S.demo ? h('button', { class: 'btn go', type: 'button', onclick: () => { const m = S.mode; Engine.stop(); S = blank(); S.mode = m; go('import'); } }, 'Make yours') : [h('button', { class: 'btn go', type: 'button', onclick: () => eraseAll() }, 'Erase everything'), h('button', { class: 'btn', type: 'button', onclick: () => go('import') }, 'Pick another chat')]));

/* ---------- dialogs ---------- */
function privacyDialog() {
  const box = dialog('priv'); let next = S.mode;
  const apply = h('button', { class: 'btn go', type: 'button', onclick: () => { box.close(); setMode(next); } }, 'Use this setting');
  put(box, h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×'), h('h2', { css: { 'font-size': '38px' } }, 'How much it reads'),
    h('p', { css: { 'margin-top': '10px' } }, 'Changing this wipes the reader and starts again, so nothing from the old setting is left behind.'), modePicker('mode2', k => { next = k; }),
    h('div', { class: 'row', css: { 'margin-top': '20px' } }, apply, h('button', { class: 'btn', type: 'button', onclick: () => { box.close(); eraseAll(); } }, 'Erase everything'), h('button', { class: 'link', type: 'button', onclick: () => { box.close(); go('safety'); } }, 'How we keep it private')));
  box.showModal();
}
const svgImage = el => new Promise((ok, no) => { const c = el.cloneNode(true); c.setAttribute('xmlns', NS); c.setAttribute('width', 480); c.setAttribute('height', 568); const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)); });
async function sharePage() {
  const W = 1080, H = 1350, c = h('canvas', { width: W, height: H }), g = c.getContext('2d');
  await Promise.all(['60px Shrikhand', '700 30px "Familjen Grotesk"', '40px "Covered By Your Grace"'].map(f => document.fonts.load(f).catch(() => {})));
  const wrap = (t, x, y, w, lh, max) => { const ws = t.split(' '), ls = ['']; for (const q of ws) { const v = (ls[ls.length - 1] + ' ' + q).trim(); if (g.measureText(v).width > w && ls[ls.length - 1]) ls.push(q); else ls[ls.length - 1] = v; } ls.slice(0, max).forEach((l, i) => g.fillText(i === max - 1 && ls.length > max ? l + '…' : l, x, y + i * lh)); return Math.min(max, ls.length); };
  g.fillStyle = BUTTER; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.textBaseline = 'alphabetic';
  let size = 92; const title = roomName(theRoom(), S.rooms.indexOf(theRoom())); do { g.font = `${size}px Shrikhand`; size -= 4; } while (g.measureText(title).width > W - 120 && size > 40);
  wrap(title, 60, 138, W - 120, size, 1); g.font = '500 30px "Familjen Grotesk"'; g.fillText(`${num(S.report.total)} texts, ${rangeWords()}`, 60, 190);
  // Spread the six spots over as many different people as possible.
  const ids = ballotOrder(), used = new Map(), pick = [];
  for (let round = 0; pick.length < Math.min(6, ids.length) && round < 6; round++) for (const id of ids) { if (pick.length >= 6 || pick.includes(id)) continue; const w = award(id).rows[0].who; if ((used.get(w) || 0) <= round) { used.set(w, (used.get(w) || 0) + 1); pick.push(id); } }
  for (let k = 0; k < pick.length; k++) {
    const r = award(pick[k]).rows[0], x = 60 + (k % 3) * 330, y = 240 + Math.floor(k / 3) * 530, im = await svgImage(portraitOf(r.who));
    g.drawImage(im, x, y, 300, 355); g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(x, y, 300, 355); g.fillStyle = INK;
    g.font = '36px Shrikhand'; wrap(nm(r.who), x, y + 402, 300, 38, 1); g.font = '34px "Covered By Your Grace"'; wrap(AWARDS[pick[k]].title.replace('MOST LIKELY TO SHOUT', 'Most likely to shout'), x, y + 440, 300, 33, 2);
  }
  g.font = '500 25px "Familjen Grotesk"'; g.fillText('Made with Picture Day. No texts left the computer.', 60, H - 36);
  return c;
}
async function shareDialog() {
  const box = dialog('share'), spot = h('div', {}, h('p', { css: { margin: '0 auto' } }, 'Developing')); let canvas = null;
  const draw = async () => { canvas = await sharePage(); put(spot, h('img', { src: canvas.toDataURL('image/png'), alt: 'A yearbook page with six awards and their winners' })); };
  put(box, h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×'), spot,
    h('div', { class: 'row', css: { 'justify-content': 'center', 'margin-top': '16px' } }, h('select', { class: 'field', 'aria-label': 'How names are shown', onchange: e => { S.show = e.target.value; paintBar(); paintBook(); draw(); } }, [['names', 'Names shown'], ['initials', 'Initials only'], ['hidden', 'Names hidden']].map(([v, t]) => h('option', { value: v, selected: S.show === v }, t))),
      !PREVIEW && h('button', { class: 'btn go', type: 'button', onclick: () => canvas && canvas.toBlob(b => { const u = URL.createObjectURL(b); const a = h('a', { href: u, download: 'yearbook.png' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }) }, 'Save picture')),
    h('p', { class: 'small', css: { margin: '12px auto 0' } }, PREVIEW ? 'Right-click or press and hold the picture to save it.' : 'It only has what you see here. No quotes, no hidden data.'));
  box.showModal(); await draw();
}
