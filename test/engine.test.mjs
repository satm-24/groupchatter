import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtempSync, openSync, readSync, fstatSync, rmSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['sqlite', 'messages', 'model', 'mood', 'lexicon', 'analyze', 'demo', 'worker'];
const code = FILES.map(f => readFileSync(join(root, 'src/engine', f + '.js'), 'utf8')).join('\n');

// Runs the real worker code in a bare sandbox and records everything it sends out.
function boot() {
  const sent = [];
  const fileOf = p => { const fd = openSync(p, 'r'); const size = fstatSync(fd).size; return { size, slice: (a, b) => ({ a, b, fd }), fd }; };
  const g = { TextDecoder, atob, console, postMessage: m => sent.push(JSON.parse(JSON.stringify(m))),
    fetch() { throw new Error('network'); }, XMLHttpRequest() {}, WebSocket() {},
    FileReaderSync: class { readAsArrayBuffer(s) { const n = Math.max(0, s.b - s.a), b = Buffer.alloc(n); readSync(s.fd, b, 0, n, s.a); return b.buffer.slice(b.byteOffset, b.byteOffset + n); }
      readAsText(f) { const b = Buffer.alloc(f.size); readSync(f.fd, b, 0, f.size, 0); return b.toString(); } } };
  g.self = g; vm.createContext(g); vm.runInContext(code, g);
  return { g, sent, fileOf, call: async m => { const n = sent.length; await g.onmessage({ data: m }); return sent.slice(n); } };
}
let pass = 0; const ok = (name, f) => Promise.resolve().then(f).then(() => { pass++; console.log('  ok  ' + name); }, e => { console.log('FAIL  ' + name + '\n' + e.stack); process.exitCode = 1; });

const dir = mkdtempSync(join(tmpdir(), 'gc-'));
const truth = execFileSync('python3', [join(root, 'test/make_fixture.py'), dir, '6000']).toString();
const counts = JSON.parse(/\{.*\}/.exec(truth)[0].replace(/(\d+):/g, '"$1":'));
const open = async (w, mode, wal = true) => w.call({ type: 'open', mode, db: w.fileOf(join(dir, 'chat.db')), wal: wal ? w.fileOf(join(dir, 'chat.db-wal')) : null, contacts: [w.fileOf(join(dir, 'contacts.vcf'))] });

