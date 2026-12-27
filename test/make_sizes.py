"""Builds a fake Messages database with one chat of every size, from two people to 120, plus the awkward ones.
For tests only. Everyone in it is made up.
Usage: python3 test/make_sizes.py OUTDIR [scale]     scale 1 is about 60,000 texts, 10 is about 600,000"""
import os, random, sqlite3, struct, sys, time
out = sys.argv[1]; SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1
os.makedirs(out, exist_ok=True); mark = os.path.join(out, 'sizes.txt')
if os.listdir(out) and not os.path.exists(mark): sys.exit('That folder already has files in it. Pick an empty one.')
for f in ('chat.db', 'chat.db-wal', 'chat.db-shm', 'contacts.vcf'):
    if os.path.exists(os.path.join(out, f)): os.remove(os.path.join(out, f))
open(mark, 'w').write('Made by make_sizes.py. Fake data.')
R = random.Random(42); NOW = time.time()
db = sqlite3.connect(os.path.join(out, 'chat.db')); c = db.cursor()
c.executescript("""
PRAGMA page_size=4096; PRAGMA synchronous=OFF; PRAGMA journal_mode=MEMORY;
CREATE TABLE handle (ROWID INTEGER PRIMARY KEY AUTOINCREMENT UNIQUE, id TEXT NOT NULL, country TEXT, service TEXT NOT NULL, uncanonicalized_id TEXT, person_centric_id TEXT, UNIQUE (id, service) );
CREATE TABLE chat (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, style INTEGER, state INTEGER, account_id TEXT, properties BLOB, chat_identifier TEXT, service_name TEXT, room_name TEXT, account_login TEXT, is_archived INTEGER DEFAULT 0, last_addressed_handle TEXT, display_name TEXT, group_id TEXT);
CREATE TABLE message (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, text TEXT, replace INTEGER DEFAULT 0, service_center TEXT, handle_id INTEGER DEFAULT 0, subject TEXT, country TEXT, attributedBody BLOB, version INTEGER DEFAULT 0, type INTEGER DEFAULT 0, service TEXT, account TEXT, account_guid TEXT, error INTEGER DEFAULT 0, date INTEGER, date_read INTEGER, date_delivered INTEGER, is_delivered INTEGER DEFAULT 0, is_finished INTEGER DEFAULT 0, is_emote INTEGER DEFAULT 0, is_from_me INTEGER DEFAULT 0, is_empty INTEGER DEFAULT 0, is_delayed INTEGER DEFAULT 0, is_read INTEGER DEFAULT 0, cache_has_attachments INTEGER DEFAULT 0, item_type INTEGER DEFAULT 0, other_handle INTEGER DEFAULT 0, group_title TEXT, group_action_type INTEGER DEFAULT 0, balloon_bundle_id TEXT, payload_data BLOB, message_summary_info BLOB,
  associated_message_guid TEXT, associated_message_type INTEGER DEFAULT 0, thread_originator_guid TEXT, thread_originator_part TEXT, date_retracted INTEGER DEFAULT 0, date_edited INTEGER DEFAULT 0, associated_message_emoji TEXT);
CREATE TABLE chat_message_join (chat_id INTEGER REFERENCES chat (ROWID) ON DELETE CASCADE, message_id INTEGER REFERENCES message (ROWID) ON DELETE CASCADE, message_date INTEGER DEFAULT 0, PRIMARY KEY (chat_id, message_id));
CREATE TABLE chat_handle_join (chat_id INTEGER REFERENCES chat (ROWID) ON DELETE CASCADE, handle_id INTEGER REFERENCES handle (ROWID) ON DELETE CASCADE, UNIQUE(chat_id, handle_id));
CREATE INDEX message_idx_date ON message(date);
""")
def body(s):
    b = s.encode(); n = bytes([len(b)]) if len(b) < 0x80 else b"\x81" + struct.pack("<H", len(b)) if len(b) < 0x8000 else b"\x82" + struct.pack("<I", len(b))
    return (b"\x04\x0bstreamtyped\x81\xe8\x03\x84\x01@\x84\x84\x84\x12NSAttributedString\x00\x84\x84\x08NSObject\x00\x85\x92\x84\x84\x84\x08NSString\x01\x94\x84\x01+" + n + b + b"\x86\x84\x02iI\x01" + bytes([min(len(s), 127)]) + b"\x92\x84\x84\x84\x0cNSDictionary\x00\x94\x84\x01i\x01\x92\x84\x96\x96\x1d__kIMMessagePartAttributeName\x86\x92\x84\x84\x84\x08NSNumber\x00\x84\x84\x07NSValue\x00\x94\x84\x01*\x84\x99\x99\x00\x86\x86\x86")
