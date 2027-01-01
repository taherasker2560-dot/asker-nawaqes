/* أجزا (2026-12-09): «طباعة لواصق» و«حقيبة اللواصق» زي فارما فلاي (الشباك frmLabelPrint والجدول LabelsBag).
   - AgzaLabels.afterSave(ui, {src, supplier_id, lines: [{item_id, expiry, packs}], question}, then): بعد حفظ فاتورة المشتريات
     «ارسال الاصناف الى حقيبة اللواصق؟» (وفي تعديل المخزون «طباعة الملصقات؟») ← نعم = الأصناف تنزل الحقيبة.
     وبعدين لو الحقيبة فيها حاجة يفتح شباك «طباعة لواصق»، ولما يتقفل then().
   - AgzaLabels.open(ui, then): الشباك على طول (زرار «طباعة لواصق» في فواتير المشتريات).
   - AgzaLabels.clearAll(ui, then): «متأكد من حذف كل الملصقات الموجودة فى الحقيبة؟» (زرار «حذف كل الملصقات»).
   - AgzaLabels.forItem(ui, id, then): كارت الصنف [F7]. AgzaLabels.sendStock(ui, rows, src, then): الرصيد بتواريخه (الجرد، و«لكل كميات هذا الصنف»).
   الشباك: «اختيار تصميم اللواصق»، الأصناف بمربعاتها و«اختيار كل اللواصق»، عدد ملصقات كل سطر (صفر = يتشال)، Row و Column
   اللي الطباعة تبدأ منهم في الصفحة، «Reversed Print»، «عدد الملصقات» و«صفحات». بعد الطباعة «تفريغ حقيبة الملصقات؟» بيشيل اللي اتطبع،
   والخروج بيسأل نفس السؤال عن الحقيبة كلها. الشباك فوق الشاشة اللي مفتوحة وبياخد الكيبورد لحد ما يتقفل.
   الطباعة من iframe بمقاس صفحة التصميم بالسنتي (طابعة اللواصق بتتختار من شباك الطباعة بتاع الجهاز)، والباركود Code 128.
   الدفتر: ph.labels_data / ph.labels_bag_add / ph.labels_bag_set / ph.labels_bag_clear.
   الشيكات (2026-12-10): نفس الورقة بعناصر الشيك (12 تاريخ الاستحقاق، 13 المستفيد، 14 المبلغ رقما، 15 المبلغ كتابة، 16 رقم الشيك، 17 البيان)؛
   line = {due, party, amount, cheque_no, note}. AgzaLabels.words(1500) = «فقط ألف وخمسمائة جنيه لا غير» زي فارما فلاي. */
