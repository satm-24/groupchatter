/* The guide itself. */
/* Which pages this chat gets, in order. The tabs and the pages both come from this list, so they can't disagree. */
function tabs() {
  const R = S.report, out = [['flock', two() ? 'The pair' : 'The flock']], add = (id, name) => out.push([id, name]);
  if (!R || !R.total) return out;
  if (!thin()) {
    if (two()) { add('side', 'Side by side'); if (moments().length >= 3) add('story', 'Your story'); } else add('super', 'Superlatives');
    add('mood', 'Songs and squawks');
    if (!two() && !huge()) add('pond', 'Who flocks together');
  }
  add('when', 'When you text'); if (!thin()) add('vocab', 'Common calls'); add('cards', 'Field notes');
  if (sharedWith()) add('shared', 'Shared chats');
  return out;
}
const present = () => S.report.people.filter(p => p.msgs > 0);
const loudest = ps => ps.slice().sort((a, b) => b.msgs - a.msgs || a.i - b.i);
const readable = p => p.msgs - (p.unread || 0), fair = p => readable(p) >= FAIR;
// Past 15 people you barely know half of them, so nobody gets called a hater, a lurker or slow.
const MEAN = ['hater', 'lurk', 'kill', 'slow', 'fast'];
const given = () => AWARD_ORDER.filter(id => !(big() && MEAN.includes(id)) && S.report.awards.some(a => a.id === id && a.rows));
const wonBy = i => given().map(award).filter(a => a.rows[0].who === i);
const ended = () => (S.shared ? S.shared.made : Date.now()) - S.last > 90 * DAY;
// The engine calls it quiet after six hours, or a full day in a chat that's slow anyway.
const howLong = t => S.report.quiet === 24 ? t.replace(/\b(six or more hours|six hours or more|six hours)\b/g, 'a day or more') : t;
const langNote = what => h('p', { class: 'note' }, `A good part of this chat isn't in English, and that's the only language the app can judge. It skipped ${what} instead of guessing.`);
// A list or table that starts short and has a find box once it's long.
function finder(label, rows) {
  const none = h('p', { class: 'small', hidden: true }, 'Nobody by that name.');
  return [h('input', { class: 'field find', type: 'search', placeholder: label, 'aria-label': label, autocomplete: 'off', oninput: e => { const q = e.target.value.trim().toLowerCase(); let n = 0; for (const [name, el] of rows) { el.hidden = !name.toLowerCase().includes(q); n += !el.hidden; } none.hidden = n > 0; } }), none];
}
const more = (key, label, repaint) => h('button', { class: 'btn', type: 'button', 'data-k': 'more' + key, onclick: () => { S.everyone[key] = !S.everyone[key]; repaint(); } }, S.everyone[key] ? 'Show fewer' : label);
const rangeWords = () => ({ 30: 'the past 30 days', 182: 'the past 6 months', 365: 'the past year', all: 'all time' })[S.range] || `${day(S.from)} to ${day(S.to)}`;
const goTo = id => { const el = $(id); if (el) { el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } };

/* Redraw a part of the page without losing the keyboard's place. */
function paint(el, kids) {
  const k = document.activeElement && el.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null;
  hideTip(); put(el, kids);
  if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) n.focus({ preventScroll: true }); }
}
function book() {
  // Once it's drawn, screen readers start at the name of the chat.
  setTimeout(() => { paintBar(); paintBook(); const t = $('title'); if (t && (document.activeElement === document.body || !document.activeElement)) t.focus({ preventScroll: true }); }, 0);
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
  paint(bar, [h('div', { class: 'wrap' },
    h('select', { class: 'pickchat', 'aria-label': 'Chat', 'data-k': 'chat', onchange: e => pickRoom(Number(e.target.value)) }, S.rooms.map((r, k) => !r.tooBig && h('option', { value: r.id, selected: r.id === S.room }, roomName(r, k)))),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Dates' }, RANGES.filter(r => !(S.shared && r[0] === 'custom')).map(([k, t]) => h('button', { type: 'button', 'data-k': 'r' + k, 'aria-pressed': String(S.range === k), onclick: () => setRange(k) }, t))),
    S.range === 'custom' && h('div', { class: 'dates' }, ['from', 'to'].map(w => h('input', { type: 'date', class: 'field', 'data-k': w, 'aria-label': w === 'from' ? 'From date' : 'To date', value: iso(S[w]), min: iso(S.first), max: iso(Date.now()),
      onchange: e => { const t = new Date(e.target.value + (w === 'from' ? 'T00:00:00' : 'T23:59:59')).getTime(); if (!t) return; S[w] = t; if (S.from > S.to) { if (w === 'from') S.to = t + DAY - 1; else S.from = t - DAY + 1000; } askReport(); } }))),
    h('select', { class: 'field', 'aria-label': 'How names are shown', 'data-k': 'names', onchange: e => { S.show = e.target.value; paintBar(); paintBook(); } }, [['names', 'Names shown'], ['initials', 'Initials only'], ['hidden', 'Names hidden']].map(([v, t]) => h('option', { value: v, selected: S.show === v }, t))),
    S.shared ? h('button', { class: 'lockpill', type: 'button', 'data-k': 'priv', onclick: () => eraseAll() }, LOCK(), 'Lock it again') : h('button', { class: 'lockpill', type: 'button', 'data-k': 'priv', onclick: privacyDialog }, LOCK(), MODES[S.mode].name)),
    h('nav', { class: 'wrap', 'aria-label': 'Sections' }, h('div', { class: 'tabs', css: { width: '100%' } }, tabs().map(([id, t]) => h('a', { href: '#' + id, onclick: e => { e.preventDefault(); goTo(id); } }, t))))]);
}
const section = (id, cls, ...kids) => h('section', { id, class: cls + ' page' }, h('div', { class: 'wrap' }, kids));
function paintBook() {
  const el = $('book'); if (!el) return;
  if (!S.report.total) { paint(el, section('flock', 'sky', h('h1', { tabindex: -1, id: 'title' }, 'No birds spotted'), h('p', { class: 'lead' }, 'There are no texts in these dates. The last one was ' + day(S.last) + '.'), h('div', { class: 'row', css: { 'margin-top': '22px' } }, h('button', { class: 'btn go', type: 'button', onclick: () => setRange('all') }, 'Show all dates')))); return; }
  if (S.seat !== null && !S.report.people[S.seat].msgs) S.seat = null;
  if (S.who !== null && !S.report.people[S.who].msgs) S.who = null;
  S.guess = S.guess || newBallot();
  const order = ballotOrder(); if (!order.includes(S.guess.at)) S.guess.at = order[0];
  const empty = (id, cls) => () => h('section', { id, class: cls + ' page' }), pages = { flock: flockPage, side: sidePage, story: storyPage, super: empty('super', 'paper'), mood: moodPage, pond: empty('pond', 'paper'), when: empty('when', 'night'), vocab: empty('vocab', 'ochre'), cards: empty('cards', 'paper') };
  paint(el, [tabs().filter(t => pages[t[0]]).map(t => pages[t[0]]()), !S.shared && h('section', { id: 'shared', class: 'moss page', hidden: true }), endPage()]);
  paintSuper(); paintPond(); paintWhen(); paintVocab(); paintCards(); paintShared();
}

