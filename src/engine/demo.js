/* Made-up friends for the sample guide. The messages are generated here and then go
 * through exactly the same reader, tallies and awards as a real chat would. */
const PD_DEMO = (() => {
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const Z = {
    plan: ["who's down for ramen tonight", "wyd", "wyd tonight 👀", "should we get tacos after work", "who's free saturday", "anyone tryna go to trivia tmrw?", "what's the move tonight", "movie night friday??", "beach this weekend who's in", "boba run? leaving in 10", "karaoke saturday who's down", "we should do brunch sunday", "yo wya wanna get pizza"],
    maybe: ["maybe, lemme check my schedule", "might be able to swing by after 8", "i'll see how i feel", "maybe!! lmk what time", "not sure yet tbh", "depends what time", "soft yes", "maybe if i finish this thing", "lemme check w my roommate", "might come idk yet"],
    cancel: ["ok don't hate me but i can't make it anymore", "something came up i'm so sorry 😭", "gonna have to pass tonight", "rain check?? i'm so tired", "count me out i'm horizontal", "gotta reschedule, work is a mess", "too tired to move, next time i swear"],
    down: ["i'm so down", "bet", "say less", "omw", "i'm in", "down!! what time", "sounds good 🙌", "let's gooo", "count me in 🔥"],
    pos: ["this made my whole day 🥹", "ok i love you guys", "best night ever fr", "you look so good in this omg", "congrats!!! so proud of you 🎉", "that was so fun", "you ate that", "literally the sweetest", "obsessed with this 😍", "amazing news!!"],
    neg: ["my manager is so annoying today", "i hate it here", "that movie was mid", "this traffic is the worst 🙄", "ugh i'm so tired", "ngl that place sucks now", "worst coffee of my life", "i'm annoyed again", "the train is late AGAIN", "this group project is a disaster"],
    slang: ["bffr rn", "lowkey obsessed no cap", "it's giving unemployed", "he's so delulu it's crazy", "i'm cooked for this exam", "the rizz was not there", "she left no crumbs fr", "he's yapping again", "that's kinda sus ngl", "crashing out over a parking ticket", "ok unc", "minus 1000 aura", "locked in at the library", "this playlist is bussin", "go touch grass bestie"],
    laugh: ["LMAOOO", "i'm dead 💀", "crying 😭😭", "lmao stop", "hahaha what", "i'm screaming", "💀💀💀"],
    joke: ["i just waved back at someone who was not waving at me", "my smart fridge knows too much about me", "accidentally replied all with a meme", "my dog has more plans than me this weekend", "i brought a salad to a hot dog contest", "the barista wrote 'Gary' on my cup. i am not Gary", "i told my dentist 'you too'", "wore two different shoes to work and nobody said anything", "i tried to push a door that said pull for a full minute", "my horoscope just said no", "i have been on mute this entire time", "a pigeon looked at me with pity", "i waved at a mannequin", "i got lost in an ikea and i think i live here now", "the self checkout asked if i was ok", "my uber driver unfollowed me", "i clapped when the plane landed. i was at a movie", "i lost a staring contest with a painting"],
    chat: ["did you see the game", "i left my charger at yours", "just got home", "what's the wifi there", "ok wait that makes sense", "send the pic", "who has the spotify link", "i'm at the store do we need anything", "same time as last week?", "k i'll bring chips", "my flight lands at 6", "ordering now", "what are you wearing", "sounds about right", "wait who is that", "it closes at 9", "i can drive", "we need a bigger table", "tell him i said hi", "did anyone water the plant", "that was my umbrella", "is this the good one or the bad one", "i think i saw your cousin", "they moved it to thursday", "bring a jacket", "whose hoodie is this", "the link expired", "just parked", "table for six?", "which exit is it", "my phone is at 4 percent", "ok but who asked him", "the plant is dead", "it's on the counter", "i found your sunglasses", "he brought a guitar", "we are out of ice", "did you get the tickets", "the elevator is broken again", "i'm wearing the bad shoes", "the neighbors are doing karaoke", "who is bringing the speaker"],
    caps: ["WHAT", "NO WAY SHE SAID THAT", "STOP IT RIGHT NOW", "I CANNOT BELIEVE THIS"]
  };
  const M = {
    ...Z,
    slang: ["adulting is hard today lol", "ok that was epic", "i can't even", "tbh i'm hangry", "tgif omg", "major fomo right now", "lmao fml", "yolo i guess", "squad goals honestly", "that was so awkward lol", "smh"],
    laugh: ["lol", "lmao", "hahaha", "rofl", "😂😂", "omg lol"]
  };
  const X = {
    plan: ["Would anyone like to come for supper on Sunday?", "How about lunch on Saturday?", "Who is coming to dinner tomorrow?", "Dad is going to grill. Who wants to come eat this weekend?", "Shall we visit the farmers market on Saturday?", "Should we do brunch for the birthday?"],
    maybe: ["We will see...", "Perhaps. Let me look at the calendar.", "I will try. It depends on the weather...", "Possibly. Your father has golf.", "Let me check with the church group."],
    cancel: ["We can't make it after all. So sorry honey.", "I will have to reschedule. Doctor said rest up.", "Under the weather today. Rain check.", "Going to have to skip this one..."],
    down: ["Sounds lovely!", "We will be there. Love, Mom", "Count us in.", "Wouldn't miss it!", "I would love to. What can I bring?"],
    pos: ["So proud of you kiddo.", "What a wonderful picture! Love, Mom", "You made my day. ❤️", "Thank you sweetheart. Lovely visit.", "Beautiful! Grandpa would be tickled.", "Happy Friday! Take care. 🌻", "Peachy over here. How are you?"],
    neg: ["This printer is terrible.", "Good grief, the traffic.", "The neighbors are being rude again.", "What a bummer about the game.", "I hate this new phone. Darn thing."],
    slang: ["Well golly, look at that.", "Cool beans.", "That is just swell.", "Holy cow. When did that happen?", "FYI your aunt is visiting.", "Right on.", "Your grandfather was a rad dancer."],
    laugh: ["Ha ha. Very funny.", "Haha!", "LOL. 😂", "Oh that is funny..."],
    joke: ["I sent this to the wrong person.", "How do I turn off the flashlight.", "Is this the group one?", "Siri just talked back to me.", "I have been holding the phone upside down."],
    chat: ["Did you eat today?", "Call me when you land.", "It is raining here...", "Did you get my voicemail.", "Your room is still your room.", "Is the car making that sound again?", "Wear a coat.", "The dog misses you."],
    caps: ["CALL YOUR MOTHER", "WHY IS IT ALL CAPITALS", "HAPPY BIRTHDAY"]
  };

  // Things only this person says. Most of what the guide notices about someone comes from here.
  const OWN = {
    You: ["send the pic", "wait what", "who has my charger", "justice for the lasagna", "ok i looked it up and i was right", "i'm at work pretending to be in a meeting", "wait what happened", "guess what"],
    Priya: ["hello??", "?", "ok i made a spreadsheet", "please fill out the spreadsheet", "that's in the spreadsheet", "i already booked the airport parking", "love you guys", "who hasn't voted in the poll", "thanks for coming everyone!", "it's on the shared calendar"],
    Marcus: ["running late", "5 min away", "just woke up", "on my way for real this time", "my bad", "i'm at the gym", "leg day", "skipped the gym again", "what time was it again", "almost there, had to turn around"],
    Theo: ["starving", "is anyone awake", "someone order pizza", "i ate your leftovers", "my bad i fell asleep", "*their", "broke until friday", "we don't talk about the lasagna", "it wasn't my fault about the lasagna", "just made ramen at 2 am", "can't sleep"],
    Bea: ["the dog says hi", "look at this dog i met", "good morning!!!", "proud of you!!", "miss you guys!", "sooooo cute", "drink some water", "love you guys!!", "thank you!!", "my dog has a birthday party saturday"],
    Dani: ["my boss emailed me at 6 am", "another meeting that could have been nothing", "i hate it here", "what the hell", "are you kidding me", "work is eating me alive", "damn", "whatever", "he said per my last email", "my coworker microwaved fish"],
    Kofi: ["ok", "nice", "same", "good game", "sure", "is it raining there", "looks like rain", "playoffs start tonight", "the train is fine actually"],
    Mom: ["Good morning!", "Did you eat dinner?", "Love you guys.", "Wear a coat.", "The dog says hello.", "It is freezing out there.", "Thank you sweetheart!", "Call me when you land.", "I saw a coat you would like."],
    Dad: ["It is going to rain.", "Traffic was not bad.", "Where did you find parking?", "Took the back roads.", "Snow by Thursday.", "Your mother is asleep.", "The gutters look good.", "Who touched the thermostat?"],
    'Grandma Lou': ["Good night!", "Thank you!", "?", "Hello?", "I am in bed.", "The cat is on the phone.", "Happy birthday!", "What is a venmo?"],
    Nate: ["wait what", "broke until payday", "can someone venmo me", "my ex just liked my story", "shit my bad", "i have an exam in 20 minutes", "tell mom i'm asleep", "just woke up", "did mom see that"]
  };

  // talk: how much they text. The rest are relative weights for what they say.
  const cast = {
    You:    { set: Z, talk: 1.0, w: { own: 8, plan: 5, maybe: 2, cancel: 2, down: 4, pos: 9, neg: 6, slang: 8, joke: 7, chat: 34, caps: 1 }, peak: 20, late: .05, tap: .16, wait: 6 },
    Priya:  { set: Z, talk: 1.55, w: { own: 12, plan: 13, maybe: 2, cancel: .4, down: 6, pos: 13, neg: 4, slang: 6, joke: 5, chat: 34, caps: 2 }, peak: 18, late: .02, tap: .26, wait: 2 },
    Marcus: { set: Z, talk: .95, w: { own: 14, plan: 2, maybe: 11, cancel: 2, down: 2, pos: 5, neg: 8, slang: 10, joke: 6, chat: 32, caps: .5 }, peak: 21, late: .09, tap: .10, wait: 21 },
    Theo:   { set: Z, talk: .85, w: { own: 15, plan: 4, maybe: 3, cancel: 7, down: 5, pos: 7, neg: 5, slang: 20, joke: 17, chat: 26, caps: 1 }, peak: 23, late: .24, tap: .08, wait: 13 },
    Bea:    { set: M, talk: 1.15, w: { own: 14, plan: 4, maybe: 2, cancel: 1, down: 4, pos: 22, neg: 2, slang: 6, joke: 6, chat: 30, caps: 1 }, peak: 14, late: .01, tap: .38, wait: 5 },
    Dani:   { set: Z, talk: .8, w: { own: 14, plan: 2, maybe: 3, cancel: 3, down: 3, pos: 4, neg: 26, slang: 12, joke: 7, chat: 26, caps: 5 }, peak: 16, late: .06, tap: .07, wait: 9 },
    Kofi:   { set: M, talk: .32, w: { own: 16, plan: 3, maybe: 2, cancel: 1, down: 12, pos: 8, neg: 2, slang: 5, joke: 8, chat: 36, caps: 0 }, peak: 12, late: .01, tap: .22, wait: 48 },
    Mom:    { set: X, talk: 1.5, w: { own: 12, plan: 9, maybe: 2, cancel: 1, down: 5, pos: 20, neg: 3, slang: 3, joke: 5, chat: 40, caps: 1 }, peak: 9, late: 0, tap: .2, wait: 12 },
    Dad:    { set: X, talk: .6, w: { own: 14, plan: 4, maybe: 8, cancel: 3, down: 3, pos: 6, neg: 9, slang: 6, joke: 12, chat: 34, caps: 5 }, peak: 7, late: 0, tap: .1, wait: 70 },
    'Grandma Lou': { set: X, talk: .55, w: { own: 14, plan: 4, maybe: 3, cancel: 4, down: 5, pos: 30, neg: 3, slang: 12, joke: 9, chat: 24, caps: 6 }, peak: 6, late: 0, tap: .05, wait: 160 },
    Nate:   { set: Z, talk: .7, w: { own: 14, plan: 2, maybe: 9, cancel: 5, down: 4, pos: 5, neg: 8, slang: 22, joke: 10, chat: 26, caps: 1 }, peak: 22, late: .15, tap: .12, wait: 40 }
  };
  for (const k in cast) cast[k].own = OWN[k];
  const extra = (o) => ({ ...cast.You, ...o });
  Object.assign(cast, {
    Ines: extra({ talk: .7, set: Z, peak: 19 }), Jules: extra({ talk: .5, set: M, peak: 12, wait: 30 }), Omar: extra({ talk: .6, set: M, peak: 17, late: .03 }),
    Wren: extra({ talk: .2, set: Z, late: .2, peak: 23, wait: 90 }), Tess: extra({ talk: .9, set: M, w: { ...cast.Priya.w, plan: 9 } }), Hank: extra({ talk: .3, set: X, peak: 8, wait: 55 }), Lola: extra({ talk: .45, set: Z, w: { ...cast.Dani.w } })
  });

  const CHATS = [
    { title: 'Sunday Scaries', who: ['Priya', 'Marcus', 'Theo', 'Bea', 'Dani', 'Kofi'], days: 560, perDay: 1.9, seed: 11, pairs: { 'Priya>Theo': 2.6, 'Theo>Priya': 2.2, 'Bea>Dani': 2.4, 'Dani>Bea': 2, 'Marcus>Dani': 1.8, 'You>Priya': 1.8, 'Kofi>Bea': 2.2 } },
    { title: 'Family, no politics', who: ['Mom', 'Dad', 'Grandma Lou', 'Nate'], days: 700, perDay: 1.1, seed: 23, pairs: { 'Mom>Nate': 1.8, 'Nate>Mom': 1.8, 'Dad>Mom': 1.8 } },
    { title: '', who: ['Theo'], days: 600, perDay: 1.0, seed: 37, pairs: {} },
    { title: 'Lake House 2026', who: ['Priya', 'Marcus', 'Theo', 'Bea', 'Dani', 'Ines', 'Jules', 'Omar', 'Wren', 'Tess', 'Hank', 'Lola', 'Kofi'], days: 240, perDay: 1.5, seed: 41, pairs: { 'Tess>Omar': 2.4, 'Omar>Tess': 2.4, 'Ines>Lola': 2 } },
    { title: 'Trivia (we lost)', who: ['Kofi', 'Bea', 'Priya'], days: 330, perDay: .7, seed: 53, pairs: {} },
    { title: 'Gym, allegedly', who: ['Marcus', 'Dani', 'Priya'], days: 260, perDay: .6, seed: 67, pairs: {} },
    { title: '', who: ['Mom'], days: 700, perDay: .5, seed: 71, pairs: {} },
    { title: 'Building 4 Residents', who: Array.from({ length: 21 }, (_, i) => 'Unit ' + (i + 1)), days: 0, perDay: 0, seed: 1, pairs: {}, fake: 1312 }
  ];

  function generate(c, now) {
    const r = rng(c.seed), names = ['You', ...c.who], P = names.map(n => cast[n]), out = [];
    const pick = a => a[Math.floor(r() * a.length)];
    const weighted = ws => { let s = 0; for (const w of ws) s += w; let x = r() * s; for (let i = 0; i < ws.length; i++) if ((x -= ws[i]) <= 0) return i; return ws.length - 1; };
    const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
    let id = 0;
    const say = (who, kind, t) => { const g = 'd' + c.seed + '-' + id++; out.push({ t, who, text: pick(kind === 'own' ? P[who].own : P[who].set[kind]), tap: 0, target: null, guid: g, media: false }); return g; };
    for (let d = c.days; d >= 0; d--) {
      const day = new Date(day0); day.setDate(day.getDate() - d);
      const weekend = [0, 5, 6].includes(day.getDay()), season = 1 + .45 * Math.sin((day.getMonth() - 3) / 12 * 6.283) + (day.getMonth() === 11 ? .35 : 0);
      let n = c.perDay * (weekend ? 1.45 : .85) * season; n = Math.floor(n) + (r() < n % 1 ? 1 : 0);
      if (r() < .045) continue;       // some days nobody has anything to say
      for (let s = 0; s < n; s++) {
        let who = weighted(P.map(p => p.talk * (p.w.plan + 6)));
        const late = r() < P[who].late * 1.6;
        const hour = late ? r() * 4 : Math.min(23.6, Math.max(6, P[who].peak + (r() + r() + r() - 1.5) * 5));
        let t = day.getTime() + hour * 3600e3 + r() * 6e5;
        const len = 3 + Math.floor(r() * r() * 26);
        let last = '', plan = -1, prev = -1;
        const answered = new Set();
        for (let k = 0; k < len && t < now; k++) {
          if (!late && t > day.getTime() + 24.4 * 3600e3) break;       // everyone but the night owls is asleep
          const p = P[who], w = { ...p.w };
          if (k === 0) { w.plan *= 2.4; w.maybe = w.down = 0; w.cancel *= .5; }
          else if (plan >= 0 && plan !== who && !answered.has(who)) { w.maybe *= 11; w.down *= 11; w.cancel *= 5; w.plan *= .2; }
          else { w.maybe *= .15; w.down *= .15; w.plan *= .55; }
          let kinds = Object.keys(w), kind = kinds[weighted(kinds.map(x => w[x]))];
          if (last === 'joke' && prev !== who && r() < .6) kind = 'laugh';
          const g = say(who, kind, t);
          if (kind === 'plan') { plan = who; answered.clear(); } else if (['maybe', 'down', 'cancel'].includes(kind)) answered.add(who);
          P.forEach((q, i) => { if (i !== who && r() < q.tap * (kind === 'joke' ? 1.5 : .55)) {
            const type = kind === 'joke' ? 3 : kind === 'neg' ? pick([4, 1, 5]) : kind === 'plan' ? pick([0, 1, 1]) : pick([0, 0, 1, 3, 4]);
            out.push({ t: t + 2e4 + r() * 2e5, who: i, text: null, tap: 2000 + type, target: g, guid: null, media: false }); } });
          last = kind; prev = who;
          const again = r() < (p === cast.Dani || p === cast.Bea ? .24 : .11);
          if (!again && P.length > 1) {
            const from = names[who];
            who = weighted(P.map((q, i) => i === who ? 0 : (late ? q.late * 9 + .04 : q.talk) * (c.pairs[names[i] + '>' + from] || 1)));
          }
          t += again ? 15e3 + r() * 4e4 : 2e4 + -Math.log(1 - r()) * P[who].wait * 60e3 * .45;
        }
      }
    }
    return out;
  }

  const rooms = (now) => CHATS.map((c, i) => {
    const m = c.fake ? [] : generate(c, now).filter(x => !x.tap);
    return { id: i, title: c.title, group: c.who.length > 1, people: c.who.map(n => ({ key: 'n:' + n, name: n, known: true })), count: c.fake || m.length,
      first: m.length ? m[0].t : now - 4e10, last: m.length ? m[m.length - 1].t : now - 9e6, size: c.who.length + 1, tooBig: c.who.length + 1 > PD_MESSAGES.MAX_PEOPLE };
  }).sort((a, b) => a.tooBig - b.tooBig || b.count - a.count);

  return { rooms, load: (roomId, now, withText, emit) => { for (const m of generate(CHATS[roomId], now)) emit(withText ? m : { ...m, text: null }); }, generate, CHATS };
})();
