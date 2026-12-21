/* «🧾 مطالبات وكشوف الشركات» (owner 2026-12-01; mockup mockups/claims_card_2026-12-01.png): a report of «📊 التقارير» (group «المشتريات والموردين»): one expandable row per company claim or statement
   and how it matches PharmaFly. Two kinds, as the laptop tells them apart:
   - «center» (a distribution center such as Pharma / Ibn Sina): its claim arrives as photos in the group; the row says whether the pages are all there, how many invoices match, the notices (the expiry returns
     and the others), whether the expiry matches the waiting store and whether its return was entered, the gap from PharmaFly and what paying early saves;
   - «warehouse» (a wholesale warehouse): its statement + returns list arrive as PDF; REVIEW ONLY (what they have that we do not, what we have that they do not, a value that differs, their balance against ours).
     Nothing here is ever written to PharmaFly: the decision on any difference is the owner's.
   Data (owner only): claims/claims.json in the private bucket «asker-private», written by the laptop (read only), version 1. Nothing is written from here; no table. The file is read defensively
   (parse() returns null for junk, a bad entry is dropped, a number is coerced) like ar/day-items.js reads its files; a note with a code this page does not know is ignored silently. */
(function (root) {
  'use strict';
  const D = root.AskerDayLib || (typeof require !== 'undefined' ? require('./day.js') : null);
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  // a number that may be missing: null, never a made-up 0 (a balance of 0 is not «no balance»)
  const nnum = (x) => ((typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && Number.isFinite(Number(x)) ? Number(x) : null);
  const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);   // PowerShell writes a list of one as a bare object
  const str = (x) => (x == null || typeof x === 'object' || typeof x === 'boolean' ? '' : String(x).trim());
  const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(String(s));
  const date = (s) => (isDate(s) ? String(s) : '');
  const shortD = (s) => (isDate(s) ? `${Number(s.slice(8))}/${Number(s.slice(5, 7))}` : '');
  const STATUSES = ['ok', 'diff', 'incomplete', 'waiting', 'unread'];
  const EXPIRY_STATES = ['none', 'entered', 'ready', 'mismatch', 'waiting_store'];
  const NOTE_TYPES = ['good', 'warn', 'bad', 'plain'];
  const FILTERS = [['all', 'الكل'], ['center', 'مراكز التوزيع'], ['warehouse', 'المخازن']];
  const CAPTIONS = { center: 'مراكز التوزيع · بتتبعت صور في الجروب', warehouse: 'المخازن · كشف حساب وبيان مرتجعات · مراجعة بس (مفيش مرتجع إكسباير)' };
  const GROUP_CAPS = { theirs: 'عندهم مش عندنا', ours: 'عندنا مش عندهم', diff: 'القيمة مختلفة' };
  // a warehouse's returns (owner 2026-12-02: a recent return they have not credited is still in the pharmacy waiting for the rep; only an old one is asked for)
  const RET_CAPS = { recent: 'لسه عندك، جهّزها للمندوب', old: 'اطلبها من المندوب', theyOnly: 'خصموها ومش مسجلة عندنا', pairs: 'العدد أو السعر مختلف' };
  // how a warehouse's difference adds up (the laptop's codes, in this order; a code this page does not know is left out). A plus makes their balance higher than ours.
  const BRIDGE = [['open', 'من قبل أول الكشف'], ['missing', 'فواتير عندهم مش عندنا'], ['value', 'فواتير قيمتها مختلفة'], ['extra', 'فواتير عندنا مش في كشفهم'], ['notCredited', 'مرتجعات ما خصموهاش'],
    ['theyOnly', 'خصموها ومش مسجلة عندنا'], ['retValue', 'فرق العدد أو السعر في المرتجعات'], ['returns', 'فرق المرتجعات'], ['pay', 'فرق المدفوعات'], ['rest', 'قروش']];
  const REVIEW_ONLY = 'القرار في أي فرق بتاعك: ما بعدّلش حاجة في فارمافلاي.';
  const EMPTY = 'الصفحة محتاجة ملف المطالبات من اللاب: لسه ما وصلش.';
  const NONE_HERE = 'مفيش حاجة في القسم ده.';
  const MAX_NAMED = 3;   // more missing pages than this are counted, not listed
  const UNREAD = { sum: '⏳ الأرقام ما قفلتش، بتتراجع', review_soon: '⏳ وصل الكشف · المراجعة بتتجهز' };   // the laptop's reasons for an «unread» row
  const figured = (it) => it.status === 'ok' || it.status === 'diff';   // only these rows carry figures to show (an unread one may hold net / read_sum: ignored)

  // ---------- reading the laptop's file ----------
  const entry = (x) => (x && typeof x === 'object' && str(x.no) ? { no: str(x.no), date: date(x.date), value: nnum(x.value) } : null);
  const diffEntry = (x) => (x && typeof x === 'object' && str(x.no) ? { no: str(x.no), date: date(x.date), theirs: nnum(x.theirs), ours: nnum(x.ours) } : null);
  const list = (a, f) => arr(a).map(f).filter(Boolean);
  const retLine = (x) => (x && typeof x === 'object' && str(x.name) && nnum(x.value) != null ? { name: str(x.name), date: date(x.date), qty: nnum(x.qty), value: nnum(x.value), recent: x.recent === true } : null);
  const pairLine = (x) => (x && typeof x === 'object' && str(x.name) && nnum(x.theirs) != null && nnum(x.ours) != null ? { name: str(x.name), theirQty: nnum(x.theirQty), ourQty: nnum(x.ourQty), theirs: nnum(x.theirs), ours: nnum(x.ours) } : null);
  function note(n) {
    if (!n || typeof n !== 'object') return null;
    const t = NOTE_TYPES.includes(n.t) ? n.t : 'plain', a = n.a && typeof n.a === 'object' ? n.a : {};
    if (n.c === 'cut_code') return str(a.no) || date(a.date) ? { t, c: 'cut_code', a: { no: str(a.no), date: date(a.date), value: nnum(a.value) } } : null;
    if (n.c === 'text') return str(a.text) ? { t, c: 'text', a: { text: str(a.text) } } : null;
    return null;   // a code this page does not know: ignored
  }
  function parseItem(x) {
    if (!x || typeof x !== 'object') return null;
    const id = str(x.id), kind = x.kind === 'center' || x.kind === 'warehouse' ? x.kind : '', company = str(x.company);
    if (!id || !kind || !company) return null;
    const o = { id, kind, company, card: str(x.card), from: date(x.from), to: date(x.to), status: STATUSES.includes(x.status) ? x.status : 'unread', reason: str(x.reason), at: str(x.at), notes: list(x.notes, note) };
    if (kind === 'center') {
      const p = x.pages && typeof x.pages === 'object' ? x.pages : null, iv = x.inv && typeof x.inv === 'object' ? x.inv : null, nt = x.notices && typeof x.notices === 'object' ? x.notices : null;
      const ex = x.expiry && typeof x.expiry === 'object' ? x.expiry : null, ds = x.disc && typeof x.disc === 'object' ? x.disc : null;
      o.pages = p ? { have: [...new Set(arr(p.have).map(num).filter((n) => Number.isInteger(n) && n >= 1))].sort((a, b) => a - b), total: Math.max(0, Math.round(num(p.total))) } : null;
      o.net = nnum(x.net);
      o.inv = iv ? { n: Math.max(0, num(iv.n)), of: Math.max(0, num(iv.of)) } : null;
      o.inv_theirs = list(x.inv_theirs, entry); o.inv_ours = list(x.inv_ours, entry); o.inv_diff = list(x.inv_diff, diffEntry);
      o.notices = nt ? { n: Math.max(0, num(nt.n)), expiry: Math.max(0, num(nt.expiry)), other: list(nt.other, entry), diff: list(nt.diff, diffEntry) } : null;
      o.expiry = ex ? { state: EXPIRY_STATES.includes(ex.state) ? ex.state : 'none', lines: Math.max(0, num(ex.lines)), packs: Math.max(0, num(ex.packs)), total: nnum(ex.total), no: str(ex.no),
        problems: arr(ex.problems).map((p2) => (p2 && typeof p2 === 'object' ? str(p2.t || p2.text) : str(p2))).filter(Boolean) } : null;
      o.gap = nnum(x.gap);
      o.disc = ds && isDate(ds.by) && nnum(ds.online) != null ? { by: String(ds.by), online: nnum(ds.online), cash: nnum(ds.cash), cheque: nnum(ds.cheque), saved: nnum(ds.saved) } : null;
    } else {
      const obj = (v) => (v && typeof v === 'object' ? v : null);
      const f = obj(x.files), iv = obj(x.inv), rt = obj(x.ret), p = obj(x.pay), br = obj(x.bridge);
      o.files = f ? { statement: !!f.statement, returns: !!f.returns } : null;
      o.bal = nnum(x.their) != null || nnum(x.ours) != null ? { theirs: nnum(x.their), ours: nnum(x.ours) } : null;
      o.inv = iv ? { n: Math.max(0, num(iv.n)), of: Math.max(0, num(iv.of)), typos: Math.max(0, num(iv.typos)), later: Math.max(0, num(iv.later)) } : null;
      o.inv_theirs = list(iv && iv.missing, entry); o.inv_ours = list(iv && iv.extra, entry); o.inv_diff = list(iv && iv.value, diffEntry); o.inv_fixed = list(iv && iv.fixed, entry);
      o.ret = rt ? { has: !!rt.has, theirs: nnum(rt.theirs), ours: nnum(rt.ours) } : null;
      o.notCredited = list(x.notCredited, retLine); o.theyOnly = list(x.theyOnly, retLine); o.pairs = list(x.pairs, pairLine);
      o.pay = p && nnum(p.theirs) != null && nnum(p.ours) != null ? { theirs: nnum(p.theirs), ours: nnum(p.ours) } : null;
      o.bridge = br ? BRIDGE.map(([k]) => ({ k, v: nnum(br[k]) })).filter((e) => e.v != null && Math.abs(e.v) >= 0.5) : [];
    }
    return o;
  }
  // the whole file: null when it is junk or holds no usable row (the page then says the file has not arrived)
  function parse(o) {
    if (!o || typeof o !== 'object' || o.items == null) return null;
    const seen = new Set(), items = arr(o.items).map(parseItem).filter((it) => it && !seen.has(it.id) && seen.add(it.id));
    return items.length ? { dataAt: str(o.data_at), items } : null;
  }

  // ---------- what the rows say (pure: tests/claims.cjs) ----------
  // money as the claims write it: two decimals, three when there are three (50,123.456 · 510.10 · 0.04)
  const fmt = (n) => (n == null ? '' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 }));
  const counted = (n, one, few) => (n % 100 >= 3 && n % 100 <= 10 ? few : one);   // Arabic counting: 3 to 10 take the plural
  // the pages of a claim that are not here: 1..total minus the ones that came
  function missingPages(p) {
    if (!p || !(p.total > 0)) return [];
    const have = new Set(p.have), out = [];
    for (let i = 1; i <= Math.min(p.total, 200); i++) if (!have.has(i)) out.push(i);
    return out;
  }
  const pagesComplete = (p) => !!p && p.total > 0 && missingPages(p).length === 0;
  const pageNames = (m) => m.join(', ');
  // «4 من 4 صفحات», good when all of them are here
  function pagesChip(p) {
    if (!p || !(p.total > 0)) return null;
    const got = p.have.filter((n) => n <= p.total).length;
    return { cls: pagesComplete(p) ? 'good' : 'warn', text: `${got} من ${p.total} ${p.total >= 2 && p.total <= 10 ? 'صفحات' : 'صفحة'}` };
  }
  function missingChip(it) {
    const m = it.kind === 'center' ? missingPages(it.pages) : [];
    if (m.length === 1) return `⚠ صفحة ${m[0]} ناقصة`;
    if (m.length >= 2 && m.length <= MAX_NAMED) return `⚠ صفحات ${pageNames(m)} ناقصة`;
    if (m.length > MAX_NAMED) return `⚠ ${m.length} صفحات ناقصة`;
    return it.kind === 'center' ? '⚠ المطالبة ناقصة' : '⚠ الكشف ناقص';
  }
  function incompleteNote(it) {
    const m = it.kind === 'center' ? missingPages(it.pages) : [];
    if (m.length === 1) return `ما اتحسبتش لسه. ابعت صفحة ${m[0]} في الجروب وهكمّل لوحدي.`;
    if (m.length >= 2 && m.length <= MAX_NAMED) return `ما اتحسبتش لسه. ابعت صفحات ${pageNames(m)} في الجروب وهكمّل لوحدي.`;
    return it.kind === 'center' ? 'ما اتحسبتش لسه. ابعت الصفحات الناقصة في الجروب وهكمّل لوحدي.' : 'ما اتحسبتش لسه. ابعت الملفات الناقصة في الجروب وهكمّل لوحدي.';
  }
  // the chip under a row's name: its class (good / warn / none = plain) and its words
  function statusChip(it) {
    if (it.status === 'ok') return { cls: 'good', text: '✓ مطابقة' };
    if (it.status === 'diff') return { cls: 'warn', text: '⚠ فيها فروق' };
    if (it.status === 'incomplete') return { cls: 'warn', text: missingChip(it) };
    if (it.status === 'waiting') return { cls: '', text: it.kind === 'center' ? '⏳ مستنية الصور في الجروب' : '⏳ مستنية الكشف في الجروب' };
    // «unread»: the laptop says why with a CODE (never shown as it is): the figures did not close, or the statement came and its comparison is not built yet; any other: being read
    return { cls: '', text: Object.prototype.hasOwnProperty.call(UNREAD, it.reason) ? UNREAD[it.reason] : '⏳ بتتقرا' };
  }
  const cutCode = (a) => `فاتورة ${a.date ? shortD(a.date) : a.no}${a.value != null ? ` (${fmt(a.value)})` : ''}: كودها مقصوص أو مختلف عندنا في فارمافلاي، القيمة صح.`;
  // a notice that differs: both figures; theirs only = PharmaFly has no return for it (ours: null); ours only; nothing to compare
  const noticeDiff = (d) => (d.theirs != null && d.ours != null ? `إشعار ${d.no}: ${fmt(d.theirs)} عندهم و${fmt(d.ours)} عندنا`
    : d.theirs != null ? `إشعار ${d.no}: ${fmt(d.theirs)} عندهم ومش عندنا في فارمافلاي` : d.ours != null ? `إشعار ${d.no}: ${fmt(d.ours)} عندنا ومش عندهم` : `إشعار ${d.no} فيه فرق`);
  const gapText = (g) => `فرق ${fmt(Math.abs(g))} جنيه عن فارمافلاي.`;
  const discText = (d) => `لو اتدفع قبل ${shortD(d.by)}: ${fmt(d.online)} أونلاين${d.saved != null && d.saved > 0.0005 ? ` (خصم ${fmt(d.saved)})` : ''}`;
  const showGap = (g) => g != null && Math.abs(g) >= 0.005;
  // the balances of a warehouse: their figure minus ours (null when one is missing), rounded to the millime
  const balDiff = (b) => (b && b.theirs != null && b.ours != null ? Math.round((b.theirs - b.ours) * 1000) / 1000 : null);
  const stampOf = (s) => { const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)/.exec(String(s || '')); return m ? { d: shortD(m[1]), t: D.hm(m[2]) } : null; };
  const inView = (items, f) => items.filter((it) => f === 'all' || it.kind === f);

  // ---------- the HTML of a row (pure: tests/claims.cjs reads it) ----------
  // every Arabic piece sits in its own element so the English translator (ar/i18n.js) finds it as a text node by itself; a name or a text the laptop wrote is marked .notr and stays as it is
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const bdi = (x) => `<bdi dir="ltr">${esc(x)}</bdi>`;
  const money = (n) => bdi(fmt(n));
  const sp = (t) => `<span>${t}</span>`;
  const noteP = (cls, inner) => `<p class="rep-note${cls && cls !== 'plain' ? ' ' + cls : ''}">${inner}</p>`;
  const entryHtml = (e) => {
    const bits = [bdi(e.no)];
    if (e.date) bits.push(bdi(shortD(e.date)));
    if ('theirs' in e) {
      if (e.theirs != null) bits.push(`${money(e.theirs)} ${sp('عندهم')}`);
      if (e.ours != null) bits.push(`${money(e.ours)} ${sp('عندنا')}`);
    } else if (e.value != null) bits.push(money(e.value));
    return `<div class="cl-ent">${bits.join(' · ')}</div>`;
  };
  // «عندهم مش عندنا» / «عندنا مش عندهم» / «القيمة مختلفة»: each with how many and every entry
  const diffGroups = (theirs, ours, diff) => [['theirs', theirs], ['ours', ours], ['diff', diff]].filter(([, l]) => l.length)
    .map(([k, l]) => `<div class="cl-grp"><small class="cl-gh">${sp(GROUP_CAPS[k])} ${bdi(l.length)}</small>${l.map(entryHtml).join('')}</div>`).join('');
  const ok = (inner) => `<span class="cl-ok">${inner}</span>`;
  const ln = (b, small) => `<div class="rep-ln"><b>${b}</b>${small || ''}</div>`;
  // a count and its noun in ONE text node («28 علبة»): the English side turns it into «28 packs» (and «1 pack») by a template
  const stats = (lines, packs) => `${sp(`${lines} ${counted(lines, 'تشغيلة', 'تشغيلات')}`)} · ${sp(`${packs} ${counted(packs, 'علبة', 'علب')}`)}`;

  function invLine(it) {
    const v = it.inv, whole = v.n === v.of && !it.inv_theirs.length && !it.inv_ours.length && !it.inv_diff.length;
    const head = `${sp('الفواتير')} ${ok(`${bdi(v.n)} ${sp('من')} ${bdi(v.of)}`)}${whole ? ' ✓' : ''}`;
    return ln(head, whole ? `<small>${sp('كل فاتورة مطابقة بالرقم والقيمة لفارمافلاي')}</small>` : diffGroups(it.inv_theirs, it.inv_ours, it.inv_diff));
  }
  // «الإشعارات 17 ✓: 15 إكسباير (1,234.567) + 2 مرتجع سليم (510.10 · 304.60)»
  function noticesLine(it) {
    const n = it.notices, bits = [];
    if (n.expiry > 0) bits.push(`${sp(`${n.expiry} إكسباير`)}${it.expiry && it.expiry.total != null ? ` (${money(it.expiry.total)})` : ''}`);
    if (n.other.length) bits.push(`${sp(`${n.other.length} مرتجع سليم`)}${n.other.some((e) => e.value != null) ? ` (${n.other.filter((e) => e.value != null).map((e) => money(e.value)).join(' · ')})` : ''}`);
    return ln(`${sp('الإشعارات')} ${ok(bdi(n.n))}${n.diff.length && it.status !== 'ok' ? '' : ' ✓'}`, bits.length ? `<small>${bits.join(' + ')}</small>` : '');
  }
  function expiryLine(it) {
    const e = it.expiry, st = stats(e.lines, e.packs), claimed = `${sp('في المطالبة:')} ${st}${e.total != null ? ` · ${money(e.total)}` : ''}`;
    if (e.state === 'entered') return ln(`${sp('الإكسباير = مخزن الانتظار')} ${ok(sp('بالظبط'))} ✓`, `<small>${st} · ${sp('نفس الأصناف والعدد')}</small>`);
    if (e.state === 'ready') return ln(`${sp('الإكسباير')}: ${ok(sp('جاهز يتدخل (المخزن مطابق للمطالبة)'))}`, `<small>${st} · ${sp('نفس الأصناف والعدد')}</small>`);
    // what does not match, as the laptop worded it: raw text, never translated
    if (e.state === 'mismatch') return ln(`${sp('الإكسباير مش زي مخزن الانتظار')} ⚠`, `<small>${claimed}</small>${e.problems.map((p) => `<small class="notr cl-prob">${esc(p)}</small>`).join('')}`);
    return ln(`${sp('الإكسباير')}: ${sp('مستني المخزن')}`, `<small>${claimed}</small>`);   // waiting_store ('none' has no line at all)
  }
  const notesHtml = (it) => it.notes.map((n) => noteP(n.t, n.c === 'text' ? `<span class="notr">${esc(n.a.text)}</span>` : sp(esc(cutCode(n.a))))).join('');
  function centerBody(it) {
    const out = [];
    if (it.status === 'incomplete') out.push(noteP('warn', sp(esc(incompleteNote(it)))));
    // the figures are shown only on a row that was worked out (an unread / waiting / incomplete one may carry numbers that are not final: ignored)
    if (figured(it)) {
      const e = it.expiry && it.expiry.state !== 'none' ? it.expiry : null;
      const lines = [it.inv && invLine(it), it.notices && noticesLine(it), e && expiryLine(it)].filter(Boolean);
      if (lines.length) out.push(`<div class="rep-line">${lines.join('')}</div>`);
      // a small difference on a row that matches is a plain note, not a problem
      if (it.notices) for (const d of it.notices.diff) out.push(noteP(it.status === 'ok' ? '' : 'warn', sp(esc(noticeDiff(d)))));
      if (e && e.state === 'entered') out.push(noteP('good', `↩️ ${sp('مرتجع الإكسباير اتدخل:')}${e.no ? ` ${bdi(e.no)}` : ''}${e.total != null ? ` · ${bdi('−' + fmt(e.total))}` : ''}`));
      if (showGap(it.gap)) out.push(noteP('', sp(esc(gapText(it.gap)))));
    }
    out.push(notesHtml(it));
    if (figured(it) && it.disc) out.push(noteP('good', `💰 ${sp(esc(discText(it.disc)))}`));
    return out.join('');
  }
  // the three parts of a statement: the invoices, the returns, the payments; a file that has not come says so instead of «no differences»
  const sumOf = (l) => l.reduce((t, e) => t + e.value, 0);
  const counting = (label, n) => `<small>${sp(label)} ${bdi(n)}</small>`;
  function whInvoices(it) {
    const label = 'الفواتير';
    if (it.files && !it.files.statement) return ln(sp(label), `<small>${sp('كشف الحساب لسه ما وصلش')}</small>`);
    const whole = !it.inv_theirs.length && !it.inv_ours.length && !it.inv_diff.length;
    const head = `${sp(label)}${it.inv ? ` ${ok(`${bdi(it.inv.n)} ${sp('من')} ${bdi(it.inv.of)}`)}` : ''}${whole ? ' ✓' : ''}`;
    const extra = [];
    if (it.inv && it.inv.typos) extra.push(counting('رقمها مكتوب غلط عندنا والقيمة مطابقة:', it.inv.typos));
    if (it.inv && it.inv.later) extra.push(counting('اتدخلت بعد تاريخ الكشف:', it.inv.later));
    if (it.inv_fixed.length) extra.push(`<div class="cl-grp"><small class="cl-gh">${sp('مكررة اتشالت من رصيدك')} ${bdi(it.inv_fixed.length)}</small>${it.inv_fixed.map(entryHtml).join('')}</div>`);
    return ln(head, (whole ? `<small>${sp('مفيش فروق')}</small>` : diffGroups(it.inv_theirs, it.inv_ours, it.inv_diff)) + extra.join(''));
  }
  const retHtml = (e) => `<div class="cl-ent"><span class="notr" dir="auto">${esc(e.name)}</span> · ${[e.date && bdi(shortD(e.date)), e.qty != null && bdi('× ' + fmtQty(e.qty)), money(e.value)].filter(Boolean).join(' · ')}</div>`;
  const pairHtml = (e) => `<div class="cl-ent"><span class="notr" dir="auto">${esc(e.name)}</span> · ${sp('عندهم')} ${e.theirQty != null ? bdi('× ' + fmtQty(e.theirQty)) + ' ' : ''}${money(e.theirs)} · ${sp('عندنا')} ${e.ourQty != null ? bdi('× ' + fmtQty(e.ourQty)) + ' ' : ''}${money(e.ours)}</div>`;
  const fmtQty = (q) => String(Math.round(q * 100) / 100);
  // one folding group with how many and how much; closed, the long lists do not fill the phone
  const fold = (it, key, rows, total, lineHtml) => (rows.length ? `<details class="cl-more"><summary><span>${RET_CAPS[key]}</span> ${bdi(rows.length)}${total != null ? ` · ${money(total)}` : ''}</summary>${rows.map(lineHtml).join('')}</details>` : '');
  function whReturns(it) {
    const label = 'المرتجعات', r = it.ret;
    if (!r || !r.has) {
      const totals = r && r.theirs != null && r.ours != null ? `<small>${sp('عندهم')} ${money(r.theirs)} · ${sp('عندنا')} ${money(r.ours)}</small>` : '';
      return ln(sp(label), `<small>${sp('بيان المرتجعات لسه ما وصلش')}</small>${totals}`);
    }
    const recent = it.notCredited.filter((e) => e.recent), old = it.notCredited.filter((e) => !e.recent);
    const groups = fold(it, 'old', old, sumOf(old), retHtml) + fold(it, 'recent', recent, sumOf(recent), retHtml) + fold(it, 'theyOnly', it.theyOnly, sumOf(it.theyOnly), retHtml) + fold(it, 'pairs', it.pairs, null, pairHtml);
    return groups ? ln(sp(label), groups) : ln(`${sp(label)} ✓`, `<small>${sp('مفيش فروق')}</small>`);
  }
  function whPayments(it) {
    const label = 'المدفوعات', p = it.pay;
    if (!p) return ln(sp(label), `<small>${sp('كشف الحساب لسه ما وصلش')}</small>`);
    if (Math.abs(p.theirs - p.ours) <= 1) return ln(`${sp(label)} ✓`, `<small>${sp('مفيش فروق')} · ${money(p.ours)}</small>`);
    return ln(`${sp(label)} ⚠`, `<small>${sp('عندهم')} ${money(p.theirs)} · ${sp('عندنا')} ${money(p.ours)}</small>`);
  }
  function whBridge(it) {
    if (!it.bridge.length) return '';
    const label = Object.fromEntries(BRIDGE);
    return ln(sp('الفرق جاي من'), it.bridge.map((e) => `<div class="cl-ent">${sp(label[e.k])} · ${bdi((e.v > 0 ? '+' : '−') + fmt(Math.abs(e.v)))}</div>`).join(''));
  }
  function warehouseBody(it) {
    const out = [], worked = it.status !== 'waiting' && it.status !== 'unread';
    if (it.status === 'incomplete') out.push(noteP('warn', sp(esc(incompleteNote(it)))));
    if (worked) out.push(`<div class="rep-line">${whInvoices(it)}${whReturns(it)}${whPayments(it)}${whBridge(it)}</div>`);
    out.push(notesHtml(it));
    if (worked) out.push(noteP('', sp(REVIEW_ONLY)));
    return out.join('');
  }
  const bodyHtml = (it) => (it.kind === 'center' ? centerBody(it) : warehouseBody(it));
  function periodHtml(it) {
    const word = it.kind === 'center' ? 'مطالبة' : 'كشف';
    if (it.from && it.to) return `<span>${sp(word)} ${bdi(shortD(it.from))} ← ${bdi(shortD(it.to))}</span>`;
    return it.status === 'waiting' ? sp(it.kind === 'center' ? 'المطالبة الجاية' : 'الكشف الجاي') : '';
  }
  function filesHtml(it) {
    const f = it.files;
    if (!f || (!f.statement && !f.returns)) return '';
    return sp(f.statement && f.returns ? 'كشف حساب + بيان مرتجعات' : f.statement ? 'كشف حساب' : 'بيان مرتجعات');
  }
  // the left of the closed row: a claim's net total and its pages; a statement's difference and the two balances
  function leftHtml(it) {
    if (it.kind === 'center') {
      if (it.net == null || !figured(it)) return '<span class="rep-t"><b>—</b></span>';
      const pc = pagesChip(it.pages);
      return `<span class="rep-t"><b>${money(it.net)}</b>${pc ? `<small class="rep-chip ${pc.cls}">${esc(pc.text)}</small>` : ''}</span>`;
    }
    const b = it.bal, d = balDiff(b);
    if (!b || it.status === 'waiting' || it.status === 'unread') return '<span class="rep-t"><b>—</b></span>';
    const head = d == null ? '<b>—</b>' : Math.abs(d) < 0.005 ? `<b>${ok(sp('✓ متطابق'))}</b>` : `<b>${sp('فرق')} ${money(Math.abs(d))}</b>`;
    return `<span class="rep-t cl-bal">${head}${b.theirs != null ? `<small>${sp('رصيدهم')} ${money(b.theirs)}</small>` : ''}${b.ours != null ? `<small>${sp('رصيدنا')} ${money(b.ours)}</small>` : ''}</span>`;
  }
  function rowHtml(it, isOpen) {
    const chip = statusChip(it), body = bodyHtml(it), name = esc(it.company) + (it.card && it.card !== it.company ? ' · ' + esc(it.card) : '');
    const head = `<span class="rep-h"><b class="notr" dir="auto">${name}</b><small>${periodHtml(it)}${filesHtml(it)}<span class="rep-chip${chip.cls ? ' ' + chip.cls : ''}">${esc(chip.text)}</span></small></span>`;
    const left = leftHtml(it);
    if (!body) return `<div class="rep-inv cl-row cl-flat" data-cl="${esc(it.id)}"><div class="cl-sum">${head}${left}</div></div>`;
    return `<details class="rep-inv cl-row" data-cl="${esc(it.id)}"${isOpen ? ' open' : ''}><summary>${head}${left}</summary>${body}</details>`;
  }
  // the whole page under the title: the filter, a caption and the rows of each kind, and when the laptop last looked
  function mainHtml(data, filter, opened) {
    const seg = `<div class="cl-seg" role="group">${FILTERS.map(([k, label]) => `<button type="button" class="dy-chip${k === filter ? ' on' : ''}" data-cl-f="${k}" aria-pressed="${k === filter}">${label}</button>`).join('')}</div>`;
    const shown = inView(data.items, filter);
    const groups = ['center', 'warehouse'].map((k) => {
      const rows = shown.filter((it) => it.kind === k);
      return rows.length ? `<h3 class="cl-cap">${CAPTIONS[k]}</h3>${rows.map((it) => rowHtml(it, opened.has(it.id))).join('')}` : '';
    }).join('');
    const s = stampOf(data.dataAt || data.items.map((it) => it.at).sort().pop());
    return seg + (groups || `<p class="hint">${NONE_HERE}</p>`) + (s ? `<div class="cl-stamp"><span>آخر مراجعة</span> ${bdi(s.d)} ${bdi(s.t)}</div>` : '');
  }

  const WORDS = ['🧾 مطالبات وكشوف الشركات', 'تحديث', EMPTY, NONE_HERE, REVIEW_ONLY, ...FILTERS.map((f) => f[1]), ...Object.values(CAPTIONS), ...Object.values(GROUP_CAPS),
    '✓ مطابقة', '⚠ فيها فروق', '⏳ مستنية الصور في الجروب', '⏳ مستنية الكشف في الجروب', '⏳ بتتقرا', ...Object.values(UNREAD), '⚠ المطالبة ناقصة', '⚠ الكشف ناقص',
    '⚠ صفحة 2 ناقصة', '⚠ صفحات 2, 4 ناقصة', '⚠ 5 صفحات ناقصة', '4 من 4 صفحات', '3 من 12 صفحة', '1 من 1 صفحة',
    'ما اتحسبتش لسه. ابعت صفحة 2 في الجروب وهكمّل لوحدي.', 'ما اتحسبتش لسه. ابعت صفحات 2, 4 في الجروب وهكمّل لوحدي.',
    'ما اتحسبتش لسه. ابعت الصفحات الناقصة في الجروب وهكمّل لوحدي.', 'ما اتحسبتش لسه. ابعت الملفات الناقصة في الجروب وهكمّل لوحدي.', 
    'مطالبة', 'كشف', 'المطالبة الجاية', 'الكشف الجاي', 'كشف حساب + بيان مرتجعات', 'كشف حساب', 'بيان مرتجعات', 'رصيدهم', 'رصيدنا', 'فرق', '✓ متطابق',
    'الفواتير', 'المرتجعات', 'المدفوعات', 'من', 'كل فاتورة مطابقة بالرقم والقيمة لفارمافلاي', 'مفيش فروق', 'كشف الحساب لسه ما وصلش', 'بيان المرتجعات لسه ما وصلش',
    'الإشعارات', '15 إكسباير', '2 مرتجع سليم', 'الإكسباير', 'الإكسباير = مخزن الانتظار', 'بالظبط', 'الإكسباير مش زي مخزن الانتظار', 'في المطالبة:', 'نفس الأصناف والعدد',
    'جاهز يتدخل (المخزن مطابق للمطالبة)', 'مستني المخزن', '16 تشغيلة', '5 تشغيلات', '28 علبة', '5 علب',
    'مرتجع الإكسباير اتدخل:', 'آخر مراجعة', ...Object.values(RET_CAPS), ...BRIDGE.map((b) => b[1]), 'الفرق جاي من', 'رقمها مكتوب غلط عندنا والقيمة مطابقة:', 'اتدخلت بعد تاريخ الكشف:', 'مكررة اتشالت من رصيدك', 'عندهم', 'عندنا',
    // the sentences with figures inside, filled with an example so the test finds their English
    cutCode({ no: '', date: '2026-10-21', value: 483.5 }), cutCode({ no: '10/26/8823', date: '', value: null }), noticeDiff({ no: '8800000001', theirs: 510.1, ours: 510.14 }), noticeDiff({ no: '8800000001', theirs: 510.1, ours: null }), noticeDiff({ no: '8800000001', theirs: null, ours: 510.1 }), noticeDiff({ no: '8800000001', theirs: null, ours: null }),
    gapText(0.04), discText({ by: '2026-12-03', online: 49000.907, saved: 900.936 }), discText({ by: '2026-12-03', online: 49000.907, saved: null })];
  const api = { WORDS, FILTERS, CAPTIONS, STATUSES, EXPIRY_STATES, EMPTY, REVIEW_ONLY, parse, parseItem, fmt, counted, missingPages, pagesComplete, pagesChip, missingChip, incompleteNote, statusChip,
    cutCode, noticeDiff, gapText, discText, showGap, balDiff, stampOf, inView, rowHtml, bodyHtml, leftHtml, mainHtml };
  root.AskerClaimsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  let data = null, filter = 'all', opened = new Set(), seq = 0, loading = false;   // the filter and the open rows are kept in memory only
  async function download(path) {
    if (!db()) return null;
    try {
      const { data: blob, error } = await db().storage.from('asker-private').download(path);
      if (error && /not.?found/i.test(error.message || '')) return {};   // no file on the server: said so; null = the net, and the page keeps what it has
      return error || !blob ? null : JSON.parse(await blob.text());
    } catch (e) { return null; }
  }
  function draw() {
    const main = $('claimsMain');
    if (!main) return;
    main.innerHTML = data ? mainHtml(data, filter, opened) : loading ? '' : `<p class="hint">${EMPTY}</p>`;
  }
  async function open() {
    bind();
    const mine = ++seq;
    loading = !data; draw();
    const o = await download('claims/claims.json');
    if (mine !== seq) return;
    loading = false; data = o ? parse(o) : data; draw();   // a refresh the net cut keeps what is on the screen
  }
  function bind() {
    const p = $('claimsPanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    p.addEventListener('click', (e) => {
      const b = e.target.closest ? e.target.closest('[data-cl-f]') : null;
      if (b && FILTERS.some((f) => f[0] === b.dataset.clF)) { filter = b.dataset.clF; draw(); }
    });
    // a row opens and closes by itself; the page only remembers which, so a new drawing (the filter, the refresh) keeps them as they were. «toggle» does not bubble: caught on the way down
    p.addEventListener('toggle', (e) => {
      const d = e.target;
      if (d && d.matches && d.matches('details[data-cl]')) { if (d.open) opened.add(d.dataset.cl); else opened.delete(d.dataset.cl); }
    }, true);
    $('claimsRefresh')?.addEventListener('click', () => { open(); });
  }
  root.AskerClaims = { open };
})(typeof window === 'undefined' ? globalThis : window);
