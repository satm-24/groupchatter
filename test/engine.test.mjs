import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtempSync, openSync, readSync, fstatSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['sqlite', 'messages', 'lexicon', 'analyze', 'demo', 'worker'];
const code = FILES.map(f => readFileSync(join(root, 'src/engine', f + '.js'), 'utf8')).join('\n');

// Runs the real worker code in a bare sandbox and records everything it sends out.
function boot() {
  const sent = [];
  const fileOf = p => { const fd = openSync(p, 'r'); const size = fstatSync(fd).size; return { size, slice: (a, b) => ({ a, b, fd }), fd }; };
  const g = { TextDecoder, console, postMessage: m => sent.push(JSON.parse(JSON.stringify(m))),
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
await ok('phone numbers are masked, 16+ people is refused', async () => {
  const w = boot(); const [r] = await open(w, 'gist'); assert.ok(!JSON.stringify(r).includes('4155550102')); assert.ok(JSON.stringify(r).includes('Number ending 0102'));
  const big = r.rooms.find(x => x.title === 'Huge Group'); assert.equal(big.size, 21); assert.ok(big.tooBig);
  assert.equal((await w.call({ type: 'pick', room: big.id }))[0].code, 'too-big');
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
  assert.equal(look([['555-0101', 'Ann'], ['5550101', 'Bob']], '+14155550101'), null);
  assert.equal(look([['+1 212 555 0101', 'Ann']], '+14155550101'), null); assert.equal(look([['0101', 'Ann'], ['911', 'Bob']], '+14155550101'), null);
});
const REPORT = { type: 'report', seq: 1, from: 0, to: Date.now() + 1e9 };
for (const mode of ['numbers', 'gist']) await ok(`${mode}: no message text ever leaves the worker`, async () => {
  const w = boot(); const [r] = await open(w, mode); const club = r.rooms.find(x => x.title === 'Canary Club');
  await w.call({ type: 'pick', room: club.id }); const rep = (await w.call(REPORT))[0]; await w.call({ type: 'overlap' });
  assert.equal(rep.type, 'report'); assert.ok(rep.report.total > 2500);
  const all = JSON.stringify(w.sent); const hit = all.indexOf('0199'); if (hit > 0) console.log('      digits 0199 seen inside:', all.slice(hit - 14, hit + 14));
  // Single words from our own list may show ("tacos"), but only as that exact word, never with what was around it.
  const L = JSON.parse(vm.runInContext('JSON.stringify([...PD_LEX.slang.flatMap(s => [s.term, s.meaning]), ...PD_LEX.said.map(s => s.term)])', w.g));
  for (const v of rep.report.vocab) { assert.ok(!('text' in v) && !v.quotes.length && L.includes(v.term)); }
  if (mode === 'gist') assert.ok(rep.report.vocab.some(v => v.term === 'tacos')); else assert.equal(rep.report.vocab.length, 0);
  for (const s of ['CANARY', 'for tacos', 'for supper', 'secret.person', 'Mission', 'grandpa', '555 0199']) assert.ok(!all.includes(s), 'leaked ' + s + ' in ' + all.slice(all.indexOf(s) - 40, all.indexOf(s) + 40));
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
await ok('receipts: finds the chat\'s own phrases, whole, and gist never has them', async () => {
  for (const mode of ['receipts', 'gist']) {
    const w = boot(); await w.call({ type: 'demo', mode }); await w.call({ type: 'pick', room: 0 }); const { vocab } = (await w.call(REPORT))[0].report, own = vocab.filter(v => v.own);
    if (mode === 'gist') { assert.equal(own.length, 0); continue; }
    const text = own.map(v => v.text); assert.ok(text.some(t => t.includes('lasagna')), text.join(', ')); assert.ok(own.every(v => v.n >= 3 && v.by.reduce((a, b) => a + b) === v.n));
  }
});
await ok('a private detail said over and over is not turned into a phrase', () => {
  const w = boot(); w.g.N = 40; vm.runInContext(`{ const c = PD_ANALYZE.collector('receipts'); for (let i = 0; i < N; i++) c.add({ t: 1.7e12 + i * 864e5, who: i % 2, guid: 'g' + i, tap: 0, media: false,
    text: ['my password is hunter two', 'mail bob.secret@example.com please', 'come to 1200 Mission Street', 'the biopsy results again', 'the green couch forever'][i % 5] });
    self.OUT = JSON.stringify(PD_ANALYZE.report(c.done(['You', 'Al']), 0, 2e12)); }`, w.g);
  assert.ok(w.g.OUT.includes('green couch')); for (const s of ['hunter', 'secret', 'example', 'mission', 'Mission', 'biopsy']) assert.ok(!w.g.OUT.includes(s), 'leaked ' + s);
});
await ok('notices the small habits', () => {
  const w = boot(); const H = 36e5, say = [[0, 0, "who's down for ramen tonight"], [1, 60e3, 'bet'], [0, 2 * 60e3, "actually i can't make it"], [1, 3 * 60e3, '?'], [1, 4 * 60e3, 'lmaooo'], [0, 5 * 60e3, '*their'], [0, 6 * 60e3, 'is anyone coming?'], [1, 9 * H, 'sorry my bad, i fell asleep']];
  w.g.SAY = JSON.stringify(say); vm.runInContext(`{ const c = PD_ANALYZE.collector('gist'); JSON.parse(SAY).forEach(([who, t, text], i) => c.add({ t: 1.7e12 + t, who, text, guid: 'g' + i, tap: 0, media: false })); self.OUT = JSON.stringify(PD_ANALYZE.report(c.done(['You', 'Al']), 0, 2e12)); }`, w.g);
  const [you, al] = JSON.parse(w.g.OUT).people; assert.deepEqual([you.plans, you.planYes, you.ownCancel, you.fixes, you.hung], [1, 1, 1, 1, 1]); assert.deepEqual([al.nudges, al.ownLaugh, al.sorry, al.topics[1], al.longest.n, al.run.n], [1, 1, 1, 1, 6, 2]);
});
await ok('the exit gate stops unknown text', async () => {
  const w = boot(); await w.call({ type: 'demo', mode: 'gist' });
  vm.runInContext(`PD_ANALYZE.report = () => ({ sneaky: 'meet me at the usual place' })`, w.g); await w.call({ type: 'pick', room: 0 });
  assert.deepEqual((await w.call(REPORT))[0], { type: 'error', code: 'gate' });
});
await ok('network functions are gone inside the worker', () => { const w = boot(); for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket']) assert.equal(vm.runInContext('typeof ' + k, w.g), 'undefined'); });
await ok('garbage and damaged files fail politely', async () => {
  const w = boot(); assert.equal((await w.call({ type: 'open', mode: 'gist', db: w.fileOf(join(dir, 'notes.txt')) }))[0].code, 'not-sqlite');
  const { writeFileSync } = await import('node:fs'); const good = readFileSync(join(dir, 'chat.db')); let s = 99; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let k = 0; k < 60; k++) { const b = Buffer.from(good); for (let j = 0; j < 400; j++) b[100 + Math.floor(rnd() * (b.length - 100))] = Math.floor(rnd() * 256);
    writeFileSync(join(dir, 'bad.db'), k % 3 ? b : b.subarray(0, Math.floor(b.length * rnd()))); const v = boot(); const t0 = Date.now(); const out = await v.call({ type: 'open', mode: 'gist', db: v.fileOf(join(dir, 'bad.db')) });
    if (out[0]?.type === 'rooms' && out[0].rooms[0]) await v.call({ type: 'pick', room: out[0].rooms[0].id }); assert.ok(Date.now() - t0 < 4000, 'hung'); assert.ok(out.length); }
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
await ok('sample chats give believable, varied awards', async () => {
  const w = boot(); const t0 = Date.now(); const [r] = await w.call({ type: 'demo', mode: 'receipts' }); console.log('      sample built in', Date.now() - t0, 'ms');
  for (const room of r.rooms.filter(x => !x.tooBig)) { await w.call({ type: 'pick', room: room.id }); const rep = (await w.call(REPORT))[0].report;
    console.log('     ', (room.title || room.people[0].name).padEnd(20), rep.total, 'plans', rep.planCount, '|', rep.awards.map(a => a.id + ':' + (a.rows ? rep.people[a.rows[0].who].name : '-')).join(' ')); }
});
console.log(pass + ' passed');
