/* أجزا (2026-12-11): «كوبونات الهدايا» (قايمة مبيعات) زي فارما فلاي (GiftCards: الرقم المتسلسل، الاسم، الرصيد الأفتتاحى، الرصيد الحالى،
   ورسايله «تمت اضافة كوبون له هذاالرقم المتسلسل من قبل» و«الرصيد الحالى للكوبون أكبر من الرصيد الأفتتاحى»). الدفع بيه من شباك «مبيعات نقدية» (F3).
   الجدول «رقم الكوبون | الاسم | الرصيد الأفتتاحى | الرصيد الحالى | تاريخ الاصدار | صالح لحد»، و«اضافة» / «تعديل» / «الحركة» / «طباعة الكوبون» / «خروج».
   لمستنا: الرقم بيتعمل لوحده لو اتساب فاضي، «صالح لحد» اختياري، الكوبون المدفوع تمنه بيدخل الحساب اللي يتختار (والهدية من غير فلوس)،
   و«الحركة» بالفواتير اللي اتدفعت بيه، وطباعة الكوبون بباركود رقمه (الاسكانر بيكتبه في شباك الدفع).
   القراية لكل اللي بيبيع، والاضافة والتعديل للمالك والمدير. الدفتر: ph.gift_card_list / gift_card_save / gift_card_moves_list. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { list, sel, pops, busy, all, accounts, info }
  const esc = (s) => ui.esc(s);
  const manager = () => /^(owner|manager)$/.test((ui && ui.session && ui.session.role) || '');
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'coupons'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#gcMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plain = (n) => Number(n || 0).toFixed(2);
  const ascii = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));
  const day = (t) => {
    if (!t) return '';
    const d = new Date(t);
    if (isNaN(d)) return String(t).slice(0, 10);
    const p = (x) => (x < 10 ? '0' : '') + x;
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  };
  const STATE = { active: '', used: 'خلص رصيده', expired: 'صلاحيته خلصت' };
  const KIND = { issue: 'اصدار', sale: 'بيع', adjust: 'تعديل الرصيد' };
  // «اكتب جزء من الرقم أو الاسم»
  const rows = () => {
    const q = ascii((($q('#gcFind') || {}).value || '')).trim(), F = window.AskerFuzzy;
    const fold = (s) => (F ? F.fold(String(s || '')) : String(s || '').toLowerCase());
    return q ? (st.list || []).filter((r) => fold(r.serial).indexOf(fold(q)) >= 0 || fold(r.holder).indexOf(fold(q)) >= 0) : (st.list || []);
  };
  const here = () => rows()[st.sel] || null;

  function html() {
    const b = (act, label, key) => '<button type="button" class="it-btn" data-act="' + act + '">' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa sc gc">' +
      '<div class="sc-body"><div class="sc-side">' + b('add', 'اضافة', 'Ins') + b('edit', 'تعديل', 'Enter') + b('moves', 'الحركة', 'F4') + b('print', 'طباعة الكوبون', 'F5') +
        b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من رقم الكوبون أو الاسم</span><input id="gcFind" type="search" dir="auto" autocomplete="off"></label>' +
          window.AgzaMedia.mic('#gcFind', 'قول اسم صاحب الكوبون') + '</div>' +
          '<label class="gc-all"><input id="gcAll" type="checkbox"> كل الكوبونات (حتى اللي خلص رصيده أو صلاحيته)</label>' +
          '<div class="sa-list sc-list gc-list"><table><thead><tr><th>رقم الكوبون</th><th>الاسم</th><th>الرصيد الأفتتاحى</th><th>الرصيد الحالى</th><th>تاريخ الاصدار</th><th>صالح لحد</th></tr></thead>' +
          '<tbody></tbody><tfoot></tfoot></table></div></div></div>' +
      '<p id="gcMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function render(keepId) {
    const body = $q('.gc-list tbody');
    if (!body) return;
    const find = $q('#gcFind');
    if (keepId != null && find && document.activeElement !== find && !rows().some((r) => r.id === keepId)) find.value = '';   // اللي بيتكتب دلوقتي مابيتمسحش
    const list = rows();
    if (keepId != null) { const k = list.findIndex((r) => r.id === keepId); if (k >= 0) st.sel = k; }
    st.sel = clamp(st.sel, 0, Math.max(0, list.length - 1));
    body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '" class="' + (i === st.sel ? 'on' : '') + (r.state !== 'active' ? ' gc-off' : '') + '">' +
      '<td dir="ltr">' + esc(r.serial) + '</td><td dir="auto">' + esc(r.holder || '') + (r.account ? '' : ' <span class="gc-gift">هدية</span>') +
      (STATE[r.state] ? ' <span class="gc-st">' + STATE[r.state] + '</span>' : '') + '</td>' +
      '<td dir="ltr">' + money(r.initial) + '</td><td dir="ltr"><b>' + money(r.balance) + '</b></td><td dir="ltr">' + esc(day(r.issued_at)) + '</td>' +
      '<td dir="ltr">' + esc(r.expires_on || '—') + '</td></tr>').join('') ||
      '<tr><td colspan="6" class="sc-empty">' + (!st.list ? 'بجيب الكوبونات…' : st.all ? 'مفيش كوبونات' : 'مفيش كوبونات عليها رصيد') + '</td></tr>';
    // لمستنا: اجمالى الرصيد اللي على الصيدلية (فلوس اتدفعت ولسه ماتباعش بيها)
    const sum = list.filter((r) => r.state === 'active').reduce((a, r) => a + Number(r.balance || 0), 0);
    const foot = $q('.gc-list tfoot');
    if (foot) foot.innerHTML = list.length ? '<tr><th colspan="3">اجمالى الرصيد الشغال (' + list.filter((r) => r.state === 'active').length + ' كوبون)</th><th dir="ltr">' +
      money(sum) + '</th><th colspan="2"></th></tr>' : '';
    const row = here(), set = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
    set('add', !manager());
    set('edit', !row || !manager());
    set('moves', !row || !/^(owner|manager|pharmacist)$/.test((ui.session && ui.session.role) || ''));
    set('print', !row || row.state !== 'active');
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  const home = () => { if (mine() && !st.pops.length) { const x = $q('.gc-list'); if (x) x.focus({ preventScroll: true }); } };
  function load(keepId) {
    const mineNow = st, my = st.nth = (st.nth || 0) + 1;
    return rpc('gift_card_list', { p: { all: st.all } }).then((list) => { if (st !== mineNow || mineNow.nth !== my || !mine()) return; st.list = list || []; render(keepId); })
      .catch(fail);
  }

  function popup(title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '"><div class="sa-popbar"><b dir="auto">' + esc(title) +
      '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { shade, key: null, q: (s) => shade.querySelector(s) };
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(p); });
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    st.pops.splice(i, 1);
    p.shade.remove();
    home();
  }
  function ask(text, yes) {
    const p = popup('تأكيد', '<p class="sa-qtext" dir="auto">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-close data-no>لا</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); yes(); };
    y.focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === n ? n : y).click(); return true; }
      return false;
    };
  }
  const f = (label, attr, value) => '<label class="sa-f"><span>' + label + '</span><input ' + attr + ' autocomplete="off" value="' + esc(value == null ? '' : value) + '"></label>';

  // «اضافة» / «تعديل»
  function openCard(row) {
    say('');
    const isNew = !row;
    // الخزن لسه بتتجاب: من غيرها «اتدفع تمنه في» بيبقى فيها «هدية» بس، والكوبون المدفوع يتسجل هدية والفلوس ماتدخلش خزنة
    if (isNew && manager() && st.accounts == null) { say('لحظة، بجيب الخزن… دوس «اضافة» تاني'); return; }
    const accs = (st.accounts || []).filter((a) => a.active !== false);
    const def = accs.find((a) => a.kind === 'drawer') || accs[0];
    const inner = '<div class="gc-form">' +
      f('رقم الكوبون' + (isNew ? ' <small>(فاضي = رقم لوحده)</small>' : ''), 'data-serial type="text" dir="ltr" maxlength="30"', row ? row.serial : '') +
      '<div class="mic-row">' + f('الاسم', 'data-holder type="text" dir="auto" maxlength="80"', row ? row.holder : '') +
        window.AgzaMedia.mic('.sa-pop input[data-holder]', 'قول اسم صاحب الكوبون') + '</div>' +
      f('الرصيد الأفتتاحى', 'data-value type="text" inputmode="decimal" dir="ltr"' + (isNew ? '' : ' disabled'), row ? plain(row.initial) : '') +
      (isNew ? '' : f('الرصيد الحالى', 'data-balance type="text" inputmode="decimal" dir="ltr"', plain(row.balance))) +
      f('صالح لحد <small>(اختياري)</small>', 'data-exp type="date"', row ? row.expires_on || '' : '') +
      (isNew ? '<label class="sa-f"><span>اتدفع تمنه في</span><select data-acc>' +
        accs.map((a) => '<option value="' + a.id + '"' + (def && a.id === def.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') +
        '<option value="">هدية من الصيدلية (من غير فلوس)</option></select></label>'
        : '<p class="ag-muted">' + (row.account ? 'اتدفع تمنه في ' + esc(row.account) : 'هدية من الصيدلية') + (row.by ? ' · أصدره ' + esc(row.by) : '') + '</p>') +
      '</div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button><button type="button" class="it-btn it-soft" data-close>Cancel</button></div>';
    const p = popup(isNew ? 'اضافة كوبون هدية' : 'تعديل كوبون ' + row.serial, inner);
    const v = (s) => { const x = p.q(s); return x ? ascii(x.value).trim() : ''; };
    const err = (t) => { p.q('.sa-err').textContent = t || ''; };
    const uid = uuid();
    p.shade.addEventListener('input', () => err(''));
    const ok = () => {
      if (st.busy) return;
      const body = { serial: v('[data-serial]'), holder: p.q('[data-holder]').value.trim(), expires_on: v('[data-exp]') };
      if (isNew) {
        body.value = v('[data-value]');
        body.client_uuid = uid;
        if (!/^\d+(\.\d+)?$/.test(body.value) || Number(body.value) <= 0) { err('اكتب قيمة الكوبون'); p.q('[data-value]').focus(); return; }
        const acc = p.q('[data-acc]');
        body.account_id = acc && acc.value ? Number(acc.value) : null;
      } else {
        body.id = row.id;
        body.balance = v('[data-balance]');
        if (!/^\d+(\.\d+)?$/.test(body.balance)) { err('اكتب الرصيد الحالى أرقام'); p.q('[data-balance]').focus(); return; }
        if (Number(body.balance) > Number(row.initial)) { err('الرصيد الحالى للكوبون أكبر من الرصيد الأفتتاحى'); p.q('[data-balance]').focus(); return; }
      }
      st.busy = true;
      err('');
      rpc('gift_card_save', { p: body }).then((g) => {
        st.busy = false;
        close(p);
        say(isNew ? 'اتعمل الكوبون رقم ' + g.serial + (g.account ? ' · ' + money(g.initial) + ' في ' + g.account : ' (هدية)') : 'اتحفظ', 'ag-ok');
        return load(g.id).then(() => { if (isNew) ask('تطبع الكوبون رقم ' + g.serial + '؟', () => print(g)); });
      }).catch((e) => { st.busy = false; err(e.message); });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => {   // Enter للخانة اللي بعدها، ومن الرصيد بيحفظ
      if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('input')) return false;
      const l = ['[data-serial]', '[data-holder]', isNew ? '[data-value]' : '[data-balance]'].map((s) => p.q(s)).filter((x) => x && !x.disabled), i = l.indexOf(e.target);
      if (i >= 0 && l[i + 1]) l[i + 1].focus(); else ok();
      return true;
    };
    const first = isNew ? p.q('[data-value]') : p.q('[data-balance]');
    first.focus(); first.select();
  }

  // «الحركة»: الإصدار والفواتير اللي اتدفعت بيه وتعديل الرصيد، والرصيد بعد كل حركة
  function moves() {
    const r = here();
    if (!r) return;
    const p = popup('حركة كوبون ' + r.serial + (r.holder ? ' · ' + r.holder : ''), '<div class="sa-list gc-moves"><table><thead><tr><th>التاريخ</th><th>الحركة</th><th>المبلغ</th><th>الرصيد بعدها</th><th>البيان</th><th>المستخدم</th></tr></thead>' +
      '<tbody><tr><td colspan="6">بجيب…</td></tr></tbody></table></div><p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-close>خروج</button></div>', true);
    p.q('.sa-acts [data-close]').focus();
    rpc('gift_card_moves_list', { p_id: r.id }).then((list) => {
      if (st.pops.indexOf(p) < 0) return;
      p.q('tbody').innerHTML = (list || []).map((m) => '<tr><td dir="ltr">' + esc(day(m.at)) + '</td><td>' + (KIND[m.kind] || esc(m.kind)) + '</td>' +
        '<td dir="ltr" class="' + (Number(m.amount) < 0 ? 'gc-neg' : '') + '">' + money(m.amount) + '</td><td dir="ltr">' + money(m.after) + '</td>' +
        '<td dir="auto">' + esc(m.no ? 'فاتورة ' + m.no : m.note || '') + '</td><td dir="auto">' + esc(m.by || '') + '</td></tr>').join('') ||
        '<tr><td colspan="6">مفيش حركة</td></tr>';
    }).catch((e) => { p.q('.sa-err').textContent = e.message; p.q('tbody').innerHTML = ''; });
  }

  // «طباعة الكوبون»: كارت صغير باسم الصيدلية والقيمة والرقم بالباركود
  function barcode(text) {
    const L = window.AgzaLabels;
    if (!L || !L.code128) return '';
    const w = L.code128(text);
    let x = 0, path = '';
    for (let i = 0; i < w.length; i++) { const d = Number(w[i]); if (i % 2 === 0) path += 'M' + x + ' 0h' + d + 'v1h-' + d + 'z'; x += d; }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + x + ' 1" preserveAspectRatio="none" shape-rendering="crispEdges" style="width:' +
      Math.min(7, x * 0.03).toFixed(2) + 'cm;height:1.2cm;display:block;margin:2mm auto 0"><path d="' + path + '" fill="#000"/></svg>';
  }
  function cardHtml(g, info) {
    const name = (info && info.pharmacy_name) || '';
    const css = '@page{size:9cm 5.5cm;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Tahoma,Arial,sans-serif;color:#000}' +
      '.c{width:9cm;height:5.5cm;padding:3mm 4mm;border:0.4mm solid #217bab;border-radius:3mm;text-align:center;display:flex;flex-direction:column;justify-content:space-between}' +
      '.ph{font-weight:bold;font-size:12pt}.t{font-size:10pt;color:#217bab;letter-spacing:.5pt}.v{font-size:20pt;font-weight:bold}.h{font-size:10pt}' +
      '.n{font-size:9pt;direction:ltr}.e{font-size:8pt}';
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc('كوبون ' + g.serial) + '</title><style>' + css + '</style></head><body>' +
      '<div class="c"><div class="ph">' + esc(name) + '</div><div class="t">كوبون هدية</div><div class="v">' + money(g.balance) + ' ج</div>' +
      (g.holder ? '<div class="h">' + esc(g.holder) + '</div>' : '') + '<div>' + barcode(g.serial) + '<div class="n">' + esc(g.serial) + '</div></div>' +
      (g.expires_on ? '<div class="e">صالح لحد ' + esc(g.expires_on) + '</div>' : '') + '</div></body></html>';
  }
  function print(g) {
    if (!g) return;
    const go = (info) => {
      const old = document.querySelector('iframe.ag-coupon');
      if (old) old.remove();
      const fr = document.createElement('iframe');
      fr.className = 'ag-coupon';
      fr.setAttribute('aria-hidden', 'true');
      fr.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
      document.body.appendChild(fr);
      const d = fr.contentDocument;
      d.open(); d.write(cardHtml(g, info)); d.close();
      setTimeout(() => { try { fr.contentWindow.print(); } catch (e) { /* الطباعة اتقفلت */ } home(); }, 60);
    };
    if (st.info) go(st.info); else rpc('receipt_info').then((i) => { st.info = i || {}; go(st.info); }).catch(() => go({}));
  }

  function open(u) {
    ui = u;
    st = { list: null, sel: 0, pops: [], busy: false, all: false, accounts: null, info: null };
    u.openWindow('كوبونات الهدايا', html(), 'coupons');
    const body = u.body();
    $q('.gc-list').tabIndex = 0;
    const act = (a) => {
      if (a === 'exit') u.closeWindow();
      else if (a === 'add' && manager()) openCard(null);
      else if (a === 'edit' && manager() && here()) openCard(here());
      else if (a === 'moves' && here()) moves();
      else if (a === 'print' && here() && here().state === 'active') print(here());
    };
    st.act = act;
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) { if (!b.disabled) act(b.getAttribute('data-act')); return; }
      const tr = e.target.closest('.gc-list tr[data-k]');
      if (tr) { st.sel = Number(tr.getAttribute('data-k')); say(''); render(); home(); }
    });
    body.addEventListener('dblclick', (e) => { if (mine() && !st.pops.length && e.target.closest('.gc-list tr[data-k]') && manager()) act('edit'); });
    $q('#gcFind').addEventListener('input', () => { st.sel = 0; say(''); render(); });
    $q('#gcAll').addEventListener('change', (e) => { st.all = e.target.checked; st.sel = 0; st.list = null; render(); load(); });
    render();
    home();
    load().then(() => { const a = document.activeElement; if (!(a && a.matches('input[type="search"]') && ui.win() && ui.win().contains(a))) home(); });   // راح يكتب قبل ما القايمة توصل: المؤشر بيفضل معاه
    // حسابات «اتدفع تمنه في»: للمالك والمدير بس (هما اللي بيصدروا)
    if (manager()) rpc('cash_accounts_list').then((a) => { st.accounts = a || []; }).catch(() => { st.accounts = []; });
  }
  window.AgzaScreens.coupons = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); close(top); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stop(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const inFind = e.target && e.target.id === 'gcFind';
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { stop(); st.sel = clamp(st.sel + step, 0, Math.max(0, rows().length - 1)); say(''); render(); return; }
    const k = { Insert: 'add', F4: 'moves', F5: 'print' }[e.key] || (e.key === 'Enter' && !inFind ? 'edit' : '');
    if (k) { stop(); const b = $q('[data-act="' + k + '"]'); if (b && !b.disabled) st.act(k); }
  }, true);
})();
