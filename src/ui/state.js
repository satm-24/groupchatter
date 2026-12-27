/* What the page knows. It lives in memory only: no cookies, no storage. The only things it can save are ones you click to save. */
// The copy hosted on claude.ai. Pages there can't start downloads, and visitors can leave comments.
const ONLINE = document.documentElement.hasAttribute('data-online');
const DAY = 864e5;
const RANGES = [['30', '30 days'], ['182', '6 months'], ['365', '1 year'], ['all', 'All'], ['custom', 'Custom']];
// `shared` holds a guide a friend made, opened with a password. It has no reader and no Messages file behind it.
const blank = () => ({ shared: null, view: 'home', mode: 'gist', demo: false, busy: null, error: null, rooms: null, room: null, names: [], known: [], named: 0, unnamed: 0, added: null, naming: null, first: null, last: null, files: null, since: 0, hidden: 0, lost: 0, me: '', stay: false, widened: false,
  range: '365', from: 0, to: 0, report: null, overlap: null, everyone: {}, show: 'names', alias: {}, birds: null, seat: null, who: null, cloud: null, word: null, sort: ['msgs', -1], guess: null, os: null });
let S = blank();
let seq = 0;

/* How many people are in the chat decides what the guide shows. Two people get a side by side with no winners. A small
 * group gets awards and everyone by name. Past 15, the pages lead with the people who talk most and the rest are one tap away.
 * Past 40, anything that would mean ranking strangers is about the whole group instead. */
const two = () => S.names.length === 2, big = () => S.names.length > 15, huge = () => S.names.length > 40;
const THIN = 30;     // fewer texts than this and any pattern is luck
const FAIR = 20;     // and nobody's mood is judged on fewer than this
const thin = () => S.report.total < THIN;
const verb = (i, you, they) => isYou(i) ? you : they;

const short = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
const letter = i => { let t = ''; for (let k = i; k >= 0; k = Math.floor(k / 26) - 1) t = String.fromCharCode(65 + k % 26) + t; return t; };
function initials(name) {
  if (/@|\p{Nd}\D*\p{Nd}\D*\p{Nd}\D*\p{Nd}/u.test(name)) return '';   // a phone number or an email. The caller has something safer to show
  if (/^[^\p{L}]*$/u.test(name)) return name;
  return name.replace(/<[^>]*>/g, '').trim().split(/\s+/).slice(0, 2).map(w => [...w][0]).join('').toUpperCase() || '?';
}
// Person 0 is whoever's Messages file it is. In a guide from a friend, that isn't the reader.
const isYou = i => i === 0 && !S.shared;
// The name to show for person i, following the names setting everywhere, share image included.
function nm(i) {
  const real = S.alias[i] || S.names[i] || '?';
  if (isYou(i) || S.show === 'names') return real;
  return S.show === 'initials' && initials(real) || 'Bird ' + letter(S.shared ? i : i - 1);
}
// Someone from your other chats. If they're in this one too, `i` says where, since two people can share a name.
function outsider(name, k, i) {
  if (i > 0) return nm(i);
  return S.show === 'names' ? name : S.show === 'initials' && initials(name) || 'Other ' + letter(k);
}
const roomName = (r, k) => {
  if (r.group && r.title) return S.show === 'hidden' ? 'Group chat ' + (k + 1) : r.title;
  const list = r.people.map((p, at) => S.room === r.id && S.names.length > r.people.length ? nm(at + 1) : S.show === 'names' ? p.name : S.show === 'initials' && initials(p.name) || 'Someone');
  if (list.length === 1) return 'You and ' + list[0];
  return list.slice(0, 3).join(', ') + (list.length > 3 ? ' and ' + (list.length - 3) + ' more' : '');
};
const theRoom = () => S.rooms.find(r => r.id === S.room);
/* Who is which bird. You get the bird of the first award you won, so it says something about you.
 * It's settled when a chat opens and then stays put, so changing the dates doesn't swap everyone around. */
