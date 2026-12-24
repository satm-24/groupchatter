/* Turns the raw Messages database into people, chats and messages.
 *
 * Two stages, on purpose:
 *   index()  reads only who is in which chat and how many messages each has. No message
 *            is opened.
 *   load()   opens messages for the ONE chat the person picked, and only the columns
 *            their privacy mode allows.
 */
const PD_MESSAGES = (() => {
  const APPLE_EPOCH = 978307200000;
  const MAX_PEOPLE = 15;

  // Dates are nanoseconds since 2001 on newer systems, seconds on older ones.
  const toMs = d => !d ? 0 : (Math.abs(d) > 1e12 ? d / 1e6 : d * 1000) + APPLE_EPOCH;

  // Same phone number, many spellings. Compare on the last ten digits.
  function handleKey(id) {
    const s = String(id || '').trim().toLowerCase();
    if (s.includes('@')) return s;
    const d = s.replace(/\D/g, '').replace(/^0+/, '');   // 020 7946 0000 and +44 20 7946 0000 are one phone
    return d.length >= 7 ? d.slice(-10) : s;
  }

  // Phone numbers and emails are masked before they ever reach the screen.
  function mask(id) {
    const s = String(id || '');
    if (s.includes('@')) { const [a, b] = s.split('@'); return a.slice(0, 2) + '…@' + b; }
    const d = s.replace(/\D/g, '');
    return d.length >= 4 ? 'Number ending ' + d.slice(-4) : 'Unknown';
  }

  /* Who owns which number. People save numbers without an area or country code, so a short
   * number (7 to 9 digits) also matches the end of a longer one, unless two people share it. */
  function nameBook() {
    const exact = new Map(), short = new Map();
    return {
      get size() { return exact.size; },
      add(id, name) {
        const k = handleKey(id), n = String(name || '').trim().slice(0, 60);
        if (!n || (!k.includes('@') && !/^\d{7,}$/.test(k))) return;
        exact.set(k, n);
        if (/^\d{7,9}$/.test(k)) short.set(k, short.has(k) && short.get(k) !== n ? null : n);
      },
      get(k) {
        if (exact.has(k)) return exact.get(k);
        if (/^\d{10}$/.test(k)) for (const len of [9, 8, 7]) { const n = short.get(k.slice(-len)); if (n) return n; }
        return undefined;
      }
    };
  }

  // A contacts export from a Mac. Only names, phone numbers and emails are looked at.
  function parseVcards(text, book) {
    const lines = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    let fn = '', ids = [];
    for (const line of lines) {
      const c = line.indexOf(':');
      if (c < 0) continue;
      const field = line.slice(0, c).split(';')[0].replace(/^item\d+\./i, '').toUpperCase();
      const v = line.slice(c + 1).trim();
      if (field === 'BEGIN') { fn = ''; ids = []; }
      else if (field === 'FN') fn = v.replace(/\\([,;\\])/g, '$1');
      else if (field === 'TEL' || field === 'EMAIL') ids.push(v.replace(/^(tel|mailto):/i, ''));
      else if (field === 'END') for (const id of ids) book.add(id, fn);
    }
  }

  // The contacts database inside an iPhone backup. Same rule: names, phone numbers and emails only.
  function readAddressBook(db, book) {
    if (!db.has('ABPerson') || !db.has('ABMultiValue')) return;
    const names = new Map();
    db.scan('ABPerson', ['ROWID', 'First', 'Last', 'Organization', 'Nickname'], ([id, first, last, org, nick]) => {
      names.set(id, [first, last].filter(Boolean).join(' ') || org || nick || '');
    });
    db.scan('ABMultiValue', ['record_id', 'property', 'value'], ([who, kind, v]) => {
      if ((kind === 3 || kind === 4) && v) book.add(v, names.get(who));   // 3 is a phone number, 4 is an email
    });
  }

  /* Since macOS Ventura most messages keep their words in `attributedBody`, Apple's old
   * "typedstream" format, and leave `text` empty. The words are the first NSString. */
  const NEEDLE = [0x4e, 0x53, 0x53, 0x74, 0x72, 0x69, 0x6e, 0x67]; // "NSString"
  function decodeBody(b) {
    if (!b || b.length < 20) return null;
    let i = -1;
    outer: for (let k = 0; k < b.length - 12; k++) {
      for (let j = 0; j < 8; j++) if (b[k + j] !== NEEDLE[j]) continue outer;
      i = k + 8; break;
    }
    if (i < 0) return null;
    const stop = Math.min(b.length, i + 24);
    while (i < stop && b[i] !== 0x2b) i++;     // '+' marks the start of raw characters
    if (i >= stop) return null;
    i++;
    let n = b[i++];
    if (n === 0x81) { n = b[i] | (b[i + 1] << 8); i += 2; }
    else if (n === 0x82) { n = (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; i += 4; }
    else if (n > 0x82) return null;
    if (n > b.length - i) return null;
    return new TextDecoder('utf-8').decode(b.subarray(i, i + n));
  }

  function index(db, contacts) {
    for (const t of ['message', 'chat', 'handle', 'chat_message_join', 'chat_handle_join']) {
      if (!db.has(t)) throw new PD_SQLITE.BadFile('not-messages', 'This database is not from Messages');
    }
    const handles = new Map();
    db.scan('handle', ['ROWID', 'id'], ([id, h]) => { handles.set(id, { key: handleKey(h), raw: h }); });

    const chats = new Map();
    db.scan('chat', ['ROWID', 'display_name', 'style', 'chat_identifier'], ([id, title, style, ident]) => {
      chats.set(id, { id, title: title || '', group: style === 43, ident: ident || '', handles: [], ids: [], first: Infinity, last: 0 });
    });
    db.scan('chat_handle_join', ['chat_id', 'handle_id'], ([c, h]) => {
      const chat = chats.get(c), hd = handles.get(h);
      if (chat && hd) chat.handles.push(hd);
    });
    db.scan('chat_message_join', ['chat_id', 'message_id', 'message_date'], ([c, m, d]) => {
      const chat = chats.get(c);
      if (!chat) return;
      chat.ids.push(m);
      const t = toMs(d);
      if (t) { if (t < chat.first) chat.first = t; if (t > chat.last) chat.last = t; }
    });

    // One conversation is often split across several rows (SMS and iMessage, phone and
    // email). Fold rows with the same people and the same title back together.
    const rooms = new Map();
    for (const c of chats.values()) {
      if (!c.ids.length || !c.handles.length) continue;
      const people = new Map();
      for (const h of c.handles) {
        const name = contacts.get(h.key);
        const pk = name ? 'n:' + name : h.key;
        if (!people.has(pk)) people.set(pk, { key: pk, name: name || mask(h.raw), known: !!name });
      }
      const rk = (c.group ? 'g|' + c.title : 'd') + '|' + [...people.keys()].sort().join('|');
      let r = rooms.get(rk);
      if (!r) rooms.set(rk, r = { title: c.title, group: c.group, people: [...people.values()], ids: [], first: Infinity, last: 0 });
      for (const i of c.ids) r.ids.push(i);
      r.first = Math.min(r.first, c.first); r.last = Math.max(r.last, c.last);
    }
    const list = [...rooms.values()].sort((a, b) => b.ids.length - a.ids.length);
    list.forEach((r, i) => {
      r.id = i;
      r.ids = Float64Array.from(r.ids).sort();
      r.count = r.ids.length;
      r.size = r.people.length + 1;
      r.tooBig = r.size > MAX_PEOPLE;
    });
    return { rooms: list, handles };
  }

  /* emit({ t, who, text, tap, target, guid, media }) per message.
   * who: 0 is you, 1.. follows room.people. */
  function load(db, idx, room, contacts, withText, emit) {
    const whoOf = new Map();
    room.people.forEach((p, i) => whoOf.set(p.key, i + 1));
    const who = (h) => {
      const hd = idx.handles.get(h);
      if (!hd) return -1;
      const name = contacts.get(hd.key);
      const k = name ? 'n:' + name : hd.key;
      if (!whoOf.has(k)) {
        if (room.people.length + 1 >= MAX_PEOPLE) return -1;
        room.people.push({ key: k, name: name || mask(hd.raw), known: !!name, left: true });
        whoOf.set(k, room.people.length);
      }
      return whoOf.get(k);
    };
    // The privacy switch is right here: without `withText` the word columns are not in the list.
    const cols = ['handle_id', 'is_from_me', 'date', 'guid', 'associated_message_type', 'associated_message_guid', 'item_type', 'cache_has_attachments'];
    if (withText) cols.push('text', 'attributedBody');
    db.scan('message', cols, (r) => {
      if (r[6]) return;                          // "Bea named the conversation", joins, leaves
      const w = r[1] ? 0 : who(r[0]);
      if (w < 0) return;
      const tap = r[4] || 0;
      if (tap && !((tap >= 2000 && tap <= 2007) || (tap >= 3000 && tap <= 3007))) return;
      let text = null;
      if (withText && !tap) {
        text = r[8] || decodeBody(r[9]) || '';
        text = text.replace(/[\uFFFC\uFFFD]/g, '').slice(0, 4000);
      }
      const target = tap && r[5] ? String(r[5]).replace(/^(p:\d+\/|bp:)/, '') : null;
      emit({ t: toMs(r[2]), who: w, text, tap, target, guid: r[3], media: !!r[7] });
    }, room.ids);
  }

  return { index, load, nameBook, parseVcards, readAddressBook, decodeBody, handleKey, mask, toMs, MAX_PEOPLE };
})();
