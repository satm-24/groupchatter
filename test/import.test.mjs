// Loads a fake Messages database into both builds, the single file and the online page, once per privacy setting,
// and checks what shows up on the page.
//   python3 test/make_fixture.py /tmp/gc-fixture && node build.mjs && node test/import.test.mjs /tmp/gc-fixture
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), fx = process.argv[2], at = build => 'file://' + join(root, 'dist', build);
// The single file runs inside a locked frame. The online page doesn't, because claude.ai puts it in one.
const inside = p => p.frames()[1] || p.mainFrame();
let bad = 0; const check = (ok, t) => { console.log(ok ? '  ok ' : '  FAIL', t); if (!ok) bad++; };
const b = await chromium.launch();
async function fresh(build) {
  const p = await b.newPage({ viewport: { width: 1280, height: 860 } }), log = { errors: [], asked: [], alerts: 0 };
  p.on('pageerror', e => log.errors.push(e.message)); p.on('dialog', d => { log.alerts++; d.dismiss(); });
  p.on('request', r => { if (!/^(file|data|blob|about):/.test(r.url())) log.asked.push(r.url()); });
  await p.goto(at(build)); const f = inside(p); await f.click('text=Use my own chat'); return { p, f, log };
}
async function mode(m, build) {
  const { p, f, log } = await fresh(build), T = `[${build} ${m}] `;
  await f.click(`label.mode:has([value=${m}])`);
  await f.setInputFiles('#file', ['chat.db', 'chat.db-wal', 'contacts.vcf'].map(x => join(fx, x)));
  await f.click('text=Find my chats'); await f.waitForSelector('#chats');
  const list = await f.locator('#chats').innerText();
  check(list.includes('Canary Club') && !/CANARY\d/.test(list), T + 'chat list shows titles and no texts');
  check(await f.locator('#chats button', { hasText: 'Huge Group' }).isDisabled(), T + 'a group of more than 15 is switched off');
  await f.locator('#chats button', { hasText: 'Canary Club' }).click(); await f.waitForSelector('#title', { timeout: 20000 }); await p.waitForTimeout(500);
  await f.click('text=Just show me who won');
  // Everything on the page, attributes included, with every award opened in turn.
  let all = ''; for (const w of await f.locator('.wall button').all()) { await w.click(); all += await f.evaluate(() => document.documentElement.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); }
  const text = await f.locator('#book').innerText();
  check(all.includes('Bea &lt;img src=x onerror=alert(1)&gt;') && !log.alerts && !(await f.locator('img').count()), T + 'a booby-trapped contact name is shown as plain text');
  const priv = ['555 0199', '5550199', 'secret.person', 'Mission Street', 'grandpa', 'CANARYLONG'].filter(x => all.includes(x)); check(!priv.length, T + 'no phone number, email, address or heavy topic on the page ' + priv);
  if (m === 'receipts') check(/<blockquote/.test(all), T + 'quotes appear'); else check(!/CANARY\d|for tacos|like to come for supper\?|just got home/.test(all) && !/<blockquote/.test(all), T + 'not one text appears anywhere');
  if (m === 'numbers') check(/words were never opened/.test(text), T + 'mood and slang are locked');
  await f.click('.cards th button >> text=Texts'); check(!log.errors.length && !log.asked.length, T + 'no errors, no outside requests ' + log.errors.concat(log.asked));
  await f.selectOption('[data-k=names]', 'hidden'); await p.waitForTimeout(200); const hid = await f.evaluate(() => document.getElementById('app').innerHTML); check(!/Priya|Theo|Bea /.test(hid), T + 'Names hidden removes every name');
  // Leave a hover bubble with a name in it open, since that must go too. Scroll there first: scrolling closes the bubble.
  await f.selectOption('[data-k=names]', 'names'); await p.waitForTimeout(200); const hour = f.locator('.bell i').nth(30); await hour.scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await hour.hover(); const bubble = await f.locator('#tip').innerText();
  await f.evaluate(() => document.querySelector('#end button.go').click()); await p.waitForTimeout(300);
  // Apart from the "erased" note, the page has to match one that was never given a file, down to the last attribute.
  const bare = fr => fr.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('script, .note[role=status]').forEach(n => n.remove());
    // Harmless differences: where the keyboard is, birds that only land once, and blank lines.
    c.querySelectorAll('h1').forEach(n => n.removeAttribute('tabindex')); c.querySelectorAll('.land').forEach(n => n.removeAttribute('class')); return c.innerHTML.replace(/>\s+/g, '>').trim(); });
  const said = await f.locator('.note[role=status]').innerText(), after = await bare(f), clean = await b.newPage({ viewport: { width: 1280, height: 860 } });
  await clean.goto(at(build)); await clean.waitForTimeout(300); const never = await bare(inside(clean)); await clean.close();
  check(bubble.length > 3 && never.length > 2000 && /Everything is erased/.test(said) && after === never && p.workers().length === 0, T + 'Erase everything leaves the page exactly like a brand new one and shuts the reader');
  await p.close();
}
async function wrongFile(build) {
  const { p, f, log } = await fresh(build); await f.setInputFiles('#file', join(fx, 'notes.txt')); await f.click('text=Find my chats'); await f.waitForSelector('[role=alert]');
  check(/isn't a Messages file/.test(await f.locator('[role=alert]').innerText()) && !log.errors.length, `[${build}] a wrong file gets a plain explanation`); await p.close();
}
for (const build of ['groupchatter.html', 'online.html']) await Promise.all(['numbers', 'gist', 'receipts'].map(m => mode(m, build)).concat(wrongFile(build)));
await b.close(); console.log(bad ? `${bad} FAILED` : 'All clear'); process.exit(bad ? 1 : 0);
