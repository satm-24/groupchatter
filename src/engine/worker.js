/* The sealed room. Message text is only ever handled in here.
 *
 * Before anything else runs, every way out of this worker is removed. The page's own
 * security policy already blocks the network. This is a second lock on the same door. */
(() => {
  const g = self;
  const EXITS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'caches',
    'BroadcastChannel', 'Worker', 'SharedWorker', 'RTCPeerConnection', 'Notification', 'cookieStore', 'fetchLater', 'eval', 'Function'];
  for (const k of EXITS) {
    for (let o = g; o; o = Object.getPrototypeOf(o)) { try { delete o[k]; } catch (e) { /* locked by the browser */ } }
    try { Object.defineProperty(g, k, { value: undefined, writable: false, configurable: false }); } catch (e) { /* already gone */ }
  }

  const rawPost = g.postMessage.bind(g);
  let S = null;
  const fresh = () => ({ mode: 'gist', demo: false, now: Date.now(), db: null, idx: null, contacts: PD_MESSAGES.nameBook(), added: null, rooms: [], room: null, chat: null, names: [] });
  S = fresh();

  /* The exit gate. Everything leaving this worker passes through here, and any text that
   * is not a name, a chat title or a word from our own lists stops the message.
   * Quotes pass only in Receipts mode. */
  const known = new Set();
  for (const s of PD_LEX.slang) known.add(s.term);
  const FIXED = new Set(['numbers', 'gist', 'receipts', 'ready', 'rooms', 'names', 'report', 'overlap', 'error', 'progress', 'wiped', 'plans', 'maybe', 'cancel', 'down', 'clown',
    'sunny', 'hater', 'slang', 'formal', 'yap', 'night', 'start', 'kill', 'double', 'slow', 'fast', 'hype', 'caps', 'lurk', 'not-sqlite', 'damaged', 'encoding',
    'no-table', 'not-messages', 'empty', 'unknown', 'too-big', 'gate', 'probe', '']);
  // The word clouds may use any single word on the mood model's list or the extra list, but only in the one place meant for it.
  let listed = null;
  const onList = v => (listed = listed || new Set([...PD_MOOD.words().filter(w => /^[a-z]{3,}$/.test(w)), ...PD_LEX.extra])).has(v);
  const isEmoji = s => s.length <= 8 && /^[\p{Extended_Pictographic}\uFE0F\u200D]+$/u.test(s);
  // Field names are checked too, and only plain lists and records get through, so nothing can ride out as a label or inside some other kind of container.
  const FIELDS = new Set(('type seq report code n of gone at added named unnamed max hidden rooms id title group people name known count first last size tooBig demo names room lost groups solo here ' +
    'mode from to total quiet words unread foreign pair hush who talk days run dawn dusk then now crowd jinx a b asked ignored half silent regulars before reply weeks t by streak busiest activeDays planCount cloud w all each awards rows d v lead close quote text locked none ' +
    'i msgs share wpm mood pos neg posN negN moodN sweet plans maybes downs cancels answered laughs given got night nightN hours doubles starts kills media z m x formal caps questions taps slang emoji score').split(' '));
  const plain = v => { const p = Object.getPrototypeOf(v); return p === null || p === Object.prototype; };
  function gate(v, key, depth) {
    if (depth > 9) throw new Error('gate');
    if (v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean') return;
    if (typeof v === 'string') {
      if (key === 'text' && S.mode === 'receipts' && v.length <= 110) return;
      if (key === 'w' && onList(v)) return;
      if (FIXED.has(v) || known.has(v) || isEmoji(v)) return;
      throw new Error('gate');
    }
    if (Array.isArray(v)) { for (const x of v) gate(x, key, depth + 1); return; }
    if (typeof v !== 'object' || !plain(v)) throw new Error('gate');
    for (const k of Object.keys(v)) { if (!FIELDS.has(k)) throw new Error('gate'); gate(v[k], k, depth + 1); }
  }
  function send(msg) {
    try { gate(msg, '', 0); } catch (e) { rawPost({ type: 'error', code: 'gate' }); return; }
    rawPost(msg);
  }

  const source = (f) => {
    const r = new FileReaderSync();
    return { size: f.size, readAt: (o, n) => new Uint8Array(r.readAsArrayBuffer(f.slice(o, o + n))) };
  };
  // Reads one contacts file into the name book. Says how many numbers and emails it added.
  function addContacts(f, book) {
    const before = book.size;
    try {
      const head = String.fromCharCode(...source(f).readAt(0, Math.min(15, f.size)));
      if (head === 'SQLite format 3') PD_MESSAGES.readAddressBook(new PD_SQLITE.Database(source(f), null), book);
      else PD_MESSAGES.parseVcards(new FileReaderSync().readAsText(f), book);
    } catch (e) { /* A bad contacts file only costs you the names. */ }
    return book.size - before;
  }
  const LISTED = 1500;   // the busiest chats. Only names from these have been cleared to leave the reader
  function sendRooms(at) {
    const list = S.rooms.slice(0, LISTED);
    for (const r of list) { known.add(r.title); for (const p of r.people) known.add(p.name); }
    const all = new Map();
    for (const r of S.rooms) if (!r.tooBig) for (const p of r.people) all.set(p.key, p.known);
    const named = [...all.values()].filter(Boolean).length;
    send({ type: 'rooms', demo: S.demo, at: at === undefined ? null : at, added: S.added, named, unnamed: all.size - named, max: PD_MESSAGES.MAX_PEOPLE, hidden: S.rooms.length - list.length, rooms: list.map(r => ({
      id: r.id, title: r.title, group: r.group, people: r.people.map(p => ({ name: p.name, known: p.known })), count: r.count, first: r.first, last: r.last, size: r.size, tooBig: r.tooBig })) });
  }

  const on = {
    demo(m) { S = fresh(); S.demo = true; S.mode = m.mode; S.now = m.now || Date.now(); S.rooms = PD_DEMO.rooms(S.now); sendRooms(); },
    async open(m) {
      S = fresh(); S.mode = m.mode;
      for (const f of m.contacts || []) S.added = (S.added || 0) + addContacts(f, S.contacts);
      S.db = new PD_SQLITE.Database(source(m.db), m.wal ? source(m.wal) : null);
      S.idx = PD_MESSAGES.index(S.db, S.contacts);
      S.rooms = S.idx.rooms;
      if (!S.rooms.length) { send({ type: 'error', code: 'empty' }); return; }
      sendRooms();
    },
    // Contacts added after the chats were opened. The last file in the list is the new one.
    names(m) {
      if (!S.db) return;
      const book = PD_MESSAGES.nameBook(); let n = 0;
      for (const f of m.contacts) n = addContacts(f, book);
      send({ type: 'names', n });
      if (!n) return;
      // Names can fold two rows of the same person into one chat, so find the open chat again by its first text.
      const mark = S.room ? S.room.ids[0] : null;
      S.contacts = book; S.added = book.size; S.room = S.chat = null;
      S.idx = PD_MESSAGES.index(S.db, S.contacts); S.rooms = S.idx.rooms;
      sendRooms(mark === null ? undefined : S.rooms.findIndex(r => r.ids.includes(mark)));
    },
    pick(m) {
      const room = S.rooms.find(r => r.id === m.room);
      if (!room) throw new Error('unknown');
      if (room.tooBig) { send({ type: 'error', code: 'too-big' }); return; }
      S.room = room;
      const c = PD_ANALYZE.collector(S.mode), withText = S.mode !== 'numbers';
      // Reading only what the person asked for: nothing outside `since` is kept.
      const since = m.since || 0;
      let n = 0, lost = 0;
      const emit = x => { if (x.t >= since) c.add(x); if (++n % 20000 === 0) send({ type: 'progress', n, of: room.count }); };
      if (S.demo) PD_DEMO.load(room.id, S.now, withText, emit);
      else lost = PD_MESSAGES.load(S.db, S.idx, room, S.contacts, withText, emit);
      for (const p of room.people) known.add(p.name);
      known.add('You');
      S.chat = c.done(['You', ...room.people.map(p => p.name)]);
      send({ type: 'ready', room: room.id, lost, n: S.chat.n, first: S.chat.n ? S.chat.T[0] : null, last: S.chat.n ? S.chat.T[S.chat.n - 1] : null, names: S.chat.names, known: [true, ...room.people.map(p => !!p.known)] });
    },
    report(m) { if (S.chat) send({ type: 'report', seq: m.seq, report: PD_ANALYZE.report(S.chat, m.from, m.to) }); },
    overlap() {
      // Who you share group chats with. Membership only, no messages.
      const all = S.rooms.slice(0, LISTED).filter(r => r.group && r.people.length > 1), groups = all.filter((r, k) => k < 60 || r === S.room);
      const people = new Map();
      groups.forEach((r, gi) => r.people.forEach(p => { if (!people.has(p.key)) people.set(p.key, { name: p.name, groups: [], solo: 0 }); people.get(p.key).groups.push(gi); }));
      for (const r of S.rooms) if (!r.group && r.people.length === 1 && people.has(r.people[0].key)) people.get(r.people[0].key).solo += r.count;
      const inRoom = new Map(S.room ? S.room.people.map((p, k) => [p.key, k + 1]) : []);   // where each person sits in the open chat
      const rows = [...people.entries()].map(([k, p]) => ({ ...p, here: inRoom.has(k), i: inRoom.get(k) || 0 })).sort((a, b) => b.groups.length - a.groups.length || b.here - a.here);
      // Everyone in the open chat comes along, however many people your other chats have.
      const near = rows.filter(p => p.here).slice(0, 60), far = rows.filter(p => !p.here).slice(0, 10);
      send({ type: 'overlap', groups: groups.map(r => ({ title: r.title, size: r.size, count: r.count, id: r.id, names: r.title ? [] : r.people.slice(0, 3).map(p => p.name) })), people: rows.filter(p => near.includes(p) || far.includes(p)) });
    },
    // Used by the "try to leak it" test on the safety page: how many exits are really gone.
    probe() { send({ type: 'probe', gone: EXITS.filter(k => typeof g[k] === 'undefined').length, of: EXITS.length }); },
    wipe() { S = fresh(); send({ type: 'wiped' }); }
  };
  g.onmessage = async (e) => {
    const m = e.data || {};
    try { if (Object.prototype.hasOwnProperty.call(on, m.type)) await on[m.type](m); }
    catch (err) { send({ type: 'error', code: FIXED.has(err && err.code) ? err.code : 'unknown' }); }
  };
})();
