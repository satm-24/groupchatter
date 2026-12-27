/* Locked guides: a finished guide, scrambled with a password, so friends can open it without a Messages file.
 *
 * What goes in: the counts behind one chat's guide, the single words in its word clouds, and the names as they're shown on screen.
 * What never goes in: texts, quotes, phone numbers, emails, the contacts file, or your other chats.
 *
 * A locked guide may sit on a public website, where anyone can download it and guess at it for years. So the app picks the
 * password itself. 16 random letters and numbers is far past what anyone can guess. A password a person made up isn't. */
const LOCKED = JSON.parse($('locked').textContent);   // guides that came with this copy of the page, see guides/README.md
const Lock = (() => {
  const ABC = '23456789abcdefghjkmnpqrstuvwxyz', ROUNDS = 600000, PAD = 32768;   // no 0/o or 1/l/i to mix up
  const pack = u => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
  const unpack = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  const clean = p => p.toLowerCase().replace(/[^a-z0-9]/g, '');
  function password() {
    let t = '';
    // Throw away the high values, so every character is equally likely.
    while (t.length < 16) for (const b of rand(32)) if (b < 248 && t.length < 16) t += ABC[b % 31];
    return t.match(/.{4}/g).join('-');
  }
  async function key(pass, salt, use) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clean(pass)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
  }
  async function shut(guide, pass) {
    const raw = new TextEncoder().encode(JSON.stringify(guide)), salt = rand(16), iv = rand(12);
    // Padded with spaces, so the size of the file says little about the chat.
    const full = new Uint8Array(Math.ceil(raw.length / PAD) * PAD).fill(32); full.set(raw);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt, 'encrypt'), full);
    return { 'field-guide': 1, salt: pack(salt), iv: pack(iv), data: pack(new Uint8Array(data)) };
  }
  // A friend's file is still a file from someone else, so check it has the shape the pages expect before drawing any of it.
  const sound = (r, n) => !!r && Number.isFinite(r.total) && Array.isArray(r.people) && r.people.length === n && r.people.every((p, i) => p && p.i === i && Number.isFinite(p.msgs) && Array.isArray(p.hours) && p.hours.length === 24 && Array.isArray(p.slang) && Array.isArray(p.emoji))
    && Array.isArray(r.reply) && r.reply.length === n && r.reply.every(x => Array.isArray(x) && x.length === n) && Array.isArray(r.weeks) && r.weeks.length < 6000 && r.weeks.every(w => Number.isFinite(w.t) && Array.isArray(w.by) && w.by.length === n)
    && Array.isArray(r.awards) && r.awards.every(a => Object.hasOwn(AWARDS, a.id) && (!a.rows || Array.isArray(a.rows) && a.rows.length > 0 && a.rows.every(x => Number.isInteger(x.who) && x.who >= 0 && x.who < n)))
    && Array.isArray(r.cloud.words) && r.cloud.words.every(w => typeof w.w === 'string' && Number.isFinite(w.n) && Array.isArray(w.by) && w.by.length === n) && Array.isArray(r.cloud.each) && r.cloud.each.length === n && [r.cloud.all, ...r.cloud.each].every(l => Array.isArray(l) && l.every(k => !!r.cloud.words[k]));
  // Gives back the guide, or null if the password is wrong or the file was changed by even one letter.
  async function open(box, pass) {
    let g;
    try { g = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unpack(box.iv) }, await key(pass, unpack(box.salt), 'decrypt'), unpack(box.data)))); } catch (e) { return null; }
    const n = Array.isArray(g.names) ? g.names.length : 0; if (!n || n > 251 || !g.reports) return null;
    for (const r of Object.values(g.reports)) if (!r.cloud) r.cloud = oldCloud(r.vocab || [], n);
    return g.v === 1 && n > 1 && g.names.every(x => typeof x === 'string') && g.birds.length === n && g.birds.every(b => Object.hasOwn(Birds.LIST, b)) && Object.hasOwn(MODES, g.mode)
      && typeof g.title === 'string' && [g.made, g.first, g.last].every(Number.isFinite) && SAVED.every(r => sound(g.reports[r], n)) ? g : null;
  }
  return { password, shut, open, isBox: b => !!b && b['field-guide'] === 1 && ['salt', 'iv', 'data'].every(k => typeof b[k] === 'string') };
})();

