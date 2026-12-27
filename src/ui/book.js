/* The guide itself. */
const TABS = [['flock', 'The flock'], ['super', 'Superlatives'], ['mood', 'Songs and squawks'], ['pond', 'Who flocks together'], ['when', 'When you text'], ['vocab', 'Common calls'], ['cards', 'Field notes'], ['shared', 'Shared chats']];
const tabs = () => TABS.filter(t => !(S.shared && t[0] === 'shared'));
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
  return [h('div', { class: 'paper' }, topBar()), S.demo && h('div', { class: 'pine' }, h('p', { class: 'wrap small', css: { 'padding-block': '9px', 'max-width': '1240px' } }, 'This is a sample. Everyone here is made up. To see your own iMessage chat, you need your own Messages file.')),
    S.shared && h('div', { class: 'pine' }, h('p', { class: 'wrap small', id: 'snap', css: { 'padding-block': '9px', 'max-width': '1240px' } }, `Made by ${S.names[0]} on ${day(S.shared.made)}. It's a snapshot, so newer texts aren't in it.`)),
    h('div', { id: 'numbers' }), h('div', { id: 'bar' }), h('div', { id: 'book' })];
}
// Shown while anyone in this chat is still a phone number.
function paintNumbers() {
  const el = $('numbers'); if (!el) return;
  const n = S.demo || S.show !== 'names' ? 0 : S.known.filter((k, i) => !k && !S.alias[i]).length;
  paint(el, n ? [h('div', { class: 'ochre' }, h('div', { class: 'wrap row small', css: { 'padding-block': '10px', 'max-width': '1240px' } },
    h('span', {}, h('strong', {}, n === 1 ? '1 person here is still a number.' : `${n} people here are still numbers.`), S.added ? ' They aren\'t in your contacts file. Click their bird to type a name.' : ' Add your contacts to see names.'),
    h('button', { class: 'link', type: 'button', 'data-k': 'addnames', onclick: namesDialog }, S.added ? 'Add more contacts' : 'Add names')))] : []);
}
function paintBar() {
  paintNumbers();
  const bar = $('bar'); if (!bar) return;
  const rooms = S.rooms.filter(r => !r.tooBig);
  paint(bar, [h('div', { class: 'wrap' },
    h('select', { class: 'pickchat', 'aria-label': 'Chat', 'data-k': 'chat', onchange: e => pickRoom(Number(e.target.value)) }, S.rooms.map((r, k) => !r.tooBig && h('option', { value: r.id, selected: r.id === S.room }, roomName(r, k)))),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Dates' }, RANGES.filter(r => !(S.shared && r[0] === 'custom')).map(([k, t]) => h('button', { type: 'button', 'data-k': 'r' + k, 'aria-pressed': String(S.range === k), onclick: () => { S.range = k; if (k === 'custom') paintBar(); else askReport(); } }, t))),
    S.range === 'custom' && h('div', { class: 'dates' }, ['from', 'to'].map(w => h('input', { type: 'date', class: 'field', 'data-k': w, 'aria-label': w === 'from' ? 'From date' : 'To date', value: iso(S[w]), min: iso(S.first), max: iso(Date.now()),
      onchange: e => { const t = new Date(e.target.value + (w === 'from' ? 'T00:00:00' : 'T23:59:59')).getTime(); if (!t) return; S[w] = t; if (S.from > S.to) { if (w === 'from') S.to = t + DAY - 1; else S.from = t - DAY + 1000; } askReport(); } }))),
    h('select', { class: 'field', 'aria-label': 'How names are shown', 'data-k': 'names', onchange: e => { S.show = e.target.value; paintBar(); paintBook(); } }, [['names', 'Names shown'], ['initials', 'Initials only'], ['hidden', 'Names hidden']].map(([v, t]) => h('option', { value: v, selected: S.show === v }, t))),
    S.shared ? h('button', { class: 'lockpill', type: 'button', 'data-k': 'priv', onclick: () => eraseAll() }, LOCK(), 'Lock it again') : h('button', { class: 'lockpill', type: 'button', 'data-k': 'priv', onclick: privacyDialog }, LOCK(), MODES[S.mode].name)),
    h('nav', { class: 'wrap', 'aria-label': 'Sections' }, h('div', { class: 'tabs', css: { width: '100%' } }, tabs().map(([id, t]) => h('a', { href: '#' + id, onclick: e => { e.preventDefault(); goTo(id); } }, t))))]);
}
const section = (id, cls, ...kids) => h('section', { id, class: cls + ' page' }, h('div', { class: 'wrap' }, kids));
function paintBook() {
  const el = $('book'); if (!el) return;
  if (!S.report.total) { paint(el, section('flock', 'sky', h('h2', {}, 'No birds spotted'), h('p', { class: 'lead' }, 'There are no texts in these dates. The last one was ' + day(S.last) + '.'), h('div', { class: 'row', css: { 'margin-top': '22px' } }, h('button', { class: 'btn go', type: 'button', onclick: () => { S.range = 'all'; askReport(); } }, 'Show all dates')))); return; }
  if (S.seat !== null && !S.report.people[S.seat].msgs) S.seat = null;
  if (S.who !== null && !S.report.people[S.who].msgs) S.who = null;
  S.guess = S.guess || newBallot();
  const order = ballotOrder(); if (!order.includes(S.guess.at)) S.guess.at = order[0];
  paint(el, [flockPage(), h('section', { id: 'super', class: 'paper page' }), moodPage(), h('section', { id: 'pond', class: 'paper page' }), h('section', { id: 'when', class: 'night page' }), h('section', { id: 'vocab', class: 'ochre page' }), h('section', { id: 'cards', class: 'paper page' }), !S.shared && h('section', { id: 'shared', class: 'moss page' }), endPage()]);
  paintSuper(); paintPond(); paintWhen(); paintVocab(); paintCards(); paintShared();
}

