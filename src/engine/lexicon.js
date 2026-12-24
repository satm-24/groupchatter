/* Reads one message and returns numbers about it. No network, no AI model.
 *
 * Mood is a word-and-emoji score. It handles slang flips ("sick", "dead 💀"), negation
 * ("not bad"), boosters ("lowkey", "so") and stretched words ("sooooo"). It will not
 * catch sarcasm, and the app says so.
 */
const PD_LEX = (() => {
  // term | generation (z = Gen Z, m = Millennial, x = older) | mood -3..3 | what it means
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

  // Everyday words and phrases worth a spot in the word cloud. Dull ones ("good", "going") are left out on purpose.
  // what to show | topic | other ways to say it. Apostrophes don't matter.
  const SAID_SRC = `
food|food
hungry|food
starving|food
breakfast|food
brunch|food
lunch|food
dinner|food
snacks|food|snack
leftovers|food
dessert|food
pizza|food
tacos|food|taco
sushi|food
ramen|food
burgers|food|burger
fries|food
wings|food
chips|food
salad|food
ice cream|food
chipotle|food
takeout|food|doordash,uber eats
groceries|food|grocery store
coffee|food|iced coffee
boba|food
tired|sleep|so tired,im tired
nap|sleep|napping
asleep|sleep|fell asleep
sleepy|sleep
in bed|sleep|going to bed,my bed
just woke up|sleep|woke up
can't sleep|sleep
overslept|sleep|slept in
work|work|at work,after work,from work,go to work,going to work,off work,work is,work today,work tomorrow
boss|work|my manager,manager
meeting|work|meetings
coworker|work|coworkers
shift|work
deadline|work
interview|work
overtime|work
class|school
exam|school|midterm,midterms,finals
homework|school
professor|school
library|school
essay|school
group project|school
money|money
broke|money|im broke
rent|money
payday|money|paycheck
venmo|money|venmo me
expensive|money
drinks|drinks|a drink
beer|drinks|beers
wine|drinks
tequila|drinks
margs|drinks|margaritas
shots|drinks
drunk|drinks|tipsy
hungover|drinks|hangover
the bar|drinks|a bar
gym|gym|the gym
leg day|gym
workout|gym|working out,work out
yoga|gym
pilates|gym
protein|gym
hike|gym|hiking
dog|pets|my dog,the dog,puppy
cat|pets|my cat,the cat,kitten
crush|love
first date|love|a date,date night
hinge|love
tinder|love
my ex|love|her ex,his ex,their ex
boyfriend|love|my bf
girlfriend|love|my gf
ghosted|love|ghosting me
the game|play|game tonight,good game
playoffs|play
fantasy|play|fantasy team
movie|play|movies
concert|play
karaoke|play
trivia|play
playlist|play
new episode|play|the finale,next episode
flight|trip|my flight
airport|trip
beach|trip
road trip|trip
vacation|trip
uber|trip
traffic|trip
parking|trip
the train|trip
rain|weather|raining,its raining
snow|weather|snowing
freezing|weather|so cold
so hot|weather|too hot
wear a coat|weather
sorry||im sorry,so sorry
my bad|
good morning||gm
good night||goodnight,gn
happy birthday||hbd
love you||love you guys,ily,i love you
miss you||miss you guys,i miss you
proud of you||so proud of you
thank you||thanks,ty,tysm
wait what|
no way|
i'm screaming|
i'm crying||crying
i'm dead|
i hate it here|
leave me alone|
stop it|
shut up|
same|
literally|
honestly|
obviously|
actually|
apparently|
basically|
whatever|
never mind||nevermind,nvm
annoying||so annoying
obsessed|
disaster|
so cute|
hilarious|
running late||im late,gonna be late
on my way|
almost there|
5 min away||5 mins away,5 minutes away
be there soon|
just got home|
let me know||lmk
sounds good|
trust me|
i swear|
next time|
this weekend|
what time|
where are you|
send the pic||send pics,send a pic
look at this|
guess what|
long story|
call me|
wifi|
charger|
spreadsheet|
the group chat||this chat`;
  const TOPICS = ['food', 'sleep', 'work', 'school', 'money', 'drinks', 'gym', 'pets', 'love', 'play', 'trip', 'weather'];

  const POS = {
    3: 'love loved amazing incredible perfect obsessed adore brilliant ecstatic',
    2: 'great awesome happy excited beautiful best wonderful fantastic fun congrats congratulations proud yay gorgeous delicious hilarious thrilled blessed grateful lovely iconic legend stunning sweetest fabulous delightful superb dream',
    1: 'good nice thanks thank glad cool cute yes yeah yep yup hope haha hahaha hahahaha hehe funny win won better sweet enjoy enjoyed fine pretty warm safe easy ready sure welcome appreciate helpful cozy comfy tasty lucky smart kind fresh solid sick insane crazy fire dope lit chill relaxing works sounds please hug miss celebrate birthday'
  };
  const NEG = {
    3: 'hate hated awful terrible horrible worst disgusting furious miserable devastated',
    2: 'angry sad upset annoying annoyed mad sucks suck stupid ugly gross ruined broken crying disaster nightmare scared depressing dreading exhausted rude pissed failed fail toxic trash garbage unbearable pathetic ridiculous stressed',
    1: 'bad tired sorry no nope nah late boring bored sick_ill cold wrong hard problem problems worried stress stressful weird lost missed unfortunately ugh meh hurts hurt pain busy rain expensive lame confused disappointed worse slow stuck forgot cancel cancelled canceled traffic hungover headache'
  };
  const EMOJI = {
    '❤': 2, '😍': 2.4, '🥰': 2.4, '😘': 2, '💕': 2, '💖': 2, '🎉': 2, '🥳': 2.2, '😊': 1.6, '😁': 1.6, '😄': 1.6, '😀': 1.4,
    '🙌': 1.8, '👏': 1.4, '🔥': 1.6, '💯': 1.4, '✨': 1.2, '🫶': 2, '🤗': 1.8, '😎': 1.2, '🤩': 2, '💪': 1.2, '🥹': 1.2, '☀': 0.8,
    '😂': 1.4, '🤣': 1.5, '😭': 0.7, '💀': 0.7, '☠': 0.6, '😅': 0.5, '😹': 1.2, '👍': 0.3, '👌': 0.8, '🙏': 0.8, '😌': 0.8, '🌻': 0.8, '🌸': 0.8, '😋': 1.2,
    '😡': -2.4, '🤬': -2.6, '😠': -2, '😤': -1.2, '🙄': -1.4, '😒': -1.6, '😞': -1.6, '😢': -1.6, '😔': -1.5, '👎': -1.6, '😩': -1, '😫': -1.2, '😖': -1.4,
    '💔': -2, '🤢': -1.8, '🤮': -2, '😬': -0.6, '😐': -0.7, '😑': -0.9, '🤡': -0.8, '🤦': -1, '😕': -1, '☹': -1.4, '🥲': -0.4, '😷': -0.8, '🤒': -1, '🖕': -2
  };
  const BOOST = { so: 1.3, very: 1.3, really: 1.3, super: 1.4, literally: 1.2, highkey: 1.3, lowkey: 0.8, kinda: 0.7, absolutely: 1.4, extremely: 1.5, too: 1.1, truly: 1.3, hella: 1.4, mad: 1.2, deadass: 1.2 };
  const NOT = new Set('not no never dont doesnt didnt isnt wasnt arent werent cant couldnt wont wouldnt aint without hardly barely'.split(' '));

  const words = new Map();
  for (const [w, s] of Object.entries(POS)) for (const t of s.split(' ')) words.set(t, +w);
  for (const [w, s] of Object.entries(NEG)) for (const t of s.split(' ')) words.set(t, -w);

  const slang = [], single = new Map(), multi = new Map();
  for (const line of SLANG_SRC.trim().split('\n')) {
    const [term, gen, mood, meaning] = line.split('|');
    const id = slang.push({ term, gen, mood: +mood, meaning }) - 1;
    (term.includes(' ') ? multi : single).set(term, id);
  }
  const multiRe = new RegExp('(?<![a-z])(?:' + [...multi.keys()].sort((a, b) => b.length - a.length).join('|') + ')(?![a-z])', 'g');

  const said = [], saidOne = new Map(), saidMany = new Map();
  for (const line of SAID_SRC.trim().split('\n')) {
    const [term, topic, more] = line.split('|');
    const id = said.push({ term, topic: TOPICS.indexOf(topic) }) - 1;
    for (const x of [term, ...(more ? more.split(',') : [])]) { const k = x.replace(/'/g, ''); (/^[a-z]+$/.test(k) ? saidOne : saidMany).set(k, id); }
  }
  const saidRe = new RegExp('(?<![a-z0-9])(?:' + [...saidMany.keys()].sort((a, b) => b.length - a.length).join('|') + ')(?![a-z])', 'g');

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
  const LAUGH = /\b(?:l+o+l+|lmf?ao+|rofl|(?:ha){2,}h?|(?:he){2,}|im dead|im crying|im screaming|im weak)\b|😂|🤣|💀|😹|😭/i;
  const HEAVY = re(`\\b(?:hospital|funeral|passed away|died|death|cancer|chemo|biops\\w*|miscarriage|suicid\\w*|self harm|overdose|abuse\\w*|assault\\w*|divorce\\w*|diagnos\\w*|surgery|icu|grief|grieving|rehab|relapse\\w*|panic attack|laid off|evict\\w*|rest in peace|condolences|pregnan\\w*)\\b`);
  const SMS_TAP = /^(?:Loved|Liked|Disliked|Laughed at|Emphasized|Questioned|Reacted .{1,8} to) [“"]/;
  const SIGNOFF = re(`(?:^|\\s)(?:love|xoxo|hugs|best|sincerely|from),? (?:mom|dad|grandma|grandpa|nana|papa|aunt \\w+|uncle \\w+|your (?:mother|father))\\b|\\blove,? \\w+ ?$`);

  // Small habits, for the "What we noticed" page.
  const SORRY = /\b(?:sorry|my bad|apologi[sz]e|apologies)\b/, THANKS = /\b(?:thanks|thank (?:you|u)|ty|tysm|thx)\b/;
  const LOVEYOU = /\b(?:love (?:you|u|ya|yall)|ily|ilysm|luv (?:you|u))\b(?! to\b)/;
  const SWEAR = /\b(?:fuck\w*|motherfuck\w*|shit\w*|bullshit|damn|dammit|goddamn\w*|bitch\w*|asshole\w*|wtf)\b/;
  const LATE = /\b(?:omw|on my way|almost there|running late|be there (?:in|soon)|leaving (?:now|soon|in)|just left|\d+ ?min(?:ute)?s? away)\b/;
  const NUDGE = /^(?:hel+o+|hey+|anyone)?\s*\?+$/i;                  // a lone "?" or "hello??"
  const FIX = /^(?:\*\s?[\p{L}']+|[\p{L}']+\*)$/u;                  // "*their"

  // Flags, packed into one number per message.
  const F = { PLAN: 1, MAYBE: 2, CANCEL: 4, DOWN: 8, LAUGH: 16, HEAVY: 32, CAPS: 64, FORMAL: 128, QUESTION: 256, LINK: 512,
    SORRY: 1024, THANKS: 2048, LOVEYOU: 4096, SWEAR: 8192, LATE: 16384, NUDGE: 32768, FIX: 65536, STRETCH: 131072, BANG: 262144 };

  const squash = s => s.replace(/([a-z])\1{2,}/g, '$1$1');

  function read(text) {
    const raw = text;
    const plain = raw.normalize('NFKC').replace(/[\u2018\u2019\u02BC`]/g, "'").replace(/https?:\/\/\S+/gi, ' ');
    const flat = plain.replace(/'/g, '');
    const low = squash(flat.toLowerCase());
    const toks = low.match(/[a-z]+/g) || [];
    let flags = 0, score = 0, hits = 0;
    const slangIds = [];

    for (const m of low.matchAll(multiRe)) { const id = multi.get(m[0]); slangIds.push(id); score += slang[id].mood; if (slang[id].mood) hits++; }
    // A phrase like "ate that" counts once, so its words are not read again on their own.
    const rest = slangIds.length ? low.replace(multiRe, ' ').match(/[a-z]+/g) || [] : toks;
    let boost = 1, notFor = 0;
    for (let i = 0; i < rest.length; i++) {
      let w = rest[i];
      let id = single.get(w);
      if (id === undefined && w.length > 3) { const one = w.replace(/([a-z])\1+/g, '$1'); if (single.has(one)) { w = one; id = single.get(one); } }
      // "ate" is only slang when it is not about food, "cap" and "ts" only on their own terms.
      if (id !== undefined && (w === 'ate') && !/\bate(?: that)?\s*$|\b(?:she|he|they|you|u) ate\b(?! (?:the|a|my|at|some|all|too|breakfast|lunch|dinner))/.test(low)) id = undefined;
      if (id !== undefined && (w === 'swell' || w === 'goals' || w === 'shade') && toks.length > 8) id = undefined;
      let v = 0;
      if (id !== undefined) { slangIds.push(id); v = slang[id].mood; }
      else v = words.get(w) || words.get(w.replace(/([a-z])\1/g, '$1')) || 0;
      if (NOT.has(w)) { notFor = 3; if (w !== 'no') v = 0; }
      if (v) {
        v *= boost;
        if (notFor > 0 && w !== 'no') v *= -0.7;
        score += v; hits++;
      }
      boost = BOOST[w] || BOOST[w.replace(/([a-z])\1/g, "$1")] || 1;
      if (!NOT.has(w)) notFor--;
    }
    const emojis = plain.match(emojiRe) || [];
    const gloomy = score < -1;
    for (const e of emojis.slice(0, 6)) {
      let v = EMOJI[e] || 0;
      if ((e === '😭' || e === '💀') && gloomy) v = -0.6;     // crying for real, not laughing
      if (v) { score += v; hits++; }
    }
    if (/!/.test(raw) && score > 0) score *= 1.15;
    if (/^(?:k|ok|okay|fine|sure|whatever)\.$/i.test(raw.trim())) { score = -0.8; hits = 1; }

    if (PLAN.some(r => r.test(low))) flags |= F.PLAN;
    if (MAYBE.test(low)) flags |= F.MAYBE;
    if (CANCEL.test(low)) { flags |= F.CANCEL; flags &= ~F.PLAN; }
    if (DOWN.test(low) && !/\?/.test(raw)) flags |= F.DOWN;
    if ((flags & F.PLAN) && (flags & F.DOWN) && !/\?/.test(raw)) flags &= ~F.PLAN;
    if (LAUGH.test(low)) flags |= F.LAUGH;
    if (HEAVY.test(low)) flags |= F.HEAVY;
    if (/\?/.test(raw)) flags |= F.QUESTION;
    if (/https?:\/\//i.test(raw)) flags |= F.LINK;
    const letters = flat.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 6 && letters === letters.toUpperCase()) flags |= F.CAPS;
    // Texts written like a letter: signed, trailing dots, or a capital and a full stop.
    if (SIGNOFF.test(low) || /\w\.{3,}|…/.test(raw) || (/^[A-Z]/.test(raw.trim()) && /[a-z]\.\s*$/.test(raw) && toks.length >= 3)) flags |= F.FORMAL;

    // Everyday words and habits. Texts about illness, loss or a crisis are never used for these.
    const saidIds = new Set();
    if (!(flags & F.HEAVY)) {
      for (const m of low.matchAll(saidRe)) saidIds.add(saidMany.get(m[0]));
      for (const w of toks) { const id = saidOne.get(w); if (id !== undefined && !(w === 'work' && /\b(?:doesnt|dont|didnt|wont|cant|not|might|would|could|that|it) work\b/.test(low))) saidIds.add(id); }
      const bare = raw.trim();
      for (const [re, f] of [[SORRY, F.SORRY], [THANKS, F.THANKS], [LOVEYOU, F.LOVEYOU], [SWEAR, F.SWEAR], [LATE, F.LATE]]) if (re.test(low)) flags |= f;
      if (NUDGE.test(bare)) flags |= F.NUDGE;
      if (FIX.test(bare)) flags |= F.FIX;
      if (/([a-z])\1{3,}/i.test(flat)) flags |= F.STRETCH;
      if (/!/.test(raw)) flags |= F.BANG;
    }

    const mood = hits ? Math.max(-1, Math.min(1, score / Math.sqrt(score * score + 6))) : 0;
    return { mood: flags & F.HEAVY ? 0 : mood, flags, words: toks.length, slang: slangIds, said: [...saidIds], emojis };
  }

  /* Quotes are only ever kept in "Receipts" mode, and only after this. */
  const SECRET = /\b(?:pass ?(?:word|code)|pin (?:is|number)|ssn|social security|verification|one.?time|otp|routing|account number|cvv|venmo|zelle|cash ?app|salary|address)\b/i;
  function scrub(text, flags) {
    if (flags & (F.HEAVY | F.LINK)) return null;
    if (SECRET.test(text)) return null;
    const s = text.replace(/\s+/g, ' ').trim()
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email hidden]')
      .replace(/\b\d{1,5} (?:[A-Z]\w+ ){1,3}(?:st|street|ave|avenue|rd|road|blvd|ln|lane|dr|drive|ct|court|way|pl|place)\b\.?/gi, '[address hidden]')
      .replace(/\+?\(?\d[\d\s().-]{5,}\d/g, '[number hidden]')
      .replace(/\b\d{4,}\b/g, '[number hidden]');
    return s.length < 3 ? null : s;
  }
  const clip = s => s.length > 110 ? s.slice(0, 107).trimEnd() + '…' : s;
  const quotable = (text, flags) => { const s = scrub(text, flags); return s && clip(s); };

  /* The chat's own phrases ("the lasagna incident"). Receipts mode only.
   * Splits a scrubbed text into runs of words, broken at punctuation, numbers and anything blanked out. */
  const STOP = new Set(('a an the and or but if so to of in on at for with from by as is are was were be been being am it its it\'s i i\'m i\'ll i\'ve i\'d me my mine you you\'re you\'ll your yours u ur we we\'re we\'ll our us he he\'s him his she she\'s her hers they they\'re them their this that that\'s these those there there\'s here '
    + 'what what\'s who who\'s when where why how which do does did doing done don\'t doesn\'t didn\'t not no yes yeah yea yep nah ok okay k oh ah um hmm hey hi hello can can\'t could will won\'t would should shall may might must have has had having got get getting gets gonna wanna gotta go going goes went come coming came '
    + 'just like really very too also then than now still even ever never always again already yet more most much many some any all every each both other another one two first last next back up down out off over under into about after before because cause cuz while until only own same well good great nice bad right left way thing things stuff something anything nothing everything someone anyone everyone people guys man bro dude '
    + 'know think thought say said says see saw look looks looking make makes made take takes took want wants need needs let lets let\'s tell told feel feels felt try trying keep put use find give gave ask asked mean means actually maybe probably pretty kinda literally lol lmao haha hahaha omg idk tbh time day today tonight tomorrow yesterday week weekend morning night monday tuesday wednesday thursday friday saturday sunday im dont hidden number email address').split(' '));
  const LOOSE_END = new Set('a an the and or but if so to of in on at for with from by as is are was were be my your our his her their i i\'m you we he she they it\'s that this than then me had have has been'.split(' '));
  const APOS = { soo: 'so', im: "i'm", dont: "don't", cant: "can't", wont: "won't", didnt: "didn't", doesnt: "doesn't", isnt: "isn't", thats: "that's", whats: "what's", youre: "you're", theyre: "they're", ive: "i've", wasnt: "wasn't", couldnt: "couldn't", wouldnt: "wouldn't", lets: "let's" };
  const runs = s => s.toLowerCase().replace(/[\u2018\u2019\u02BC`]/g, "'").replace(/\[[^\]]*\]/g, '.').split(/[^\p{L}' ]+/u)
    .map(r => (r.match(/[\p{L}][\p{L}']*/gu) || []).map(w => { w = w.replace(/'+$/, '').replace(/([a-z])\1{2,}/g, '$1$1'); return Object.hasOwn(APOS, w) ? APOS[w] : w; })).filter(r => r.length);
  const listed = new Set([...single.keys(), ...multi.keys(), ...saidOne.keys(), ...saidMany.keys()]), listedText = ' ' + [...saidMany.keys(), ...multi.keys()].join(' | ') + ' ';
  // Is this phrase worth showing? It needs a real word in it, and can't trail off.
  function phraseOk(ws) {
    const flat = ws.join(' ').replace(/'/g, '');
    if (listed.has(flat) || listedText.includes(' ' + flat + ' ')) return false;
    if (ws.length === 1) return ws[0].length > 2 && !STOP.has(ws[0]) && !words.has(ws[0]);
    return ws.some(w => !STOP.has(w) && w.length > 2) && !LOOSE_END.has(ws[ws.length - 1]) && !['and', 'or', 'of', 'to', 'but', 'than', 'had', 'has', 'have', 'was', 'is', 'are', 'am'].includes(ws[0]);
  }

  return { read, quotable, scrub, clip, runs, phraseOk, F, slang, said, TOPICS, SMS_TAP };
})();