/* ---------- the flock ---------- */
const plainTitle = id => AWARDS[id].title.replace('MOST LIKELY TO SHOUT', 'Most likely to shout');
// A bird on a stretch of wire. `edge` says whether the wire carries on past the left and right side of the screen.
const birdTile = (i, attrs, edge, note) => h('button', { type: 'button', ...attrs }, Birds.perched(S.birds[i], {}, edge), h('b', {}, nm(i)), h('i', {}, birdName(i)), note && h('span', {}, note));
// The line under a bird. It only says what the bird is for if that's still true in these dates.
function caption(p) {
  if (!p.msgs) return p.given ? 'Reacts, never texts' : 'Not spotted';
  const r = two() ? sideRows().find(x => x.lead === p.i && x.bird === S.birds[p.i]) : null, a = two() ? null : wonBy(p.i).find(x => AWARDS[x.id].bird === S.birds[p.i]);
  return r ? r.t[0].toLowerCase() + r.t.slice(1) : a ? AWARDS[a.id].trait : `${p.share < .01 ? 'under 1%' : pct(p.share)} of the ${two() ? 'texts' : 'chat'}`;
}
function flockPage() {
  const R = S.report, n = R.people.length, room = theRoom(), k = S.rooms.indexOf(room), far = S.range === 'all' || S.range === 'custom';
  // Comparing with the stretch before only means something when both have a decent number of texts.
  const x = R.before >= THIN && R.total >= THIN ? R.total / R.before : null;
  const facts = [
    [num(R.total), x === null ? (R.total === 1 ? 'text sent' : 'texts sent') : `texts, ${Math.abs(x - 1) < .02 ? 'about the same as' : x >= 2 ? `${x < 10 ? x.toFixed(1).replace('.0', '') : num(x)} times` : `${x > 1 ? 'up' : 'down'} ${pct(Math.abs(x - 1))} on`} the same stretch before`],
    [plural(R.streak, 'day'), 'longest streak without a quiet day'],
    [num(R.busiest.n), `${R.busiest.n === 1 ? 'text' : 'texts'} on ${day(R.busiest.t, far ? undefined : { month: 'long', day: 'numeric' })}, the busiest day`],
    R.mode === 'numbers' || R.lost || two() || thin() ? [num(R.activeDays), R.activeDays === 1 ? 'day with a text' : 'days with at least one text'] : [num(R.planCount), 'plans floated']];
  // Big groups lead with who talks most, and you're always in there.
  const all = big() ? loudest(R.people) : R.people, lead = big() && all.length > 12 ? all.filter(p => p.i !== 0 || p.msgs).slice(0, 12) : all;
  if (big() && !lead.includes(R.people[0])) lead[lead.length - 1] = R.people[0];
  const rest = all.filter(p => !lead.includes(p)), m = lead.length, cols = innerWidth <= 560 ? (m <= 4 ? 2 : 3) : innerWidth <= 900 ? Math.min(m, 4) : m <= 7 ? m : m <= 14 ? Math.ceil(m / 2) : 5;
  const size = two() ? 'A pair' : plural(n, 'person', 'people'), when = S.range === 'all' ? 'since ' + day(S.first) : rangeWords();
  const strip = thin() || two() ? [] : asides();
  return section('flock', 'sky', h('div', { class: 'flocktop' },
    h('div', {}, h('h1', { tabindex: -1, id: 'title' }, roomName(room, k)),
      h('p', { class: 'lead' }, ended() && far ? `Last spotted ${day(S.last)}. Here's what the field notes kept.` : `${size}, ${when}. Tap a bird for the full story.`),
      S.widened && !ended() && h('p', { css: { 'margin-top': '8px' } }, 'It\'s been quiet lately, so this goes all the way back.'),
      h('div', { class: 'row', css: { 'margin-top': '22px' } }, h('button', { class: 'btn go', type: 'button', onclick: shareDialog }, 'Make a picture to share'), !S.demo && !S.shared && !ONLINE && h('button', { class: 'btn', type: 'button', onclick: lockDialog }, two() ? `Let ${short(nm(1), 18)} open it` : 'Let friends open it'))),
    h('dl', { class: 'facts' }, facts.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v))))),
    h('div', { class: 'grid flock', css: { '--cols': cols } }, lead.map((p, at) => birdTile(p.i, { class: p.msgs || p.given ? 'tile' : 'tile away', 'data-k': 'tile' + p.i, onclick: () => profile(p.i) }, [at % cols === 0, at % cols === cols - 1 || at === m - 1], caption(p)))),
    rest.length > 0 && rollCall(rest),
    thin() && h('div', { class: 'note', css: { 'margin-top': '34px', 'max-width': '720px' } }, h('p', {}, h('strong', {}, 'A rare sighting. '), `${R.total === 1 ? 'One text isn\'t' : `${num(R.total)} texts aren't`} enough to judge anyone on, so there are no awards or moods here. Just what we saw.`), S.first < R.from && h('button', { class: 'link', type: 'button', onclick: () => setRange('all') }, 'Show all dates')),
    strip.length > 0 && h('dl', { class: 'asides' }, strip.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
    S.lost > 0 && h('p', { class: 'small', css: { 'margin-top': '26px' } }, `${plural(S.lost, 'text')} couldn't be matched to a person or a date, so ${S.lost === 1 ? 'it isn\'t' : 'they aren\'t'} counted.`));
}
// Everyone who isn't on the wire, one tap away.
function rollCall(rest) {
  const open = S.everyone.flock, share = rest.reduce((x, p) => x + p.share, 0), rows = open ? rest.map(p => [nm(p.i), h('li', {}, h('button', { type: 'button', 'data-k': 'roll' + p.i, onclick: () => profile(p.i) }, birdOf(p.i), h('b', {}, nm(p.i)), h('span', {}, p.msgs ? num(p.msgs) : p.given ? 'reacts' : 'none')))]) : [];
  return h('div', { class: 'roll' }, h('div', { class: 'row' }, h('p', {}, h('strong', {}, `And ${plural(rest.length, 'more person', 'more people')}`), `, with ${share < .01 ? 'under 1%' : pct(share)} of the texts between them.`), more('flock', 'See everyone', paintBook), open && finder('Find a person', rows)), open && h('ul', {}, rows.map(r => r[1])));
}
function profile(i) {
  const R = S.report, p = R.people[i], words = R.mode !== 'numbers' && !R.lost, box = dialog('prof');
  const draw = () => {
    const wins = !p.msgs ? [] : two() ? sideRows().filter(r => r.lead === i).map(r => r.t) : wonBy(i).map(a => plainTitle(a.id));
    const facts = [[num(p.msgs), `${p.msgs === 1 ? 'text' : 'texts'}, ${p.share < .01 ? 'under 1%' : pct(p.share)} of the chat`], [wait(p.reply), 'usual time to reply'],
      ...(words && fair(p) ? [[`${pct(p.pos)} / ${pct(p.neg)}`, 'happy / grumpy texts']] : []),
      ...(words ? [[num(p.plans), 'plans floated'], [p.answered ? `${num(p.downs)} / ${num(p.maybes)}` : 'n/a', 'said yes / said maybe']] : [[num(p.given), 'reactions given']]),
      ...(words && !two() ? [[num(p.cancels), 'times cancelled']] : [[num(p.starts), two() ? 'times they texted first' : 'times they revived the chat']]),
      ...(p.last && R.last - p.last > 30 * DAY ? [[day(p.last), 'last text']] : [])];
    const B = Birds.LIST[S.birds[i]], dark = B.bg === 'night', reason = whyBird(i);
    const field = h('input', { class: 'field', type: 'text', maxlength: 40, 'aria-label': S.known[i] ? 'Rename' : 'Their name', placeholder: 'Type their name', value: S.alias[i] || (S.known[i] ? S.names[i] : '') });
    const rename = () => { S.alias[i] = field.value.trim().slice(0, 40); paintBar(); paintBook(); draw(); box.querySelector('h2').focus(); };
    put(box, h('div', { class: dark ? 'panel night' : 'panel', css: { background: Birds.BG[B.bg] } }, birdOf(i), h('div', { css: { 'text-align': 'center' } }, h('p', { class: 'latin' }, cap(B.name)), reason && h('p', {}, reason))), h('div', { class: 'in' }, shutter(box), h('h2', { class: 'name', tabindex: -1 }, nm(i)),
      wins.length ? h('ul', { class: 'say2' }, wins.slice(0, 5).map(t => h('li', {}, t))) : h('p', { class: 'say2' }, !p.msgs ? (p.given ? `Left ${plural(p.given, 'reaction')} but no texts in these dates.` : 'Not spotted. No texts in these dates.') : two() || thin() ? '' : 'No awards, no drama.'),
      p.msgs > 0 && h('dl', { class: 'facts' }, facts.map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
      words && p.slang.length > 0 && h('p', { css: { 'margin-top': '18px' } }, h('strong', {}, 'Says a lot: '), p.slang.slice(0, 4).map(x => '"' + x[0] + '"').join(', ')),
      R.mode !== 'numbers' && p.emoji.length > 0 && h('p', {}, h('strong', {}, 'Top emoji: '), p.emoji.map(x => x[0]).join(' ')),
      h('div', { class: 'row', css: { 'margin-top': '18px' } }, h('button', { class: 'btn', type: 'button', onclick: () => { nextBird(i); draw(); paintBook(); box.querySelector('.btn').focus(); } }, 'Pick another bird')),
      i > 0 && !S.shared && S.show === 'names' && h('div', { class: 'rename' }, onEnter(field, rename), h('button', { class: 'btn', type: 'button', onclick: rename }, S.known[i] ? 'Rename' : 'Save name'))));
  };
  draw(); box.showModal();
}
function dialog(cls) {
  const d = h('dialog', { class: 'dlg' }), inner = h('div', { class: cls }); d.append(inner);
  d.addEventListener('close', () => { d.remove(); hideTip(); }); d.addEventListener('click', e => { if (e.target === d) d.close(); });
  $('dialogs').append(d);
  // Opens at the top, with the heading as its name for screen readers.
  inner.showModal = () => { const t = inner.querySelector('h2'); if (t) d.setAttribute('aria-label', t.firstChild.textContent); d.showModal(); d.scrollTop = 0; }; inner.close = () => d.close();
  // Tooltips have to sit inside an open dialog to show above it.
  d.append(h('span', { hidden: true })); return inner;
}

/* ---------- superlatives ---------- */
const newBallot = () => ({ at: null, picks: {}, all: false });
// The birds at the top of the page already give some winners away, so the ballot starts with the ones they don't.
const ballotOrder = () => { const all = given(), told = id => AWARDS[id].bird === S.birds[award(id).rows[0].who]; return [...all.filter(x => !told(x)), ...all.filter(told)]; };
// When the top two are too close to split, naming either of them counts.
const called = (a, who) => who === a.rows[0].who || !!a.close && !!a.rows[1] && who === a.rows[1].who;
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
  const id = G.at, a = award(id), A = AWARDS[id], picked = G.picks[id], open = picked !== undefined || G.all, win = a.rows[0], tie = a.close && a.rows[1];
  const done = order.filter(x => G.picks[x] !== undefined), right = done.filter(x => called(award(x), G.picks[x])).length;
  const at = order.indexOf(id), step = k => { G.at = order[(at + k + order.length) % order.length]; paintSuper(); };
  // In a big group you'd be guessing between strangers, so the ballot is down to the eight closest.
  const names = a.rows.slice(0, big() ? 8 : a.rows.length).sort((x, y) => x.who - y.who);
  const n = names.length, phone = innerWidth <= 900, tiny = innerWidth <= 560, cols = tiny ? (n <= 4 ? 2 : 3) : n <= 4 ? 2 : n <= 8 ? 4 : 5;
  const own = open && AWARDS[id].bird === S.birds[win.who];
  const locked = S.report.awards.filter(x => x.locked).length, foreign = S.report.awards.filter(x => x.foreign).length;
  // On a phone the full list of awards is a very long scroll, so it starts with the opened ones and the next few.
  const wall = !tiny || S.everyone.wall || order.length <= 6 ? order : (G.all ? order.slice(0, 6) : [...done, ...order.filter(x => !done.includes(x)).slice(0, 3)]);
  const look = () => { const t = el.querySelector('h2'); t.focus({ preventScroll: true }); if (t.getBoundingClientRect().top < 0) goTo('super'); };
  paint(el, h('div', { class: 'wrap' },
    h('div', { class: open ? 'ballot open' : 'ballot' },
      h('div', { class: 'ask' }, h('h2', { tabindex: -1 }, open ? A.title : A.ask, why(howLong(A.how) + (A.small ? SMALL : ''))),
        open && h('p', { class: 'latin' }, `${nm(win.who)}, the ${birdName(win.who)}`),
        h('p', { class: 'lead', role: 'status' }, open ? (own ? A.why + ' ' : '') + A.proof(win) + (tie ? ` ${nm(a.rows[1].who)} ${verb(a.rows[1].who, 'were', 'was')} right behind, so call it a photo finish.` : '') : 'Tap who you think it is.')),
      open ? h('div', { class: 'winner' }, Birds.plate(S.birds[win.who], plateMarks(win.who, id)), picked !== undefined && h('div', { class: 'stamp' }, h('b', {}, picked === win.who ? 'You called it' : called(a, picked) ? 'Photo finish' : 'Wrong bird')))
        : h('div', { class: 'grid', css: { '--cols': cols } }, names.map((r, k) => birdTile(r.who, { class: 'tile', 'data-k': 'guess' + r.who, onclick: () => { G.picks[id] = r.who; paintSuper(); look(); } }, [phone && k % cols === 0, k % cols === cols - 1 || k === n - 1]))),
      h('div', { class: 'rest' }, open && standings(a.rows, A), open && a.quote && S.show !== 'hidden' && h('blockquote', { class: 'quote', css: { 'margin-inline': 0 } }, a.quote.text, h('small', {}, day(a.quote.t))),
        done.length > 0 && !G.all && h('p', { css: { 'margin-top': '20px' } }, `You've called ${right} of ${done.length}.`),
        h('div', { class: 'row nav' }, h('button', { class: open ? 'btn go' : 'btn', type: 'button', 'data-k': 'next', onclick: () => step(1) }, open ? 'Next award' : 'Skip this one'), !G.all && h('button', { class: 'link', type: 'button', 'data-k': 'all', onclick: () => { G.all = true; paintSuper(); } }, 'Just show me who won')))),
    h('ul', { class: 'wall', 'aria-label': 'All awards' }, wall.map(x => {
      const w = award(x).rows[0].who, shown = G.all || G.picks[x] !== undefined;
      return h('li', {}, h('button', { type: 'button', 'data-k': 'wall' + x, 'aria-current': x === id ? 'true' : null, onclick: () => { G.at = x; paintSuper(); const t = el.getBoundingClientRect(); if (t.top < -200) goTo('super'); } }, shown ? birdOf(w) : h('i', { 'aria-hidden': 'true' }, '?'), h('span', {}, h('b', {}, AWARDS[x].title), shown ? nm(w) : 'Not opened yet')));
    })),
    tiny && order.length > 6 && h('div', { css: { 'margin-top': '14px' } }, more('wall', `All ${order.length} awards`, paintSuper)),
    foreign > 0 && h('p', { class: 'small', css: { 'margin-top': '22px' } }, `${plural(foreign, 'more award needs', 'more awards need')} to read the words, and too much of this chat isn't in English for that to be fair.`),
    locked > 0 && !S.shared && h('p', { class: 'small', css: { 'margin-top': '22px' } }, `${plural(locked, 'more award needs', 'more awards need')} the words, like who says maybe and who cancels. `, h('button', { class: 'link', type: 'button', onclick: privacyDialog }, 'Change what it reads'))));
}

/* ---------- mood ---------- */
const lockedNote = what => S.shared ? h('div', { class: 'note' }, h('p', {}, `${S.names[0]} made this from just the numbers. The words were never opened, so there's no ${what}.`)) : h('div', { class: 'note' }, h('p', {}, `You picked Just the numbers, so the words were never opened and there's no ${what}.`), h('button', { class: 'link', type: 'button', onclick: privacyDialog }, 'Change what it reads'));
function moodPage() {
  const R = S.report, off = R.mode === 'numbers', judged = off || R.lost ? [] : loudest(present().filter(fair)), out = present().length - judged.length;
  const head = h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Songs and squawks', why('A small AI model inside the app reads each text and decides if it sounds happy, like a complaint, or neither. It learned from about 90,000 posts that people labelled by hand, plus our own list for newer slang. Sad texts don\'t count as grumpy. Sarcasm can fool it, and anything about illness, loss or a crisis is left out.')), judged.length > 0 && h('p', { class: 'lead' }, moodLine(judged))));
  if (off) return section('mood', 'moss', head, lockedNote('mood score'));
  if (R.lost) return section('mood', 'moss', head, langNote('moods and plans'));
  if (!judged.length) return section('mood', 'moss', head, h('p', { class: 'lead' }, `Nobody has sent ${FAIR} texts in these dates, and fewer than that isn't a fair way to judge a mood.`));
  const some = big() && !S.everyone.mood ? judged.slice(0, 12) : judged;
  return section('mood', 'moss', head, huge() ? moodBars([], groupMood(judged)) : moodBars(some.slice().sort((a, b) => (b.pos - b.neg) - (a.pos - a.neg))),
    h('div', { class: 'row', css: { 'margin-top': '22px' } }, big() && !huge() && judged.length > 12 && more('mood', `Show all ${judged.length}`, paintBook),
      out > 0 && !huge() && h('p', { class: 'small' }, `${plural(out, 'person', 'people')} sent under ${FAIR} texts, which is too few to judge.`),
      R.unread > 0 && h('p', { class: 'small' }, `${plural(R.unread, 'text')} looked like another language, so ${R.unread === 1 ? 'it isn\'t' : 'they aren\'t'} counted here.`)));
}
const groupMood = ps => { const d = ps.reduce((x, p) => x + readable(p), 0), posN = ps.reduce((x, p) => x + p.posN, 0), negN = ps.reduce((x, p) => x + p.negN, 0); return { posN, negN, pos: posN / d, neg: negN / d }; };
function moodLine(ps) {
  const G = groupMood(ps), up = ps.slice().sort((a, b) => b.pos - a.pos), dn = ps.slice().sort((a, b) => b.neg - a.neg), mix = `${pct(G.pos)} ${two() ? 'song' : 'happy'} and ${pct(G.neg)} ${two() ? 'squawk' : 'grumpy'}`;
  if (two()) return ps.length < 2 ? 'The share of texts that read as happy or grumpy. The rest are neither.' : `Between ${S.shared ? 'the two of them' : 'you'}, it's ${mix}. The rest is just talking.`;
  if (ps.length < 3 || huge()) return `As a group ${S.shared ? 'it runs' : 'you run'} ${mix}. The rest is neither.`;
  // Only name someone if they're clearly ahead of the next person.
  const clear = (l, k) => l[0][k] - l[1][k] >= .01, says = (l, t) => `${nm(l[0].i)} ${verb(l[0].i, 'have', 'has')} the biggest share of ${t}`, both = clear(up, 'pos') && clear(dn, 'neg');
  const who = both && up[0] === dn[0] ? `${nm(up[0].i)} ${verb(up[0].i, 'feel', 'feels')} it all, with the biggest share of happy and grumpy texts. ` : both ? `${says(up, 'happy texts')}, and ${says(dn, 'grumpy ones').replace(/^You/, 'you')}. ` : clear(up, 'pos') ? says(up, 'happy texts') + '. ' : clear(dn, 'neg') ? says(dn, 'grumpy texts') + '. ' : 'Nobody stands out. ';
  return `${who}As a group ${S.shared ? 'it runs' : 'you run'} ${mix}.`;
}