function giveBirds() {
  const R = S.report, busy = S.names.map((_, i) => i).sort((a, b) => R.people[b].msgs - R.people[a].msgs), won = S.names.map(() => null);
  // With two people the bird is what each of them does more of. Nobody gets called a vulture by their best friend.
  if (two()) for (const i of busy) { const r = sideRows().filter(x => x.lead === i && x.bird && !won.includes(x.bird)).sort((x, y) => y.gap - x.gap)[0]; if (r) won[i] = r.bird; }
  else for (const i of busy) { const a = R.people[i].msgs ? wonBy(i)[0] : null; if (a) won[i] = AWARDS[a.id].bird; }
  // Everyone else gets a plain bird first, then one whose award nobody won. Past 21 people the plain ones take turns.
  const spare = [...Object.keys(PLAIN), ...(two() ? [] : [...AWARD_ORDER.filter(id => !award(id) || !award(id).rows).map(id => AWARDS[id].bird), ...AWARD_ORDER.map(id => AWARDS[id].bird)])].filter((b, k, all) => !won.includes(b) && all.indexOf(b) === k);
  busy.forEach((i, k) => { won[i] = won[i] || spare.shift() || Object.keys(PLAIN)[k % 2]; });
  S.birds = won;
}
function nextBird(i) {
  const all = Object.keys(Birds.LIST), at = all.indexOf(S.birds[i]), after = all.map((_, k) => all[(at + 1 + k) % all.length]);
  S.birds[i] = after.find(b => !S.birds.includes(b)) || after[0];   // a big group uses every bird, so then it's fine to share
}
// Why this bird, but only when it's true for the dates on screen.
function whyBird(i) {
  if (two()) { const r = sideRows().find(x => x.lead === i && x.bird === S.birds[i]); if (r) return AWARDS[Object.keys(AWARDS).find(id => AWARDS[id].bird === r.bird)].pair || r.said; }
  const a = two() ? null : wonBy(i).find(x => AWARDS[x.id].bird === S.birds[i]);
  return a ? AWARDS[a.id].why : PLAIN[S.birds[i]] || '';
}
const birdName = i => Birds.LIST[S.birds[i]].name;
const birdOf = (i, attrs) => Birds.icon(S.birds[i], attrs);

/* The engine is the sealed worker that reads files. The page can only send it a short
 * list of requests and gets tallies back. */
const Engine = (() => {
  let w = null;
  function start() {
    if (w) return w;
    const url = URL.createObjectURL(new Blob([$('engine').textContent], { type: 'text/javascript' }));
    w = new Worker(TT ? TT.createScriptURL(url) : url);
    URL.revokeObjectURL(url);
    w.onmessage = e => heard(e.data);
    w.onerror = () => heard({ type: 'error', code: 'unknown' });
    return w;
  }
  return { send: m => start().postMessage(m), stop() { if (w) w.terminate(); w = null; } };
})();

function heard(m) {
  if (m.type === 'rooms') {
    Object.assign(S, { rooms: m.rooms, hidden: m.hidden, busy: null, named: m.named, unnamed: m.unnamed, added: m.added });
    if (m.at !== null) S.reopen = m.at;
    if (S.demo) pickRoom(S.wantRoom || 0);
    else if (S.reopen !== undefined && S.reopen !== null) { const r = S.reopen; S.reopen = null; pickRoom(r); } else { S.view = 'import'; render('chats'); }
  } else if (m.type === 'names') { const f = S.naming; S.naming = null; if (f) f(m.n); }
  else if (m.type === 'progress') { const el = $('progress'); if (el) el.textContent = `${num(m.n)} texts read so far`; }
  else if (m.type === 'ready') {
    Object.assign(S, { names: m.names, known: m.known, first: m.first, last: m.last, lost: m.lost, everyone: {}, widened: false, seat: null, who: null, cloud: null, word: null, guess: null });
    if (!S.stay) S.range = two() ? 'all' : '365';   // with one other person, the whole story is the point
    if (!m.n) { S.busy = null; S.error = 'empty'; S.view = 'import'; render(); return; }
    askReport(); Engine.send({ type: 'overlap' });
  } else if (m.type === 'report') {
    if (asked.has(m.seq)) { asked.get(m.seq)(m.report); asked.delete(m.seq); return; }
    if (m.seq !== seq) return;
    // A chat that went quiet would open on an empty page, so go back far enough to have something to show.
    if (!S.birds && !S.stay && S.range !== 'all' && m.report.total < THIN && S.first < bounds()[0]) { S.range = 'all'; S.widened = true; askReport(); return; }
    const entering = S.view !== 'book' || S.busy;
    S.report = m.report; S.busy = null; S.view = 'book';
    if (!S.birds) giveBirds();
    if (!S.guess) S.guess = newBallot();
    if (entering) render('top'); else { paintBar(); paintBook(); }
  } else if (m.type === 'overlap') { S.overlap = m; if (S.view === 'book' && S.report && !S.busy) { paintBar(); paintShared(); } }
  else if (m.type === 'probe') { if (S.probed) S.probed(m); }
  else if (m.type === 'error') { S.busy = null; S.error = m.code; S.view = 'import'; if (['not-sqlite', 'damaged', 'encoding', 'no-table', 'not-messages', 'empty'].includes(m.code)) { S.files = null; S.rooms = null; } render('drop'); }
}

