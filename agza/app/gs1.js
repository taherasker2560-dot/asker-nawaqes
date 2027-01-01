/* أجزا (2026-12-09): قراية الباركود المربع GS1 (DataMatrix) اللي على علب الدوا، زي Gs1Parser في فارما فلاي.
   القارئ بيكتب سطر زي 01062xxxxxxxxxxx17YYMMDD10LOT21SERIAL (أو بأقواس (01)…(17)…)، وأحيانًا من غير فاصل GS بين الخانات.
   parse(text) بيرجّع { code, alt, gtin, x: 'YYYY-MM' أو null, lot } أو null لو مش GS1:
   code = الباركود الدولي 13 رقم (GTIN-14 من غير الصفر اللي في أوله)، alt = الـ14 رقم زي ما هم.
   وكمان ملصق فارما فلاي اللي على العلبة (2027-01-01، كلامه «بيضيف تاريخ الصلاحيه للباركود»): 10 أرقام = 1 + كود الصنف (5) + شهر الصلاحية وسنتها.
   code = الرقم كامل، own = الرقم المطبوع (1 + الكود، متسجل للصنف من النقل)، alt = كود الصنف نفسه، sticker = true. نفس tempsale.js stickerRead.
   الترتيب: الرقم كامل الأول (ممكن يكون باركود متسجل لصنف تاني)، وبعده own، وبعده alt: agza.js call() للشاشات، وids() تحت للبحث. */
(function () {
  'use strict';
  const GS = '\u001d';
  const FIXED = { '01': 14, '02': 14, '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '20': 2 };
  const VAR = { '10': 20, '21': 20, '22': 20, '30': 8, '37': 8, '240': 30, '241': 30, '90': 30, '91': 90, '92': 90 };
  // رقم التحقق في GTIN-14
  function gtinOk(g) {
    if (!/^\d{14}$/.test(g)) return false;
    let s = 0;
    for (let i = 0; i < 13; i += 1) s += Number(g[i]) * (i % 2 ? 1 : 3);
    return (10 - (s % 10)) % 10 === Number(g[13]);
  }
  const dateOk = (d) => /^\d{6}$/.test(d) && Number(d.slice(2, 4)) >= 1 && Number(d.slice(2, 4)) <= 12 && Number(d.slice(4, 6)) <= 31;
  // خانة طولها مش ثابت ومفيش GS بعدها: بتخلص قبل أول «17 + تاريخ سليم» اللي بعده آخر السطر أو 10 / 21
  function varEnd(s, from, max) {
    const gs = s.indexOf(GS, from);
    if (gs >= 0) return gs;
    for (let j = from + 1; j <= Math.min(s.length - 8, from + max); j += 1) {
      if (s.substr(j, 2) === '17' && dateOk(s.substr(j + 2, 6))) {
        const rest = s.slice(j + 8);
        if (!rest || /^(10|21)/.test(rest) || rest[0] === GS) return j;
      }
    }
    return Math.min(s.length, from + max);
  }
  function fields(raw) {
    let s = String(raw || '').replace(/^\](d2|C1|Q3|e0)/, '').replace(/[\r\n]+$/g, '');
    const out = {};
    if (/^\(\d{2,4}\)/.test(s)) {   // الشكل المكتوب بالأقواس
      const re = /\((\d{2,4})\)([^(]*)/g;
      let m;
      while ((m = re.exec(s))) out[m[1]] = m[2].replace(GS, '');
      return out;
    }
    let i = 0;
    while (i < s.length) {
      if (s[i] === GS) { i += 1; continue; }
      const a2 = s.substr(i, 2), a3 = s.substr(i, 3);
      if (FIXED[a2]) { out[a2] = s.substr(i + 2, FIXED[a2]); i += 2 + FIXED[a2]; continue; }
      const ai = VAR[a3] && !VAR[a2] ? a3 : VAR[a2] ? a2 : null;
      if (!ai) break;
      const e = varEnd(s, i + ai.length, VAR[ai]);
      out[ai] = s.slice(i + ai.length, e);
      i = e;
    }
    return out;
  }
  function sticker(text) {
    const m = /^(1(\d{5}))(\d{2})(\d{2})$/.exec(String(text == null ? '' : text).trim());
    if (!m || !Number(m[2]) || Number(m[3]) > 12) return null;
    const y = 2000 + Number(m[4]), dated = Number(m[3]) > 0 && y >= 2010 && y <= new Date().getFullYear() + 15;   // صنف من غير صلاحية: الكود بس
    return { gtin: null, code: m[0], own: m[1], alt: String(Number(m[2])), x: dated ? y + '-' + m[3] : null, lot: '', sticker: true };
  }
  // أكواد الأصناف اللي عليها الرقم المتمرّر (call = ui.call): الرقم كامل، ولو مش متسجل وشكله ملصق: رقم الملصق، وبعده كود الصنف نفسه
  function ids(call, text) {
    const s = String(text == null ? '' : text).trim(), st = sticker(s);
    const ask = (b) => call('/item_barcodes?barcode=eq.' + encodeURIComponent(b) + '&select=item_id').then((r) => (r || []).map((x) => Number(x.item_id)));
    return ask(s).then((r) => (r.length || !st ? r : ask(st.own).then((o) => (o.length ? o : [Number(st.alt)]))));
  }
  function parse(text) {
    const s = String(text || '').trim(), st = sticker(s);
    if (st) return st;
    if (s.length < 16) return null;
    const f = fields(s);
    const g = f['01'];
    if (!g || !gtinOk(g)) return null;
    let x = null;
    const d = f['17'];
    if (d && dateOk(d)) x = '20' + d.slice(0, 2) + '-' + d.slice(2, 4);
    return { gtin: g, code: g[0] === '0' ? g.slice(1) : g, alt: g, x, lot: f['10'] || '' };
  }
  window.AgzaGs1 = { parse, fields, sticker, ids };
})();
