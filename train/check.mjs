// Step 3. Scores the finished model on texts it never saw, next to the word list the app used before.
//   node train/check.mjs WORKDIR [OLD_LEXICON.js]
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const src = f => readFileSync(new URL('../src/engine/' + f + '.js', import.meta.url), 'utf8');
const load = code => { const g = vm.createContext({ atob }); vm.runInContext(code + ';this.L = PD_LEX', g); return g.L; };
const now = load(['model', 'mood', 'lexicon'].map(src).join('\n')), old = process.argv[3] && load(readFileSync(process.argv[3], 'utf8'));
const held = JSON.parse(readFileSync(process.argv[2] + '/heldout.json', 'utf8'));
const texts = f => readFileSync(new URL('../test/' + f, import.meta.url), 'utf8').trim().split('\n').slice(1).map(l => l.split('|')).map(([m, g, ...t]) => ({ y: '-0+'.indexOf(m), g: +g, t: t.join('|') }));
const hand = texts('mood.tsv'), fresh = texts('mood2.tsv');
const sort3 = m => m > .15 ? 2 : m < -.15 ? 0 : 1, sortNow = m => m > 0 ? 2 : m < 0 ? 0 : 1;
const feel = (rows, f) => { const hit = [0, 0, 0], n = [0, 0, 0]; for (const [y, t] of rows) { n[y]++; if (f(t) === y) hit[y]++; } return { right: (hit.reduce((a, b) => a + b) / rows.length * 100).toFixed(1) + '%', balanced: (hit.reduce((a, h, i) => a + h / n[i], 0) / 3 * 100).toFixed(1) + '%', each: hit.map((h, i) => Math.round(h / n[i] * 100)).join('/') }; };
const gripe = (rows, f) => { let tp = 0, fp = 0, fn = 0; for (const [y, t] of rows) { const p = f(t); if (y && p) tp++; else if (p) fp++; else if (y) fn++; } return { 'of the ones it flags, right': Math.round(tp / (tp + fp) * 100) + '%', 'of the real ones, caught': Math.round(tp / (tp + fn) * 100) + '%', F1: (2 * tp / (2 * tp + fp + fn) * 100).toFixed(1) }; };
const F = fresh.map(r => [r.y, r.t]), FG = fresh.map(r => [r.g, r.t]), H = hand.map(r => [r.y, r.t]), HG = hand.map(r => [r.g, r.t]);
for (const [name, rows] of [['public tweets (12,284)', held.te], [`our hand-written chat texts (${H.length})`, H], [`second chat set (${F.length})`, F]]) { console.log('\nBAD / NEITHER / HAPPY,', name); if (old) console.log('  before', feel(rows, t => sort3(old.read(t).mood))); console.log('  now   ', feel(rows, t => sortNow(now.read(t).mood))); }
for (const [name, rows] of [[`public comments (${held.ge.length})`, held.ge], ['our hand-written chat texts', HG], ['second chat set', FG]]) { console.log('\nCOMPLAINTS,', name); if (old) console.log('  before', gripe(rows, t => old.read(t).mood < -.15)); console.log('  now   ', gripe(rows, t => !!(now.read(t).flags & now.F.GRIPE))); }
const t0 = performance.now(); for (const [, t] of held.te.slice(0, 5000)) now.read(t); console.log('\nspeed', Math.round(5000 / (performance.now() - t0) * 1000), 'texts a second');
if (process.argv.includes('-v')) for (const r of hand) { const x = now.read(r.t); const p = sortNow(x.mood), g = +!!(x.flags & now.F.GRIPE); if (p !== r.y || g !== r.g) console.log(`  want ${'-0+'[r.y]}${r.g} got ${'-0+'[p]}${g}  ${r.t}`); }