/* ---------- who flocks together ---------- */
function paintPond() {
  const el = $('pond'), R = S.report; if (!el) return;
  // Past a dozen birds the map is a knot, so big groups get the ones who text most.
  const all = loudest(present()).map(p => p.i), cap = innerWidth <= 560 ? 9 : big() ? 12 : all.length, ids = all.slice(0, cap).sort((a, b) => a - b);
  if (ids.length < 2) { paint(el, h('div', { class: 'wrap' }, h('h2', {}, 'Who flocks together'), h('p', { class: 'lead' }, 'Only one person texted in these dates, so it\'s a flock of one.'))); return; }
  if (!ids.includes(S.seat)) S.seat = null;
  const M = R.reply.map((row, i) => row.map((v, j) => v + R.reply[j][i])), pairs = [];
  for (const i of ids) for (const j of ids) if (i < j && M[i][j]) pairs.push([i, j, M[i][j]]);
  pairs.sort((a, b) => b[2] - a[2]);
  const sel = S.seat, mine = sel === null ? [] : ids.filter(j => j !== sel).map(j => [j, R.reply[sel][j], R.reply[j][sel]]).sort((a, b) => b[1] - a[1]);
  const fan = sel === null ? null : ids.filter(j => j !== sel).sort((a, b) => R.reply[b][sel] / Math.max(1, R.people[b].msgs) - R.reply[a][sel] / Math.max(1, R.people[a].msgs))[0];
  // Two chatty people will answer each other a lot anyway. Inseparable means more than that alone explains.
  const [i0, j0, v0] = pairs[0] || [], sums = M.map(r => r.reduce((x, y) => x + y, 0)), tight = pairs.length > 1 && v0 >= FAIR && v0 / (sums[i0] * sums[j0] / sums.reduce((x, y) => x + y, 0)) > 1.25;
  const top = !pairs.length ? 'Nobody has answered anyone within half an hour yet.' : v0 < FAIR ? 'Tap a bird to see who it answers.' : `${nm(i0)} and ${nm(j0)} ${tight ? 'are inseparable' : 'answer each other the most'}. Tap a bird to see who it answers.`;
  paint(el, h('div', { class: 'wrap pond' }, pondMap(ids, M, sel, i => { S.seat = i; paintPond(); }),
    h('div', {}, h('h2', {}, 'Who flocks together', why('People who answer each other most sit side by side. A line is a reply: one person texting within 30 minutes of the other, plus reactions. Thicker means more. In a big chat, only the strongest links show until you tap someone.')),
      sel === null ? [h('p', { class: 'lead' }, top), pairs.length > 0 && h('h3', { css: { 'margin-top': '24px' } }, 'Closest pairs'), h('ul', { class: 'pairs' }, pairs.slice(0, 5).map(([i, j, v]) => h('li', {}, `${nm(i)} and ${nm(j)}`, h('b', {}, plural(v, 'reply', 'replies')))))]
        : [h('p', { class: 'lead' }, mine[0][1] ? `${nm(sel)} mostly ${verb(sel, 'answer', 'answers')} ${nm(mine[0][0])}. ` : `${nm(sel)} ${verb(sel, 'haven\'t', 'hasn\'t')} answered anyone here within half an hour. `, R.reply[fan][sel] >= 5 && `${nm(fan)} ${verb(fan, 'pay', 'pays')} the most attention to ${isYou(sel) ? 'you' : nm(sel)}.`), h('h3', { css: { 'margin-top': '24px' } }, `Who ${isYou(sel) ? 'you reply' : nm(sel) + ' replies'} to`), h('ul', { class: 'pairs' }, mine.slice(0, 7).map(([j, v]) => h('li', {}, nm(j), h('b', {}, num(v))))), h('button', { class: 'link', type: 'button', onclick: () => { S.seat = null; paintPond(); } }, 'Show everyone')],
      all.length > ids.length && h('p', { class: 'small', css: { 'margin-top': '16px' } }, `This shows the ${ids.length} people who text most.`))));
}

