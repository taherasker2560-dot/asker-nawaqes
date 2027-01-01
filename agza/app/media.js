/* أجزا (2026-12-07، صاحب الصيدلية: «تحط البحث الصوتي في كل الأماكن اللي عاملينها في السيستم على البرنامج الجديد ده، والصور برضو
   لازم تبقى موجودة»): الحاجتين المشتركتين بين كل الشاشات. بيتحمّل قبل الشاشات عشان مستمعينه يشتغلوا الأول.
   🎤 نفس ar/voice.js بتاع السيستم (محتاج نت). المتقال بيتكتب بالعربي وأغلب الأصناف اسمها إنجليزي، فالبحث بيدوّر كمان بنطق الاسم
      (ar/fuzzy.js زي السيستم): «كونجستال» تلاقي CONGESTAL، والمكتوب بالعربي كمان. أي مفتاح أو ضغطة تانية بتوقف السمع، عشان
      كلمة متأخرة ماتغيّرش حاجة.
   الصور: store/img (نفس صور السيستم والموقع، على الجهاز نفسه)، وفوقها تعديلات صاحب الصيدلية على الصور من السحابة لو فيه نت
      (قراية بس، ومفيش حاجة من الدفتر بتطلع). ضغطة على الصورة تكبّرها.
      وفوق الكل (2026-12-11): «صورة الصنف» الأساسية اللي اتحفظت جوه الدفتر (كارت الصنف ← أخرى، ph.item_pics). */
