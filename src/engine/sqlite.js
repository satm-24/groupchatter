/* A tiny, read-only SQLite reader.
 *
 * Why write one: the usual route is a 1 MB compiled database engine from a package
 * registry. That is a lot of code to trust with someone's texts. This file can only
 * read. It has no way to write, no way to run SQL, and it opens pages one at a time,
 * so a 2 GB file never has to be loaded whole.
 *
 * Every offset that comes out of the file is checked before it is used, because the
 * file is untrusted input.
 */
const PD_SQLITE = (() => {
  const BLOCK = 1 << 20;          // read 1 MB at a time
  const MAX_BLOCKS = 48;          // keep at most 48 MB in memory
  const MAX_DEPTH = 24;
  const MAX_TEXT = 1 << 20;       // ignore any single value over 1 MB
  const MAX_HEAD = 1 << 14;       // a row's list of columns. Real ones are under 200 bytes
  const MAX_COLS = 2000;          // SQLite's own limit
  const utf8 = new TextDecoder('utf-8');

  class BadFile extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  // readAt(offset, length) must return a Uint8Array. Backed by File.slice in the browser.
  function blockReader(readAt, size) {
    const cache = new Map();
    return (off, len) => {
      if (off < 0 || len < 0 || off + len > size) throw new BadFile('damaged', 'Read past the end of the file');
      const b = Math.floor(off / BLOCK);
      const start = off - b * BLOCK;
      if (start + len > BLOCK) return readAt(off, len);
      let blk = cache.get(b);
      if (blk) { cache.delete(b); cache.set(b, blk); }
      else {
        blk = readAt(b * BLOCK, Math.min(BLOCK, size - b * BLOCK));
        cache.set(b, blk);
        if (cache.size > MAX_BLOCKS) cache.delete(cache.keys().next().value);
      }
      return blk.subarray(start, start + len);
    };
  }

  const u16 = (b, o) => (b[o] << 8) | b[o + 1];
  const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

  // SQLite varint. Returns [value, bytesUsed].
  function varint(b, o) {
    let v = 0;
    for (let i = 0; i < 8; i++) {
      const c = b[o + i];
      if (c === undefined) throw new BadFile('damaged', 'Truncated number');
      v = v * 128 + (c & 0x7f);
      if (c < 0x80) return [v, i + 1];
    }
    return [v * 256 + b[o + 8], 9];
  }

  function signed(b, o, n) {
    let v = b[o] & 0x80 ? b[o] - 256 : b[o];
    for (let i = 1; i < n; i++) v = v * 256 + b[o + i];
    return v;
  }

  // Messages may still be sitting in the write-ahead file (chat.db-wal). Rather than
  // writing them into the database, we overlay them: "for page 12, look here instead".
  function readWal(readAt, size, pageSize) {
    const pages = new Map();
    if (size < 32) return pages;
    const h = readAt(0, 32);
    const magic = u32(h, 0);
    if (magic !== 0x377f0682 && magic !== 0x377f0683) return pages;
    if (u32(h, 8) !== pageSize) return pages;
    const big = (magic & 1) === 1;
    const word = (b, o) => big ? u32(b, o) : (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
    let s0 = 0, s1 = 0;
    const sum = (b, from, to) => {
      for (let i = from; i < to; i += 8) {
        s0 = (s0 + word(b, i) + s1) >>> 0;
        s1 = (s1 + word(b, i + 4) + s0) >>> 0;
      }
    };
    sum(h, 0, 24);
    if (s0 !== u32(h, 24) || s1 !== u32(h, 28)) return pages;
    const saltA = u32(h, 16), saltB = u32(h, 20);
    const pending = new Map();
    const frame = 24 + pageSize;
    for (let off = 32; off + frame <= size; off += frame) {
      const f = readAt(off, frame);
      if (u32(f, 8) !== saltA || u32(f, 12) !== saltB) break;
      sum(f, 0, 8); sum(f, 24, frame);
      if (s0 !== u32(f, 16) || s1 !== u32(f, 20)) break;
      pending.set(u32(f, 0), off + 24);
      if (u32(f, 4) !== 0) { for (const [k, v] of pending) pages.set(k, v); pending.clear(); }
    }
    return pages;
  }

  // Pull column names, in order, out of a CREATE TABLE statement.
  function columnsOf(sql) {
    const open = sql.indexOf('(');
    const close = sql.lastIndexOf(')');
    if (open < 0 || close < open) return [];
    const parts = [];
    let depth = 0, quote = '', cur = '';
    for (const ch of sql.slice(open + 1, close)) {
      if (quote) { cur += ch; if (ch === quote) quote = ''; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; cur += ch; continue; }
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
    }
    parts.push(cur);
    const cols = [];
    for (const p of parts) {
      const t = p.trim();
      if (/^(constraint|primary|unique|foreign|check)\b/i.test(t)) continue;
      const m = /^["'`[]?([^\s"'`\]]+)/.exec(t);
      if (m) cols.push({ name: m[1], rowid: /\binteger\s+primary\s+key\b/i.test(t) });
    }
    return cols;
  }

  class Database {
    constructor(main, wal) {
      const head = main.size >= 100 ? main.readAt(0, 100) : new Uint8Array(0);
      if (head.length < 100 || utf8.decode(head.subarray(0, 15)) !== 'SQLite format 3' || head[15] !== 0) {
        throw new BadFile('not-sqlite', 'Not a Messages database');
      }
      const ps = u16(head, 16);
      this.pageSize = ps === 1 ? 65536 : ps;
      if (this.pageSize < 512 || (this.pageSize & (this.pageSize - 1))) throw new BadFile('damaged', 'Odd page size');
      this.usable = this.pageSize - head[20];
      if (this.usable < 480) throw new BadFile('damaged', 'Odd page size');
      if (u32(head, 56) > 1) throw new BadFile('encoding', 'Unexpected text encoding');
      this.read = blockReader(main.readAt, main.size);
      this.pageCount = Math.floor(main.size / this.pageSize);
      this.biggest = main.size + (wal ? wal.size : 0);   // no single row can be larger than the files it's in
      this.wal = new Map();
      if (wal && wal.size) {
        this.readWalAt = blockReader(wal.readAt, wal.size);
        this.wal = readWal(this.readWalAt, wal.size, this.pageSize);
      }
      this.tables = new Map();
      this.scanRoot(1, null, (rowid, rec) => {
        const [type, name, , root, sql] = rec.all(5);
        if (type === 'table' && typeof sql === 'string' && root > 0) {
          this.tables.set(name, { root, cols: columnsOf(sql) });
        }
      });
    }

    page(n) {
      if (!Number.isInteger(n) || n < 1) throw new BadFile('damaged', 'Bad page number');
      const w = this.wal.get(n);
      if (w !== undefined) return this.readWalAt(w, this.pageSize);
      if (n > this.pageCount) throw new BadFile('damaged', 'Page out of range');
      return this.read((n - 1) * this.pageSize, this.pageSize);
    }

    has(table, col) {
      const t = this.tables.get(table);
      return !!t && (col === undefined || t.cols.some(c => c.name === col));
    }

    /* Walk one table. Only the columns you name are decoded; everything else in the row
     * is skipped over. `wanted` is an optional sorted list of row ids: branches of the
     * file that hold none of them are never opened. */
    scan(table, names, cb, wanted) {
      const t = this.tables.get(table);
      if (!t) throw new BadFile('no-table', 'Missing table ' + table);
      const idx = names.map(n => t.cols.findIndex(c => c.name === n));
      const isRowid = idx.map(i => i >= 0 && t.cols[i].rowid);
      const out = new Array(names.length);
      this.scanRoot(t.root, wanted || null, (rowid, rec) => {
        for (let i = 0; i < idx.length; i++) out[i] = isRowid[i] ? rowid : idx[i] < 0 ? null : rec.col(idx[i]);
        cb(out, rowid);
      });
    }

    scanRoot(root, wanted, cb) {
      const seen = new Set(); let last = -Infinity;
      const walk = (n, lo, hi, depth) => {
        if (depth > MAX_DEPTH || seen.has(n)) throw new BadFile('damaged', 'Loop in the file');
        seen.add(n);
        const p = this.page(n);
        const h = n === 1 ? 100 : 0;
        const type = p[h];
        const cells = u16(p, h + 3);
        if (type === 0x05) {
          let from = lo;
          if (h + 12 + cells * 2 > this.pageSize) throw new BadFile('damaged', 'Bad branch');
          const kids = [];
          for (let i = 0; i < cells; i++) {
            const c = u16(p, h + 12 + i * 2);
            const [key] = varint(p, c + 4);
            kids.push([u32(p, c), from, key]);
            from = key + 1;
          }
          kids.push([u32(p, h + 8), from, hi]);
          for (const [kid, a, b] of kids) if (!wanted || anyIn(wanted, a, b)) walk(kid, a, b, depth + 1);
        } else if (type === 0x0d) {
          if (h + 8 + cells * 2 > this.pageSize) throw new BadFile('damaged', 'Bad leaf');
          for (let i = 0; i < cells; i++) {
            let c = u16(p, h + 8 + i * 2);
            const [len, a] = varint(p, c); c += a;
            const [rowid, b] = varint(p, c); c += b;
            if (!(rowid > last)) continue;   // rows only ever go up. A file that points at one row 30,000 times is a trap
            last = rowid;
            if (wanted && !anyIn(wanted, rowid, rowid)) continue;
            cb(rowid, new Row(this, p, c, len));
          }
        } else if (cells) throw new BadFile('damaged', 'Unexpected page type');
      };
      walk(root, -Infinity, Infinity, 0);
    }
  }

  function anyIn(sorted, lo, hi) {
    let a = 0, b = sorted.length;
    while (a < b) { const m = (a + b) >> 1; if (sorted[m] < lo) a = m + 1; else b = m; }
    return a < sorted.length && sorted[a] <= hi;
  }

  class Row {
    constructor(db, page, off, len) {
      const U = db.usable, X = U - 35;
      if (len > db.biggest) throw new BadFile('damaged', 'Row bigger than the file');
      this.db = db; this.len = len;
      let local = len;
      if (len > X) {
        const M = Math.floor(((U - 12) * 32) / 255) - 23;
        const K = M + ((len - M) % (U - 4));
        local = K <= X ? K : M;
      }
      if (off + local > db.pageSize) throw new BadFile('damaged', 'Row runs off the page');
      this.local = page.subarray(off, off + local);
      this.next = len > local ? u32(page, off + local) : 0;
      this.chain = null;
      const [hlen, a] = varint(this.local, 0);
      if (hlen > len || hlen > MAX_HEAD) throw new BadFile('damaged', 'Bad row header');
      const head = this.bytes(0, hlen);
      this.types = []; this.offs = [];
      let o = a, at = hlen;
      while (o < hlen) {
        const [t, n] = varint(head, o); o += n;
        this.types.push(t); this.offs.push(at);
        if (this.types.length > MAX_COLS) throw new BadFile('damaged', 'Too many columns');
        at += t < 5 ? t : t === 5 ? 6 : t === 6 || t === 7 ? 8 : t < 12 ? 0 : (t - (t & 1 ? 13 : 12)) / 2;
      }
    }
    // Long values spill onto extra pages. Follow them only as far as needed.
    bytes(off, n) {
      if (off + n > this.len) throw new BadFile('damaged', 'Value runs off the row');
      const L = this.local.length;
      if (off + n <= L) return this.local.subarray(off, off + n);
      const out = new Uint8Array(n);
      let got = 0;
      if (off < L) { out.set(this.local.subarray(off, L)); got = L - off; }
      const per = this.db.usable - 4;
      if (!this.chain) this.chain = [this.next];
      while (got < n) {
        const pos = off + got - L;
        const k = Math.floor(pos / per);
        while (this.chain.length <= k) {
          if (this.chain.length > this.len / per + 2) throw new BadFile('damaged', 'Endless value');
          this.chain.push(u32(this.db.page(this.chain[this.chain.length - 1]), 0));
        }
        const p = this.db.page(this.chain[k]);
        const s = pos - k * per;
        const take = Math.min(per - s, n - got);
        out.set(p.subarray(4 + s, 4 + s + take), got);
        got += take;
      }
      return out;
    }
    col(i) {
      if (i >= this.types.length) return null;   // column added after this row was written
      const t = this.types[i], o = this.offs[i];
      if (t === 0) return null;
      if (t === 8) return 0;
      if (t === 9) return 1;
      if (t <= 6) { const n = t === 5 ? 6 : t === 6 ? 8 : t; return signed(this.bytes(o, n), 0, n); }
      if (t === 7) { const b = this.bytes(o, 8); return new DataView(b.buffer, b.byteOffset, 8).getFloat64(0); }
      if (t < 12) return null;
      const n = (t - (t & 1 ? 13 : 12)) / 2;
      if (n > MAX_TEXT) return null;
      const b = this.bytes(o, n);
      return t & 1 ? utf8.decode(b) : b.slice();
    }
    all(n) { const r = []; for (let i = 0; i < n; i++) r.push(this.col(i)); return r; }
  }

  return { Database, BadFile, columnsOf };
})();
