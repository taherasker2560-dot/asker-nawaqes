/* أجزا (2026-12-09): إيصال البيع المطبوع، بترتيب قالب فارما فلاي (Templates\SalesReceipt.tml، ورق 80 مم)، وإيصال الحجز (PreOrderReceipt: رقم الحجز واسم العميل):
   سطرين فوق (ReceiptLine1-2)، «مبيعات نقدية / آجلة» واسم العميل، Ticket ID والوقت، جدول Item Name / Price / Qnt / Total من الشمال
   لليمين، إجمالي الأصناف، عدد الاصناف، البائع، الكاشيير، مربع الخصم والمجموع والمدفوع والباقى، و3 سطور تحت (ReceiptLine3-5).
   النسخة التانية وما بعدها مكتوب عليها «نسخة». الطباعة من iframe مستخبي (شباك الطباعة بتاع الجهاز، والطابعة بتتختار منه). */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n2 = (c) => (Math.round(Number(c || 0)) / 100).toFixed(2);
  const cents = (n) => Math.round(Number(n || 0) * 100);
  const pad = (x) => String(x).padStart(2, '0');
  function when(iso) {
    const d = new Date(iso || Date.now());
    let h = d.getHours();
    const ap = h < 12 ? 'AM' : 'PM';
    h = h % 12 || 12;
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(h) + ':' + pad(d.getMinutes()) + ' ' + ap;
  }
  // الكمية زي الشاشة: علب، و«و2 شريط» للأجزاء
  function qty(l) {
    const packs = Number(l.packs || 0), units = Number(l.units || 0);
    if (!units) return String(packs);
    return (packs ? packs + ' و' : '') + units + ' ' + (l.unit || 'شريط');
  }
  // ترتيب الأصناف («كيفية طباعة فاتورة / ايصال المبيعات»): بترتيب البيع، أبجديًا، أو مجمعة أبجديًا (الصنف الواحد سطر واحد)
  function ordered(lines, how) {
    const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'en');
    if (how === 'abc') return lines.slice().sort(byName);
    if (how !== 'abc_grouped') return lines;
    const map = new Map();
    lines.forEach((l) => {
      const k = l.id + '|' + l.price;
      const g = map.get(k);
      if (!g) { map.set(k, Object.assign({}, l)); return; }
      g.packs = Number(g.packs || 0) + Number(l.packs || 0);
      g.units = Number(g.units || 0) + Number(l.units || 0);
      if (g.parts > 1 && g.units >= g.parts) { g.packs += Math.floor(g.units / g.parts); g.units = g.units % g.parts; }
      g.total = Number(g.total || 0) + Number(l.total || 0);
      if (g.x !== l.x) g.x = '';
    });
    return Array.from(map.values()).sort(byName);
  }
  // r = { kind: sale|return، how: cash|credit|delivery، no، at، lines: [{id, name, price (قروش), packs, units, parts, unit, total (قروش), x}]، gross، disc، vat، total،
  //       paid، change، cust: {name, before, after}، seller، fee (الدمغة في الآجل)، hd: {where, more, phones, boy} (التوصيل: المدفوع = المتوقع والباقى = الفكة) }
  //       · info = ph.receipt_info. التوصيل عنوانه «مبيعات نقدية» (الكلمة «توصيل» مابتتطبعش للعميل)
  function copyHtml(r, info, copy) {
    const ret = r.kind === 'return', credit = r.how === 'credit', res = r.kind === 'reservation', part = !ret && r.how === 'partial';
    const lines = Array.isArray(info.lines) ? info.lines : [];
    const top1 = lines[0] || info.pharmacy_name || '', top2 = lines[1] || [info.address, info.tel, info.tel2].filter(Boolean).join(' · ');
    // «تبادل اصناف» من شاشة البيع (K): «تبادل بضائع - صرف» / «تبادل بضائع - استقبال» زي فارما فلاي
    // «فاتورة مبيعات غير مرصدة» (قالب FakeSalesInvoiceTemplate): «فاتورة مبيعات» باسم العميل، الإجمالي والخصم وبعد الخصم من غير مدفوع وباقي
    const unp = r.kind === 'unposted';
    const title = unp ? 'فاتورة مبيعات' : r.kind === 'exchange' ? 'تبادل بضائع - ' + (r.how === 'in' ? 'استقبال' : 'صرف') : res ? 'حجز بضائع' : ret ? (credit ? 'مرتجع آجل' : 'مرتجع نقدي') : (credit ? 'مبيعات آجلة' : part ? 'مبيعات نقدية - جزء من الثمن' : 'مبيعات نقدية');
    const rows = ordered(r.lines, info.order).map((l) => '<tr><td class="nm">' + esc(l.name) + (l.x ? '<small>Exp ' + esc(l.x) + '</small>' : '') +
      (l.sn ? '<small>S/N ' + esc(l.sn) + '</small>' : '') + (l.gi ? '<small>الضمان: ' + esc(l.gi) + '</small>' : '') + '</td><td>' + n2(l.price) +
      '</td><td><bdi dir="rtl">' + esc(qty(l)) + '</bdi></td><td>' + n2(l.total) + '</td></tr>').join('');
    const disc = Number(r.disc || 0);
    const box = [];
    if (disc) box.push([disc > 0 ? 'الخصم' : 'زيادة', n2(Math.abs(disc))]);
    if (Number(r.vat) > 0) box.push(['ضريبة القيمة المضافة', n2(r.vat)]);   // فوق السعر زي فارما فلاي (VatValue)
    if (Number(r.fee) > 0) box.push(['دمغة', n2(r.fee)]);   // «قيمة ثابتة مضافة (دمغة)» من كارت العميل الآجل (CreditFixedFees في قالب فارما فلاي)
    box.push(['المجموع', n2(r.total)]);
    if (res) { box.push(['مبلغ الحجز', n2(r.paid)]); box.push(['الباقى', n2(r.total - r.paid)]); }   // إيصال الحجز (PreOrderReceipt): العربون واللي فاضل على العميل
    else if (!ret && !unp) {
      (Array.isArray(r.pays) ? r.pays : []).forEach((x) => box.push([x.name, n2(x.amount)]));   // كارت / محفظة / InstaPay / كوبون
      if (r.coupon_left != null) box.push(['رصيد الكوبون', n2(r.coupon_left)]);   // اللي فاضل في كوبون الهدية
      box.push(['المدفوع', n2(r.paid)]); box.push(['الباقى', n2(credit || part ? r.total - r.paid : r.change)]);   // في الآجل = اللي اتكتب على حسابه، وفي «جزء من الثمن» = اللي لسه هيتدفع
    }
    const acct = credit && r.cust && r.cust.before != null
      ? '<table class="box acct"><tr><td>' + n2(r.cust.before) + '</td><th>المديونية السابقة</th></tr><tr><td>' + n2(r.cust.after) + '</td><th>المديونية الجديدة</th></tr></table>' : '';
    return '<section class="rc">' + (copy ? '<p class="copy">نسخة</p>' : '') +
      (top1 ? '<p class="l1">' + esc(top1) + '</p>' : '') + (top2 ? '<p class="l2">' + esc(top2) + '</p>' : '') +
      '<p class="kind">' + title + '</p>' + (r.cust && r.cust.name ? '<p class="cust">' + esc(r.cust.name) + '</p>' : part && r.open_name ? '<p class="cust">' + esc(r.open_name) + '</p>' : '') +
      (r.cust && r.cust.sub ? '<p class="cust">الموظف: ' + esc(r.cust.sub) + '</p>' : '') +   // «رقم / اسم الموظف» (عميل تابع لشركة)
      // «توصيل طلبات»: العنوان والتليفونات (الإيصال بيروح مع المندوب)
      (r.hd ? (r.hd.where ? '<p class="cust">' + esc(r.hd.where) + '</p>' : '') + (r.hd.more ? '<p class="cust">' + esc(r.hd.more) + '</p>' : '') +
        (r.hd.phones && r.hd.phones.length ? '<p class="cust" dir="ltr">' + esc(r.hd.phones.join(' · ')) + '</p>' : '') : '') +
      (res ? '<p class="no">رقم الحجز: <b dir="ltr">' + esc(r.no) + '</b></p><p class="id" dir="ltr"><span>Time: ' + esc(when(r.at)) + '</span></p>'
        : '<p class="id" dir="ltr"><span>Ticket ID: <b>' + esc(r.no) + '</b></span><span>Time: ' + esc(when(r.at)) + '</span></p>') +
      '<table class="items" dir="ltr"><thead><tr><th class="nm">Item Name</th><th>Price</th><th>Qnt</th><th>Total</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td colspan="3"></td><td>' + n2(r.gross) + '</td></tr></tfoot></table>' +
      // زي القالب: «عدد الاصناف / البائع / الكاشيير» على الشمال والقيمة جنبها، ومربع المبالغ على اليمين والقيمة في آخره
      '<table class="who" dir="ltr"><tr><th>عدد الاصناف</th><td>' + r.lines.length + '</td></tr><tr><th>البائع</th><td>' + esc(r.seller || '') + '</td></tr>' +
        '<tr><th>الكاشيير</th><td>' + esc(info.cashier_name || '') + '</td></tr>' + (r.hd && r.hd.boy ? '<tr><th>المندوب</th><td>' + esc(r.hd.boy) + '</td></tr>' : '') + '</table>' +
      '<table class="box">' + box.map((b) => '<tr><td dir="ltr">' + b[1] + '</td><th>' + b[0] + '</th></tr>').join('') + '</table>' + acct +
      [lines[2], lines[3], lines[4]].map((t, i) => (t ? '<p class="l' + (i + 3) + '">' + esc(t) + '</p>' : '')).join('') +
      (res ? '' : barcode(r.no)) +   // زي القالب: باركود رقم الفاتورة تحت خالص (TicketIDBC)
      '</section>';
  }
  const CSS = '@page{size:80mm auto;margin:3mm}*{box-sizing:border-box}body{margin:0;font:12px/1.35 Tahoma,Arial,sans-serif;color:#000;direction:rtl}' +
    '.rc{width:74mm;margin:0 auto}.rc+.rc{break-before:page;page-break-before:always}p{margin:0;text-align:center}.copy{font-weight:700;border:1px solid #000;margin-bottom:4px}' +
    '.l1{font-size:15px;font-weight:700}.l2{font-size:12px;font-weight:700}.kind{margin-top:6px;font-size:13px;font-weight:700}.cust{font-size:12px}.no{margin-top:4px;font-size:13px}.no b{white-space:nowrap}' +
    '.id{display:flex;justify-content:space-between;margin-top:6px;font-size:11px;direction:ltr}table{width:100%;border-collapse:collapse}' +
    '.items{margin-top:4px;direction:ltr}.items th,.items td{padding:2px 1px;text-align:center;font-size:11px}.items .nm{text-align:left}.items small{display:block;color:#333;font-size:10px}' +
    '.items thead th{border-top:1px solid #000;border-bottom:1px solid #000}.items tfoot td{border-top:1px solid #000;border-bottom:1px solid #000;font-weight:700}' +
    '.who{margin-top:4px;margin-right:auto;width:55%}.who th,.who td{padding:1px 2px;font-size:11px}.who th{text-align:right;font-weight:700;width:48%}.who td{text-align:left;padding-left:8px}' +
    '.box{margin:6px 0 0 auto;width:52%;border:1px solid #000}.box th,.box td{border:1px solid #000;padding:2px 4px;font-size:12px}.box th{text-align:right;white-space:nowrap}.acct{width:66%}.box td{text-align:center;font-weight:700}' +
    '.l3{margin-top:8px;font-size:15px;font-weight:700}.l4,.l5{font-size:13px}';
  function page(no, body) {
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc('إيصال ' + (no || '')) + '</title><style>' + CSS + '</style></head><body>' + body + '</body></html>';
  }
  function html(r, info) {
    const n = Math.max(1, Math.min(5, Number(info.copies) || 1));
    let body = '';
    for (let i = 0; i < n; i += 1) body += copyHtml(r, info, i > 0);
    return page(r.no, body);
  }
  // إيصال «استلام نقدية» على بيعة محفوظة (جزء من الثمن): c = ph.open_sale_collect + { at, by }
  function collectHtml(c, info) {
    const lines = Array.isArray(info.lines) ? info.lines : [];
    const top1 = lines[0] || info.pharmacy_name || '', top2 = lines[1] || [info.address, info.tel, info.tel2].filter(Boolean).join(' · ');
    const box = [['اجمالى الفاتورة', n2(cents(c.total))], ['اتدفع قبل كده', n2(cents(c.before))], ['المدفوع', n2(cents(c.amount))], ['الباقى', n2(cents(c.left))]];
    return page(c.no, '<section class="rc">' + (top1 ? '<p class="l1">' + esc(top1) + '</p>' : '') + (top2 ? '<p class="l2">' + esc(top2) + '</p>' : '') +
      '<p class="kind">استلام نقدية - مبيعات محفوظة</p>' + (c.name ? '<p class="cust">' + esc(c.name) + '</p>' : '') +
      '<p class="id" dir="ltr"><span>Ticket ID: <b>' + esc(c.no || '') + '</b></span><span>Time: ' + esc(when(c.at)) + '</span></p>' +
      '<table class="who" dir="ltr"><tr><th>المستخدم</th><td>' + esc(c.by || '') + '</td></tr></table>' +
      '<table class="box">' + box.map((b) => '<tr><td dir="ltr">' + b[1] + '</td><th>' + b[0] + '</th></tr>').join('') + '</table></section>');
  }
  function printCollect(c, info, back) { printHtml(collectHtml(c, info || {}), back); }
  // باركود Code 128 لرقم الفاتورة (labels.js)، والاسكانر عند الكاشير بيكتبه في «مبيعات نقدية لم تسدد»
  function barcode(text) {
    const L = window.AgzaLabels;
    if (!L || !L.code128) return '';
    const w = L.code128(String(text || ''));
    let x = 0, path = '';
    for (let i = 0; i < w.length; i++) { const d = Number(w[i]); if (i % 2 === 0) path += 'M' + x + ' 0h' + d + 'v1h-' + d + 'z'; x += d; }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + x + ' 1" preserveAspectRatio="none" shape-rendering="crispEdges" style="width:' +
      Math.min(7, x * 0.03).toFixed(2) + 'cm;height:1.2cm;display:block;margin:2mm auto 1mm"><path d="' + path + '" fill="#000"/></svg>';
  }
  // «بون الكاشير» (كاشير منفصل): رقم الفاتورة باركود، المطلوب، البائع وعدد الاصناف. الإيصال الكامل بأصنافه بيتطبع عند الكاشير بعد الدفع
  function bonHtml(r, info) {
    const lines = Array.isArray(info.lines) ? info.lines : [];
    const top1 = lines[0] || info.pharmacy_name || '';
    return page(r.no, '<section class="rc">' + (top1 ? '<p class="l1">' + esc(top1) + '</p>' : '') + '<p class="kind">بون الكاشير: ادفع عند الكاشير</p>' +
      barcode(r.no) + '<p class="id" dir="ltr" style="display:block;text-align:center;font-size:14px"><b>' + esc(r.no || '') + '</b></p><p class="id" dir="ltr"><span>Time: ' + esc(when(r.at)) + '</span></p>' +
      '<table class="who" dir="ltr"><tr><th>البائع</th><td>' + esc(r.seller || '') + '</td></tr><tr><th>عدد الاصناف</th><td>' + ((r.lines || []).length) + '</td></tr></table>' +
      '<table class="box"><tr><td dir="ltr">' + n2(r.total) + '</td><th>المطلوب</th></tr></table></section>');
  }
  // «طباعة كارت للعميل» (كروت العملاء النقدي، فارما فلاي CashCustomersCardDesign): كارت قد كارت البنك (85.6 × 54 مم)، كل كارت في صفحة:
  // اسم الصيدلية، اسم العميل وكوده، خصمه، وباركود «99 + رقمه» بيتقري في شاشة البيع فيختار العميل وخصمه لوحده (لمستنا)
  const cardCode = (id) => '99' + String(id == null ? '' : id).replace(/\D/g, '').padStart(10, '0');
  const CARD_CSS = '@page{size:85.6mm 54mm;margin:0}*{box-sizing:border-box}body{margin:0;font:11px/1.3 Tahoma,Arial,sans-serif;color:#0f2430;direction:rtl;' +
    '-webkit-print-color-adjust:exact;print-color-adjust:exact}.cc{width:85.6mm;height:54mm;padding:3mm 4mm;display:flex;flex-direction:column;border:.4mm solid #217bab;' +
    'border-radius:3mm;overflow:hidden;break-after:page;page-break-after:always}.cc:last-child{break-after:auto;page-break-after:auto}p{margin:0}' +
    '.top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:.3mm solid #217bab;padding-bottom:1mm}.ph{font-size:13px;font-weight:700;color:#217bab}' +
    '.kd{font-size:9px;color:#4a6573}.nm{margin-top:2.5mm;font-size:15px;font-weight:700;text-align:center}.mid{display:flex;justify-content:center;gap:4mm;margin-top:1mm;font-size:10px}' +
    '.disc{border:.3mm solid #217bab;border-radius:2mm;padding:0 2mm;color:#217bab;font-weight:700}.bc{margin-top:auto;text-align:center}.bc svg{display:block;margin:0 auto}' +
    '.cd{font-size:10px;letter-spacing:.5px;direction:ltr}';
  function cardHtml(c, info) {
    const top1 = (Array.isArray(info.lines) && info.lines[0]) || info.pharmacy_name || '';
    const disc = Number(c.disc) || 0, code = cardCode(c.id);
    return '<section class="cc"><div class="top"><p class="ph">' + esc(top1) + '</p><p class="kd">كارت عميل</p></div>' +
      '<p class="nm">' + esc(c.name || '') + '</p>' +
      '<div class="mid"><span>كود العميل: <b dir="ltr">' + esc(c.code || c.id) + '</b></span>' + (disc ? '<span class="disc">خصم ' + esc(String(disc)) + '%</span>' : '') + '</div>' +
      '<div class="bc">' + barcode(code).replace(/width:[\d.]+cm;height:1.2cm;display:block;margin:2mm auto 1mm/, 'width:5.6cm;height:.95cm') + '<p class="cd">' + esc(code) + '</p></div></section>';
  }
  function cardsHtml(list, info) {
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(list.length === 1 ? 'كارت ' + list[0].name : 'كروت العملاء') +
      '</title><style>' + CARD_CSS + '</style></head><body>' + list.map((c) => cardHtml(c, info || {})).join('') + '</body></html>';
  }
  function printCards(list, info, back) { printHtml(cardsHtml(list || [], info || {}), back); }
  // «تحضير الأصناف بالرف» (فارما فلاي Order [Prepare]): ورقة على عرض الإيصال، الأصناف مترتبة بالرف والدرج عشان اللي بيحضّر يلف الرفوف مرة
  // p = { no, at, by, rows: [{ rack, drawer, name, qty }] }
  function prepHtml(p, info) {
    const top1 = (Array.isArray(info.lines) && info.lines[0]) || info.pharmacy_name || '';
    const cell = (v) => (v == null || v === '' ? '—' : esc(v));
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تحضير الأصناف</title><style>' + CSS +
      '.prep{width:100%;border-collapse:collapse;margin-top:4px}.prep th,.prep td{border-bottom:1px dashed #000;padding:3px 2px;font-size:12px;text-align:right;vertical-align:top}' +
      '.prep th{border-bottom:1px solid #000;white-space:nowrap}.prep .n{text-align:center;font-weight:700;white-space:nowrap;direction:ltr}.prep .q{white-space:nowrap}</style></head><body>' +
      '<section class="rc">' + (top1 ? '<p class="l1">' + esc(top1) + '</p>' : '') + '<p class="kind">تحضير الأصناف بالرف</p>' +
      '<p class="id" dir="ltr"><span>' + esc(p.no || '') + '</span><span>Time: ' + esc(when(p.at)) + '</span></p>' +
      '<table class="prep"><thead><tr><th>الرف</th><th>الدرج</th><th>اسم الصنف</th><th>الكمية</th></tr></thead><tbody>' +
      (p.rows || []).map((r) => '<tr><td class="n">' + cell(r.rack) + '</td><td class="n">' + cell(r.drawer) + '</td><td dir="auto">' + esc(r.name || '') + '</td><td class="q">' + esc(r.qty || '') + '</td></tr>').join('') +
      '</tbody></table>' + (p.by ? '<p class="l4">' + esc(p.by) + '</p>' : '') + '</section></body></html>';
  }
  function printPrep(p, info, back) { printHtml(prepHtml(p || {}, info || {}), back); }
  // back = بعد شباك الطباعة: المؤشر يرجع للشاشة (الاسكانر بيكتب في خانة الكود، مش في الإيصال المستخبي)
  function print(r, info, back) { printHtml(r.how === 'cashier' ? bonHtml(r, info || {}) : html(r, info), back); }
  function printHtml(h, back) {
    const old = document.querySelector('iframe.ag-receipt');
    if (old) old.remove();
    const f = document.createElement('iframe');
    f.className = 'ag-receipt';
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open(); d.write(h); d.close();
    setTimeout(() => {
      // من غير focus للإيصال: المؤشر مايتسرقش من خانة الكود لو البياع بيكتب
      const was = document.activeElement;
      try { f.contentWindow.print(); } catch (e) { /* الطباعة اتقفلت: الإيصال لسه في «طباعة آخر عملية بيع» */ }
      // المؤشر بيرجع مكانه بعد الطباعة (مايفضلش في ورقة الإيصال، وإلا Enter بعدها مابيعملش حاجة)
      if (was && was !== document.body && was.isConnected && document.activeElement !== was) try { was.focus(); } catch (e) { /* اتقفل */ }
      if (back) back();
    }, 60);
  }
  window.AgzaReceipt = { html, print, collectHtml, printCollect, bonHtml, cardCode, cardsHtml, printCards, prepHtml, printPrep };
})();