// Those samples belong to another project, so they aren't kept here. The fake database covers the same format without them.
if (!existsSync(join(root, 'test/typedstream'))) console.log('  skip real Apple samples not present, see README');
else await ok('decodes real Apple-encoded message bodies', () => {
  const w = boot(); const dec = f => { w.g.B = new Uint8Array(readFileSync(join(root, 'test/typedstream', f))); return vm.runInContext('PD_MESSAGES.decodeBody(new Uint8Array(B))', w.g); };
  assert.equal(dec('AttributedBodyTextOnly'), 'Noter test');
  assert.ok(dec('AttributedBodyTextOnly2').length > 3); assert.match(dec('URLMessage'), /^https?:/); assert.ok(dec('LongMessage').length > 1000);
});
await ok('chat list matches SQLite, with the -wal file overlaid', async () => {
  const w = boot(); const [r] = await open(w, 'gist'); assert.equal(r.type, 'rooms');
  const club = r.rooms.find(x => x.title === 'Canary Club'); assert.equal(club.count, counts[1]);
  const noWal = (await open(boot2(), 'gist', false))[0].rooms.find(x => x.title === 'Canary Club'); assert.ok(noWal.count < club.count);
  function boot2() { return boot(); }
});
await ok('same person on iMessage and SMS becomes one chat', async () => {
  const w = boot(); const [r] = await open(w, 'gist'); const solo = r.rooms.filter(x => !x.group);
  assert.equal(solo.length, 1); assert.equal(solo[0].count, counts[2] + counts[3]); assert.equal(solo[0].people[0].name, 'Theo');
});
await ok('phone numbers are masked, and a group of more than 250 is turned away', async () => {
  const w = boot(); const [r] = await open(w, 'gist'); assert.ok(!JSON.stringify(r).includes('4155550102')); assert.ok(JSON.stringify(r).includes('Number ending 0102'));
  const big = r.rooms.find(x => x.title === 'Huge Group'); assert.equal(big.size, 261); assert.ok(big.tooBig); assert.equal(r.max, 250);
  assert.equal((await w.call({ type: 'pick', room: big.id }))[0].type, 'error');
});
const BACKUP = '31bb7ba8914766d4ba40d6dfb6113c8b614be442';
await ok('contacts from an iPhone backup name people, and can be added after a chat is open', async () => {
  const w = boot(), F = n => w.fileOf(join(dir, n));
  const [r] = await w.call({ type: 'open', mode: 'gist', db: F('chat.db'), wal: F('chat.db-wal') });
  assert.equal(r.added, null); assert.equal(r.named, 0); assert.ok(r.unnamed > 3);
  const club = r.rooms.find(x => x.title === 'Canary Club'), [ready] = await w.call({ type: 'pick', room: club.id }); assert.ok(ready.known.slice(1).every(k => !k));
  // A file with no contacts in it changes nothing.
  for (const wrong of ['notes.txt', 'chat.db']) assert.deepEqual(await w.call({ type: 'names', contacts: [F(wrong)] }), [{ type: 'names', n: 0 }]);
  const [got, again] = await w.call({ type: 'names', contacts: [F(BACKUP)] }); assert.deepEqual(got, { type: 'names', n: 4 });
  const same = again.rooms.find(x => x.id === again.at); assert.equal(same.title, 'Canary Club'); assert.equal(same.count, club.count);
  assert.deepEqual(same.people.map(p => p.name).sort(), ['Bea B', 'Dee', 'Priya N', 'Theo\'s Tacos']);
  assert.ok(!/PRIVATENOTE|secret\.person/.test(JSON.stringify(w.sent)));
});
await ok('numbers match however they were saved, but never by guessing between two people', () => {
  const w = boot(), look = (saved, handle) => { w.g.Q = JSON.stringify([saved, handle]); return vm.runInContext('(() => { const [a, h] = JSON.parse(Q), b = PD_MESSAGES.nameBook(); for (const [id, n] of a) b.add(id, n); return b.get(PD_MESSAGES.handleKey(h)) || null; })()', w.g); };
  for (const [saved, handle] of [['(415) 555-0101', '+14155550101'], ['555-0101', '+14155550101'], ['06 12 34 56 78', '+33612345678'], ['0412 345 678', '+61412345678'], ['020 7946 0000', '+442079460000'], ['+44 (0)20 7946 0000', '+442079460000'], ['12 34 56 78', '+4712345678'], ['Bea@Example.com', 'bea@example.com']])
    assert.equal(look([[saved, 'Ann']], handle), 'Ann', saved);
  for (const [saved, handle] of [['+44 020 7946 0000', '+442079460000'], ['0044 20 7946 0000', '+442079460000'], ['011 44 20 7946 0000', '+442079460000'], ['1 415 555 0101', '+14155550101'], ['415-555-0101 x22', '+14155550101'], ['+52 1 55 1234 5678', '+525512345678'], ['+39 06 1234 5678', '+390612345678'], ['+1 415 555 0101', '4155550101']])
    assert.equal(look([[saved, 'Ann']], handle), 'Ann', saved);
  // The same last ten digits in another country is another person.
  for (const [saved, handle] of [['+1 917 555 0101', '+919175550101'], ['+91 91755 50101', '+19175550101'], ['0412 345 678', '+1412345678']]) assert.equal(look([[saved, 'Ann']], handle), null, saved);
  assert.equal(look([['+14155550101', '415-555-0101']], '+14155550101'), null, 'a number saved as its own name is not a name');
  assert.equal(look([['555-0101', 'Ann'], ['5550101', 'Bob']], '+14155550101'), null);
  assert.equal(look([['+1 212 555 0101', 'Ann']], '+14155550101'), null); assert.equal(look([['0101', 'Ann'], ['911', 'Bob']], '+14155550101'), null);
});
const odd = mkdtempSync(join(tmpdir(), 'gc-odd-')); process.on('exit', () => { for (const d of [dir, odd]) rmSync(d, { recursive: true, force: true }); }); execFileSync('python3', [join(root, 'test/make_odd.py'), odd]);
const oddOpen = async (mode, names = true) => { const w = boot(), [r] = await w.call({ type: 'open', mode, db: w.fileOf(join(odd, 'odd.db')), contacts: names ? [w.fileOf(join(odd, 'odd.vcf'))] : [] }); return { w, r, room: t => r.rooms.find(x => x.title === t) }; };
const oddPick = async (o, title) => { const [ready] = await o.w.call({ type: 'pick', room: o.room(title).id }), [got] = await o.w.call({ type: 'report', seq: 1, from: 0, to: Date.now() + 1e9 }); assert.equal(got.type, 'report', JSON.stringify(got).slice(0, 200)); return { ready, rep: got.report }; };
await ok('two people with one name stay two people, in groups and on their own', async () => {
  const o = await oddOpen('numbers'), { ready, rep } = await oddPick(o, 'Same Name');
  assert.deepEqual(ready.names.slice(1, 3), ['Alex', 'Alex (2)']); assert.deepEqual(rep.people.map(p => p.msgs), [0, 30, 30, 30]);
  assert.deepEqual(o.r.rooms.filter(x => !x.group && x.people[0].name === 'Alex').map(x => x.count), [15, 15]);
  assert.ok(!ready.known[3] && /^Number ending/.test(ready.names[3]), 'a contact saved as a phone number shows as masked');
});
await ok('phones that share their last ten digits are not mixed up, with or without contacts', async () => {
  for (const names of [true, false]) { const { ready, rep } = await oddPick(await oddOpen('receipts', names), 'Same Digits'); assert.equal(ready.names.length, 4); assert.deepEqual(rep.people.map(p => p.msgs), [0, 30, 30, 30]);
    if (names) for (const a of rep.awards) if (a.quote && /STRANGER/.test(a.quote.text)) assert.notEqual(ready.names[a.quote.who], 'Mom'); }
});
await ok('unsent texts and impossible dates are left out', async () => {
  const o = await oddOpen('gist'), priv = await oddPick(o, 'Private'); assert.equal(priv.rep.total, 103);
  const dates = await oddPick(o, 'Bad Dates'); assert.equal(dates.rep.total, 20); assert.equal(dates.ready.lost, 5); assert.ok(dates.ready.first > Date.now() - 60 * 864e5);
});
await ok('Receipts never quotes unsent, private or unreadable texts', async () => {
  const o = await oddOpen('receipts'); await oddPick(o, 'Private'); const all = JSON.stringify(o.w.sent);
  for (const bad of ['UNSENTWORDS', 'SeCrEtTok', 'example.com', '555–01', '01–99', '0 1 9 9', 'kill myself', 'hiv', 'door code', 'Oak Street', '去世', 'abuela']) assert.ok(!all.includes(bad), bad);
  assert.ok(all.includes('FINETOQUOTE'), 'ordinary texts can still be quoted');
  const w = boot(), q = t => { w.g.Q = t; return vm.runInContext('PD_LEX.quotable(Q, PD_LEX.read(Q).flags)', w.g); };
  for (const fine of ["can't make it, my cat is on strike", 'BET. see you at 7', "i'm dying 😂", 'who took the last 3 tacos?']) assert.equal(q(fine), fine);
});
await ok('a phone with hundreds of chats still opens its biggest group, and lets no stray names out', async () => {
  const o = await oddOpen('numbers'); assert.equal(o.r.rooms.length, 1500); assert.ok(o.r.hidden > 50); assert.ok(o.r.unnamed > 1500, 'people in the hidden chats are still counted');
  const { ready, rep } = await oddPick(o, 'Two Hundred'); assert.equal(ready.names.length, 201); assert.ok(ready.known.slice(1).every(Boolean)); assert.equal(rep.total, 400);
  const [over] = await o.w.call({ type: 'overlap' }); assert.equal(over.type, 'overlap', JSON.stringify(over).slice(0, 200)); assert.ok(!JSON.stringify(o.w.sent).includes('Quietest Person'));
});
await ok('a trapped database that points at one row thousands of times is read once', async () => {
  const w = boot(); w.g.B = new Uint8Array(4096); const b = w.g.B; b[0] = 0x0d; b[3] = 0x05; b[4] = 0xdc;   // a leaf page with 1,500 entries, all aimed at the same row
  for (let i = 0; i < 1500; i++) { b[8 + i * 2] = 0x0f; b[9 + i * 2] = 0xf0; } b.set([3, 1, 2, 9, 7], 0xff0);
  const n = vm.runInContext(`(() => { let n = 0; const d = Object.create(PD_SQLITE.Database.prototype); d.page = () => new Uint8Array(B); d.pageSize = d.usable = 4096; d.biggest = 1e6; d.scanRoot(2, null, () => n++); return n; })()`, w.g); assert.equal(n, 1);
});
const REPORT = { type: 'report', seq: 1, from: 0, to: Date.now() + 1e9 };
for (const mode of ['numbers', 'gist']) await ok(`${mode}: no message text ever leaves the worker`, async () => {
  const w = boot(); const [r] = await open(w, mode); const club = r.rooms.find(x => x.title === 'Canary Club');
  await w.call({ type: 'pick', room: club.id }); const rep = (await w.call(REPORT))[0]; await w.call({ type: 'overlap' });
  assert.equal(rep.type, 'report'); assert.ok(rep.report.total > 2500);
  const all = JSON.stringify(w.sent); const hit = all.indexOf('0199'); if (hit > 0) console.log('      digits 0199 seen inside:', all.slice(hit - 14, hit + 14));
  for (const s of ['CANARY', 'for tacos', 'lemme check', 'secret.person', 'Mission', 'grandpa', 'hospital', '555 0199']) assert.ok(!all.includes(s), 'leaked ' + s + ' in ' + all.slice(all.indexOf(s) - 40, all.indexOf(s) + 40));
  // Single words may leave for the word clouds, one at a time and only from the app's own list.
  const C = rep.report.cloud, listed = new Set(vm.runInContext('[...PD_MOOD.words(), ...PD_LEX.extra, ...PD_LEX.slang.map(s => s.term)]', w.g));
  if (mode === 'numbers') assert.equal(C.words.length, 0);
  else { assert.ok(C.words.some(x => x.w === 'tacos')); assert.ok(C.all.length > 5 && C.each.every(l => l.length)); for (const x of C.words) { assert.ok(listed.has(x.w), x.w); assert.ok(x.n >= 3); assert.equal(x.by.reduce((a, b) => a + b), x.n); } }
  if (mode === 'numbers') { assert.equal(rep.report.people[0].plans, 0); assert.ok(rep.report.awards.find(a => a.id === 'maybe').locked); }
});
await ok('numbers: the word columns are never requested', async () => {
  const w = boot(); vm.runInContext(`self.COLS = []; { const s = PD_SQLITE.Database.prototype.scan; PD_SQLITE.Database.prototype.scan = function (t, c, ...r) { if (t === 'message') COLS.push(c.join()); return s.call(this, t, c, ...r); }; }`, w.g);
  const [r] = await open(w, 'numbers'); assert.equal(w.g.COLS.length, 0, 'listing chats must not open messages');
  await w.call({ type: 'pick', room: r.rooms[0].id }); assert.equal(w.g.COLS.length, 1); assert.ok(!/\btext\b|attributedBody/.test(w.g.COLS[0]));
});
await ok('receipts: quotes appear, private details do not', async () => {
  const w = boot(); const [r] = await open(w, 'receipts'); await w.call({ type: 'pick', room: r.rooms.find(x => x.title === 'Canary Club').id }); await w.call(REPORT);
  const all = JSON.stringify(w.sent); assert.ok(all.includes('CANARY')); for (const s of ['555 0199', 'secret.person', '1200 Mission', 'grandpa']) assert.ok(!all.includes(s), 'leaked ' + s);
});
await ok('the exit gate stops unknown text', async () => {
  const w = boot(); await w.call({ type: 'demo', mode: 'gist' });
  vm.runInContext(`PD_ANALYZE.report = () => ({ sneaky: 'meet me at the usual place' })`, w.g); await w.call({ type: 'pick', room: 0 });
  assert.deepEqual((await w.call(REPORT))[0], { type: 'error', code: 'gate' });
  // A listed word is only let through where the clouds expect it, and an unlisted one never is.
  for (const [r, ok] of [[{ w: 'tacos' }, true], [{ note: 'tacos' }, false], [{ w: 'zzyzxq' }, false], [{ w: 'tacos tonight' }, false]]) {
    vm.runInContext(`PD_ANALYZE.report = () => (${JSON.stringify(r)})`, w.g); assert.equal((await w.call(REPORT))[0].type, ok ? 'report' : 'error', JSON.stringify(r)); }
});
await ok('network functions are gone inside the worker', () => { const w = boot(); for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket']) assert.equal(vm.runInContext('typeof ' + k, w.g), 'undefined'); });
await ok('garbage and damaged files fail politely', async () => {
  const w = boot(); assert.equal((await w.call({ type: 'open', mode: 'gist', db: w.fileOf(join(dir, 'notes.txt')) }))[0].code, 'not-sqlite');
  const { writeFileSync } = await import('node:fs'); const good = readFileSync(join(dir, 'chat.db')); let s = 99; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let k = 0; k < 60; k++) { const b = Buffer.from(good); for (let j = 0; j < 400; j++) b[100 + Math.floor(rnd() * (b.length - 100))] = Math.floor(rnd() * 256);
    writeFileSync(join(dir, 'bad.db'), k % 3 ? b : b.subarray(0, Math.floor(b.length * rnd()))); const v = boot(); const t0 = Date.now(); const out = await v.call({ type: 'open', mode: 'gist', db: v.fileOf(join(dir, 'bad.db')) });
    if (out[0]?.type === 'rooms' && out[0].rooms[0]) await v.call({ type: 'pick', room: out[0].rooms[0].id }); assert.ok(Date.now() - t0 < 4000, 'hung'); assert.ok(out.length); }
});
await ok('litty reaches the word clouds, stretched or not', () => {
  const w = boot();
  for (const t of ['that was litty', 'LITTYYY tonight', 'litty af']) { w.g.Q = t; assert.ok(vm.runInContext('[...PD_LEX.cloudIds(PD_LEX.read(Q), Q)].map(PD_LEX.cloudWord)', w.g).includes('litty'), t); }
});
await ok('extra words reach the word clouds and change nothing else', () => {
  const w = boot(), run = (q, js) => { w.g.Q = q; return vm.runInContext(js, w.g); }, words = q => [...run(q, '[...(PD_LEX.cloudIds(PD_LEX.read(Q), Q) || [])].map(PD_LEX.cloudWord)')];
  const extra = [...run('', 'PD_LEX.extra')]; assert.equal(new Set(extra).size, extra.length, 'listed twice');
  for (const x of extra) { assert.ok(/^[a-z]{2,}$/.test(x), x); assert.deepEqual(words(x), [x]); assert.equal(run(x, 'PD_LEX.read(Q).slang.length'), 0, x + ' is already slang'); if (x.length > 2) assert.equal(run(x, 'PD_MOOD.id(Q)'), undefined, x + ' is already known'); }
  assert.deepEqual(words('BANGERRRR'), ['banger']); assert.deepEqual(words('batch'), ['batch']); assert.deepEqual(words('ur so sped'), ['sped']); assert.deepEqual(words('oh dick'), ['dick']); assert.deepEqual(words('zzyzxq'), []);
  assert.deepEqual(words('that banger got them to the hospital'), []);
});
await ok('reads plan talk, slang and mood across generations', () => {
  const w = boot(); const rd = s => { w.g.Q = s; return vm.runInContext('(() => { const r = PD_LEX.read(Q), F = PD_LEX.F; return JSON.stringify({ m: r.mood, plan: !!(r.flags & F.PLAN), maybe: !!(r.flags & F.MAYBE), cancel: !!(r.flags & F.CANCEL), down: !!(r.flags & F.DOWN), formal: !!(r.flags & F.FORMAL), slang: r.slang.map(i => PD_LEX.slang[i].term) }) })()', w.g); };
  const is = (s, o) => { const r = JSON.parse(rd(s)); for (const k in o) assert.equal(typeof o[k] === 'function' ? o[k](r[k]) : r[k], typeof o[k] === 'function' ? true : o[k], `${s} -> ${k} ${JSON.stringify(r)}`); };
  const up = m => m > 0.15, dn = m => m < -0.15;
  is("who's down for ramen tonight", { plan: true, down: false }); is('wyd', { plan: true }); is("What's the move tonight?", { plan: true }); is('Would anyone like to come for supper on Sunday?', { plan: true });
  is("I'm sooo down", { down: true, plan: false }); is('bet', { down: true, m: up }); is('We will be there. Love, Mom', { down: true, formal: true }); is("let's go get tacos", { plan: true });
  is('Perhaps. Let me look at the calendar.', { maybe: true, formal: true }); is('i might be able to swing by', { maybe: true });
  is("smth came up can't make it", { cancel: true, plan: false }); is('Under the weather today. Rain check.', { cancel: true });
  is("i'm dead 💀💀", { m: up }); is('this is so sick', { m: up }); is('not bad at all', { m: up }); is('not good', { m: dn }); is('ngl that was mid', { m: dn }); is('K.', { m: dn }); is('Darn. What a bummer.', { m: dn }); is('grandma is in the hospital, so sad', { m: m => m === 0 });
  is('she ate that', { slang: s => s.length > 0 }); is('we ate dinner at the pier', { slang: s => s.length === 0 }); is('just got home', { m: m => m === 0, plan: false }); is('i was down bad last week', { down: false, plan: false });
  is('are you at the store', { plan: false }); is('did you eat today?', { plan: false }); is('that is just swell', { m: up });
});
await ok('the mood model holds up on hand-labelled chat texts', () => {
  const w = boot(), rows = ['mood.tsv', 'mood2.tsv'].flatMap(f => readFileSync(join(root, 'test', f), 'utf8').trim().split('\n').slice(1)).map(l => l.split('|')); let mood = 0, gripe = 0;
  for (const [m, g, ...t] of rows) { w.g.Q = t.join('|'); const [a, b] = JSON.parse(vm.runInContext('(() => { const r = PD_LEX.read(Q); return JSON.stringify([Math.sign(r.mood), r.flags & PD_LEX.F.GRIPE ? 1 : 0]) })()', w.g)); mood += a === '-0+'.indexOf(m) - 1; gripe += b === +g; }
  console.log(`      mood right on ${mood} of ${rows.length}, complaints right on ${gripe} of ${rows.length}`); assert.ok(mood / rows.length > 0.8); assert.ok(gripe / rows.length > 0.8);
});
await ok('sample chats give believable, varied awards', async () => {
  const w = boot(); const t0 = Date.now(); const [r] = await w.call({ type: 'demo', mode: 'receipts' }); console.log('      sample built in', Date.now() - t0, 'ms');
  for (const room of r.rooms.filter(x => !x.tooBig)) { await w.call({ type: 'pick', room: room.id }); const rep = (await w.call(REPORT))[0].report;
    console.log('     ', (room.title || room.people[0].name).padEnd(20), rep.total, 'plans', rep.planCount, '|', rep.awards.map(a => a.id + ':' + (a.rows ? rep.people[a.rows[0].who].name : '-')).join(' ')); }
});
await ok('the lurker award goes to the quietest person who texted, and other awards still skip them', () => {
  const w = boot(), run = sizes => { w.g.Q = JSON.stringify(sizes); return JSON.parse(vm.runInContext(`(() => { const sizes = JSON.parse(Q), c = PD_ANALYZE.collector('numbers'), t0 = Date.UTC(2026, 0, 5); let k = 0;
    sizes.forEach((n, who) => { for (let i = 0; i < n; i++) c.add({ t: t0 + k++ * 6e4, who }); });
    return JSON.stringify(PD_ANALYZE.report(c.done(sizes.map((_, i) => 'P' + i)), t0, t0 + 1e10).awards); })()`, w.g)); };
  const got = run([3000, 2500, 455, 30, 0]), rows = id => got.find(a => a.id === id).rows;
  assert.deepEqual(rows('lurk').map(r => [r.who, r.n]), [[3, 30], [2, 455], [1, 2500], [0, 3000]]);   // someone with no texts is left out
  assert.deepEqual(rows('yap').map(r => r.who), [0, 1, 2]);
  assert.equal(run([3000, 2500, 455, 1]).find(a => a.id === 'lurk').rows[0].who, 3);
});
console.log(pass + ' passed');
