/* Every line of award, mode and error copy in one place. */
const AWARDS = {
  plans:  { title: 'Most likely to start the plan', ask: 'Who starts the plans?', v: r => (r.score * 100).toFixed(1), unit: 'Plans started per 100 texts', small: 1, proof: r => `Floated ${plural(r.n, 'plan')} in ${num(r.d)} texts.`, how: 'Counts texts that suggest doing something, like "wyd", "who\'s free saturday" or "would anyone like to come for supper". Ranked per text, so being loud doesn\'t win it.' },
  maybe:  { title: 'Most likely to say maybe', ask: 'Who always says maybe?', v: r => pct(r.score), unit: 'Share of answers that were a maybe', small: 1, proof: r => `Answered ${num(r.d)} plans. ${num(r.n)} of those answers were some kind of maybe.`, how: 'Looks at the first thing each person says after a plan is floated. "Lemme check", "we\'ll see" and "soft yes" all count as maybe.' },
  cancel: { title: 'Most likely to cancel', ask: 'Who bails?', v: r => (r.score * 100).toFixed(1), unit: 'Times cancelled per 100 texts', small: 1, proof: r => `Backed out ${plural(r.n, 'time')}.`, how: 'Counts texts that back out: "can\'t make it anymore", "rain check", "count me out". Ranked per text sent.' },
  down:   { title: 'Always down', ask: 'Who is always down?', v: r => pct(r.score), unit: 'Share of answers that were a yes', small: 1, proof: r => `Said yes to ${num(r.n)} of the ${num(r.d)} plans they answered.`, how: 'The share of plans answered with a yes: "bet", "say less", "omw", "count us in".' },
  clown:  { title: 'Class clown', ask: 'Who gets the laughs?', v: r => (r.score * 100).toFixed(1), unit: 'Laughs per 100 texts', small: 1, proof: r => `Got ${plural(r.n, 'laugh')} out of the group.`, how: 'Counts "haha" reactions, plus any "lmao", "I\'m dead" or skull emoji that lands within three minutes of their text.' },
  sunny:  { title: 'Ray of sunshine', ask: 'Who is the most positive?', v: r => (r.score > 0 ? '+' : '') + (r.score * 100).toFixed(0), unit: 'Mood score, from -100 to 100', proof: r => `${num(r.n)} kind, proud or happy texts.`, how: 'Each text gets a mood score from its words and emoji. This is the highest average. Sarcasm can fool it.' },
  hater:  { title: 'Certified hater', ask: 'Who complains the most?', v: r => (r.score * 100).toFixed(1), unit: 'Complaints per 100 texts', small: 1, proof: r => `${num(r.n)} complaints on record.`, how: 'The biggest share of texts that read as annoyed or grumpy. Texts about illness, loss or a crisis are never counted.' },
  slang:  { title: 'Most chronically online', ask: 'Who is chronically online?', v: r => (r.score * 100).toFixed(1), unit: 'Slang words per 100 texts', small: 1, proof: r => `Used Gen Z slang ${plural(r.n, 'time')}.`, how: 'Counts words from our Gen Z slang list, per text sent.' },
  formal: { title: 'Most likely to sign their texts', ask: 'Who texts like it\'s a letter?', v: r => (r.score * 100).toFixed(1), unit: 'Letter-style texts per 100', small: 1, proof: r => `${num(r.n)} texts with full punctuation, a greeting or a sign-off.`, how: 'Greetings, sign-offs, "..." and "Love, Mom" all count.' },
  yap:    { title: 'Biggest yapper', ask: 'Who talks the most?', v: r => pct(r.n / Math.max(1, r.d)), unit: 'Share of the chat', proof: r => `${num(r.n)} texts. That's ${pct(r.n / Math.max(1, r.d))} of the whole chat.`, how: 'Most texts sent. That is the entire test.' },
  night:  { title: 'Night owl', ask: 'Who is up at 3 am?', v: r => pct(r.score), unit: 'Share of texts sent after midnight', small: 1, proof: r => `${num(r.n)} texts sent between midnight and 5 am.`, how: 'The share of each person\'s texts sent between midnight and 5 am, in your time zone.' },
  start:  { title: 'Most likely to revive the chat', ask: 'Who brings the chat back to life?', v: r => plural(r.n, 'time'), unit: 'Times they broke the silence', proof: r => `Broke the silence ${plural(r.n, 'time')}.`, how: 'Counts the first text after six or more hours of quiet.' },
  kill:   { title: 'Most likely to kill the chat', ask: 'Who kills the chat?', v: r => (r.score * 100).toFixed(1), unit: 'Last words per 100 texts', small: 1, proof: r => `Had the last word before a long silence ${plural(r.n, 'time')}.`, how: 'Counts the last text before six or more hours of quiet, per text sent.' },
  double: { title: 'Most likely to double text', ask: 'Who double texts?', v: r => (r.score * 100).toFixed(1), unit: 'Double texts per 100 texts', small: 1, proof: r => `Double texted ${plural(r.n, 'time')}.`, how: 'Counts runs of two or more texts in a row, per text sent.' },
  slow:   { title: 'Most likely to leave you on read', ask: 'Who takes forever to reply?', v: r => wait(r.n), unit: 'Usual time to reply', proof: r => `Usually takes ${wait(r.n)} to answer.`, how: 'The middle reply time. Half their replies are faster than this and half are slower.' },
  fast:   { title: 'Fastest thumbs', ask: 'Who replies the fastest?', v: r => wait(r.n), unit: 'Usual time to reply', proof: r => `Usually answers in ${wait(r.n)}.`, how: 'The middle reply time. Half their replies are faster than this and half are slower.' },
  hype:   { title: 'Biggest hype person', ask: 'Who reacts to everything?', v: r => pct(r.score), unit: 'Reactions given, per text the others sent', small: 1, proof: r => `Handed out ${plural(r.n, 'reaction')}.`, how: 'Hearts, thumbs up, haha and !! given to other people\'s texts.' },
  caps:   { title: 'MOST LIKELY TO SHOUT', ask: 'WHO TYPES LIKE THIS?', v: r => (r.score * 100).toFixed(1), unit: 'All caps texts per 100', small: 1, proof: r => `Went all caps ${plural(r.n, 'time')}.`, how: 'Counts texts written entirely in capitals, per text sent.' },
  lurk:   { title: 'Most likely to lurk', ask: 'Who reads and says nothing?', v: r => plural(r.n, 'text'), unit: 'Texts sent', proof: r => `${plural(r.n, 'text')} total. They saw everything.`, how: 'Fewest texts sent, among people who said at least something.' }
};
const SMALL = ' People with only a few texts are nudged toward the group average, so a tiny sample can\'t win.';
const AWARD_ORDER = ['plans', 'maybe', 'cancel', 'down', 'clown', 'hater', 'sunny', 'yap', 'kill', 'slang', 'slow', 'night', 'double', 'start', 'hype', 'formal', 'fast', 'caps', 'lurk'];

