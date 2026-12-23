/* School portraits, drawn from a number. Nobody's photo is needed or used. Faces are
 * paper colours on purpose, and nothing is guessed from a name: every look is random,
 * and anyone can ask for a retake. */
const Portrait = (() => {
  const PAPERS = [SKY, BUTTER, PINK, WHITE, '#ff9a86'];
  const hash = str => { let x = 2166136261; for (const c of String(str)) { x ^= c.codePointAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
  function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const P = (d, o) => s('path', { d, ...o });
  const C = (cx, cy, r, o) => s('circle', { cx, cy, r, ...o });
  const line = { fill: 'none', stroke: INK, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const solid = f => ({ fill: f, stroke: INK, 'stroke-width': 2.8, 'stroke-linejoin': 'round' });

  // Studio backdrop: dots that swell toward the edges, like a cheap halftone.
  function backdrop(r) {
    const cx = 40 + r() * 40, cy = 40 + r() * 30; let d = '';
    for (let y = 3, row = 0; y < 142; y += 6, row++) for (let x = row % 2 ? 6 : 3; x < 122; x += 6) {
      const q = Math.min(1, Math.hypot(x - cx, y - cy) / 105), rad = q * q * 2.7;
      if (rad > .35) d += `M${(x - rad).toFixed(1)} ${y}a${rad.toFixed(2)} ${rad.toFixed(2)} 0 1 0 ${(rad * 2).toFixed(2)} 0a${rad.toFixed(2)} ${rad.toFixed(2)} 0 1 0 ${(-rad * 2).toFixed(2)} 0`;
    }
    return d;
  }
  const LINE_A = 'M34 60C31 36 45 28 60 28S89 36 86 60C83 49 76 45 60 45S37 49 34 60Z';
  const PART = 'M60 34C47 36 38 45 34 68 28 44 40 26 60 26S92 44 86 68C82 45 73 36 60 34Z';
  const HAIR = [
    c => [null, [P(LINE_A, solid(c))]],
    c => [[C(60, 47, 37, solid(c))], [P('M35 60C39 45 81 45 85 60L82 32H38Z', { fill: c })]],
    c => [[P('M29 88C22 42 38 24 60 24S98 42 91 88Q90 94 82 94H38Q30 94 29 88Z', solid(c))], [P('M35 58C40 45 58 44 85 57 87 38 74 28 60 28S33 38 35 58Z', { fill: c })]],
    c => [[P('M26 126C22 52 34 24 60 24S98 52 94 126Z', solid(c))], [P(PART, { fill: c })]],
    c => [null, [[40, 44, 9], [49, 35, 10], [61, 31, 11], [73, 34, 10], [82, 43, 9], [56, 42, 8], [69, 43, 8]].map(q => C(...q, solid(c)))],
    c => [null, [P('M34 60C27 34 48 20 72 26 90 30 91 46 86 60 84 49 76 45 66 47 52 50 42 47 34 60Z', solid(c))]],
    c => [[C(60, 19, 12, solid(c))], [P(LINE_A, solid(c))]],
    c => [[C(35, 31, 12, solid(c)), C(85, 31, 12, solid(c))], [P(PART, solid(c))]],
    c => [null, [P('M34 60L30 42 41 45 40 27 52 37 60 20 68 37 80 27 79 45 90 42 86 60C80 48 40 48 34 60Z', solid(c))]],
    c => [[P('M31 60C28 92 24 104 20 112 34 114 42 106 44 98H76C78 106 86 114 100 112 96 104 92 92 89 60Z', solid(c))], [P('M34 58L36 40C44 26 76 26 84 40L86 58 79 48 74 56 67 46 60 56 53 46 46 56 41 48Z', solid(c))]],
    () => [null, [P('M50 38Q56 34 63 36', { ...line, 'stroke-width': 2.2 })]],
    c => [[...[72, 84, 96, 108].flatMap(y => [s('ellipse', { cx: 31, cy: y, rx: 7, ry: 7.5, ...solid(c) }), s('ellipse', { cx: 89, cy: y, rx: 7, ry: 7.5, ...solid(c) })])], [P(PART, solid(c))]],
    (c, a) => [null, [P('M33 52C32 28 46 20 60 20S88 28 87 52Z', solid(a)), s('rect', { x: 30, y: 46, width: 60, height: 12, rx: 6, ...solid(WHITE) }), C(60, 16, 6, solid(WHITE))]],
    (c, a) => [null, [P('M33 54C32 32 46 24 60 24S88 32 87 54Z', solid(a)), P('M48 54C50 45 70 45 72 54', solid(WHITE)), P('M32 54H88', { ...line, 'stroke-width': 4 })]],
    c => [[P('M84 40C108 36 110 66 98 92 96 78 92 66 84 60Z', solid(c))], [P(LINE_A, solid(c))]]
  ];
  const EYES = [
    () => [C(50, 66, 2.9, { fill: INK }), C(70, 66, 2.9, { fill: INK })],
    () => [C(50, 66, 5.4, solid(WHITE)), C(70, 66, 5.4, solid(WHITE)), C(51.5, 66, 2.4, { fill: INK }), C(71.5, 66, 2.4, { fill: INK })],
    () => [P('M45 67Q50 61 55 67M65 67Q70 61 75 67', line)],
    () => [C(50, 67, 2.9, { fill: INK }), C(70, 67, 2.9, { fill: INK }), P('M44 63H56M64 63H76', line)],
    () => [C(50, 66, 2.9, { fill: INK }), P('M65 67Q70 62 75 67', line)],
    () => [C(50, 66, 5.4, solid(WHITE)), C(70, 66, 5.4, solid(WHITE)), C(47.8, 66, 2.4, { fill: INK }), C(67.8, 66, 2.4, { fill: INK })]
  ];
  const MOUTH = [
    () => P('M51 80Q60 88 69 80', line),
    () => P('M50 79H70Q68 90 60 90T50 79Z', solid(WHITE)),
    () => [P('M50 79H70Q68 89 60 89T50 79Z', solid(WHITE)), P('M55 79V87M60 79V89M65 79V87M51 83H69', { ...line, 'stroke-width': 1.6 })],
    () => P('M53 82H67', line),
    () => P('M53 83Q62 84 68 78', line),
    () => [P('M50 79H70Q68 88 60 88T50 79Z', solid(INK)), P('M56 85Q60 81 64 85 64 93 60 93T56 85Z', solid(RED))],
    () => C(60, 82, 3.6, solid(INK))
  ];
  const BODY = 'M6 142C8 118 32 112 50 106H70C88 112 112 118 114 142Z';
  const WEAR = [
    c => [P(BODY, solid(c)), P('M47 107Q60 121 73 107', line)],
    c => [P(BODY, solid(c)), P('M50 104L42 113 56 124 60 114 64 124 78 113 70 104', solid(WHITE)), P('M57 116H63L66 138 60 142 54 138Z', solid(RED))],
    c => [P(BODY, solid(c)), P('M44 108C46 124 74 124 76 108', solid(c)), P('M52 120V136M68 120V133', line)],
    c => [P(BODY, solid(c)), P('M49 98H71V112Q60 118 49 112Z', solid(c)), P('M49 104H71', { ...line, 'stroke-width': 1.8 })],
    c => [P(BODY, solid(WHITE)), P('M14 126Q60 116 106 126M9 135Q60 126 111 135', { ...line, stroke: c === WHITE ? RED : INK, 'stroke-width': 4 }), P('M47 107Q60 118 73 107', line)],
    c => [P(BODY, solid(c)), P('M26 114L22 142H6C8 124 16 118 26 114ZM94 114L98 142H114C112 124 104 118 94 114Z', solid(WHITE)), P('M50 106L60 124 70 106', solid(WHITE)), P('M60 124V142', line), s('text', { x: 78, y: 137, 'font-size': 15, 'font-weight': 700, fill: INK, 'text-anchor': 'middle' }, 'P')],
    c => [P(BODY, solid(WHITE)), P('M38 142V120H82V142', solid(c)), P('M38 122L33 111M82 122L87 111', { ...line, 'stroke-width': 5 }), C(41, 124, 2, { fill: WHITE }), C(79, 124, 2, { fill: WHITE })],
    c => [P(BODY, solid(c)), ...[45, 51, 57, 63, 69, 75].map((x, i) => C(x, 110 + [0, 4, 6, 6, 4, 0][i], 2.6, solid(WHITE)))]
  ];

  function draw(seed, opts = {}) {
    const r = rng(typeof seed === 'number' ? seed : hash(seed));
    const pick = a => a[Math.floor(r() * a.length)];
    // The face comes from the number alone, so a person looks the same in every chat. The backdrop moves if it clashes.
    const face = pick(PAPERS), other = PAPERS.filter(p => p !== face), top = pick(other.concat(RED));
    const hairC = pick([INK, INK, INK, RED, pick(other)]);
    let bg = opts.bg || pick(PAPERS); for (let k = PAPERS.indexOf(bg); bg === face || bg === hairC || bg === top; k++) bg = PAPERS[(k + 1) % PAPERS.length];
    const [back, front] = pick(HAIR)(hairC, pick([RED, INK]));
    const glasses = r() < .32 ? Math.floor(r() * 4) : -1, eyes = glasses === 3 ? null : pick(EYES)();
    const by = r();
    const kids = [
      s('rect', { width: 120, height: 142, fill: bg }), P(backdrop(r), { fill: INK, opacity: .34 }), back,
      P('M50 84V108Q60 116 70 108V84Z', solid(face)), pick(WEAR)(top),
      C(34.5, 67, 5.5, solid(face)), C(85.5, 67, 5.5, solid(face)),
      P('M35 58C35 40 46 36 60 36S85 40 85 58C86 82 74 95 60 95S34 82 35 58Z', solid(face)),
      r() < .3 && [C(44, 76, 4.4, { fill: RED, opacity: .55 }), C(76, 76, 4.4, { fill: RED, opacity: .55 })],
      r() < .16 && [42, 46, 50, 70, 74, 78].map((x, i) => C(x, 74 + (i % 2) * 3, 1, { fill: INK })),
      eyes, by < .4 ? P('M45 56Q50 53 55 56M65 56Q70 53 75 56', line) : by < .6 ? P('M45 55L55 58M65 58L75 55', line) : by < .75 ? P('M45 55Q50 51 55 54M65 58H75', line) : null,
      P(pick(['M60 69Q65 75 59 76', 'M57 75Q60 78 63 75', 'M59 68L57 75H61']), { ...line, 'stroke-width': 2.2 }), pick(MOUTH)(),
      r() < .1 && P('M48 79Q54 74 60 78 66 74 72 79 66 83 60 80 54 83 48 79Z', { fill: INK }),
      front,
      glasses === 0 && [C(50, 66, 9, { ...line, fill: WHITE, 'fill-opacity': .35 }), C(70, 66, 9, { ...line, fill: WHITE, 'fill-opacity': .35 }), P('M59 65H61M41 64L35 62M79 64L85 62', line)],
      glasses === 1 && [s('rect', { x: 40, y: 59, width: 18, height: 14, rx: 2.5, ...line }), s('rect', { x: 62, y: 59, width: 18, height: 14, rx: 2.5, ...line }), P('M58 64H62M40 63L35 61M80 63L85 61', line)],
      glasses === 2 && P('M40 60Q48 56 58 62 58 74 49 74T40 60ZM80 60Q72 56 62 62 62 74 71 74T80 60ZM58 64H62', { ...line, stroke: RED, 'stroke-width': 3.4 }),
      glasses === 3 && [P('M39 60H59V66Q58 74 49 74T39 64ZM81 60H61V66Q62 74 71 74T81 64Z', solid(INK)), P('M44 64L48 70M66 64L70 70', { ...line, stroke: WHITE, 'stroke-width': 2 })],
      r() < .18 && [C(34, 76, 2.6, solid(BUTTER)), C(86, 76, 2.6, solid(BUTTER))]
    ];
    return s('svg', { viewBox: '0 0 120 142', class: 'portrait', 'aria-hidden': 'true', ...(opts.attrs || {}) }, kids);
  }
  return { draw, hash, PAPERS };
})();