SAY = {
 'plan': ["who's down for ramen tonight", "wyd", "should we get tacos after work", "who's free saturday", "brunch sunday?", "wanna grab coffee tmrw", "movie night friday??"],
 'reply': ["maybe, lemme check", "i'm so down", "bet", "can't make it anymore something came up", "sounds good", "depends what time", "omw", "rain check? so tired"],
 'love': ["i miss you", "good morning ❤️", "love you, drive safe", "so proud of you", "you made my whole day 🥹", "thank you for dinner, it was perfect", "goodnight 😘"],
 'gripe': ["my manager is so annoying today", "this traffic is the worst", "ugh i hate mondays", "ngl that place sucks now", "why is the wifi always down"],
 'fun': ["LMAOOO", "i'm dead 💀", "lowkey obsessed no cap", "he's so delulu", "that was so fun last night", "this playlist is bussin", "hahaha stop"],
 'chat': ["just got home", "did you eat today?", "can you grab milk", "what time is dinner", "ordering now", "my flight lands at 6", "ok wait that makes sense", "send the pic", "same time as last week?", "did you see the game", "k", "where are you", "running 10 late", "the package came", "who has the spotify link", "what's the address again", "is parking free there", "happy birthday!!! 🎉"],
 'es': ["¿qué haces?", "vamos a cenar esta noche", "te quiero mucho", "jajaja no puede ser", "estoy muy cansada", "mañana te llamo", "qué rico estuvo todo", "feliz cumpleaños"],
 'hi': ["क्या कर रहे हो", "कल मिलते हैं", "बहुत अच्छा", "चलो चाय पीते हैं", "haan bilkul", "kal milte hain", "arre yaar"]}
FIRST = "Ava Ben Cleo Dev Elle Finn Gia Hugo Isla Jude Kira Leo Maya Nico Opal Pax Quinn Rosa Sam Tara Uma Vic Willa Xan Yara Zane Amir Bela Cruz Dina Ezra Faye Gus Hana Ivan Joy Kai Lena Milo Nora Otis Pia Reza Sana Theo Ursa Vera Wes Ximena Yusuf Zoe".split()
LAST = "Adler Brooks Castro Diaz Ellis Ford Gupta Hale Ito Jones".split()
PEOPLE = [(f"+1415{5550000 + i}", f"{FIRST[i % len(FIRST)]} {LAST[(i // len(FIRST) + i) % len(LAST)]}") for i in range(160)]
hid = {}
def handle(i, service='iMessage'):
    if (i, service) not in hid: c.execute("INSERT INTO handle(id,service) VALUES(?,?)", (PEOPLE[i][0], service)); hid[(i, service)] = c.lastrowid
    return hid[(i, service)]