const SAVED = ['30', '182', '365', 'all'];
const unnamed = () => S.names.map((_, i) => i).filter(i => !S.known[i] && !S.alias[i]);
// The word clouds as they look on screen: if names are switched off, words that are part of a name don't go in the file at all.
function safeCloud(C) {
  const hide = nameWords(), at = new Map(), words = C.words.filter((v, k) => !hide.has(v.w) && at.set(k, at.size));
  const keep = l => l.filter(k => at.has(k)).map(k => at.get(k));
  return { words, all: keep(C.all), each: C.each.map(keep) };
}
// Guides made before the word clouds had a slang list instead. That becomes a small cloud, so they still open.
function oldCloud(vocab, n) {
  const all = vocab.map((_, k) => k), words = vocab.map(v => ({ w: v.term, n: v.n, by: v.by }));
  return { words, all: all.slice().sort((a, b) => words[b].n - words[a].n), each: Array.from({ length: n }, (_, i) => all.filter(k => words[k].by[i]).sort((a, b) => words[b].by[i] - words[a].by[i])) };
}
// Everything a locked guide holds. If it isn't listed here, it isn't in the file.
async function snapshot(me) {
  const blanks = unnamed(), room = theRoom();
  const names = S.names.map((_, i) => i === 0 ? me : S.show === 'names' && blanks.includes(i) ? 'Unnamed ' + letter(blanks.indexOf(i)) : nm(i));
  const title = room.group && room.title && S.show !== 'hidden' ? room.title : names.length === 2 ? names.join(' and ') : names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '');
  const mode = S.mode === 'receipts' ? 'gist' : S.mode, reports = {}, birds = S.birds.slice(), { first, last } = S;
  for (const k of SAVED) {
    const r = await reportFor(k);
    reports[k] = { mode, from: r.from, to: r.to, total: r.total, before: r.before, first: r.first, last: r.last, reply: r.reply, weeks: r.weeks, streak: r.streak, busiest: r.busiest, activeDays: r.activeDays, planCount: r.planCount, quiet: r.quiet, words: r.words, unread: r.unread, lost: r.lost, pair: r.pair, crowd: r.crowd, jinx: r.jinx, asked: r.asked, ignored: r.ignored, cloud: safeCloud(r.cloud),
      people: r.people.map((p, i) => ({ ...p, name: names[i] })), awards: r.awards.map(a => ({ ...a, quote: null })) };
  }
  return { v: 1, made: Date.now(), title, mode, names, birds, first, last, reports };
}
function openShared(g) {
  Engine.stop(); seq++;
  const range = g.names.length > 2 && g.reports['365'].total >= THIN ? '365' : 'all';
  S = Object.assign(blank(), { shared: g, view: 'book', mode: g.mode, names: g.names, known: g.names.map(() => true), birds: g.birds.slice(), first: g.first, last: g.last, room: 0,
    rooms: [{ id: 0, title: g.title, group: true, people: [], size: g.names.length, count: g.reports.all.total }], range, report: g.reports[range] });
  S.guess = newBallot(); awake(); render('top');
}
const saveFile = (blob, name) => { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
// The app runs in a frame that can't submit forms, so Enter is handled by hand.
const onEnter = (el, f) => { el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); f(); } }); return el; };
const shutter = box => h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×');

/* For the person with the Messages file. */
function lockDialog() {
  const box = dialog('priv'), said = h('p', { class: 'note bad', role: 'alert', hidden: true }), blanks = S.show === 'names' ? unnamed().length : 0;
  const me = h('input', { class: 'field', type: 'text', maxlength: 40, id: 'myname', placeholder: 'The name your friends know you by', autocomplete: 'off' });
  const make = h('button', { class: 'btn go', type: 'button', onclick: async () => {
    const name = me.value.trim(); if (!name) { put(said, 'Add your name first. You show up as "You" here, and your friends would all see "You" too.'); said.hidden = false; me.focus(); return; }
    make.disabled = true; make.textContent = 'Locking'; said.hidden = true;
    try { const pass = Lock.password(); done(await Lock.shut(await snapshot(name), pass), pass); }
    catch (e) { make.disabled = false; make.textContent = 'Lock it'; put(said, 'That didn\'t work, and nothing was saved. Try the latest version of your browser.'); said.hidden = false; }
  } }, 'Lock it');
  const done = (file, pass) => {
    const copy = h('button', { class: 'btn', type: 'button', onclick: async () => { copy.textContent = await copyText(pass) ? 'Copied' : 'Select it and copy by hand'; } }, 'Copy password');
    // Something to paste into the chat. The password is left out on purpose.
    const words = `I made a field guide to our chat and turned ${two() ? 'us both' : 'everyone'} into birds. Open the field guide website, tap "Open a friend's guide", and pick the file I'm sending. I'll send you the password separately.`;
    const note = h('button', { class: 'btn', type: 'button', css: { 'margin-top': '14px' }, onclick: async () => { note.textContent = await copyText(words) ? 'Copied. Paste it in the chat' : 'Your browser blocked copying'; } }, 'Copy a message to send');
    const name = `guide-${iso(Date.now())}-${Lock.password().slice(0, 4)}.json`;
    put(box, shutter(box), h('h2', { tabindex: -1 }, 'It\'s locked'), h('p', { css: { 'margin-top': '10px' } }, 'This is the only time you\'ll see this password. We can\'t look it up for you later.'),
      h('p', { class: 'pass', id: 'pass' }, pass),
      h('div', { class: 'row' }, h('button', { class: 'btn go', type: 'button', onclick: () => saveFile(new Blob([JSON.stringify(file)], { type: 'application/json' }), name) }, 'Save the locked file'), copy),
      h('div', { class: 'how' },
        h('div', {}, h('h3', {}, 'Send the file'), h('p', {}, 'Text the file to your friends, and send the password separately. They open this website, tap "Open a friend\'s guide", pick the file and paste the password.'), note),
        h('details', {}, h('summary', {}, 'Run your own copy of this site?'), h('p', {}, 'Add the file to the "guides" folder in your GitHub repo. Friends then only need the link and the password. Anyone can download the locked file, but not open it.'))),
      h('p', { class: 'note small' }, h('strong', {}, 'Keep the password off GitHub.'), ' Text it to the people you trust. Anyone who has both can open the guide, and you can\'t take it back once they have.'));
    box.querySelector('h2').focus();
  };
  put(box, shutter(box), h('h2', {}, two() ? `Let ${nm(1)} open this guide` : 'Let friends open this guide'), h('p', { css: { 'margin-top': '10px' } }, 'This saves a locked copy of this one guide. Friends open it on any phone or computer with a password. They don\'t need a Messages file.'),
    h('div', { class: 'how' }, h('div', {}, h('h3', {}, 'What\'s in it'), h('p', {}, S.mode === 'numbers' ? 'Names as you see them now, birds, awards and all the counts.' : 'Names as you see them now, birds, awards, moods, the word clouds and all the counts.')),
      h('div', {}, h('h3', {}, 'What\'s not'), h('p', {}, 'No whole texts, no quotes, no phone numbers, none of your contacts file and nothing about your other chats.'))),
    blanks > 0 && h('p', { class: 'note small' }, h('strong', {}, `${plural(blanks, 'person has', 'people have')} no name yet.`), ' Your friends will see "Unnamed A". To fix it, close this and click their bird.'),
    h('label', { for: 'myname', css: { display: 'block', 'font-weight': 700, margin: '22px 0 8px' } }, 'Your name'), h('div', { class: 'row' }, onEnter(me, () => make.click()), make), said,
    h('p', { class: 'small', css: { 'margin-top': '14px' } }, 'It\'s about your friends too, so check they\'re fine with it.'));
  box.showModal(); me.focus({ preventScroll: true });
}