/* ---------- when ---------- */
// One button per person, or a menu once there are too many for buttons.
function choose(key, all, ps, sel, pick) {
  if (ps.length <= 8) { const chip = (id, t) => h('button', { type: 'button', 'data-k': key + id, 'aria-pressed': String(sel === id), onclick: () => pick(id) }, t); return h('div', { class: 'chips', role: 'group', 'aria-label': 'Pick a person' }, chip(null, all), ps.map(p => chip(p.i, nm(p.i)))); }
  return h('select', { class: 'field', 'data-k': key, 'aria-label': 'Pick a person', onchange: e => pick(e.target.value === '' ? null : Number(e.target.value)) }, h('option', { value: '', selected: sel === null }, all), loudest(ps).map(p => h('option', { value: p.i, selected: sel === p.i }, nm(p.i))));
}
function paintWhen() {
  const el = $('when'), R = S.report, ps = present(); if (!el) return;
  const tot = Array.from({ length: 24 }, (_, i) => ps.reduce((x, p) => x + p.hours[i], 0)), peak = tot.indexOf(Math.max(...tot)), many = ps.length > 8;
  const rows = many ? ps.filter(p => p.i === S.who) : ps;
  paint(el, h('div', { class: 'wrap' }, h('div', { class: 'head', css: { 'margin-bottom': '18px' } }, h('div', {}, h('h2', {}, 'When you text'), h('p', { class: 'lead' }, thin() ? `From ${day(R.first)} to ${day(R.last)}.` : `${two() && !S.shared ? 'You two peak' : 'The chat peaks'} around ${hour(peak)}. Pick someone to see how much of it is them.`))),
    ps.length > 1 && choose('who', two() ? 'Both' : 'Everyone', ps, S.who, id => { S.who = id; paintWhen(); }),
    timeline(R.weeks, S.who),
    !thin() && [h('h3', { class: 'sub' }, 'Hour by hour', why('Brighter means more texts in that hour. Each row is shaded on its own scale, so a quiet person\'s pattern still shows. Times are from the computer that made the guide.')), bellSchedule(rows, many ? tot : null)]));
}

