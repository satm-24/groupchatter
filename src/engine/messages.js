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
  const MAX_PEOPLE = 250;                    // you included. Who sent what is kept in one byte per text
  const OLDEST = Date.UTC(2005, 0, 1);       // before the iPhone, so an earlier date is a broken clock

  // Dates are nanoseconds since 2001 on newer systems, seconds on older ones.
  const toMs = d => typeof d !== 'number' || !Number.isFinite(d) || !d ? 0 : (Math.abs(d) > 1e12 ? d / 1e6 : d * 1000) + APPLE_EPOCH;
  // A date that can't be right is treated as no date, so one bad row can't stretch the guide over a thousand years.
  const goodMs = d => { const t = toMs(d); return t >= OLDEST && t < Date.now() + 2 * 864e5 ? t : 0; };

  // Same phone number, many spellings. Compare on the last ten digits.
  function handleKey(id) {
    const s = String(id || '').slice(0, 200).trim().toLowerCase();
    if (s.includes('@')) return s;
    let d = s.replace(/\(0\)/g, '').replace(/(\d{4})\s*(?:[,;#]|x|ext).*$/, '$1').replace(/\D/g, ''), abroad = /^[^\d+]*\+/.test(s);
    if (!abroad && /^00[1-9]\d{8}/.test(d)) { d = d.slice(2); abroad = true; }                 // 00 and 011 are other ways to write the +
    else if (!abroad && /^011[1-9]\d{9}/.test(d)) { d = d.slice(3); abroad = true; }
    d = d.replace(/^0+/, '');
    if (d.length < 7) return s;
    // Mexico and Argentina add a digit for mobiles that people often leave out.
    return abroad ? '+' + d.replace(/^521(?=\d{10}$)/, '52').replace(/^549(?=\d{10}$)/, '54') : d;
  }

  // Phone numbers and emails are masked before they ever reach the screen.
  function mask(id) {
    const s = String(id || '');
    if (s.includes('@')) { const [a, b] = s.split('@'); return a.slice(0, 2) + '…@' + b; }
    const d = s.replace(/\D/g, '');
    return d.length >= 4 ? 'Number ending ' + d.slice(-4) : 'Unknown';
  }

  /* Who owns which number. A number saved with its country code only matches that exact number. People also save numbers
   * without a country or area code, and those match the end of a longer one, unless two people share it or it's from another
   * country: +1 917 555 0101 and +91 91755 50101 end in the same ten digits and are strangers.
   * `card` is which contact it came from, so two different people called Alex can be told apart. */
  function nameBook() {
    const exact = new Map(), short = new Map(), loose = new Map(), ends = new Map(), found = new Map();
    let home = null;   // the country code this phone's own contacts leave out
    const fits = (rest, size, v) => !rest || !(v.trunk && rest[0] === '1') && (size < 9 ? !home || v.trunk || rest.startsWith(home) : rest.length < 4 && (!home || rest === home || v.trunk));
    const local = (d, ok) => {
      for (let n = Math.min(15, d.length); n > 6; n--) {
        const end = d.slice(-n), v = n < 10 ? short.get(end) : exact.get(end);
        if (v && ok(d.slice(0, -n), n, v)) return v;
      }
    };
    const look = k => {
      if (exact.has(k)) return exact.get(k);
      if (k[0] === '+') return local(k.slice(1), fits) || loose.get(k);
      if (!/^\d{7,}$/.test(k)) return undefined;
      const full = (ends.get(k.slice(-7)) || []).filter(f => f.endsWith(k) && fits(f.slice(1, -k.length), k.length, {}));
      return local(k, fits) || (full.length === 1 ? exact.get(full[0]) : undefined);
    };
    const find = k => { if (!found.has(k)) found.set(k, look(k)); return found.get(k); };
    return {
      get size() { return exact.size; },
      cards: 0,
      add(id, name, card) {
        const k = handleKey(id), n = tidy(name);
        if (!n || (!k.includes('@') && !/^\+?\d{7,}$/.test(k))) return;
        // A contact saved as its own number has no name. Showing it would put the number on screen.
        if (/\S@\S+\.\S/.test(n) || (!/\p{L}{2}/u.test(n) && (n.match(/\p{Nd}/gu) || []).length > 4)) return;
        const v = { name: n, card: card === undefined ? 0 : card, trunk: /^\D*0/.test(String(id)) && k[0] !== '+' };
        exact.set(k, v); found.clear();
        if (/^\d{7,9}$/.test(k)) short.set(k, short.has(k) && (short.get(k) || {}).name !== n ? null : v);
        if (k[0] !== '+') return;
        const end = k.slice(-7), l = ends.get(end); if (!l) ends.set(end, [k]); else if (l.length < 40 && !l.includes(k)) l.push(k);
        // +44 020 7946 0000: the 0 shouldn't be there, but people leave it in.
        for (const i of [2, 3, 4]) if (k[i] === '0' && k.length > 11) loose.set(k.slice(0, i) + k.slice(i + 1), v);
      },
      // Works out the home country from the numbers in the file: the code most saved numbers are missing.
      settle(keys) {
        const n = new Map(); home = null; found.clear();
        for (const k of keys) if (k[0] === '+' && !exact.has(k)) local(k.slice(1), (rest, size) => { if (size > 7 && rest && rest.length < 4) n.set(rest, (n.get(rest) || 0) + 1); return false; });
        const top = [...n].sort((a, b) => b[1] - a[1])[0]; home = top ? top[0] : null; found.clear();
        return home;
      },
      get: k => (find(k) || {}).name,
      card: k => (find(k) || {}).card
    };
  }
  // Names and titles come from the file, so line breaks and invisible characters that could flip or hide text come out.
  const tidy = t => [...String(t || '').slice(0, 400).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, 60).join('');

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
      else if (field === 'END') { const card = ++book.cards; for (const id of ids) book.add(id, fn, card); fn = ''; ids = []; }
    }
  }

  // The contacts database inside an iPhone backup. Same rule: names, phone numbers and emails only.
  function readAddressBook(db, book) {
    if (!db.has('ABPerson') || !db.has('ABMultiValue')) return;
    const names = new Map(), base = book.cards;
    db.scan('ABPerson', ['ROWID', 'First', 'Last', 'Organization', 'Nickname'], ([id, first, last, org, nick]) => {
      names.set(id, [first, last].filter(Boolean).join(' ') || org || nick || ''); book.cards = Math.max(book.cards, base + id);
    });
    db.scan('ABMultiValue', ['record_id', 'property', 'value'], ([who, kind, v]) => {
      if ((kind === 3 || kind === 4) && v) book.add(v, names.get(who), base + who);   // 3 is a phone number, 4 is an email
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
    const home = contacts.settle(new Set([...handles.values()].map(h => h.key)));
    // Older texts can list a number without its country code. If exactly one full number ends that way, it's the same phone.
    const ends = new Map();
    for (const { key } of handles.values()) if (key[0] === '+') { const e = key.slice(-9); if (!ends.has(e)) ends.set(e, new Set()); if (ends.get(e).size < 40) ends.get(e).add(key); }
    for (const hd of handles.values()) if (/^\d{9,}$/.test(hd.key)) {
      const same = [...ends.get(hd.key.slice(-9)) || []].filter(f => { const rest = f.slice(1, -hd.key.length); return f.endsWith(hd.key) && rest.length < 4 && (!rest || !home || rest === home); });
      if (same.length === 1) hd.key = same[0];
    }

    const chats = new Map();
    db.scan('chat', ['ROWID', 'display_name', 'style', 'chat_identifier'], ([id, title, style, ident]) => {
      chats.set(id, { id, title: tidy(title), group: style === 43, ident: ident || '', handles: [], ids: [], first: Infinity, last: 0 });
    });
    db.scan('chat_handle_join', ['chat_id', 'handle_id'], ([c, h]) => {
      const chat = chats.get(c), hd = handles.get(h);
      if (chat && hd) chat.handles.push(hd);
    });
    db.scan('chat_message_join', ['chat_id', 'message_id', 'message_date'], ([c, m, d]) => {
      const chat = chats.get(c);
      if (!chat) return;
      chat.ids.push(m);
      const t = goodMs(d);
      if (t) { if (t < chat.first) chat.first = t; if (t > chat.last) chat.last = t; }
    });

    // Two contacts can share a name. If both are in one chat they're two people, not one person's phone and email.
    const twins = new Set();
    for (const c of chats.values()) {
      const seen = new Map();
      for (const hd of c.handles) {
        const name = contacts.get(hd.key), card = contacts.card(hd.key);
        if (!name) continue;
        if (seen.has(name) && seen.get(name) !== card) twins.add(name); else seen.set(name, card);
      }
    }
    const keyOf = hd => { const name = contacts.get(hd.key); return !name ? hd.key : twins.has(name) ? 'n:' + name + '#' + contacts.card(hd.key) : 'n:' + name; };

    // One conversation is often split across several rows (SMS and iMessage, phone and
    // email). Fold rows with the same people and the same title back together.
    const rooms = new Map();
    for (const c of chats.values()) {
      if (!c.ids.length || !c.handles.length) continue;
      const people = new Map();
      for (const h of c.handles) {
        const name = contacts.get(h.key), pk = keyOf(h);
        if (!people.has(pk)) people.set(pk, { key: pk, name: name || mask(h.raw), known: !!name });
      }
      apart([...people.values()]);
      const rk = (c.group ? 'g|' + c.title : 'd') + '|' + [...people.keys()].sort().join('|');
      let r = rooms.get(rk);
      if (!r) rooms.set(rk, r = { title: c.title, group: c.group, people: [...people.values()], ids: [], first: Infinity, last: 0 });
      for (const i of c.ids) r.ids.push(i);
      r.first = Math.min(r.first, c.first); r.last = Math.max(r.last, c.last);
    }
    const list = [...rooms.values()].sort((a, b) => b.ids.length - a.ids.length);
    list.forEach((r, i) => {
      r.id = i;
      r.ids = Float64Array.from(new Set(r.ids)).sort();   // a text listed twice is still one text
      r.count = r.ids.length;
      r.size = r.people.length + 1;
      r.tooBig = r.size > MAX_PEOPLE;
    });
    return { rooms: list, handles, keyOf };
  }

  // Puts a number after a repeated name, so nobody in the chat looks like somebody else.
  function apart(people) {
    const n = new Map();
    for (const p of people) { const k = p.name.toLowerCase(), at = (n.get(k) || 0) + 1; n.set(k, at); if (at > 1) p.name += ` (${at})`; }
  }

  /* emit({ t, who, text, tap, target, re, guid, media }) per message.
   * who: 0 is you, 1.. follows room.people. Gives back how many rows it couldn't place: no sender, or a date that can't be right. */
  function load(db, idx, room, contacts, withText, emit) {
    const whoOf = new Map();
    room.people.forEach((p, i) => whoOf.set(p.key, i + 1));
    const who = (h) => {
      const hd = idx.handles.get(h);
      if (!hd) return -1;
      const name = contacts.get(hd.key), k = idx.keyOf(hd);
      if (!whoOf.has(k)) {
        if (room.people.length + 1 >= MAX_PEOPLE) return -1;
        // Someone who has since left the chat.
        let label = name || mask(hd.raw), n = 1; while (room.people.some(p => p.name === label)) label = `${name || mask(hd.raw)} (${++n})`;
        room.people.push({ key: k, name: label, known: !!name, left: true });
        whoOf.set(k, room.people.length);
      }
      return whoOf.get(k);
    };
    // The privacy switch is right here: without `withText` the word columns are not in the list.
    const cols = ['handle_id', 'is_from_me', 'date', 'guid', 'associated_message_type', 'associated_message_guid', 'item_type', 'cache_has_attachments', 'date_retracted', 'thread_originator_guid'];
    const W = cols.length; let lost = 0;
    if (withText) cols.push('text', 'attributedBody');
    db.scan('message', cols, (r) => {
      if (r[6]) return;                          // "Bea named the conversation", joins, leaves
      if (r[8]) return;                          // unsent
      const w = r[1] ? 0 : who(r[0]), t = goodMs(r[2]);
      if (w < 0 || !t) { lost++; return; }
      const tap = r[4] || 0;
      if (tap && !((tap >= 2000 && tap <= 2007) || (tap >= 3000 && tap <= 3007))) return;
      let text = null;
      if (withText && !tap) {
        text = typeof r[W] === 'string' && r[W] || (r[W + 1] instanceof Uint8Array && decodeBody(r[W + 1])) || '';
        text = text.replace(/[\uFFFC\uFFFD]/g, '').slice(0, 4000);
      }
      const target = tap && r[5] ? String(r[5]).replace(/^(p:\d+\/|bp:)/, '') : null;
      emit({ t, who: w, text, tap, target, re: r[9] ? String(r[9]) : null, guid: r[3], media: !!r[7] });
    }, room.ids);
    return lost;
  }

  return { index, load, nameBook, parseVcards, readAddressBook, decodeBody, handleKey, mask, toMs, MAX_PEOPLE };
})();
