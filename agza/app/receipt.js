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
  // ------------------------------------------------------------------ «فاتورة مبيعات» الكبيرة (نص A4)، قالب فارما فلاي SalesInvoicePrintingHalfA4Portrait:
  // رأس المنشأة واللوجو، «فاتورة مبيعات نقدية / ايصال مبيعات آجلة / توصيل طلبات» واسم العميل، م · اسم الصنف · السعر · الكمية · المجموع،
  // الإجمالي وبالحروف، ومربع الآجل (خصم/مدفوع/متبقى/رصيد سابق/الرصيد الجديد) أو التوصيل (العنوان والتليفون والباركود)
  const SHEET_CSS = '@page{size:148mm 210mm;margin:7mm 7mm 10mm;@bottom-center{content:counter(page) " / " counter(pages);font:9px Tahoma}}*{box-sizing:border-box}' +
    'body{margin:0;font:12px/1.4 Tahoma,Arial,sans-serif;color:#000;direction:rtl}p,h1,h2{margin:0}' +
    '.fh{display:flex;gap:4mm;align-items:center;border-bottom:.5mm solid #000;padding-bottom:2mm}.fh img{max-width:32mm;max-height:18mm}.fh .t{flex:1;text-align:center}' +
    '.fh h1{font-size:17px}.fh h2{font-size:12px;font-weight:400}.fh p{font-size:11px}.ttl{display:flex;justify-content:space-between;align-items:baseline;margin-top:3mm}.ttl b{font-size:14px}' +
    '.ttl small{font-size:10px}.who{margin-top:1mm;font-size:12px}' +
    'table{width:100%;border-collapse:collapse;margin-top:2mm}th,td{border:.2mm solid #000;padding:1mm 1.5mm;font-size:11px}thead th{font-weight:700}tbody tr{break-inside:avoid}' +
    '.n{text-align:center;white-space:nowrap;direction:ltr}.nm{text-align:left;direction:ltr}.nm small{display:block;font-size:9px}.q{text-align:center;white-space:nowrap}' +
    '.end{break-inside:avoid;margin-top:2mm}.tot{display:flex;justify-content:space-between;font-weight:700;font-size:13px}.words{font-size:11px;margin-top:1mm}' +
    '.side{width:62mm;margin:2mm auto 0 0}.side th{text-align:right;font-weight:400}.side td{text-align:center;font-weight:700;direction:ltr;width:45%}.side tr.big th,.side tr.big td{font-size:13px;font-weight:700}' +
    '.sig{display:flex;justify-content:space-between;margin-top:5mm;font-size:10px}.four td{text-align:center}tr.op td{border-top:.4mm solid #000}tr.it td{font-size:10px;border-top:0;border-bottom:0}tr.sub th{font-size:10px;font-weight:400}thead{display:table-header-group}';
  function sheetTitle(r) {
    if (r.kind === 'return') return r.how === 'credit' ? 'فاتورة مرتجع آجل' : 'فاتورة مرتجع نقدي';
    if (r.kind === 'unposted') return 'فاتورة مبيعات';
    if (r.how === 'delivery') return 'فاتورة توصيل طلبات';
    return r.how === 'credit' ? 'ايصال مبيعات آجلة' : 'فاتورة مبيعات نقدية';
  }
  function sheetHtml(r, info, head) {
    const css = r.kind === 'unposted' ? SHEET_CSS.replace('148mm 210mm', 'A4') : SHEET_CSS;
    const h = head || {}, ret = r.kind === 'return', credit = r.how === 'credit', deliv = !!r.hd;
    const words = window.AgzaLabels && window.AgzaLabels.words ? window.AgzaLabels.words(Number(r.total || 0) / 100) : '';
    const rows = ordered(r.lines, info.order).map((l, i) => '<tr><td class="n">' + (i + 1) + '</td><td class="nm">' + esc(l.name) +
      (l.x || l.sn || l.gi ? '<small>' + [l.x ? 'Exp ' + esc(l.x) : '', l.sn ? 'S/N ' + esc(l.sn) : '', l.gi ? 'الضمان: ' + esc(l.gi) : ''].filter(Boolean).join(' · ') + '</small>' : '') +
      '</td><td class="n">' + n2(l.price) + '</td><td class="q">' + esc(qty(l)) + '</td><td class="n">' + n2(l.total) + '</td></tr>').join('');
    const disc = Number(r.disc || 0), box = [];
    const row = (name, value, big) => box.push('<tr' + (big ? ' class="big"' : '') + '><th>' + name + '</th><td>' + value + '</td></tr>');
    if (disc || credit || deliv) row(deliv ? 'المبيعات' : 'الأجمالى', n2(r.gross));
    if (disc) row(disc > 0 ? 'خصم' : 'زيادة', n2(Math.abs(disc)));
    if (Number(r.vat) > 0) row('ضريبة القيمة المضافة', n2(r.vat));
    if (Number(r.fee) > 0) row('دمغة', n2(r.fee));
    if (disc || deliv || Number(r.vat) > 0 || Number(r.fee) > 0) row('الصافى', n2(r.total), true);
    if (credit && !ret) { row('المدفوع', n2(r.paid)); row('المتبقى', n2(r.total - r.paid)); }
    else if (deliv) { row('المدفوع', n2(r.paid)); row('الباقى', n2(r.change)); }
    else if (r.how === 'partial') { row('المدفوع', n2(r.paid)); row('المتبقى', n2(r.total - r.paid)); }
    if (credit && r.cust && r.cust.before != null) { row('رصيد سابق', n2(r.cust.before)); row('الرصيد الجديد', n2(r.cust.after), true); }
    const tel = [h.tel, h.tel2].filter(Boolean).join(' - ');
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(sheetTitle(r) + ' ' + (r.no || '')) + '</title><style>' + css + '</style></head><body>' +
      '<header class="fh">' + (h.logo ? '<img src="' + esc(h.logo) + '" alt="">' : '') + '<div class="t"><h1>' + esc(h.name || info.pharmacy_name || '') + '</h1>' +
        (h.name_en ? '<h2 dir="ltr">' + esc(h.name_en) + '</h2>' : '') + ([h.address, h.city].filter(Boolean).length ? '<p>' + esc([h.address, h.city].filter(Boolean).join(' - ')) + '</p>' : '') +
        (tel ? '<p>ت: <bdi dir="ltr">' + esc(tel) + '</bdi></p>' : '') + '</div></header>' +
      '<div class="ttl"><b>' + sheetTitle(r) + '</b><small>رقم <bdi dir="ltr">' + esc(r.no || '') + '</bdi> · <bdi dir="ltr">' + esc(when(r.at)) + '</bdi></small></div>' +
      (r.cust && r.cust.name ? '<p class="who">اسم العميل: <b>' + esc(r.cust.name) + '</b>' + (r.cust.sub ? ' · الموظف: ' + esc(r.cust.sub) : '') + '</p>' : r.open_name ? '<p class="who">اسم العميل: <b>' + esc(r.open_name) + '</b></p>' : '') +
      (r.hd && (r.hd.where || r.hd.more) ? '<p class="who">العنوان: ' + esc([r.hd.where, r.hd.more].filter(Boolean).join(' - ')) + '</p>' : '') +
      (r.hd && r.hd.phones && r.hd.phones.length ? '<p class="who">التليفون: <bdi dir="ltr">' + esc(r.hd.phones.join(' - ')) + '</bdi></p>' : '') +
      '<table><thead><tr><th>م</th><th>اسم الصنف</th><th>السعر</th><th>الكمية</th><th>المجموع</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="end"><p class="tot"><span>الاجمالى</span><span dir="ltr">' + n2(r.total) + '</span></p>' + (words ? '<p class="words">' + esc(words) + '</p>' : '') +
      (box.length ? '<table class="side">' + box.join('') + '</table>' : '') +
      '<p class="sig"><span>البائع: ' + esc(r.seller || '') + (r.hd && r.hd.boy ? ' · المندوب: ' + esc(r.hd.boy) : '') + '</span><span>الكاشيير: ' + esc(info.cashier_name || '') + '</span></p>' +
      (deliv ? barcode(r.no) : '') + '</div></body></html>';
  }
  function printSheet(r, info, head, back) { printHtml(sheetHtml(r, info || {}, head), back); }
  // «طباعة فاتورة الآجل / التوصيل» بعد الحفظ (PrintCreditInvoice / PrintHDInvoice في فارما فلاي): للجهاز ده، زي طابعته
  const BIG_KEY = 'agza.device.bigprint';
  function bigConf() { let c = null; try { c = JSON.parse(localStorage.getItem(BIG_KEY) || 'null'); } catch (e) { /* مفيش تخزين */ } return { credit: !!(c && c.credit), delivery: !!(c && c.delivery), shift: !!(c && c.shift), copies: Math.min(4, Math.max(1, Number(c && c.copies) || 1)) }; }
  function saveBig(c) { try { localStorage.setItem(BIG_KEY, JSON.stringify({ credit: !!c.credit, delivery: !!c.delivery, shift: !!c.shift, copies: Number(c.copies) || 1 })); } catch (e) { /* مفيش تخزين */ } }
  // ------------------------------------------------------------------ «إيصال تقفيل الوردية» 80 مم (قالب فارما فلاي ShiftCloseReceipt):
  // كود الوردية والمستخدم والبداية والنهاية، «البند / الاجمالى / المدفوع» (نقدي، توصيل، آجل وسطر لكل عميل)، المصروفات/الايرادات،
  // المبلغ الذى تم عده والفارق (للمالك والمدير)، واجمالى المرتجعات
  function shiftHtml(s, info) {
    const lines = Array.isArray(info.lines) ? info.lines : [];
    const top1 = lines[0] || info.pharmacy_name || '', top2 = lines[1] || [info.address, info.tel, info.tel2].filter(Boolean).join(' · ');
    const m = (v) => n2(cents(v));
    const part = (t) => { const w = when(t).split(' '); return t ? [w[0], w.slice(1).join(' ')] : ['—', '—']; };
    const from = part(s.from), to = part(s.to), k = s.kinds || {};
    const pair = (a, av, b, bv) => '<tr><th>' + a + '</th><td dir="ltr">' + av + '</td><th>' + b + '</th><td dir="ltr">' + bv + '</td></tr>';
    const row = (name, t, p, b) => '<tr' + (b ? ' class="b"' : '') + '><th>' + name + '</th><td>' + t + '</td><td>' + p + '</td></tr>';
    const kind = (name, x) => row(name, m(x && x.total), m(x && x.paid));
    const one = (name, v, b) => '<tr' + (b ? ' class="b"' : '') + '><th>' + name + '</th><td dir="ltr">' + v + '</td></tr>';
    const diff = s.diff == null ? null : Number(s.diff);
    const css = '.sh{width:100%;border-collapse:collapse;margin-top:3px}.sh th,.sh td{padding:1px 2px;font-size:11px;text-align:right;font-weight:400}.sh th{font-weight:700;white-space:nowrap}' +
      '.sh.t{border-top:1px solid #000}.sh.t thead th{border-bottom:1px solid #000}.sh.t td{text-align:center;direction:ltr}.sh.t tr.cu th{font-weight:400;padding-right:8px}' +
      '.sh.t tr.b th,.sh.t tr.b td{border-top:1px solid #000;font-weight:700}.sh.o{border-top:1px solid #000}.sh.o td{text-align:left;font-weight:700}.sh.o tr.b th,.sh.o tr.b td{font-size:13px}';
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc('إيصال تقفيل ' + (s.shift_no || '')) + '</title><style>' + CSS + css + '</style></head><body><section class="rc">' +
      (top1 ? '<p class="l1">' + esc(top1) + '</p>' : '') + (top2 ? '<p class="l2">' + esc(top2) + '</p>' : '') + '<p class="kind">تقفيل الوردية</p>' +
      '<table class="sh">' + pair('كود الوردية', esc(s.shift_no), 'المستخدم', esc(s.user || '')) + pair('تاريخ البداية', from[0], 'وقت البداية', from[1]) +
        pair('تاريخ النهاية', to[0], 'وقت النهاية', to[1]) + pair('الكاشيير', esc(info.cashier_name || s.machine || ''), '', '') + '</table>' +
      '<table class="sh t"><thead><tr><th>البند</th><th>الاجمالى</th><th>المدفوع</th></tr></thead><tbody>' +
        kind('اجمالى المبيعات النقدية', k.cash) + kind('اجمالى مبيعات توصيل الطلبات', k.delivery) + kind('اجمالى المبيعات الآجلة', k.credit) +
        (s.customers || []).map((c) => '<tr class="cu"><th dir="auto">' + esc(c.name) + '</th><td>' + m(c.total) + '</td><td>' + m(c.paid) + '</td></tr>').join('') +
        row('الاجمالى', m(s.total), m(s.paid), true) + '</tbody></table>' +
      '<table class="sh o">' + one('المصروفات/الايرادات', m(s.expenses)) + one('الاجمالى بعد المصروفات', m(s.after)) +
        (s.counted == null ? '' : one('المبلغ الذى تم عده', m(s.counted), true)) + (s.left ? one('المتبقى بالخزينة', m(s.left)) : '') +
        (diff === null || s.counted == null ? '' : one('الفارق', (diff > 0 ? '+' : diff < 0 ? '-' : '') + m(Math.abs(diff)))) +
        one('اجمالى المرتجعات', m(s.returns)) + '</table></section></body></html>';
  }
  function printShift(s, info, back) { printHtml(shiftHtml(s || {}, info || {}), back); }
  // رأس المنشأة على الورق الكبير: اللوجو، الاسم عربي وإنجليزي، العنوان، التليفونات
  function firmHeader(h) {
    const tel = [h.tel, h.tel2].filter(Boolean).join(' - ');
    return '<header class="fh">' + (h.logo ? '<img src="' + esc(h.logo) + '" alt="">' : '') + '<div class="t"><h1>' + esc(h.name || '') + '</h1>' + (h.name_en ? '<h2 dir="ltr">' + esc(h.name_en) + '</h2>' : '') +
      ([h.address, h.city].filter(Boolean).length ? '<p>' + esc([h.address, h.city].filter(Boolean).join(' - ')) + '</p>' : '') + (tel ? '<p>ت: <bdi dir="ltr">' + esc(tel) + '</bdi></p>' : '') + '</div></header>';
  }
  // ------------------------------------------------------------------ «مطالبة المبيعات الغير مسددة» (قالب فارما فلاي CustomerMotalba):
  // رأس المنشأة، اسم العميل والعنوان والمنطقة، المندوب وطريقة الدفع، جدول الفواتير، ثم اجمالى المبيعات ورصيد بالحساب واجمالى المطالبة بالحروف
  // m = { name, address, area, rep, method, date, rows: [{ no, day, value, kind }], balance }
  function claimHtml(m, head) {
    const h = head || {}, rows = m.rows || [];
    const sum = rows.reduce((s, r) => s + cents(r.value), 0), bal = cents(m.balance), paid = sum - bal;
    const words = window.AgzaLabels && window.AgzaLabels.words ? window.AgzaLabels.words(Math.max(0, bal) / 100) : '';
    const day = (d) => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return x ? x[3] + '/' + x[2] + '/' + x[1] : esc(d); };
    const css = SHEET_CSS.replace('148mm 210mm', 'A4');
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc('مطالبة ' + (m.name || '')) + '</title><style>' + css + '</style></head><body>' +
      firmHeader(h) +
      '<div class="ttl"><b>مطالبة المبيعات الغير مسددة حتى تاريخ ' + esc(m.date) + '</b></div>' +
      '<p class="who">اسم العميل: <b>' + esc(m.name || '') + '</b></p>' +
      (m.address ? '<p class="who">العنوان: ' + esc(m.address) + '</p>' : '') + (m.area ? '<p class="who">المنطقة: ' + esc(m.area) + '</p>' : '') +
      (m.rep || m.method ? '<p class="who">' + (m.rep ? 'اسم المندوب: <b>' + esc(m.rep) + '</b>' : '') + (m.rep && m.method ? ' · ' : '') + (m.method ? 'طريقة الدفع: <b>' + esc(m.method) + '</b>' : '') + '</p>' : '') +
      '<table><thead><tr><th>رقم الفاتورة</th><th>تاريخ الفاتورة</th><th>القيمة</th><th>نوع الفاتورة</th><th>ملاحظات</th></tr></thead><tbody>' +
      (rows.length ? rows.map((r) => '<tr><td class="n">' + esc(r.no) + '</td><td class="n">' + day(r.day) + '</td><td class="n">' + n2(cents(r.value)) + '</td><td>' + esc(r.kind) + '</td><td>' + esc(r.memo || '') + '</td></tr>').join('')
        : '<tr><td colspan="5">مفيش فواتير مسجلة على الحساب</td></tr>') + '</tbody></table>' +
      '<div class="end"><table class="side"><tr><th>اجمالى المبيعات</th><td>' + n2(sum) + '</td></tr><tr><th>' + (paid >= 0 ? 'رصيد بالحساب' : 'رصيد سابق') + '</th><td>' + n2(Math.abs(paid)) + '</td></tr>' +
      '<tr class="big"><th>اجمالى المطالبة</th><td>' + n2(bal) + '</td></tr></table>' + (words ? '<p class="words">' + esc(words) + '</p>' : '') + '</div></body></html>';
  }
  function printClaim(m, head, back) { printHtml(claimHtml(m || {}, head), back); }
  const dmy = (d) => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return x ? x[3] + '/' + x[2] + '/' + x[1] : esc(d); };
  const a4Doc = (title, h, body) => '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' +
    SHEET_CSS.replace('148mm 210mm', 'A4') + '</style></head><body>' + firmHeader(h) + body + '</body></html>';
  // «كشف حساب» بالأصناف المجمعة (قالب فارما فلاي CreditCustomerInvoice): البند، اسم الصنف، سعر الوحدة، الكمية، المجموع،
  // وتحته القيمة / الخصم / رصيد بالحساب / المتبقى. m = { name, date, items: [{ name, price, qty, total }], discount, balance }
  function statementHtml(m, head) {
    const items = m.items || [], sum = items.reduce((s, r) => s + cents(r.total), 0), disc = cents(m.discount), bal = cents(m.balance);
    const onAcc = sum - disc - bal;
    return a4Doc('كشف حساب ' + (m.name || ''), head || {}, '<div class="ttl"><b>كشف حساب</b><span>التاريخ: ' + esc(m.date) + '</span></div>' +
      '<p class="who">اسم العميل: <b>' + esc(m.name || '') + '</b></p>' +
      '<table><thead><tr><th>البند</th><th>اسم الصنف</th><th>سعر الوحدة</th><th>الكمية</th><th>المجموع</th></tr></thead><tbody>' +
      (items.length ? items.map((r, i) => '<tr><td class="n">' + (i + 1) + '</td><td class="nm">' + esc(r.name) + '</td><td class="n">' + n2(cents(r.price)) + '</td><td>' + esc(r.qty) + '</td><td class="n">' + n2(cents(r.total)) + '</td></tr>').join('')
        : '<tr><td colspan="5">مفيش أصناف غير مسددة</td></tr>') + '</tbody></table>' +
      '<div class="end"><table class="four"><thead><tr><th>القيمة</th><th>الخصم</th><th>' + (onAcc >= 0 ? 'رصيد بالحساب' : 'رصيد سابق') + '</th><th>المتبقى</th></tr></thead><tbody><tr><td class="n">' + n2(sum) +
      '</td><td class="n">' + n2(disc) + '</td><td class="n">' + n2(Math.abs(onAcc)) + '</td><td class="n"><b>' + n2(bal) + '</b></td></tr></tbody></table></div>');
  }
  // «كشف لحركة المبيعات الغير مسددة و المدفوعات» (قالب SalesMadeToCustomer): كل عملية بقيمتها والمدفوع والمتبقى والرصيد وتحتها أصنافها
  // m = { name, date, ops: [{ day, label, value, paid, rest, items: [{ name, qty, price, total }] }], balance }
  function movesHtml(m, head) {
    const ops = m.ops || [], bal = cents(m.balance);
    const before = bal - ops.reduce((s, o) => s + cents(o.rest), 0);
    let run = before;
    const lines = ops.map((o) => {
      run += cents(o.rest);
      return '<tr class="op"><td class="n">' + dmy(o.day) + '</td><td class="nm"><b>' + esc(o.label) + '</b></td><td class="n">' + n2(cents(o.value)) + '</td><td class="n">' + n2(cents(o.paid)) +
        '</td><td class="n">' + n2(cents(o.rest)) + '</td><td class="n">' + n2(run) + '</td></tr>' +
        (o.items || []).map((i) => '<tr class="it"><td></td><td class="nm">' + esc(i.name) + '</td><td>' + esc(i.qty) + '</td><td class="n">' + n2(cents(i.price)) + '</td><td class="n">' + n2(cents(i.total)) + '</td><td></td></tr>').join('');
    }).join('');
    return a4Doc('حركة حساب ' + (m.name || ''), head || {}, '<div class="ttl"><b>كشف لحركة المبيعات الغير مسددة و المدفوعات</b><span>تاريخ الطباعة: ' + esc(m.date) + '</span></div>' +
      '<p class="who">اسم العميل: <b>' + esc(m.name || '') + '</b></p>' +
      '<table><thead><tr><th>التاريخ</th><th>العملية</th><th>القيمة</th><th>المدفوع</th><th>المتبقى</th><th>الرصيد</th></tr><tr class="sub"><th></th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>المجموع</th><th></th></tr></thead><tbody>' +
      (before ? '<tr class="op"><td></td><td class="nm">رصيد ومدفوعات قبل العمليات دي</td><td></td><td></td><td></td><td class="n">' + n2(before) + '</td></tr>' : '') +
      (lines || '<tr><td colspan="6">مفيش عمليات غير مسددة</td></tr>') + '</tbody></table>' +
      '<div class="end"><p class="tot"><span>الرصيد</span><b>' + n2(bal) + '</b></p></div>');
  }
  function printStatement(m, head, back) { printHtml(statementHtml(m || {}, head), back); }
  function printMoves(m, head, back) { printHtml(movesHtml(m || {}, head), back); }
  // back = بعد شباك الطباعة: المؤشر يرجع للشاشة (الاسكانر بيكتب في خانة الكود، مش في الإيصال المستخبي)
  function print(r, info, back) { printHtml(r.how === 'cashier' ? bonHtml(r, info || {}) : html(r, info), back); }
  // «مسافة ورق الإيصال» (فارما فلاي ReceiptPrinterSpacer): سنتيمترات فاضية تحت إيصال الـ80مم، للجهاز ده
  const GAP_KEY = 'agza.device.receipt_gap';
  const gapConf = () => { try { const n = Number(localStorage.getItem(GAP_KEY)); return n > 0 && n <= 5 ? n : 0; } catch (e) { return 0; } };
  function saveGap(n) { try { if (n > 0) localStorage.setItem(GAP_KEY, String(n)); else localStorage.removeItem(GAP_KEY); } catch (e) { /* مفيش تخزين */ } }
  const spaced = (h) => (gapConf() && h.includes('@page{size:80mm') ? h.replace('</style>', 'body{padding-bottom:' + gapConf() + 'cm}</style>') : h);
  function printHtml(h, back) {
    const old = document.querySelector('iframe.ag-receipt');
    if (old) old.remove();
    const f = document.createElement('iframe');
    f.className = 'ag-receipt';
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open(); d.write(spaced(h)); d.close();
    // اللوجو صورة: الطباعة بعد ما تتحمّل (من غير صور مفيش انتظار)
    const wait = Array.from(d.images || []).filter((i) => !i.complete).map((i) => new Promise((ok) => { i.onload = ok; i.onerror = ok; }));
    const go = () => setTimeout(() => {
      // من غير focus للإيصال: المؤشر مايتسرقش من خانة الكود لو البياع بيكتب
      const was = document.activeElement;
      try { f.contentWindow.print(); } catch (e) { /* الطباعة اتقفلت: الإيصال لسه في «طباعة آخر عملية بيع» */ }
      // المؤشر بيرجع مكانه بعد الطباعة (مايفضلش في ورقة الإيصال، وإلا Enter بعدها مابيعملش حاجة)
      if (was && was !== document.body && was.isConnected && document.activeElement !== was) try { was.focus(); } catch (e) { /* اتقفل */ }
      // واقف في خانة بيكتب فيها (الكاشير بيمسح البون اللي بعده والإيصال بيتطبع): المؤشر مايتسحبش منها
      if (back && !(was && was.isConnected && was.matches('input, textarea') && document.activeElement === was)) back();
    }, 60);
    if (wait.length) Promise.all(wait).then(go); else go();
  }
  // مستند تبادل واحد على نص A4 (قالب فارما فلاي ExchangeInvoicePrinting): صرف / استقبال، الأصناف، الإجمالي وبالحروف
  function exchangeHtml(d, head) {
    const out = d.direction === 'out', title = (out ? 'صرف بضائع لـ ' : 'استلام بضائع من ') + (d.name || '');
    const words = window.AgzaLabels && window.AgzaLabels.words ? window.AgzaLabels.words(Number(d.total || 0)) : '';
    const q = (l) => [Number(l.packs) ? String(Number(l.packs)) : '', Number(l.units) ? Number(l.units) + ' جزء' : ''].filter(Boolean).join(' + ') || '0';
    const rows = (d.lines || []).map((l, i) => '<tr><td class="n">' + (i + 1) + '</td><td class="nm">' + esc(l.name_en) + (l.expiry ? '<small>Exp ' + esc(String(l.expiry).slice(5, 7) + '/' + String(l.expiry).slice(2, 4)) + '</small>' : '') +
      '</td><td class="n">' + n2(cents(l.price)) + '</td><td class="q">' + esc(q(l)) + '</td><td class="n">' + n2(cents(l.line_total)) + '</td></tr>').join('');
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + SHEET_CSS + '</style></head><body>' + firmHeader(head || {}) +
      '<div class="ttl"><b>' + esc(title) + '</b><small dir="ltr">' + esc(d.no || '') + ' · ' + dmy(d.day) + ' ' + esc(d.time || '') + '</small></div>' +
      '<table><thead><tr><th>م</th><th>اسم الصنف</th><th>السعر</th><th>الكمية</th><th>المجموع</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="end"><p class="tot"><span>الاجمالى</span><span dir="ltr">' + n2(cents(d.total)) + '</span></p>' + (words ? '<p class="words">' + esc(words) + '</p>' : '') +
      '<p class="sig"><span>المستخدم: ' + esc(d.user || '') + '</span><span>المستلم: ……………………</span></p></div></body></html>';
  }
  function printExchange(d, head, back) { printHtml(exchangeHtml(d, head), back); }
  // ورقة تجربة للطابعة (شاشة الصيانة): عربي وأرقام وباركود الاسكانر يقراه
  function printTest(name, back) {
    printHtml(page('تجربة', '<section class="rc"><p class="l1">' + esc(name || 'أجزا') + '</p><p class="kind">ورقة تجربة للطابعة</p>' + barcode('1234567890') +
      '<p class="id" dir="ltr" style="display:block;text-align:center;font-size:14px"><b>1234567890</b></p><p class="id" dir="ltr"><span>Time: ' + esc(when(new Date().toISOString())) + '</span></p></section>'), back);
  }
  window.AgzaReceipt = { printTest, gapConf, saveGap, exchangeHtml, printExchange, html, print, sheetHtml, printSheet, shiftHtml, printShift, claimHtml, printClaim, statementHtml, movesHtml, printStatement, printMoves, bigConf, saveBig, collectHtml, printCollect, bonHtml, cardCode, cardsHtml, printCards, prepHtml, printPrep };
})();