/* ---------- common calls ---------- */
// Outside "Names shown", a word that is part of anyone's name stays out of the cloud too.
const nameWords = () => { if (S.show === 'names') return new Set(); const hide = new Set([...S.names.slice(S.shared ? 0 : 1), ...Object.values(S.alias), ...S.rooms.flatMap(r => r.people.map(p => p.name))].flatMap(n => n.toLowerCase().split(/[^a-z]+/)).filter(Boolean).concat(FIRST_NAMES)); return { has: w => hide.has(w) || (w.length > 3 && w.endsWith('s') && hide.has(w.slice(0, -1))) }; };
function cloudFor(who) {
  const C = S.report.cloud, hide = nameWords();
  return (who === null ? C.all : C.each[who]).map(k => C.words[k]).filter(v => !hide.has(v.w)).map(v => ({ ...v, size: who === null ? v.n : v.by[who], red: who === null ? v.by.some((n, i) => theirs(v, i) && (!big() || n >= v.n / 4)) : theirs(v, who) }));
}
// A word is someone's own if they say it at least twice as often, text for text, as everyone else put together.
// Going by rate means a quiet person can have words too, and the loudest one doesn't get them all.
// In a big group somebody always seems to overuse something by chance, so there they also need a quarter of all its uses.
function theirs(v, i) {
  const mine = S.report.people[i].msgs, rest = S.report.total - mine;
  return v.by[i] >= 3 && mine > 0 && rest > 0 && v.by[i] / mine >= 2 * (v.n - v.by[i]) / rest;
}
// Words two people use about equally often. Everyone picks up their friends' words in the end.
function common() {
  const [A, B] = S.report.people, hide = nameWords(), l = S.report.cloud.words.filter(v => !hide.has(v.w) && v.by[0] >= 4 && v.by[1] >= 4 && Math.abs(Math.log(v.by[0] / A.msgs / (v.by[1] / B.msgs))) < .35).sort((a, b) => b.n - a.n).slice(0, 3).map(v => `"${v.w}"`);
  return l.length === 3 && ` ${S.shared ? 'They' : 'You'} both say ${l[0]}, ${l[1]} and ${l[2]} about as often as each other.`;
}
function paintVocab() {
  const el = $('vocab'); if (!el) return;
  if (S.report.mode === 'numbers') { paint(el, h('div', { class: 'wrap' }, h('h2', { css: { 'margin-bottom': '26px' } }, 'Common calls'), lockedNote('word cloud'))); return; }
  // In a big group only the people who text most have a cloud of their own.
  const ps = present().filter(p => !big() || S.report.cloud.each[p.i].length > 3); if (S.cloud !== null && !ps.some(p => p.i === S.cloud)) S.cloud = null;
  const who = S.cloud, list = cloudFor(who), pick = list.find(v => v.w === S.word);
  const sayers = v => v.by.map((n, i) => [n, i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]);
  const pic = list.length >= 4 && wordCloud(list, who === null ? 'Most used words in the whole chat' : `Words ${nm(who)} ${isYou(who) ? 'use' : 'uses'} most`, S.word, w => { S.word = S.word === w ? null : w; paintVocab(); });
  // Only talk about red if there's red to see. Phones draw fewer words, so this looks at the finished picture.
  const key = !pic ? '' : pic.querySelector('.one') ? [h('span', { class: 'swatch', 'aria-hidden': 'true' }), who === null ? (two() ? 'Red words belong to one of you.' : 'Red words are ones somebody says far more than everyone else.') : two() ? `Red words are ones ${isYou(who) ? 'you say' : nm(who) + ' says'} far more than ${isYou(who) ? nm(1) : S.shared ? nm(1 - who) : 'you'}.` : `Red words are ones ${isYou(who) ? 'you say' : nm(who) + ' says'} far more than everyone else.`]
    : who === null ? (two() ? 'No word here belongs to just one of you.' : 'No word here belongs to just one person.') : `${nm(who)} ${isYou(who) ? 'don\'t' : 'doesn\'t'} say any of these far more than everyone else.`;
  paint(el, h('div', { class: 'wrap' }, h('div', { class: 'head', css: { 'margin-bottom': '18px' } }, h('div', {}, h('h2', {}, 'Common calls', why('Only single words on the app\'s own list of common words and slang can show up here, once they\'ve been in at least 3 texts. Whole texts never leave the reader. Filler like "the" is left out, and so is anything from texts about illness, loss or a crisis.', true)),
      h('p', { class: 'lead' }, 'The bigger the word, the more texts it was in. Tap one to see who says it.'))),
    ps.length > 1 && choose('cloud', two() ? 'Both' : 'Whole chat', ps, who, id => { S.cloud = id; S.word = null; paintVocab(); }),
    !pic ? h('p', { class: 'lead', css: { 'margin-top': '30px' } }, `Not enough repeated words ${who === null ? 'in these dates' : 'from ' + nm(who) + ' in these dates'} to make a cloud.`) : [
      pic,
      h('div', { class: 'said', role: 'status' }, pick ? [birdOf(sayers(pick)[0][1]), h('p', {}, h('strong', {}, `"${pick.w}"`), ` was in ${plural(pick.n, 'text')}. `, sayers(pick).slice(0, 4).map(([n, i]) => `${nm(i)} ${num(n)}`).join(', ') + '.')]
        : [who !== null && birdOf(who), h('p', {}, key, who === null && two() && common())])]));
}

