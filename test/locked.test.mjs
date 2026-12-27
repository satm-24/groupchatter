// Makes a locked guide from the fake Messages file, looks for anything private in it, then opens it the way a friend would on a phone.
//   python3 test/make_fixture.py /tmp/gc-fixture && node build.mjs && node test/locked.test.mjs /tmp/gc-fixture
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { webcrypto as wc } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), fx = process.argv[2], tmp = mkdtempSync(join(tmpdir(), 'gc-lock-')), page0 = 'file://' + join(root, 'dist/groupchatter.html');
let bad = 0; const check = (ok, t) => { console.log(ok ? '  ok ' : '  FAIL', t); if (!ok) bad++; };
const b = await chromium.launch(), un = t => Buffer.from(t, 'base64');
async function visit(url, opts) {
  const c = await b.newContext(opts), p = await c.newPage(), log = []; p.setDefaultTimeout(15000); p.on('pageerror', e => log.push(e.message)); p.on('request', r => { if (!/^(file|data|blob|about):/.test(r.url())) log.push(r.url()); });
  await p.goto(url); await p.waitForTimeout(200); return { p, f: p.frames()[1], log };
}
// Opened with separate code, straight from the description in SECURITY.md, so the test doesn't just trust the app.
async function unlock(box, pass) {
  const k = await wc.subtle.importKey('raw', Buffer.from(pass.replaceAll('-', '')), 'PBKDF2', false, ['deriveKey']);
  const key = await wc.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: un(box.salt), iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return Buffer.from(await wc.subtle.decrypt({ name: 'AES-GCM', iv: un(box.iv) }, key, un(box.data))).toString();
}
async function relock(guide, pass) {
  const salt = wc.getRandomValues(new Uint8Array(16)), iv = wc.getRandomValues(new Uint8Array(12)), b64 = u => Buffer.from(u).toString('base64');
  const k = await wc.subtle.importKey('raw', Buffer.from(pass.replaceAll('-', '')), 'PBKDF2', false, ['deriveKey']);
  const key = await wc.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  return { 'field-guide': 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(await wc.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from(JSON.stringify(guide))))) };
}
async function make(mode, file, names) {
  const { p, f, log } = await visit(page0, { viewport: { width: 1280, height: 860 }, acceptDownloads: true }), T = `[${mode}] `;
  await f.click('text=Use my own chat'); await f.click(`label.mode:has([value=${mode}])`);
  await f.setInputFiles('#file', ['chat.db', 'chat.db-wal', ...(names ? ['contacts.vcf'] : [])].map(x => join(fx, x))); await f.click('text=Find my chats'); await f.waitForSelector('#chats');
  await f.locator('#chats button', { hasText: 'Canary Club' }).click(); await f.waitForSelector('#title', { timeout: 20000 });
  await f.click('text=Let friends open it'); await f.click('dialog >> text="Lock it"'); check(/Add your name/.test(await f.locator('dialog [role=alert]').innerText()), T + 'asks for the owner\'s name');
  if (!names) check(/have no name yet/.test(await f.locator('dialog').innerText()), T + 'warns about people with no name');
  await f.fill('#myname', 'Sam'); await f.press('#myname', 'Enter'); await f.waitForSelector('#pass', { timeout: 20000 }); const pass = await f.locator('#pass').innerText();
  const [d] = await Promise.all([p.waitForEvent('download'), f.click('text=Save the locked file')]); await d.saveAs(file); await f.click('dialog .close');
  const text = readFileSync(file, 'utf8'), box = JSON.parse(text), inside = await unlock(box, pass), g = JSON.parse(inside);
  check(/^([2-9a-hjkmnp-z]{4}-){3}[2-9a-hjkmnp-z]{4}$/.test(pass) && !text.includes(pass), T + 'a random 16-character password that isn\'t in the file');
  // Only longer words: three letters turn up by chance in this much random text.
  check(!/Priya|Canary/.test(text) && un(box.data).length % 32768 === 16, T + 'the file is unreadable, and its size is rounded up');
  const leaks = [/CANARY\d/, /CANARYLONG/, /for tacos/, /lemme check/, /for supper/, /grandpa/, /555.?0\d\d/, /@/, /Number ending/, /010\d"/, /Mission Street/, /Huge Group/, /"text"/, /"key"/].filter(r => r.test(inside.replace(/\d\.\d+/g, '')));   // decimals can look like phone numbers
  check(!leaks.length, T + 'unlocked, it holds no texts, quotes, numbers, emails or other chats ' + leaks);
  check(g.mode === (mode === 'numbers' ? 'numbers' : 'gist') && g.names[0] === 'Sam' && Object.keys(g).sort().join() === 'birds,first,last,made,mode,names,reports,title,v', T + 'only the listed parts are in it');
  const clouds = Object.values(g.reports).map(r => r.cloud); check(clouds.every(c => mode === 'numbers' ? !c.words.length : c.words.length > 5 && c.words.every(v => Object.keys(v).join() === 'w,n,by' && v.w.length < 25)), T + (mode === 'numbers' ? 'no words in it' : 'the word clouds hold single words and counts, nothing else'));
  check(names ? /Priya N/.test(inside) : /Unnamed A/.test(inside) && !/Priya/.test(inside), T + 'names are the ones shown on screen');
  const shown = { cards: await f.locator('#cards table').innerText(), facts: await f.locator('#flock .facts').innerText() };
  check(!log.length, T + 'no errors, no outside requests ' + log); await p.context().close(); return { pass, box, shown };
}
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const bare = f => f.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('script, .note[role=status]').forEach(n => n.remove()); c.querySelectorAll('h1').forEach(n => n.removeAttribute('tabindex')); c.querySelectorAll('.land').forEach(n => n.removeAttribute('class')); return c.innerHTML.replace(/>\s+/g, '>').trim(); });
async function friend(site, one, other) {
  const { p, f, log } = await visit(site, phone), T = '[friend] ', fresh = await bare(f);
  await f.click("text=Open a friend's guide"); await f.fill('#password', 'abcd-abcd-abcd-abcd'); await f.click('dialog >> text="Open it"'); await f.waitForSelector('dialog [role=alert]:visible', { timeout: 20000 });
  check(/doesn't open it/.test(await f.locator('dialog [role=alert]').innerText()) && !(await f.locator('#book').count()), T + 'a wrong password opens nothing');
  // Capitals and spaces are what phones do to pasted text.
  await f.fill('#password', ' ' + one.pass.toUpperCase().replaceAll('-', ' ') + ' '); await f.press('#password', 'Enter'); await f.waitForSelector('#title', { timeout: 20000 }); await p.waitForTimeout(400);
  const book = await f.locator('#app').innerText(), cards = await f.locator('#cards table').innerText(), n = t => t.replace(/\bYou\b|\bSam\b/g, 'ME').replace(/Number ending \d+/g, 'Unnamed A').replace(/\s+/g, ' ');
  check(n(cards) === n(one.shown.cards) && n(await f.locator('#flock .facts').innerText()) === n(one.shown.facts), T + 'every number matches the owner\'s screen');
  check(/Made by Sam on/.test(book) && !/Shared chats|Custom|Let friends open it/.test(book), T + 'says who made it, and leaves out what isn\'t in it');
  check(!/\bYou (have|send|mostly)\b/.test(book) && !(await f.locator('#flock .tile b', { hasText: /^You$/ }).count()), T + 'the owner shows up by name, not as "You"');
  for (const r of ['30 days', '6 months', 'All', '1 year']) await f.click(`.seg >> text="${r}"`);
  await f.click('text=Just show me who won'); await f.locator('#flock .tile').first().click(); check(!(await f.locator('.rename').count()), T + 'dates, awards and birds all work'); await f.click('dialog .close');
  await f.locator('#vocab .chips button', { hasText: 'Sam' }).click(); check(await f.locator('#vocab .chips [aria-pressed=true]', { hasText: 'Sam' }).count() === 1 && /tacos/.test(await f.locator('#vocab').innerText()), T + 'the word clouds work, for the whole chat and each person');
  await f.selectOption('[data-k=names]', 'hidden'); await p.waitForTimeout(150); check(!/Priya|Theo|Sam/.test(await f.locator('#book').innerText()), T + 'Names hidden hides the owner too');
  check(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth), T + 'fits a phone screen');
  await f.click('.lockpill'); await p.waitForTimeout(200); check(/Locked again/.test(await f.locator('.note[role=status]').innerText()) && await bare(f) === fresh, T + 'locking it leaves the page like a brand new one');
  await f.click("text=Open a friend's guide"); await f.fill('#password', other.pass); await f.press('#password', 'Enter'); await f.waitForSelector('#title', { timeout: 20000 }); await p.waitForTimeout(300);
  const two = await f.locator('#book').innerText(); check(/Unnamed A/.test(two) && /made this from just the numbers/.test(two), T + 'with two guides on the site, the password picks the right one');
  check(!log.length, T + 'no errors, no outside requests ' + log); await p.context().close();
}
async function byFile(file, one) {
  const { p, f, log } = await visit(page0, phone), T = '[sent file] ', hurt = JSON.parse(readFileSync(file)); const raw = un(hurt.data); raw[100] ^= 1; hurt.data = raw.toString('base64'); writeFileSync(join(tmp, 'hurt.json'), JSON.stringify(hurt));
  const open = async () => { await f.fill('#password', one.pass); await f.press('#password', 'Enter'); };
  await f.click("text=Open a friend's guide"); await f.setInputFiles('#lockedfile', join(fx, 'notes.txt')); await f.waitForSelector('dialog [role=alert]:visible'); check(/isn't a locked guide/.test(await f.locator('dialog [role=alert]').innerText()), T + 'a wrong file gets a plain explanation');
  await f.setInputFiles('#lockedfile', join(tmp, 'hurt.json')); await f.waitForSelector('dialog [role=alert]', { state: 'hidden' }); await open(); await f.waitForSelector('dialog [role=alert]:visible', { timeout: 20000 }); check(!(await f.locator('#book').count()), T + 'a file changed by one bit won\'t open, even with the right password');
  await f.setInputFiles('#lockedfile', file); await f.waitForSelector('dialog [role=alert]', { state: 'hidden' }); await open(); await f.waitForSelector('#title', { timeout: 20000 }); check(!log.length, T + 'opens with no website involved ' + log);
  // Guides made before the word clouds existed have a slang list where the clouds go. They still have to open.
  const g = JSON.parse(await unlock(one.box, one.pass)), n = g.names.length; for (const r of Object.values(g.reports)) { delete r.cloud; r.vocab = ['lowkey', 'bet', 'mid', 'cap', 'slay'].map((term, k) => ({ term, gen: 'z', meaning: 'x', n: n * (9 - k), by: Array(n).fill(9 - k) })); }
  writeFileSync(join(tmp, 'older.json'), JSON.stringify(await relock(g, one.pass))); await f.click('text=Field guide'); await f.click("text=Open a friend's guide"); await f.setInputFiles('#lockedfile', join(tmp, 'older.json')); await open(); await f.waitForSelector('#title', { timeout: 20000 });
  check(/lowkey/.test(await f.locator('#vocab').innerText()) && !log.length, T + 'a guide made before the word clouds still opens ' + log);
  // Going to open your own chat must not carry anything over.
  await f.click('text=Field guide'); await f.click('text=Use my own chat'); check(!(await f.locator('#chats').count()) && !/Canary/.test(await f.locator('#app').innerText()), T + 'starting your own guide forgets the friend\'s'); await p.context().close();
}
// A guide is a file from somebody else. Even with the right password, one with the wrong shape has to be turned away, and nothing in it may run.
const twist = {
  'no names': g => { g.names = []; }, 'names that aren\'t a list': g => { g.names = 'Sam'; }, 'fewer names than people': g => { g.names.pop(); }, 'a missing range': g => { delete g.reports['30']; }, 'no reports': g => { g.reports = null; },
  'people out of order': g => { g.reports.all.people.reverse(); }, 'counts that are words': g => { g.reports.all.people[0].msgs = '<img src=x onerror=alert(1)>'; }, 'a made-up award': g => { g.reports.all.awards.push({ id: 'constructor', rows: [{ who: 0 }] }); },
  'an award for nobody': g => { g.reports.all.awards.push({ id: 'plans', rows: [{ who: 99 }] }); }, 'a word that isn\'t there': g => { g.reports.all.cloud.all = [99999]; }, 'a broken timeline': g => { g.reports.all.weeks = [{ t: 'x', by: [] }]; }, 'a title that isn\'t text': g => { g.title = { a: 1 }; },
};
async function odd(one, list) {
  const { p, f, log } = await visit(page0, phone), plain = await unlock(one.box, one.pass); let alerts = 0; p.on('dialog', d => { alerts++; d.dismiss(); });
  await f.click('text="Open a friend\'s guide"');
  for (const [name, change] of list) {
    const g = JSON.parse(plain), file = join(tmp, `odd-${name.replace(/\W/g, '')}.json`); change(g); writeFileSync(file, JSON.stringify(await relock(g, one.pass)));
    await f.setInputFiles('#lockedfile', file); await f.waitForSelector('dialog [role=alert]', { state: 'hidden' }); await f.fill('#password', one.pass); await f.press('#password', 'Enter');
    const shut = await f.waitForSelector('dialog [role=alert]:visible').then(() => true, () => false); check(shut && !(await f.locator('#book').count()) && !log.length && !alerts, `[odd guide] ${name}: turned away ` + log);
  }
  // Markup in the text parts is allowed in, because people have odd names, but it only ever shows as letters.
  const g = JSON.parse(plain); g.title = g.names[1] = '<img src=x onerror=alert(1)>'; for (const r of Object.values(g.reports)) for (const w of r.cloud.words) w.w = '<svg onload=alert(1)>'; const file = join(tmp, `odd-${list.length}-${list[0][0].length}.json`); writeFileSync(file, JSON.stringify(await relock(g, one.pass)));
  await f.setInputFiles('#lockedfile', file); await f.fill('#password', one.pass); await f.press('#password', 'Enter'); await f.waitForSelector('#title'); await p.waitForTimeout(400);
  check(/<img src=x/.test(await f.locator('#title').innerText()) && !(await f.locator('#book img, #book svg[onload]').count()) && !alerts && !log.length, '[odd guide] code hidden in names and words shows as plain letters'); await p.context().close();
}
const build = (guides, site) => { try { execFileSync('node', [join(root, 'build.mjs'), '--site', site, '--guides', guides], { stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr); } };
const G = join(tmp, 'guides'), W = join(tmp, 'wrong'); mkdirSync(G); mkdirSync(W); writeFileSync(join(G, 'README.md'), 'x');
const [one, other] = await Promise.all([make('receipts', join(G, 'a.json'), true), make('numbers', join(G, 'b.json'), false)]);
check(build(G, join(tmp, 'site')) === '', 'the site builds with two locked guides');
writeFileSync(join(W, 'contacts.vcf'), 'BEGIN:VCARD'); check(/not a locked guide/.test(build(W, join(tmp, 'no'))), 'a contacts file in the folder stops the build');
rmSync(join(W, 'contacts.vcf')); writeFileSync(join(W, 'c.json'), JSON.stringify({ ...one.box, password: one.pass })); check(/not a locked guide/.test(build(W, join(tmp, 'no'))), 'so does a locked file with something extra added');
await Promise.all([friend('file://' + join(tmp, 'site/index.html'), one, other), byFile(join(G, 'a.json'), one), odd(one, Object.entries(twist).slice(0, 6)), odd(one, Object.entries(twist).slice(6))]);
await b.close(); if (process.argv[3]) { mkdirSync(process.argv[3], { recursive: true }); writeFileSync(join(process.argv[3], 'index.html'), readFileSync(join(tmp, 'site/index.html'))); writeFileSync(join(process.argv[3], 'pass'), one.pass); }
rmSync(tmp, { recursive: true, force: true }); console.log(bad ? `${bad} FAILED` : 'All clear'); process.exit(bad ? 1 : 0);
