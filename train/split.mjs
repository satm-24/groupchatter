// Splits texts exactly the way the app does, so training and the real thing can never disagree. One JSON text per line in, one list out.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const g = vm.createContext({}); vm.runInContext(readFileSync(new URL('../src/engine/mood.js', import.meta.url), 'utf8') + ';this.split = PD_MOOD.split', g);
process.stdout.write(readFileSync(0, 'utf8').trimEnd().split('\n').map(l => JSON.stringify(g.split(JSON.parse(l)))).join('\n'));
