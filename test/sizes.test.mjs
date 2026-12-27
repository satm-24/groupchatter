// Opens a chat of every size, from two people with five texts to a group of 120, on three screens, and checks each one gets a guide that suits it.
//   python3 test/make_sizes.py /tmp/gc-sizes && node build.mjs && node test/sizes.test.mjs /tmp/gc-sizes
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), fx = process.argv[2], page0 = 'file://' + join(root, 'dist/groupchatter.html');
let bad = 0; const check = (ok, t) => { if (!ok) { bad++; console.log('  FAIL', t); } else ran++; }; let ran = 0;
const PAIR = 'flock side story mood when vocab cards shared', GROUP = 'flock super mood pond when vocab cards shared', b = await chromium.launch();
// What each chat should have. `no` is wording that would be wrong for that size.
const chats = [
  ['Ava Adler', PAIR, /superlatives|everyone|group you run|\bflock\b/i], ['Ben Brooks', PAIR.replace('story ', ''), /superlatives|everyone/i], ['Cleo Castro', PAIR, /superlatives/i], ['Dev Diaz', PAIR, /superlatives/i, /Last spotted/], ['Elle Ellis', 'flock when cards shared', /superlatives|happy and|always says/i, /A rare sighting/],
  ['The Trio', GROUP.replace(' shared', ''), /side by side/i], ['Roomies', GROUP, /side by side/i], ['Brunch Club', GROUP, /side by side/i], ['Cousins', GROUP, /side by side/i], ['Ski House', GROUP, /Certified hater|just lurks/i], ['Pickup Soccer', GROUP, /Certified hater|just lurks/i, /And 20 more people/],
  ['Building Residents', 'flock super mood when vocab cards', /Certified hater|who flocks together/i, /And 108 more people/], ['Familia', GROUP, /side by side/i, /isn't in English/], ['Quiet Group', 'flock when cards shared', /superlatives/i, /A rare sighting/],
];
async function screen(name, viewport, mode) {
  const c = await b.newContext({ viewport }), p = await c.newPage(), log = []; p.setDefaultTimeout(20000); p.on('pageerror', e => log.push(e.message)); p.on('request', r => { if (!/^(file|data|blob|about):/.test(r.url())) log.push(r.url()); });
  await p.goto(page0); const f = p.frames()[1]; await f.click('text=Use my own chat'); await f.click(`label.mode:has([value=${mode}])`); await f.setInputFiles('#file', ['chat.db', 'contacts.vcf'].map(x => join(fx, x))); await f.click('text=Find my chats'); await f.waitForSelector('#chats');
  await f.fill('#chats .find', 'zzz'); check(await f.locator('#chats li:visible').count() === 0, `[${name}] the find box narrows the list`); await f.fill('#chats .find', '');
  for (const [chat, parts, no, yes] of chats) {
    const T = `[${name}] ${chat}: `; await f.locator('#chats button', { hasText: chat }).first().click(); await f.waitForSelector('#title'); await p.waitForTimeout(120);
    const s = await f.evaluate(() => ({ parts: [...document.querySelectorAll('#book > section[id]:not([hidden])')].map(x => x.id).filter(x => x !== 'end').join(' '), links: [...document.querySelectorAll('.tabs a, .tabs button')].length, text: document.getElementById('book').innerText, wide: document.documentElement.scrollWidth - innerWidth, tiles: document.querySelectorAll('#flock .tile').length, quotes: document.querySelectorAll('#book blockquote').length }));
    check(s.parts === (mode === 'numbers' ? s.parts : parts), T + `pages are ${s.parts}, not ${parts}`); check(s.wide <= 0, T + `runs ${s.wide}px off the side`); check(!/undefined|\bNaN\b|\[object|Infinity|\bnull\b/.test(s.text), T + 'shows a broken value'); check(!no.test(s.text.replace(/See everyone/g, '')), T + 'wording for another size: ' + (s.text.match(no) || [''])[0]);
    if (yes && (mode !== 'numbers' || !/English/.test(yes.source))) check(yes.test(s.text), T + 'should say ' + yes); check(s.tiles <= 15, T + `${s.tiles} birds on the wire`); check(!(chat === 'Dev Diaz' && s.quotes), T + 'an old chat shows quotes nobody asked for');
    if (chat === 'Building Residents') { await f.click('text=See everyone'); await f.fill('.roll .find', 'Zed Nobody'); check(await f.locator('.roll li:visible').count() === 0, T + 'finding someone who isn\'t there'); await f.fill('.roll .find', ''); check(await f.locator('.roll li:visible').count() >= 108, T + 'everyone is in the full list'); }
    await f.click('text=Make a picture to share'); await f.waitForSelector('dialog img'); const alt = await f.locator('dialog img').getAttribute('alt'); check(alt.length > 40 && !/undefined|null/.test(alt), T + 'the picture has a description: ' + alt); await f.click('dialog .close');
    await f.selectOption('[data-k=names]', 'hidden'); await p.waitForTimeout(60); const seen = await f.evaluate(() => document.getElementById('app').innerHTML); check(!/Adler|Brooks|Castro|Familia|Cousins/.test(seen), T + 'Names hidden leaves a name: ' + (seen.match(/.{30}(Adler|Brooks|Castro|Familia|Cousins).{20}/) || [''])[0]); await f.selectOption('[data-k=names]', 'names');
    await f.click('text="Pick another chat"'); await f.waitForSelector('#chats');
  }
  check(!log.length, `[${name}] no errors, no outside requests ` + log); await c.close();
}
await Promise.all([screen('desktop, receipts', { width: 1280, height: 860 }, 'receipts'), screen('phone, gist', { width: 390, height: 844 }, 'gist'), screen('small phone, numbers', { width: 320, height: 640 }, 'numbers')]);
await b.close(); console.log(bad ? `${bad} FAILED, ${ran} fine` : `All clear, ${ran} checks`); process.exit(bad ? 1 : 0);