/* ---------- field notes ---------- */
const COLS = [
  ['msgs', 'Texts', p => p.msgs, num], ['share', 'Share', p => p.share, v => pct(v)], ['wpm', 'Words per text', p => p.wpm, v => v.toFixed(1), 1], ['mood', 'Mood score', p => (fair(p) && !(p.moodN < 10) ? p.mood * 100 : null), v => { const n = Math.round(v) || 0; return (n > 0 ? '+' : '') + n; }, 1], ['pos', 'Happy', p => (fair(p) ? p.pos : null), v => pct(v), 1], ['neg', 'Grumpy', p => (fair(p) ? p.neg : null), v => pct(v), 1],
  ['plans', 'Plans started', p => p.plans, num, 1], ['downs', 'Said yes', p => p.downs, num, 1], ['maybes', 'Said maybe', p => p.maybes, num, 1], ['cancels', 'Cancelled', p => p.cancels, num, 1],
  ['laughs', 'Laughs earned', p => p.laughs, num], ['given', 'Reactions given', p => p.given, num], ['reply', 'Reply time', p => p.reply, wait], ['doubles', 'Double texts', p => p.doubles, num], ['starts', 'Texted first', p => p.starts, num], ['kills', 'Last word', p => p.kills, num], ['night', 'After midnight', p => p.night, v => pct(v)], ['media', 'Photos sent', p => p.media, num]];