const MODES = {
  numbers: { name: 'Just the numbers', line: 'Who texted and when. It never opens a single text.', tag: 'most private',
    list: [[1, 'Who sent it and when'], [1, 'Reactions, and whether there was a photo'], [0, 'Never reads the words'], [0, 'No mood, plans or slang awards']] },
  gist: { name: 'The gist', line: 'Reads each text once, scores it, forgets it.', tag: 'our pick',
    list: [[1, 'Everything in Just the numbers'], [1, 'Reads words to score mood, plans and slang'], [0, 'Texts are never kept or shown'], [0, 'No quotes']] },
  receipts: { name: 'Receipts', line: 'The gist, plus short quotes as proof.', tag: 'most fun, least private',
    list: [[1, 'Everything in The gist'], [1, 'Keeps a few short quotes until you close the tab'], [0, 'Phone numbers, emails and links are blanked out'], [0, 'Never quotes texts about illness, loss or a crisis']] }
};

const ERRORS = {
  'not-sqlite': 'That isn\'t a Messages file. Look for one called chat.db (Mac) or the long file name starting 3d0d7e5f (iPhone backup).',
  damaged: 'That file looks incomplete. Quit Messages, make a fresh copy, and try the copy.',
  encoding: 'That database is saved in a format this app can\'t read.',
  'no-table': 'That\'s a database, but not a Messages one. Look for chat.db or the file starting 3d0d7e5f.',
  'not-messages': 'That\'s a database, but not a Messages one. Look for chat.db or the file starting 3d0d7e5f.',
  empty: 'We opened it, but there are no chats inside. On a Mac, check that Messages is signed in and finished syncing.',
  unknown: 'Something in that file confused the reader, so it stopped. Nothing left your computer. Try a fresh copy.',
  'too-big': 'That chat has more than 15 people. Pick a smaller one.',
  gate: 'A safety check stopped the results because they held text that shouldn\'t leave the reader. Try Just the numbers.'
};
