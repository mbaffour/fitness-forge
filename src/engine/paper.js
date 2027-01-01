// ═══════════════════════════════════════════
//   FITNESS FORGE — A plan on paper
//   Writes a PDF by hand, with the two fonts every reader
//   has, so nothing is loaded and nothing is sent: a page
//   for each workout, with what to do and room to write
//   down what was done, and if asked, how to do each one.
//   Pure (tools/test-paper.mjs).
// ═══════════════════════════════════════════

export const SIZES = { letter: [612, 792], a4: [595, 842] };

// ── LETTERS ─────────────────────────────────────────────────────────────────
// How wide each character is in Helvetica and its bold, in thousandths, from a
// space to ~ (the published metrics of the standard fonts).
const REG = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const BOLD = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number);
const SPECIAL = { '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 }, WIDE = { '–': 556, '—': 1000, '…': 1000, '×': 584, '•': 350, '·': 278, '’': 250, '‘': 250 };
const NEAR = { Ł: 'L', ł: 'l', Đ: 'D', đ: 'd', ı: 'i', Œ: 'OE', œ: 'oe', '→': '-', '−': '-', '′': "'", '″': '"' };
const code = (ch) => { const c = ch.codePointAt(0); return SPECIAL[ch] || ((c >= 32 && c < 127) || (c >= 0xa0 && c < 0x100) ? c : 0); };
/** The same words in the letters these fonts have; what has none becomes a question mark. */
export const plain = (s) => [...String(s ?? '').replace(/\s+/g, ' ')].map((ch) => (code(ch) ? ch : ((b) => (b && [...b].every(code) ? b : '?'))(NEAR[ch] || ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))).join('');
export const odd = (s) => { const t = String(s ?? ''), n = (plain(t).match(/\?/g) || []).length - (t.match(/\?/g) || []).length; return n > 0; };
export const widthOf = (s, size, bold = false) => [...plain(s)].reduce((a, ch) => { const c = ch.charCodeAt(0); return a + (WIDE[ch] ?? (c < 127 ? (bold ? BOLD : REG)[c - 32] : (bold ? BOLD : REG)[(ch.normalize('NFD').charCodeAt(0) || 110) - 32] || 556)); }, 0) * size / 1000;
/** Words into lines no wider than w; a word longer than a line is cut. */
export function wrap(s, size, w, bold = false) {
  const out = []; let line = '';
  for (let word of plain(s).split(' ').filter(Boolean)) {
    while (widthOf(word, size, bold) > w) { let n = word.length - 1; while (n > 1 && widthOf(word.slice(0, n), size, bold) > w) n--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, n)); word = word.slice(n); }
    const next = line ? `${line} ${word}` : word; if (widthOf(next, size, bold) <= w) line = next; else { out.push(line); line = word; }
  }
  if (line) out.push(line); return out;
}