(function () {
  'use strict';
  const CLOUD = 'https://qwrzdjdgvanmhaicncuk.supabase.co';
  const CLOUD_KEY = 'sb_publishable_af0XfsvB0Fwwo3HORqMN2g_iJNd9o0q';   // المفتاح العام بتاع موقع الطلبات: بيقرا اللي الموقع نفسه بيقراه بس
  const PRODUCT = !!(window.AGZA_EDITION || {}).product;    // نسخة التسطيب: من غير سحابة، والصور بالاسم المطابق (agza/setup/src/Helper.cs)
  const FRESH = 5 * 60 * 1000;
  const ARABIC = /[ء-ي]/;
  const DEAD = /ملغ[يى]|لاغ[يى]|منته[يى]|قديم/;      // الصنف اللي اتلغى في فارما فلاي بالاسم: في الآخر
  const F = () => window.AskerFuzzy;
  const V = () => window.AskerVoice;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ------------------------------------------------------------------ 🎤
  const mic = (selector, label) => (V() ? V().button(selector, label || 'قول اللي بتدوّر عليه', 'replace') : '');   // خانة بحث: المتقال يبدّل اللي فيها
  const dictate = (selector, label) => (V() ? V().button(selector, label || 'اتكلم بدل ما تكتب') : '');             // ملاحظة: المتقال يتزاد
  const say = (button) => { if (button) button.click(); };
  const hush = () => { if (V() && V().listening()) V().cancel(); };

  // ------------------------------------------------------------------ البحث بالنطق
  // «EXTRA» بيتقال «اكسترا» و«INSULIN» «انسولين»: حرف E أو I في أول الكلمة قبله ألف
  const soundKey = (name) => F().fold(F().arabize(String(name || '').toLowerCase().replace(/(^|[^a-z])([ei])/g, '$1ا$2')));
  function keysOf(en, ar) {
    const out = [F().fold(ar || ''), soundKey(en)];
    if (/sm/i.test(en || '')) out.push(soundKey(String(en).replace(/s(?=m)/gi, 'z')));   // «SPASMO» بيتقال «سبازمو»
    return out;
  }
  let cat = null, catFor = '', catAt = 0, catJob = null;
  function catalog(ui) {
    const who = (ui.session && ui.session.username) || '';
    if (cat && catFor === who && Date.now() - catAt < FRESH) return Promise.resolve(cat);
    if (!catJob) {
      catJob = ui.call('/items?select=id,name_en,name_ar,active').then((rows) => {
        cat = (rows || []).map((r) => ({ id: r.id, on: r.active !== false, k: keysOf(r.name_en, r.name_ar) }));
        catFor = who; catAt = Date.now(); catJob = null;
        return cat;
      }, (e) => { catJob = null; throw e; });
    }
    return catJob;
  }
  /* «البحث الذكى» [F2] زي فارما فلاي: كل حرف بيتقارن بالحروف اللي شبهه عربي وإنجليزي (b = p = ب، وc = k = q = ك = ق)، فالاسم
     الإنجليزي بيتلاقى لو اتكتب بالعربي أو بحرف شبهه. اختيار للجهاز، وبيشتغل في كل شبابيك البحث عن صنف */
  const SMART = ['- ', 'dدض', 'lل', 'gjغج', 'hهح', 'zxزذظ', 'rر', 'sسثص', 'bpب', 'mم', 'nن', 'aاأآ', 'eiyيىأ', 'ckqكق', 'tتط', 'ouwو', 'fvف'];
  const SMART_KEY = 'agza.device.smart';
  const smartOn = () => { try { return localStorage.getItem(SMART_KEY) === '1'; } catch (e) { return false; } };
  function setSmart(on) { try { if (on) localStorage.setItem(SMART_KEY, '1'); else localStorage.removeItem(SMART_KEY); } catch (e) { /* من غير تخزين: للمرة دي بس */ } }
  const smartRx = (w) => Array.from(String(w).toLowerCase()).map((c) => {
    const g = SMART.find((x) => x.indexOf(c) >= 0);
    return g ? '[' + g + ']' : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  // شرط PostgREST: الكلمة الأولى من أول الاسم (إلا «وسط الاسم»)، والباقي في أي حتة، زي البحث العادي
  function smartAnd(q, mid) {
    const ws = String(q).trim().split(/\s+/).filter(Boolean).slice(0, 6);
    const quote = (v) => '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    return '(' + ws.map((w, i) => { const v = quote((mid || i ? '' : '^') + smartRx(w)); return 'or(name_en.imatch.' + v + ',name_ar.imatch.' + v + ')'; }).join(',') + ')';
  }
  // اللي لقاه البحث الذكى بيتزاد بعد نتيجة البحث العادي، ومايتاخدش لوحده من غير ما يشوفه (bySound)
  async function smartItems(ui, q, select, have, o) {
    if (!smartOn() || /^[\d\s.]*$/.test(String(q))) return have;
    let found = [];
    try { found = (await ui.call('/v_item_list?select=' + select + (o.all ? '' : '&active=eq.true') + '&and=' + encodeURIComponent(smartAnd(q, o.mid)) + (o.cut || '') + '&order=name_en.asc&limit=' + (o.limit || 101))) || []; } catch (e) { return have; }
    const had = new Set(have.map((r) => r.id)), add = found.filter((r) => !had.has(r.id));
    if (!add.length) return have;
    const out = have.concat(add);
    out.bySound = true;
    if (found.length >= (o.limit || 101)) out.cut = true;   // فيه أكتر من كده
    return out;
  }
  /* نتيجة البحث العادي (صفوف /v_item_list) + الأصناف اللي نطقها زي الكلام العربي. الترتيب: المؤكد اللي ليه رصيد، بعده المؤكد من غير
     رصيد، بعدهم الأبعد، والملغي في الآخر. bySound على النتيجة = فيها حاجة جت بالنطق (فمايتاخدش لوحده من غير ما يشوفه) */
  async function soundItems(ui, q, select, have, opts) {
    const o = opts || {}, rows = await smartItems(ui, q, select, have || [], o);
    if (!F() || !ARABIC.test(q) || F().words(q).join('').length < 2) return rows;
    const max = o.limit || 60;
    let tight = [], loose = [];
    try {
      const list = (await catalog(ui)).filter((x) => o.all || x.on);
      tight = F().rank(q, list, (x) => x.k, max, { strict: true, rel: 0.93 });
      const seen = new Set(tight);
      loose = F().rank(q, list, (x) => x.k, max, { strict: true, rel: 0.75 }).filter((x) => !seen.has(x));
    } catch (e) { return rows; }
    const had = new Set(rows.map((r) => r.id));
    const ids = tight.concat(loose).map((x) => x.id).filter((id) => !had.has(id)).slice(0, max);
    let more = [];
    if (ids.length) {
      const cols = /(^|,)onhand_units(,|$)/.test(select) ? select : select + ',onhand_units';
      try { more = (await ui.call('/v_item_list?select=' + cols + '&id=in.(' + ids.map(Number).join(',') + ')' + (o.cut || ''))) || []; } catch (e) { more = []; }
    }
    const sure = new Set(tight.map((x) => x.id)), order = new Map(ids.map((id, i) => [id, i]));
    const dead = (r) => DEAD.test((r.name_en || '') + ' ' + (r.name_ar || ''));
    const place = (r, i, certain) => ({ r, i, g: dead(r) ? 4 : (certain ? 0 : 2) + (Number(r.onhand_units) > 0 ? 0 : 1) });
    const all = rows.map((r, i) => place(r, i, true)).concat(more.map((r) => place(r, rows.length + (order.get(r.id) || 0), sure.has(r.id))));
    all.sort((a, b) => a.g - b.g || a.i - b.i);
    const out = all.map((x) => x.r);
    out.bySound = more.length > 0 || !!rows.bySound;
    if (rows.cut) out.cut = true;
    return out;
  }
  // العملاء والموردين: لما البحث العادي مايلاقيش (همزة أو تاء مربوطة اتقالت غير ما اتكتبت، أو اسم إنجليزي)
  function soundNames(q, list, nameOf, limit) {
    if (!F() || !ARABIC.test(q)) return [];
    return F().rank(q, list || [], (r) => keysOf(nameOf(r), nameOf(r)), limit || 12, { strict: true, rel: 0.75 });
  }

  // اللي اسمه بيبدأ باللي اتكتب الأول، وبعده اللي فيه كلمة بتبدأ بيه («م. كريم» كان بيطلّع «أم كريم» قبل «م. كريم سامي»)
  function nameFirst(q, list, nameOf, limit) {
    const t = String(q || '').trim().toLowerCase(), w = t.split(/\s+/)[0];
    const at = (r) => { const n = String((nameOf || ((x) => x.name))(r) || '').toLowerCase(); return n === t ? 0 : n.indexOf(t) === 0 ? 1 : n.split(/\s+/).some((x) => x.indexOf(w) === 0) ? 2 : 3; };
    const l = (list || []).map((r, i) => ({ r, i, k: at(r) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.r);
    return limit ? l.slice(0, limit) : l;
  }

  // ------------------------------------------------------------------ صور الأصناف
  let index = null, edits = new Map(), asked = false;
  // صور الدفتر نفسه («صورة الصنف» الأساسية): القايمة (رقم الصنف ← رقم الصورة) كل 5 دقايق، والصورة نفسها للي ظاهر بس، 20 في المرة
  let books = null, booksAt = 0, booksJob = null, booksGet = null;
  const booksUrl = new Map(), booksWant = new Set();
  const call = () => (window.AgzaBooks && window.AgzaBooks.signedIn() ? window.AgzaBooks.call : null);
  function loadBooks(force) {
    const c = call();
    if (!c || booksJob || (!force && books && Date.now() - booksAt < FRESH)) return;
    booksJob = c('/item_pics?select=item_id,id&is_main=is.true').then((rows) => {
      books = new Map((rows || []).map((r) => [Number(r.item_id), Number(r.id)]));
    }).catch(() => { books = books || new Map(); })
      // «تغيير كود هذا الصنف»: صور السيستم (store/img والسحابة) متسجلة بكود فارما فلاي، فالكود الجديد بيدوّر بالكود الأولاني،
      // والكود القديم (اتساب) مابيوريش صورة الصنف اللي مشي منه
      .then(() => c('/item_code_changes?select=old_id,new_id&reverted_at=is.null&done_at=not.is.null&order=id').catch(() => []))
      .then((rows) => {
        const o = new Map();
        (rows || []).forEach((r) => {
          const from = Number(r.old_id), to = Number(r.new_id), first = o.has(from) ? o.get(from) : from;
          o.delete(from); o.set(to, first);
        });
        origin = o;
        gone = new Set((rows || []).map((r) => Number(r.old_id)).filter((k) => !o.has(k)));
      })
      .then(() => { booksAt = Date.now(); booksJob = null; fill(); });
  }
  let origin = new Map(), gone = new Set();
  function blobUrl(d) {   // data:image/…;base64 ← رابط blob قصير (الصفحة مابتشيلش النص الطويل في كل مكان)
    const i = d.indexOf(','), bin = atob(d.slice(i + 1)), a = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
    return URL.createObjectURL(new Blob([a], { type: d.slice(5, d.indexOf(';')) }));
  }
  function getBooks() {
    const c = call();
    if (booksGet || !booksWant.size || !c) return;
    const ids = Array.from(booksWant).slice(0, 20);
    ids.forEach((k) => booksWant.delete(k));
    booksGet = c('/item_pics?select=id,data&id=in.(' + ids.join(',') + ')').then((rows) => {
      (rows || []).forEach((r) => { try { booksUrl.set(Number(r.id), blobUrl(r.data)); } catch (e) { booksUrl.set(Number(r.id), ''); } });
    }).catch(() => { /* من غير الدفتر: صورة السيستم */ }).then(() => {
      ids.forEach((k) => { if (!booksUrl.has(k)) booksUrl.set(k, ''); });
      booksGet = null; fill(); getBooks();
    });
  }
  // كارت الصنف غيّر صور صنف: القايمة من الأول
  function picsChanged() { booksAt = 0; loadBooks(true); }
  function srcOf(id) {   // [الصورة، البديلة لو ماجتش]؛ null = صورة الدفتر لسه بتتحمّل
    const b = books && books.get(id);
    if (b) {
      const u = booksUrl.get(b);
      if (u) return [u, ''];
      if (u === undefined) { booksWant.add(b); return [null, '']; }
    }
    if (gone.has(id)) return ['', ''];
    const k = origin.has(id) ? origin.get(id) : id;
    const e = edits.get(k), f = index && index[k], own = f ? (/^agza\//.test(f) ? f : 'store/img/' + f) : '';   // نسخة التسطيب: «/» = مكان الصورة كامل (صور اتضافت مع التحديث)
    if (e && e.off) return ['', ''];
    if (e && e.img) return [CLOUD + '/storage/v1/object/public/ar-store-img/' + encodeURI(e.img), own];
    return [own, ''];
  }
  async function loadEdits() {
    const out = new Map();
    for (let from = 0; from < 20000; from += 1000) {
      const r = await fetch(CLOUD + '/rest/v1/ar_store_edits?select=item_id,img,img_off&or=(img.not.is.null,img_off.is.true)&order=item_id&limit=1000&offset=' + from,
        { headers: { apikey: CLOUD_KEY }, signal: window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
      if (!r.ok) break;
      const rows = await r.json();
      rows.forEach((x) => out.set(Number(x.item_id), { img: x.img, off: !!x.img_off }));
      if (rows.length < 1000) break;
    }
    return out;
  }
  function load() {
    if (asked) return;
    asked = true;
    fetch(PRODUCT ? '/setup/api/photos' : 'store/img/index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((j) => { index = j || {}; fill(); });
    (PRODUCT ? Promise.resolve(new Map()) : loadEdits()).then((m) => { edits = m; if (index) fill(); }).catch(() => { /* من غير نت: صور الكتالوج */ });
  }
  const imgHtml = (src, back) => (src ? '<img alt="" loading="lazy" decoding="async" src="' + esc(src) + '"' + (back ? ' data-back="' + esc(back) + '"' : '') + '>' : '');
  // مكان الصورة جوه أي شاشة (i مش span: قواعد الـspan بتاعت الشاشات ماتلمسهاش). cls: big (المربع المنقّط والكارت) · plain (الضغطة للزرار اللي تحتها مش للتكبير)
  function pic(id, cls) {
    const n = Number(id) || 0;
    const [src, back] = index ? srcOf(n) : ['', ''];
    return '<i class="ph' + (cls ? ' ' + cls : '') + (index && src === '' ? ' none' : '') + '" data-ph="' + n + '"' + (index ? ' data-src="' + esc(src || '') + '"' : '') + '>' + imgHtml(src || '', back) + '</i>';
  }
  function fill() {
    // أماكن الصور بتاعتنا بس (i.ph): أرقام التليفون في الكروت عليها data-ph برضه وكانت بتتمسح
    const slots = document.querySelectorAll('i.ph[data-ph]');
    if (!slots.length) return;
    if (!asked) { load(); return; }
    loadBooks();
    if (!index) return;
    Array.prototype.forEach.call(slots, (el) => {
      const [src, back] = srcOf(Number(el.getAttribute('data-ph')));
      const s = src || '';
      if (el.getAttribute('data-src') === s && el.classList.contains('none') === (src === '')) return;
      el.setAttribute('data-src', s);
      el.classList.toggle('none', src === '');
      el.innerHTML = imgHtml(s, back);
    });
    getBooks();
  }
  let viewer = null;
  function unview() { if (viewer) { viewer.remove(); viewer = null; } }
  function view(src) {
    unview();
    viewer = document.createElement('div');
    viewer.className = 'ph-view';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-label', 'صورة الصنف');
    viewer.innerHTML = '<img alt="" src="' + esc(src) + '"><button type="button" aria-label="قفل">×</button>';
    viewer.addEventListener('click', unview);
    document.body.appendChild(viewer);
  }

  // ------------------------------------------------------------------ المستمعين (قبل مستمعين الشاشات)
  const zoomable = (e) => (e.target && e.target.closest ? e.target.closest('.ph:not(.plain) img') : null);
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.closest('.ph')) return;
    const back = img.getAttribute('data-back');
    if (back) { img.removeAttribute('data-back'); img.src = back; return; }
    const el = img.closest('.ph');
    img.remove();
    el.classList.add('none');
  }, true);
  document.addEventListener('mousedown', (e) => { if (zoomable(e)) e.preventDefault(); }, true);   // المؤشر يفضل مكانه (خانة الكود)
  document.addEventListener('click', (e) => { const img = zoomable(e); if (!img) return; e.preventDefault(); e.stopImmediatePropagation(); view(img.getAttribute('src')); }, true);
  document.addEventListener('dblclick', (e) => { if (zoomable(e)) e.stopImmediatePropagation(); }, true);
  document.addEventListener('keydown', (e) => {
    if (viewer) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') unview();
      if (!/^F(5|11|12)$/.test(e.key)) e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    hush();
  }, true);
  document.addEventListener('pointerdown', (e) => { if (!(e.target && e.target.closest && e.target.closest('[data-voice]'))) hush(); }, true);
  const host = document.getElementById('windows');
  if (host) {
    let due = false;
    new MutationObserver(() => { if (due) return; due = true; requestAnimationFrame(() => { due = false; fill(); }); }).observe(host, { childList: true, subtree: true });
  }

  // ملفات الاكسل: المكتبة بتنزل أول مرة شاشة تحتاجها بس (كانت نسخة في كل شاشة من أربعة)
  let xlLib = null;
  function xlsx() {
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

  window.AgzaMedia = { mic, dictate, say, hush, smartOn, setSmart, smartAnd, soundItems, soundNames, nameFirst, pic, view, picsChanged, xlsx };
})();
