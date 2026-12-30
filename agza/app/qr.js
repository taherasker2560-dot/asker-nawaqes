// أجزا (2026-12-30): رسم مربع QR على الجهاز نفسه من غير إنترنت (كود التفعيل). بايتات UTF-8، تصحيح L، إصدار 1 لـ 25 (المقاس بيتختار لوحده).
// window.AgzaQr(text) → مصفوفة صفوف (true = أسود)، أو null لو الكلام أطول من اللي يشيله. AgzaQr.svg(text) → <svg>
(function (root) {
  'use strict';
  const ECC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26];
  const BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12];
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1; if (x > 255) x ^= 0x11d; }
  const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
  function raw(v) { let n = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v > 6) n -= 36; } return n; }
  const words = (v) => Math.floor(raw(v) / 8) - ECC[v] * BLOCKS[v];
  function rest(data, n) {   // باقي القسمة (Reed-Solomon)
    let g = [1];
    for (let i = 0; i < n; i++) { const h = new Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, EXP[i]); }); g = h; }
    const r = new Array(n).fill(0);
    data.forEach((b) => { const f = b ^ r.shift(); r.push(0); for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f); });
    return r;
  }
  function make(text) {
    const src = Array.from(new TextEncoder().encode(String(text)));
    let v = 1;
    while (v <= 25 && src.length * 8 + 4 + (v < 10 ? 8 : 16) > words(v) * 8) v++;
    if (v > 25) return null;
    const bits = [], put = (n, len) => { for (let i = len - 1; i >= 0; i--) bits.push((n >>> i) & 1); };
    put(4, 4); put(src.length, v < 10 ? 8 : 16); src.forEach((b) => put(b, 8));
    const cap = words(v) * 8;
    put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
    const bytes = []; for (let i = 0; i < bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // البلوكات وتشبيكها
    const nb = BLOCKS[v], ne = ECC[v], total = Math.floor(raw(v) / 8), short = nb - (total % nb), len = Math.floor(total / nb), bl = [];
    for (let i = 0, k = 0; i < nb; i++) { const n = len - ne + (i < short ? 0 : 1), d = bytes.slice(k, k + n); k += n; bl.push({ d, e: rest(d, ne) }); }
    const out = [];
    for (let i = 0; i <= len - ne; i++) bl.forEach((b) => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < ne; i++) bl.forEach((b) => out.push(b.e[i]));
    // المصفوفة
    const s = v * 4 + 17, m = [], fix = [];
    for (let i = 0; i < s; i++) { m.push(new Array(s).fill(false)); fix.push(new Array(s).fill(false)); }
    const set = (x, y, on) => { m[y][x] = !!on; fix[y][x] = true; };
    for (let i = 0; i < s; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [s - 4, 3], [3, s - 4]].forEach(([cx, cy]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < s && y >= 0 && y < s) set(x, y, d !== 2 && d !== 4); } });
    const al = [];
    if (v > 1) { const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2; for (let i = 0, p = s - 7; i < n - 1; i++, p -= step) al.unshift(p); al.unshift(6); }
    al.forEach((cx, i) => al.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const format = (mask) => {
      const data = (1 << 3) | mask; let r = data; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((data << 10) | r) ^ 0x5412, bit = (i) => (b >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(s - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, s - 15 + i, bit(i));
      set(8, s - 8, true);
    };
    format(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = s - 11 + (i % 3), c = Math.floor(i / 3); set(a, c, (b >>> i) & 1); set(c, a, (b >>> i) & 1); } }
    let k = 0;
    for (let right = s - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let t = 0; t < s; t++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? s - 1 - t : t; if (!fix[y][x] && k < out.length * 8) { m[y][x] = !!((out[k >>> 3] >>> (7 - (k & 7))) & 1); k++; } }
    }
    const MASK = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
    const flip = (n) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (!fix[y][x] && MASK[n](x, y)) m[y][x] = !m[y][x]; };
    // القناع اللي شكله أسهل للكاميرا (قواعد العقوبة)
    const cost = () => {
      let c = 0, dark = 0;
      const line = (get) => {
        for (let a = 0; a < s; a++) {
          let run = 0, last = null, str = '';
          for (let b = 0; b < s; b++) { const q = get(a, b); str += q ? '1' : '0'; if (q === last) { run++; if (run === 5) c += 3; else if (run > 5) c++; } else { last = q; run = 1; } }
          for (let p = -1; (p = str.indexOf('1011101', p + 1)) >= 0;) { if (/^0{4}/.test(str.slice(p + 7) + '0000') ) c += 40; if (/0{4}$/.test('0000' + str.slice(0, p))) c += 40; }
        }
      };
      line((y, x) => m[y][x]); line((x, y) => m[y][x]);
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { if (m[y][x]) dark++; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) c += 3; }
      return c + Math.floor(Math.abs(dark * 20 - s * s * 10) / (s * s)) * 10;
    };
    let best = 0, low = Infinity;
    for (let n = 0; n < 8; n++) { flip(n); format(n); const c = cost(); if (c < low) { low = c; best = n; } flip(n); }
    flip(best); format(best);
    return m;
  }
  make.svg = function (text) {
    const m = make(text); if (!m) return '';
    const n = m.length + 8; let d = '';
    m.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let w = 1; while (r[x + w]) w++; d += 'M' + (x + 4) + ' ' + (y + 4) + 'h' + w + 'v1h-' + w + 'z'; x += w; } });
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" role="img" aria-label="مربع للكاميرا"><path fill="#fff" d="M0 0h' + n + 'v' + n + 'H0z"/><path fill="#000" d="' + d + '"/></svg>';
  };
  root.AgzaQr = make;
  if (typeof module !== 'undefined') module.exports = make;
})(typeof window === 'undefined' ? globalThis : window);