serial = [0]; truth = {}
def chat(title, people, n, days, mix, weights=None, group=None, wait=6, night=.03, ended=0, names=True):
    """people: numbers into PEOPLE. weights: how much each texts, you first."""
    n = int(n * SCALE) if n > 100 else n
    c.execute("INSERT INTO chat(guid,style,display_name,chat_identifier) VALUES(?,?,?,?)", (f"chat-{title}-{len(truth)}", 43 if (group if group is not None else len(people) > 1) else 45, title if len(people) > 1 else '', f"id{len(truth)}")); cid = c.lastrowid
    for p in people: c.execute("INSERT OR IGNORE INTO chat_handle_join VALUES(?,?)", (cid, handle(p)))
    who = list(range(len(people) + 1)); weights = weights or [1 / (k + 1) ** .7 for k in who]; kinds = list(mix); kw = [mix[k] for k in kinds]
    start = NOW - (days + ended) * 86400; per = max(1, n / days); msgs = []; t = start; end = NOW - ended * 86400
    while len(msgs) < n:   # bursts of talk with quiet in between
        t = start + (len(msgs) / n) * (end - start); h = R.gauss(1.5, 1.5) % 24 if R.random() < night else min(23.8, max(7, R.gauss(17, 4)))
        t = t - ((t - time.timezone) % 86400) + h * 3600
        a = R.choices(who, weights)[0]
        for _ in range(R.randint(2, max(3, int(min(60, per * 2))))):
            if len(msgs) >= n or t > NOW: break
            msgs.append((t, a, R.choices(kinds, kw)[0])); t += R.expovariate(1 / (wait * 60)) + 4
            if R.random() > .25: a = R.choices(who, weights)[0]
        if t > NOW: start -= 86400
    msgs.sort(); last = None
    for t, a, kind in msgs:
        serial[0] += 1; g = f"M-{serial[0]}"; when = int((t - 978307200) * 1e9); s = R.choice(SAY[kind]); blob = serial[0] % 3 != 0; h = 0 if a == 0 else handle(people[a - 1])
        c.execute("INSERT INTO message(guid,text,attributedBody,handle_id,date,is_from_me,cache_has_attachments,service) VALUES(?,?,?,?,?,?,?,?)", (g, None if blob else s, body(s) if blob else None, h, when, int(a == 0), int(R.random() < .04), 'iMessage'))
        c.execute("INSERT INTO chat_message_join VALUES(?,?,?)", (cid, c.lastrowid, when))
        if R.random() < .16 and len(who) > 1:
            b = R.choice([w for w in who if w != a]); serial[0] += 1; w2 = when + int(R.uniform(3, 200) * 1e9)
            c.execute("INSERT INTO message(guid,text,handle_id,date,is_from_me,associated_message_guid,associated_message_type,service) VALUES(?,?,?,?,?,?,?,?)", (f"M-{serial[0]}", f'Loved “{s}”', 0 if b == 0 else handle(people[b - 1]), w2, int(b == 0), f"p:0/{g}", R.choice([2000, 2000, 2001, 2003, 2004]), 'iMessage'))
            c.execute("INSERT INTO chat_message_join VALUES(?,?,?)", (cid, c.lastrowid, w2))
    truth[title] = dict(people=len(people) + 1, texts=len(msgs)); return cid
COUPLE = dict(love=16, plan=5, reply=7, gripe=6, fun=9, chat=57); PALS = dict(plan=8, reply=12, love=4, gripe=9, fun=22, chat=45); WORK = dict(chat=80, gripe=5, reply=10, plan=5)
P = lambda a, b: list(range(a, b))
chat('Partner (1 to 1, busy)', [0], 14000, 900, COUPLE, [1, 1.35], wait=5)
chat('Friend (1 to 1, light)', [1], 60, 300, PALS, [1, .8], wait=60)
chat('One-sided (1 to 1)', [2], 140, 200, PALS, [6, 1], wait=300)
chat('Ex (1 to 1, ended)', [3], 3000, 200, COUPLE, [1, .7], ended=420)
chat('Barely (1 to 1)', [4], 5, 30, PALS)
chat('The Trio', P(0, 2), 5000, 500, PALS, [1, .9, .8])
chat('Roomies', P(2, 6), 7000, 600, PALS)
chat('Brunch Club', P(5, 12), 9000, 700, PALS)
chat('Cousins', P(8, 22), 6000, 500, PALS)
chat('Ski House', P(10, 27), 5000, 300, PALS)
chat('Pickup Soccer', P(20, 51), 8000, 500, WORK)
chat('Building Residents', P(30, 149), 5000, 400, WORK)
chat('Familia', P(60, 65), 1500, 300, dict(es=80, chat=20))
chat('Hindi + English', P(66, 69), 900, 300, dict(hi=60, chat=40))
chat('Quiet Group', P(70, 76), 12, 200, PALS)
chat('Everyone lurks but one', P(76, 86), 900, 200, PALS, [.05, 9] + [.05] * 9)
db.commit()
with open(os.path.join(out, 'contacts.vcf'), 'w') as f:
    for i, (tel, name) in enumerate(PEOPLE):
        if i % 17 != 16: f.write(f"BEGIN:VCARD\nVERSION:3.0\nFN:{name}\nTEL;type=CELL:{tel}\nEND:VCARD\n")
db.close()
import json; print(json.dumps(truth))
