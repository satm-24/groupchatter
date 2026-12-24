/* What we noticed. Turns the tallies into lines about each person.
 *
 * Every line has to earn its place: it needs enough texts behind it, and the person has to stand
 * out from the rest of the chat. The scores decide who gets which line, so the most telling ones
 * go first, and no two people in a chat ever get the same wording.
 *
 * Lines are written without a subject ("Laughed at their own text 23 times"), so they work for
 * "You" as well as for a name. */
const NOTICE = (() => {
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const when = t => day(t, { month: 'long', day: 'numeric' });
  const every = (n, d) => num(Math.max(2, d / n));
  const you = i => i === 0 ? 'you' : nm(i);
  const whose = i => i === 0 ? 'your' : nm(i) + (/s$/i.test(nm(i)) ? '\'' : '\'s');
  const start = t => t[0].toUpperCase() + t.slice(1);
  const long = ms => ms >= 2 * DAY ? plural(ms / DAY, 'day') : plural(ms / 36e5, 'hour');

  // How far someone's rate is above everybody else's, in doublings, shrunk when there's little to go on.
  function above(c, get, min = 5, floor = 1.25) {
    const n = get(c.p); if (n < min) return 0;
    const mine = n / c.p.msgs, rest = c.others.reduce((s, p) => s + get(p), 0), msgs = c.others.reduce((s, p) => s + p.msgs, 0);
    const lift = mine / ((rest + 1) / (msgs + 30)); if (lift < floor) return 0;
    return Math.min(3, Math.log2(lift)) * n / (n + 6);
  }
  // Someone's signature word. The bold version only when it's mostly theirs.
  const sig = (c, bold, shared) => { const w = c.sig[0]; return w.mine / w.n >= .6 ? bold(w) : shared(w, w.lift < 2.5 ? 'twice' : num(w.lift) + ' times'); };
  // "Everyone else needs", or in a chat of two, that one person.
  const rest = (c, one, many) => c.many ? 'Everyone else ' + one : c.others[0].i ? nm(c.others[0].i) + ' ' + one : 'You ' + many;
  const topic = (k, lines, min) => ({ id: 'topic' + k, tag: 'topic', words: 1, score: c => above(c, p => p.topics[k], min || 6), say: lines.map(f => c => f(c.p.topics[k], c)) });

  /* id, tag (one kind of joke per person where possible), like (the award it overlaps with),
   * words (needs the words read), score (0 means it isn't true enough to say) and the lines. */
  const LINES = [
    /* plans */
    { id: 'selfcancel', tag: 'plans', words: 1, score: c => c.p.ownCancel >= 2 ? 1.5 + Math.min(1.2, c.p.ownCancel / 5) : 0, say: [
      c => `Suggested the plan, then backed out of it. ${plural(c.p.ownCancel, 'separate time')}.`,
      c => `Bailed on ${plural(c.p.ownCancel, 'plan')} that ${c.p.ownCancel === 1 ? 'was' : 'were'} ${c.their} own idea.`] },
    { id: 'toughroom', tag: 'plans', words: 1, score: c => c.p.plans >= 6 && c.p.planYes / c.p.plans < .5 && c.p.planYes < c.p.plans ? 1.7 * (1 - c.p.planYes / c.p.plans) : 0, say: [
      c => `Pitched ${num(c.p.plans)} plans. ${c.p.planYes ? num(c.p.planYes) : 'None'} got a yes. Tough room.`,
      c => `${num(c.p.plans - c.p.planYes)} of ${c.their} ${num(c.p.plans)} plans never got a single yes. Keeps pitching anyway.`] },
    { id: 'goodpitch', tag: 'plans', words: 1, score: c => c.p.plans >= 6 && c.p.planYes / c.p.plans >= .6 ? 1.3 * c.p.planYes / c.p.plans : 0, say: [
      c => `Gets a yes on ${pct(c.p.planYes / c.p.plans)} of ${c.their} plans. Should be running something bigger than this chat.`,
      c => `${num(c.p.planYes)} of ${c.their} ${num(c.p.plans)} plans got a yes. Knows exactly what this group will leave the house for.`] },
    { id: 'lateplan', tag: 'plans', words: 1, score: c => above(c, p => p.latePlans, 3), say: [
      c => `Floated ${plural(c.p.latePlans, 'plan')} after 10 pm. Most people already had their socks off.`,
      c => `${plural(c.p.latePlans, 'plan')} proposed after 10 pm. Thinks the night is young. The night disagrees.`] },
    { id: 'optimist', tag: 'plans', like: 'cancel', words: 1, score: c => c.p.downs >= 5 && c.p.cancels >= 5 ? Math.min(1.9, .7 + c.p.cancels / c.p.downs) : 0, say: [
      c => `Said yes ${num(c.p.downs)} times and backed out ${num(c.p.cancels)} times. An optimist until about 6 pm.`,
      c => `${num(c.p.downs)} yeses, ${num(c.p.cancels)} cancellations. Believes in every plan right up to the shoes.`] },
    { id: 'maybeyes', tag: 'plans', like: 'maybe', words: 1, score: c => c.p.maybes >= 5 && c.p.maybes > c.p.downs ? Math.min(2, .8 + c.p.maybes / (c.p.downs + 3) / 3) : 0, say: [
      c => `${num(c.p.maybes)} maybes, ${num(c.p.downs)} yeses. The calendar has been "getting checked" this whole time.`,
      c => `Answered with a maybe ${num(c.p.maybes)} times. Waiting to see if anyone better texts.`] },
    { id: 'apology', tag: 'plans', words: 1, score: c => c.p.cancels >= 6 && c.p.sorry < c.p.cancels * .6 ? 1.2 : 0, say: [
      c => `Backed out ${num(c.p.cancels)} times. ${c.p.sorry ? `Said sorry ${num(c.p.sorry)}. We noticed the gap` : 'Never said sorry. We noticed'}.`] },

    /* people */
    { id: 'pace', tag: 'people', score: c => c.many && c.p.pace && c.p.pace.slow.ms >= c.p.pace.quick.ms * 1.5 && c.p.pace.slow.ms - c.p.pace.quick.ms >= 9e4 ? Math.min(2.2, .9 + Math.log2(c.p.pace.slow.ms / c.p.pace.quick.ms) * .6) : 0, say: [
      c => `Usually answers ${you(c.p.pace.quick.who)} in ${wait(c.p.pace.quick.ms)} and ${you(c.p.pace.slow.who)} in ${wait(c.p.pace.slow.ms)}. ${start(you(c.p.pace.slow.who))} should probably not read this.`,
      c => `Reply time for ${you(c.p.pace.quick.who)}: ${wait(c.p.pace.quick.ms)}. For ${you(c.p.pace.slow.who)}: ${wait(c.p.pace.slow.ms)}. There is a list, and ${c.p.pace.slow.who === 0 ? 'you are' : you(c.p.pace.slow.who) + ' is'} at the bottom of it.`,
      c => `${start(you(c.p.pace.slow.who))} ${c.p.pace.slow.who ? 'waits' : 'wait'} ${wait(c.p.pace.slow.ms)} for an answer. ${start(you(c.p.pace.quick.who))} ${c.p.pace.quick.who ? 'gets' : 'get'} one in ${wait(c.p.pace.quick.ms)}. Interesting.`,
      c => `Has a favorite. ${start(you(c.p.pace.quick.who))} ${c.p.pace.quick.who ? 'hears' : 'hear'} back in ${wait(c.p.pace.quick.ms)}. The slowest lane is ${wait(c.p.pace.slow.ms)}, reserved for ${you(c.p.pace.slow.who)}.`] },
    { id: 'onesided', tag: 'people', score: c => { const o = c.crush; return o && o.gave >= 8 && o.gave >= o.got * 1.8 ? Math.min(2.2, .8 + Math.log2(o.gave / (o.got + 1)) * .5) : 0; }, say: [
      c => `Laughed at ${whose(c.crush.who)} texts ${num(c.crush.gave)} times. Got ${num(c.crush.got)} back.`,
      c => `${num(c.crush.gave)} laughs sent to ${you(c.crush.who)}, ${num(c.crush.got)} returned. At some point that's a subscription.`,
      c => `${start(whose(c.crush.who))} best audience: ${num(c.crush.gave)} laughs given, ${num(c.crush.got)} received.`] },
    { id: 'fan', tag: 'people', score: c => c.fan && c.many && c.fan.n >= 8 && c.fan.n / c.p.laughs >= .34 ? .7 + c.fan.n / c.p.laughs : 0, say: [
      c => `${pct(c.fan.n / c.p.laughs)} of ${c.their} laughs come from ${you(c.fan.who)}. Every comic needs one.`,
      c => `Without ${you(c.fan.who)}, ${c.their} laugh count drops from ${num(c.p.laughs)} to ${num(c.p.laughs - c.fan.n)}. Be nice to ${c.fan.who ? you(c.fan.who) : 'your audience of one'}.`] },
    { id: 'unpaid', tag: 'people', like: 'hype', score: c => c.p.given >= 25 && c.p.given >= c.p.got * 1.4 ? Math.min(1.9, .7 + c.p.given / (c.p.got + 1) / 3) : 0, say: [
      c => `Gave out ${num(c.p.given)} reactions and got ${num(c.p.got)} back. Unpaid internship.`,
      c => `${num(c.p.given)} reactions out, ${num(c.p.got)} in. The kindest person here is running at a loss.`] },
    { id: 'surplus', tag: 'people', score: c => c.p.got >= 25 && c.p.got >= c.p.given * 1.7 ? Math.min(1.8, .6 + c.p.got / (c.p.given + 1) / 4) : 0, say: [
      c => `Collected ${num(c.p.got)} reactions and gave back ${num(c.p.given)}. Has never once left a tip.`,
      c => `${num(c.p.got)} reactions received, ${num(c.p.given)} given. Reads the reviews, doesn't write any.`] },

    /* habits */
    { id: 'ownlaugh', tag: 'habit', words: 1, score: c => c.p.ownLaugh >= 3 ? above(c, p => p.ownLaugh, 3, 1.05) + .7 : 0, say: [
      c => `Laughed at ${c.their} own text ${num(c.p.ownLaugh)} times. Somebody had to.`,
      c => `${num(c.p.ownLaugh)} times, the first person to laugh at ${c.their} joke was the person who wrote it.`] },
    { id: 'nudge', tag: 'habit', words: 1, score: c => c.p.nudges >= 2 ? above(c, p => p.nudges, 2) * 1.15 + .5 : 0, say: [
      c => `Has sent a bare "?" or "hello??" ${num(c.p.nudges)} times. Chilling every time.`,
      c => `${num(c.p.nudges)} texts that were just "?" or "hello?". Somebody somewhere was in trouble.`] },
    { id: 'run', tag: 'habit', like: 'double', score: c => c.p.run && c.p.run.n >= 4 && c.p.run.n >= c.best(p => p.run ? p.run.n : 0) ? 1 + Math.min(1, c.p.run.n / 12) : 0, say: [
      c => `Once sent ${num(c.p.run.n)} texts in a row with nobody answering. ${start(when(c.p.run.t))}. A one-person show.`,
      c => `Held the floor for ${num(c.p.run.n)} straight texts on ${when(c.p.run.t)}. No further questions.`] },
    { id: 'gone', tag: 'habit', score: c => c.p.gone && c.p.gone.ms >= 3 * DAY && c.p.gone.missed >= 15 ? Math.min(2, .6 + c.p.gone.missed / 120 + c.p.gone.ms / DAY / 40) : 0, say: [
      c => `Vanished for ${long(c.p.gone.ms)}, missed ${num(c.p.gone.missed)} texts, and strolled back in on ${when(c.p.gone.t)}.`,
      c => `Went dark for ${long(c.p.gone.ms)}. ${num(c.p.gone.missed)} texts went by. Resurfaced ${when(c.p.gone.t)}, no explanation on file.`,
      c => `Longest disappearance: ${long(c.p.gone.ms)} and ${num(c.p.gone.missed)} texts, ending ${when(c.p.gone.t)}. Witness protection is only a theory.`] },
    { id: 'hung', tag: 'habit', words: 1, score: c => above(c, p => p.hung, 3) ? above(c, p => p.hung, 3) + .3 : 0, say: [
      c => `Asked ${num(c.p.hung)} questions that got six hours of silence or more. Still waiting on a couple.`,
      c => `${num(c.p.hung)} of ${c.their} questions killed the chat for hours. One of them was probably important.`] },
    { id: 'late', tag: 'habit', words: 1, score: c => above(c, p => p.late, 5) * 1.1, say: [
      c => `Said some version of "on my way" ${num(c.p.late)} times. We can't confirm how many were sent from the couch.`,
      c => `Claimed to be minutes away ${num(c.p.late)} times. Minutes from what was never specified.`] },
    { id: 'fix', tag: 'habit', words: 1, score: c => above(c, p => p.fixes, 3) * .9, say: [
      c => `Went back to correct ${c.their} own typo ${num(c.p.fixes)} times. Nobody had said anything.`,
      c => `${num(c.p.fixes)} asterisk corrections. Would rather be late than misspelled.`] },
    { id: 'stretch', tag: 'habit', words: 1, score: c => above(c, p => p.stretch, 6) * .7, say: [
      c => `Dragged out a word like thiiiis ${num(c.p.stretch)} times. The keyboard would like a word.`] },
    { id: 'bangs', tag: 'habit', words: 1, score: c => above(c, p => p.bangs, 12) * .85, say: [
      c => `${pct(c.p.bangs / c.p.msgs)} of ${c.their} texts have an exclamation point! Even the logistics!`,
      c => `Used an exclamation point in ${num(c.p.bangs)} texts! Everything is fine! Better than fine!`] },
    { id: 'thumbs', tag: 'habit', score: c => c.p.given >= 15 && c.p.taps[1] / c.p.given >= .34 && c.p.taps[1] / c.p.given >= c.best(p => p.given >= 15 ? p.taps[1] / p.given : 0) ? .7 + c.p.taps[1] / c.p.given : 0, say: [
      c => `${pct(c.p.taps[1] / c.p.given)} of ${c.their} reactions are a thumbs up. Reacts like a regional manager.`] },
    { id: 'boo', tag: 'habit', score: c => above({ ...c, p: c.p }, p => p.taps[2], 3) * 1.1, say: [
      c => `Handed out ${plural(c.p.taps[2], 'thumbs down', 'thumbs down')}. To friends. In writing.`] },
    { id: 'huh', tag: 'habit', score: c => above(c, p => p.taps[5], 4) * .85, say: [
      c => `Reacted with a question mark ${num(c.p.taps[5])} times. Reads every text like it's evidence.`] },
    { id: 'questions', tag: 'habit', words: 1, score: c => above(c, p => p.questions, 15, 1.2) * .9, say: [
      c => `${pct(c.p.questions / c.p.msgs)} of ${c.their} texts are questions. This is a group chat, not a deposition.`,
      c => `Asked ${num(c.p.questions)} questions. Volunteered very little.`] },

    /* time */
    { id: 'night', tag: 'time', like: 'night', score: c => above(c, p => p.nightN, 8), say: [
      c => `${num(c.p.nightN)} texts between midnight and 5 am. Not one of them was urgent.`,
      c => `One in ${every(c.p.nightN, c.p.msgs)} texts goes out after midnight. ${start(c.their)} best thinking, and also this.`] },
    { id: 'early', tag: 'time', score: c => above(c, p => p.early, 8), say: [
      c => `${num(c.p.early)} texts before 8 am. A threat to everyone with their sound on.`,
      c => `Has texted this chat before 8 am ${num(c.p.early)} times. That should need a permit.`] },
    { id: 'office', tag: 'time', score: c => above(c, p => p.office, 30, 1.15) * 1.3, say: [
      c => `Sent ${num(c.p.office)} texts between 9 and 5 on weekdays. Somebody is paying for that.`,
      c => `${pct(c.p.office / c.p.msgs)} of ${c.their} texts happen during work hours. This chat is the job now.`] },
    { id: 'dow', tag: 'time', score: c => { const m = Math.max(...c.p.dow), s = m / c.p.msgs; return c.p.msgs >= 60 && s >= .2 ? .3 + (s - .143) * 7 : 0; }, say: [
      c => `${pct(Math.max(...c.p.dow) / c.p.msgs)} of ${c.their} texts land on a ${c.topDay}. Whatever happens on ${c.topDay}s, this chat hears about it.`,
      c => `Comes alive on ${c.topDay}s: ${num(Math.max(...c.p.dow))} texts. ${c.lowDay}s get ${num(Math.min(...c.p.dow))}.`] },
    { id: 'hour', tag: 'time', score: c => { const s = c.p.hours[c.peak] / c.p.msgs; return c.p.msgs >= 60 && s >= .11 ? .4 + (s - .09) * 9 : 0; }, say: [
      c => `Clocks in at ${hour(c.peak)}. ${pct(c.p.hours[c.peak] / c.p.msgs)} of everything goes out in that one hour.`,
      c => `If it's ${hour(c.peak)}, expect a text. ${num(c.p.hours[c.peak])} of them so far landed in that hour.`] },
    { id: 'am', tag: 'time', words: 1, score: c => { const am = c.p.amNeg / c.p.amN, rest = (c.p.negN - c.p.amNeg) / (c.p.msgs - c.p.amN); return c.p.amNeg >= 6 && c.p.msgs - c.p.amN >= 40 && am >= rest * 1.3 ? .6 + am / (rest + .01) * .4 : 0; }, say: [
      c => `${pct(c.p.amNeg / c.p.amN)} of ${c.their} texts before 11 am are complaints. It's ${pct((c.p.negN - c.p.amNeg) / (c.p.msgs - c.p.amN))} after that. Approach after coffee.`] },
    { id: 'slow', tag: 'time', like: 'slow', score: c => c.p.reply && c.restReply && c.p.reply >= c.restReply * 1.6 && c.p.reply > 5 * 6e4 ? Math.min(2, .6 + Math.log2(c.p.reply / c.restReply) * .6) : 0, say: [
      c => `Usually takes ${wait(c.p.reply)} to answer. ${rest(c, 'manages', 'manage')} in ${wait(c.restReply)}. The phone was in ${c.their} hand.`,
      c => `${wait(c.p.reply)} is a normal wait. ${rest(c, 'takes', 'take')} ${wait(c.restReply)}. "Just saw this" is a lifestyle.`] },
    { id: 'fast', tag: 'time', like: 'fast', score: c => c.p.reply && c.restReply && c.p.reply <= c.restReply / 1.5 ? .8 + Math.min(.7, c.restReply / c.p.reply / 6) : 0, say: [
      c => `Usually answers in ${wait(c.p.reply)}. ${rest(c, 'needs', 'need')} ${wait(c.restReply)}. Has never been away from the phone.`] },

    /* words */
    { id: 'sig', tag: 'word', words: 1, score: c => c.sig[0] ? Math.min(2.1, .7 + c.sig[0].lift / 5) * c.sig[0].mine / (c.sig[0].mine + 4) : 0, say: [
      c => sig(c, w => w.mine === w.n ? `The only one here who says "${w.word}". ${num(w.n)} times, and nobody has joined in.` : `Owns "${w.word}". ${num(w.mine)} of the chat's ${num(w.n)} are ${c.theirs}.`, (w, x) => `Says "${w.word}" about ${x} as often as anyone else here. Would not last a week without it.`),
      c => sig(c, w => `"${start(w.word)}" came up ${num(w.n)} times in this chat. ${w.mine === w.n ? 'Every single one was' : num(w.mine) + ' were'} ${c.theirs}. At this point it's a ringtone.`, (w, x) => `Reaches for "${w.word}" ${x} as often as the rest of the chat. Has other words. Chooses not to use them.`),
      c => sig(c, w => `Take away "${w.word}" and ${num(w.mine)} of ${c.their} texts fall apart.`, (w, x) => `${num(w.mine)} uses of "${w.word}", ${x} the normal rate for this chat.`),
      c => sig(c, w => `${num(w.mine)} uses of "${w.word}". Should be getting royalties.`, (w, x) => `Will find a way to work in "${w.word}". ${num(w.mine)} times and counting.`),
      c => sig(c, w => `Says "${w.word}" so much (${num(w.mine)} times) that it might be a password.`, w => `Keeps "${w.word}" in heavy rotation: ${num(w.mine)} times.`)] },
    { id: 'origin', tag: 'word', words: 1, score: c => c.origin ? 1.1 + Math.min(.7, c.origin.n / 120) : 0, say: [
      c => `First person here to say "${c.origin.word}", on ${when(c.origin.t)}. It has come up ${num(c.origin.n)} times since. This is ${c.their} fault.`,
      c => `Brought "${c.origin.word}" into the chat on ${when(c.origin.t)}. ${num(c.origin.n)} uses later, there's no going back.`] },
    { id: 'emoji', tag: 'word', words: 1, score: c => { const e = c.p.emoji[0]; return e && e[1] >= 6 && e[1] / e[2] >= .3 ? .6 + e[1] / e[2] : 0; }, say: [
      c => `Sent ${num(c.p.emoji[0][1])} of the chat's ${num(c.p.emoji[0][2])} ${c.p.emoji[0][0]}. The main supplier.`,
      c => `${c.p.emoji[0][0]} is basically a signature at this point: ${num(c.p.emoji[0][1])} so far.`,
      c => `If there's a ${c.p.emoji[0][0]}, it's ${pct(c.p.emoji[0][1] / c.p.emoji[0][2])} likely to be ${c.theirs}.`] },
    { id: 'noemoji', tag: 'word', words: 1, score: c => c.p.msgs >= 150 && c.p.emojiAll <= c.p.msgs / 200 && c.others.reduce((s, p) => s + p.emojiAll, 0) > 30 ? 1.3 : 0, say: [
      c => `${c.p.emojiAll ? 'Only ' + plural(c.p.emojiAll, 'emoji', 'emoji') : 'Not one emoji'} in ${num(c.p.msgs)} texts. You just have to guess how that went.`] },
    { id: 'longest', tag: 'word', words: 1, score: c => c.p.longest && c.p.longest.n >= 45 && c.p.longest.n >= c.best(p => p.longest ? p.longest.n : 0) ? 1.5 : 0, say: [
      c => `Wrote the longest text in the chat: ${num(c.p.longest.n)} words on ${when(c.p.longest.t)}. That was a phone call.`] },
    { id: 'wordy', tag: 'word', words: 1, score: c => c.p.msgs >= 30 && c.p.wpm >= c.restWpm * 1.3 ? .5 + c.p.wpm / c.restWpm * .4 : 0, say: [
      c => `Averages ${c.p.wpm.toFixed(1)} words a text. ${rest(c, 'gets', 'get')} by on ${c.restWpm.toFixed(1)}.`] },
    { id: 'ones', tag: 'word', words: 1, score: c => above(c, p => p.ones, 12) * .95, say: [
      c => `${pct(c.p.ones / c.p.msgs)} of ${c.their} texts are one word long. Pays by the letter.`,
      c => `Sent ${num(c.p.ones)} one-word texts. Next.`] },
    { id: 'swears', tag: 'word', words: 1, score: c => above(c, p => p.swears, 5), say: [
      c => `Swears once every ${every(c.p.swears, c.p.msgs)} texts. That's the version for company.`,
      c => `${num(c.p.swears)} texts with a swear in them. The jar would have paid for a trip by now.`] },
    { id: 'clean', tag: 'word', words: 1, score: c => c.p.msgs >= 150 && !c.p.swears && c.others.reduce((s, p) => s + p.swears, 0) >= 15 ? .85 : 0, say: [
      c => `Zero swears in ${num(c.p.msgs)} texts. ${c.many ? 'Everyone else' : start(you(c.others[0].i))}: ${num(c.others.reduce((s, p) => s + p.swears, 0))}.`] },
    { id: 'sorry', tag: 'word', words: 1, score: c => above(c, p => p.sorry, 6), say: [
      c => `One apology every ${every(c.p.sorry, c.p.msgs)} texts. For what, exactly?`,
      c => `Said sorry ${num(c.p.sorry)} times. We'd accept a change in behavior instead.`] },
    { id: 'thanks', tag: 'word', words: 1, score: c => above(c, p => p.thanks, 6) * .75, say: [
      c => `Said thank you ${num(c.p.thanks)} times. Somebody raised ${c.p.i ? 'this one' : 'you'} right.`] },
    { id: 'loves', tag: 'word', words: 1, score: c => above(c, p => p.loves, 6), say: [
      c => `Said "love you" ${num(c.p.loves)} times. ${c.many ? 'Everyone else combined' : start(you(c.others[0].i))}: ${num(c.others.reduce((s, p) => s + p.loves, 0))}.`,
      c => `Good for a "love you" once every ${every(c.p.loves, c.p.msgs)} texts. Has not been told to stop. Should not be.`] },

    /* the big ones from the awards, for anyone the rest didn't catch */
    { id: 'share', tag: 'size', like: 'yap', score: c => c.many && c.p.share >= 1.4 / c.n ? .5 + c.p.share * c.n * .4 : 0, say: [
      c => `A fair share of this chat is ${pct(1 / c.n)}. Sent ${pct(c.p.share)}. Has things to say.`] },
    { id: 'quiet', tag: 'size', like: 'lurk', score: c => c.many && c.p.share <= .55 / c.n ? 1.1 : 0, say: [
      c => `${pct(c.p.share)} of the texts, 100% of the information.`,
      c => `Sent ${num(c.p.msgs)} texts while everyone else sent ${num(c.total - c.p.msgs)}. Could testify.`] },
    { id: 'kill', tag: 'size', like: 'kill', score: c => above(c, p => p.kills, 6), say: [
      c => `The chat went silent for hours right after ${c.their} text ${num(c.p.kills)} times. Could be a coincidence. Isn't.`] },
    { id: 'starts', tag: 'size', like: 'start', score: c => above(c, p => p.starts, 8, 1.15), say: [
      c => `Broke ${num(c.p.starts)} long silences. Take that away and this is a list of phone numbers.`] },
    { id: 'photos', tag: 'size', score: c => above(c, p => p.media, 10), say: [
      c => `Sent ${num(c.p.media)} photos or files. Storage is ${c.p.i ? 'somebody else\'s' : 'everyone else\'s'} problem.`] },
    { id: 'grump', tag: 'size', like: 'hater', words: 1, score: c => above(c, p => p.negN, 10, 1.2), say: [
      c => `One complaint every ${every(c.p.negN, c.p.msgs)} texts. You could set a clock by it.`] },
    { id: 'sun', tag: 'size', like: 'sunny', words: 1, score: c => above(c, p => p.posN, 12, 1.2), say: [
      c => `One nice text in every ${every(c.p.posN, c.p.msgs)}. Suspiciously well adjusted.`] },
    { id: 'plain', tag: 'size', score: c => c.p.msgs >= 20 ? .12 : 0, say: [
      c => `Middle of the pack on almost everything we counted. Either balanced or very careful.`,
      c => `${num(c.p.msgs)} texts and nothing incriminating. We checked twice.`] },

    /* what they go on about */
    topic(0, [(n, c) => `Brought up food in ${num(n)} texts. Every conversation is a route to a snack.`, n => `${num(n)} texts about food. Fed or not, still thinking about it.`]),
    topic(1, [n => `Mentioned being tired or asleep ${num(n)} times. Was awake for all of them.`, n => `${num(n)} texts about sleep. A devoted fan who rarely gets to see it live.`]),
    topic(2, [n => `Brought up work ${num(n)} times. Has not quit once.`, n => `${num(n)} texts about work. This chat is not on the clock.`]),
    topic(3, [n => `${num(n)} mentions of class, exams or homework. Grades not included.`]),
    topic(4, [n => `Brought up money ${num(n)} times. Check your Venmo requests.`]),
    topic(5, [n => `${num(n)} mentions of drinks, bars or hangovers. We're only counting.`]),
    topic(6, [n => `Mentioned the gym or a workout ${num(n)} times. Attendance could not be confirmed.`, n => `${num(n)} gym texts. The gym has no comment.`]),
    topic(7, [n => `Brought up a dog or a cat ${num(n)} times. Correct behavior.`, n => `${num(n)} pet mentions. The animal should have its own bird by now.`]),
    topic(8, [n => `${num(n)} texts about dates, crushes or an ex. The chat is owed a season finale.`], 4),
    topic(9, [n => `Games, movies and shows came up ${num(n)} times. Has seen it. Will tell you.`]),
    topic(10, [n => `${num(n)} texts about flights, traffic or parking. The journey is the whole story.`]),
    topic(11, [n => `Reported on the weather ${num(n)} times. The rest of the chat also has windows.`])
  ];

  // The word each person leans on hardest, compared with everyone else.
  function signature(p, others, vocab, many) {
    const rest = others.reduce((s, o) => s + o.msgs, 0);
    return vocab.filter(v => v.by[p.i] >= 4).map(v => {
      const mine = v.by[p.i], lift = (mine / p.msgs) / ((v.n - mine + .5) / (rest + 20));
      return { word: v.own ? v.text : v.term, own: !!v.own, n: v.n, mine, lift, rank: Math.log2(lift) * Math.sqrt(mine) * (v.own ? .9 : 1) };
    }).filter(v => v.lift >= (many ? 1.8 : 1.5)).sort((a, b) => b.rank - a.rank);
  }

  function build(R) {
    const here = R.people.filter(p => p.msgs > 0), vocab = shownWords(R), out = new Map(), numbersOnly = R.mode === 'numbers';
    const ctx = here.map(p => {
      const others = here.filter(o => o !== p), peak = p.hours.indexOf(Math.max(...p.hours));
      const mid = a => { const s = a.filter(Boolean).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
      const pairs = others.map(o => ({ who: o.i, gave: p.laughsAt[o.i], got: o.laughsAt[p.i] })).sort((a, b) => (b.gave - b.got) - (a.gave - a.got));
      const fans = others.map(o => ({ who: o.i, n: o.laughsAt[p.i] })).sort((a, b) => b.n - a.n);
      // "First to say it" only holds if these dates reach back to the start of the chat, and not in its opening days.
      const firsts = R.whole ? vocab.filter(v => (v.own || v.meaning) && v.first.who === p.i && v.n >= 12 && v.by[p.i] / v.n < .6 && v.by.filter(Boolean).length > 2 && v.first.t > R.first + (R.last - R.first) * .04).sort((a, b) => b.n - a.n) : [];
      return { p, others, n: here.length, many: here.length > 2, total: R.total, peak, topDay: DAYS[p.dow.indexOf(Math.max(...p.dow))], lowDay: DAYS[p.dow.indexOf(Math.min(...p.dow))],
        their: p.i ? 'their' : 'your', theirs: p.i ? 'theirs' : 'yours', best: f => Math.max(...here.map(f)),
        restReply: mid(others.map(o => o.reply)), restWpm: others.reduce((s, o) => s + o.wpm * o.msgs, 0) / Math.max(1, others.reduce((s, o) => s + o.msgs, 0)),
        crush: pairs[0], fan: fans[0], sig: signature(p, others, vocab, here.length > 2), origin: firsts[0] && { word: firsts[0].own ? firsts[0].text : firsts[0].term, t: firsts[0].first.t, n: firsts[0].n } };
    });
    const pool = [];
    for (const c of ctx) {
      out.set(c.p.i, { lines: [], sig: c.sig.slice(0, 5) });
      if (c.p.msgs < 12 || !c.others.length) continue;
      const won = new Set(wonBy(c.p.i).map(a => a.id));
      for (const L of LINES) { if (L.words && numbersOnly) continue; const v = L.score(c); if (v > 0 && Number.isFinite(v)) pool.push({ c, L, v: v * (L.like && won.has(L.like) ? .6 : 1) }); }
    }
    // Hand them out a round at a time, best first, so nobody ends up with only scraps.
    const used = new Map(), usedWords = new Set();
    for (let round = 0; round < 7; round++) {
      const waiting = new Set(ctx.map(c => c.p.i));
      while (waiting.size) {
        let best = null, top = 0;
        for (const q of pool) {
          const i = q.c.p.i, mine = out.get(i).lines, u = used.get(q.L.id) || 0;
          if (!waiting.has(i) || u >= q.L.say.length || mine.some(l => l.id === q.L.id)) continue;
          if (q.L.id === 'plain' && mine.length) continue;
          if (q.L.id === 'sig' && usedWords.has(q.c.sig[0].word)) continue;
          // Don't make the same point about someone twice.
          if (q.L.id === 'sig' && mine.some(l => l.text.toLowerCase().includes(q.c.sig[0].word))) continue;
          if (q.L.tag === 'topic' && mine.some(l => l.id === 'sig') && q.L.say[u](q.c).toLowerCase().includes(q.c.sig[0].word)) continue;
          const v = q.v * .7 ** u * .62 ** mine.filter(l => l.tag === q.L.tag).length;
          if (v > top) { top = v; best = q; }
        }
        if (!best || (round > 2 && top < .3)) break;
        const u = used.get(best.L.id) || 0; used.set(best.L.id, u + 1);
        if (best.L.id === 'sig') usedWords.add(best.c.sig[0].word);
        out.get(best.c.p.i).lines.push({ id: best.L.id, tag: best.L.tag, text: best.L.say[u](best.c) });
        waiting.delete(best.c.p.i);
      }
    }
    return out;
  }
  return { build, LINES };
})();
// The chat's own phrases can hold names, so they only show while names do.
function shownWords(R) { return R.vocab.filter(v => !v.own || S.show === 'names'); }