function bounds(range = S.range) {
  const end = new Date(); end.setHours(23, 59, 59, 999);
  if (range === 'custom' && S.from && S.to) return [S.from, S.to];
  if (range === 'all') return [S.first, end.getTime()];
  const a = new Date(end); a.setDate(a.getDate() - Number(range === 'custom' ? 365 : range) + 1); a.setHours(0, 0, 0, 0);
  return [a.getTime(), end.getTime()];
}
// One report for a locked guide, without touching what's on screen. Numbered below zero to tell them apart.
const asked = new Map(); let askId = 0;
const reportFor = range => new Promise(ok => { const id = --askId, [from, to] = bounds(range); asked.set(id, ok); Engine.send({ type: 'report', seq: id, from, to }); });
function setRange(k) { S.range = k; S.stay = true; S.widened = false; if (k === 'custom') { S.from = Math.max(S.from, S.first); S.to = Math.min(S.to, Date.now()); if (S.from > S.last) [S.from, S.to] = [Math.max(S.first, S.last - 365 * DAY), S.last]; } askReport(); }
function askReport() {
  if (S.shared) { S.report = S.shared.reports[S.range]; paintBar(); paintBook(); return; }
  const [from, to] = bounds(); S.from = from; S.to = to; Engine.send({ type: 'report', seq: ++seq, from, to });
}
function pickRoom(id) { S.room = id; S.alias = {}; S.birds = null; S.busy = 'Getting out the binoculars'; S.error = null; render('top'); Engine.send({ type: 'pick', room: id, since: S.since }); }
function openSample(room) {
  const { show, mode, range, from, to, stay } = S; S = blank(); Object.assign(S, { show, mode, range, from, to, stay }); S.demo = true; S.wantRoom = room === undefined ? 0 : room; S.busy = 'Getting out the binoculars';
  render('top'); Engine.send({ type: 'demo', mode });
}
// Stops the reader mid-file and goes back a step.
function stopReading() {
  const hadChats = S.rooms && !S.demo && S.files; Engine.stop(); seq++; asked.clear(); S.reopen = null; S.room = null; S.busy = null;
  if (S.demo || !S.files) { S = blank(); render('top'); } else if (hadChats) openFiles(); else { S.view = 'import'; S.rooms = null; render('drop'); }
}
function openFiles() { S.demo = false; S.error = null; S.busy = 'Looking for your chats'; render('top'); Engine.send({ type: 'open', mode: S.mode, db: S.files.db, wal: S.files.wal, contacts: S.files.contacts }); }
function setMode(mode) {
  if (mode === S.mode) return;
  S.mode = mode;
  if (S.view !== 'book') return;
  // Start again from a clean reader, so nothing from the old setting stays behind.
  const room = S.room; Engine.stop();
  if (S.demo) openSample(room);
  else { S.reopen = room; const f = S.files; S.busy = 'Reading it again'; render('top'); Engine.send({ type: 'open', mode, db: f.db, wal: f.wal, contacts: f.contacts }); }
}
function eraseAll(note) {
  const was = S.shared; Engine.stop(); asked.clear(); S = blank(); seq++; S.erased = note || (was ? 'Locked again. The page has forgotten all of it.' : 'Everything is erased. The page has forgotten all of it.');
  document.querySelectorAll('dialog').forEach(d => d.remove()); hideTip(); render('top');
}
// Walk away for half an hour and the page clears itself. This compares clock times, because a timer stops while a laptop is asleep.
const AWAY = 30 * 6e4; let seen = Date.now();
function checkAway() {
  if (Date.now() - seen < AWAY) return false;
  seen = Date.now(); if (!S.rooms && !S.files || S.demo) return false;
  eraseAll(S.shared ? 'You were away for 30 minutes, so the guide locked itself.' : 'You were away for 30 minutes, so everything was erased.'); return true;
}
const awake = () => { if (!checkAway()) seen = Date.now(); };
['pointerdown', 'keydown', 'scroll'].forEach(e => addEventListener(e, awake, { passive: true, capture: true }));
['focus', 'pageshow'].forEach(e => addEventListener(e, checkAway)); document.addEventListener('visibilitychange', checkAway); setInterval(checkAway, 3e4);