(function () {
  'use strict';
  let S = null;   // { ui, data, design, off: Set (الأسطر اللي مش متعلّمة), row, col, rev, at, then, shade, pops }
  const LS = 'agza.labels.design';
  // مكان بداية الطباعة و«Reversed Print» بيتفتكروا على الجهاز (فارما فلاي LastRow / LastColumn / LabelsReverse)
  const LS_AT = 'agza.labels.start';
  const startSaved = () => { try { return JSON.parse(localStorage.getItem(LS_AT)) || {}; } catch (e) { return {}; } };
  const saveStart = () => { try { localStorage.setItem(LS_AT, JSON.stringify({ row: S.row, col: S.col, rev: S.rev })); } catch (e) { /* مفيش تخزين */ } };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const rpc = (ui, name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const mmyy = (x) => (x ? x.slice(5, 7) + '-' + x.slice(2, 4) : '');
  const price = (n) => (n == null ? '' : String(Math.round(Number(n) * 100) / 100) + ' LE');
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dmy = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); };

  // ------------------------------------------------------------------ المبلغ كتابة (فارما فلاي: «فقط … جنيه لا غير»)
  const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'اربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'احدى عشر', 'اثنى عشر', 'ثلاثة عشر', 'اربعة عشر',
    'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const TENS = ['', '', 'عشرون', 'ثلاثون', 'اربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const HUNDREDS = ['', 'مائة', 'مئتان', 'ثلاثمائة', 'اربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  const SCALES = [null, ['ألف', 'ألفان', 'آلاف'], ['مليون', 'مليونان', 'ملايين'], ['مليار', 'ملياران', 'مليارات']];
  function under1000(n) {
    const h = Math.floor(n / 100), r = n % 100;
    const rest = r < 20 ? ONES[r] : (r % 10 ? ONES[r % 10] + ' و' : '') + TENS[Math.floor(r / 10)];
    return [HUNDREDS[h], rest].filter(Boolean).join(' و');
  }
  function intWords(n) {
    if (!n) return 'صفر';
    const parts = [];
    for (let g = 0; n > 0 && g < SCALES.length; g++, n = Math.floor(n / 1000)) {
      const k = n % 1000;
      if (!k) continue;
      const sc = SCALES[g];
      parts.unshift(!sc ? under1000(k) : k === 1 ? sc[0] : k === 2 ? sc[1] : k <= 10 ? ONES[k] + ' ' + sc[2] : under1000(k) + ' ' + sc[0]);
    }
    return parts.join(' و');
  }
  // العملة من «اعدادات فلاى ← خيارات اللغة» (فارما فلاي فيه ريال/هللة كمان)
  const CUR = { EGP: ['جنيه', 'قرش'], SAR: ['ريال', 'هللة'], AED: ['درهم', 'فلس'] };
  function words(amount, cur) {
    const c = CUR[cur || window.AgzaCurrency] || CUR.EGP;
    const v = Math.round(Math.abs(Number(amount) || 0) * 100), le = Math.floor(v / 100), pt = v % 100;
    if (!le && pt) return 'فقط ' + intWords(pt) + ' ' + c[1] + ' لا غير';
    return 'فقط ' + intWords(le) + ' ' + c[0] + (pt ? ' و' + intWords(pt) + ' ' + c[1] : '') + ' لا غير';
  }

  // ------------------------------------------------------------------ Code 128 (B للحروف، C للأرقام)
  const P = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132',
    '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112',
    '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331',
    '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311',
    '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112',
    '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211',
    '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
    '211214', '211232', '2331112'];
  function code128(text) {
    const s = String(text || '');
    const codes = [];
    if (/^\d{4,}$/.test(s)) {
      let i = 0;
      if (s.length % 2) { codes.push(104, s.charCodeAt(0) - 32, 99); i = 1; } else codes.push(105);
      for (; i < s.length; i += 2) codes.push(Number(s.substr(i, 2)));
    } else {
      codes.push(104);
      for (const ch of s) { const c = ch.charCodeAt(0); codes.push(c >= 32 && c < 127 ? c - 32 : 0); }
    }
    let sum = codes[0];
    for (let i = 1; i < codes.length; i++) sum += codes[i] * i;
    codes.push(sum % 103, 106);
    return codes.map((c) => P[c]).join('');
  }
  // الباركود SVG بالسنتي: العرض على قد اللاصقة (مايعديش 0.25 مم للخط الرفيع)
  function barcodeSvg(text, maxW, h) {
    const w = code128(text);
    let n = 0;
    for (const d of w) n += Number(d);
    const mod = Math.min(0.025, maxW / n);
    let x = 0, path = '';
    for (let i = 0; i < w.length; i++) {
      const d = Number(w[i]);
      if (i % 2 === 0) path += 'M' + x + ' 0h' + d + 'v1h-' + d + 'z';
      x += d;
    }
    return { width: n * mod, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' 1" preserveAspectRatio="none" shape-rendering="crispEdges" style="width:' +
      (n * mod).toFixed(3) + 'cm;height:' + h.toFixed(3) + 'cm;display:block"><path d="' + path + '" fill="#000"/></svg>' };
  }

  // ------------------------------------------------------------------ ورقة الطباعة
  // رقم باركود اللاصقة زي ملصق فارما فلاي: 1 + كود الصنف (5) + شهر الصلاحية وسنتها، فالبيع بيعرف الصنف وصلاحيته من التمريرة (gs1.js sticker بتقراه).
  // كان بيطبع باركود العلبة الدولي من غير صلاحية (2027-01-01). صنف من غير صلاحية: باركوده المتسجل زي الأول. line.no = رقم معاينة «تصميم لواصق»
  function boxNo(line) {
    const c = String(line.item_id || ''), m = /^20(\d{2})-(0[1-9]|1[0-2])/.exec(line.expiry || '');
    return line.no || (m && /^[1-9]\d{0,4}$/.test(c) ? '1' + c.padStart(5, '0') + m[2] + m[1] : String(line.barcode || c));
  }
  // أنواع فارما فلاي (LabelItems.ItemType): 0 اسم الصنف، 1 الباركود، 2 الصيدلية، 3 السعر، 4 المورد، 5 الصلاحية، 6 كود الصنف، 7..11 رسالة ثابتة (كلامها في «عينة البيانات»)
  function elementText(t, line, pharmacy, el) {
    // زيادة أجزا من عناصر فارما فلاي: 18 رقم الباركود، 19 سعر القطعة، 20 ملاحظات الصنف، 21 فئة التصنيف، 22 ضمان الصنف، 23 رقم فاتورة المشتريات
    if (t === 18) return boxNo(line);
    if (t === 19) return line.price == null ? '' : price(Number(line.price) / Math.max(1, Number(line.parts) || 1));
    if (t === 20) return String(line.notes || '').replace(/\s+/g, ' ').slice(0, 60);
    if (t === 21) return line.cat || '';
    if (t === 22) return String(line.guaranty || '').replace(/\s+/g, ' ').slice(0, 60);
    if (t === 23) { const m = String(line.src || '').match(/^فاتورة مشتريات\s+(\S+)/); return m ? m[1] : ''; }   // ملصق من كارت الصنف أو الجرد: من غير رقم
    if (t >= 12) {
      return t === 12 ? dmy(line.due) : t === 13 ? (line.party || '') : t === 14 ? '#' + money(line.amount) + '#' : t === 15 ? words(line.amount) :
        t === 16 ? String(line.cheque_no || '') : t === 17 ? (line.note || '') : '';
    }
    return t === 0 ? line.name : t === 2 ? (pharmacy || '') : t === 3 ? price(line.price) : t === 4 ? (line.vendor || '') : t === 5 ? mmyy(line.expiry) : t === 6 ? String(line.item_id) :
      t >= 7 && t <= 11 ? ((el && el.example) || '') : '';
  }
  // عرض الباركود اللي في النص: المسافة الفاضية بين العناصر اللي على جنبه في نفس الارتفاع (زي «zebra2»: الكود والتاريخ شمال، السعر والمورد يمين)
  function barcodeRoom(d, bar) {
    const W = Number(d.label_w), top = Number(bar.y) || 0, bottom = top + (Number(bar.size) || 12) * 0.0353;
    let left = 0, right = W;
    (d.elements || []).forEach((el) => {
      if (el === bar || Number(el.type) === 1 || Number(el.align) === 1) return;
      const x = Number(el.x) || 0, y = Number(el.y) || 0, h = (Number(el.size) || 6) * 0.0353 * 1.2;
      const rot = Number(el.angle) === 90;
      const y1 = rot ? 0 : y, y2 = rot ? y : y + h;        // اللي بالطول بيطلع لفوق من y
      if (y2 <= top || y1 >= bottom) return;
      if (x < W / 2) left = Math.max(left, x + (rot ? h : 0.2)); else right = Math.min(right, x);
    });
    return Math.max(0.5, Math.min(W * 0.92, 2 * Math.min(W / 2 - left, right - W / 2) - 0.1));
  }
  // tag: كل عنصر عليه data-e برقمه (المعاينة في «تصميم لواصق»)
  function labelHtml(d, line, pharmacy, tag) {
    const W = Number(d.label_w);
    return (d.elements || []).map((el, i) => {
      const h = oneElement(d, el, W, line, pharmacy);
      return tag && h ? h.replace('<div class="el"', '<div class="el" data-e="' + i + '"') : h;
    }).join('');
  }
  function oneElement(d, el, W, line, pharmacy) {
    {
      const t = Number(el.type), x = Number(el.x) || 0, y = Number(el.y) || 0, size = Number(el.size) || 6;
      const font = 'font-size:' + size + 'pt;font-weight:' + (el.bold ? 700 : 400) + ';';
      if (t === 1) {
        const b = barcodeSvg(boxNo(line), Number(el.align) === 1 ? barcodeRoom(d, el) : W - x - 0.1, size * 0.0353);
        const left = Number(el.align) === 1 ? (W - b.width) / 2 : x;
        return '<div class="el" style="left:' + left.toFixed(3) + 'cm;top:' + y + 'cm">' + b.svg + '</div>';
      }
      const txt = esc(elementText(t, line, pharmacy, el));
      if (!txt) return '';
      const ang = Number(el.angle) || 0;
      // بزاوية (90 = بالطول لفوق زي فارما فلاي): بيلف حوالين أوله
      if (ang) return '<div class="el" style="left:' + x + 'cm;top:' + y + 'cm;' + font + 'transform:rotate(' + (-ang) + 'deg);transform-origin:0 0">' + txt + '</div>';
      if (Number(el.align) === 1) return '<div class="el" style="left:0;width:' + W + 'cm;top:' + y + 'cm;' + font + 'text-align:center;overflow:hidden">' + txt + '</div>';
      // لليمين: آخر الكلام عند X
      if (Number(el.align) === 2) return '<div class="el" style="right:' + Math.max(0, W - x).toFixed(3) + 'cm;top:' + y + 'cm;' + font + 'text-align:right">' + txt + '</div>';
      return '<div class="el" style="left:' + x + 'cm;top:' + y + 'cm;' + font + '">' + txt + '</div>';
    }
  }
  // كل لاصقة في مكانها: من (Row, Column) وماشي صف صف، و«Reversed Print» بيقلب الترتيب
  function sheet(d, list, start, pharmacy) {
    const per = d.cols * d.rows;
    const pages = [];
    list.forEach((line, k) => {
      const p = start + k, pg = Math.floor(p / per), q = p % per, r = Math.floor(q / d.cols), c = q % d.cols;
      const left = Number(d.left_margin) + c * (Number(d.label_w) + Number(d.h_gap)), top = Number(d.top_margin) + r * (Number(d.label_h) + Number(d.v_gap));
      (pages[pg] = pages[pg] || []).push('<div class="lb" style="left:' + left.toFixed(3) + 'cm;top:' + top.toFixed(3) + 'cm">' + labelHtml(d, line, pharmacy) + '</div>');
    });
    for (let i = 0; i < pages.length; i++) pages[i] = pages[i] || [];
    return '<!doctype html><html dir="ltr"><head><meta charset="utf-8"><title>لواصق</title><style>@page{size:' + d.page_w + 'cm ' + d.page_h + 'cm;margin:0}' +
      '*{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:Arial,Tahoma,sans-serif;color:#000}' +
      '.pg{position:relative;width:' + d.page_w + 'cm;height:' + d.page_h + 'cm;overflow:hidden;page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto;break-after:auto}' +
      '.lb{position:absolute;width:' + d.label_w + 'cm;height:' + d.label_h + 'cm;overflow:hidden}.el{position:absolute;white-space:nowrap;line-height:1}</style></head><body>' +
      pages.map((p) => '<div class="pg">' + p.join('') + '</div>').join('') + '</body></html>';
  }
  // before(doc): قبل الطباعة على الورقة نفسها (ملصق الاستخدام بيصغّر الخط لحد ما الكلام ييجي في مكانه)
  function printSheet(html, before) {
    const old = document.querySelector('iframe.ag-labels');
    if (old) old.remove();
    const f = document.createElement('iframe');
    f.className = 'ag-labels';
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    const doc = f.contentDocument;
    doc.open(); doc.write(html); doc.close();
    // بعد الطباعة المؤشر بيرجع مكانه (السؤال اللي بعدها): من غير كده Enter بيروح لورقة الطباعة ومابيحصلش حاجة
    setTimeout(() => {
      const was = document.activeElement;
      try { if (before) before(doc); f.contentWindow.print(); } catch (e) { /* الطباعة اتقفلت */ }
      if (was && was !== document.body && was.isConnected && document.activeElement !== was) try { was.focus(); } catch (e) { /* اتقفل */ }
    }, 60);
  }

  // ------------------------------------------------------------------ ملصق «استخدام الأدوية» (من فاتورة البيع، Ctrl+L، طلبه 2026-12-14)
  // ملصق لكل صنف = صفحة من ورق الباركود بالتصميم اللي اتختار على الجهاز ده (أو الافتراضى). الصفحة اللي فيها لاصقتين (zebra2 = اتنين
  // فوق بعض، أو جنب بعض): الأولانية اسم الصيدلية واسم الصنف، والتانية الاستخدام بخط كبير. لاصقة واحدة في الصفحة: الاسمين فوق والاستخدام
  // تحتهم. الخط بيبدأ كبير ويصغر لوحده لحد ما الكلام ييجي جوه اللاصقة (fitUsage). list: [{name, text}]
  const PT = 28.3465;   // نقطة في السنتي
  function usageBoxes(d) {
    const L = Number(d.left_margin) || 0, T = Number(d.top_margin) || 0, W = Number(d.label_w), H = Number(d.label_h);
    if (d.cols * d.rows >= 2) {
      const second = d.cols >= 2 ? { x: L + W + (Number(d.h_gap) || 0), y: T } : { x: L, y: T + H + (Number(d.v_gap) || 0) };
      return [{ x: L, y: T, w: W, h: H }, { x: second.x, y: second.y, w: W, h: H }];
    }
    const top = Math.min(H * 0.42, 1.1);
    return [{ x: L, y: T, w: W, h: top }, { x: L, y: T + top, w: W, h: H - top }];
  }
  function usageSheet(d, list, pharmacy) {
    const b = usageBoxes(d), box = (r, inner) => '<div class="st" style="left:' + r.x.toFixed(3) + 'cm;top:' + r.y.toFixed(3) + 'cm;width:' + r.w.toFixed(3) + 'cm;height:' + r.h.toFixed(3) + 'cm">' + inner + '</div>';
    const head = Math.max(6, Math.min(10, b[0].h * PT / 3.2)), use = Math.max(7, Math.min(20, b[1].h * PT / 2.35));
    const pages = list.map((l) => '<div class="pg">' +
      box(b[0], (pharmacy ? '<div class="ph fit" data-max="' + head.toFixed(1) + '">' + esc(pharmacy) + '</div>' : '') +
        '<div class="nm fit" dir="ltr" data-max="' + (head * 0.85).toFixed(1) + '">' + esc(l.name) + '</div>') +
      box(b[1], '<div class="us fit" dir="rtl" data-max="' + use.toFixed(1) + '">' + esc(l.text) + '</div>') + '</div>');
    return '<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>استخدام الأدوية</title><style>@page{size:' + d.page_w + 'cm ' + d.page_h + 'cm;margin:0}' +
      '*{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:Arial,Tahoma,sans-serif;color:#000}' +
      '.pg{position:relative;width:' + d.page_w + 'cm;height:' + d.page_h + 'cm;overflow:hidden;page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto;break-after:auto}' +
      '.st{position:absolute;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0.04cm 0.12cm}' +
      '.fit{width:100%;font-weight:700;overflow:hidden}.ph,.nm{white-space:nowrap;line-height:1.15}.nm{border-top:0.03cm solid #000;margin-top:0.03cm;padding-top:0.02cm}' +
      '.us{line-height:1.15;overflow-wrap:anywhere}</style></head><body>' + pages.join('') + '</body></html>';
  }
  // الخط من data-max ونازل نص نقطة لحد ما الكلام ييجي جوه اللاصقة (بالعرض وبالطول)، ومايقلّش عن 5 نقط
  function fitUsage(doc) {
    doc.querySelectorAll('.fit').forEach((el) => {
      const st = el.closest('.st');
      let s = Number(el.getAttribute('data-max')) || 10;
      // الخانة نفسها بتنكمش على قد اللاصقة وبتخبي الزيادة: الزيادة بتتقاس فيها هي واللاصقة الاتنين
      const over = () => el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5 || st.scrollHeight > st.clientHeight + 0.5;
      el.style.fontSize = s + 'pt';
      while (s > 5 && over()) { s -= 0.5; el.style.fontSize = s + 'pt'; }
    });
  }
  // then(msg, bad)
  function usage(ui, list, then) {
    rpc(ui, 'labels_data').then((d) => {
      const ds = (d && d.designs) || [];
      let keep = null;
      try { keep = Number(localStorage.getItem(LS)) || null; } catch (e) { keep = null; }
      const des = ds.filter((x) => x.id === keep)[0] || ds.filter((x) => x.default)[0] || ds[0];
      if (!des) { if (then) then('لا توجد بيانات لتعريف اللواصق: اعمل تصميم من «ملفات ← تصميم لواصق»', true); return; }
      printSheet(usageSheet(des, list, d.pharmacy), fitUsage);
      if (then) then('اتبعت ' + list.length + (list.length === 1 ? ' ملصق استخدام' : ' ملصقات استخدام') + ' لطابعة الباركود');
    }).catch((e) => { if (then) then(e.message, true); });
  }

  // ------------------------------------------------------------------ الشبابيك
  const $l = (s) => (S && S.shade ? S.shade.querySelector(s) : null);
  function layer(inner, cls) {
    const sh = document.createElement('div');
    sh.className = 'sa-shade ag-lbl' + (cls ? ' ' + cls : '');
    sh.innerHTML = inner;
    document.body.appendChild(sh);
    return sh;
  }
  // سؤال نعم / لا فوق أي شاشة (و«لا» عليها المؤشر إلا لو yesFirst)
  function ask(text, sub, yes, no, yesFirst) {
    const sh = layer('<div class="sa-pop lb-ask" role="dialog" aria-label="تأكيد"><div class="sa-popbar"><b>تأكيد</b></div><div class="sa-in"><p class="sa-qtext">' + esc(text) + '</p>' +
      (sub ? '<p class="ag-muted">' + esc(sub) + '</p>' : '') + '<div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div></div></div>', 'lb-q');
    const y = sh.querySelector('[data-yes]'), n = sh.querySelector('[data-no]');
    const p = { sh };
    const done = (f) => { const i = pops.indexOf(p); if (i >= 0) pops.splice(i, 1); sh.remove(); if (f) f(); };
    y.onclick = () => done(yes);
    n.onclick = () => done(no);
    p.key = (e) => {
      if (e.key === 'Escape') { n.click(); return true; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return true;
    };
    pops.push(p);
    (yesFirst ? y : n).focus();
  }
  const pops = [];   // الأسئلة اللي فوق (آخر واحد بياخد الكيبورد)
  const drop = (p) => { const i = pops.indexOf(p); if (i >= 0) pops.splice(i, 1); p.sh.remove(); };
  // سؤال برقم: «كم عدد الملصقات المراد طباعتها؟»
  function askNumber(text, def, ok, cancel) {
    const sh = layer('<div class="sa-pop lb-ask" role="dialog" aria-label="' + esc(text) + '"><div class="sa-popbar"><b>طباعة لواصق</b></div><div class="sa-in"><p class="sa-qtext">' + esc(text) + '</p>' +
      '<input class="lb-num" type="text" inputmode="numeric" dir="ltr" maxlength="40" value="' + esc(def) + '" aria-label="' + esc(text) + '"><p class="sa-msg ag-err lb-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-yes>موافق</button><button type="button" class="it-btn it-soft" data-no>الغاء</button></div></div></div>', 'lb-q');
    const box = sh.querySelector('.lb-num'), p = { sh };
    const go = () => {
      const v = Number(ascii(box.value).trim());
      if (!(v >= 1 && v <= 9999 && v === Math.floor(v))) { sh.querySelector('.lb-err').textContent = 'اكتب عدد من 1 لـ 9999'; box.select(); return; }
      drop(p); ok(v);
    };
    sh.querySelector('[data-yes]').onclick = go;
    sh.querySelector('[data-no]').onclick = () => { drop(p); if (cancel) cancel(); };
    p.key = (e) => { if (e.key === 'Escape') { drop(p); if (cancel) cancel(); return true; } if (e.key === 'Enter') { go(); return true; } return false; };
    pops.push(p);
    box.focus(); box.select();
  }
  // عدد كبير (باركود اتمسح في خانة العدد، أو رقم زيادة): سؤال قبل ما الورق يخلص على الطابعة
  const many = (n, go) => { if (n > 300) ask('هتطبع ' + n + ' لاصقة، متأكد؟', '', go, null, true); else go(); };
  // قايمة اختيار بالأسهم وEnter والدوسة (زي «اختيار تاريخ الصلاحية»)
  function pickList(title, rows, pick, cancel) {
    const sh = layer('<div class="sa-pop lb-ask" role="dialog" aria-label="' + esc(title) + '"><div class="sa-popbar"><b>' + esc(title) + '</b></div><div class="sa-in"><ul class="lb-designs lb-pick">' +
      rows.map((r, i) => '<li tabindex="-1" data-r="' + i + '">' + r + '</li>').join('') + '</ul></div></div>', 'lb-q');
    const lis = sh.querySelectorAll('li'), p = { sh };
    let at = 0;
    const mark = () => { lis.forEach((li, i) => li.classList.toggle('on', i === at)); lis[at].focus(); };
    const take = (i) => { drop(p); pick(i); };
    sh.addEventListener('click', (e) => { const li = e.target.closest('li[data-r]'); if (li) take(Number(li.getAttribute('data-r'))); });
    p.key = (e) => {
      if (e.key === 'Escape') { drop(p); if (cancel) cancel(); return true; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); mark(); return true; }
      if (e.key === 'Enter') { take(at); return true; }
      return true;
    };
    pops.push(p);
    mark();
  }

  // ------------------------------------------------------------------ شباك «طباعة لواصق»
  const lines = () => (S.data.bag || []);
  const chosen = () => lines().filter((l) => !S.off.has(l.id));
  const total = () => chosen().reduce((s, l) => s + Number(l.packs || 0), 0);
  const perPage = () => (S.design ? S.design.cols * S.design.rows : 1);
  const start = () => (S.row - 1) * S.design.cols + (S.col - 1);
  function say(t, bad) { const m = $l('#lbMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (bad ? ' ag-err' : t ? ' ag-ok' : ''); } }
  function counts() {
    const n = total();
    $l('#lbCount').textContent = String(n);
    $l('#lbPages').textContent = String(n && S.design ? Math.ceil((start() + n) / perPage()) : 0);
    const all = $l('#lbAll');
    all.checked = lines().length > 0 && S.off.size === 0;
    all.indeterminate = S.off.size > 0 && S.off.size < lines().length;
  }
  function drawDesigns() {
    const ds = S.data.designs || [];
    $l('.lb-designs').innerHTML = ds.length ? ds.map((d) => '<li tabindex="-1" data-d="' + d.id + '"' + (S.design && d.id === S.design.id ? ' class="on" aria-selected="true"' : '') + '>' +
      esc(d.name) + (d.default ? ' <small>(الافتراضى)</small>' : '') + '<small><bdi dir="ltr">' + d.label_w + ' × ' + d.label_h + ' cm</bdi>' + (d.cols * d.rows > 1 ? ' · ' + d.cols * d.rows + ' في الصفحة' : '') + '</small></li>').join('')
      : '<li class="ag-muted">لا توجد بيانات لتعريف اللواصق</li>';
    if (S.design) { $l('#lbRow').max = S.design.rows; $l('#lbCol').max = S.design.cols; }
  }
  function drawRows() {
    const tb = $l('.lb-grid tbody');
    tb.innerHTML = lines().length ? lines().map((l, i) => '<tr data-i="' + i + '"' + (i === S.at ? ' class="on"' : '') + '><td class="lb-ck"><input type="checkbox" aria-label="اختيار"' + (S.off.has(l.id) ? '' : ' checked') + '></td>' +
      '<td dir="ltr">' + esc(l.item_id) + '</td><td dir="auto">' + esc(l.name) + '</td><td dir="ltr">' + esc(l.expiry ? l.expiry.slice(5, 7) + '/' + l.expiry.slice(0, 4) : '') + '</td>' +
      '<td dir="ltr">' + (l.price == null ? '' : Number(l.price).toFixed(2)) + '</td><td dir="auto">' + esc(l.vendor || '') + '</td>' +
      '<td class="lb-n"><input class="lb-in" type="text" inputmode="numeric" dir="ltr" maxlength="40" value="' + esc(l.packs) + '" aria-label="عدد الملصقات"></td></tr>').join('')
      : '<tr><td colspan="7" class="ag-muted">الحقيبة فاضية</td></tr>';
    counts();
  }
  function pickDesign(id) {
    const d = (S.data.designs || []).filter((x) => x.id === id)[0];
    if (!d) return;
    S.design = d;
    try { localStorage.setItem(LS, String(id)); } catch (e) { /* مفيش تخزين */ }
    S.row = Math.min(S.row, d.rows); S.col = Math.min(S.col, d.cols);
    $l('#lbRow').value = S.row; $l('#lbCol').value = S.col;
    drawDesigns(); counts();
  }
  function load(then) {
    rpc(S.ui, 'labels_data').then((d) => {
      if (!S) return;
      S.data = d || { designs: [], bag: [] };
      const ds = S.data.designs || [];
      let keep = null;
      try { keep = Number(localStorage.getItem(LS)) || null; } catch (e) { keep = null; }
      S.design = ds.filter((x) => x.id === (S.design ? S.design.id : keep))[0] || ds.filter((x) => x.default)[0] || ds[0] || null;
      const ids = new Set(lines().map((l) => l.id));
      S.off.forEach((id) => { if (!ids.has(id)) S.off.delete(id); });
      S.at = Math.min(Math.max(S.at, 0), Math.max(lines().length - 1, 0));
      drawDesigns(); drawRows();
      if (then) then();
    }).catch((e) => { if (S && e.message !== '401') say(e.message, true); });
  }
  function close(after) {
    if (!S) return;
    const then = S.then;
    S.shade.remove();
    S = null;
    if (after) after();
    if (then) then();
  }
  function exit() {
    if (!lines().length) { close(); return; }
    ask('تفريغ حقيبة الملصقات؟', '', () => rpc(S.ui, 'labels_bag_clear', { p_ids: null }).then(() => close()).catch((e) => say(e.message, true)), () => close());
  }
  function emptyAll() {
    if (!lines().length) { say('الحقيبة فاضية', true); return; }
    ask('متأكد من حذف كل الملصقات الموجودة فى الحقيبة؟', '', () => rpc(S.ui, 'labels_bag_clear', { p_ids: null }).then(() => { S.off.clear(); load(); say('الحقيبة اتفضّت'); }).catch((e) => say(e.message, true)));
  }
  function readStart() {
    const d = S.design;
    const r = Number(ascii($l('#lbRow').value)), c = Number(ascii($l('#lbCol').value));
    if (!(r >= 1 && r <= d.rows && r === Math.floor(r))) { say('يجب ادخال قيمة رقمية للصف على ملصقات الباركود من 1 الى ' + d.rows, true); $l('#lbRow').select(); return false; }
    if (!(c >= 1 && c <= d.cols && c === Math.floor(c))) { say('يجب ادخال قيمة رقمية للعمود على ملصقات الباركود من 1 الى ' + d.cols, true); $l('#lbCol').select(); return false; }
    S.row = r; S.col = c;
    saveStart();
    return true;
  }
  function print() {
    if (!S.design) { say('لا توجد بيانات لتعريف اللواصق', true); return; }
    if (!readStart()) return;
    const sel = chosen();
    if (!total()) { say('اختار الأصناف اللي هتتطبع لواصقها', true); return; }
    many(total(), () => { if (S && S.design) printBag(sel); });
  }
  function printBag(sel) {
    let list = [];
    sel.forEach((l) => { for (let i = 0; i < Number(l.packs); i++) list.push(l); });
    if (S.rev) list = list.reverse();
    printSheet(sheet(S.design, list, start(), S.data.pharmacy));
    say('اتبعت ' + list.length + ' لاصقة للطابعة');
    const ids = sel.map((l) => l.id);
    ask('تفريغ حقيبة الملصقات؟', 'سيتم ازالة الملصقات المطبوعة من الحقيبة', () => rpc(S.ui, 'labels_bag_clear', { p_ids: ids }).then((r) => {
      if (!S) return;
      if (r && Number(r.in_bag) === 0) { close(); return; }
      S.off.clear(); load();
    }).catch((e) => say(e.message, true)), null, true);
  }
  function setCount(input) {
    const tr = input.closest('tr[data-i]');
    const l = tr && lines()[Number(tr.getAttribute('data-i'))];
    if (!l) return;
    const n = Number(ascii(input.value).trim());
    if (!(n >= 0 && n <= 9999 && n === Math.floor(n))) { say('عدد الملصقات من 0 لـ 9999', true); input.value = l.packs; input.select(); return; }
    if (n === Number(l.packs)) return;
    rpc(S.ui, 'labels_bag_set', { p_id: l.id, p_packs: n }).then(() => {
      if (!S) return;
      if (n === 0) { load(); say('السطر اتشال من الحقيبة'); return; }
      l.packs = n; counts();
    }).catch((e) => { if (S) { say(e.message, true); input.value = l.packs; } });
  }
  function mark(i) {
    const n = lines().length;
    if (!n) return;
    S.at = Math.max(0, Math.min(n - 1, i));
    $l('.lb-grid tbody').querySelectorAll('tr[data-i]').forEach((tr, k) => tr.classList.toggle('on', k === S.at));
    const tr = $l('.lb-grid tr[data-i="' + S.at + '"]');
    if (tr) { tr.scrollIntoView({ block: 'nearest' }); const box = tr.querySelector('.lb-in'); box.focus(); box.select(); }
  }
  function open(ui, then) {
    if (S) { S.then = then || S.then; load(); return; }
    const was = startSaved();
    S = { ui, data: { designs: [], bag: [] }, design: null, off: new Set(), row: Number(was.row) || 1, col: Number(was.col) || 1, rev: !!was.rev, at: 0, then: then || null, shade: null };
    S.shade = layer('<div class="sa-pop lb-pop" role="dialog" aria-label="طباعة لواصق"><div class="sa-popbar"><b>طباعة لواصق</b><button type="button" class="sa-x1" data-x aria-label="خروج">×</button></div><div class="sa-in">' +
      '<div class="lb-body"><div class="lb-side"><p class="lb-h">اختيار تصميم اللواصق</p><ul class="lb-designs" role="listbox" aria-label="اختيار تصميم اللواصق"></ul></div>' +
      '<div class="lb-main"><label class="lb-allbox"><input type="checkbox" id="lbAll"> اختيار كل اللواصق</label>' +
      '<div class="sa-grid lb-grid"><table><thead><tr><th class="lb-ck"></th><th>كود</th><th>اسم الصنف</th><th>الصلاحية</th><th>السعر</th><th>المورد</th><th>عدد الملصقات</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="lb-opts"><label>Row <input id="lbRow" type="number" min="1" value="1" dir="ltr"></label><label>Column <input id="lbCol" type="number" min="1" value="1" dir="ltr"></label>' +
      '<label class="lb-rev"><input type="checkbox" id="lbRev"> Reversed Print</label>' +
      '<span>عدد الملصقات <b id="lbCount" dir="ltr">0</b></span><span>صفحات <b id="lbPages" dir="ltr">0</b></span></div></div></div>' +
      '<p id="lbMsg" class="sa-msg" role="status"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-act="print">طباعة</button><button type="button" class="it-btn it-soft" data-act="empty">تفريغ الحقيبة</button>' +
      '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div></div>');
    const sh = S.shade;
    $l('#lbRev').checked = S.rev;
    $l('#lbRow').value = S.row; $l('#lbCol').value = S.col;
    sh.addEventListener('click', (e) => {
      if (pops.length) return;
      if (e.target.closest('[data-x]')) { exit(); return; }
      const b = e.target.closest('[data-act]');
      if (b) { const a = b.getAttribute('data-act'); if (a === 'print') print(); else if (a === 'empty') emptyAll(); else exit(); return; }
      const li = e.target.closest('li[data-d]');
      if (li) { pickDesign(Number(li.getAttribute('data-d'))); return; }
      const tr = e.target.closest('tr[data-i]');
      if (tr) S.at = Number(tr.getAttribute('data-i'));
    });
    sh.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'lbAll') { if (t.checked) S.off.clear(); else lines().forEach((l) => S.off.add(l.id)); drawRows(); return; }
      if (t.id === 'lbRev') { S.rev = t.checked; saveStart(); return; }
      if (t.id === 'lbRow' || t.id === 'lbCol') { if (readStart()) { say(''); counts(); } return; }
      if (t.classList.contains('lb-in')) { setCount(t); return; }
      if (t.type === 'checkbox') {
        const tr = t.closest('tr[data-i]'), l = tr && lines()[Number(tr.getAttribute('data-i'))];
        if (l) { if (t.checked) S.off.delete(l.id); else S.off.add(l.id); counts(); }
      }
    });
    sh.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[type=text], input[type=number]')) e.target.select(); });
    load(() => { if (S && lines().length) mark(0); else if (S) sh.querySelector('[data-act="exit"]').focus(); });
  }

  // الكيبورد قبل الشاشة اللي تحت (على window، أول مرحلة): الأسئلة ثم الشباك
  window.addEventListener('keydown', (e) => {
    if (!S && !pops.length) return;
    const top = pops[pops.length - 1];
    if (top) { if (top.key(e)) { e.preventDefault(); } e.stopImmediatePropagation(); return; }
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const t = e.target;
    if (e.key === 'Escape') { stop(); exit(); return; }
    if (e.ctrlKey && e.code === 'KeyP') { stop(); print(); return; }
    if (t && t.classList && t.classList.contains('lb-in')) {
      if (e.key === 'Enter' || e.key === 'ArrowDown') { stop(); setCount(t); mark(S.at + 1); return; }
      if (e.key === 'ArrowUp') { stop(); setCount(t); mark(S.at - 1); return; }
      if (e.code === 'Space') { stop(); const ck = t.closest('tr').querySelector('input[type=checkbox]'); ck.checked = !ck.checked; ck.dispatchEvent(new Event('change', { bubbles: true })); return; }
    }
    if (/^F\d+$/.test(e.key) || (e.ctrlKey && !/^Key[ACVXZ]$/.test(e.code))) e.preventDefault();
    e.stopImmediatePropagation();   // الكتابة في خانات الشباك شغالة، والشاشة اللي تحت ماتاخدش المفاتيح
  }, true);

  // ------------------------------------------------------------------ من الشاشات
  function afterSave(ui, o, then) {
    const ls = ((o && o.lines) || []).filter((l) => l && l.item_id && Number(l.packs) >= 1);
    const next = () => rpc(ui, 'labels_data').then((d) => { if ((d && d.bag || []).length) open(ui, then); else if (then) then(); }).catch(() => { if (then) then(); });
    if (!ls.length) { if (then) then(); return; }
    ask((o && o.question) || 'ارسال الاصناف الى حقيبة اللواصق؟', '', () => {
      rpc(ui, 'labels_bag_add', { p: { src: o.src || null, supplier_id: o.supplier_id || null, lines: ls } }).then(() => open(ui, then)).catch(() => next());
    }, next, true);
  }
  // من غير الحقيبة: اللواصق تتطبع على طول بالتصميم اللي اتختار آخر مرة (أو الافتراضى)، من أول الصفحة
  function printNow(ui, line, n, then) {
    rpc(ui, 'labels_data').then((d) => {
      const ds = (d && d.designs) || [];
      let keep = null;
      try { keep = Number(localStorage.getItem(LS)) || null; } catch (e) { keep = null; }
      const des = ds.filter((x) => x.id === keep)[0] || ds.filter((x) => x.default)[0] || ds[0];
      if (!des) { if (then) then('لا توجد بيانات لتعريف اللواصق', true); return; }
      printSheet(sheet(des, Array.from({ length: n }, () => line), 0, d.pharmacy));
      if (then) then('اتبعت ' + n + ' لاصقة للطابعة', false);
    }).catch((e) => { if (then) then(e.message, true); });
  }
  // كارت الصنف [F7] «طباعة لواصق»: العدد ← الصلاحية (لو عليه أكتر من تاريخ) ← «هل تريد ارسال لواصق هذا الصنف الى حقيبة اللواصق؟»
  //   نعم = الحقيبة وشباك «طباعة لواصق»، لا = تتطبع على طول
  function forItem(ui, id, then) {
    const fin = (m, bad) => { if (then) then(m, bad); };
    rpc(ui, 'labels_item', { p_item: id }).then((it) => {
      if (!it) { fin('الصنف مش موجود', true); return; }
      askNumber('كم عدد الملصقات المراد طباعتها؟', 1, (n) => {
        const bs = it.batches || [];
        const go = (x) => ask('هل تريد ارسال لواصق هذا الصنف الى حقيبة اللواصق؟', '', () => {
          rpc(ui, 'labels_bag_add', { p: { src: 'كارت الصنف', lines: [{ item_id: it.item_id, expiry: x, packs: n }] } }).then(() => open(ui, () => fin())).catch((e) => fin(e.message, true));
        }, () => { if (n > 300) ask('هتطبع ' + n + ' لاصقة، متأكد؟', '', () => printNow(ui, Object.assign({}, it, { expiry: x }), n, fin), () => fin(), true); else printNow(ui, Object.assign({}, it, { expiry: x }), n, fin); }, true);
        if (bs.length > 1) {
          pickList('اختيار تاريخ الصلاحية', bs.map((b) => '<bdi dir="ltr">' + (b.expiry ? b.expiry.slice(5, 7) + '/' + b.expiry.slice(0, 4) : '—') + '</bdi><small>' + b.packs + ' علبة</small>'), (i) => go(bs[i].expiry), () => fin());
        } else go(bs.length ? bs[0].expiry : null);
      }, () => fin());
    }).catch((e) => fin(e.message, true));
  }
  // الرصيد بتواريخه المسجلة يروح الحقيبة (جرد المخزون، و«طباعة لواصق لكل كميات هذا الصنف») ← شباك «طباعة لواصق»
  //   rows: [{item_id, location_id}]. then(added): صفر = مفيش رصيد
  function sendStock(ui, rows, src, then) {
    rpc(ui, 'labels_bag_add_stock', { p: { src, rows } }).then((r) => {
      const n = Number(r && r.added) || 0;
      if (n) open(ui, () => { if (then) then(n); }); else if (then) then(0);
    }).catch((e) => { if (then) then(-1, e.message); });
  }
  function clearAll(ui, then) {
    ask('متأكد من حذف كل الملصقات الموجودة فى الحقيبة؟', '', () => rpc(ui, 'labels_bag_clear', { p_ids: null }).then((r) => { if (then) then(r); }).catch(() => { if (then) then(null); }), () => { if (then) then(null); });
  }
  window.AgzaLabels = { afterSave, open, clearAll, forItem, sendStock, ask, code128, sheet, labelHtml, words, usage, print: printSheet, boxNo };
})();
