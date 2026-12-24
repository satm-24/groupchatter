/* Turns messages into tallies, then tallies into a field guide.
 *
 * Words are read once, scored, and dropped. What stays in memory per message is a time,
 * a sender, and a few small numbers. */
const PD_ANALYZE = (() => {
  const { F, slang, said, TOPICS, read, quotable, scrub, clip, runs, phraseOk, SMS_TAP } = PD_LEX;
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const REPLY_MAX = 12 * HOUR;      // after this a reply is really a new conversation
  const TALK_GAP = 30 * 60e3;       // "right after" means within half an hour
  const QUIET = 6 * HOUR;           // silence long enough to count as restarting the chat
  const PLAN_WINDOW = 12 * HOUR;    // how long an answer still belongs to a plan
  const KEEP_QUOTES = 60;
  const OWN_MIN = 4, OWN_MAX = 60;  // the chat's own phrases: how often one must be said, and how many to keep
  const SAID = slang.length, OWN = SAID + said.length;   // word ids run: slang, everyday words, then the chat's own phrases

  /* Finds phrases the chat repeats. `texts` is scrubbed text by message, and only exists in Receipts mode. */
  function ownPhrases(texts, T, names) {
    const seen = new Map();
    const note = (k, i) => { const v = seen.get(k); if (v === undefined) seen.set(k, i); else if (typeof v === 'number') { if (v !== i) seen.set(k, [v, i]); } else if (v[v.length - 1] !== i) v.push(i); };
    texts.forEach((s, i) => {
      if (!s) return;
      for (const r of runs(s)) for (let a = 0; a < r.length; a++) { let k = ''; for (let n = 0; n < 5 && a + n < r.length; n++) { k += (n ? ' ' : '') + r[a + n]; const fresh = n > 0 && !seen.has(k); note(k, i); if (fresh) break; } }
      // A pair of words nobody has said before can't start a repeated phrase yet, so it isn't followed any further.
      // Keep memory in check on huge chats by forgetting phrases seen only once so far.
      if (seen.size > 6e5) for (const [k, v] of seen) if (typeof v === 'number') seen.delete(k);
    });
    for (const [k, v] of seen) if (typeof v === 'number' || v.length < OWN_MIN - 1) seen.delete(k);
    // "lake" that is nearly always "lake house" is a fragment, so only the longer one counts.
    const part = new Set(), low = new Set(names.flatMap(n => n.toLowerCase().split(/\s+/)));
    for (const [k, v] of seen) { const ws = k.split(' '); if (ws.length > 1) for (const q of [ws.slice(1).join(' '), ws.slice(0, -1).join(' ')]) if (seen.has(q) && v.length + 1 >= seen.get(q).length * .75) part.add(q); }
    const list = [];
    for (const [k, v] of seen) {
      const ws = k.split(' ');
      if (v.length < OWN_MIN || part.has(k) || ws.length > 4 || k.length > 34 || !phraseOk(ws) || ws.every(w => low.has(w))) continue;
      if (new Set(v.map(i => dayKey(T[i]))).size < 3) continue;     // one long evening of it doesn't count
      list.push({ text: k, ws, at: v, score: v.length * [0, 1, 1.7, 2.1, 2.3][ws.length] });
    }
    list.sort((x, y) => y.score - x.score);
    const keep = [];
    for (const c of list) { if (keep.length >= OWN_MAX) break; if (!keep.some(o => (' ' + o.text + ' ').includes(' ' + c.text + ' ') || (' ' + c.text + ' ').includes(' ' + o.text + ' '))) keep.push(c); }
    return keep;
  }

  // Collects one chat.
  function collector(mode) {
    const T = [], W = [], FL = [], MD = [], WC = [], EM = [], SL = [], SD = [], MEDIA = [], TX = [];
    const guid = new Map(), taps = new Map(), loose = [];
    const quotes = new Map();
    const words = mode !== 'numbers';
    function keepQuote(kind, who, t, text) {
      const k = kind + '|' + who;
      let q = quotes.get(k);
      if (!q) quotes.set(k, q = []);
      q.push({ t, text });
      if (q.length > KEEP_QUOTES) q.splice(Math.floor(q.length / 2), 1);
    }
    return {
      add(m) {
        if (m.tap) {
          const on = m.tap < 3000, type = m.tap % 1000;
          const k = m.target + '|' + m.who + '|' + type;
          if (on) taps.set(k, { t: m.t, who: m.who, type, target: m.target }); else taps.delete(k);
          return;
        }
        if (words && m.text && SMS_TAP.test(m.text)) {   // Android reactions arrive as text
          loose.push({ t: m.t, who: m.who, type: /^Laughed/.test(m.text) ? 3 : 0, target: null });
          return;
        }
        if (words && !m.text && !m.media) return;
        const i = T.length;
        T.push(m.t); W.push(m.who); MEDIA.push(m.media ? 1 : 0);
        if (m.guid) guid.set(m.guid, i);
        if (words && m.text) {
          const r = read(m.text);
          FL.push(r.flags); MD.push(r.mood); WC.push(r.words);
          SL.push(r.slang.length ? r.slang : null); SD.push(r.said.length ? r.said : null); EM.push(r.emojis.length ? r.emojis.slice(0, 8) : null);
          if (mode === 'receipts') TX[i] = scrub(m.text, r.flags);
          if (mode === 'receipts' && r.words >= 2) {
            const kinds = [];
            if (r.flags & F.PLAN) kinds.push('plans');
            if (r.flags & F.MAYBE) kinds.push('maybe');
            if (r.flags & F.CANCEL) kinds.push('cancel');
            if (r.flags & F.DOWN) kinds.push('down');
            if (r.flags & F.FORMAL) kinds.push('formal');
            if (r.flags & F.CAPS) kinds.push('caps');
            if (r.slang.filter(s => slang[s].gen === 'z').length >= 2) kinds.push('slang');
            if (r.mood > 0.75) kinds.push('sunny');
            if (r.mood < -0.6) kinds.push('hater');
            if (kinds.length) { const q = quotable(m.text, r.flags); if (q) for (const k of kinds) keepQuote(k, m.who, m.t, q); }
          }
        } else { FL.push(0); MD.push(0); WC.push(0); SL.push(null); SD.push(null); EM.push(null); }
      },
      done(names) {
        // Put everything in time order once.
        const order = T.map((_, i) => i).sort((a, b) => T[a] - T[b]);
        const pos = new Uint32Array(order.length); order.forEach((o, i) => { pos[o] = i; });
        const pick = (A) => order.map(i => A[i]);
        const reacts = [...taps.values(), ...loose].map(r => {
          const g = r.target ? guid.get(r.target) : undefined;
          return { t: r.t, who: r.who, type: r.type, on: g === undefined ? -1 : pos[g] };
        });
        guid.clear(); taps.clear();
        // Receipts mode: find the chat's own phrases, keep a few examples per word, then drop every text.
        const own = [], heard = new Map();
        if (mode === 'receipts') {
          const byWord = new Map(), put = (id, i) => { let l = byWord.get(id); if (!l) byWord.set(id, l = []); l.push(i); };
          for (let i = 0; i < T.length; i++) if (TX[i]) { if (SL[i]) for (const s of new Set(SL[i])) put(s, i); if (SD[i]) for (const s of SD[i]) put(SAID + s, i); }
          ownPhrases(TX, T, names).forEach((o, k) => { own.push({ text: o.text, at: Uint32Array.from(o.at, i => pos[i]).sort() }); byWord.set(OWN + k, o.at); });
          for (const [id, l] of byWord) {
            // Examples with some sentence around the word say more than the word alone.
            const good = l.filter(i => WC[i] >= 3 && WC[i] <= 22), step = Math.max(1, good.length / 24), pickd = [];
            for (let x = 0; x < good.length; x += step) { const i = good[Math.floor(x)]; pickd.push({ t: T[i], who: W[i], text: clip(TX[i]) }); }
            heard.set(id, pickd);
          }
        }
        TX.length = 0;
        return { mode, names, n: T.length, T: Float64Array.from(pick(T)), W: Uint8Array.from(pick(W)), FL: Uint32Array.from(pick(FL)),
          MD: Float32Array.from(pick(MD)), WC: Uint16Array.from(pick(WC)), MEDIA: Uint8Array.from(pick(MEDIA)), SL: pick(SL), SD: pick(SD), EM: pick(EM), reacts, quotes, own, heard };
      }
    };
  }

  const median = a => { if (!a.length) return null; const s = Float64Array.from(a).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function lowerBound(T, t) { let a = 0, b = T.length; while (a < b) { const m = (a + b) >> 1; if (T[m] < t) a = m + 1; else b = m; } return a; }
  const dayKey = t => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

  function report(C, from, to) {
    const P = C.names.length, words = C.mode !== 'numbers';
    const a = lowerBound(C.T, from), b = lowerBound(C.T, to + 1);
    const people = C.names.map((name, i) => ({
      i, name, msgs: 0, words: 0, moodSum: 0, moodN: 0, pos: 0, neg: 0, plans: 0, maybes: 0, downs: 0, cancels: 0, answered: 0,
      laughs: 0, given: 0, got: 0, night: 0, hours: new Array(24).fill(0), gaps: [], doubles: 0, starts: 0, kills: 0, media: 0,
      z: 0, formal: 0, caps: 0, questions: 0, emoji: new Map(),
      dow: new Array(7).fill(0), office: 0, early: 0, sorry: 0, thanks: 0, loves: 0, swears: 0, late: 0, nudges: 0, fixes: 0, stretch: 0, bangs: 0, ones: 0,
      longest: null, run: null, gone: null, hung: 0, ownLaugh: 0, ownCancel: 0, latePlans: 0, planYes: 0, amN: 0, amNeg: 0, topics: new Array(TOPICS.length).fill(0), taps: new Array(6).fill(0), prev: -1
    }));
    const square = () => Array.from({ length: P }, () => new Array(P).fill(0));
    const gapsTo = Array.from({ length: P }, () => Array.from({ length: P }, () => []));   // [who][to whom] reply times
    const laughsAt = square();                                                             // [who laughed][at whom]
    const reply = Array.from({ length: P }, () => new Array(P).fill(0));
    // Words: who said each one, how often, when it started and when it peaked.
    const BINS = 18, w0 = b > a ? C.T[a] : 0, wide = b > a ? Math.max(1, C.T[b - 1] - w0 + 1) : 1, terms = new Map();
    const hear = (id, w, t) => {
      let q = terms.get(id); if (!q) terms.set(id, q = { by: new Array(P).fill(0), first: { t, who: w }, last: t, bins: new Array(BINS).fill(0) });
      q.by[w]++; q.last = t; q.bins[Math.min(BINS - 1, Math.floor((t - w0) / wide * BINS))]++;
    };
    const weekStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); return d.getTime(); };
    const weeks = new Map(), days = new Map();
    const answeredPlan = new Array(P).fill(-1);
    let lastPlan = null, planCount = 0, streakLen = 1;

    for (let i = a; i < b; i++) {
      const t = C.T[i], w = C.W[i], p = people[w], fl = C.FL[i];
      if (!p) continue;
      p.msgs++; p.words += C.WC[i]; p.media += C.MEDIA[i];
      const at = new Date(t), h = at.getHours(), wd = at.getDay();
      p.hours[h]++; if (h < 5) p.night++; else if (h < 8) p.early++;
      p.dow[wd]++; if (wd > 0 && wd < 6 && h >= 9 && h < 17) p.office++;
      // Their longest disappearance, and how much they missed.
      if (p.prev >= 0) { const ms = t - C.T[p.prev]; if (!p.gone || ms > p.gone.ms) p.gone = { ms, t, missed: i - p.prev - 1 }; }
      p.prev = i;
      const wk = weekStart(t);
      let row = weeks.get(wk); if (!row) weeks.set(wk, row = new Array(P).fill(0)); row[w]++;
      const dk = dayKey(t); days.set(dk, (days.get(dk) || 0) + 1);

      if (i > a) {
        const pt = C.T[i - 1], pw = C.W[i - 1], gap = t - pt;
        if (gap >= QUIET) { p.starts++; if (people[pw]) { people[pw].kills++; if (C.FL[i - 1] & F.QUESTION) people[pw].hung++; } }
        if (pw !== w) {
          if (gap < REPLY_MAX) { p.gaps.push(gap); if (people[pw]) gapsTo[w][pw].push(gap); }
          if (gap < TALK_GAP) reply[w][pw]++;
          if ((fl & F.LAUGH) && gap < 3 * 60e3 && people[pw]) { people[pw].laughs++; laughsAt[w][pw]++; }
          streakLen = 1;
        } else if (gap < QUIET) { streakLen++; if (streakLen === 2) p.doubles++; if (!p.run || streakLen > p.run.n) p.run = { n: streakLen, t };
          if ((fl & F.LAUGH) && gap < 3 * 60e3 && !(C.FL[i - 1] & F.LAUGH)) p.ownLaugh++; }
        else streakLen = 1;
      } else p.starts++;

      if (words) {
        const md = C.MD[i];
        if (md) { p.moodSum += md; p.moodN++; if (md > 0.15) p.pos++; else if (md < -0.15) p.neg++; }
        if (fl & F.FORMAL) p.formal++;
        if (fl & F.CAPS) p.caps++;
        if (fl & F.QUESTION) p.questions++;
        if (fl & F.SORRY) p.sorry++; if (fl & F.THANKS) p.thanks++; if (fl & F.LOVEYOU) p.loves++; if (fl & F.SWEAR) p.swears++; if (fl & F.LATE) p.late++;
        if (fl & F.NUDGE) p.nudges++; if (fl & F.FIX) p.fixes++; if (fl & F.STRETCH) p.stretch++; if (fl & F.BANG) p.bangs++;
        if (C.WC[i] === 1) p.ones++;
        if (!p.longest || C.WC[i] > p.longest.n) p.longest = { n: C.WC[i], t };
        if (h >= 5 && h < 11) { p.amN++; if (md < -0.15) p.amNeg++; }
        // Plans: someone floats one, then the first maybe / yes / no from each person counts.
        const live = lastPlan && t - lastPlan.t < PLAN_WINDOW && lastPlan.who !== w && answeredPlan[w] !== lastPlan.id;
        if (fl & F.CANCEL) { p.cancels++; if (lastPlan && lastPlan.who === w && t - lastPlan.t < PLAN_WINDOW && !lastPlan.off) { p.ownCancel++; lastPlan.off = true; } if (live) { p.answered++; answeredPlan[w] = lastPlan.id; } }
        else if (live && (fl & F.MAYBE)) { p.maybes++; p.answered++; answeredPlan[w] = lastPlan.id; }
        else if (live && (fl & F.DOWN)) { p.downs++; p.answered++; answeredPlan[w] = lastPlan.id; if (!lastPlan.yes) { lastPlan.yes = true; people[lastPlan.who].planYes++; } }
        if (fl & F.PLAN && !(fl & F.CANCEL)) {
          // Several "who's free" texts in a row are one plan.
          if (!lastPlan || t - lastPlan.t > 2 * HOUR || lastPlan.who !== w) { p.plans++; planCount++; if (h >= 22 || h < 4) p.latePlans++; lastPlan = { t, who: w, id: i }; }
          else Object.assign(lastPlan, { t, id: i });
        }
        if (C.SL[i]) for (const s of C.SL[i]) { if (slang[s].gen === 'z') p.z++; hear(s, w, t); }
        if (C.SD[i]) { let on = 0; for (const s of C.SD[i]) { hear(SAID + s, w, t); if (said[s].topic >= 0) on |= 1 << said[s].topic; } for (let k = 0; on; k++, on >>= 1) if (on & 1) p.topics[k]++; }
        if (C.EM[i]) for (const e of C.EM[i]) p.emoji.set(e, (p.emoji.get(e) || 0) + 1);
      }
    }
    for (const r of C.reacts) {
      if (r.t < from || r.t > to) continue;
      const g = people[r.who]; if (!g) continue;
      g.given++; if (r.type < 6) g.taps[r.type]++;
      if (r.on >= 0) { const o = people[C.W[r.on]]; if (o && o !== g) { o.got++; if (r.type === 3) { o.laughs++; laughsAt[g.i][o.i]++; } reply[r.who][o.i] += 0.5; } }
    }

    C.own.forEach((o, k) => { for (let j = lowerBound(o.at, a); j < o.at.length && o.at[j] < b; j++) hear(OWN + k, C.W[o.at[j]], C.T[o.at[j]]); });

    const total = b - a;
    // Who they answer quickest and slowest. Needs a fair number of replies to each.
    const pace = i => {
      const l = gapsTo[i].map((g, who) => ({ who, n: g.length, ms: g.length >= 8 ? median(g) : null })).filter(x => x.ms !== null).sort((x, y) => x.ms - y.ms);
      return l.length > 1 ? { quick: { who: l[0].who, ms: l[0].ms }, slow: { who: l[l.length - 1].who, ms: l[l.length - 1].ms } } : null;
    };
    const top = (m, n, f) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n).map(f);
    const out = people.map(p => ({
      i: p.i, name: p.name, msgs: p.msgs, share: total ? p.msgs / total : 0,
      wpm: p.msgs ? p.words / p.msgs : 0, mood: p.moodN ? p.moodSum / p.moodN : 0,
      pos: p.msgs ? p.pos / p.msgs : 0, neg: p.msgs ? p.neg / p.msgs : 0, posN: p.pos, negN: p.neg,
      plans: p.plans, maybes: p.maybes, downs: p.downs, cancels: p.cancels, answered: p.answered,
      laughs: p.laughs, given: p.given, got: p.got, night: p.msgs ? p.night / p.msgs : 0, nightN: p.night, hours: p.hours,
      reply: median(p.gaps), doubles: p.doubles, starts: p.starts, kills: p.kills, media: p.media,
      z: p.z, formal: p.formal, caps: p.caps, questions: p.questions, emoji: top(p.emoji, 3, ([e, n]) => [e, n]),
      dow: p.dow, office: p.office, early: p.early, sorry: p.sorry, thanks: p.thanks, loves: p.loves, swears: p.swears, late: p.late, nudges: p.nudges, fixes: p.fixes, stretch: p.stretch, bangs: p.bangs, ones: p.ones,
      longest: p.longest, run: p.run, gone: p.gone, hung: p.hung, ownLaugh: p.ownLaugh, ownCancel: p.ownCancel, latePlans: p.latePlans, planYes: p.planYes, amN: p.amN, amNeg: p.amNeg,
      topics: p.topics, taps: p.taps, pace: pace(p.i), laughsAt: laughsAt[p.i], emojiAll: [...p.emoji.values()].reduce((x, y) => x + y, 0)
    }));
    const emojiTotal = new Map(); for (const p of people) for (const [e, n] of p.emoji) emojiTotal.set(e, (emojiTotal.get(e) || 0) + n);
    for (const p of out) for (const e of p.emoji) e.push(emojiTotal.get(e[0]));      // [emoji, theirs, everyone's]

    // Longest run of days in a row with at least one message.
    const dayList = [...days.keys()].sort((x, y) => x - y);
    let run = 0, best = 0, prev = null, busiest = null;
    for (const k of dayList) {
      const d = new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100).getTime();
      run = prev !== null && Math.round((d - prev) / DAY) === 1 ? run + 1 : 1;
      best = Math.max(best, run); prev = d;
      if (!busiest || days.get(k) > busiest.n) busiest = { t: d, n: days.get(k) };
    }
    const wk = [];
    if (total) for (let t = weekStart(C.T[a]); t <= C.T[b - 1]; ) {
      wk.push({ t, by: weeks.get(t) || new Array(P).fill(0) });
      const d = new Date(t); d.setDate(d.getDate() + 7); t = weekStart(d.getTime() + 6 * HOUR);
    }

    // Same length of time just before, for "up or down" comparisons.
    const span = to - from, before = lowerBound(C.T, from) - lowerBound(C.T, from - span);
    const comparable = C.n > 0 && C.T[0] <= from - span * 0.9;

    return {
      mode: C.mode, from, to, total, before: comparable ? before : null, first: total ? C.T[a] : null, last: total ? C.T[b - 1] : null,
      people: out, reply: reply.map(r => r.map(v => Math.round(v))), weeks: wk, streak: best, busiest, activeDays: dayList.length, planCount,
      whole: total > 0 && a === 0,
      vocab: vocab(C, terms, from, to),
      awards: awards(out, C, planCount, from, to)
    };
  }

  // The words behind the cloud. `text` is only ever set in Receipts mode, and the exit gate holds it to that.
  function vocab(C, terms, from, to) {
    const list = [...terms.entries()].map(([id, q]) => ({ id, ...q, n: q.by.reduce((x, y) => x + y, 0) })).filter(v => v.n >= 3).sort((x, y) => y.n - x.n);
    const keep = [...list.filter(v => v.id < OWN).slice(0, 110), ...list.filter(v => v.id >= OWN)];
    return keep.map(({ id, ...v }) => {
      const quotes = [];
      for (const o of (C.heard.get(id) || []).filter(o => o.t >= from && o.t <= to).reverse()) if (quotes.length < 3 && !quotes.some(q => q.who === o.who || q.text === o.text)) quotes.push(o);
      return { ...v, id, quotes, ...(id < SAID ? { term: slang[id].term, meaning: slang[id].meaning } : id < OWN ? { term: said[id - SAID].term } : { own: true, text: C.own[id - OWN].text }) };
    });
  }

  /* Awards. Each one ranks people by a rate, so the loudest person does not win
   * everything, and pulls small samples toward the group average so three texts cannot
   * take a trophy. `n` and `d` are the plain counts shown as proof. */
  const AWARDS = [
    { id: 'plans', words: 1, n: p => p.plans, d: p => p.msgs, min: 3 },
    { id: 'maybe', words: 1, n: p => p.maybes, d: p => p.answered, min: 3 },
    { id: 'cancel', words: 1, n: p => p.cancels, d: p => p.msgs, min: 2 },
    { id: 'down', words: 1, n: p => p.downs, d: p => p.answered, min: 3 },
    { id: 'clown', n: p => p.laughs, d: p => p.msgs, min: 5 },
    { id: 'sunny', words: 1, n: p => p.posN, d: p => p.msgs, min: 5, by: p => p.mood, floor: 0.02 },
    { id: 'hater', words: 1, n: p => p.negN, d: p => p.msgs, min: 5 },
    { id: 'slang', words: 1, n: p => p.z, d: p => p.msgs, min: 5 },
    { id: 'formal', words: 1, n: p => p.formal, d: p => p.msgs, min: 5 },
    { id: 'yap', n: p => p.msgs, d: (p, x) => x.total, min: 10, raw: true },
    { id: 'night', n: p => p.nightN, d: p => p.msgs, min: 5 },
    { id: 'start', n: p => p.starts, d: (p, x) => x.starts, min: 3, raw: true },
    { id: 'kill', n: p => p.kills, d: p => p.msgs, min: 3 },
    { id: 'double', n: p => p.doubles, d: p => p.msgs, min: 5 },
    { id: 'slow', n: p => p.reply || 0, d: () => 1, min: 60e3, raw: true, time: true },
    { id: 'fast', n: p => p.reply || 0, d: () => 1, min: 1, raw: true, time: true, low: true },
    { id: 'hype', n: p => p.given, d: (p, x) => Math.max(1, x.total - p.msgs), min: 5 },
    { id: 'caps', words: 1, n: p => p.caps, d: p => p.msgs, min: 4 },
    { id: 'lurk', n: p => p.msgs, d: (p, x) => x.total, min: 1, raw: true, low: true, group: true }
  ];
  function awards(people, C, plans, from, to) {
    const x = { plans, total: people.reduce((s, p) => s + p.msgs, 0), starts: people.reduce((s, p) => s + p.starts, 0) };
    const active = people.filter(p => p.msgs >= Math.max(8, x.total / people.length * 0.04));
    const res = [];
    for (const A of AWARDS) {
      if (A.words && C.mode === 'numbers') { res.push({ id: A.id, locked: true }); continue; }
      if (A.group && people.length < 3) continue;
      if (active.length < 2) continue;
      const rows = active.map(p => ({ who: p.i, n: A.n(p, x), d: A.d(p, x) }));
      const N = rows.reduce((s, r) => s + r.n, 0), D = rows.reduce((s, r) => s + r.d, 0);
      const prior = D ? N / D : 0, k = A.raw ? 0 : Math.max(10, D / rows.length * 0.08);
      for (const r of rows) {
        r.score = A.by ? A.by(people[r.who]) : A.raw ? r.n / r.d : (r.n + prior * k) / (r.d + k);
        if (A.time && !r.n) r.score = A.low ? Infinity : -1;
      }
      rows.sort((p, q) => (A.low ? p.score - q.score : q.score - p.score) || q.n - p.n);
      const win = rows[0];
      if (win.n < A.min || (A.floor !== undefined && win.score < A.floor)) { res.push({ id: A.id, none: true }); continue; }
      const second = rows[1];
      const lead = A.low ? 1 - win.score / (second.score || 1) : win.score ? 1 - second.score / win.score : 0;
      let quote = null;
      if (C.mode === 'receipts') {
        const q = (C.quotes.get(A.id + '|' + win.who) || []).filter(o => o.t >= from && o.t <= to);
        if (q.length) quote = q[Math.floor(q.length * 0.6)];
      }
      res.push({ id: A.id, rows: rows.map(r => ({ who: r.who, n: r.n, d: r.d, score: Number.isFinite(r.score) ? r.score : null })), lead, quote });
    }
    return res;
  }

  return { collector, report };
})();
