/* Reads one message and returns numbers about it. No network.
 *
 * Mood comes from the model in mood.js. The slang list below adds what the model is too old to
 * know ("cooked", "bussin", "ate that"). Plans, cancelling and the rest are phrase matching.
 * It will not reliably catch sarcasm, and the app says so.
 */
const PD_LEX = (() => {
  // term | generation (z = Gen Z, m = Millennial, x = older) | mood -3..3 | what it means (a note for whoever edits this list, never shown)
  const SLANG_SRC = `
lowkey|z|0|kind of, quietly
highkey|z|0|very, openly
no cap|z|0.5|not lying
cap|z|-0.5|a lie
bet|z|1|okay, deal
fr|z|0|for real
frfr|z|0|for real, truly
ong|z|0|on god, I swear
ngl|z|0|not going to lie
tbh|m|0|to be honest
bffr|z|-0.5|be for real
slay|z|2|did it brilliantly
ate|z|1.5|did it perfectly
ate that|z|2|did it perfectly
left no crumbs|z|2|did it perfectly
mid|z|-1.5|mediocre
cooked|z|-1.5|in trouble, done for
let him cook|z|1|let them do their thing
let her cook|z|1|let them do their thing
rizz|z|1|charm
delulu|z|-0.3|delusional, often happily
the ick|z|-1.5|sudden loss of attraction
ick|z|-1.5|sudden loss of attraction
aura|z|0.5|coolness, scored in points
crash out|z|-1.5|lose your temper completely
crashing out|z|-1.5|losing your temper completely
locked in|z|1|fully focused
lock in|z|0.5|focus
goated|z|2|the greatest
bussin|z|2|delicious
litty|z|1.8|really fun, exciting
sus|z|-0.8|suspicious
its giving|z|0|it has the energy of
understood the assignment|z|2|nailed it
hits different|z|1.5|feels special
main character|z|0.3|acting like the star
touch grass|z|-1|go outside
rent free|z|0|stuck in my head
say less|z|1.2|I'm in, no need to explain
pull up|z|0.6|come over
yap|z|-0.2|talk a lot
yapping|z|-0.2|talking a lot
bestie|z|1|friend
bruh|z|-0.3|come on, really
unc|z|-0.2|someone acting old
npc|z|-0.8|person with no original thought
beige flag|z|-0.2|an odd but harmless trait
red flag|z|-1.5|a warning sign
green flag|z|1.5|a good sign
situationship|z|-0.3|undefined romance
girl dinner|z|0.6|snacks as a meal
gatekeep|z|-0.6|keep a good thing secret
glow up|z|1.5|a big improvement
periodt|z|0.6|end of discussion
snatched|z|1.3|looking great
drip|z|1|great outfit
finna|z|0|about to
tryna|z|0|trying to
wyd|z|0.2|what are you doing
wya|z|0.2|where are you
hmu|m|0.4|message me
idgaf|z|-0.8|I do not care
smh|m|-0.8|shaking my head
istg|z|-0.5|I swear to god
iykyk|z|0.4|if you know, you know
gng|z|0.3|gang, friends
ts|z|0|this, or this stuff
pmo|z|-1.3|makes me angry
glazing|z|-0.6|overpraising
skibidi|z|0|nonsense word, use with care
sigma|z|0.3|lone wolf, mostly a joke
gyat|z|0.3|wow
ohio|z|-0.4|weird
chopped|z|-1.5|ugly
clocked|z|0.3|noticed, called out
clock it|z|0.3|notice it, call it out
diva|z|0.4|icon
the move|z|0.3|the plan
lol|m|0.6|laughing
lmao|m|1|laughing hard
lmfao|m|1.1|laughing very hard
rofl|m|1|rolling on the floor laughing
omg|m|0.3|oh my god
omw|m|0.5|on my way
brb|m|0|be right back
ttyl|m|0.2|talk to you later
idk|m|-0.1|I don't know
imo|m|0|in my opinion
fomo|m|-0.6|fear of missing out
yolo|m|0.8|you only live once
adulting|m|-0.3|doing grown-up chores
epic|m|1.5|great
awkward|m|-0.8|uncomfortable
hangry|m|-0.8|hungry and cross
bae|m|1|partner
savage|m|0.4|ruthless, admiringly
fml|m|-1.6|having a terrible time
tgif|m|1.2|thank god it's Friday
squad|m|0.6|friend group
goals|m|1|something to aspire to
salty|m|-1|bitter
shade|m|-0.8|a subtle insult
woke up like this|m|0.6|effortless
i cant even|m|-0.2|overwhelmed
all the feels|m|0.6|emotional
doggo|m|1|dog
groovy|x|1.5|excellent
swell|x|1.5|very good
golly|x|0.4|wow
goodness|x|0.3|wow
good grief|x|-0.6|how exasperating
heavens|x|0.2|wow
darn|x|-0.8|a polite swear
bummer|x|-1.2|a disappointment
peachy|x|1.3|just fine
far out|x|1.3|amazing
gee|x|0.2|wow
rad|x|1.5|excellent
hunky dory|x|1.3|all fine
kiddo|x|1|young one, fondly
supper|x|0.2|dinner
whippersnapper|x|-0.3|cheeky young person
knock on wood|x|0.2|hoping luck holds
take care|x|1|goodbye, warmly
god bless|x|1.3|goodbye, warmly
xoxo|x|1.6|hugs and kisses
fyi|x|0|for your information
asap|x|-0.2|as soon as possible
cool beans|x|1.2|great
holy cow|x|0.6|wow
for petes sake|x|-1|how exasperating
hang in there|x|0.8|keep going
right on|x|1.2|yes, agreed
nifty|x|1.3|clever, useful`;

  const NOT = new Set('not no never dont doesnt didnt isnt wasnt arent werent cant couldnt wont wouldnt aint without hardly barely'.split(' '));

  const slang = [], single = new Map(), multi = new Map();
  for (const line of SLANG_SRC.trim().split('\n')) {
    const [term, gen, mood] = line.split('|');
    const id = slang.push({ term, gen, mood: +mood }) - 1;
    (term.includes(' ') ? multi : single).set(term, id);
  }
  const multiRe = new RegExp('(?<![a-z])(?:' + [...multi.keys()].sort((a, b) => b.length - a.length).join('|') + ')(?![a-z])', 'g');

  // Newer slang nudges the score most. The model has met more of the older words.
  const nudge = id => slang[id].mood * (slang[id].gen === 'z' ? 1.2 : 0.6);
  // Sayings that mean the opposite of what their words suggest, and one-word replies that carry no mood at all.
  const PRAISE = /\b(?:is|was|its|thats) (?:so |straight |actually |absolute )?fire\b|\b(?:this|that|it)(?: \w+)? (?:is|was) (?:so )?sick\b|\bthats (?:so )?sick\b|\bnot (?:too |that |half )?bad\b|\bobsessed\b(?! with (?:himself|herself|themselves))/;
  const JOKING = /\bim (?:dead|crying|screaming|weak)\b(?! (?:tired|serious|inside|broke))/, PLAIN = /^(?:o?k|kk|okay|yes|yeah|yea|yep|yup|sure|no|nah|nope|idk|maybe|same)[\s!?]*$/;

  const emojiRe = /\p{Extended_Pictographic}/gu;

  // ---- What people say around plans ----------------------------------------------
  const DO = '(?:go|going|get|getting|grab|do|hang|eat|meet|see|watch|play|come|hit|try|cook|bbq|grill|dinner|supper|lunch|brunch|breakfast|drinks?|coffee|boba|movie|movies|beach|bowling|karaoke|trivia|road ?trip|hike|gym|pregame|party|sushi|tacos|ramen|pizza|concert|visit|celebrate)';
  const WHEN = '(?:tonight|tonite|tn|tmrw|tmr|tomorrow|today|later|this weekend|weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)day|fri|sat|after work|after class|at \\d)';
  const re = (s) => new RegExp(s, 'i');
  const PLAN = [
    re(`\\bwho(?:s|se| is| all| wants| else)?\\b.{0,14}\\b(?:down|free|around|tryna|in for|up for|want)\\b`),
    re(`\\b(?:anyone|anybody|yall|you all|you guys|u guys|everyone|u|you|we)\\b.{0,12}\\b(?:down|free|up for|wanna|want to|tryna|around)\\b.{0,30}(?:\\?|${WHEN}|${DO})`),
    re(`^(?:yo |hey |ok |okay )*(?:wyd|wya|wyd2)\\b`), re(`\\bwyd\\b.{0,12}${WHEN}`),
    re(`\\b(?:should we|we should|shall we|can we|could we|lets|let us)\\b.{0,24}\\b${DO}\\b`),
    re(`\\b(?:wanna|want to|tryna|care to|would (?:you|anyone|everyone|you all) (?:like|love) to)\\b.{0,24}\\b${DO}\\b`),
    re(`\\b(?:whats the move|what is the move|move tonight|link up|pull up to|plans (?:for )?${WHEN})`),
    re(`\\b(?:how about|what about|thinking)\\b.{0,20}\\b(?:dinner|supper|lunch|brunch|drinks|coffee|movie|beach|${WHEN})\\b`),
    re(`^(?:dinner|supper|lunch|brunch|drinks|coffee|boba|movie|beach|bowling|karaoke|trivia|tacos|sushi|ramen|pizza|gym)\\b.{0,24}\\?`),
    re(`\\bplease (?:come|join us)\\b`)
  ];
  const MAYBE = re(`\\b(?:maybe|mayb|perhaps|possibly|prob(?:ably)? not sure|ill see|well see|we will see|i will see|let me (?:check|see|look at)|lemme (?:check|see)|lmk|let you know|might (?:be able|be down|come|go|make|join|swing)|not sure (?:if|yet|i)|idk if i|tentative(?:ly)?|tbd|depends|if i finish|ill try|i will try|soft yes)\\b`);
  const CANCEL = re(`\\b(?:cant make it|cannot make it|can no longer|have to (?:cancel|bail|reschedule|skip|pass)|gotta (?:cancel|bail|reschedule|skip)|need to (?:cancel|reschedule)|(?:gonna|going to) (?:bail|have to pass|pass|skip|sit this)|rain ?check|(?:something|smth|sth|smt) came up|not (?:gonna|going to) make it|wont (?:make it|be able)|will not be able|im bailing|count me out|too tired to|not feeling (?:up to|it)|under the weather|postpone|flaking|im out sorry|im (?:actually )?so sorry but)\\b`);
  const DOWN = re(`(?:\\b(?:im|i am|so+|always|were|super|hella) (?:so+ |always |very )?down\\b|^down\\b|\\bbet\\b|\\bim in\\b|\\bcount (?:me|us) in\\b|\\bsay less\\b|\\bomw\\b|\\bon my way\\b|\\blets (?:do it|goo?)(?=\\s*(?:$|[^a-z\\s]))|\\bsounds (?:good|great|lovely|perfect|wonderful|like a plan|fun)\\b|\\b(?:id|i would|wed|we would) love to\\b|\\b(?:ill|well|i will|we will) be there\\b|\\bwouldnt miss it\\b|\\bim there\\b|\\bpulling up\\b)`);
  const LAUGH = /\b(?:l+o+l+|lmf?ao+|rofl|(?:ha){2,}h?|(?:he){2,}|(?:ja){2,}|(?:je){2,}|im dead|im crying|im screaming|im weak)\b|😂|🤣|💀|😹|😭|ㅋㅋ|ㅎㅎ|哈哈/i;
  // Missing someone isn't a complaint about them.
  const SWEET = /\b(?:(?:love|luv|miss) (?:you|u|ya|yall)|ily|ilysm|proud of (?:you|u)|thinking (?:of|about) (?:you|u)|te (?:quiero|amo|extrano))\b/, SOUR = /\b(?:dont|didnt|never|not|stop|hate|wont)\b/;
  const BROKEN = re(`\\b(?:wi ?fi|internet|servers?|(?:web)?sites?|apps?|network|power|systems?|signal|service|elevators?|lifts?|escalators?|printers?|zoom|stock|market|prices?|sales?) (?:is |are |was |were |went |been |be |goes )?(?:\\w+ )?down\\b`);   // things that stop working, not people who say yes
  const LINKS = /https?:\/\/\S+|\bwww\.\S+|\b[\w-]{1,60}\.[a-z]{2,10}\/\S*/gi;
  const HEAVY = re(`\\b(?:hospital|funeral|passed away|died|death|cancer|chemo|biops\\w*|miscarriage|suicid\\w*|self harm|overdose|abuse\\w*|assault\\w*|divorce\\w*|diagnos\\w*|surgery|icu|grief|grieving|rehab|relapse\\w*|panic attack|laid off|evict\\w*|rest in peace|condolences|pregnan\\w*|kill(?:ing|ed)? (?:my|him|her|your|our|them)sel\\w*|kms|kys|(?:want|wanna|going|gonna) (?:to )?die|(?:is|was|are|were|be) dying|dying (?:of|from)|hiv|aids|std|stis?|abortions?|rap(?:ed?|ist|ing)|molest\\w*|overdos\\w*|stroke|heart attack|seizures?|coma|tumou?rs?|dementia|alzheimers?|hospice|life support|anti ?depress\\w*|depress\\w*|bipolar|schizo\\w*|stillb\\w*|miscarr\\w*|restraining order)\\b`);
  const SMS_TAP = /^(?:Loved|Liked|Disliked|Laughed at|Emphasized|Questioned|Reacted .{1,8} to) [“"]/;
  const SIGNOFF = re(`(?:^|\\s)(?:love|xoxo|hugs|best|sincerely|from),? (?:mom|dad|grandma|grandpa|nana|papa|aunt \\w+|uncle \\w+|your (?:mother|father))\\b|\\blove,? (?!(?:you|u|ya|yall|it|this|that|these|those|him|her|them|me|us)\\b)\\w+ ?$`);

  // Flags, packed into one number per message.
  const F = { PLAN: 1, MAYBE: 2, CANCEL: 4, DOWN: 8, LAUGH: 16, HEAVY: 32, CAPS: 64, FORMAL: 128, QUESTION: 256, LINK: 512, GRIPE: 1024, UNREAD: 2048, SWEET: 4096 };

  const squash = s => s.replace(/([a-z])\1{2,}/g, '$1$1');

  /* The mood model and the phrase lists only know English. For anything else they'd be guessing, so this checks
   * how many of a text's words are ones we know. Below that line the words don't count toward mood, only the emoji do. */
  const wordRe = /[\p{L}\p{M}]+/gu, DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
  const knows = w => /^[a-z]+$/.test(w) && (w.length === 1 || PD_MOOD.id(w) !== undefined || single.has(w) || extraAt.has(w) || /^(?:(?:ha)+h?|a+h+|u+g+h+|o+h+|a+w+|m+|h+m+)$/.test(w));
  function foreign(all) {
    if (!all.length) return false;
    let n = 0; for (const w of all) if (once(known, w, knows)) n++;
    // One odd word on its own is usually a name or a typo, unless it's in another alphabet.
    return all.length < 3 ? n === 0 && (all.length === 2 || !/^[a-z]+$/.test(all[0])) : n / all.length < 0.6;
  }

  // Chats repeat themselves ("lol", "omw", "ok"), so a short text is only worked out once per chat, and so is each word. Emptied as soon as the chat is read.
  const seen = new Map(), known = new Map(), clouded = new Map(), once = (at, w, f) => { let v = at.get(w); if (v === undefined) { v = f(w); if (at.size < 60000) at.set(w, v); } return v; };
  function read(text) {
    if (text.length > 48) return work(text);
    let r = seen.get(text);
    if (!r) { r = work(text); if (seen.size < 20000) seen.set(text, r); }
    return r;
  }
  function work(text) {
    const raw = text;
    const basic = !/[^\x00-\x7f]/.test(raw);   // plain keyboard letters only, so the checks for other alphabets and emoji can be skipped
    const plain = (basic ? raw.replace(/`/g, "'") : raw.normalize('NFKC').replace(/[\u2018\u2019\u02BC`]/g, "'")).replace(LINKS, ' ');
    const flat = plain.replace(/'/g, '');
    const low = squash(flat.toLowerCase());
    const toks = low.match(/[a-z]+/g) || [], all = basic ? toks : low.match(wordRe) || [], unread = foreign(all);
    let flags = unread ? F.UNREAD : 0, hint = 0;
    const slangIds = [];

    for (const m of low.matchAll(multiRe)) { const id = multi.get(m[0]); slangIds.push(id); hint += nudge(id); }
    // A phrase like "ate that" counts once, so its words are not read again on their own.
    const rest = slangIds.length ? low.replace(multiRe, ' ').match(/[a-z]+/g) || [] : toks;
    let notFor = 0;
    for (let i = 0; i < rest.length; i++) {
      let w = rest[i];
      let id = single.get(w);
      // Stretched words: "littyyy" loses only its tail first, so the double t survives, then every double letter goes.
      if (id === undefined && w.length > 3) { const one = [w.replace(/([a-z])\1+$/, '$1'), w.replace(/([a-z])\1+/g, '$1')].find(x => single.has(x)); if (one) { w = one; id = single.get(one); } }
      // "ate" is only slang when it is not about food, "cap" and "ts" only on their own terms.
      if (id !== undefined && (w === 'ate') && !/\bate(?: that)?\s*$|\b(?:she|he|they|you|u) ate\b(?! (?:the|a|my|at|some|all|too|breakfast|lunch|dinner))/.test(low)) id = undefined;
      if (id !== undefined && (w === 'swell' || w === 'goals' || w === 'shade') && toks.length > 8) id = undefined;
      if (id !== undefined) { slangIds.push(id); hint += nudge(id) * (notFor > 0 ? -0.7 : 1); }
      if (NOT.has(w)) notFor = 3; else notFor--;
    }
    const emojis = !basic && plain.match(emojiRe) || [], bits = PD_MOOD.split(raw), heard = unread ? emojis.length ? bits.filter(b => !/^[a-z<\d]/.test(b)) : [] : bits;
    let mood = 0;
    if (PRAISE.test(low)) hint += 2;
    if (JOKING.test(low)) hint += 1.5; else if (LAUGH.test(low)) hint += 0.8;
    if (SWEET.test(low) && !SOUR.test(low)) { flags |= F.SWEET; hint += 2.5; }
    if (heard.length && !PLAIN.test(low)) {
      const [bad, flat, good, gripe] = PD_MOOD.score(heard), neither = flat - Math.abs(hint) / 2, b = bad - hint, g = good + hint, e = [b, neither, g].map(Math.exp), all = e[0] + e[1] + e[2];
      // Plain texts count as neither, so they stay at exactly 0.
      if (Math.max(b, g) > neither) mood = (e[2] - e[0]) / all;
      if (gripe - hint > PD_MOOD.cut() && g < Math.max(b, neither)) flags |= F.GRIPE;
    }
    if (/^(?:k|ok|okay|fine|sure|whatever)\.$/i.test(raw.trim())) { mood = -0.5; flags |= F.GRIPE; }

    if (PLAN.some(r => r.test(low))) flags |= F.PLAN;
    if (MAYBE.test(low)) flags |= F.MAYBE;
    if (CANCEL.test(low)) { flags |= F.CANCEL; flags &= ~F.PLAN; }
    if (DOWN.test(low) && !BROKEN.test(low) && !/\?/.test(raw)) flags |= F.DOWN;
    if ((flags & F.PLAN) && (flags & F.DOWN) && !/\?/.test(raw)) flags &= ~F.PLAN;
    if (LAUGH.test(low)) flags |= F.LAUGH;
    if (HEAVY.test(low)) flags |= F.HEAVY;
    if (/\?/.test(raw)) flags |= F.QUESTION;
    if (/https?:\/\//i.test(raw)) flags |= F.LINK;
    if (!/[a-z]/.test(flat) && flat.replace(/[^A-Z]/g, '').length >= 6) flags |= F.CAPS;
    // Texts written like a letter: signed, trailing dots, or a capital and a full stop.
    if (SIGNOFF.test(low) || /\w\.{3,}|…/.test(raw) || (/^[A-Z]/.test(raw.trim()) && /[a-z]\.\s*$/.test(raw) && toks.length >= 3)) flags |= F.FORMAL;

    if (flags & F.HEAVY) { mood = 0; flags &= ~F.GRIPE; }
    if (flags & F.CANCEL) flags &= ~F.GRIPE;   // backing out has its own award. It isn't a complaint
    let words = all.length; if (!basic) for (const w of all) if (DENSE.test(w)) words += Math.ceil(w.length / 2) - 1;   // no spaces between words in these
    return { mood, flags, bits, words, slang: slangIds, emojis };
  }

  /* Quotes are only ever kept in "Receipts" mode, and only after this. */
  const SECRET = /\b(?:pass ?(?:word|code)|pin (?:is|number)|ssn|social security|verification|one.?time|otp|routing|account number|cvv|venmo|zelle|cash ?app|salary|address|(?:door|gate|entry|access|security|sort) code|code is|passport|iban|(?:credit|debit) card|card number|log ?in)\b/i;
  /* A number that stands for a short text, so two people sending the same thing at once can be spotted without keeping
   * the text. 0 means it's too short, or something everybody says at the same moment. */
  const CHORUS = /^(?:happy|merry|congrat|good (?:morning|night|luck)|goodnight|gm|gn|ha|lol|lmao|omg|yes|no|ok|thank)/;
  const twin = (r, text) => r.twin !== undefined ? r.twin : r.twin = fingerprint(text);
  function fingerprint(text) {
    if (text.length > 60 || text.length < 7) return 0;
    let n = 2166136261 | 0, size = 0, gap = false, split = false;
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c > 127) return slowprint(text);
      if (c > 64 && c < 91) c += 32;
      if (!(c > 96 && c < 123 || c > 47 && c < 58)) { gap = size > 0; continue; }
      if (gap) { n = Math.imul(n ^ 32, 16777619); size++; gap = false; split = true; }
      n = Math.imul(n ^ c, 16777619); size++;
    }
    return size < 7 || !split || CHORUS.test(text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trimStart()) ? 0 : n >>> 0 || 1;
  }
  // The same thing for texts with accents, emoji or another alphabet.
  function slowprint(text) {
    const s = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (s.length < 7 || !s.includes(' ') || CHORUS.test(s)) return 0;
    let n = 2166136261; for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619) >>> 0;
    return n || 1;
  }
  // Emails, web addresses, street addresses and long numbers. A text with any of these isn't quoted at all.
  const PRIVATE = [/@/, /\bwww\.|[\p{L}\d]\.[a-z]{2,10}[\/?:]\S|[\p{L}\d]\.(?:com|net|org|io|co|us|uk|gov|edu|app|me|ly|gg|tv|link|ai|dev)\b/iu, /\p{Nd}{4,}/u, /\p{Nd}(?:[^\p{L}\p{Nd}]{0,3}\p{Nd}){6,}/u,
    /\b\d{1,5} (?:[a-z]\w{0,30} ){1,3}(?:st|street|ave|avenue|rd|road|blvd|ln|lane|dr|drive|ct|court|way|pl|place)\b/i];
  function quotable(text, flags) {
    if (flags & (F.HEAVY | F.LINK | F.UNREAD)) return null;   // if we can't read it, we can't know it isn't bad news
    if (SECRET.test(text) || PRIVATE.some(r => r.test(text))) return null;
    const s = text.replace(/\s+/g, ' ').trim();
    if (s.length < 3) return null;
    return s.length > 110 ? s.slice(0, 107).trimEnd() + '…' : s;
  }

  /* Words for the word clouds. A word only counts if it's on the app's own list: the common words the
   * mood model learned, plus the slang above and the extra words below. Filler is left out. So are texts about illness, loss or a
   * crisis, and texts that look like they hold a password or an address. What comes back is one number
   * per word, sorted, so the order they were said in is gone. */
  const FILLER = new Set(`the and for you your yours youre youll youve youd that thats this these those with was were are arent isnt wasnt but not have has had havent hasnt havnt having its itll she her hers shes him his hes they them their theyre theyll theyve theyd our ours ourselves
    what whats when where wheres which who whos whom why how hows all any anything anyone some something someone every everything each few more most much many other others another such only own same than then there theres here heres too very can cant cannot could couldnt will wont would wouldnt should shouldnt shall may might must
    did didnt does doesnt dont doing done got get gets getting gotta gonna going goes went gone wanna want wants wanted let lets like just also even ever still yet already about above after again against because been before being below between both down during from further into off once out over through under until while with without
    about around back well really one two way ive ill ima ims were weve wed now him yes yeah yep yup nope okay sure see saw seen say says said saying tell told know knew known think thought thinking thing things make makes made making take takes took come comes came coming put use used need needs needed look looks looking lot lots bit kind sort maybe actually probably though tho through anyway else
    per via etc mine myself yourself himself herself itself themselves upon since thru nor yall gon aint isn don didn doesn wasn couldn wouldn shouldn hasn haven aren amp name religion ones cuz cause ok kk ya yea ye oh ohh ah uh um hmm mm hey hi hello right good time day today`.split(/\s+/));
  // Slang and chat words the model never learned. They only count toward the word clouds: no mood, no awards.
  // Two-letter words only count if they're here. To add a word, put it anywhere in this list and rebuild.
  const EXTRA = `af ez gg np tf yo ew ggs
    batched batches broski brodie bruv bruva homies cuh blud jit shorty girlie girlies gurl gworl babes bub bois kween bffs pookie pooks
    vibing vibey vibed gassed juiced chuffed knackered faded zooted plastered hammered tipsy sloshed boozy pregaming rager func kickback darty afters sesh hangy
    bougie boujee bougee bussing ratchet yeet yeeted yee yeehaw yuh yessir yessirski yurr ayo wassup wsg wsp hbu wbu nbd lmk ily ilysm tysm fyp ootd obv obvi obvs deff deadass ded fasho icl jking tmi bts innit wagwan peng hecka lowk highk lowkenuinely
    simp simping ghosting flake flaky flaking cuffed cuffing hookup rizzler rizzed rizzing rizzy looksmaxxing maxxing mogged mogging mog mewing fanum gooning gooner edging
    cooks devoured cunty mothering slayed slaying slays purr thicc baddie hottie zaddy hawt bodied lewk shooketh snatch girlboss girlbossing gaslight gaslighting solulu trululu icks icky eww bleh crine
    whack mids cheugy fishy dogwater crusty dusty musty moist fax slaps slapped banger bangers bop bops spill beefing opp opps snitch clout flexing drippy swaggy steeze crispy crisp racks guap moolah dipping dipped pullup tuff tapped sauced saucy
    lfg lesgo lessgo letsgo dub dubs clutched tryhard rekt pwned glazed glaze glazer yapper yapped yaps yapathon crashout tweaking tweakin tweaked trippin buggin bugging wilding wildin wylin cray bonkers unhinged feral menace goblin gremlin goober bozo dummy dingus doofus dork sped degen degens degenerate
    larp larping brainrot rot rotting bedrotting doomscrolling lockedin sixseven huzz bruzz chuzz chud bih biatch biotch thot capping capper receipts poggers pog copium coping seethe ratio ratioed memed preppy performative matcha labubu clanker slop gurt sybau ijbol touchgrass fein feining feen fiend fiending
    deets brekkie bev bevs brewski brewskis zyn zyns vape bong edibles munchies sando`.split(/\s+/);
  const extraAt = new Map(EXTRA.map((w, i) => [w, i]));
  const EXTRA_AT = 20000, SLANG_AT = 30000;   // ids from 30000 up are slang terms, from 20000 up are extra words, below are the model's words
  function cloudIds(r, text) { return r.cloud !== undefined ? r.cloud : r.cloud = findCloud(r, text); }
  function findCloud(r, text) {
    if (r.flags & F.HEAVY || SECRET.test(text)) return null;
    const ids = [], used = r.slang.length ? new Set() : null, add = id => { if (id && !ids.includes(id)) ids.push(id); };
    for (const s of r.slang) { add(SLANG_AT + s); for (const w of slang[s].term.split(' ')) used.add(w); }
    // In another language, a piece of a word can look like an English one ("ana" in "mañana"), so only slang counts there.
    if (!(r.flags & F.UNREAD)) for (const w of r.bits) if (!used || !used.has(w)) add(once(clouded, w, wordId));
    return ids.length ? Uint16Array.from(ids).sort() : null;
  }
  // The number for one word, or 0 if it doesn't belong in a cloud.
  function wordId(w) {
    const known = PD_MOOD.id(w);
    const x = extraAt.get(w) ?? (w.length > 3 && !known && !single.has(w) ? extraAt.get(w.replace(/([a-z])\1$/, '$1')) : undefined);   // "bangerrr" is "banger"
    if (x !== undefined) return EXTRA_AT + x;
    return /^[a-z]{3,}$/.test(w) && !FILLER.has(w) && known && !single.has(w) ? known : 0;
  }
  const cloudWord = id => id >= SLANG_AT ? slang[id - SLANG_AT].term : id >= EXTRA_AT ? EXTRA[id - EXTRA_AT] : PD_MOOD.words()[id - 1];

  return { read, forget: () => { seen.clear(); known.clear(); clouded.clear(); }, quotable, cloudIds, cloudWord, twin, F, slang, extra: EXTRA, SMS_TAP };
})();
