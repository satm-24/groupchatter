"""Builds a fake Messages database shaped like the real one, for tests only.
Usage: python3 test/make_fixture.py OUTDIR [message_count]"""
import os, random, shutil, sqlite3, struct, sys, time
out = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 6000
os.makedirs(out, exist_ok=True)
live = os.path.join(out, "live.db")
OURS = ['live.db', 'live.db-wal', 'live.db-shm', 'chat.db', 'chat.db-wal', 'contacts.vcf', '31bb7ba8914766d4ba40d6dfb6113c8b614be442', 'notes.txt', 'fixture.txt']
if os.listdir(out) and not os.path.exists(os.path.join(out, 'fixture.txt')): sys.exit('That folder already has files in it. Pick an empty one.')
for f in OURS:
    if os.path.exists(os.path.join(out, f)): os.remove(os.path.join(out, f))
open(os.path.join(out, 'fixture.txt'), 'w').write('Made by make_fixture.py. Fake data.')
random.seed(7)
db = sqlite3.connect(live); c = db.cursor()
c.executescript("""
PRAGMA page_size=4096; PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;
CREATE TABLE handle (ROWID INTEGER PRIMARY KEY AUTOINCREMENT UNIQUE, id TEXT NOT NULL, country TEXT, service TEXT NOT NULL, uncanonicalized_id TEXT, person_centric_id TEXT, UNIQUE (id, service) );
CREATE TABLE chat (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, style INTEGER, state INTEGER, account_id TEXT, properties BLOB, chat_identifier TEXT, service_name TEXT, room_name TEXT, account_login TEXT, is_archived INTEGER DEFAULT 0, last_addressed_handle TEXT, display_name TEXT, group_id TEXT);
CREATE TABLE message (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, text TEXT, replace INTEGER DEFAULT 0, service_center TEXT, handle_id INTEGER DEFAULT 0, subject TEXT, country TEXT, attributedBody BLOB, version INTEGER DEFAULT 0, type INTEGER DEFAULT 0, service TEXT, account TEXT, account_guid TEXT, error INTEGER DEFAULT 0, date INTEGER, date_read INTEGER, date_delivered INTEGER, is_delivered INTEGER DEFAULT 0, is_finished INTEGER DEFAULT 0, is_emote INTEGER DEFAULT 0, is_from_me INTEGER DEFAULT 0, is_empty INTEGER DEFAULT 0, is_delayed INTEGER DEFAULT 0, is_read INTEGER DEFAULT 0, cache_has_attachments INTEGER DEFAULT 0, item_type INTEGER DEFAULT 0, other_handle INTEGER DEFAULT 0, group_title TEXT, group_action_type INTEGER DEFAULT 0, balloon_bundle_id TEXT, payload_data BLOB, message_summary_info BLOB);
ALTER TABLE message ADD COLUMN associated_message_guid TEXT;
ALTER TABLE message ADD COLUMN associated_message_type INTEGER DEFAULT 0;
CREATE TABLE chat_message_join (chat_id INTEGER REFERENCES chat (ROWID) ON DELETE CASCADE, message_id INTEGER REFERENCES message (ROWID) ON DELETE CASCADE, message_date INTEGER DEFAULT 0, PRIMARY KEY (chat_id, message_id));
CREATE TABLE chat_handle_join (chat_id INTEGER REFERENCES chat (ROWID) ON DELETE CASCADE, handle_id INTEGER REFERENCES handle (ROWID) ON DELETE CASCADE, UNIQUE(chat_id, handle_id));
CREATE INDEX message_idx_date ON message(date);
""")
def body(s):
    b = s.encode()
    n = bytes([len(b)]) if len(b) < 0x80 else b"\x81" + struct.pack("<H", len(b)) if len(b) < 0x8000 else b"\x82" + struct.pack("<I", len(b))
    return (b"\x04\x0bstreamtyped\x81\xe8\x03\x84\x01@\x84\x84\x84\x12NSAttributedString\x00\x84\x84\x08NSObject\x00\x85\x92\x84\x84\x84\x08NSString\x01\x94\x84\x01+"
            + n + b + b"\x86\x84\x02iI\x01" + bytes([min(len(s), 127)]) + b"\x92\x84\x84\x84\x0cNSDictionary\x00\x94\x84\x01i\x01\x92\x84\x96\x96\x1d__kIMMessagePartAttributeName\x86\x92\x84\x84\x84\x08NSNumber\x00\x84\x84\x07NSValue\x00\x94\x84\x01*\x84\x99\x99\x00\x86\x86\x86")
