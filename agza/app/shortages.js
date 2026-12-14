/* أجزا (2026-12-08): «تقرير النواقص» Ctrl+F3 = نسخة من «مولد تقرير النواقص» في فارما فلاي (PHARMAFLY_OPERATIONS.md قسم 5)،
   بعد كلامه: «فين النواقص العامة، وفين نواقص كل الشركات، وفين الحقائب … وازاي هعلم امر الشراء زي ما بعلمه في فارما فلاي».
   المولد: «لكل الشركات الموردة» (متعلّم لوحده) / «لشركة معينة» / «حقيبة شركة» (الحقائب وعدد أصنافها) / «النواقص العامة»،
     «مع اختيار فئة الصنف»، و«اظهار النواقص [F2]» و«خيارات تقرير النواقص» (أيام دراسة المبيعات، الناقص أقل من استهلاك كام يوم،
     المطلوب يغطي كام يوم: 30 / 15 / 15 من الأول) و«خروج».
   التقرير بأعمدة فارما فلاي (من إكسيله): الكود، الاسم، المطلوب، ط، السعر، الموجود، المتوسط، المورد، ملاحظات، ن، اخر شراء، نسبة خصم اخر شراء.
     الضغط على عنوان العمود بيرتّب («الموجود»: الأصفار فوق، والتانية الأكبر فوق). كل سطر 3 مربعات:
     ✕ اليمين = يتشال من النواقص نهائي بعد سؤال (المالك بس) · ط = تعليم للتحويل · ن = لما التقرير يتقفل يروح «النواقص العامة».
     لما يتعلّم «ط»: «الى حقيبة مورد» (اختيار المورد بالاختصار)، «الى النواقص العادية» (تقرير الحقيبة)، «تحويل الى امر شراء»،
     والتحويل بيقفل التقرير من غير رسالة زي فارما فلاي. وفوقهم «طباعة التقرير» و«الى اكسيل» و«خروج».
   لمستنا: صورة الصنف جنب اسمه، وخانة «دوّر في التقرير» بـ 🎤، و«المطلوب» بيتعدّل في أمر الشراء قبل الحفظ.
   (2026-12-11) «لكل الشركات الموردة لاخر: 1 يوم … شهر، غير محدد» (ReorderDaysLimit: محفوظة على الجهاز) = الصنف «ناقص من» جوه المدة،
     و«تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة» بسؤاله وعدده، و«أعمدة أكتر» (ناقص من، الحد الأدنى والأقصى، حجم الطلب،
     آخر وقت طلب، فى المخزن الافتراضى) من استعلام فارما فلاي.
   (2026-12-12) «معاملة الاصناف اللتى طلبت ولم تصل» فى الخيارات (chkOldReordered): الصنف اللي اتعمله أمر شراء وعدّى عليه كام يوم
     من غير فاتورة شراء بيتعلّم «طلبت ولم تصل» فى «ملاحظات» ويطلع فوق، وعددهم فى السطر اللي فوق التقرير.
   الدفتر: ph.shortage_lists / shortages / shortage_move / shortage_general / shortage_remove / shortage_po / shortage_options(_save) / shortage_old_to_general. فارما فلاي مابيتلمسش. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;
  const LISTS = { all: 'نواقص كل الشركات', vendor: 'لشركة معينة', bag: 'حقيبة شركة', general: 'النواقص العامة' };
  // «لاخر» زي قايمة فارما فلاي (DurationCombo)، و«غير محدد» = من غير مدة
  const DAYS = [[1, '1 يوم'], [2, '2 يوم'], [3, '3 ايام'], [5, '5 ايام'], [7, 'اسبوع'], [10, '10 ايام'], [14, 'اسبوعين'], [21, '21 يوم'], [30, 'شهر']];
  const daysName = (d) => ((DAYS.find((x) => x[0] === d) || [])[1] || '');
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch (e) { /* مفيش تخزين */ } } };
  const savedDays = () => { const d = Number(store.get('agza.shortDays')); return daysName(d) ? d : null; };
  let ui = null;
  let st = null;        // الشاشة المفتوحة: { kind: 'shortgen' | 'shortrep', pops, busy, ... }
  let last = null;      // آخر اختيار في المولد: { list, id, name, cat, catOn } (بيفضل لحد ما الصفحة تتقفل)
  let xlLib = null;

  const esc = (s) => ui.esc(s);
  const role = () => (ui && ui.session && ui.session.role) || '';
  const owner = () => role() === 'owner';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === st.kind; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#shMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const btn = (act, label, cls, kbd) => '<button type="button" class="it-btn' + (cls ? ' ' + cls : '') + '" data-act="' + act + '">' + label + (kbd ? ' <kbd dir="ltr">' + kbd + '</kbd>' : '') + '</button>';
  const qty = (n) => (n == null || n === '' ? '' : String(Math.round(Number(n) * 10) / 10));
  const money = (n) => (n == null ? '' : Number(n).toFixed(2));
  const pct = (n) => (n == null ? '' : qty(n) + '%');
  const dmy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || ''); };
  // وقت بساعة الجهاز: «ناقص من» و«آخر وقت طلب»
  const when = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const fold = (s) => (window.AskerFuzzy ? window.AskerFuzzy.fold(String(s || '')) : String(s || '').toLowerCase());
  const msg = '<p id="shMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div>';
  // السطر المتعلّم يبان من غير ما الجدول يتسحب بالعرض (على الموبايل كان بيخبّي الكود والاسم)
  const near = (el, box) => { if (!el) return; const x = box ? box.scrollLeft : 0; el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (box) box.scrollLeft = x; };

  // ------------------------------------------------------------------ الشبابيك الصغيرة (زي أدوات)
  function popup(title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '"><div class="sa-popbar"><b dir="auto">' + esc(title) +
      '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { shade, key: null, q: (s) => shade.querySelector(s) };
    // p.guard: «خروج» / Esc بيسأل الأول (لو رجّع true يبقى سأل وماتقفلش)
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]') && !(p.guard && p.guard())) close(p); });
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    st.pops.splice(i, 1);
    p.shade.remove();
    if (p.onClose) p.onClose();
    if (st.home) st.home();
  }
  function ask(text, yes, yesLabel, noLabel) {
    const p = popup('تأكيد', '<p class="sa-qtext" dir="auto">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>' + (yesLabel || 'موافق') +
      '</button><button type="button" class="it-btn it-soft" data-close data-no>' + (noLabel || 'No') + '</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); yes(); };
    // «نعم» عليها المؤشر (طلبه 2026-12-14: «يجي متحفز اوتوماتيك على نعم»)، وY / N زي باقي البرنامج، وEsc = لا
    y.focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }

  // «اختيار المورد»: Short | Vendor Name | ID (والحقائب بعدد أصنافها). الكتابة بتدوّر بالاختصار الأول، و Enter = «اختيار»
  let sups = null;
  const loadSups = () => (sups ? Promise.resolve(sups) : ui.call('/suppliers?select=id,legacy_id,short,name&active=eq.true&order=name.asc&limit=3000').then((r) => { sups = r || []; return sups; }));
  function pickSupplier(title, rows, withCount, done) {
    const p = popup(title, '<div class="mic-row"><label class="sa-f"><span>الاختصار أو الاسم</span><input data-find type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' +
      M.mic('.sa-pop input[data-find]', 'قول اسم المورد') + '</div>' +
      '<div class="sh-pick sa-list" tabindex="-1"><table><thead><tr><th>الاختصار</th><th>اسم المورد</th><th>الكود</th>' + (withCount ? '<th>الأصناف</th>' : '') + '</tr></thead><tbody></tbody></table></div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>اختيار</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const box = p.q('[data-find]'), body = p.q('tbody');
    let list = rows, sel = 0;
    const draw = () => {
      sel = clamp(sel, 0, Math.max(0, list.length - 1));
      body.innerHTML = list.slice(0, 400).map((r, i) => '<tr data-k="' + i + '"' + (i === sel ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.short || '') + '</td><td dir="auto">' + esc(r.name) +
        '</td><td dir="ltr">' + esc(r.legacy_id || r.id) + '</td>' + (withCount ? '<td>' + esc(r.n) + '</td>' : '') + '</tr>').join('') +
        (list.length > 400 ? '<tr class="sa-more"><td colspan="4" class="ag-muted">فيه موردين تانيين: اكتب حروف أكتر من الاسم أو الكود</td></tr>' : '') ||
        '<tr><td class="sc-empty" colspan="4">مفيش مورد بالاسم ده</td></tr>';
      near(body.querySelector('tr.on'), p.q('.sh-pick'));
    };
    const find = () => {
      const t = box.value.trim().toUpperCase(), f = fold(box.value);
      if (!t) { list = rows; sel = 0; draw(); return; }
      const starts = rows.filter((r) => (r.short || '').toUpperCase().startsWith(t));
      const has = rows.filter((r) => starts.indexOf(r) < 0 && (fold(r.name).indexOf(f) >= 0 || (r.short || '').toUpperCase().indexOf(t) >= 0 || String(r.legacy_id || '') === t));
      list = starts.sort((a, b) => (a.short || '').length - (b.short || '').length).concat(has);
      if (!list.length) list = M.soundNames(box.value, rows, (x) => x.name, 12);
      sel = 0; draw();
    };
    const ok = () => {
      const r = list[sel];
      if (!r) { p.q('.sa-err').textContent = 'اختار مورد'; return; }
      close(p); done(r);
    };
    box.addEventListener('input', find);
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { sel = Number(tr.getAttribute('data-k')); draw(); } });
    body.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-k]')) ok(); });
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel += e.key === 'ArrowDown' ? 1 : -1; draw(); return true; }
      if (e.key === 'PageDown' || e.key === 'PageUp') { sel += e.key === 'PageDown' ? 10 : -10; draw(); return true; }
      if (e.key === 'Enter' && !e.target.closest('button')) { ok(); return true; }
      return false;
    };
    draw();
    box.focus();
  }

  // ------------------------------------------------------------------ «مولد تقرير النواقص»
  function generator(u, note) {
    ui = u;
    const cur = last || { list: 'all', id: null, name: '', cat: '', catOn: false, days: savedDays() };
    const radio = (v) => '<label class="rp-check"><input type="radio" name="shList" value="' + v + '"' + (cur.list === v ? ' checked' : '') + '><span>' +
      (v === 'all' ? 'لكل الشركات الموردة' : LISTS[v]) + '</span></label>';
    st = { kind: 'shortgen', pops: [], busy: false, cur: cur, lists: null, cats: null };
    const my = st;
    u.openWindow('مولد تقرير النواقص', '<div class="sh-gen">' +
      '<fieldset class="rp-box sh-kinds">' + radio('all') +
        '<label class="sh-days"><span>لاخر</span><select id="shDays" aria-label="المدة"' + (cur.list === 'all' ? '' : ' disabled') + '>' +
        DAYS.map((d) => '<option value="' + d[0] + '"' + (cur.days === d[0] ? ' selected' : '') + '>' + d[1] + '</option>').join('') +
        '<option value=""' + (cur.days ? '' : ' selected') + '>غير محدد</option></select></label>' + radio('vendor') + '<p class="sh-chosen" data-for="vendor"></p>' + radio('bag') + '<p class="sh-chosen" data-for="bag"></p>' + radio('general') + '</fieldset>' +
      '<div class="rp-box sh-cat"><label class="rp-check"><input type="checkbox" id="shCatOn"' + (cur.catOn ? ' checked' : '') + '><span>مع اختيار فئة الصنف</span></label>' +
      '<select id="shCat" aria-label="فئة الصنف"' + (cur.catOn ? '' : ' disabled') + '><option value="">…</option></select></div>' +
      '<div class="rp-box"><label class="rp-check"><input type="checkbox" id="shOnlyDef"' + (cur.onlyDef ? ' checked' : '') + '><span>تقرير نواقص المخزن الأفتراضى ولها رصيد فى مخازن اخرى</span></label></div>' +
      '<div class="tl-acts">' + btn('show', 'اظهار النواقص', '', 'F2') + btn('opts', 'خيارات تقرير النواقص', 'it-soft') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div></div>' + msg, 'shortgen');
    const chosen = () => {
      ['vendor', 'bag'].forEach((k) => {
        const el = $q('.sh-chosen[data-for="' + k + '"]');
        if (el) el.textContent = cur.list === k && cur.name ? cur.name : '';
      });
    };
    const pick = (k) => {
      if (k === 'bag') {
        const go = () => pickSupplier('اختيار المورد', my.lists.bags, true, (r) => { cur.list = 'bag'; cur.id = r.id; cur.name = r.name + ' (' + r.n + ')'; chosen(); show(); });
        if (my.lists) go(); else rpc('shortage_lists').then((l) => { if (st !== my) return; my.lists = l || { bags: [] }; go(); }).catch(fail);
      } else if (k === 'vendor') {
        loadSups().then((rows) => { if (st !== my) return; pickSupplier('اختيار المورد', rows, false, (r) => { cur.list = 'vendor'; cur.id = r.id; cur.name = r.name; chosen(); }); }).catch(fail);
      }
    };
    const show = () => {
      const k = (($q('input[name="shList"]:checked') || {}).value) || 'all';
      if ((k === 'vendor' || k === 'bag') && !(cur.list === k && cur.id)) { pick(k); return; }
      cur.list = k;
      cur.catOn = !!($q('#shCatOn') || {}).checked;
      cur.cat = cur.catOn ? (($q('#shCat') || {}).value || '') : '';
      if (cur.catOn && !cur.cat) { say('اختار فئة الصنف', 'ag-err'); return; }
      cur.catName = cur.cat ? $q('#shCat').selectedOptions[0].textContent : '';
      cur.onlyDef = !!($q('#shOnlyDef') || {}).checked;
      if (k === 'all') { cur.days = Number(($q('#shDays') || {}).value) || null; store.set('agza.shortDays', cur.days); }
      last = cur;
      report(u, cur);
    };
    my.home = () => { const a = $q('input[name="shList"]:checked'); if (a && !my.pops.length) a.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) { const a = b.getAttribute('data-act'); if (a === 'exit') u.closeWindow(); else if (a === 'show') show(); else if (a === 'opts') options(my); }
    };
    my.keys = (e) => {
      if (e.key === 'F2' || (e.key === 'Enter' && !(e.target.closest && e.target.closest('button, select')))) { show(); return true; }
      return false;
    };
    const root = $q('.sh-gen');
    root.addEventListener('click', (e) => { if (st === my && mine()) my.click(e); });
    root.addEventListener('change', (e) => {
      if (st !== my) return;
      if (e.target.id === 'shCatOn') { $q('#shCat').disabled = !e.target.checked; if (e.target.checked) $q('#shCat').focus(); }
      if (e.target.name === 'shList') { say(''); $q('#shDays').disabled = e.target.value !== 'all'; if (e.target.value === 'vendor' || e.target.value === 'bag') pick(e.target.value); }
    });
    chosen();
    if (note) say(note, 'ag-ok');
    my.home();
    ui.call('/categories?select=id,name_ar&active=eq.true&order=name_ar.asc').then((rows) => {
      if (st !== my) return;
      my.cats = rows || [];
      const s = $q('#shCat');
      if (s) s.innerHTML = '<option value="">اختار الفئة</option>' + my.cats.map((c) => '<option value="' + c.id + '"' + (String(c.id) === String(cur.cat) ? ' selected' : '') + '>' + esc(c.name_ar) + '</option>').join('');
    }).catch(() => { /* من غير فئات: الاختيار ده بس اللي مش شغال */ });
  }

  // «خيارات النواقص» زي فارما فلاي (frmReorderOptions): نفس أسئلته، والحفظ للمالك والمدير
  function options(my) {
    rpc('shortage_options').then((o) => {
      if (st !== my || !mine() || !o) return;
      const ro = !o.can_save;
      const f = (k, text) => '<label class="sa-f sh-opt"><span>' + text + '</span><input data-o="' + k + '" type="text" inputmode="numeric" dir="ltr" maxlength="3" value="' + esc(o[k]) + '"' + (ro ? ' disabled' : '') + '></label>';
      const p = popup('خيارات النواقص',
        f('sales_days', 'هذا التقرير يقوم بدراسة استهلاك المنشأة للأصناف الناقصة - كم عدد أيام المبيعات التى يجب ان يدرسها هذا التقرير؟') +
        f('shelf_days', 'هذا التقرير يعتبر ان الأصناف الناقصة هى الأصناف التى تقل كميتها بالمنشأة عن استهلاك مدة معينة - كم عدد أيام هذه المدة؟') +
        f('stock_days', 'هذا التقرير يقترح الكميات المطلوبة لتغطية المنشأة لمدة معينة - كم عدد أيام هذه المدة التى يجب ان يعتبرها النظام؟') +
        // chkOldReordered: الصنف اللي اتعمله أمر شراء وعدّى عليه المدة دي من غير فاتورة شرا بيتعلّم «طلبت ولم تصل» ويطلع فوق
        '<label class="rp-check sh-late-on"><input type="checkbox" data-late' + (o.late_on ? ' checked' : '') + (ro ? ' disabled' : '') + '><span>معاملة الاصناف اللتى طلبت ولم تصل: تتعلّم «طلبت ولم تصل» وتطلع فوق التقرير عشان تتطلب تانى</span></label>' +
        '<label class="sa-f sh-opt"><span>الصنف يبقى «طلبت ولم تصل» لو عدّى على أمر الشراء بتاعه كام يوم من غير فاتورة شراء؟</span><input data-ld type="text" inputmode="numeric" dir="ltr" maxlength="2" value="' + esc(o.late_days == null ? 3 : o.late_days) + '"' + (ro || !o.late_on ? ' disabled' : '') + '></label>' +
        (ro ? '<p class="ag-muted sh-opt-ro">تغيير الخيارات للمالك أو المدير</p>' : '') +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts">' + (ro ? '' : '<button type="button" class="it-btn" data-ok>حفظ</button>') +
        '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      const err = (t) => { p.q('.sa-err').textContent = t || ''; };
      p.shade.addEventListener('input', () => err(''));
      const late = p.q('[data-late]'), ld = p.q('[data-ld]');
      if (!ro) late.onchange = () => { ld.disabled = !late.checked; };
      const digits = (x) => String(x).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
      const save = () => {
        const v = {};
        let bad = '';
        p.shade.querySelectorAll('[data-o]').forEach((i) => {
          const t = digits(i.value);
          if (!/^\d{1,3}$/.test(t) || Number(t) < 1 || Number(t) > 365) bad = bad || 'عدد الأيام من 1 لـ 365';
          v[i.getAttribute('data-o')] = Number(t);
        });
        v.late_on = late.checked;
        const t = digits(ld.value);
        if (!/^\d{1,2}$/.test(t) || Number(t) < 1 || Number(t) > 60) bad = bad || 'أيام «طلبت ولم تصل» من 1 لـ 60';
        v.late_days = Number(t);
        if (bad) { err(bad); return; }
        rpc('shortage_options_save', { p: v }).then(() => { if (st !== my) return; close(p); say('اتحفظت خيارات تقرير النواقص', 'ag-ok'); }).catch((e) => err(e.message));
      };
      if (!ro) p.q('[data-ok]').onclick = save;
      p.key = (e) => { if (e.key === 'Enter' && !ro && !(e.target.closest && e.target.closest('button'))) { save(); return true; } return false; };
      (ro ? p.q('[data-close]') : p.q('[data-o]')).focus();
    }).catch(fail);
  }

  // ------------------------------------------------------------------ التقرير
  // الأعمدة بترتيب فارما فلاي (من اليمين): ✕ الكود الاسم المطلوب ط السعر الموجود المتوسط المورد ملاحظات ن اخر شراء نسبة خصم اخر شراء
  const COLS = [
    { k: 'code', h: 'الكود', t: 'n' }, { k: 'name', h: 'الاسم', t: 's' }, { k: 'need', h: 'المطلوب', t: 'n' }, { k: 'mark', h: 'ط', box: 1 },
    { k: 'price', h: 'السعر', t: 'n' }, { k: 'have', h: 'الموجود', t: 'n' }, { k: 'avg', h: 'المتوسط', t: 'n' }, { k: 'supplier', h: 'المورد', t: 's' },
    { k: 'note', h: 'ملاحظات', t: 's' }, { k: 'gen', h: 'ن', box: 1 }, { k: 'last_supplier', h: 'اخر شراء', t: 's' }, { k: 'last_discount', h: 'نسبة خصم اخر شراء', t: 'n' }];
  // «أعمدة أكتر»: من استعلام فارما فلاي (مش في إكسيله)؛ «فى المخزن الافتراضى» مش محتاجها لما «الموجود» نفسه المخزن الافتراضى
  const MORE = [{ k: 'since', h: 'ناقص من', t: 'd' }, { k: 'min', h: 'الحد الأدنى', t: 'n' }, { k: 'max', h: 'الحد الأقصى', t: 'n' }, { k: 'order_size', h: 'حجم الطلب', t: 'n' },
    { k: 'last_order', h: 'آخر وقت طلب', t: 'd' }, { k: 'in_default', h: 'فى المخزن الافتراضى', t: 'n' }];
  const LATE = 'طلبت ولم تصل';
  const cellText = (r, k) => (k === 'note' ? [r.late ? LATE : '', r.note || ''].filter(Boolean).join(' · ') : k === 'price' ? money(r.price) : k === 'last_discount' ? pct(r.last_discount) : k === 'since' || k === 'last_order' ? when(r[k])
    : (k === 'min' || k === 'max' || k === 'order_size') && !Number(r[k]) ? ''   // مش متحدد في كارت الصنف
    : k === 'need' || k === 'have' || k === 'avg' || k === 'other' || k === 'min' || k === 'max' || k === 'order_size' || k === 'in_default' ? qty(r[k]) : String(r[k] == null ? '' : r[k]));
  // «المخزن الافتراضى ولها رصيد فى مخازن اخرى»: «الموجود» = المخزن الافتراضى، وجنبه رصيد المخازن التانية
  const colsFor = (cur, more) => (cur.onlyDef ? COLS.reduce((a, c) => a.concat(c.k === 'have' ? [c, { k: 'other', h: 'فى مخازن اخرى', t: 'n' }] : [c]), []) : COLS)
    .concat(more ? MORE.filter((c) => !(cur.onlyDef && c.k === 'in_default')) : []);

  function report(u, cur) {
    ui = u;
    const title = cur.list === 'all' ? LISTS.all : cur.list === 'general' ? LISTS.general : cur.list === 'bag' ? 'حقيبة ' + cur.name.replace(/ \(\d+\)$/, '') : cur.name;
    const days = cur.list === 'all' ? cur.days || null : null;
    st = { kind: 'shortrep', pops: [], busy: false, cur: cur, rows: null, view: [], sel: 0, mark: new Set(), gen: new Map(), sort: null, find: '', day: '', notes: [], old: null, late: 0, lateDays: 3, more: store.get('agza.shortMore') === '1' };
    const my = st;
    let COLS = colsFor(cur, my.more);
    u.openWindow('تقرير النواقص · ' + title + (days ? ' · لاخر ' + daysName(days) : '') + (cur.onlyDef ? ' · المخزن الافتراضى' : ''), '<div class="sh-rep">' +
      '<div class="sh-head"><p class="sh-info ag-muted"></p><div class="mic-row sh-find"><input id="shFind" type="text" dir="auto" autocomplete="off" placeholder="دوّر في التقرير: اسم أو كود" aria-label="دوّر في التقرير">' +
        M.mic('#shFind', 'قول اسم الصنف') + '</div><label class="rp-check sh-more"><input type="checkbox" id="shMore"' + (my.more ? ' checked' : '') + '><span>أعمدة أكتر</span></label></div>' +
      '<div class="sh-grid sa-list" tabindex="0"><table><thead><tr></tr></thead><tbody></tbody></table></div>' +
      '<div class="tl-acts sh-acts"><span class="sh-ops">' + btn('bag', 'الى حقيبة مورد') + (cur.list === 'bag' ? btn('normal', 'الى النواقص العادية') : '') + btn('po', 'تحويل الى امر شراء') + '</span>' +
        '<span class="sh-count ag-muted"></span>' + (cur.list === 'all' ? btn('old', 'تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة', 'it-soft tl-gap') : '') +
        btn('stores', 'ارصدة الصنف بكل المخازن', 'it-soft' + (cur.list === 'all' ? '' : ' tl-gap')) + btn('print', 'طباعة التقرير', 'it-soft') + btn('excel', 'الى اكسيل', 'it-soft') + btn('exit', 'خروج', 'it-soft') + '</div></div>' + msg, 'shortrep');
    const body = $q('.sh-grid tbody');
    const here = () => my.view[my.sel] || null;
    const info = () => {
      const el = $q('.sh-info');
      if (!el) return;
      el.innerHTML = (my.rows ? '<b>' + my.rows.length + '</b> صنف' : 'بجيب النواقص…') + (my.day ? ' · الداتا لحد <bdi dir="ltr">' + esc(dmy(my.day)) + '</bdi>' : '') +
        (days ? ' · لاخر ' + esc(daysName(days)) : '') + (my.late ? ' · <b class="sh-late">' + my.late + '</b> ' + LATE + ' (اتطلبت من اكتر من ' + my.lateDays + ' ايام ومفيش فاتورة: فوق)' : '') + (cur.catName ? ' · فئة ' + esc(cur.catName) : '') + (cur.onlyDef ? ' · الموجود = المخزن الافتراضى، واللي عليه رصيد فى مخازن اخرى بس' : '') + (my.notes.length ? ' · ملاحظات التقرير: ' + esc(my.notes.join(' · ')) : '');
      const n = my.mark.size;
      $q('.sh-ops').classList.toggle('hidden', !n);
      $q('.sh-count').textContent = n ? n + ' معلّم' : '';
      // عدد اللي «ناقص من» قبل المدة: على الزرار نفسه
      const ob = $q('.sh-acts [data-act="old"]');
      if (ob) ob.textContent = 'تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة' + (my.old ? ' (' + my.old + ')' : '');
    };
    const head = () => {
      $q('.sh-grid thead tr').innerHTML = '<th class="sh-x" title="يشيل الصنف من النواقص نهائي (المالك بس)">✕</th>' +
        COLS.map((c) => '<th' + (c.box ? ' class="sh-box"' : ' data-sort="' + c.k + '"') + '>' + c.h + '</th>').join('');
    };
    const rowHtml = (r, i) => {
      const g = my.gen.has(r.code) ? my.gen.get(r.code) : !!r.general;
      return '<tr data-k="' + i + '" class="' + (i === my.sel ? 'on' : '') + (my.mark.has(r.code) ? ' mk' : '') + '">' +
        '<td class="sh-x"><button type="button" class="sh-del" data-del aria-label="شيل ' + esc(r.name) + ' من النواقص"' + (owner() ? '' : ' disabled title="للمالك بس"') + '></button></td>' +
        COLS.map((c) => {
          if (c.k === 'mark') return '<td class="sh-box"><input type="checkbox" data-mark' + (my.mark.has(r.code) ? ' checked' : '') + ' aria-label="ط"></td>';
          if (c.k === 'gen') return '<td class="sh-box"><input type="checkbox" class="sh-gen" data-gen' + (g ? ' checked' : '') + ' aria-label="ن"></td>';
          if (c.k === 'name') return '<td class="sh-name">' + M.pic(r.code) + '<span dir="auto">' + esc(r.name) + '</span>' + (r.postponed && cur.list === 'bag' ? ' <small class="ag-muted">متأجل</small>' : '') + '</td>';
          if (c.k === 'have') return '<td dir="ltr" class="' + (Number(r.have) <= 0 ? 'sh-zero' : '') + '">' + esc(qty(r.have)) + '</td>';
          if (c.k === 'note') return '<td class="sh-note" dir="auto">' + (r.late ? '<b class="sh-late">' + LATE + '</b> ' : '') + esc(r.note || '') + '</td>';
          return '<td' + (c.t === 'n' || c.t === 'd' ? ' dir="ltr"' : '') + '>' + esc(cellText(r, c.k)) + '</td>';
        }).join('') + '</tr>';
    };
    const filter = () => {
      const t = my.find.trim(), f = fold(t);
      let v = my.rows || [];
      if (t) v = v.filter((r) => String(r.code) === t || fold(r.name).indexOf(f) >= 0);
      if (my.sort) {
        const c = COLS.find((x) => x.k === my.sort.k), d = my.sort.dir;
        v = v.slice().sort((a, b) => {
          const x = a[c.k], y = b[c.k];
          const cmp = c.t === 'n' ? (Number(x == null ? -1 : x) - Number(y == null ? -1 : y)) : String(x || '').localeCompare(String(y || ''));
          return cmp * d || String(a.name).localeCompare(String(b.name));
        });
      }
      my.view = v;
    };
    const draw = () => {
      if (!body) return;
      my.sel = clamp(my.sel, 0, Math.max(0, my.view.length - 1));
      body.innerHTML = my.view.map(rowHtml).join('') ||
        '<tr><td class="sc-empty" colspan="' + (COLS.length + 1) + '">' + (my.rows ? (my.find ? 'مفيش صنف بالاسم ده في التقرير' : days ? 'لا توجد نواقص للفترة المختارة' : 'مفيش نواقص في القايمة دي') : 'بجيب النواقص…') + '</td></tr>';
      $q('.sh-grid thead').querySelectorAll('th[data-sort]').forEach((th) => {
        th.classList.toggle('up', !!my.sort && my.sort.k === th.getAttribute('data-sort') && my.sort.dir === 1);
        th.classList.toggle('down', !!my.sort && my.sort.k === th.getAttribute('data-sort') && my.sort.dir === -1);
      });
      info();
      near(body.querySelector('tr.on'), $q('.sh-grid'));
    };
    const redraw = () => { filter(); draw(); };
    const toggleMark = (r) => { if (my.mark.has(r.code)) my.mark.delete(r.code); else my.mark.add(r.code); say(''); };
    const marked = () => (my.rows || []).filter((r) => my.mark.has(r.code));
    // «ن» بتتنفّذ لما التقرير يتقفل (زي فارما فلاي)
    const genChanges = () => {
      const on = [], off = [];
      my.gen.forEach((v, code) => { const r = (my.rows || []).find((x) => x.code === code); if (!r) return; if (v && !r.general) on.push(code); if (!v && r.general) off.push(code); });
      return { on, off };
    };
    const applyGen = () => {
      const c = genChanges();
      if (!c.on.length && !c.off.length) return Promise.resolve(null);
      my.gen = new Map();
      return rpc('shortage_general', { p: c });
    };
    const leave = (note) => {
      if (my.busy) return;
      my.busy = true;
      applyGen().then((r) => {
        const parts = [note || ''];
        if (r && r.on) parts.push(r.on + ' صنف راح «النواقص العامة»');
        if (r && r.off) parts.push(r.off + ' صنف طلع من «النواقص العامة» لـ«كل الشركات»');
        my.busy = false;
        if (st === my) generator(u, parts.filter(Boolean).join(' · '));
      }).catch((e) => { my.busy = false; fail(e); });
    };
    const move = (to, bag) => {
      const ids = marked().map((r) => r.code);
      if (!ids.length || my.busy) return;
      my.busy = true;
      rpc('shortage_move', { p: { ids: ids, to: to, bag_id: bag ? bag.id : null } }).then((r) => {
        my.busy = false;
        // فارما فلاي بيقفل التقرير من غير رسالة: هنا بيرجع للمولد وسطر صغير باللي اتعمل
        leave(r.n + ' صنف اتحوّل ' + (to === 'bag' ? 'لحقيبة ' + r.bag : 'للنواقص العادية («كل الشركات»)'));
      }).catch((e) => { my.busy = false; fail(e); });
    };
    const remove = (r) => {
      if (!owner()) { say('شيل صنف من النواقص للمالك بس', 'ag-err'); return; }
      ask('انت بتشيل «' + r.name + '» من النواقص نهائي، وكارت الصنف مش هيفضل عليه أي علامة نواقص. موافق؟', () => {
        rpc('shortage_remove', { p: { id: r.code } }).then(() => {
          if (st !== my) return;
          my.rows = my.rows.filter((x) => x.code !== r.code); my.mark.delete(r.code); my.gen.delete(r.code);
          redraw(); say('«' + r.name + '» اتشال من النواقص', 'ag-ok');
        }).catch(fail);
      });
    };
    const purchaseOrder = () => {
      const rows = marked();
      if (!rows.length) return;
      loadSups().then((list) => {
        if (st !== my) return;
        pickSupplier('اختيار المورد · أمر شراء', list, false, (sup) => {
          const p = popup('أمر شراء · ' + sup.name, '<div class="sh-po sa-list"><table><thead><tr><th>الكود</th><th>الاسم</th><th>الكمية</th></tr></thead><tbody>' +
            rows.map((r, i) => '<tr><td dir="ltr">' + esc(r.code) + '</td><td dir="auto">' + esc(r.name) + '</td><td><input type="text" inputmode="decimal" data-q="' + i + '" value="' + esc(qty(r.need)) +
              '" aria-label="كمية ' + esc(r.name) + '"></td></tr>').join('') + '</tbody></table></div><p class="sa-err ag-err" role="alert"></p>' +
            '<div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ أمر الشراء</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
          const save = () => {
            if (my.busy) return;
            const lines = [];
            for (let i = 0; i < rows.length; i++) {
              const v = Number(String(p.q('[data-q="' + i + '"]').value).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').trim());
              if (!(v > 0)) { p.q('.sa-err').textContent = 'كمية «' + rows[i].name + '» مش مظبوطة'; p.q('[data-q="' + i + '"]').focus(); return; }
              lines.push({ id: rows[i].code, packs: v });
            }
            my.busy = true;
            rpc('shortage_po', { p: { supplier_id: sup.id, lines: lines } }).then((r) => {
              my.busy = false;
              if (st !== my) return;
              close(p);
              // اتطلبت تانى دلوقتي: مابقتش «طلبت ولم تصل»
              rows.forEach((x) => { if (x.late) my.late = Math.max(0, my.late - 1); x.late = false; x.note = r.note; });
              my.mark.clear(); redraw();
              done(r);
            }).catch((e) => { my.busy = false; p.q('.sa-err').textContent = e.message; });
          };
          p.q('[data-ok]').onclick = save;
          // زي فارما فلاي: الخروج من غير حفظ بيسأل
          p.guard = () => { ask('متأكد من الخروج بدون حفظ للطلبية؟', () => close(p), 'نعم', 'لا'); return true; };
          p.key = (e) => (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-q]') ? (save(), true) : false);
          p.shade.addEventListener('focusin', (e) => { if (e.target.matches('input[data-q]')) e.target.select(); });
          const first = p.q('input[data-q]');
          if (first) { first.focus(); first.select(); }
        });
      }).catch(fail);
    };
    // بعد الحفظ: رقمه، وطباعته، ونسخ النص (للواتس أو التليفون)
    const done = (r) => {
      const p = popup('أمر شراء ' + r.no, '<p class="sa-qtext">اتحفظ أمر الشراء <bdi dir="ltr">' + esc(r.no) + '</bdi> لـ ' + esc(r.supplier) + ': ' + r.n + ' صنف، ' +
        'والأصناف اتكتب عليها «' + esc(r.note) + '».</p><pre class="sh-potext" dir="auto">' + esc(r.text) + '</pre>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn" data-copy>نسخ</button><button type="button" class="it-btn it-soft" data-close>تمام</button></div>', true);
      p.q('[data-copy]').onclick = () => {
        const ok = () => say('النص اتنسخ', 'ag-ok');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.text).then(ok, () => say('النسخ ماشتغلش: علّم النص وانسخه', 'ag-err'));
      };
      p.q('[data-print]').onclick = () => {
        const el = p.q('.sa-pop');
        document.body.classList.add('cd-printing'); el.classList.add('cd-print');
        try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
      };
      say('أمر الشراء ' + r.no + ' اتحفظ', 'ag-ok');
    };
    const excel = () => {
      const aoa = [COLS.filter((c) => !c.box).map((c) => c.h)].concat(my.view.map((r) => COLS.filter((c) => !c.box).map((c) =>
        (c.k === 'note' ? cellText(r, 'note') : c.t === 'd' ? when(r[c.k]) : c.t === 'n' && r[c.k] != null && r[c.k] !== '' ? Number(r[c.k]) : String(r[c.k] == null ? '' : r[c.k])))));
      say('بجهز ملف اكسل…');
      loadXl().then((X) => {
        const wb = X.utils.book_new(), name = ('تقرير النواقص ' + (cur.list === 'bag' || cur.list === 'vendor' ? cur.name.replace(/ \(\d+\)$/, '') : LISTS[cur.list])).replace(/[\\/:*?"<>|[\]]/g, ' ');
        X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'النواقص');
        X.writeFile(wb, name + ' ' + today() + '.xlsx');
        say('الملف نزل فى التنزيلات', 'ag-ok');
      }).catch(() => say('ملف اكسل مااتعملش', 'ag-err'));
    };
    // «ارصدة صنف بكل المخازن» (frmStoresQnt): الصنف اللي عليه المؤشر، رصيده في كل مخزن بالعلب وصلاحياته
    const stores = () => {
      const r = here();
      if (!r) { say('اختار صنف من التقرير', 'ag-err'); return; }
      const p = popup('ارصدة صنف بكل المخازن', '<p class="sa-count">اسم الصنف: <b dir="auto">' + esc(r.name) + '</b></p><div class="sa-list sh-stores"><table><thead><tr><th>المخزن</th><th>الرصيد</th><th>الصلاحيات</th></tr></thead>' +
        '<tbody><tr><td class="sc-empty" colspan="3">بجيب الأرصدة…</td></tr></tbody></table></div><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      p.q('[data-close]').focus();
      Promise.all([ui.call('/locations?select=id,name,kind,is_default_sale&order=id.asc'), ui.call('/items?id=eq.' + Number(r.code) + '&select=pack_parts'),
        ui.call('/v_stock?item_id=eq.' + Number(r.code) + '&select=location_id,qty_units,expiry&order=expiry.asc')]).then(([locs, it, rows]) => {
        if (st.pops.indexOf(p) < 0) return;
        const parts = Math.max(1, Number((it && it[0] && it[0].pack_parts) || 1));
        const by = new Map();
        (rows || []).forEach((x) => { const b = by.get(x.location_id) || { q: 0, ex: new Map() }; b.q += Number(x.qty_units); const k = x.expiry ? String(x.expiry).slice(5, 7) + '/' + String(x.expiry).slice(0, 4) : 'من غير تاريخ'; b.ex.set(k, (b.ex.get(k) || 0) + Number(x.qty_units)); by.set(x.location_id, b); });
        let all = 0;
        const html = (locs || []).map((l) => {
          const b = by.get(l.id) || { q: 0, ex: new Map() };
          all += b.q;
          const ex = Array.from(b.ex).filter((e) => e[1]).map((e) => '<bdi dir="ltr">' + esc(e[0]) + '</bdi> = ' + qty(e[1] / parts)).join(' · ');
          return '<tr' + (b.q ? '' : ' class="ag-muted"') + '><td>' + esc(l.name) + (l.is_default_sale ? ' <small>(الافتراضى)</small>' : '') + (l.kind === 'damaged' ? ' <small>(منتهى الصلاحية)</small>' : '') + '</td>' +
            '<td dir="ltr" class="' + (b.q < 0 ? 'sh-zero' : '') + '">' + qty(b.q / parts) + '</td><td>' + ex + '</td></tr>';
        }).join('');
        p.q('tbody').innerHTML = html + '<tr class="sh-tot"><td><b>الاجمالى</b></td><td dir="ltr"><b>' + qty(all / parts) + '</b></td><td></td></tr>';
      }).catch((e) => { if (st.pops.indexOf(p) >= 0) p.q('tbody').innerHTML = '<tr><td class="ag-err" colspan="3">' + esc(e.message) + '</td></tr>'; });
    };
    // «تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة» (cmdSuspectedToDifficult): اللي «ناقص من» قبل المدة، بنفس فئة التقرير
    const toGeneral = () => {
      if (my.busy) return;
      if (!days) { say('اختار المدة الأول من «لاخر» فى مولد التقرير', 'ag-err'); return; }
      if (!my.old) { say('مفيش اصناف ناقصة من قبل «لاخر ' + daysName(days) + '»', 'ag-ok'); return; }
      ask('متأكد من ارسال الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة؟', () => {
        my.busy = true;
        const p = { days: days };
        if (cur.cat) p.category_id = Number(cur.cat);
        rpc('shortage_old_to_general', { p: p }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          my.old = 0; info();
          say('عدد الاصناف التى تم ارسالها الى النواقص العامة = ' + r.n, 'ag-ok');
        }).catch((e) => { my.busy = false; fail(e); });
      }, 'نعم', 'لا');
    };
    const print = () => {
      const el = $q('.sh-rep');
      document.body.classList.add('cd-printing'); el.classList.add('cd-print');
      try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
    };

    my.home = () => { const g = $q('.sh-grid'); if (g && !my.pops.length && document.activeElement !== $q('#shFind')) g.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') leave(); else if (a === 'old') toGeneral(); else if (a === 'stores') stores(); else if (a === 'print') print(); else if (a === 'excel') excel(); else if (a === 'po') purchaseOrder(); else if (a === 'normal') move('normal');
        else if (a === 'bag') loadSups().then((list) => { if (st === my) pickSupplier('اختيار المورد', list, false, (s) => move('bag', s)); }).catch(fail);
        return;
      }
      const th = e.target.closest('th[data-sort]');
      if (th) {
        const k = th.getAttribute('data-sort');
        my.sort = my.sort && my.sort.k === k ? { k: k, dir: -my.sort.dir } : { k: k, dir: 1 };
        my.sel = 0; redraw(); return;
      }
      const tr = e.target.closest('.sh-grid tr[data-k]');
      if (!tr) return;
      my.sel = Number(tr.getAttribute('data-k'));
      const r = here();
      if (!r) return;
      if (e.target.closest('[data-del]')) { draw(); remove(r); return; }
      if (e.target.closest('[data-mark]')) { toggleMark(r); draw(); return; }
      if (e.target.closest('[data-gen]')) { my.gen.set(r.code, e.target.checked); say(e.target.checked ? '«' + r.name + '» هيروح النواقص العامة لما تقفل التقرير' : ''); draw(); return; }
      say(''); draw();
    };
    my.keys = (e) => {
      if (e.target && e.target.id === 'shMore' && e.key !== 'Escape') return false;
      if (e.target && e.target.id === 'shFind') {
        if (e.key === 'ArrowDown' || e.key === 'Enter') { $q('.sh-grid').focus(); return true; }
        if (e.key === 'Escape' && my.find) { e.target.value = ''; my.find = ''; redraw(); return true; }
        if (e.key !== 'Escape') return false;
      }
      if (e.key === 'Escape') { leave(); return true; }
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 15, PageUp: -15 }[e.key];
      if (step) { my.sel = clamp(my.sel + step, 0, Math.max(0, my.view.length - 1)); draw(); return true; }
      if (e.key === 'Home' || e.key === 'End') { my.sel = e.key === 'Home' ? 0 : my.view.length - 1; draw(); return true; }
      if ((e.key === ' ' || e.code === 'Space') && here()) { toggleMark(here()); draw(); return true; }
      return false;
    };
    const root = $q('.sh-rep');
    root.addEventListener('click', (e) => { if (st === my && mine()) my.click(e); });
    $q('#shFind').addEventListener('input', (e) => { my.find = e.target.value; my.sel = 0; redraw(); });
    // «أعمدة أكتر»: بتتفتكر على الجهاز
    $q('#shMore').addEventListener('change', (e) => {
      if (st !== my) return;
      my.more = e.target.checked; store.set('agza.shortMore', my.more ? '1' : null);
      COLS = colsFor(cur, my.more);
      if (my.sort && !COLS.some((c) => c.k === my.sort.k)) my.sort = null;
      head(); redraw(); my.home();
    });
    // القفل بالـ × فوق: «ن» تتنفّذ برضه
    const x = ui.win().querySelector('.ag-close');
    if (x) x.addEventListener('click', () => { if (st === my) applyGen().catch(() => { /* اتقفل */ }); }, true);
    head(); draw();
    const p = { list: cur.list };
    if (cur.id && (cur.list === 'vendor' || cur.list === 'bag')) p.id = cur.id;   // الحقيبة/الشركة اللي قبلها مابتتبعتش مع «كل الشركات» و«العامة»
    if (cur.cat) p.category_id = Number(cur.cat);
    if (cur.onlyDef) p.only_default = true;
    if (days) p.days = days;
    Promise.all([rpc('shortages', { p: p }), rpc('note_list', { p_kind: 'reorder' }).catch(() => [])]).then(([r, notes]) => {
      if (st !== my || !mine()) return;
      my.rows = (r && r.rows) || [];
      my.day = r && r.day;
      my.old = (r && r.old) || 0;
      my.late = (r && r.late_n) || 0;
      my.lateDays = (r && r.late_days) || 3;
      my.notes = (notes || []).map((n) => n.body).filter(Boolean);
      redraw();
      my.home();
    }).catch((e) => { if (st === my) { my.rows = []; redraw(); fail(e); } });
  }

  function loadXl() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlLib) {
      xlLib = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'vendor/xlsx-0.20.3.full.min.js';
        s.onload = () => (window.XLSX ? ok(window.XLSX) : no(new Error('xlsx')));
        s.onerror = () => { xlLib = null; no(new Error('xlsx')); };
        document.head.appendChild(s);
      });
    }
    return xlLib;
  }

  window.AgzaScreens['rep-shortages'] = (u) => generator(u);

  document.addEventListener('keydown', (e) => {
    if (!ui || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); if (!(top.guard && top.guard())) close(top); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stop(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (st.keys && st.keys(e)) stop();
  }, true);
})();
