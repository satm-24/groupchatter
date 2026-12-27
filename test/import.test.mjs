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
  p.setDefaultTimeout(15000); await p.goto(at(build)); const f = inside(p); await f.click('text=Use my own chat'); return { p, f, log };
}
async function mode(m, build) {
  const { p, f, log } = await fresh(build), T = `[${build} ${m}] `;
  await f.click(`label.mode:has([value=${m}])`);
  await f.setInputFiles('#file', ['chat.db', 'chat.db-wal', 'contacts.vcf'].map(x => join(fx, x)));
  await f.click('text=Find my chats'); await f.waitForSelector('#chats');
  const list = await f.locator('#chats').innerText();
  check(list.includes('Canary Club') && !/CANARY\d/.test(list), T + 'chat list shows titles and no texts');
  check(await f.locator('#chats button', { hasText: 'Huge Group' }).isDisabled(), T + 'a group of more than 250 is switched off');
  await f.locator('#chats button', { hasText: 'Canary Club' }).click(); await f.waitForSelector('#title', { timeout: 20000 }); await p.waitForTimeout(500);
  await f.click('text=Just show me who won');
  // Everything on the page, attributes included, with every award opened in turn.
  let all = ''; for (const w of await f.locator('.wall button').all()) { await w.click(); all += await f.evaluate(() => document.documentElement.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); }
  const text = await f.locator('#book').innerText();
  check(all.includes('Bea &lt;img src=x onerror=alert(1)&gt;') && !log.alerts && !(await f.locator('img').count()), T + 'a booby-trapped contact name is shown as plain text');
  const priv = ['555 0199', '5550199', 'secret.person', 'Mission Street', 'grandpa', 'CANARYLONG'].filter(x => all.includes(x)); check(!priv.length, T + 'no phone number, email, address or heavy topic on the page ' + priv);
  if (m === 'receipts') check(/<blockquote/.test(all), T + 'quotes appear'); else check(!/CANARY\d|for tacos|like to come for supper\?|just got home/.test(all) && !/<blockquote/.test(all), T + 'not one text appears anywhere');
  if (m === 'numbers') check(/words were never opened/.test(text), T + 'mood and slang are locked');
  if (m !== 'numbers') {
    let match = true, red = 0; const chips = f.locator('#vocab .chips button');
    for (let k = 0; k < await chips.count(); k++) { await chips.nth(k).click(); if (!(await f.locator('.cloud').count())) continue; const n = await f.locator('.cloud .one').count(); red += n; if (/Red words/.test(await f.locator('.said').innerText()) !== n > 0) match = false; }
    check(match, T + `the word cloud only mentions red words when some are red (${red} here)`);
  }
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
  const { p, f, log } = await fresh(build); await f.setInputFiles('#file', join(fx, 'notes.txt')); await f.waitForSelector('[role=alert]');
  check(/isn't a Messages file/.test(await f.locator('[role=alert]').innerText()) && !log.errors.length, `[${build}] a wrong file gets a plain explanation`); await p.close();
}
// No contacts at first: numbers, then names once the file is added from inside the guide, then one typed by hand.
async function names(build) {
  const { p, f, log } = await fresh(build), T = `[${build} names] `, one = x => join(fx, x);
  await f.setInputFiles('#file', ['chat.db', 'chat.db-wal'].map(one)); await f.waitForSelector('text=Find my chats'); const drop = await f.locator('#drop').innerText();
  await f.click('text=Find my chats'); await f.waitForSelector('#chats'); const list = await f.locator('#chats').innerText();
  check(/show up as numbers/.test(drop) && /Number ending/.test(list) && /doesn't save names/.test(list), T + 'numbers are explained before and after opening');
  await f.locator('#chats button', { hasText: 'Canary Club' }).click(); await f.waitForSelector('#title', { timeout: 20000 });
  const strip = f.locator('#numbers'); check(/4 people here are still numbers/.test(await strip.innerText()), T + 'the guide says who is still a number');
  await strip.locator('button').click(); await f.setInputFiles('#namesfile', one('notes.txt')); await f.waitForSelector('dialog [role=alert]:visible');
  check(/couldn't find any/.test(await f.locator('dialog [role=alert]').innerText()), T + 'a file with no contacts says so and changes nothing');
  await f.setInputFiles('#namesfile', one('contacts.vcf')); await f.waitForFunction(() => /1 person here is still a number/.test(document.getElementById('numbers')?.innerText || ''));
  const flock = await f.locator('#flock').innerText(); check(/Priya N/.test(flock) && /Theo/.test(flock) && !(await f.locator('dialog').count()), T + 'adding contacts names everyone in them, in the same chat');
  await f.locator('#flock button', { hasText: 'Number ending 0102' }).click(); await f.fill('.rename input', 'Dee'); await f.click('text=Save name'); await f.click('dialog .close');
  check(/Dee/.test(await f.locator('#flock').innerText()) && !(await strip.innerText()), T + 'a name can be typed by hand');
  // Changing the privacy setting starts a new reader. The names have to survive that.
  await f.click('.lockpill'); await f.click('dialog label.mode:has([value=numbers])'); await f.click('text=Use this setting'); await f.waitForSelector('#title', { timeout: 20000 }); await p.waitForTimeout(400);
  check(/Priya N/.test(await f.locator('#flock').innerText()) && !log.errors.length && !log.asked.length, T + 'names stay after changing the privacy setting, no errors ' + log.errors.concat(log.asked)); await p.close();
}
// In the fake file everyone says the same lines, so nothing there is red. The sample chat has people with habits.
async function red(build) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.goto(at(build)); const f = inside(p); await f.click('text=See the sample chat'); await f.waitForSelector('#title', { timeout: 20000 });
  const chips = f.locator('#vocab .chips button'); let good = 0; const all = await chips.count();
  for (let k = 0; k < all; k++) { await chips.nth(k).click(); if (await f.locator('.cloud .one').count() && /Red words are ones/.test(await f.locator('.said').innerText())) good++; }
  check(all > 2 && good === all, `[${build} sample] every word cloud has red words and says what they mean`); await p.close();
}
// A slip shouldn't cost you the guide: a file dropped in the wrong place, the back button, or a long read you want to stop.
async function slips(build) {
  const { p, f, log } = await fresh(build), T = `[${build} slips] `, asked = []; p.removeAllListeners('dialog'); p.on('dialog', d => { asked.push(d.type()); d.accept(); });
  const drop = async (sel, name, body) => { const dt = await f.evaluateHandle(([n, t]) => { const d = new DataTransfer(); d.items.add(new File([t], n)); return d; }, [name, body]); await f.dispatchEvent(sel, 'drop', { dataTransfer: dt }); };
  await drop('h1', 'photo.jpg', 'not a database'); await f.waitForSelector('[role=alert]'); check(/isn't a Messages file/.test(await f.locator('[role=alert]').innerText()), T + 'a file dropped beside the box is still looked at');
  await f.setInputFiles('#file', ['chat.db', 'chat.db-wal'].map(x => join(fx, x))); await f.click('text=Find my chats'); await f.locator('#chats button', { hasText: 'Canary Club' }).click(); await f.waitForSelector('#title');
  await drop('#title', 'photo.jpg', 'x'); await p.waitForTimeout(200); check(await f.locator('#title').count() === 1 && p.url().startsWith(at(build)), T + 'dropping a file on an open guide does nothing');
  await p.reload(); check(asked.join() === 'beforeunload', T + 'reloading with a guide open asks first ' + asked);
  await p.reload(); check(asked.length === 1 && !log.errors.length, T + 'and doesn\'t ask when nothing is open ' + log.errors); await p.close();
}
for (const build of ['groupchatter.html', 'online.html']) await Promise.all(['numbers', 'gist', 'receipts'].map(m => mode(m, build)).concat(wrongFile(build), names(build), red(build), slips(build)));
await b.close(); console.log(bad ? `${bad} FAILED` : 'All clear'); process.exit(bad ? 1 : 0);
