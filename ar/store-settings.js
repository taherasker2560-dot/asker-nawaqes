/* «إعدادات الموقع» (inside the «طلبات» tab, asker-nawaqes-arabic.html): the owner edits the store site himself
   (owner's request 2026-11-09, Store\IMPROVEMENTS.md item 0): open/closed with a message, the home page title and line,
   the WhatsApp number customers see, hide one item, and type an item's Arabic name (wins over the dictionary and the
   suggestions; empty = back to automatic). Tables ar_store_settings / ar_store_items, RPC ar_store_owner_set_arabic
   (migration ar_store_improvements_1, owner only). */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/store-settings.cjs) ----------
  function cleanPhone(p) {
    let d = String(p || '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
    if (/^201\d{9}$/.test(d)) d = d.slice(1);
    return d === '' ? '' : /^01\d{9}$/.test(d) ? d : null;
  }
  // the pharmacy's numbers for «الدفع بتحويل» (2026-11-17; the same rules as store/pay.js, tests/store-pay.cjs keeps the two in step):
  // Vodafone Cash = a mobile number; InstaPay = an address (name@instapay), a link (https://ipn.eg/…) or a mobile number
  function cleanWallet(v) {
    let d = String(v || '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
    if (/^0020\d{10}$/.test(d)) d = d.slice(3);
    else if (/^20\d{10}$/.test(d)) d = d.slice(2);
    if (/^1[0125]\d{8}$/.test(d)) d = '0' + d;
    return /^01[0125]\d{8}$/.test(d) ? d : '';
  }
  function cleanInstapay(v) {
    const s = String(v || '').trim();
    if (!s) return null;
    if (/^https:\/\/(www\.)?ipn\.eg\/[^\s]{3,180}$/i.test(s)) return { kind: 'link', value: s };
    if (/^[A-Za-z0-9._-]{2,40}@[A-Za-z]{2,20}$/.test(s)) return { kind: 'ipa', value: s.toLowerCase() };
    const w = cleanWallet(s);
    return w ? { kind: 'phone', value: w } : null;
  }
  // the row to save from the form values; null field = not set (the site keeps its built-in words)
  function settingsRow(v) {
    const t = (s, n) => { const x = String(s || '').trim().slice(0, n); return x || null; };
    const wa = cleanPhone(v.whatsapp);
    if (wa === null) return { error: 'رقم الواتساب لازم يكون 11 رقم ويبدأ بـ 01' };
    const row = { is_open: !!v.is_open, closed_message: t(v.closed_message, 300), hero_title: t(v.hero_title, 120), hero_text: t(v.hero_text, 400), whatsapp: wa || null };
    // the site's look for every customer (2026-11-12): a ready color id or «c:#rrggbb», and the night look
    if (v.theme_color !== undefined) {
      const c = String(v.theme_color || '').toLowerCase();
      if (c && !/^[a-z]{2,12}$/.test(c) && !/^c:#[0-9a-f]{6}$/.test(c)) return { error: 'اللون مش مظبوط' };
      row.theme_color = c || null;
      row.theme_night = !!v.theme_night;
    }
    // the transfer numbers (2026-11-17): empty = the option does not show on the site; nothing sent when the columns are not there yet
    if (v.pay_vodafone !== undefined) {
      const raw = String(v.pay_vodafone || '').trim(), w = cleanWallet(raw);
      if (raw && !w) return { error: 'رقم فودافون كاش لازم يكون 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015' };
      row.pay_vodafone = w || null;
    }
    if (v.pay_instapay !== undefined) {
      const raw = String(v.pay_instapay || '').trim(), p = cleanInstapay(raw);
      if (raw && !p) return { error: 'عنوان إنستا باي مش مظبوط: اكتبه زي name@instapay أو رابط ipn.eg أو رقم موبايل' };
      row.pay_instapay = p ? p.value : null;
    }
    return { row };
  }
  // the most boxes one order may hold of an item (2026-11-19, ar_store_items.max_per_order): empty = no limit of his own; otherwise a whole number 1..20 (the site's own limit per line is 20)
  function cleanMaxQty(v) {
    const s = String(v == null ? '' : v).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).trim();
    if (s === '') return { value: null };
    if (!/^\d{1,3}$/.test(s)) return { error: 'اكتب رقم صحيح من 1 لـ 20، أو سيبه فاضي لو مفيش حد' };
    const n = Number(s);
    return n >= 1 && n <= 20 ? { value: n } : { error: 'الحد لازم يكون من 1 لـ 20 علبة' };
  }
  const api = { cleanPhone, cleanWallet, cleanInstapay, settingsRow, cleanMaxQty };
  root.AskerStoreSettingsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the section ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  let found = [];
  // the site's default look: the bot's 25 colors (ar/settings.js) + any color; the customer can still change it on his phone
  let themeReady = false, themeColor = 'flame', payReady = false;
  function drawTheme(color, night) {
    const S = root.AskerSettings, box = $('ssThemePick');
    if (!S || !box) return;
    themeColor = color;
    if (night !== undefined) $('ssThemeNight').checked = night;
    box.innerHTML = S.PRESETS.map((p) => `<button type="button" role="radio" aria-checked="${p.id === color}" data-sscolor="${p.id}" class="accent${p.id === color ? ' on' : ''}"><span style="background:${S.palette(p.hex, false).main}"></span>${p.name}</button>`).join('');
    const custom = /^c:#[0-9a-f]{6}$/.test(color);
    $('ssThemeCustom').value = custom ? color.slice(2) : (S.PRESETS.find((p) => p.id === color) || S.PRESETS[0]).hex;
    $('ssThemeCustomRow').classList.toggle('on', custom);
  }

  function say(id, text, kind) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  async function open() {
    if (!db() || !$('ssOpen')) return;
    // '*': theme_color / theme_night exist only after migration 202611120600
    const { data, error } = await db().from('ar_store_settings').select('*').eq('id', 1).maybeSingle();
    if (error) return say('ssStatus', 'الإعدادات مش متاحة لسه: ' + error.message, 'bad');
    const s = data || { is_open: true };
    themeReady = 'theme_color' in s;
    if ($('ssThemeBox')) $('ssThemeBox').hidden = !themeReady;
    if (themeReady) drawTheme(s.theme_color || 'flame', !!s.theme_night);
    $('ssOpen').checked = s.is_open !== false;
    $('ssClosedMsg').value = s.closed_message || '';
    $('ssHeroTitle').value = s.hero_title || '';
    $('ssHeroText').value = s.hero_text || '';
    $('ssWhatsapp').value = s.whatsapp || '';
    // the transfer numbers exist only after migration 202611170100
    payReady = 'pay_vodafone' in s;
    if ($('ssPayBox')) $('ssPayBox').hidden = !payReady;
    if (payReady) { $('ssPayVodafone').value = s.pay_vodafone || ''; $('ssPayInstapay').value = s.pay_instapay || ''; }
    say('ssStatus', '');
  }
  async function save() {
    const v = { is_open: $('ssOpen').checked, closed_message: $('ssClosedMsg').value, hero_title: $('ssHeroTitle').value, hero_text: $('ssHeroText').value, whatsapp: $('ssWhatsapp').value };
    if (themeReady) { v.theme_color = themeColor; v.theme_night = $('ssThemeNight').checked; }
    if (payReady) { v.pay_vodafone = $('ssPayVodafone').value; v.pay_instapay = $('ssPayInstapay').value; }
    const r = settingsRow(v);
    if (r.error) return say('ssStatus', r.error, 'bad');
    $('ssSave').disabled = true;
    try {
      const { error } = await db().from('ar_store_settings').upsert({ id: 1, ...r.row, updated_at: new Date().toISOString() });
      if (error) throw error;
      say('ssStatus', r.row.is_open ? 'اتحفظت، والموقع مفتوح' : 'اتحفظت، والموقع مقفول دلوقتي', 'good');
    } catch (e) {
      say('ssStatus', 'ماتحفظتش: ' + e.message, 'bad');
    } finally {
      $('ssSave').disabled = false;
    }
  }
  function itemCard(it) {
    // the maximum per order exists only after migration 202611190200 (the column comes back with select *)
    const hasMax = 'max_per_order' in it;
    return `<div class="ss-item" data-item="${esc(it.id)}">
      <strong dir="ltr">${esc(it.name)}</strong>
      <span class="hint">${it.status === 'available' ? 'متوفر · ' + esc(it.price) + ' ج' : it.status === 'on_order' ? 'بالطلب' : 'غير متوفر'}${it.hidden ? ' · <b>مخفي من الموقع</b>' : ''}${hasMax && it.max_per_order ? ' · <b>أقصى كمية في الطلب ' + esc(it.max_per_order) + '</b>' : ''}</span>
      <label class="ss-label" for="ar-${esc(it.id)}">الاسم العربي في الموقع</label>
      <div class="ss-row"><input id="ar-${esc(it.id)}" type="text" maxlength="250" value="${esc(it.arabic_name || '')}" placeholder="فاضي = تلقائي" />
        <button type="button" class="small" data-ar>احفظ الاسم</button></div>
      ${hasMax ? `<label class="ss-label" for="mx-${esc(it.id)}">أقصى كمية في الطلب الواحد (علب)</label>
      <div class="ss-row"><input id="mx-${esc(it.id)}" type="text" inputmode="numeric" maxlength="3" value="${it.max_per_order ? esc(it.max_per_order) : ''}" placeholder="فاضي = من غير حد" />
        <button type="button" class="small" data-max>احفظ الحد</button></div>` : ''}
      <button type="button" class="secondary small" data-hide="${it.hidden ? '0' : '1'}">${it.hidden ? 'أظهره في الموقع' : 'اخفيه من الموقع'}</button>
    </div>`;
  }
  async function search() {
    const q = $('ssQ').value.trim().replace(/[^0-9A-Za-zء-ي ]+/g, ' ').trim();
    if (q.length < 2) return say('ssItemStatus', 'اكتب حرفين على الأقل', 'bad');
    let req = db().from('ar_store_items').select('*');
    for (const w of q.split(/\s+/).filter((x) => x.length >= 2).slice(0, 5)) req = req.or(`name.ilike.*${w}*,arabic_name.ilike.*${w}*`);
    const { data, error } = await req.eq('is_listed', true).order('status').order('name').limit(15);
    if (error) return say('ssItemStatus', 'مقدرتش أدوّر: ' + error.message, 'bad');
    found = data || [];
    say('ssItemStatus', found.length ? '' : 'مفيش صنف بالاسم ده');
    $('ssItems').innerHTML = found.map(itemCard).join('');
  }
  async function setArabic(id, btn) {
    btn.disabled = true;
    try {
      const it = found.find((x) => String(x.id) === String(id));
      const value = $('ar-' + id).value.replace(/\s+/g, ' ').trim();
      const shown = await root.AskerItemMedia.saveArabic(Number(id), it && it.name, value);   // the shortages and the reading of the messages too, like the item sheet
      $('ar-' + id).value = shown;
      if (it) it.arabic_name = shown;
      say('ssItemStatus', 'الاسم اتحفظ، وهيظهر في الموقع على طول', 'good');
    } catch (e) {
      say('ssItemStatus', 'ماتحفظش: ' + e.message, 'bad');
    } finally { btn.disabled = false; }
  }
  // the owner's cap for one item: the site refuses more than this in one order (the smaller of it and the boxes in stock); empty clears it
  async function setMax(id, btn) {
    const c = cleanMaxQty($('mx-' + id).value);
    if (c.error) return say('ssItemStatus', c.error, 'bad');
    btn.disabled = true;
    try {
      const { error } = await db().from('ar_store_items').update({ max_per_order: c.value }).eq('id', Number(id));
      if (error) throw error;
      const it = found.find((x) => String(x.id) === String(id));
      if (it) it.max_per_order = c.value;
      $('ssItems').innerHTML = found.map(itemCard).join('');
      say('ssItemStatus', c.value ? 'الحد اتحفظ: أقصى ' + c.value + ' في الطلب الواحد، وهيظهر في الموقع على طول' : 'الحد اتشال: الصنف رجع للموجود بس', 'good');
    } catch (e) {
      btn.disabled = false;
      say('ssItemStatus', 'ماتحفظش: ' + e.message, 'bad');
    }
  }
  async function setHidden(id, hidden, btn) {
    btn.disabled = true;
    try {
      const { error } = await db().from('ar_store_items').update({ hidden }).eq('id', Number(id));
      if (error) throw error;
      const it = found.find((x) => String(x.id) === String(id));
      if (it) it.hidden = hidden;
      $('ssItems').innerHTML = found.map(itemCard).join('');
      say('ssItemStatus', hidden ? 'الصنف اتخفى من الموقع' : 'الصنف رجع يظهر في الموقع', 'good');
    } catch (e) {
      btn.disabled = false;
      say('ssItemStatus', 'ماتغيّرش: ' + e.message, 'bad');
    }
  }
  $('ssThemePick')?.addEventListener('click', (e) => { const b = e.target.closest('[data-sscolor]'); if (b) drawTheme(b.dataset.sscolor); });
  const customPick = (e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) drawTheme('c:' + e.target.value.toLowerCase()); };
  $('ssThemeCustom')?.addEventListener('input', customPick);
  $('ssThemeCustom')?.addEventListener('change', customPick);
  $('ssSave')?.addEventListener('click', save);
  $('ssSearch')?.addEventListener('click', search);
  $('ssQ')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  $('ssItems')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-item]');
    if (!card) return;
    const ar = e.target.closest('[data-ar]');
    if (ar) return setArabic(card.dataset.item, ar);
    const mx = e.target.closest('[data-max]');
    if (mx) return setMax(card.dataset.item, mx);
    const h = e.target.closest('[data-hide]');
    if (h) return setHidden(card.dataset.item, h.dataset.hide === '1', h);
  });
  root.AskerStoreSettings = { open };
})(typeof window === 'undefined' ? globalThis : window);