/* ---------- the flock ---------- */
const plainTitle = id => AWARDS[id].title.replace('MOST LIKELY TO SHOUT', 'Most likely to shout');
// A bird on a stretch of wire. `edge` says whether the wire carries on past the left and right side of the screen.
const birdTile = (i, attrs, edge, note) => h('button', { type: 'button', ...attrs }, Birds.perched(S.birds[i], {}, edge), h('b', {}, nm(i)), h('i', {}, birdName(i)), note && h('span', {}, note));
function flockPage() {
  const R = S.report, here = present(), n = R.people.length, room = theRoom(), k = S.rooms.indexOf(room);
  const change = R.before ? (R.total - R.before) / R.before : null;
  const facts = [
    [num(R.total), change === null ? 'texts sent' : `texts, ${Math.abs(change) < .02 ? 'about the same as' : `${change > 0 ? 'up' : 'down'} ${pct(Math.abs(change))} on`} the same stretch before`],
    [plural(R.streak, 'day'), 'longest streak without a quiet day'],
    [num(R.busiest.n), 'texts on ' + day(R.busiest.t, { month: 'long', day: 'numeric' }) + ', the busiest day'],
    R.mode === 'numbers' ? [num(R.activeDays), 'days with at least one text'] : [num(R.planCount), 'plans floated']];
  const cols = innerWidth <= 560 ? (n <= 4 ? 2 : 3) : innerWidth <= 900 ? Math.min(n, 4) : n <= 7 ? n : n <= 14 ? Math.ceil(n / 2) : 5;
  return section('flock', 'sky', h('div', { class: 'flocktop' },
    h('div', {}, h('h1', { tabindex: -1, id: 'title' }, roomName(room, k)),
      h('p', { class: 'lead' }, `${plural(n, 'person', 'people')}, ${rangeWords()}. Tap a bird for the full story.`),
      h('div', { class: 'row', css: { 'margin-top': '22px' } }, h('button', { class: 'btn go', type: 'button', onclick: shareDialog }, 'Make a picture to share'), !S.demo && !S.shared && !ONLINE && h('button', { class: 'btn', type: 'button', onclick: lockDialog }, 'Let friends open it'))),
    h('dl', { class: 'facts' }, facts.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v))))),
    h('div', { class: 'grid flock', css: { '--cols': cols } }, R.people.map((p, at) => {
      const w = p.msgs ? wonBy(p.i)[0] : null;
      return birdTile(p.i, { class: p.msgs ? 'tile' : 'tile away', 'data-k': 'tile' + p.i, onclick: () => profile(p.i) }, [at % cols === 0, at % cols === cols - 1 || at === n - 1], !p.msgs ? 'Not spotted' : w ? AWARDS[w.id].trait : pct(p.share) + ' of the chat');
    })));
}
function profile(i) {
  const p = S.report.people[i], words = S.report.mode !== 'numbers', box = dialog('prof');
  const draw = () => {
    const wins = p.msgs ? wonBy(i) : [], facts = [[num(p.msgs), `texts, ${pct(p.share)} of the chat`], [wait(p.reply), 'usual time to reply'],
      ...(words ? [[`${pct(p.pos)} / ${pct(p.neg)}`, 'happy / grumpy texts'], [num(p.plans), 'plans started'], [p.answered ? `${num(p.downs)} / ${num(p.maybes)}` : 'n/a', 'said yes / said maybe'], [num(p.cancels), 'times cancelled']] : [[num(p.starts), 'times they revived the chat'], [num(p.given), 'reactions given']])];
    const speaks = [['Gen Z', p.z], ['millennial', p.m], ['old school', p.x]].sort((a, b) => b[1] - a[1])[0];
    const B = Birds.LIST[S.birds[i]], dark = B.bg === 'night', reason = whyBird(i);
    const field = h('input', { class: 'field', type: 'text', maxlength: 40, 'aria-label': S.known[i] ? 'Rename' : 'Their name', placeholder: 'Type their name', value: S.alias[i] || (S.known[i] ? S.names[i] : '') });
    const rename = () => { S.alias[i] = field.value.trim().slice(0, 40); paintBar(); paintBook(); draw(); };
    put(box, h('div', { class: dark ? 'panel night' : 'panel', css: { background: Birds.BG[B.bg] } }, birdOf(i), h('div', { css: { 'text-align': 'center' } }, h('p', { class: 'latin' }, cap(B.name)), reason && h('p', {}, reason))), h('div', { class: 'in' }, h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×'), h('h2', { class: 'name' }, nm(i)),
      wins.length ? h('ul', { class: 'say2' }, wins.slice(0, 5).map(a => h('li', {}, plainTitle(a.id)))) : h('p', { class: 'say2' }, p.msgs ? 'No awards, no drama.' : 'Not spotted. No texts in these dates.'),
      p.msgs > 0 && h('dl', { class: 'facts' }, facts.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
      words && p.slang.length > 0 && h('p', { css: { 'margin-top': '18px' } }, h('strong', {}, 'Says a lot: '), p.slang.slice(0, 4).map(x => '"' + x[0] + '"').join(', '), speaks[1] > 4 && `. Speaks fluent ${speaks[0]}.`),
      words && p.emoji.length > 0 && h('p', {}, h('strong', {}, 'Top emoji: '), p.emoji.map(x => x[0]).join(' ')),
      h('div', { class: 'row', css: { 'margin-top': '18px' } }, h('button', { class: 'btn', type: 'button', onclick: () => { nextBird(i); draw(); paintBook(); box.querySelector('.btn').focus(); } }, 'Pick another bird')),
      i > 0 && !S.shared && S.show === 'names' && h('form', { class: 'rename', onsubmit: e => { e.preventDefault(); rename(); } }, field, h('button', { class: 'btn', type: 'button', onclick: rename }, S.known[i] ? 'Rename' : 'Save name'))));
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
/* What the lines on the plate point at: up late (eye), laughs (beak), plans (wing) and reply time (feet).
 * Whatever the award is about is already in the text next to it, so that one gets swapped out. */
function plateMarks(who, id) {
  const p = S.report.people[who], times = n => plural(n, 'time');
  const wing = [['cancel', 'Backed out', p.cancels], ['down', 'Said yes', p.downs], ['double', 'Double texted', p.doubles], ['start', 'Revived the chat', p.starts]].find(([a, , n]) => a !== id && n > 0);
  return {
    eye: id === 'night' || !p.night ? ['Sends ' + pct(p.share), 'of all the texts'] : [pct(p.night) + ' of texts are', 'sent after midnight'],
    beak: id === 'clown' || !p.laughs ? [num(p.msgs), p.msgs === 1 ? 'text sent' : 'texts sent'] : [plural(p.laughs, 'laugh'), 'earned'],
    wing: wing ? [wing[1], times(wing[2])] : null,
    feet: id === 'fast' || id === 'slow' || !p.reply ? ['Gave out ' + plural(p.given, 'reaction')] : ['Usually replies in ' + wait(p.reply)]
  };
}
function paintSuper() {
  const el = $('super'), G = S.guess, order = ballotOrder(); if (!el) return;
  if (!order.length) { paint(el, h('div', { class: 'wrap' }, h('h2', {}, 'Superlatives'), h('p', { class: 'lead' }, 'Not enough texts in these dates to hand out awards fairly. Try a longer stretch.'))); return; }
  const id = G.at, a = award(id), A = AWARDS[id], picked = G.picks[id], open = picked !== undefined || G.all, win = a.rows[0];
  const done = order.filter(x => G.picks[x] !== undefined), right = done.filter(x => G.picks[x] === award(x).rows[0].who).length;
  const at = order.indexOf(id), step = k => { G.at = order[(at + k + order.length) % order.length]; paintSuper(); };
  const n = present().length, phone = innerWidth <= 900, cols = innerWidth <= 560 ? (n <= 4 ? 2 : 3) : n <= 4 ? 2 : n <= 8 ? 4 : 5;
  const own = open && AWARDS[id].bird === S.birds[win.who];
  const locked = S.report.awards.filter(x => x.locked).length;
  paint(el, h('div', { class: 'wrap' },
    h('div', { class: open ? 'ballot open' : 'ballot' },
      h('div', { class: 'ask' }, h('h2', {}, open ? A.title : A.ask, why(A.how + (A.small ? SMALL : ''))),
        open && h('p', { class: 'latin' }, `${nm(win.who)}, the ${birdName(win.who)}`),
        h('p', { class: 'lead', role: 'status' }, open ? (own ? A.why + ' ' : '') + A.proof(win) : 'Tap who you think it is.')),
      open ? h('div', { class: 'winner' }, Birds.plate(S.birds[win.who], plateMarks(win.who, id)), picked !== undefined && h('div', { class: 'stamp' }, h('b', {}, picked === win.who ? 'You called it' : 'Wrong bird')))
        : h('div', { class: 'grid', css: { '--cols': cols } }, a.rows.slice().sort((x, y) => x.who - y.who).map((r, k, all) => birdTile(r.who, { class: 'tile', 'data-k': 'guess' + r.who, onclick: () => { G.picks[id] = r.who; paintSuper(); const b = el.querySelector('[data-k=next]'); if (b) b.focus({ preventScroll: true }); } }, [phone && k % cols === 0, k % cols === cols - 1 || k === all.length - 1]))),
      h('div', { class: 'rest' }, open && standings(a.rows, A), open && a.quote && S.show !== 'hidden' && h('blockquote', { class: 'quote', css: { 'margin-inline': 0 } }, a.quote.text, h('small', {}, day(a.quote.t))),
        done.length > 0 && !G.all && h('p', { css: { 'margin-top': '20px' } }, `You've called ${right} of ${done.length}.`),
        h('div', { class: 'row nav' }, h('button', { class: open ? 'btn go' : 'btn', type: 'button', 'data-k': 'next', onclick: () => step(1) }, open ? 'Next award' : 'Skip this one'), !G.all && h('button', { class: 'link', type: 'button', 'data-k': 'all', onclick: () => { G.all = true; paintSuper(); } }, 'Just show me who won')))),
    h('ul', { class: 'wall', 'aria-label': 'All awards' }, order.map(x => {
      const w = award(x).rows[0].who, shown = G.all || G.picks[x] !== undefined;
      return h('li', {}, h('button', { type: 'button', 'data-k': 'wall' + x, 'aria-current': x === id ? 'true' : null, onclick: () => { G.at = x; paintSuper(); const t = el.getBoundingClientRect(); if (t.top < -200) goTo('super'); } }, shown ? birdOf(w) : h('i', { 'aria-hidden': 'true' }, '?'), h('span', {}, h('b', {}, AWARDS[x].title), shown ? nm(w) : 'Not opened yet')));
    })),
    locked > 0 && !S.shared && h('p', { class: 'small', css: { 'margin-top': '22px' } }, `${locked} more awards need the words, like who says maybe and who cancels. `, h('button', { class: 'link', type: 'button', onclick: privacyDialog }, 'Change what it reads'))));
}

/* ---------- mood ---------- */
const lockedNote = what => S.shared ? h('div', { class: 'note' }, h('p', {}, `${S.names[0]} made this from just the numbers. The words were never opened, so there's no ${what}.`)) : h('div', { class: 'note' }, h('p', {}, `You picked Just the numbers, so the words were never opened and there's no ${what}.`), h('button', { class: 'link', type: 'button', onclick: privacyDialog }, 'Change what it reads'));
function moodPage() {
  const head = h('div', { class: 'head' }, h('div', {}, h('h2', {}, S.report.mode === 'numbers' ? 'Songs and squawks' : 'Who sings and who squawks', why('A small AI model inside the app reads each text and decides if it sounds happy, like a complaint, or neither. It learned from about 90,000 posts that people labelled by hand, plus our own list for newer slang. Sad texts don\'t count as grumpy. Sarcasm can fool it, and anything about illness, loss or a crisis is left out.')), S.report.mode !== 'numbers' && h('p', { class: 'lead' }, moodLine())));
  return section('mood', 'moss', head, S.report.mode === 'numbers' ? lockedNote('mood score') : moodBars(present().slice().sort((a, b) => b.mood - a.mood)));
}
function moodLine() {
  const ps = present().filter(p => p.msgs >= 20); if (ps.length < 2) return 'Share of texts that read as happy or grumpy. The rest are neither.';
  const T = S.report.total, pos = ps.reduce((x, p) => x + p.posN, 0) / T, neg = ps.reduce((x, p) => x + p.negN, 0) / T, up = ps.slice().sort((a, b) => b.pos - a.pos)[0], dn = ps.slice().sort((a, b) => b.neg - a.neg)[0];
  return `${nm(up.i)} ${isYou(up.i) ? 'have' : 'has'} the most happy texts and ${nm(dn.i)} ${isYou(dn.i) ? 'have' : 'has'} the most grumpy ones. As a group you run ${pct(pos)} happy and ${pct(neg)} grumpy.`;
}

/* ---------- who flocks together ---------- */
function paintPond() {
  const el = $('pond'), R = S.report, ids = present().map(p => p.i); if (!el) return;
  if (ids.length < 2) { paint(el, h('div', { class: 'wrap' }, h('h2', {}, 'Who flocks together'), h('p', { class: 'lead' }, 'Only one person texted in these dates, so it\'s a flock of one.'))); return; }
  if (ids.length === 2) {
    const [a, b] = ids, A = R.people[a], B = R.people[b], hi = A.share >= B.share ? A : B, tie = Math.abs(A.share - B.share) < .03;
    paint(el, h('div', { class: 'wrap pond' }, branch(a, b, A.share), h('div', {}, h('h2', {}, 'Who carries it'), h('p', { class: 'lead' }, tie ? 'Dead even. You two are weirdly balanced.' : `${nm(hi.i)} ${isYou(hi.i) ? 'send' : 'sends'} ${pct(hi.share)} of the texts.`),
      h('ul', { class: 'pairs', css: { 'margin-top': '20px' } }, [['Starts the conversation', A.starts, B.starts, num], ['Usual time to reply', A.reply, B.reply, wait], ['Double texts', A.doubles, B.doubles, num], ['Gets the laughs', A.laughs, B.laughs, num]].map(([t, x, y, f]) => h('li', {}, t, h('b', {}, `${nm(a)} ${f(x)}, ${nm(b)} ${f(y)}`)))))));
    return;
  }
  const M = R.reply.map((row, i) => row.map((v, j) => v + R.reply[j][i])), pairs = [];
  for (const i of ids) for (const j of ids) if (i < j) pairs.push([i, j, M[i][j]]);
  pairs.sort((a, b) => b[2] - a[2]);
  const sel = S.seat, mine = sel === null ? null : ids.filter(j => j !== sel).map(j => [j, R.reply[sel][j], R.reply[j][sel]]).sort((a, b) => b[1] - a[1]);
  const fan = sel === null ? null : ids.filter(j => j !== sel).sort((a, b) => R.reply[b][sel] / Math.max(1, R.people[b].msgs) - R.reply[a][sel] / Math.max(1, R.people[a].msgs))[0];
  paint(el, h('div', { class: 'wrap pond' }, pondMap(ids, M, sel, i => { S.seat = i; paintPond(); }),
    h('div', {}, h('h2', {}, 'Who flocks together', why('People who answer each other most sit side by side. A line is a reply: one person texting within 30 minutes of the other, plus reactions. Thicker means more. In a big chat, only the strongest links show until you tap someone.')),
      sel === null ? [h('p', { class: 'lead' }, `${nm(pairs[0][0])} and ${nm(pairs[0][1])} are inseparable. Tap a bird to see who it answers.`), h('h3', { css: { 'margin-top': '24px' } }, 'Closest pairs'), h('ul', { class: 'pairs' }, pairs.slice(0, 5).map(([i, j, v]) => h('li', {}, `${nm(i)} and ${nm(j)}`, h('b', {}, plural(v, 'reply', 'replies')))))]
        : [h('p', { class: 'lead' }, `${nm(sel)} mostly ${isYou(sel) ? 'answer' : 'answers'} ${nm(mine[0][0])}. ${nm(fan)} ${isYou(fan) ? 'pay' : 'pays'} the most attention to ${isYou(sel) ? 'you' : nm(sel)}.`), h('h3', { css: { 'margin-top': '24px' } }, `Who ${nm(sel)} ${isYou(sel) ? 'reply' : 'replies'} to`), h('ul', { class: 'pairs' }, mine.slice(0, 7).map(([j, v]) => h('li', {}, nm(j), h('b', {}, num(v))))), h('button', { class: 'link', type: 'button', onclick: () => { S.seat = null; paintPond(); } }, 'Show everyone')])));
}

/* ---------- when ---------- */
function paintWhen() {
  const el = $('when'), R = S.report, ps = present(); if (!el) return;
  const chip = (id, t) => h('button', { type: 'button', 'data-k': 'who' + id, 'aria-pressed': String(S.who === id), onclick: () => { S.who = id; paintWhen(); } }, t);
  const tot = Array.from({ length: 24 }, (_, i) => ps.reduce((x, p) => x + p.hours[i], 0)), peak = tot.indexOf(Math.max(...tot));
  paint(el, h('div', { class: 'wrap' }, h('div', { class: 'head', css: { 'margin-bottom': '18px' } }, h('div', {}, h('h2', {}, 'When you text'), h('p', { class: 'lead' }, `The chat peaks around ${hour(peak)}. Pick someone to see how much of it is them.`))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Highlight a person' }, chip(null, 'Everyone'), ps.map(p => chip(p.i, nm(p.i)))),
    timeline(R.weeks, S.who),
    h('h3', { class: 'sub' }, 'Hour by hour', why('Brighter means more texts in that hour. Each row is shaded on its own scale, so a quiet person\'s pattern still shows. Times are from the computer that made the guide.')), bellSchedule(ps)));
}

/* ---------- common calls ---------- */
// Outside "Names shown", a word that is part of anyone's name stays out of the cloud too.
const nameWords = () => new Set(S.show === 'names' ? [] : [...S.names.slice(S.shared ? 0 : 1), ...Object.values(S.alias), ...S.rooms.flatMap(r => r.people.map(p => p.name))].flatMap(n => n.toLowerCase().split(/[^a-z]+/)).filter(Boolean));
function cloudFor(who) {
  const C = S.report.cloud, hide = nameWords();
  return (who === null ? C.all : C.each[who]).map(k => C.words[k]).filter(v => !hide.has(v.w)).map(v => ({ ...v, size: who === null ? v.n : v.by[who], red: who === null ? v.by.some((_, i) => theirs(v, i)) : theirs(v, who) }));
}
// A word is someone's own if they say it at least twice as often, text for text, as everyone else put together.
// Going by rate means a quiet person can have words too, and the loudest one doesn't get them all.
function theirs(v, i) {
  const mine = S.report.people[i].msgs, rest = S.report.total - mine;
  return v.by[i] >= 3 && mine > 0 && rest > 0 && v.by[i] / mine >= 2 * (v.n - v.by[i]) / rest;
}
function paintVocab() {
  const el = $('vocab'); if (!el) return;
  if (S.report.mode === 'numbers') { paint(el, h('div', { class: 'wrap' }, h('h2', { css: { 'margin-bottom': '26px' } }, 'Common calls'), lockedNote('word cloud'))); return; }
  const ps = present(); if (S.cloud !== null && !ps.some(p => p.i === S.cloud)) S.cloud = null;
  const who = S.cloud, list = cloudFor(who), pick = list.find(v => v.w === S.word);
  const chip = (id, t) => h('button', { type: 'button', 'data-k': 'cloud' + id, 'aria-pressed': String(who === id), onclick: () => { S.cloud = id; S.word = null; paintVocab(); } }, t);
  const sayers = v => v.by.map((n, i) => [n, i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]);
  const pic = list.length >= 4 && wordCloud(list, who === null ? 'Most used words in the whole chat' : `Words ${nm(who)} ${isYou(who) ? 'use' : 'uses'} most`, S.word, w => { S.word = S.word === w ? null : w; paintVocab(); });
  // Only talk about red if there's red to see. Phones draw fewer words, so this looks at the finished picture.
  const key = !pic ? '' : pic.querySelector('.one') ? [h('span', { class: 'swatch', 'aria-hidden': 'true' }), who === null ? 'Red words are ones somebody says far more than everyone else.' : `Red words are ones ${isYou(who) ? 'you say' : nm(who) + ' says'} far more than everyone else.`]
    : who === null ? 'No word here belongs to just one person.' : `${nm(who)} ${isYou(who) ? 'don\'t' : 'doesn\'t'} say any of these far more than everyone else.`;
  paint(el, h('div', { class: 'wrap' }, h('div', { class: 'head', css: { 'margin-bottom': '18px' } }, h('div', {}, h('h2', {}, 'Common calls', why('Only single words on the app\'s own list of common words and slang can show up here, once they\'ve been in at least 3 texts. Whole texts never leave the reader. Filler like "the" is left out, and so is anything from texts about illness, loss or a crisis.', true)),
      h('p', { class: 'lead' }, 'The bigger the word, the more texts it was in. Tap one to see who says it.'))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Whose words' }, chip(null, 'Whole chat'), ps.map(p => chip(p.i, nm(p.i)))),
    !pic ? h('p', { class: 'lead', css: { 'margin-top': '30px' } }, `Not enough repeated words ${who === null ? 'in these dates' : 'from ' + nm(who) + ' in these dates'} to make a cloud.`) : [
      pic,
      h('div', { class: 'said', role: 'status' }, pick ? [birdOf(sayers(pick)[0][1]), h('p', {}, h('strong', {}, `"${pick.w}"`), ` was in ${plural(pick.n, 'text')}. `, sayers(pick).slice(0, 4).map(([n, i]) => `${nm(i)} ${num(n)}`).join(', ') + '.')]
        : [who !== null && birdOf(who), h('p', {}, key)])]));
}

/* ---------- field notes ---------- */
const COLS = [
  ['msgs', 'Texts', p => p.msgs, num], ['share', 'Share', p => p.share, v => pct(v)], ['wpm', 'Words per text', p => p.wpm, v => v.toFixed(1), 1], ['mood', 'Mood score', p => p.mood * 100, v => { const n = Math.round(v) || 0; return (n > 0 ? '+' : '') + n; }, 1], ['pos', 'Happy', p => p.pos, v => pct(v), 1], ['neg', 'Grumpy', p => p.neg, v => pct(v), 1],
  ['plans', 'Plans started', p => p.plans, num, 1], ['downs', 'Said yes', p => p.downs, num, 1], ['maybes', 'Said maybe', p => p.maybes, num, 1], ['cancels', 'Cancelled', p => p.cancels, num, 1],
  ['laughs', 'Laughs earned', p => p.laughs, num], ['given', 'Reactions given', p => p.given, num], ['reply', 'Reply time', p => p.reply, wait], ['doubles', 'Double texts', p => p.doubles, num], ['starts', 'Revived the chat', p => p.starts, num], ['kills', 'Last word', p => p.kills, num], ['night', 'After midnight', p => p.night, v => pct(v)], ['media', 'Photos sent', p => p.media, num]];
const cols = () => COLS.filter(c => !(c[4] && S.report.mode === 'numbers') && !(c[0] === 'media' && S.demo));
function paintCards() {
  const el = $('cards'); if (!el) return;
  const cs = cols(), [key, dir] = S.sort, sc = cs.find(c => c[0] === key) || cs[0];
  const rows = present().sort((a, b) => ((sc[2](a) || 0) - (sc[2](b) || 0)) * dir);
  const best = Object.fromEntries(cs.map(c => [c[0], Math.max(...rows.map(p => c[2](p) || 0))]));
  const copy = h('button', { class: 'btn', type: 'button', onclick: async () => { const ok = await copyText(tsv(cs, rows)); copy.textContent = ok ? 'Copied. Paste it into a spreadsheet' : 'Your browser blocked copying'; } }, 'Copy for a spreadsheet');
  paint(el, h('div', { class: 'wrap' }, h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Field notes'), h('p', { class: 'lead' }, `Every number behind the awards, for ${rangeWords()}. Tap a heading to sort. The highest in each column is marked.`)), copy),
    h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Field notes table' }, h('table', { class: 'cards' },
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
  paint(el, h('div', { class: 'wrap sharing' }, h('div', {}, head, h('p', { class: 'lead' }, most.groups.length < 2 ? 'This is the only group chat you share with any of them.' : tied ? `The most you share with anyone here is ${plural(most.groups.length, 'group chat')}. Tap a chat to open its guide.` : `You and ${outsider(most.name, 0)} are in ${plural(most.groups.length, 'group chat')} together, more than anyone else here. Tap a chat to open its guide.`),
      others && [h('h3', { css: { 'margin-top': '28px' } }, 'Across all your chats'), h('ul', { class: 'pairs' }, everyone.map((p, k) => h('li', {}, outsider(p.name, k), h('b', {}, plural(p.groups.length, 'shared group')))))]),
    h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Shared group chats table' }, h('table', { class: 'dots' }, h('thead', {}, h('tr', {}, h('th'), used.map(i => h('th', { scope: 'col' }, h('button', { type: 'button', onclick: () => { if (O.groups[i].id !== S.room) pickRoom(O.groups[i].id); } }, title(i)))), h('th', { scope: 'col' }, 'Total'))),
      h('tbody', {}, here.map((p, k) => h('tr', {}, h('th', { scope: 'row' }, outsider(p.name, k)), used.map(i => h('td', {}, h('i', { class: p.groups.includes(i) ? '' : 'no', role: 'img', 'aria-label': p.groups.includes(i) ? 'Yes' : 'No' }))), h('td', { class: 'sum' }, num(p.groups.length)))))))));
}
const endPage = () => section('end', 'pine', h('h2', {}, S.demo ? 'Now do your own chat' : 'All done?'), h('p', { class: 'lead' }, S.shared ? 'Closing the tab locks it too. You\'ll need the password to open it again.' : S.demo ? 'Bring your own Messages file. It comes from a Mac that gets your iMessages, or an iPhone backup on a PC.' : 'Erase everything here, then delete the copy of chat.db from your Desktop and empty the Trash.'),
  h('div', { class: 'row', css: { 'margin-top': '26px' } }, S.shared ? h('button', { class: 'btn go', type: 'button', onclick: () => eraseAll() }, 'Lock it again') : S.demo ? h('button', { class: 'btn go', type: 'button', onclick: () => { const m = S.mode; Engine.stop(); S = blank(); S.mode = m; go('import'); } }, 'Use my own chat') : [h('button', { class: 'btn go', type: 'button', onclick: () => eraseAll() }, 'Erase everything'), h('button', { class: 'btn', type: 'button', onclick: () => go('import') }, 'Pick another chat')]));

/* ---------- dialogs ---------- */
function privacyDialog() {
  const box = dialog('priv'); let next = S.mode;
  const apply = h('button', { class: 'btn go', type: 'button', onclick: () => { box.close(); setMode(next); } }, 'Use this setting');
  put(box, h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×'), h('h2', {}, 'How close it looks'),
    h('p', { css: { 'margin-top': '10px' } }, 'Changing this wipes the reader and starts again, so nothing from the old setting is left behind.'), modePicker('mode2', k => { next = k; }),
    h('div', { class: 'row', css: { 'margin-top': '20px' } }, apply, h('button', { class: 'btn', type: 'button', onclick: () => { box.close(); eraseAll(); } }, 'Erase everything'), h('button', { class: 'link', type: 'button', onclick: () => { box.close(); go('safety'); } }, 'How we keep it private')));
  box.showModal();
}
const svgImage = (el, w, hh) => new Promise((ok, no) => { el.setAttribute('xmlns', NS); el.setAttribute('width', w); el.setAttribute('height', hh); const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el)); });
async function sharePage() {
  const W = 1080, H = 1350, c = h('canvas', { width: W, height: H }), g = c.getContext('2d'), SHOW = 'Vollkorn, Georgia, serif', TEXT = '"Alegreya Sans", sans-serif';
  await Promise.all(['800 60px Vollkorn', 'italic 500 30px Vollkorn', '700 30px "Alegreya Sans"', '400 30px "Alegreya Sans"'].map(f => document.fonts.load(f).catch(() => {})));
  // Shrinks a line until it fits.
  const line = (t, x, y, w, size, font) => { do { g.font = font(size); size -= 2; } while (g.measureText(t).width > w && size > 16); g.fillText(t, x, y); };
  g.fillStyle = SKY; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  line(roomName(theRoom(), S.rooms.indexOf(theRoom())), W / 2, 134, W - 120, 96, z => `800 ${z}px ${SHOW}`);
  line(`${num(S.report.total)} texts, ${rangeWords()}`, W / 2, 188, W - 120, 32, z => `400 ${z}px ${TEXT}`);
  // Spread the six spots over as many different people as possible.
  const ids = ballotOrder(), used = new Map(), pick = [];
  for (let round = 0; pick.length < Math.min(6, ids.length) && round < 6; round++) for (const id of ids) { if (pick.length >= 6 || pick.includes(id)) continue; const w = award(id).rows[0].who; if ((used.get(w) || 0) <= round) { used.set(w, (used.get(w) || 0) + 1); pick.push(id); } }
  // Three to a wire. Each piece is a third of the page wide, so the wires join up.
  for (let k = 0; k < pick.length; k++) {
    const who = award(pick[k]).rows[0].who, x = (k % 3) * 360, y = 204 + Math.floor(k / 3) * 548;
    g.drawImage(await svgImage(Birds.perched(S.birds[who]), 360, 371), x, y);
    line(nm(who), x + 180, y + 412, 330, 40, z => `700 ${z}px ${TEXT}`); line(birdName(who), x + 180, y + 449, 330, 28, z => `italic 500 ${z}px ${SHOW}`); line(plainTitle(pick[k]), x + 180, y + 486, 330, 29, z => `400 ${z}px ${TEXT}`);
  }
  line('A field guide to our iMessage group chat. No texts left the computer.', W / 2, H - 34, W - 120, 25, z => `400 ${z}px ${TEXT}`);
  return c;
}
async function shareDialog() {
  const box = dialog('share'), spot = h('div', {}, h('p', { css: { margin: '0 auto' } }, 'Drawing')); let canvas = null;
  const draw = async () => { canvas = await sharePage(); put(spot, h('img', { src: canvas.toDataURL('image/png'), alt: 'Six friends drawn as birds on a wire, with the award each one won' })); };
  put(box, h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×'), spot,
    h('div', { class: 'row', css: { 'justify-content': 'center', 'margin-top': '16px' } }, h('select', { class: 'field', 'aria-label': 'How names are shown', onchange: e => { S.show = e.target.value; paintBar(); paintBook(); draw(); } }, [['names', 'Names shown'], ['initials', 'Initials only'], ['hidden', 'Names hidden']].map(([v, t]) => h('option', { value: v, selected: S.show === v }, t))),
      !ONLINE && h('button', { class: 'btn go', type: 'button', onclick: () => canvas && canvas.toBlob(b => saveFile(b, 'field-guide.png')) }, 'Save picture')),
    h('p', { class: 'small', css: { margin: '12px auto 0' } }, (ONLINE ? 'Right-click or press and hold the picture to save it. ' : '') + 'It only has what you see here. No quotes, no hidden data.'));
  box.showModal(); await draw();
}