const cols = () => COLS.filter(c => !(c[4] && (S.report.mode === 'numbers' || S.report.lost && c[0] !== 'wpm')) && !(two() && c[0] === 'kills') && !(c[0] === 'media' && S.demo));
function paintCards() {
  const el = $('cards'); if (!el) return;
  const cs = cols(), [key, dir] = S.sort, sc = cs.find(c => c[0] === key) || cs[0], say = (c, p) => { const v = c[2](p); return v === null || v === undefined ? 'n/a' : c[3](v); };
  const rows = present().sort((a, b) => ((sc[2](a) || 0) - (sc[2](b) || 0)) * dir);
  const copy = h('button', { class: 'btn', type: 'button', onclick: async () => { const ok = await copyText(tsv(cs, rows)); copy.textContent = ok ? 'Copied. Paste it into a spreadsheet' : 'Your browser blocked copying'; } }, 'Copy for a spreadsheet');
  const head = text => h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Field notes'), h('p', { class: 'lead' }, text)), copy);
  if (two()) {
    const P = S.report.people;
    paint(el, h('div', { class: 'wrap' }, head(`Every number behind this guide, for ${rangeWords()}.`), h('table', { class: 'cards pairing' }, h('thead', {}, h('tr', {}, h('th', {}, h('span', { class: 'sr' }, 'What')), P.map(p => h('th', { scope: 'col' }, nm(p.i))))), h('tbody', {}, cs.map(c => h('tr', {}, h('th', { scope: 'row' }, c[1]), P.map(p => h('td', {}, say(c, p))))))))); return;
  }
  const best = Object.fromEntries(cs.map(c => [c[0], Math.max(...rows.map(p => c[2](p) || 0))]));
  const some = big() && !S.everyone.cards ? rows.slice(0, 20) : rows;
  const trs = some.map(p => [nm(p.i), h('tr', {}, h('td', {}, nm(p.i)), cs.map(c => { const v = c[2](p); return h('td', { class: v && v === best[c[0]] && rows.length > 1 ? 'top1' : null }, say(c, p)); }))]);
  paint(el, h('div', { class: 'wrap' }, head(`Every number behind the awards, for ${rangeWords()}. Tap a heading to sort. The highest in each column is marked.`),
    rows.length > 20 && h('div', { class: 'row', css: { 'margin-bottom': '16px' } }, more('cards', `Show all ${rows.length} people`, paintCards), S.everyone.cards && finder('Find a person', trs)),
    h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Field notes table' }, h('table', { class: 'cards' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Name'), cs.map(c => h('th', { scope: 'col', 'aria-sort': c === sc ? (dir < 0 ? 'descending' : 'ascending') : null }, h('button', { type: 'button', 'data-k': 'sort' + c[0], onclick: () => { S.sort = [c[0], c === sc ? -dir : -1]; paintCards(); } }, c[1]))))),
      h('tbody', {}, trs.map(r => r[1]))))));
}
// A name that starts with = + - or @ could run as a formula once pasted, so it gets a quote mark.
const cell = v => { const t = String(v).replace(/[\t\r\n]+/g, ' '); if (/^[+-]?[\d.,]+%?$/.test(t)) return t;
  // A name that starts like a formula gets a ' in front, even if it hides behind a quote mark, a space or an invisible letter. Quote marks are doubled so a name can't spill into the next cell.
  const safe = /^[\s"'\p{Cf}\p{Cc}]*[=+\-@\uff1d\uff0b\uff0d\uff20|%]/u.test(t) ? "'" + t : t; return safe.includes('"') ? '"' + safe.replace(/"/g, '""') + '"' : safe; };
const tsv = (cs, rows) => [['Name', ...cs.map(c => c[1])], ...rows.map(p => [nm(p.i), ...cs.map(c => { const v = c[2](p); return v === null || v === undefined ? '' : c[3](v); })])].map(r => r.map(cell).join('\t')).join('\n');
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* fall through to the older way */ }
  const a = h('textarea', { value: t, css: { position: 'fixed', opacity: 0 } }); document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); return ok;
}

