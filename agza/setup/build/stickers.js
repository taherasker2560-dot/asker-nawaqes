// جوه المتصفح (own.mjs browser()): بيلاقي ملصق الباركود اللي على العلبة (اسم صيدلية وسعر) ويغيّمه. الباركود = منطقة حروفها كلها في اتجاه واحد وفاتح وغامق ورا بعض، بأي ميل
window.findBars = function (g, w, h) {
  const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
  const B = 4, bw = Math.floor(w / B), bh = Math.floor(h / B), xx = new Float32Array(bw * bh), yy = new Float32Array(bw * bh), xy = new Float32Array(bw * bh), lum = new Float32Array(bw * bh);
  for (let y = 1; y < bh * B - 1; y++) for (let x = 1; x < bw * B - 1; x++) {
    const i = y * w + x, gx = (L[i + 1] - L[i - 1]) / 2, gy = (L[i + w] - L[i - w]) / 2, k = Math.floor(y / B) * bw + Math.floor(x / B);
    xx[k] += gx * gx; yy[k] += gy * gy; xy[k] += gx * gy; lum[k] += L[i];
  }
  // window of 5 blocks (20 px)
  const R = 2, hit = new Uint8Array(bw * bh), ang = new Float32Array(bw * bh);
  for (let y = R; y < bh - R; y++) for (let x = R; x < bw - R; x++) {
    let a = 0, b = 0, c = 0, l = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = (y + j) * bw + x + i; a += xx[k]; b += yy[k]; c += xy[k]; l += lum[k]; }
    const n = (2 * R + 1) ** 2 * B * B, e = (a + b) / n, coh = Math.sqrt((a - b) ** 2 + 4 * c * c) / (a + b + 1e-3);
    if (e > 300 && coh > 0.72 && l / n > 70) { hit[y * bw + x] = 1; ang[y * bw + x] = 0.5 * Math.atan2(2 * c, a - b); }
  }
  // groups of neighbouring blocks with the same direction
  const seen = new Uint8Array(bw * bh), out = [];
  for (let s = 0; s < bw * bh; s++) {
    if (!hit[s] || seen[s]) continue;
    const q = [s], pts = []; seen[s] = 1; let c2 = 0, s2 = 0;
    while (q.length) { const k = q.pop(), x = k % bw, y = (k - x) / bw; pts.push([x, y]); c2 += Math.cos(2 * ang[k]); s2 += Math.sin(2 * ang[k]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, t = Y * bw + X; if (X < 0 || Y < 0 || X >= bw || Y >= bh || !hit[t] || seen[t]) continue; if (Math.cos(2 * (ang[t] - ang[k])) < 0.85) continue; seen[t] = 1; q.push(t); } }
    if (pts.length < 14) continue;
    const t = 0.5 * Math.atan2(s2, c2), ux = Math.cos(t), uy = Math.sin(t); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;   // u = across the bars
    for (const [x, y] of pts) { const X = (x + 0.5) * B, Y = (y + 0.5) * B, a = X * ux + Y * uy, b = -X * uy + Y * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    // light and dark must alternate across the bars: count the changes along the middle line
    const turns = [-0.2, 0, 0.2].map((f) => { const m = (b0 + b1) / 2 + f * (b1 - b0); const v = []; for (let a = a0 - 6; a <= a1 + 6; a += 1) { const X = Math.round(a * ux - m * uy), Y = Math.round(a * uy + m * ux); if (X >= 0 && Y >= 0 && X < w && Y < h) v.push(L[Y * w + X]); }
      const mid = v.reduce((p, x) => p + x, 0) / v.length; let n = 0, up = null; for (const x of v) { if (x > mid + 10 && up !== true) { if (up === false) n++; up = true; } else if (x < mid - 10 && up !== false) { if (up === true) n++; up = false; } } return n; }).sort((p, q) => p - q)[1];
    // the bars of a sticker are black on white: the mean distance between the strongest and the weakest colour inside
    let sat = 0, sn = 0; for (let a = a0; a <= a1; a += 2) for (let b = b0; b <= b1; b += 2) { const X = Math.round(a * ux - b * uy), Y = Math.round(a * uy + b * ux), p = (Y * w + X) * 4; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; sat += Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]); sn++; }
    out.push({ t, a0, a1, b0, b1, n: pts.length, turns, sat: sn ? sat / sn : 255, fill: pts.length * B * B / ((a1 - a0 + B) * (b1 - b0 + B)) });
  }
  return out;
};
// c = الصورة مرسومة بمقاسها النهائي. البحث بتلات مقاسات (ملصق صغير أو بعيد). extra: أماكن بالإيد (own-extra.json)
window.hideStickers = function (img, c, extra) {
  const g = c.getContext('2d', { willReadFrequently: true }), boxes = [];
  for (const S of [640, 1000, 1500]) {
    const r = S / Math.max(img.width, img.height), t = document.createElement('canvas'); t.width = Math.round(img.width * r); t.height = Math.round(img.height * r);
    const q = t.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.fillStyle = '#fff'; q.fillRect(0, 0, t.width, t.height); q.drawImage(img, 0, 0, t.width, t.height);
    const k = c.width / t.width;
    for (const x of findBars(q, t.width, t.height)) { const L = (x.a1 - x.a0) * k, H = (x.b1 - x.b0) * k; if (x.turns >= 16 && x.sat <= 25 && x.fill >= 0.5 && L > 30 && L < 300 && H > 5 && L / H > 1.5 && L / H < 14) boxes.push({ t: x.t, a0: x.a0 * k, a1: x.a1 * k, b0: x.b0 * k, b1: x.b1 * k, turns: x.turns }); }
  }
  const all = boxes.map((x) => { const L = x.a1 - x.a0, H = Math.max(x.b1 - x.b0, L * 0.2), m = (x.b0 + x.b1) / 2; return { t: x.t, a0: x.a0 - L * 0.3, a1: x.a1 + L * 0.3, b0: m - H * 1.15, b1: m + H * 1.15 }; }).concat(extra || []);
  if (!all.length) return boxes;
  const s = document.createElement('canvas'), W = Math.max(1, Math.round(c.width / 22)), Hh = Math.max(1, Math.round(c.height / 22)); s.width = W; s.height = Hh;
  const sg = s.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, W, Hh);
  for (const x of all) { const P = (a, b) => [a * Math.cos(x.t) - b * Math.sin(x.t), a * Math.sin(x.t) + b * Math.cos(x.t)]; g.save(); g.beginPath(); g.moveTo(...P(x.a0, x.b0)); g.lineTo(...P(x.a1, x.b0)); g.lineTo(...P(x.a1, x.b1)); g.lineTo(...P(x.a0, x.b1)); g.closePath(); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); g.restore(); }
  return boxes;
};
// extra = أماكن ملصقات متعلّمة بالإيد (own-extra.json)، أو 'none' = اتبص على الصورة ومفيش عليها ملصق
// صورة زي ما بتنزل للصيدليات: 640 بكسل webp من غير أي بيانات تصوير، والملصق متغيّم. بيرجّع [الصورة base64، كام ملصق]
window.toShip = async function (b64, extra) {
  const m = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))])), k = Math.min(1, 640 / Math.max(m.width, m.height)), c = document.createElement('canvas');
  c.width = Math.round(m.width * k); c.height = Math.round(m.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height);
  const n = extra === 'none' ? 0 : hideStickers(m, c, extra).length + (extra || []).length; return [c.toDataURL('image/webp', 0.8).split(',')[1], n];
};