people = [("+14155550101", "iMessage"), ("+14155550102", "iMessage"), ("+14155550103", "iMessage"), ("+14155550103", "SMS"), ("bea@example.com", "iMessage"), ("+442079460000", "iMessage")]
for p in people: c.execute("INSERT INTO handle(id,service) VALUES(?,?)", p)
for i in range(260): c.execute("INSERT INTO handle(id,service) VALUES(?,?)", (f"+1212555{i:04d}", "iMessage"))
chats = [(43, "Canary Club", [1, 2, 3, 5]), (45, "", [3]), (45, "", [4]), (43, "", [1, 6]), (43, "Huge Group", list(range(7, 267))), (43, "SECRETTITLE other", [1, 2])]
for i, (style, name, hs) in enumerate(chats, 1):
    c.execute("INSERT INTO chat(guid,style,display_name,chat_identifier) VALUES(?,?,?,?)", (f"chat{i}", style, name, f"id{i}"))
    for h in hs: c.execute("INSERT INTO chat_handle_join VALUES(?,?)", (i, h))
base = int((time.time() - 978307200 - 500 * 86400) * 1e9); step = int(495 * 86400e9 / N)
says = ["who's down for tacos tonight", "maybe, lemme check", "i can't make it anymore something came up", "bet i'm so down", "lmaooo 💀", "love this so much ❤️", "i hate it here, this is the worst", "Would anyone like to come for supper?", "lowkey this is mid no cap", "my number is 415 555 0199 and email me at secret.person@example.com", "ok see you at 1200 Mission Street", "hospital called about grandpa", "just got home"]
def msg(i, chat, h, me, s, blob, tap=0, target=None, item=0):
    c.execute("INSERT INTO message(guid,text,attributedBody,handle_id,date,is_from_me,item_type,associated_message_guid,associated_message_type,service,payload_data) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      (f"G-{i}", None if blob else s, body(s) if blob else None, 0 if me else h, base + i * step, int(me), item, target, tap, "iMessage", None))
    c.execute("INSERT INTO chat_message_join VALUES(?,?,?)", (chat, c.lastrowid, base + i * step))
for i in range(N):
    chat = random.choices([1, 2, 3, 4, 5, 6], [60, 10, 8, 8, 4, 10])[0]
    hs = chats[chat - 1][2]; me = random.random() < .25; h = random.choice(hs)
    if i % 9 == 4 and i > 10: msg(i, chat, h, me, "Laughed at “x”", False, 2003, f"p:0/G-{i-1}"); continue
    if i % 97 == 0: msg(i, chat, h, me, "", False, item=2); continue
    s = random.choice(says) + f" CANARY{i % 1000}"   # three digits, because a text with a longer number in it is never quoted
    if i % 211 == 0: s = "long " + "CANARYLONG and so on " * 900   # spills across many pages
    msg(i, chat, h, me, s, i % 3 != 0)
    if i == int(N * .8):   # older 80% goes in the main file, the rest stays in the -wal file
        db.commit(); db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
db.commit()
shutil.copy(live, os.path.join(out, "chat.db")); shutil.copy(live + "-wal", os.path.join(out, "chat.db-wal"))
open(os.path.join(out, "contacts.vcf"), "w").write("BEGIN:VCARD\nVERSION:3.0\nFN:Priya N\nTEL;type=CELL:(415) 555-0101\nEND:VCARD\nBEGIN:VCARD\nFN:Theo\nitem1.TEL:+1 415 555 0103\nEND:VCARD\nBEGIN:VCARD\nFN:Bea <img src=x onerror=alert(1)>\nEMAIL:Bea@Example.com\nEND:VCARD\n")
# The contacts database as it sits in an iPhone backup. Dee is saved without an area code.
ab = sqlite3.connect(os.path.join(out, "31bb7ba8914766d4ba40d6dfb6113c8b614be442"))
ab.executescript("""
CREATE TABLE ABPerson (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, First TEXT, Last TEXT, Middle TEXT, FirstPhonetic TEXT, MiddlePhonetic TEXT, LastPhonetic TEXT, Organization TEXT, Department TEXT, Note TEXT, Kind INTEGER, Birthday TEXT, JobTitle TEXT, Nickname TEXT);
CREATE TABLE ABMultiValue (UID INTEGER PRIMARY KEY, record_id INTEGER, property INTEGER, identifier INTEGER, label INTEGER, value TEXT);
""")
for first, last, org, vals in [("Priya", "N", None, [(3, "(415) 555-0101"), (5, None)]), ("Dee", None, None, [(3, "555-0102")]), (None, None, "Theo's Tacos", [(3, "+1 415 555 0103")]), ("Bea", "B", None, [(4, "Bea@Example.com"), (22, "http://secret.person")])]:
    who = ab.execute("INSERT INTO ABPerson(First,Last,Organization,Note) VALUES(?,?,?,?)", (first, last, org, "PRIVATENOTE")).lastrowid
    for prop, v in vals: ab.execute("INSERT INTO ABMultiValue(record_id,property,value) VALUES(?,?,?)", (who, prop, v))
ab.commit(); ab.close()
print("sqlite truth", {r[0]: r[1] for r in c.execute("SELECT chat_id,count(*) FROM chat_message_join GROUP BY 1")}, "max", c.execute("SELECT max(ROWID) FROM message").fetchone()[0])
open(os.path.join(out, "notes.txt"), "w").write("not a database, just a text file " * 20)
db.close()
