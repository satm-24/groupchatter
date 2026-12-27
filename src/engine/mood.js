/* The mood model: a small neural network that has learned from real, human-labelled posts.
 *
 * It runs right here, inside the sealed reader. Its weights are part of the app (see model.js),
 * so nothing is downloaded and no text goes anywhere. How it was made: train/README.md. */
const PD_MOOD = (() => {
  const MAX = 40;   // tokens looked at per text
  const tokenRe = /<\/?3+|[:;=]['-]?[()DPp/|](?![a-z])|[a-z]+|\d+|\p{Extended_Pictographic}|\.{2,}|[!?]+|\./gu;
  // Splits a text into the pieces the model knows about. The training scripts call this same function.
  function split(text) {
    const cut = text.slice(0, 1200), basic = !/[^\x00-\x7f]/.test(cut), s = (basic ? cut : cut.normalize('NFKC')).replace(/https?:\/\/\S+|@\w+/gi, ' ').replace(/['\u2018\u2019\u02BC`]/g, '').replace(/…/g, '...');
    const low = basic ? s.toLowerCase() : s.replace(/[A-Z]+/g, w => w.toLowerCase());
    const flat = low.replace(/([a-z])\1{2,}/g, '$1$1'), out = [];
    if (/[A-Z]{4,}/.test(s) && !/[a-z]/.test(s)) out.push('<caps>');
    if (flat !== low) out.push('<long>');
    for (const m of flat.matchAll(tokenRe)) {
      let t = m[0];
      if (/^\d/.test(t)) t = '0'; else if (/^\.\./.test(t)) t = '..'; else if (/^[!?]/.test(t)) t = t.includes('?') ? (t.includes('!') ? '?!' : '?') : t.length > 1 ? '!!' : '!';
      out.push(t); if (out.length >= MAX) break;
    }
    return out;
  }

  // The word list and weights, unpacked the first time they're needed.
  let M = null;
  function load() {
    if (M) return M;
    const m = PD_MODEL, bin = atob(m.data), all = new Int8Array(bin.length); for (let i = 0; i < bin.length; i++) all[i] = bin.charCodeAt(i);
    const words = m.words.split(' '), at = new Map(words.map((w, i) => [w, i + 1])), rows = words.length + 1 + m.buckets, { d, k } = m;
    const take = (from, n, s) => Float32Array.from(all.subarray(from, from + n), v => v * s);
    return M = { ...m, parts: [], words, at, V: words.length + 1, E: all.subarray(0, rows * d), C: take(rows * d, k * d * 3, m.C * m.E), O: take(rows * d + k * d * 3, 8 * k, m.O) };
  }
  // Words it has never met share a slot by their first four letters.
  function bucket(w, n) { let h = 7; for (const c of w.slice(0, 4)) h = (h * 31 + c.codePointAt(0)) % 65521; return h % n; }

  // What a word adds when it comes before, at, or after the spot being looked at. Chats repeat words a lot, so each is worked out once.
  function part(m, id) {
    let p = m.parts[id]; if (p) return p;
    const { d, k, E, C } = m; p = m.parts[id] = new Float32Array(3 * k);
    for (let f = 0; f < k; f++) for (let x = 0; x < d; x++) { const e = E[id * d + x], c = f * d * 3 + x * 3; p[f] += e * C[c]; p[k + f] += e * C[c + 1]; p[2 * k + f] += e * C[c + 2]; }
    return p;
  }

  /* Reads one split-up text. Gives three chances that add up to 1 (bad, neither, good) and the
   * chance that it's a complaint or a dig. It looks at every run of three pieces, so "not good" isn't "good". */
  function score(toks) {
    const m = load(), { k, O, cb } = m, k2 = 2 * k, n = toks.length, pool = m.pool || (m.pool = new Float32Array(k2)), none = m.none || (m.none = new Float32Array(3 * k)), at = toks.map(t => part(m, m.at.get(t) || m.V + bucket(t, m.buckets)));
    pool.fill(0);
    for (let i = 0; i < n; i++) {
      const was = i ? at[i - 1] : none, is = at[i], next = i + 1 < n ? at[i + 1] : none;
      for (let f = 0; f < k; f++) {
        const v = cb[f] + is[k + f] + was[f] + next[k2 + f];
        if (v > 0) { pool[k + f] += v / n; if (v > pool[f]) pool[f] = v; }
      }
    }
    const o = m.ob.slice(); for (let r = 0; r < 4; r++) for (let x = 0; x < k2; x++) o[r] += O[r * k2 + x] * pool[x];
    return o;
  }
  return { split, score, words: () => load().words, id: w => load().at.get(w), cut: () => load().cut };
})();
