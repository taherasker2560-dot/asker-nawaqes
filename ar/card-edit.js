/* «✏️ تعديل الكارت» (owner 2027-01-01: «انا عاوزة يتعلم تعديل اسماء العملا و الموردين و تعديل كروتهم و تعديل اسماء لاصناف و كل اللى ممكن يتعدل فى الاصناف», and «اه» to the
   drawing). A customer's, a supplier's or an item's card as PharmaFly has it (ar_card_get, migration 202701012300): he changes what he wants and presses once. Only what he changed is sent
   (ar_card_request, old → new), and the robot types it on PharmaFly's own screen (Hub\purchase_entry\CARD_EDIT.ps1). The same page opens from the customer's page, the supplier's page and
   «تعديل الصنف»; the card of «اسأل السيستم» (ar/ask-ops.js) uses the words and the checks below. The credit limit goes its own way (the climit order of ar/ops.js). Owner only. */
(function (root) {
  'use strict';
  // ---------- pure (tests/card-edit.cjs) ----------
  // every field: its words, and what it holds (the same kinds as ar_card_value on the server)
  const FIELDS = {
    cust: { name: ['الاسم', 'text', 120], limit: ['حد الآجل', 'num', 2], max: ['أقصى حد لكل بيعة', 'num', 2], disc: ['نسبة الخصم', 'pct'], fixed: ['قيمة ثابتة على كل بيعة', 'num', 2], before: ['نسبة التحمل قبل الخصم', 'pct'], after: ['نسبة التحمل بعد الخصم', 'pct'],
      address: ['العنوان', 'text', 200], tel: ['التليفونات', 'tel'], terms: ['شروط التعاقد', 'text', 300], sub: ['أعضاء تابعون', 'tick'], varp: ['نسبة التحمل متغيرة', 'tick'] },
    vendor: { name: ['الاسم', 'text', 120], short: ['الرمز', 'short'], cheque: ['الاسم على الشيكات', 'text', 120], street: ['الشارع', 'text', 120], area: ['المنطقة', 'text', 25], bld: ['رقم المبنى', 'text', 6], floor: ['الدور', 'text', 12], flat: ['رقم الشقة', 'text', 12], tel: ['التليفونات', 'tel'] },
    item: { name: ['الاسم', 'text', 60], price: ['سعر البيع', 'num', 2], units: ['الوحدات بالعبوة', 'num', 0], cat: ['فئة التصنيف', 'pick'], ven: ['المورد / المصنع', 'pick'], min: ['حد الطلب', 'num', 0], max: ['أقصى مخزون', 'num', 0], size: ['حجم الطلب', 'num', 0],
      exp: ['له صلاحية', 'tick'], lab: ['طباعة ملصقات', 'tick'], vat: ['ضريبة', 'tick'], varp: ['سعر متغيّر', 'tick'], ban: ['حظر البيع', 'tick'], arch: ['أرشيفي', 'tick'], refs: ['الباركود الدولي', 'refs'], descr: ['الاسم التفصيلي', 'text', 200], cost: ['التكلفة', 'num', 3], disc: ['نسبة الخصم', 'pct'],
      extra: ['الخصم الإضافي', 'pct'], months: ['تنبيه الصلاحية بالشهور', 'num', 0], weight: ['وزن القطعة', 'num', 2], serv: ['سلعة خدمية', 'tick'], ser: ['له رقم متسلسل', 'tick'], guar: ['له ضمان', 'tick'], memo: ['الملاحظات', 'text', 300], gen: ['المواد الفعالة', 'gen'],
      made: ['بيتصنّع من مكونات وله رصيد', 'tick'], kit: ['عرض: مكوناته بتتخصم مع كل بيعة', 'tick'], comp: ['المكونات', 'comp'] },
  };
  const ERR = {
    card: 'الكارت ده مش موجود في فارمافلاي.', same: 'مفيش تغيير.', value: '«{0}»: القيمة دي مش مظبوطة.', changed: '«{0}» اتغيّر من ساعة ما الكارت اتفتح، وبقى زي المكتوب دلوقتي. راجعه وجرّب تاني.', taken: '«{0}» ده متسجّل على كارت تاني.', off: 'الكارت ده مقفول في فارمافلاي.',
    units_stock: 'الصنف ده له رصيد: الوحدات بتتغيّر لما الرصيد يبقى صفر.', price_way: 'اختار تعمل إيه في السعر.', copy_alone: 'الكارت الجديد بيتعمل بالسعر بس. اكتب باقي التغييرات لوحدها.', copy_old: 'الكارت ده هو القديم أصلًا، والسعر الجديد على الكارت الجديد.', copy_waits: 'فيه طلب كارت جديد للصنف ده وقف. دوس «جرّب تاني» عليه أو «الغيه» الأول، وبعدين غيّر السعر.', cost_over: 'تكلفة الصنف كده أعلى من سعر البيع. راجع السعر والتكلفة.', running: 'الروبوت بيكتب الكارت ده دلوقتي. استنى دقيقة.', by_cost: 'الصنف ده متسجّل بالتكلفة: اكتب التكلفة.',
    by_disc: 'الصنف ده تكلفته بتتحسب من الخصم: اكتب نسبة الخصم.', short_used: 'الرمز ده الروبوت بيعرف بيه المورد في إدخال الفواتير، فبيفضل زي ما هو.', comp_exp: 'المكوّن لازم يكون صنف من غير صلاحية: فارمافلاي بيرفضه.', comp_mark: 'المكونات محتاجة علامة واحدة من الاتنين، والعلامة محتاجة مكونات.',
    kit_stock: 'الصنف ده له رصيد، والعرض مالوش رصيد. لازم رصيده يبقى صفر الأول.', limit: 'اكتب الحد بالأرقام، صفر أو أكتر.', limit_running: 'الروبوت بيكتب له حد دلوقتي. استنى دقيقة.', limit_changed: 'حده اتغيّر من ساعة ما الكارت اتفتح. راجعه وجرّب تاني.', limit_same: 'ده نفس الحد اللي في كارته دلوقتي.', args: 'ما اتبعتتش. جرّب تاني.',
  };
  const TITLE = { cust: '✏️ تعديل كارت عميل', vendor: '✏️ تعديل كارت مورد', item: '✏️ تعديل كارت صنف' };
  const WAY = { card: 'غيّر سعر الكارت ده', copy: 'كارت جديد بالسعر الجديد، والقديم يفضل بسعره ويتكتب عليه «قديم»' };
  const tpl = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (_, i) => (a[+i] == null ? '' : a[+i]));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const latin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const fieldOf = (who, f) => (FIELDS[who] || {})[f] || null;
  const label = (who, f) => (fieldOf(who, f) || [f])[0];
  // a number as it is kept: no useless zeros, '' for zero; null = not a number of this kind
  function numOf(v, dec, top) {
    const t = latin(v).replace(/[,\s٬٪%]/g, '').replace(/٫/g, '.');
    if (t === '') return '';
    if (!/^\d{0,8}(\.\d*)?$/.test(t) || t === '.') return null;
    const n = Number(t), r = Number(n.toFixed(dec));
    if (r !== n || (top != null && n > top)) return null;
    return n ? String(n) : '';
  }
  // what he typed → the value as the card keeps it ('' = empty); null = the field cannot hold it
  function norm(who, f, v) {
    const d = fieldOf(who, f);
    if (!d) return null;
    const k = d[1];
    if (k === 'num') { const n = numOf(v, d[2]); return who === 'item' && f === 'units' && n !== null && !(Number(n) >= 1 && Number(n) <= 1000) ? null : n; }
    if (k === 'pct') return numOf(v, 4, 100);
    if (k === 'tick') return v === true || v === 1 || v === '1' ? '1' : !v || v === '0' ? '' : null;
    if (k === 'pick') { const t = latin(v).trim(); return t === '' || t === '0' ? '' : /^[1-9]\d{0,8}$/.test(t) ? t : null; }
    if (['tel', 'refs', 'gen', 'comp'].includes(k)) {
      const l = [...new Set((Array.isArray(v) ? v : String(v ?? '').split(k === 'tel' || k === 'refs' ? /[\n,،]+/ : '\n')).map((x) => latin(x).replace(/\s+/g, ' ').trim()).filter(Boolean).map((x) => {
        if (k === 'tel') return x.replace(/[\s()+.-]/g, '').replace(/^(00)?20(?=1\d{9}$)/, '0');
        if (k === 'refs') return x.replace(/\s/g, '').toUpperCase();
        if (k === 'gen') { const [i, c] = x.split(' '), n = numOf(c, 3); return x.split(' ').length > 2 || n === null ? '!' : (i + ' ' + n).trim(); }
        return x;
      }))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const ok = { tel: /^\d{3,13}$/, refs: /^[0-9A-Z-]{4,20}$/, gen: /^[1-9]\d{0,5}( \d{1,6}(\.\d{1,3})?)?$/, comp: /^[1-9]\d{0,8} (?!0+ 0+$)\d{1,4} \d{1,4}$/ }[k];
      if (!l.every((x) => ok.test(x)) || l.length > (k === 'tel' || k === 'refs' ? 20 : 9)) return null;
      return (k === 'gen' || k === 'comp') && new Set(l.map((x) => x.split(' ')[0])).size < l.length ? null : l.join('\n');
    }
    let t = String(v ?? '').replace(/\s+/g, ' ').trim();
    if (k === 'short') { t = t.toUpperCase(); return /^[A-Z0-9]{1,5}$/.test(t) ? t : null; }
    // only what PharmaFly's two keyboards give
    t = latin(t);
    if (t.length > d[2] || /[^A-Za-z0-9ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي .,/\\*()+&%_!:'"=#-]/.test(t)) return null;
    if (who === 'item' && f === 'name') t = t.toUpperCase();
    return f === 'name' && t.length < 3 ? null : t;
  }
  const same = (who, f, a, b) => { const x = norm(who, f, a), y = norm(who, f, b); return String(a ?? '') === String(b ?? '') || (x !== null && x === y); };
  // what he typed against the card: what changed (old → new), and what cannot be kept
  function diff(who, now, typed) {
    const set = {}, bad = [];
    for (const f of Object.keys(typed)) {
      if (!fieldOf(who, f)) continue;
      const n = norm(who, f, typed[f]), was = String((now || {})[f] ?? '');
      if (same(who, f, was, typed[f])) continue;
      if (n === null || (f === 'name' && !n) || (who === 'item' && ['price', 'cost'].includes(f) && !n)) bad.push(f); else set[f] = [was, n];
    }
    return { set, bad };
  }
  // a discount he said for an item whose cost is typed is a cost, and the other way round
  function costWay(now, want) {
    const w = { ...want }, price = Number(norm('item', 'price', w.price ?? now.price)) || 0;
    if (now.cost && w.disc != null && w.cost == null && price) { const d = norm('item', 'disc', w.disc); if (d !== null) { w.cost = String(Math.round(price * (100 - Number(d || 0)) * 10) / 1000); delete w.disc; } }
    if (!now.cost && w.cost != null && w.disc == null && price && !now.extra) { const c = norm('item', 'cost', w.cost); if (c && Number(c) <= price) { w.disc = String(Math.round((1 - Number(c) / price) * 1e6) / 1e4); delete w.cost; } }
    return w;
  }
  // a value in words. names = {cat:{id:name}, ven, gen, item}
  function show(who, f, v, names) {
    const d = fieldOf(who, f), k = d ? d[1] : 'text', n = names || {}, t = String(v ?? '');
    if (k === 'tick') return t ? 'أيوه' : 'لأ';
    if (!t) return k === 'num' || k === 'pct' ? '0' : 'فاضي';
    if (k === 'num') return Number(t).toLocaleString('en-US', { maximumFractionDigits: 4 });
    if (k === 'pct') return t + '%';
    if (k === 'pick') return ((f === 'cat' ? n.cat : n.ven) || {})[t] || '#' + t;
    if (k === 'gen') return t.split('\n').map((x) => { const [i, c] = x.split(' '); return ((n.gen || {})[i] || '#' + i) + (c ? ' ' + c : ''); }).join(' + ');
    if (k === 'comp') return t.split('\n').map((x) => { const [i, p, u] = x.split(' '); return ((n.item || {})[i] || '#' + i) + ` × ${p}` + (Number(u) ? ` + ${u}` : ''); }).join(' + ');
    return t.replace(/\n/g, ' · ');
  }
  // the server's answer, or what the page found itself → what he reads
  const errText = (who, r) => tpl(ERR[(r || {}).error] || ERR.args, label(who, (r || {}).field));
  // where the robot is with it
  const STATE = { pending: 'مستني الروبوت', running: 'الروبوت بيكتبه دلوقتي…', failed: 'الروبوت وقف', done: 'اتكتب في فارمافلاي ✓' };
  // a list he is changing while the card itself got another line (the robot wrote one): what he put in and what he took off, on the list as it is now. In gen and comp a name has one line: his
  function rebase(f, before, typed, now) {
    const l = (v) => String(v ?? '').split('\n').filter(Boolean), key = (x) => (f === 'gen' || f === 'comp' ? x.split(' ')[0] : x), b = l(before), t = l(typed);
    const add = t.filter((x) => !b.includes(x)), off = new Set([...b.filter((x) => !t.includes(x)), ...add].map(key));
    return [...l(now).filter((x) => !off.has(key(x))), ...add].join('\n');
  }
  // the card as he sees it: what PharmaFly has, with what waits for the robot on it (w). He changes that, so a slip that still waits is corrected, not added to
  const withWaits = (r) => Object.fromEntries(Object.entries({ ...(r || {}).f, ...(r || {}).w }).filter(([, v]) => String(v ?? '') !== ''));
  const inOrder = (who, set) => { const l = Object.keys(FIELDS[who] || {}); return Object.entries(set || {}).sort((a, b) => l.indexOf(a[0]) - l.indexOf(b[0])); };   // as on the card
  const api = { inOrder, FIELDS, ERR, TITLE, WAY, STATE, label, norm, same, diff, costWay, show, errText, numOf, rebase, withWaits };
  root.AskerCardEditLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const db = () => root.AskerApp && root.AskerApp.client;
  const ownerHere = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());   // the server checks it too
  const tr = (s) => (root.AskerI18n && root.AskerI18n.lang && root.AskerI18n.lang() === 'en' ? root.AskerI18n.translate(s) : s);
  const uuid = () => root.crypto.randomUUID();
  const errOf = (e) => String((e && e.message) || e || '');
  async function rows(p) { const r = await p; if (r.error) throw r.error; return r.data || []; }
  async function rpc(name, a) { const r = await db().rpc(name, a); if (r.error) throw r.error; return r.data || {}; }
  const namesOf = async (who, ids) => Object.fromEntries((ids.length ? await rows(db().from('ar_card_fields').select('id,f').eq('who', who).in('id', ids)) : []).map((r) => [String(r.id), r.f.name || '#' + r.id]));
  // the names a card's values need, to be read
  async function names(list) {
    const ids = (f) => [...new Set(list.flatMap((v) => String((v || {})[f] || '').split('\n')).map((x) => x.split(' ')[0]).filter(Boolean))].map(Number);
    const [cat, ven, gen, item] = await Promise.all([namesOf('cat', ids('cat')), namesOf('vendor', ids('ven')), namesOf('gen', ids('gen')), namesOf('item', ids('comp'))]);
    return { cat, ven, gen, item };
  }
  Object.assign(api, { names });

  let S = null, pushed = 0, timer = null;
  const LAY = {
    cust: { top: ['name', ['limit', 'max'], ['disc', 'fixed']], fold: [['before', 'after'], 'address', 'tel', 'terms', ['sub', 'varp']] },
    vendor: { top: ['name', ['short', 'cheque']], fold: [['street', 'area'], ['bld', 'floor', 'flat'], 'tel'] },
    item: { top: ['name', ['price', 'units'], '?price', ['cat', 'ven'], ['min', 'max', 'size'], ['exp', 'lab'], ['vat', 'varp'], ['ban', 'arch']], fold: ['refs', 'descr', ['cost', 'disc', 'extra'], ['months', 'weight'], ['serv', 'ser', 'guar'], 'gen', ['made', 'kit'], 'comp', 'memo'] },
  };
  const was = (f) => String(S.f[f] ?? '');
  const cur = (f) => (f in S.v ? S.v[f] : was(f));
  const isOn = (f) => f in S.v && !same(S.who, f, was(f), S.v[f]);
  // the item's cost is typed, or comes from its discount: the other one is not on its card. A supplier's short name the robot knows stays
  const has = (f) => (f === 'limit' ? !!S.lim : S.who !== 'item' || !['cost', 'disc', 'extra'].includes(f) ? true : (f === 'cost') === ('cost' in S.f));
  const locked = (f) => (S.who === 'vendor' && f === 'short' && S.f.lock) || (f === 'units' && S.stock);
  function changes() {
    const d = diff(S.who, S.f, S.v), n = Object.keys(d.set).length + d.bad.length;
    return { ...d, n, price: S.who === 'item' && S.stock && !!d.set.price };
  }
  const old = (f) => `<s class="ce-old notr" dir="auto"${isOn(f) ? '' : ' hidden'}>${esc(show(S.who, f, was(f), S.names))}</s>`;
  function boxHtml(f) {
    const [lab, k, n] = fieldOf(S.who, f), v = cur(f), ro = locked(f);
    if (k === 'tick') return `<button type="button" class="ce-sw${isOn(f) ? ' on' : ''}" role="switch" aria-checked="${v === '1'}" data-ce-tick="${f}"><span>${esc(lab)}</span><u></u></button>`;
    if (k === 'gen' || k === 'comp') return listHtml(f, lab, k);
    const wrap = (inner, cls) => `<label class="ce-l${cls || ''}" data-ce-w="${f}"><span>${esc(lab)}</span><span class="ce-f${isOn(f) ? ' on' : ''}${ro ? ' ro' : ''}">${inner}${old(f)}</span>${ro ? `<small class="ce-why">${esc(f === 'short' ? ERR.short_used : ERR.units_stock)}</small>` : ''}</label>`;
    if (k === 'pick') { const l = f === 'cat' ? S.cats : S.vens; return wrap(`<select data-ce-f="${f}"><option value="">${esc('مش محدد')}</option>${l.map(([i, t]) => `<option value="${i}"${String(i) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`); }
    if (k === 'tel' || k === 'refs') return wrap(`<textarea data-ce-f="${f}" rows="${Math.min(5, Math.max(2, v.split('\n').length))}" dir="ltr" inputmode="${k === 'tel' ? 'tel' : 'text'}" placeholder="${esc('كل رقم في سطر')}">${esc(v)}</textarea>`);
    if (k === 'text' && n >= 200) return wrap(`<textarea data-ce-f="${f}" rows="2" maxlength="${n}" dir="auto">${esc(v)}</textarea>`);
    const isNum = k === 'num' || k === 'pct';
    return wrap(`<input data-ce-f="${f}" type="text" ${isNum ? `inputmode="${k === 'num' && !n ? 'numeric' : 'decimal'}" dir="ltr"` : 'dir="auto"'} maxlength="${isNum ? 14 : k === 'short' ? 5 : n}" autocomplete="off" value="${esc(isNum && !v ? '0' : v)}"${ro ? ' readonly' : ''}>`);
  }
  // active ingredients (name + strength) and components (item + boxes + units): a line each, «شيله», and one more below
  const lines = (f) => cur(f).split('\n').filter(Boolean).map((x) => x.split(' '));
  function listHtml(f, lab, k) {
    const l = lines(f), num = (i, j, v, t) => `<label class="ce-n"><small>${esc(t)}</small><input type="text" inputmode="decimal" dir="ltr" maxlength="8" value="${esc(v || '0')}" data-ce-ln="${f}:${i}:${j}"></label>`;
    return `<div class="ce-l" data-ce-w="${f}"><span>${esc(lab)}</span><div class="ce-list${isOn(f) ? ' on' : ''}">` +
      l.map((x, i) => `<div class="ce-li"><b class="notr" dir="auto">${esc((k === 'gen' ? S.names.gen : S.names.item)[x[0]] || '#' + x[0])}</b>` + (k === 'gen' ? num(i, 1, x[1], 'التركيز') : num(i, 1, x[1], 'علب') + num(i, 2, x[2], 'وحدات')) + `<button type="button" class="linklike" data-ce-rm="${f}:${i}">شيله</button></div>`).join('') +
      (l.length ? '' : `<p class="hint">${esc(k === 'gen' ? 'مفيش مواد فعالة متسجلة.' : 'مفيش مكونات متسجلة.')}</p>`) +
      (k === 'gen' ? `<select data-ce-add="gen" aria-label="${esc('ضيف مادة فعالة')}"><option value="">${esc('+ ضيف مادة فعالة')}</option>${S.gens.filter(([i]) => !l.some((x) => x[0] === String(i))).map(([i, t]) => `<option value="${i}">${esc(t)}</option>`).join('')}</select>`
        : `<input type="search" data-ce-find placeholder="${esc('+ ضيف مكوّن: اكتب اسم الصنف')}" aria-label="${esc('ضيف مكوّن')}" value="${esc(S.q || '')}" autocomplete="off"><div class="ce-hits">${hitsHtml()}</div>`) + `${old(f)}</div></div>`;
  }
  const hitsHtml = () => (S.hits || []).map((h) => `<button type="button" class="ce-hit" data-ce-hit="${h.id}"${h.exp ? ' disabled' : ''}><span class="notr" dir="auto">${esc(h.name)}</span>${h.exp ? `<small>${esc('له صلاحية: مينفعش مكوّن')}</small>` : ''}</button>`).join('');
  const rowHtml = (r) => {
    if (r === '?price') return `<div data-ce-price>${priceHtml()}</div>`;
    const l = (Array.isArray(r) ? r : [r]).filter(has);
    return l.length > 1 ? `<div class="ce-r ce-r${l.length}">${l.map(boxHtml).join('')}</div>` : l.map(boxHtml).join('');
  };
  function priceHtml() {
    const c = changes();
    if (!c.price) return '';
    const b = (k, t) => `<button type="button" class="ce-pick${S.mode === k ? ' on' : ''}" role="radio" aria-checked="${S.mode === k}" data-ce-mode="${k}"><i></i><span>${t}</span></button>`, n = (x) => `<b dir="ltr">${esc(show('item', 'price', x))}</b>`;
    return `<div class="ce-ask" role="radiogroup"><p><span>${esc('عندك رصيد بالسعر القديم:')}</span> <b>${esc(S.have)}</b>. <span>${esc('تعمل إيه؟')}</span></p>` + b('card', esc(WAY.card)) + b('copy', esc(WAY.copy)) + `<p class="hint"><span>${esc('القديم')}</span> ${n(c.set.price[0])} · <span>${esc('الجديد')}</span> ${n(c.set.price[1])}</p></div>`;
  }
  // what the robot has, or ended, of this card
  function opsHtml() {
    const l = S.ops.filter((o) => o.status !== 'done' || Date.now() - Date.parse(o.done_at) < 36e5).slice(0, 4);
    const lim = S.lim && S.lim.open ? [{ id: S.lim.open.id, status: S.lim.open.status, why: S.lim.open.why, set: { limit: [String(S.lim.now || ''), String(S.lim.open.args.to || '')] } }] : [];
    return [...lim, ...l].map((o) => `<div class="ce-op ce-${o.status}"><p><b>${esc(STATE[o.status] || '')}</b></p>` + inOrder(S.who, o.set).map(([f, [a, b]]) => chHtml(S.who, f, a, b, S.names)).join('') +
      (o.mode === 'copy' ? `<p class="hint">${esc(WAY.copy)}</p>` : '') + (o.status === 'failed' && o.why ? `<p class="ce-bad notr" dir="auto">${esc(o.why)}</p>` : '') + (o.status === 'done' && (o.set || {}).name ? `<p class="hint">${esc('الاسم الجديد بيظهر في باقي الشاشات مع التحديث الجاي.')}</p>` : '') +
      (['pending', 'failed'].includes(o.status) ? `<p class="ce-acts">${o.status === 'failed' ? `<button type="button" class="linklike" data-ce-act="retry:${o.id}">جرّب تاني</button>` : ''}<button type="button" class="linklike" data-ce-act="cancel:${o.id}">الغيه</button></p>` : '') + '</div>').join('');
  }
  // old → new, a row (the card of «اسأل السيستم» draws the same)
  const chHtml = (who, f, a, b, n) => `<div class="ce-ch"><span>${esc(label(who, f))}</span><s class="notr" dir="auto">${esc(show(who, f, a, n))}</s><b class="notr" dir="auto">${esc(show(who, f, b, n))}</b></div>`;
  api.chHtml = chHtml;
  const COUNT = ['', 'اكتبه في فارمافلاي (تغيير واحد)', 'اكتبهم في فارمافلاي (تغييرين)'];
  const goText = (n) => (S.busy ? 'بيبعت…' : !n ? 'غيّر أي حاجة في الكارت' : COUNT[n] || tpl('اكتبهم في فارمافلاي ({0} تغييرات)', n));
  const footHtml = () => { const c = changes(); return (S.msg ? `<p class="ce-bad">${esc(S.msg)}</p>` : '') + `<button type="button" class="ce-go" data-ce-go${!c.n || S.busy ? ' disabled' : ''}>${esc(goText(c.n))}</button><p class="hint">${esc('بيتكتب اللي غيّرته بس.')}</p>`; };
  const foldOn = () => LAY[S.who].fold.flat().filter(has).some(isOn);
  function draw() {
    const el = sheet(), b = el.querySelector('.ce-body'), a = document.activeElement, d = a && el.contains(a) ? a.dataset : {};
    const at = d.ceF ? `[data-ce-f="${d.ceF}"]` : d.ceLn ? `[data-ce-ln="${d.ceLn}"]` : 'ceFind' in d ? '[data-ce-find]' : '', keep = at ? [at, a.selectionStart, a.selectionEnd] : null;   // the box he types in stays his when the card is drawn again
    el.querySelector('.ce-t').textContent = S.who === 'item' ? '✏️ كارت الصنف في فارمافلاي' : '✏️ تعديل الكارت';
    el.querySelector('.ce-s').innerHTML = `<span class="notr" dir="auto">${esc(S.who === 'item' ? '' : S.title)}</span>${S.who === 'item' ? '' : ' · '}<span>كود</span> <span dir="ltr">${S.id}</span>${S.who === 'item' && S.have ? ` · <span>الرصيد</span> <span>${esc(S.have)}</span>` : ''}`;
    if (S.load) { b.innerHTML = `<p class="hint">${esc('بيجيب الكارت…')}</p>`; return; }
    if (S.fail) { b.innerHTML = `<p class="ce-bad">${esc(S.fail)}</p><button type="button" class="ce-go" data-ce-again>جرّب تاني</button>`; return; }
    const L = LAY[S.who], words = L.fold.flat().filter(has).map((f) => label(S.who, f)).join(' · ');
    S.drawing = true;   // Chrome says «change» for the box that goes away, with the text from before
    b.innerHTML = `<div data-ce-ops>${opsHtml()}</div>` + L.top.map(rowHtml).join('') +
      `<details class="ce-fold"${S.open || foldOn() ? ' open' : ''}><summary><b>باقي الكارت</b><small>${esc(words)}</small></summary>${L.fold.map(rowHtml).join('')}</details><div data-ce-foot>${footHtml()}</div>`;
    S.drawing = false;
    if (keep) { const i = b.querySelector(keep[0]); if (i) { i.focus({ preventScroll: true }); try { i.setSelectionRange(keep[1], keep[2]); } catch (e) { /* a list */ } } }
  }
  // while he types only the frames, the question and the button change
  function live(f) {
    const el = sheet(), w = f && el.querySelector(`[data-ce-w="${f}"]`);
    if (w) { const on = isOn(f), x = w.querySelector('.ce-f, .ce-list'), o = w.querySelector('.ce-old'); x.classList.toggle('on', on); if (o) o.hidden = !on; }
    const p = el.querySelector('[data-ce-price]'); if (p) p.innerHTML = priceHtml();
    const ft = el.querySelector('[data-ce-foot]'); if (ft) ft.innerHTML = footHtml();
  }
  function sheet() {
    let el = document.getElementById('cardEdit');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'cardEdit'; el.className = 'im-sheet ce-sheet'; el.hidden = true;
    el.innerHTML = '<div class="im-bg" data-ce-x></div><div class="im-card ce-card" role="dialog" aria-modal="true" aria-labelledby="ceT"><div class="ce-top"><button type="button" class="im-x" data-ce-x aria-label="قفل">×</button><h3 class="ce-t" id="ceT"></h3><small class="ce-s"></small></div><div class="ce-body"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', clicked); el.addEventListener('input', typed); el.addEventListener('change', typed);
    el.addEventListener('toggle', (e) => { if (S && e.target.classList.contains('ce-fold')) S.open = e.target.open; }, true);
    return el;
  }
  const empty = () => ({ v: {}, mode: null, msg: '', cid: uuid(), lid: uuid() });
  async function open(who, id, title) {
    if (!db() || !ownerHere() || !LAY[who] || !(Number(id) > 0)) return;
    S = { who, id: Number(id), title: title || '', f: {}, ops: [], names: { cat: {}, ven: {}, gen: {}, item: {} }, cats: [], vens: [], gens: [], have: '', open: false, load: true, ...empty() };
    const el = sheet(); el.hidden = false; el.querySelector('.ce-card').scrollTop = 0;
    try { history.pushState({ ce: ++pushed }, ''); } catch (e) { /* no history */ }
    draw();
    await load();
  }
  async function load() {
    const me = S;
    me.load = true; me.fail = '';
    const list = async (who, live2) => (await rows(db().from('ar_card_fields').select('id,f').eq('who', who).order('id').limit(1000))).filter((r) => !live2 || !r.f.off || String(r.id) === me.f.ven).map((r) => [String(r.id), r.f.name]).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    try {
      const r = await rpc('ar_card_get', { p_who: me.who, p_id: me.id });
      if (!r.ok) throw Object.assign(new Error(errText(me.who, r)), { plain: true });
      Object.assign(me, { f: withWaits(r), ops: r.ops || [], stock: !!r.stock });
      if (me.who === 'cust') { me.lim = await root.AskerOpsLib.readLimit(db(), me.id); me.f.limit = me.lim.now ? String(me.lim.now) : ''; }
      if (me.who === 'item') {
        const [cats, vens, gens, s] = await Promise.all([list('cat'), list('vendor', true), list('gen'), rows(db().from('ar_stock').select('packs,units,parts').eq('item_id', me.id).limit(1))]);
        Object.assign(me, { cats, vens, gens });
        me.names = { cat: Object.fromEntries(cats), ven: Object.fromEntries(vens), gen: Object.fromEntries(gens), item: {} };
        const x = s[0]; me.have = x && (x.packs > 0 || x.units > 0) ? [x.packs > 0 ? `${x.packs} علبة` : '', x.units > 0 ? `${x.units} وحدة` : ''].filter(Boolean).join(' و') : '';
      }
      await opNames(me);
      me.title = me.f.name || me.title;
    } catch (e) { me.fail = e.plain ? e.message : tpl('مقدرتش أجيب الكارت: {0}', errOf(e)); }
    me.load = false;
    if (S === me) { draw(); follow(); }
  }
  async function opNames(me) { const n = await names([me.f, ...me.ops.flatMap((o) => [0, 1].map((i) => Object.fromEntries(Object.entries(o.set || {}).map(([f, p]) => [f, p[i]]))))]); for (const k of Object.keys(n)) me.names[k] = { ...me.names[k], ...n[k] }; }
  // the robot has something of it: looked at again every 6 seconds. What he typed meanwhile stays; what did not change under his hand takes the card's new value
  function follow() {
    clearTimeout(timer);
    const me = S;
    if (!me || !(me.ops.some((o) => ['pending', 'running'].includes(o.status)) || (me.lim && me.lim.open && me.lim.open.status !== 'failed'))) return;
    timer = setTimeout(async () => {
      if (S !== me) return;
      if (!document.hidden && !me.busy) try { await again(me); } catch (e) { /* the next look */ }
      if (S === me) follow();
    }, 6000);
  }
  async function again(me) {
    const r = await rpc('ar_card_get', { p_who: me.who, p_id: me.id }), lim = me.who === 'cust' ? await root.AskerOpsLib.readLimit(db(), me.id) : null;
    if (!r.ok || S !== me) return;
    const seen = JSON.stringify([me.f, me.ops, me.lim, me.stock]);
    const f = withWaits(r); if (lim) f.limit = lim.now ? String(lim.now) : '';
    for (const k of ['tel', 'refs', 'gen', 'comp']) if (k in me.v && (me.f[k] || '') !== (f[k] || '')) me.v[k] = rebase(k, me.f[k], me.v[k], f[k]);
    Object.assign(me, { f, title: f.name || me.title, ops: r.ops || [], stock: !!r.stock, ...(lim ? { lim } : {}) });
    if (JSON.stringify([me.f, me.ops, me.lim, me.stock]) === seen) return;
    await opNames(me);
    if (S === me) draw();
  }
  function close(fromBack) {
    if (!S) return;
    clearTimeout(timer); S = null;
    sheet().hidden = true;
    if (!fromBack && history.state && history.state.ce === pushed) history.back();
  }
  // anything he changes is a new order: never the id of the one that was sent
  function put(f, v) { S.v[f] = v; S.msg = ''; S.cid = uuid(); if (f === 'limit') S.lid = uuid(); if (f === 'price') S.mode = null; }
  let findT = null;
  function typed(e) {
    if (!S || S.load || S.busy || S.drawing) return;
    const t = e.target, d = t.dataset;
    if (d.ceF) { if (String(cur(d.ceF)) === t.value) return; put(d.ceF, t.value); live(d.ceF); return; }
    if (d.ceLn) { const [f, i, j] = d.ceLn.split(':'), l = lines(f), v = latin(t.value).replace(/٫/g, '.').replace(/[^\d.]/g, '') || '0'; if (l[i][j] === v) return; l[i][j] = v; put(f, l.map((x) => x.join(' ')).join('\n')); live(f); return; }
    if (d.ceAdd && e.type === 'change' && t.value) { put('gen', [...lines('gen').map((x) => x.join(' ')), t.value].join('\n')); S.open = true; draw(); return; }
    if ('ceFind' in d) { if (S.q === t.value) return; S.q = t.value; clearTimeout(findT); findT = setTimeout(find, 300); }
  }
  async function find() {
    const me = S, q = (me && me.q || '').replace(/[%_*,()\\]/g, ' ').trim();
    if (!me) return;
    let l = [];
    if (q.length >= 2) try { l = (await rows(db().from('ar_card_fields').select('id,f').eq('who', 'item').ilike('f->>name', `%${q.split(/\s+/).join('%')}%`).limit(12))).filter((r) => !r.f.off && Number(r.id) !== me.id).map((r) => ({ id: r.id, name: r.f.name, exp: !!r.f.exp })); } catch (e) { /* typed again */ }
    if (S !== me || q !== (me.q || '').replace(/[%_*,()\\]/g, ' ').trim()) return;
    me.hits = l;
    const h = sheet().querySelector('.ce-hits'); if (h) h.innerHTML = hitsHtml();
  }
  async function clicked(e) {
    const b = e.target.closest('[data-ce-x],button');
    if (!b || !S) return;
    const d = b.dataset;
    if ('ceX' in d) return close();
    if (b.disabled || S.busy) return;
    if ('ceAgain' in d) { S.load = true; draw(); return load(); }
    if (d.ceTick) {
      const f = d.ceTick, v = cur(f) === '1' ? '' : '1';
      put(f, v);
      if (v && (f === 'made' || f === 'kit') && cur(f === 'made' ? 'kit' : 'made') === '1') put(f === 'made' ? 'kit' : 'made', '');   // one of the two
      S.open = S.open || !!b.closest('.ce-fold'); return draw();
    }
    if (d.ceMode) { S.mode = d.ceMode; S.msg = ''; S.cid = uuid(); return live(); }
    if (d.ceRm) { const [f, i] = d.ceRm.split(':'); put(f, lines(f).filter((x, j) => j !== Number(i)).map((x) => x.join(' ')).join('\n')); S.open = true; return draw(); }
    if (d.ceHit) { const h = S.hits.find((x) => String(x.id) === d.ceHit); if (!h || lines('comp').some((x) => x[0] === String(h.id))) return; S.names.item[h.id] = h.name; S.q = ''; S.hits = []; put('comp', [...lines('comp').map((x) => x.join(' ')), `${h.id} 1 0`].join('\n')); S.open = true; return draw(); }
    if (d.ceAct) return act(...d.ceAct.split(':'));
    if ('ceGo' in d) return send();
  }
  async function act(action, id) {
    const me = S;
    if (action === 'cancel' && !root.confirm(tr('تلغي التعديل ده؟'))) return;
    me.busy = true; live();
    try { const r = await rpc('ar_item_op_act', { p_id: Number(id), p_action: action }); me.msg = r.ok ? '' : r.error === 'running' ? ERR.running : ERR.args; await again(me); } catch (e) { me.msg = tpl('ما اتنفذتش: {0}', errOf(e)); }
    me.busy = false;
    if (S === me) { draw(); follow(); }
  }
  async function send() {
    const me = S, c = changes();
    const stop = (m) => { me.msg = m; live(); };
    if (!c.n) return;
    if (c.bad.length) return stop(tpl(ERR.value, label(me.who, c.bad[0])));
    const { limit, ...set } = c.set;
    if (c.price && !me.mode) return stop(ERR.price_way);
    if (c.price && me.mode === 'copy' && Object.keys(set).length > 1) return stop(ERR.copy_alone);
    me.busy = true; me.msg = ''; live();
    try {
      // each part keeps its own id until it is in: after a cut in the net the second press is the same order
      if (Object.keys(set).length) { const r = await rpc('ar_card_request', { p_client: me.cid, p_who: me.who, p_id: me.id, p_set: set, p_mode: c.price ? me.mode : null }); if (!r.ok) throw Object.assign(new Error(errText(me.who, r)), { plain: true, r }); for (const f of Object.keys(set)) delete me.v[f]; me.cid = uuid(); me.mode = null; }
      if (limit) {
        const r = await rpc('ar_item_op_request', { p_client: me.lid, p_kind: 'climit', p_item: me.id, p_name: String(me.f.name || '').slice(0, 200), p_qty: 1, p_args: { from: Number(limit[0] || 0), to: Number(limit[1] || 0) } });
        if (!r.ok) throw Object.assign(new Error(errText(me.who, r)), { plain: true, r });
        delete me.v.limit; me.lid = uuid();
      }
      root.dispatchEvent(new CustomEvent('asker-card-sent', { detail: { who: me.who, id: me.id } }));
    } catch (e) { me.msg = e.plain ? e.message : 'النت قطع، ومعرفش وصلت ولا لأ. دوس تاني: مش هتتكرر.'; }
    try { await again(me); } catch (e) { /* the next look */ }
    me.busy = false;
    if (S !== me) return;
    draw(); follow();
    if (!me.msg) sheet().querySelector('.ce-card').scrollTop = 0;
  }
  root.addEventListener('popstate', (e) => { if (S && !(e.state && e.state.ce === pushed)) close(true); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S) { e.stopImmediatePropagation(); close(); } }, true);
  root.AskerCardEdit = { open, close, here: () => ownerHere() };
})(typeof window === 'undefined' ? globalThis : window);