/* For friends. */
function unlockDialog(pickFile) {
  const box = dialog('priv'), said = h('p', { class: 'note bad', role: 'alert', hidden: true }), own = !LOCKED.length || pickFile === true; let boxes = own ? [] : LOCKED;
  const say = t => { put(said, t); said.hidden = false; };
  const pass = h('input', { class: 'field', type: 'text', id: 'password', placeholder: 'xxxx-xxxx-xxxx-xxxx', maxlength: 60, autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  const picked = h('span', { class: 'small' }, 'It ends in .json');
  const input = h('input', { type: 'file', id: 'lockedfile', hidden: true, onchange: async e => {
    const x = e.target.files[0]; e.target.value = ''; if (!x) return;
    let b = null; try { b = x.size < 5e6 ? JSON.parse(await x.text()) : null; } catch (err) { b = null; }
    if (!Lock.isBox(b)) { boxes = []; say('That isn\'t a locked guide. Ask your friend for the file that starts with "guide" and ends in .json.'); return; }
    boxes = [b]; picked.textContent = x.name; said.hidden = true; pass.focus();
  } });
  const open = h('button', { class: 'btn go', type: 'button', onclick: async () => {
    if (!boxes.length) { say('Choose the locked file first.'); return; }
    if (!pass.value.trim()) { say('Type or paste the password your friend sent you.'); pass.focus(); return; }
    if (!(window.crypto && crypto.subtle)) { say('This browser can\'t unlock guides. Try the latest Safari, Chrome or Firefox.'); return; }
    open.disabled = true; open.textContent = 'Unlocking'; said.hidden = true; let g = null;
    for (const b of boxes) if (!g) g = await Lock.open(b, pass.value).catch(() => null);
    if (!box.isConnected) return;
    if (g) { box.close(); openShared(g); return; }
    open.disabled = false; open.textContent = 'Open it'; say('That password doesn\'t open it. Check for a missing letter, or ask your friend if there\'s a newer one.'); pass.focus();
  } }, 'Open it');
  put(box, shutter(box), h('h2', {}, 'Open a friend\'s guide'), h('p', { css: { 'margin-top': '10px' } }, own ? 'A friend made this guide and sent you a file and a password. You don\'t need your own Messages file.' : 'A friend made this guide and sent you the password. You don\'t need your own Messages file.'),
    own && h('div', { class: 'row', css: { 'margin-top': '20px' } }, input, h('button', { class: 'btn', type: 'button', onclick: () => input.click() }, 'Choose the file'), picked),
    h('label', { for: 'password', css: { display: 'block', 'font-weight': 700, margin: '22px 0 8px' } }, 'Password'), h('div', { class: 'row' }, onEnter(pass, () => open.click()), open), said,
    h('p', { class: 'small', css: { 'margin-top': '14px' } }, 'It\'s unlocked right here on your device. The password isn\'t sent anywhere.'),
    !own && h('button', { class: 'link', type: 'button', onclick: () => { box.close(); unlockDialog(true); } }, 'I have a file instead'));
  box.showModal(); if (!own) pass.focus({ preventScroll: true });
}