/* ---------- shared chats ---------- */
// The other group chats people here are in with you, or null when there's nothing worth a page.
function sharedWith() {
  const O = S.overlap; if (S.shared || huge() || !O) return null;
  const people = O.people.filter(p => p.here).sort((a, b) => b.groups.length - a.groups.length || b.solo - a.solo), here = big() ? people.slice(0, 12) : people;
  const used = O.groups.map((g, i) => i).filter(i => here.some(p => p.groups.includes(i))).slice(0, 14);
  return used.some(i => O.groups[i].id !== S.room) ? { here, used } : null;
}
function paintShared() {
  const el = $('shared'), W = sharedWith(); if (!el) return;
  el.hidden = !W; if (!W) { put(el); return; }
  const O = S.overlap, { here, used } = W, roomOf = i => S.rooms.find(x => x.id === O.groups[i].id), title = i => roomName(roomOf(i), S.rooms.indexOf(roomOf(i)));
  const head = h('h2', {}, 'Shared chats', why('Counts the group chats on your phone that you and this person are both in. It uses the member lists only and doesn\'t open those chats. Groups you\'re not in can\'t be seen.', true));
  if (two()) { paint(el, h('div', { class: 'wrap' }, head, h('p', { class: 'lead' }, `You and ${nm(1)} are in ${plural(used.length, 'group chat')} together.`), h('ul', { class: 'chats' }, used.map(i => h('li', {}, h('button', { type: 'button', disabled: roomOf(i).tooBig, onclick: () => pickRoom(O.groups[i].id) }, h('b', {}, title(i)), h('span', { class: 'small when' }, plural(O.groups[i].size, 'person', 'people')), h('span', { class: 'c' }, num(O.groups[i].count)))))))); return; }
  const most = here[0], tied = here.filter(p => p.groups.length === most.groups.length).length > 1;
  const everyone = O.people.slice(0, 5), others = everyone.some(p => !p.here);
  paint(el, h('div', { class: 'wrap sharing' }, h('div', {}, head, h('p', { class: 'lead' }, tied ? `The most you share with anyone here is ${plural(most.groups.length, 'group chat')}. Tap a chat to open its guide.` : `You and ${outsider(most.name, 0, most.i)} are in ${plural(most.groups.length, 'group chat')} together, more than anyone else here. Tap a chat to open its guide.`),
      others && [h('h3', { css: { 'margin-top': '28px' } }, 'Across all your chats'), h('ul', { class: 'pairs' }, everyone.map((p, k) => h('li', {}, outsider(p.name, k, p.i), h('b', {}, plural(p.groups.length, 'shared group')))))]),
    h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Shared group chats table' }, h('table', { class: 'dots' }, h('thead', {}, h('tr', {}, h('th'), used.map(i => h('th', { scope: 'col' }, h('button', { type: 'button', disabled: roomOf(i).tooBig, onclick: () => { if (O.groups[i].id !== S.room) pickRoom(O.groups[i].id); } }, title(i)))), h('th', { scope: 'col' }, 'Total'))),
      h('tbody', {}, here.map((p, k) => h('tr', {}, h('th', { scope: 'row' }, outsider(p.name, k, p.i)), used.map(i => h('td', {}, h('i', { class: p.groups.includes(i) ? '' : 'no', role: 'img', 'aria-label': p.groups.includes(i) ? 'Yes' : 'No' }))), h('td', { class: 'sum' }, num(p.groups.length)))))))));
}
// Your own name for the picture, since "You" means someone else once it's sent.
const artName = i => isYou(i) && S.me && S.show !== 'hidden' ? (S.show === 'initials' ? initials(S.me) || 'Me' : S.me) : nm(i);
/* What goes on the picture: one spot per person, so a small group has everybody in it. */
function artSpots() {
  const R = S.report, here = loudest(present()), seen = new Set(), spots = [], max = here.length <= 6 ? 6 : 9;
  // Different people first, each with their best award that isn't on the picture yet. No award means their share of the chat.
  for (const p of [...here.filter(p => wonBy(p.i).length), ...here.filter(p => !wonBy(p.i).length)].slice(0, max)) {
    const a = wonBy(p.i).find(x => AWARDS[x.id].bird === S.birds[p.i] && !seen.has(x.id)) || wonBy(p.i).find(x => !seen.has(x.id)); if (a) seen.add(a.id);
    spots.push({ who: p.i, text: a ? plainTitle(a.id) : `${p.share < .01 ? 'Under 1%' : pct(p.share)} of the texts` });
  }
  return { spots, left: R.people.length - spots.length };
}
const artTitle = () => (two() ? `${artName(0)} and ${artName(1)}` : roomName(theRoom(), S.rooms.indexOf(theRoom())));
const artAlt = () => `${artTitle()}, drawn as birds on a wire. ` + (two() && sideRows().length ? sideRows().slice(0, 5).map(r => `${r.t}: ${r.even ? 'pretty even' : artName(r.lead)}`) : artSpots().spots.map(x => `${artName(x.who)} the ${birdName(x.who)}, ${x.text}`)).join('. ');
const endPage = () => section('end', 'pine', h('h2', {}, S.demo ? 'Now do your own chat' : 'All done?'), h('p', { class: 'lead' }, S.shared ? 'Closing the tab locks it too. You\'ll need the password to open it again.' : S.demo ? 'Bring your own Messages file. It comes from a Mac that gets your iMessages, or an iPhone backup on a PC.' : 'Erase everything here, then delete the copy of your Messages file and empty the Trash.'),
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
  const W = 1080, H = 1350, c = h('canvas', { width: W, height: H }), g = c.getContext('2d'), SHOW = 'Vollkorn, Georgia, serif', TEXT = '"Alegreya Sans", sans-serif', R = S.report;
  await Promise.all(['800 60px Vollkorn', 'italic 500 30px Vollkorn', '700 30px "Alegreya Sans"', '400 30px "Alegreya Sans"'].map(f => document.fonts.load(f).catch(() => {})));
  // Shrinks a line until it fits, and cuts it short if it still doesn't.
  const line = (t, x, y, w, size, font) => { do { g.font = font(size); size -= 2; } while (g.measureText(t).width > w && size > 16); while (g.measureText(t).width > w && t.length > 4) t = t.slice(0, -2).trimEnd() + '…'; g.fillText(t, x, y); };
  const big = z => `800 ${z}px ${SHOW}`, slim = z => `italic 500 ${z}px ${SHOW}`, bold = z => `700 ${z}px ${TEXT}`, plain = z => `400 ${z}px ${TEXT}`;
  g.fillStyle = SKY; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  const { spots, left } = two() ? { spots: [0, 1].map(who => ({ who, text: caption(R.people[who]) })), left: 0 } : artSpots();
  line(artTitle(), W / 2, 134, W - 120, 96, big);
  line(`${plural(R.total, 'text')}, ${rangeWords()}${left > 0 ? `, and ${plural(left, 'more bird')} not pictured` : ''}`, W / 2, 188, W - 120, 32, plain);
  // Three to a wire (two for a pair). The gaps between birds are drawn in, so each wire runs right across.
  const per = two() ? 2 : 3, rows = Math.ceil(spots.length / per), extras = two() ? sideRows().slice().sort((a, b) => b.gap - a.gap).slice(0, 5) : [], facts = extras.length || spots.length > 3 ? [] : [R.streak > 1 ? [plural(R.streak, 'day'), 'longest streak'] : [day(R.first), 'first text'], [num(R.busiest.n), 'texts on ' + day(R.busiest.t)], ...asides()].slice(0, 4);
  const cell = W / per, tall = Math.min(548, (H - 204 - 74) / rows - (extras.length || facts.length ? 60 : 0)), hh = Math.min(371, tall - 128), w = hh * 200 / 206;
  for (let k = 0; k < spots.length; k++) {
    const { who, text } = spots[k], row = Math.floor(k / per), inRow = Math.min(per, spots.length - row * per), x = (W - inRow * cell) / 2 + (k % per) * cell, y = 204 + row * tall, wy = y + hh * 167 / 206, mid = x + cell / 2;
    g.fillRect(k % per ? x : 0, wy - hh * 3 / 412, mid - w / 2 - (k % per ? x : 0) + 1, hh * 3 / 206); g.fillRect(mid + w / 2 - 1, wy - hh * 3 / 412, (k % per === inRow - 1 ? W : x + cell) - mid - w / 2 + 1, hh * 3 / 206);
    g.drawImage(await svgImage(Birds.perched(S.birds[who]), w, hh), mid - w / 2, y);
    line(artName(who), mid, y + hh + 38, cell - 30, 40, bold); line(birdName(who), mid, y + hh + 73, cell - 30, 28, slim); line(text, mid, y + hh + 108, cell - 30, 29, plain);
  }
  const top = 204 + rows * tall + 40, step = (H - 90 - top) / Math.max(1, extras.length || facts.length);
  extras.forEach((r, k) => {
    const y = top + step * (k + .5); g.fillRect(120, y - step / 2 - 4, W - 240, 2);
    line(r.t, W / 2, y + 12, 420, 34, bold); g.textAlign = 'left'; line(r.va, 120, y + 12, 200, 34, r.lead === 0 ? bold : plain); g.textAlign = 'right'; line(r.vb, W - 120, y + 12, 200, 34, r.lead === 1 ? bold : plain); g.textAlign = 'center';
  });
  facts.forEach(([v, t], k) => { const y = top + step * (k + .5); line(v, W / 2, y, W - 160, 58, big); line(t, W / 2, y + 40, W - 160, 30, plain); });
  line(`A field guide to ${two() ? 'our iMessage chat' : 'our iMessage group chat'}. No texts left the computer.`, W / 2, H - 34, W - 120, 25, plain);
  return c;
}
async function shareDialog() {
  const box = dialog('share'), spot = h('div', {}, h('p', { css: { margin: '0 auto' } }, 'Drawing')); let canvas = null, turn = 0;
  const draw = async () => { const mine = ++turn, c = await sharePage(); if (mine !== turn) return; canvas = c; put(spot, h('img', { src: canvas.toDataURL('image/png'), alt: artAlt() })); };
  const me = h('input', { class: 'field', type: 'text', maxlength: 40, placeholder: 'Your name', 'aria-label': 'Your name on the picture', value: S.me, oninput: () => { S.me = me.value.trim(); clearTimeout(me.wait); me.wait = setTimeout(draw, 250); } });
  put(box, shutter(box), h('h2', {}, 'A picture to share'), spot,
    h('div', { class: 'row', css: { 'justify-content': 'center', 'margin-top': '16px' } }, !S.shared && me, h('select', { class: 'field', 'aria-label': 'How names are shown', onchange: e => { S.show = e.target.value; paintBar(); paintBook(); draw(); } }, [['names', 'Names shown'], ['initials', 'Initials only'], ['hidden', 'Names hidden']].map(([v, t]) => h('option', { value: v, selected: S.show === v }, t))),
      !ONLINE && h('button', { class: 'btn go', type: 'button', onclick: () => canvas && canvas.toBlob(b => saveFile(b, 'field-guide.png')) }, 'Save picture')),
    h('p', { class: 'small', css: { margin: '12px auto 0' } }, (S.shared ? '' : 'Add your name so it doesn\'t say "You" on it. ') + (ONLINE ? 'Right-click or press and hold the picture to save it. ' : '') + 'It only has what you see here. No quotes, no hidden data.'));
  box.showModal(); await draw();
}
