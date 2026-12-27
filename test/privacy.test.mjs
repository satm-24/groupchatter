// Checks the promises that only show in a real browser: names that are switched off stay off everywhere, copied tables can't
// run anything in a spreadsheet, and walking away erases the page. Makes its own fake database.
//   node build.mjs && node test/privacy.test.mjs
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = mkdtempSync(join(tmpdir(), 'gc-odd-')), page0 = 'file://' + join(root, 'dist/groupchatter.html');
execFileSync('python3', [join(root, 'test/make_odd.py'), dir]); process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let bad = 0; const check = (ok, t) => { console.log(ok ? '  ok ' : '  FAIL', t); if (!ok) bad++; };
const b = await chromium.launch(), wait = ms => new Promise(r => setTimeout(r, ms));
async function start(files, mode, clock) {
  const c = await b.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(), log = []; p.setDefaultTimeout(15000); p.on('pageerror', e => log.push(e.message)); p.on('dialog', d => { log.push('popup ' + d.message()); d.accept(); });
  if (clock) await p.clock.install(); await p.goto(page0); const f = p.frames()[1], tick = ms => clock ? p.clock.runFor(ms) : wait(ms);
  await f.click('text=Use my own chat'); await f.click(`label.mode:has([value=${mode}])`); await f.setInputFiles('#file', files.map(x => join(dir, x))); await tick(300); await f.click('text=Find my chats');
  for (let i = 0; i < 100 && !(await f.locator('#chats button').count()); i++) { await tick(100); await wait(50); } return { p, f, log, tick };
}
async function pick(x, name) {
  await x.f.fill('#chats input, [type=search]', name).catch(() => {}); await x.tick(200); await x.f.locator('#chats button', { hasText: name }).first().click();
  for (let i = 0; i < 100 && !(await x.f.locator('#title').count()); i++) { await x.tick(100); await wait(50); } await x.tick(500);
}
async function names(files, T) {
  const x = await start(files, 'gist'), { p, f, log } = x; await pick(x, 'Tricky'); const cloud = () => f.locator('#vocab .cloud').textContent();
  check(/taylor/.test(await cloud()) && /jordan/.test(await cloud()), T + 'with names shown, the word cloud can have names in it');
  for (const how of ['initials', 'hidden']) { await f.selectOption('[data-k=names]', how); await p.waitForTimeout(200); const all = await f.locator('#book').innerText();
    check(!/taylor|jordan/i.test(await cloud()) && /dinner/.test(await cloud()) && /summer/.test(await cloud()), `${T}${how}: first names are out of the word cloud, other words stay`);
    check(!/HYPERLINK|onerror|__proto__|Number ending|\+?1?415/.test(all), `${T}${how}: no name, number or code anywhere in the guide`); }
  await f.selectOption('[data-k=names]', 'names'); await p.waitForTimeout(200);
  check(!(await f.locator('img[src=x]').count()), T + 'a name with web code in it is only ever text');
  await f.evaluate(() => { navigator.clipboard.writeText = t => { window.got = t; return Promise.resolve(); }; }); await f.locator('button', { hasText: 'Copy for a spreadsheet' }).click(); await p.waitForTimeout(100);
  // Read it back the way a spreadsheet does: a cell in quote marks has its doubled marks undone.
  const cells = (await f.evaluate(() => window.got)).split('\n').flatMap(l => l.split('\t')).map(c => /^".*"$/s.test(c) ? c.slice(1, -1).replace(/""/g, '"') : c);
  check(cells.length > 40 && !cells.some(c => /^[\s"\p{Cf}]*[=@+-]/u.test(c) && !/^[+-]?[\d.,]+%?$/.test(c)) && cells.every(c => !/^"/.test(c)), T + 'nothing in the copied table can run as a formula');
  check(!log.length, T + 'no errors ' + log); await p.context().close();
}
// The clock is fake, so half an hour takes no time.
async function away(how) {
  const x = await start(['odd.db', 'odd.vcf'], 'receipts', true), { p, f, log, tick } = x, T = `[away, ${how}] `; await pick(x, 'Private');
  if (how !== 'on the guide') { await f.locator('button', { hasText: /another chat/i }).first().click(); await tick(500); }
  if (how === 'after changing the setting') { await f.click('label.mode:has([value=gist])'); await tick(500); }
  if (how === 'after adding a file') { await f.setInputFiles('#file', [join(dir, 'odd.vcf')]); await tick(500); }
  const note = () => f.evaluate(() => /away for 30 minutes/.test(document.body.innerText)); await tick(28 * 6e4); check(!(await note()), T + 'nothing happens before 30 minutes');
  await tick(4 * 6e4); await wait(200); check(await note() && !(await f.locator('#chats button, #book').count()) && !/Same Name|Private/.test(await f.locator('#app').innerText()), T + 'after 30 minutes it erases itself');
  check(!log.length, T + 'no errors ' + log); await p.context().close();
}
await Promise.all([names(['odd.db', 'odd.vcf'], '[names] '), names(['odd.db'], '[no contacts] '), ...['on the guide', 'back on the chat list', 'after changing the setting', 'after adding a file'].map(away)]);
await b.close(); console.log(bad ? `${bad} FAILED` : 'All clear'); process.exit(bad ? 1 : 0);