// ── THE FILE ────────────────────────────────────────────────────────────────
const n2 = (n) => String(Math.round(n * 100) / 100);
const str = (s) => `(${[...plain(s)].map((ch) => { const c = code(ch); return c === 40 || c === 41 || c === 92 ? `\\${ch}` : c > 126 ? `\\${c.toString(8).padStart(3, '0')}` : String.fromCharCode(c); }).join('')})`;
/** A page to write on: y runs from the top. */
function sheet([w, h]) {
  const ops = []; return { w, h, ops,
    text: (x, y, s, { size = 10, bold = false, gray = 0, right = false } = {}) => ops.push(`BT /${bold ? 'B' : 'R'} ${n2(size)} Tf ${n2(gray)} g ${n2(right ? x - widthOf(s, size, bold) : x)} ${n2(h - y)} Td ${str(s)} Tj ET`),
    line: (x1, y1, x2, y2, { gray = 0.75, width = 0.6 } = {}) => ops.push(`${n2(gray)} G ${n2(width)} w ${n2(x1)} ${n2(h - y1)} m ${n2(x2)} ${n2(h - y2)} l S`),
  };
}
function file(pages, title) {
  const objs = [null, '<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`,
    ...['Helvetica', 'Helvetica-Bold'].map((f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`), `<< /Title ${str(title)} /Creator (Fitness Forge) >>`];
  pages.forEach((p, i) => { const s = p.ops.join('\n'); objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
  let out = '%PDF-1.4\n'; const at = [];
  objs.forEach((o, i) => { if (!i) return; at[i] = out.length; out += `${i} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length}\n0000000000 65535 f \n${at.slice(1).map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}

// ── THE PAGES ───────────────────────────────────────────────────────────────
const M = 36, FIRST = 196, COLS = 4, SET = 17;
/**
 * { name, sub, size, foot, workouts: [{ label, about, rows: [{ mark, name, lines: [text], sets, steps: [text], note }] }], steps }
 * A page for each workout, a column for each time it is done; a long one runs on.
 */
export function planPDF(x) {
  const dims = SIZES[x.size] || SIZES.letter, pages = [], W = dims[0], H = dims[1], R = W - M, col = (R - M - FIRST) / COLS, end = H - 46;
  let p, y; const fresh = () => { p = sheet(dims); pages.push(p); y = M + 14; };
  const head = (w, more) => {
    fresh(); p.text(M, y, x.name, { size: 9, gray: 0.4 }); if (x.sub) p.text(R, y, x.sub, { size: 9, gray: 0.4, right: true });
    for (const l of wrap(w.label, 20, R - M, true).slice(0, 2)) { y += 26; p.text(M, y, l, { size: 20, bold: true }); }
    if (more || w.about) { y += 16; p.text(M, y, more || w.about, { size: 10, gray: 0.35 }); } y += 12;
  };
  const dates = () => { y += 16; for (let c = 0; c < COLS; c++) { const a = M + FIRST + c * col; p.text(a + 6, y, 'Date', { size: 8, gray: 0.45 }); p.line(a + 27, y + 2, a + col - 6, y + 2); } y += 9; p.line(M, y, R, y, { gray: 0.2, width: 0.9 }); };
  for (const w of x.workouts) {
    head(w); dates();
    for (const r of w.rows) {
      const name = wrap(`${r.mark ? `${r.mark}  ` : ''}${r.name}`, 10.5, FIRST - 10, true), info = (r.lines || []).filter(Boolean).flatMap((l) => wrap(l, 9, FIRST - 10)), n = Math.max(1, Math.min(8, r.sets || 1));
      const tall = Math.max(12 + name.length * 13 + info.length * 11.5, n * SET + 8);
      if (y + tall > end) { head(w, 'Continued'); dates(); }
      let t = y + 15; for (const l of name) { p.text(M, t, l, { size: 10.5, bold: true }); t += 13; } for (const l of info) { p.text(M, t - 1, l, { size: 9, gray: 0.3 }); t += 11.5; }
      for (let c = 0; c < COLS; c++) { const a = M + FIRST + c * col; p.line(a, y, a, y + tall, { gray: 0.85 }); for (let s = 0; s < n; s++) { const b = y + 15 + s * SET; if (n > 1) p.text(a + 5, b, `${s + 1}`, { size: 7.5, gray: 0.55 }); p.line(a + 14, b + 2, a + col - 6, b + 2, { gray: 0.7 }); } }
      y += tall; p.line(M, y, R, y, { gray: 0.8 });
    }
    // What is left of the page is for notes.
    if (end - y > 70) { y += 22; p.text(M, y, 'Notes', { size: 9, gray: 0.45 }); for (y += 20; y < end - 6; y += 22) p.line(M, y, R, y, { gray: 0.85 }); }
  }
  if (x.steps) {
    const seen = new Map(); for (const w of x.workouts) for (const r of w.rows) if (r.steps?.length && !seen.has(r.name)) seen.set(r.name, r);
    if (seen.size) {
      const top = { label: 'How to do each one', about: '' }; head(top);
      for (const r of seen.values()) {
        const name = wrap(r.name, 11.5, R - M, true), body = r.steps.map((s) => wrap(s, 9.5, R - M - 16)), tall = 20 + name.length * 14 + body.flat().length * 12.5;
        if (y + tall > end && y > 130) head(top, 'Continued');
        y += 20; for (const l of name) { p.text(M, y, l, { size: 11.5, bold: true }); y += 14; }
        body.forEach((ls, i) => { ls.forEach((l, k) => { if (y > end) { head(top, 'Continued'); y += 12; } if (!k) p.text(M, y, `${i + 1}`, { size: 9.5, gray: 0.45 }); p.text(M + 16, y, l, { size: 9.5, gray: 0.1 }); y += 12.5; }); });
      }
    }
  }
  if (!pages.length) fresh();
  pages.forEach((g, i) => { if (x.foot) g.text(M, H - 26, x.foot, { size: 8, gray: 0.45 }); g.text(R, H - 26, `${i + 1} of ${pages.length}`, { size: 8, gray: 0.45, right: true }); });
  return { bytes: file(pages, x.name), pages: pages.length };
}
