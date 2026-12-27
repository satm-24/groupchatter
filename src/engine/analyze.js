/* Turns messages into tallies, then tallies into a field guide.
 *
 * Each text is read once, scored, and dropped. What stays in memory per message is a time, a sender,
 * a few small numbers, and which words from our own list it used (not in the order they were said). */
const PD_ANALYZE = (() => {
  const { F, slang, read, quotable, cloudIds, cloudWord, SMS_TAP } = PD_LEX;
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const REPLY_MAX = 12 * HOUR;      // after this a reply is really a new conversation
  const TALK_GAP = 30 * 60e3;       // "right after" means within half an hour
  const QUIET = 6 * HOUR;           // silence long enough to count as restarting the chat
  const PLAN_WINDOW = 12 * HOUR;    // how long an answer still belongs to a plan
  const KEEP_QUOTES = 60;

  // Collects one chat.
  function collector(mode) {
    const T = [], W = [], FL = [], MD = [], WC = [], EM = [], SL = [], CL = [], MEDIA = [];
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
          SL.push(r.slang.length ? r.slang : null); EM.push(r.emojis.length ? r.emojis.slice(0, 8) : null); CL.push(cloudIds(r, m.text));
          if (mode === 'receipts' && r.words >= 2) {
            const kinds = [];
            if (r.flags & F.PLAN) kinds.push('plans');
            if (r.flags & F.MAYBE) kinds.push('maybe');
            if (r.flags & F.CANCEL) kinds.push('cancel');
            if (r.flags & F.DOWN) kinds.push('down');
            if (r.flags & F.FORMAL) kinds.push('formal');
            if (r.flags & F.CAPS) kinds.push('caps');
            if (r.slang.filter(s => slang[s].gen === 'z').length >= 2) kinds.push('slang');
            if (r.mood > 0.8) kinds.push('sunny');
            if (r.flags & F.GRIPE) kinds.push('hater');
            if (kinds.length) { const q = quotable(m.text, r.flags); if (q) for (const k of kinds) keepQuote(k, m.who, m.t, q); }
          }
        } else { FL.push(0); MD.push(0); WC.push(0); SL.push(null); EM.push(null); CL.push(null); }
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
        return { mode, names, n: T.length, T: Float64Array.from(pick(T)), W: Uint8Array.from(pick(W)), FL: Uint32Array.from(pick(FL)),
          MD: Float32Array.from(pick(MD)), WC: Uint16Array.from(pick(WC)), MEDIA: Uint8Array.from(pick(MEDIA)), SL: pick(SL), EM: pick(EM), CL: pick(CL), reacts, quotes };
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
      z: 0, m: 0, x: 0, formal: 0, caps: 0, questions: 0, slang: new Map(), emoji: new Map()
    }));
    const reply = Array.from({ length: P }, () => new Array(P).fill(0));
    const said = new Map();
    const weekStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); return d.getTime(); };
    const weeks = new Map(), days = new Map();
    const answeredPlan = new Array(P).fill(-1);
    let lastPlan = null, planCount = 0, streakLen = 1;

    for (let i = a; i < b; i++) {
      const t = C.T[i], w = C.W[i], p = people[w], fl = C.FL[i];
      if (!p) continue;
      p.msgs++; p.words += C.WC[i]; p.media += C.MEDIA[i];
      const h = new Date(t).getHours();
      p.hours[h]++; if (h < 5) p.night++;
      const wk = weekStart(t);
      let row = weeks.get(wk); if (!row) weeks.set(wk, row = new Array(P).fill(0)); row[w]++;
      const dk = dayKey(t); days.set(dk, (days.get(dk) || 0) + 1);

      if (i > a) {
        const pt = C.T[i - 1], pw = C.W[i - 1], gap = t - pt;
        if (gap >= QUIET) { p.starts++; if (people[pw]) people[pw].kills++; }
        if (pw !== w) {
          if (gap < REPLY_MAX) p.gaps.push(gap);
          if (gap < TALK_GAP) reply[w][pw]++;
          if ((fl & F.LAUGH) && gap < 3 * 60e3 && people[pw]) people[pw].laughs++;
          streakLen = 1;
        } else if (gap < QUIET) { streakLen++; if (streakLen === 2) p.doubles++; }
        else streakLen = 1;
      } else p.starts++;

      if (words) {
        const md = C.MD[i];
        if (md) { p.moodSum += md; p.moodN++; if (md > 0) p.pos++; }
        if (fl & F.GRIPE) p.neg++;   // complaints and digs, not sad texts
        if (fl & F.FORMAL) p.formal++;
        if (fl & F.CAPS) p.caps++;
        if (fl & F.QUESTION) p.questions++;
        // Plans: someone floats one, then the first maybe / yes / no from each person counts.
        const live = lastPlan && t - lastPlan.t < PLAN_WINDOW && lastPlan.who !== w && answeredPlan[w] !== lastPlan.id;
        if (fl & F.CANCEL) { p.cancels++; if (live) { p.answered++; answeredPlan[w] = lastPlan.id; } }
        else if (live && (fl & F.MAYBE)) { p.maybes++; p.answered++; answeredPlan[w] = lastPlan.id; }
        else if (live && (fl & F.DOWN)) { p.downs++; p.answered++; answeredPlan[w] = lastPlan.id; }
        if (fl & F.PLAN && !(fl & F.CANCEL)) {
          // Several "who's free" texts in a row are one plan.
          if (!lastPlan || t - lastPlan.t > 2 * HOUR || lastPlan.who !== w) { p.plans++; planCount++; }
          lastPlan = { t, who: w, id: i };
        }
        if (C.SL[i]) for (const s of C.SL[i]) {
          p.slang.set(s, (p.slang.get(s) || 0) + 1); p[slang[s].gen]++;
        }
        if (C.CL[i]) for (const s of C.CL[i]) { let q = said.get(s); if (!q) said.set(s, q = new Array(P).fill(0)); q[w]++; }
        if (C.EM[i]) for (const e of C.EM[i]) p.emoji.set(e, (p.emoji.get(e) || 0) + 1);
      }
    }
    for (const r of C.reacts) {
      if (r.t < from || r.t > to) continue;
      const g = people[r.who]; if (!g) continue;
      g.given++;
      if (r.on >= 0) { const o = people[C.W[r.on]]; if (o && o !== g) { o.got++; if (r.type === 3) o.laughs++; reply[r.who][o.i] += 0.5; } }
    }

    const total = b - a;
    const top = (m, n, f) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n).map(f);
    const out = people.map(p => ({
      i: p.i, name: p.name, msgs: p.msgs, share: total ? p.msgs / total : 0,
      wpm: p.msgs ? p.words / p.msgs : 0, mood: p.moodN ? p.moodSum / p.moodN : 0,
      pos: p.msgs ? p.pos / p.msgs : 0, neg: p.msgs ? p.neg / p.msgs : 0, posN: p.pos, negN: p.neg,
      plans: p.plans, maybes: p.maybes, downs: p.downs, cancels: p.cancels, answered: p.answered,
      laughs: p.laughs, given: p.given, got: p.got, night: p.msgs ? p.night / p.msgs : 0, nightN: p.night, hours: p.hours,
      reply: median(p.gaps), doubles: p.doubles, starts: p.starts, kills: p.kills, media: p.media,
      z: p.z, m: p.m, x: p.x, formal: p.formal, caps: p.caps, questions: p.questions,
      slang: top(p.slang, 5, ([s, n]) => [slang[s].term, n]), emoji: top(p.emoji, 3, ([e, n]) => [e, n])
    }));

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
      cloud: cloud(said, out),
      awards: awards(out, C, planCount, from, to)
    };
  }

  /* The word clouds: one for the whole chat, one per person. `by` is how many of each person's texts used
   * the word. A person's cloud favours words they use more than the others do, or everyone's would look alike. */
  function cloud(said, people) {
    const rows = [...said.entries()].map(([id, by]) => ({ id, by, n: by.reduce((x, y) => x + y, 0) })).filter(r => r.n >= 3);
    const all = rows.slice().sort((x, y) => y.n - x.n || x.id - y.id).slice(0, 60), total = people.reduce((s, p) => s + p.msgs, 0);
    const each = people.map((p, i) => {
      const lift = r => { const mine = r.by[i] / Math.max(1, p.msgs), rest = (r.n - r.by[i] + 1) / Math.max(1, total - p.msgs + 1); return r.by[i] * Math.sqrt(mine / rest); };
      return rows.filter(r => r.by[i] >= 2).map(r => [lift(r), r]).sort((x, y) => y[0] - x[0] || x[1].id - y[1].id).slice(0, 45).map(x => x[1]);
    });
    const used = [...new Set([...all, ...each.flat()])], at = new Map(used.map((r, k) => [r, k]));
    return { words: used.map(r => ({ w: cloudWord(r.id), n: r.n, by: r.by })), all: all.map(r => at.get(r)), each: each.map(l => l.map(r => at.get(r))) };
  }

  /* Awards. Each one ranks people by a rate, so the loudest person does not win
   * everything, and pulls small samples toward the group average so three texts cannot
   * take a trophy. `n` and `d` are the plain counts shown as proof. People who barely text
   * sit out, except where `quiet` is set: that award is about them, so one text is enough. */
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
    { id: 'lurk', n: p => p.msgs, d: (p, x) => x.total, min: 1, raw: true, low: true, group: true, quiet: true }
  ];
  function awards(people, C, plans, from, to) {
    const x = { plans, total: people.reduce((s, p) => s + p.msgs, 0), starts: people.reduce((s, p) => s + p.starts, 0) };
    const active = people.filter(p => p.msgs >= Math.max(8, x.total / people.length * 0.04));
    const res = [];
    for (const A of AWARDS) {
      if (A.words && C.mode === 'numbers') { res.push({ id: A.id, locked: true }); continue; }
      if (A.group && people.length < 3) continue;
      if (active.length < 2) continue;
      const rows = (A.quiet ? people.filter(p => p.msgs > 0) : active).map(p => ({ who: p.i, n: A.n(p, x), d: A.d(p, x) }));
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
