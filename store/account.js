/* «حسابي» on the store site (owner 2026-11-13, IDEAS row 1: «رابط نبعته للعملاء … يخش على حسابه بس هو لوحده … ولما وقوف يظهر
   له إن هو موقوف … ويقدر يطلب من المخزن بتاعنا أو يطلب حاجات نجيبها له»; his answers: account and ordering together, «موقوف»
   = his own button, a stopped customer orders cash only, the others choose on account or cash, the full statement with items).
   The owner sends the customer's personal link from the bot (store.html#me=<secret>). The secret stays on the customer's phone,
   so the site opens his account next time too. The server (ar_customer_view / ar_customer_place_order, migration
   202611132100) gives nothing but that one customer's rows; the order goes through the store's own checks and prices.
   Loaded before store/store.js: it takes the secret out of the address first, store.js then routes to #account. */
(function (root) {
  'use strict';
  const KEY = 'asker_store_customer';
  const CRUMB = 0.5; // under half a pound either way = settled (as in the bot)
  const PAGE = 100;

  // ---------- pure helpers (also used by tests/store-account.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  function tokenFromHash(h) {
    const m = /^#?me=([0-9a-f]{64})$/.exec(String(h || ''));
    return m ? m[1] : null;
  }
  function money(n) {
    const v = Math.abs(num(n)) < 0.005 ? 0 : num(n);
    const frac = Math.abs(v % 1) > 0.005;
    return v.toLocaleString('en-US', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
  }
  // the balance as the customer reads it
  function balanceWords(b) {
    const v = num(b);
    if (v > CRUMB) return { cls: 'owe', text: `عليك ${money(v)} ج` };
    if (v < -CRUMB) return { cls: 'paid', text: `ليك عندنا ${money(-v)} ج` };
    return { cls: 'zero', text: 'حسابك خالص' };
  }
  function moveTitle(m) {
    const t = num(m.total), p = num(m.paid);
    if (m.kind === 'sale') return { cls: 's', text: `فاتورة ${money(t)} ج` };
    if (m.kind === 'return') return { cls: 'r', text: `مرتجع ${money(Math.abs(t))} ج` };
    if (m.kind === 'refund') return { cls: 'f', text: `رجّعنالك ${money(Math.abs(p))} ج` };
    return { cls: 'p', text: `دفعة ${money(p)} ج` };
  }
  function afterText(b) {
    const v = num(b);
    if (v > CRUMB) return `بعدها: عليك ${money(v)}`;
    if (v < -CRUMB) return `بعدها: ليك ${money(-v)}`;
    return 'بعدها: خالص';
  }
  function itemsWord(n) {
    if (n === 1) return 'صنف واحد';
    if (n === 2) return 'صنفين';
    if (n >= 3 && n <= 10) return `${n} أصناف`;
    return `${n} صنف`;
  }
  // a line: «1 علبة · 66.70», «2 وحدة · 100» (pack price × (packs + units / units in a pack) − its discount)
  const lineValue = (l) => num(l.s) * (num(l.p) + num(l.u) / (num(l.k) > 0 ? num(l.k) : 1)) - num(l.d);
  function qtyText(l) {
    const out = [];
    if (num(l.p)) out.push(`${num(l.p)} علبة`);
    if (num(l.u)) out.push(`${num(l.u)} وحدة`);
    return out.join(' و') || '0';
  }
  const itemsOf = (m) => ((m.kind === 'sale' || m.kind === 'return') && Array.isArray(m.items) ? m.items : []);
  function discountOf(m) {
    const it = itemsOf(m);
    if (!it.length) return 0;
    const d = Math.abs(it.reduce((s, l) => s + lineValue(l), 0)) - Math.abs(num(m.total));
    return d > 0.5 ? Math.round(d * 100) / 100 : 0;
  }
  function parseAt(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d))?/.exec(String(s || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
  }
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (t) => { const h = t.getHours(); return `${h % 12 || 12}:${pad(t.getMinutes())} ${h < 12 ? 'ص' : 'م'}`; };
  const dayKey = (t) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  const dateText = (t) => (t ? `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}` : '');
  function dayLabel(t, now) {
    if (!t) return '';
    const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
    if (diff === 0) return 'النهارده';
    if (diff === 1) return 'امبارح';
    return dateText(t);
  }
  // «آخر تحديث النهارده 8:10 م» from the server's time (timestamptz)
  function updatedText(iso, now) {
    const t = iso ? new Date(iso) : null;
    if (!t || isNaN(t)) return '';
    const d = dayLabel(t, now);
    return `آخر تحديث ${d === 'النهارده' || d === 'امبارح' ? d + ' ' + clock(t) : d}`;
  }
  function movesFor(moves, filter) {
    if (filter === 'sales') return moves.filter((m) => m.kind === 'sale' || m.kind === 'return');
    if (filter === 'payments') return moves.filter((m) => m.kind === 'payment' || m.kind === 'refund' || num(m.paid) !== 0);
    return moves;
  }
  // how he pays: a stopped customer pays cash, whatever was picked; a transfer (Vodafone Cash / InstaPay, 2026-11-17) is kept as picked:
  // it is paid before he collects, so it is never «على حسابي» (the server only knows account / cash: store.js sends cash + a note)
  const payOf = (stopped, wanted) => (wanted === 'vodafone' || wanted === 'instapay' ? wanted : stopped || wanted === 'cash' ? 'cash' : 'account');
  // where the PDF starts: his last payment, else the first movement of this month, else the oldest one on the page
  function pdfStart(moves, now) {
    const asc = [...moves].sort((a, b) => String(a.at).localeCompare(String(b.at)) || num(a.id) - num(b.id));
    const pays = asc.filter((m) => m.kind === 'payment');
    if (pays.length) return pays[pays.length - 1].id;
    const month = asc.find((m) => { const t = parseAt(m.at); return t && t.getFullYear() === now.getFullYear() && t.getMonth() === now.getMonth(); });
    return month ? month.id : asc.length ? asc[0].id : null;
  }
  const TEXTS = {
    stopped: 'حسابك موقوف دلوقتي',
    stoppedMore: 'تقدر تطلب عادي، والدفع كاش عند الاستلام. ولو عندك سؤال كلّمنا.',
    link: 'الرابط ده مبقاش شغال. اطلب رابط جديد من الصيدلية.',
    down: 'مقدرتش أجيب حسابك. اتأكد من النت وجرب تاني.',
    order: '🛒 اطلب من الصيدلية',
    orderCash: '🛒 اطلب (كاش عند الاستلام)',
    pdf: '📄 الكشف PDF',
    pdfBusy: 'بيعمل الكشف…',
    pdfBad: 'الكشف ما اتعملش. جرب تاني.',
    call: '📞 كلّمنا',
    chat: '💬 كلّمنا',
    // the four big buttons and «المزيد» (owner 2026-11-23, mockup customer_qr_2026-11-23) and the install box at the top after the counter's QR
    talk: '💬 كلّم الصيدلية',
    talkHint: 'اكتب أو ابعت فويس',
    more: 'المزيد',
    qrInstall: '📲 خلّي حسابك على شاشة موبايلك',
    qrInstallHint: 'دوسة واحدة، وبعد كده تفتحه من الأيقونة',
    // a customer's link opened on someone else's phone (owner 2026-11-14: his test messages went under a customer's name)
    notMine: 'مش ده حسابك؟',
    forgetAsk: 'الموبايل هينسى الحساب ده. لو هو حسابك، افتح الرابط تاني من الواتس. تمام؟',
    older: 'اعرض أقدم',
    loading: 'بيجيب حسابك…',
    none: 'مفيش حركات في حسابك.',
    noneKind: 'مفيش حركات من النوع ده في اللي ظاهر.',
    payH: 'الدفع',
    payAccount: 'على حسابي',
    payCash: 'كاش عند الاستلام',
    payStopped: 'حسابك موقوف، فالطلب كاش عند الاستلام بس.',
    // a person of the owner's house (store/family.js): the account is not his to control
    payMemberCash: 'الدفع كاش عند الاستلام. الآجل لصاحب الحساب.',
    memberName: 'أهلاً يا {n} · حساب {o}',
    memberHi: 'أهلاً يا {n}',
    memberHint: 'ده حساب {o}. تقدر تطلب، وتشوف مشترياتك وأدويتك، وتظبط منبهك.',
    month: 'اشتريت الشهر ده',
    monthPaid: 'دفعت الشهر ده',
    home: 'الرئيسية',
    all: 'الكل',
    sales: 'المشتريات',
    payments: 'المدفوعات',
    items: 'أصنافي',
    title: 'حسابي',
    every10: 'بيتحدث كل 10 دقايق',
    install: '📲 ثبّت التطبيق الآن',
    installWhy: 'عشان تفتح حسابك وتطلب مننا بدوسة واحدة من الشاشة الرئيسية',
    // after the hand-off to Chrome: the browser only installs on a tap, so one more (big) tap
    installAgain: '📲 دوسة كمان ويتثبت',
    // the hand-off to Chrome did not move the page (this browser ignores the link, or Chrome is not on the phone): the way from this browser's own menu
    installStay: 'ماقدرتش أفتحه في كروم لوحدي. من قايمة المتصفح (⋮ أو ≡) اختار «فتح في كروم» لو موجودة، أو «إضافة إلى الشاشة الرئيسية».',
    installWait: 'استنى ثانية…',
    // iPhone: no browser there installs by itself; a big guide pointing at the Share button
    guideTitle: 'التثبيت على الآيفون في 3 دوسات:',
    guide1: 'دوس زرار المشاركة ⬆️ اللي تحت',
    guide2: 'انزل واختار «إضافة إلى الشاشة الرئيسية»',
    guide3: 'دوس «إضافة» فوق',
    guideOk: 'تمام',
    // the pharmacy's own phone (the bot signed in): a look only
    backBot: '→ رجوع للسيستم',
    feedback: '📝 شكوى أو اقتراح',
    feedbackHint: 'اكتبها أو سجّلها فويس',
    preview: 'ده حساب العميل زي ما هو هيشوفه. على موبايلك مش بيتحفظ ولا بيتثبت.',
    installIos: 'على الآيفون: دوس زرار المشاركة ⬆️، وبعدين «إضافة إلى الشاشة الرئيسية». لو مش لاقيها، افتح الرابط في سفاري.',
    installAndroid: 'لو «صيدلية عسكر» موجودة على شاشة موبايلك يبقى متثبتة: افتحها من هناك. ولو لأ: دوس ⋮ فوق في كروم، وبعدين «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
    installFirefox: 'في فايرفوكس: دوس ⋮، وبعدين «تثبيت» أو «إضافة إلى الشاشة الرئيسية».',
    // Samsung Internet's own install is blocked by Google Play Protect: open the account in Chrome (2026-11-16)
    installSamsung: 'متصفح سامسونج تثبيته بيطلّع رسالة «تطبيق غير آمن». افتح الرابط في كروم، وبعدين دوس «ثبّت التطبيق الآن».',
    installOther: 'افتح قايمة المتصفح (⋮ أو ≡)، واختار «تثبيت» أو «إضافة إلى الشاشة الرئيسية».',
    scan: '📷 كرّر دواك بالباركود',
    // the home page's box, for anyone who opens the site's link, a customer or not (owner 2026-11-17)
    homeInstall: '📲 ثبّته',
    homeAgain: '📲 دوسة كمان',
    homeBusy: '…',
    installed: 'اتنزّل: هتلاقي «صيدلية عسكر» على الشاشة الرئيسية، وبتفتح على حسابك على طول.',
  };
  // installing on his phone (owner 2026-11-13 «والعميل يثبته عنده ازاى»): the app's icon opens on HIS account. The manifest
  // is the store's own (manifest-store.json) with the start page carrying his link; all addresses absolute (it is read from
  // a blob: address on the phone).
  function manifestFor(token, pageUrl) {
    const page = new URL('store.html', String(pageUrl || '').replace(/#.*$/, ''));
    const abs = (p) => new URL(p, page).href;
    return {
      id: 'store.html', name: 'صيدلية عسكر', short_name: 'صيدلية عسكر', description: 'حسابك في صيدلية عسكر', lang: 'ar', dir: 'rtl',
      start_url: page.href + '#me=' + token, scope: abs('./'), display: 'standalone', background_color: '#ffffff', theme_color: '#217bab',
      icons: [
        { src: abs('icons/arabic-192.png?v=logo2'), sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: abs('icons/arabic-512.png?v=logo2'), sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: abs('icons/arabic-maskable-192.png?v=logo2'), sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: abs('icons/arabic-maskable-512.png?v=logo2'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    };
  }
  const isIos = (ua, platform, touch) => /iPad|iPhone|iPod/.test(String(ua || '')) || (platform === 'MacIntel' && Number(touch) > 1);
  // the steps for HIS browser when it does not offer a one-tap install (owner 2026-11-13: «لو المتصفح فايرفوكس او اي متصفح
  // تاني»); every browser on an iPhone adds it the same way (Share)
  function installSteps(ua, platform, touch) {
    const u = String(ua || '');
    if (isIos(u, platform, touch)) return TEXTS.installIos;
    if (/SamsungBrowser/.test(u)) return TEXTS.installSamsung;
    if (/Firefox|FxiOS/.test(u)) return TEXTS.installFirefox;
    if (/OPR\/|Opera|EdgA\/|YaBrowser|UCBrowser|MiuiBrowser|HuaweiBrowser|HeyTap/.test(u)) return TEXTS.installOther;
    if (/Chrome\//.test(u)) return TEXTS.installAndroid;
    return TEXTS.installOther;
  }
  // an Android browser other than Chrome (Firefox, Samsung, …): it can open the same account in Google Chrome, where the
  // install is one tap (owner 2026-11-13: «يظهر له الخيار بين الفايرفوكس وبين … بتاع جوجل»)
  const offerChrome = (ua) => /Android/i.test(String(ua || '')) && /Firefox|SamsungBrowser|OPR\/|Opera|EdgA\/|YaBrowser|UCBrowser|MiuiBrowser|HuaweiBrowser|HeyTap/.test(String(ua || ''));
  // Samsung Internet makes its own app when it installs a web app, and Google Play Protect blocks that one: «Unsafe app blocked — this app was built for an
  // older version of Android» (owner 2026-11-16: a customer, Maryam, got it on her phone; Progressier reports the same for every site on Samsung Internet).
  // So there the browser's own install is never offered: the account goes to Chrome, which installs it properly.
  const mintsOwnApp = (ua) => /Android/i.test(String(ua || '')) && /SamsungBrowser/.test(String(ua || ''));
  // what the install button does: the browser's own prompt (Chrome and the like), a hand-off to Chrome, the iPhone guide, or the written steps
  function installPlan(ua, platform, touch, hasPrompt, handedOff) {
    if (hasPrompt && !mintsOwnApp(ua)) return 'prompt';
    if (offerChrome(ua) && !handedOff) return 'chrome';
    if (isIos(ua, platform, touch)) return 'guide';
    // Android and Chrome did not offer the install (owner 2026-11-21: «الناس بتدوس عليها ما بتعملش اي حاجه»: measured on the live page, the button waited, then wrote «دوس ⋮ في كروم» in small print):
    // that is a Chrome that cannot install here: the link opened inside another app (Facebook, Telegram … or a Custom Tab, whose menu has no «تثبيت»), or the app is already installed. A normal Chrome tab gets
    // the offer, so the page is sent there once (the same hand-off the other browsers get); back from it with still no offer, the steps (and «it may be installed already») show.
    if (/Android/i.test(String(ua || '')) && !handedOff) return 'chrome';
    return 'steps';
  }
  // the link that opens this page in Chrome on Android (an intent: link cannot carry the #me= part, so the secret rides in
  // ?me=, which the page takes out of the address at once); with no Chrome on the phone it opens here again
  // token = null: the plain site (a visitor who is not a customer, owner 2026-11-17: «حتى لو هو مش عميل»)
  function chromeIntent(pageUrl, token) {
    const page = new URL('store.html', String(pageUrl || '').replace(/[?#].*$/, ''));
    // install=1: Chrome opens ready to install; with no Chrome the fallback page shows this browser's steps
    const q = (token ? 'me=' + token + '&' : '') + 'install=1';
    const back = page.href + '?' + q;
    return `intent://${page.host}${page.pathname}?${q}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(back)};end`;
  }
  function tokenFromSearch(s) {
    const m = /[?&]me=([0-9a-f]{64})(?:&|$)/.exec(String(s || ''));
    return m ? m[1] : null;
  }
  // the address without ?me=… (other parts kept)
  function dropMe(s) {
    const rest = String(s || '').replace(/^\?/, '').split('&').filter((p) => p && !/^(me|install)=/.test(p) && p !== 'from=qr');
    return rest.length ? '?' + rest.join('&') : '';
  }
  const api = { tokenFromHash, tokenFromSearch, dropMe, offerChrome, mintsOwnApp, installPlan, chromeIntent, money, balanceWords, moveTitle, afterText, itemsWord, qtyText, lineValue, discountOf, parseAt, dayLabel, updatedText, movesFor, payOf, pdfStart, manifestFor, isIos, installSteps, TEXTS, KEY };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') { root.AskerStoreAccountLib = api; return; }
  root.AskerStoreAccountLib = api;

  // ---------- the page ----------
  // the pharmacy's own phone = the bot is signed in here (the owner or a staff member; the bot keeps its sign-in under
  // sb-…-auth-token on this same site). A customer's link opened there is only a look at that account: nothing kept on the
  // phone (this tab only), no own manifest, no install, a way back to the bot (owner 2026-11-13: «طلعني من السيستم … ومش
  // عارف اخرج منه»: the bot is installed with the same scope, so the link opened inside the bot's window and stayed).
  const pharmacyPhone = (() => { try { return Object.keys(localStorage).some((k) => /^sb-[a-z0-9]+-auth-token$/.test(k)); } catch (e) { return false; } })();
  const box = () => (pharmacyPhone ? sessionStorage : localStorage);
  const keep = {
    get() { try { return box().getItem(KEY) || null; } catch (e) { return null; } },
    set(v) { try { if (v) box().setItem(KEY, v); else box().removeItem(KEY); } catch (e) { /* private window */ } },
  };
  // a customer's link kept on the pharmacy's phone before this: forgotten
  if (pharmacyPhone) { try { localStorage.removeItem(KEY); } catch (e) { /* private window */ } }
  // the link just opened: keep the secret, take it out of the address (it is never shown or shared again), open «حسابي»
  // (#me= from WhatsApp; ?me= when another browser sent him to Chrome)
  const fromLink = tokenFromHash(location.hash) || tokenFromSearch(location.search);
  // sent here by the install button from another browser (?install=1): in Chrome one more tap installs; anywhere else
  // (no Chrome on the phone) this browser's steps show at once
  // (also from the plain site, no link: its home box sends a visitor to Chrome the same way)
  const handedOff = /[?&]install=1(?:&|$)/.test(location.search);
  // «from=qr» = opened from the QR on his card at the counter (owner 2026-11-23); it only leaves the address with the secret (dropMe): the install box is on top
  // for the WhatsApp link too since the same day
  if (fromLink) {
    keep.set(fromLink);
    try { history.replaceState(null, '', location.pathname + dropMe(location.search) + '#account'); } catch (e) { location.hash = 'account'; }
  } else if (handedOff) {
    try { history.replaceState(null, '', location.pathname + dropMe(location.search) + location.hash); } catch (e) { /* the address keeps ?install=1: harmless */ }
  }
  let token = keep.get();
  if (token && !/^[0-9a-f]{64}$/.test(token)) { keep.set(null); token = null; }
  // (no jump to «حسابي» on a plain open any more: inside the installed bot that took the owner's store away; the customer's
  // own icon starts on his link anyway)
  const standalone = () => !!((root.matchMedia && root.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true);
  // his own manifest: installing from this phone makes an icon that opens on his account
  const manifestLink = document.querySelector('link[rel="manifest"]');
  const storeManifest = manifestLink && manifestLink.getAttribute('href');
  let manifestUrl = null;
  function useManifest(on) {
    if (!manifestLink) return;
    if (manifestUrl) { URL.revokeObjectURL(manifestUrl); manifestUrl = null; }
    if (!on || !token) { manifestLink.setAttribute('href', storeManifest); return; }
    try {
      manifestUrl = URL.createObjectURL(new Blob([JSON.stringify(manifestFor(token, location.href))], { type: 'application/manifest+json' }));
      manifestLink.setAttribute('href', manifestUrl);
    } catch (e) { /* the store's own manifest stays */ }
  }
  useManifest(!pharmacyPhone);
  // Chrome's «install» (store/store.js keeps it for the home's box too); null when the phone does not offer it
  let installEvt = null, installNote = '', installBusy = false, guide = false, installReady = false;
  const waiters = [];
  // the offer can come late (a slow phone checks the manifest and the icons first): if the steps were already written for want of it, they give way to «دوسة كمان» (the button pulses): the next tap installs
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (installNote && !standalone()) { installNote = ''; installReady = true; } waiters.splice(0).forEach((w) => w()); draw(); });
  window.addEventListener('appinstalled', () => { installEvt = null; installNote = TEXTS.installed; draw(); });
  // Chrome may offer the install a moment after the page opens: wait for it a little (still inside the tap)
  const waitOffer = (ms) => new Promise((ok) => { if (installEvt) return ok(); waiters.push(ok); setTimeout(ok, ms); });
  if (handedOff && offerChrome(navigator.userAgent)) installNote = installSteps(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let client = null;
  // st: { c: {id, name, balance}, stopped, month, data_at, phone, moves, more, busy, error, filter, open:Set, pay, pdf }
  // me: who opens this page: the owner of the account, or a person of his house (store/family.js, 2026-11-18) with what the owner allowed him:
  // no total (the server sends none: balance null) and / or cash only (memberCash)
  const st = { c: null, me: { role: 'owner' }, memberCash: false, stopped: false, month: null, data_at: null, phone: null, moves: [], more: false, busy: false, error: '', tab: 'home', open: new Set(), pay: 'account', pdf: '', cartTotal: null };
  const hideBal = () => !!st.c && st.me.role === 'member' && st.c.balance == null;
  const noCredit = () => st.stopped || st.memberCash;
  const fillT = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? String(v[k]) : m));
  const PAY = () => root.AskerStorePay || null;
  // how this order is paid: a customer with his link: account / cash / a transfer; a visitor: cash or a transfer. A transfer that is
  // not set up (the owner removed the number) falls back to cash.
  function effectivePay() {
    const P = PAY();
    const want = st.pay === 'vodafone' || st.pay === 'instapay' ? (P && P.methods().includes(st.pay) ? st.pay : 'cash') : st.pay;
    return token ? payOf(noCredit(), want) : want === 'vodafone' || want === 'instapay' ? want : 'cash';
  }
  const isTransfer = (m) => m === 'vodafone' || m === 'instapay';
  // the box on the home page («نزّل الصيدلية»): for anyone who opens the site's link, a customer or not (owner 2026-11-17: «لما أبعت رابط
  // الموقع لحد يعرف يثبته هو، حتى لو هو مش عميل»). A customer with his link has the same button first thing on his account, so he is not shown it twice;
  // not on the pharmacy's own phone, not inside the installed app, and on a computer only when the browser offers the install.
  const touchy = () => (navigator.maxTouchPoints > 0) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  function homeInstall() {
    const box = $('installBox');
    if (!box) return;
    const show = !pharmacyPhone && !standalone() && !token && (touchy() || !!installEvt);
    box.hidden = !show;
    if (!show) return;
    const again = (handedOff || installReady) && !installNote, btn = $('installBtn'), note = $('installNote');
    if (btn) {
      btn.disabled = installBusy;
      btn.textContent = installBusy ? TEXTS.homeBusy : again ? TEXTS.homeAgain : TEXTS.homeInstall;
      btn.classList.toggle('pulse', again);
    }
    if (note) { note.hidden = !installNote; note.textContent = installNote || ''; }
  }

  function showLinked(on) {
    document.querySelectorAll('[data-acct]').forEach((el) => { el.hidden = !on; });
    // his name comes from the pharmacy's card: the name box is not needed
    ['cName', 'cNameLbl'].forEach((id) => { const el = $(id); if (el) el.hidden = !!on; });
    const cash = $('cashNote');
    if (cash) cash.hidden = !!on;
  }
  async function load(older) {
    if (!client || !token || st.busy) return;
    st.busy = true; st.error = '';
    draw();
    try {
      const last = older ? st.moves[st.moves.length - 1] : null;
      const args = { p_token: token, p_limit: PAGE };
      // the owner's look on the pharmacy's own phone (the bot's «👁 شوف صفحته»): not counted as the customer opening his link (migration 202611170400)
      if (pharmacyPhone) args.p_preview = true;
      if (last) { args.p_before_at = last.at; args.p_before_id = last.id; }
      const { data, error } = await client.rpc('ar_customer_view', args);
      if (error) throw error;
      if (!data || !data.ok) {
        if (data && data.error === 'link') { keep.set(null); token = null; st.c = null; st.items = null; showLinked(false); useManifest(false); st.error = TEXTS.link; return; }
        throw new Error('bad');
      }
      if (!older) {
        Object.assign(st, { c: data.customer, me: data.me && data.me.role === 'member' ? data.me : { role: 'owner' }, stopped: !!data.stopped, month: data.month, data_at: data.data_at, phone: data.phone, moves: [] });
        st.memberCash = st.me.role === 'member' && st.me.on_account === false;
        if (noCredit()) st.pay = 'cash';
        // «👨‍👩‍👧 أهل البيت» (store/family.js): only the owner of the account has it; the people of his house never do
        if (root.AskerStoreFamily) root.AskerStoreFamily.attach(client, token, st.me.role !== 'member', draw);
        if (root.AskerStoreRegular) root.AskerStoreRegular.load(client, token, { moves: () => st.moves, redraw: draw });   // his regular items (store/regular.js); the buttons appear when they arrive
        if (root.AskerStoreAlarm && root.AskerStoreAlarm.attach) root.AskerStoreAlarm.attach(client);   // the dose alarm's push (store/alarm.js, stage 2)
        // «🔔 تنبيه حركة الحساب» (2026-11-18, store/acctpush.js): only the owner of the account, never the pharmacy's own phone
        if (root.AskerStoreAcctPush) root.AskerStoreAcctPush.attach(client, token, st.me.role !== 'member' && !pharmacyPhone);
        const ph = $('cPhone');
        if (ph && !ph.value && data.phone) ph.value = /^20\d{10}$/.test(data.phone) ? '0' + data.phone.slice(2) : data.phone;
        drawPay();
      }
      const seen = new Set(st.moves.map((m) => m.id));
      st.moves.push(...(data.moves || []).filter((m) => !seen.has(m.id)));
      st.more = !!data.more;
      if (!older && st.items) st.items.fresh();   // his account was read again: so are his items
      showLinked(true);
    } catch (e) {
      st.error = TEXTS.down;
    } finally {
      st.busy = false;
      draw();
    }
  }
  // the items' pictures (owner 2026-11-16: «الصور تبان فى الحساب لما ابعتله رابط حسابه مش الكشف بس»): when an invoice's items are opened, the store's picture of each
  // (ar/item-photos.js: by exact name from the store's items), a tap on it opens the item's page in the store; no picture = the line as before
  const photos = new Map(), photoAsked = new Set();
  const nameKey = (l) => String((l && l.n) || '').trim();
  async function loadPhotos(items) {
    const P = root.AskerItemPhotos;
    const want = [...new Set(items.map(nameKey).filter((n) => n && !photoAsked.has(n)))];
    if (!P || !client || !want.length) return;
    want.forEach((n) => photoAsked.add(n));
    try {
      const got = await P.forNames(client, want);
      got.forEach((v, k) => photos.set(k, v));
      if (got.size) draw();
    } catch (e) { /* no pictures: the lines stay as they are */ }
  }
  function lineHtml(l) {
    const ph = photos.get(nameKey(l));
    return `<div${ph ? ' class="has-pic"' : ''}>` + (ph ? (ph.url ? `<a class="ac-pic" href="#item=${esc(ph.id)}"><img src="${esc(ph.img.src)}" alt=""></a>` : `<span class="ac-pic"><img src="${esc(ph.img.src)}" alt=""></span>`) : '') +
      `<span dir="ltr" translate="no">${esc(l.n)}</span><span>${esc(qtyText(l))} · ${esc(money(lineValue(l)))}</span></div>`;
  }
  function moveHtml(m) {
    const t = moveTitle(m), at = parseAt(m.at), items = itemsOf(m), open = st.open.has(m.id);
    const bits = [at ? clock(at) : ''];
    if (items.length) bits.push(`<button type="button" class="linklike" data-acct-items="${esc(m.id)}">${esc(itemsWord(items.length))} ${open ? '▾' : '▸'}</button>`);
    const disc = discountOf(m);
    if (disc) bits.push(`<span>خصم ${esc(money(disc))} ج</span>`);
    if (m.kind === 'sale' && num(m.paid) > 0) bits.push(`<span>دفعت منها ${esc(money(m.paid))} ج</span>`);
    const lines = open && items.length
      ? '<div class="ac-items">' + items.map(lineHtml).join('') + '</div>'
      : '';
    return `<div class="ac-mv k-${t.cls}"><div class="ac-mv-l"><span class="ac-k">${esc(t.text)}</span>${m.balance == null ? '' : `<span class="ac-after">${esc(afterText(m.balance))}</span>`}</div>` +
      `<div class="ac-mv-d">${bits.filter(Boolean).join(' · ')}</div>${lines}</div>`;
  }
  function waHref() {
    const a = $('waLink');
    return a && a.getAttribute('href') && a.getAttribute('href') !== '#' ? a.getAttribute('href') : '';
  }
  // the iPhone's guide: big, over the page, the arrow points at Safari's Share button below (also for a visitor with no account, 2026-11-17)
  function drawGuide() {
    let g = $('acctGuide');
    if (guide && !g) {
      g = document.createElement('div');
      g.id = 'acctGuide'; g.className = 'ac-guide'; g.setAttribute('role', 'dialog');
      g.innerHTML = `<div class="ac-guide-card"><h2>${esc(TEXTS.guideTitle)}</h2><ol><li>${esc(TEXTS.guide1)}</li><li>${esc(TEXTS.guide2)}</li><li>${esc(TEXTS.guide3)}</li></ol>` +
        `<button type="button" class="ac-btn ac-install" data-acct-guide-close>${esc(TEXTS.guideOk)}</button></div><div class="ac-guide-arrow" aria-hidden="true">⬇️</div>`;
      document.body.appendChild(g);
    } else if (!guide && g) g.remove();
  }
  function draw() {
    homeInstall();
    drawGuide();
    const box = $('acctBox');
    if (!box) return;
    const name = $('acctName');
    const member = !!st.c && st.me.role === 'member', hide = hideBal();
    if (name) name.textContent = st.c ? (member ? fillT(TEXTS.memberName, { n: st.me.name, o: st.c.name }) : `حسابك يا ${st.c.name} · كود ${st.c.id}`) : '';
    const card = $('acctCardText');
    if (card) card.textContent = st.c && !hide ? balanceWords(st.c.balance).text : '';
    if (!st.c) {
      box.innerHTML = st.error ? `<p class="note bad">${esc(st.error)}</p>` : st.busy ? `<p class="note">${esc(TEXTS.loading)}</p>` : '';
      return;
    }
    const b = balanceWords(st.c.balance), now = new Date();
    const upd = updatedText(st.data_at, now);
    // the install button (owner 2026-11-13: «زرار كبير مكتوب عليه ثبت التطبيق الان»): 11-16 it went after the account's buttons («اللي يهمني لما العميل يفتح ياخد الرابط يدوس
    // عليه يوصل لحسابه»); since 2026-11-23 it is a box at the top until the app is installed (his «وليه ما خليتش زرار التثبيت فى اول صفحه رابط الواتس برضه»); not in the installed app
    let html = '', installHtml = '';
    if (pharmacyPhone) {
      // the owner (or staff) looking at a customer's account: back to the bot, nothing installed or kept
      html += `<a class="ac-btn ac-back" href="asker-nawaqes-arabic.html">${esc(TEXTS.backBot)}</a><p class="hint-sm center ac-install-why">${esc(TEXTS.preview)}</p>`;
    } else if (!standalone()) {
      // one button, one tap (owner: «يا اما تثبت التطبيق يا اما تاخده للسكة اللي هيثبت بها التطبيق مباشر … فلاحين»)
      const again = (handedOff || installReady) && !installNote;
      installHtml = `<button type="button" class="ac-btn ac-install${again ? ' pulse' : ''}" data-acct-install${installBusy ? ' disabled' : ''}>${esc(installBusy ? TEXTS.installWait : again ? TEXTS.installAgain : TEXTS.install)}</button>` +
        (installNote ? `<p class="ac-install-note">${esc(installNote)}</p>` : `<p class="hint-sm center ac-install-why">${esc(TEXTS.installWhy)}</p>`);
      // the button in a box at the very top, before the balance, until the app is installed (owner 2026-11-23: first for the counter's QR, then
      // «وليه ما خليتش زرار التثبيت فى اول صفحه رابط الواتس برضه»: the WhatsApp link too; this replaces 11-16's «the account first, the install after its buttons»)
      html += `<section class="ac-qr-install"><b>${esc(TEXTS.qrInstall)}</b><small>${esc(TEXTS.qrInstallHint)}</small>${installHtml}</section>`; installHtml = '';
    }
    if (st.stopped) html += `<div class="ac-stop"><strong>⛔ ${esc(TEXTS.stopped)}</strong><span>${esc(TEXTS.stoppedMore)}</span></div>`;
    // a person of the house whose owner keeps the total to himself: a greeting in place of the balance (the server sent no number)
    // «ادفع حسابك» (2026-11-17; owner 2026-11-18: «خدمة الدفع المفروض تبقى تحت المبلغ كده، وحلوة»): right under the amount he owes, only when he owes and the pharmacy has set a transfer number.
    // Also in the owner's look on the pharmacy's own phone (his words 11-17: «مش شايف ان العميل الاجل يقدر يدفع الحساب»: the preview must show what the customer sees)
    const P = PAY();
    const payNow = P && P.methods().length && num(st.c.balance) > CRUMB
      ? `<button type="button" class="ac-paybtn ac-paynow" data-acct-paysheet><span class="ac-paynow-t"><b>${esc(P.TEXTS.payBtn)}</b><small>${esc(P.methods().map((m) => ((root.AskerStorePayLib || {}).NAMES || {})[m] || m).join(' · '))}</small></span><span class="ac-paynow-go" aria-hidden="true">‹</span></button>` : '';
    if (hide) html += `<section class="ac-bal ac-hi"><div class="ac-big zero">${esc(fillT(TEXTS.memberHi, { n: st.me.name }))}</div><div class="hint-sm">${esc(fillT(TEXTS.memberHint, { o: st.c.name }))}</div></section>`;
    else html += `<section class="ac-bal"><div class="ac-big ${b.cls}">${esc(b.text)}</div>` + payNow +
      (upd ? `<div class="hint-sm">${esc(upd)} · ${esc(TEXTS.every10)}</div>` : '') +
      (st.month ? `<div class="ac-two"><div>${esc(TEXTS.month)}<b>${esc(money(st.month.bought))} ج</b></div><div>${esc(TEXTS.monthPaid)}<b class="paid">${esc(money(st.month.paid))} ج</b></div></div>` : '') +
      '</section>';
    // FOUR big buttons (owner 2026-11-23: «زباينى ناس على قدها فى التكنولوجيا محتاجين نبسط الامور عليهم»; mockup customer_qr_2026-11-23, «ا موافق»): order, the prescription,
    // talk to the pharmacy, the dose alarm. Everything else is folded under «المزيد» (it stays open once he opens it).
    // «📋 ابعت الروشتة» (2026-11-18, store/rx.js) and «⏰ منبه الدوا» (2026-11-17, store/alarm.js) keep their own tiles (their clicks and counts); «كلّم الصيدلية» = our messages page
    // (store/chat.js), WhatsApp only when there is no messages page
    const wa = waHref();
    const rxTile = root.AskerStoreRx ? root.AskerStoreRx.tileHtml() : '';
    const alTile = root.AskerStoreAlarm ? root.AskerStoreAlarm.tileHtml() : '';
    const talk = root.AskerStoreChat ? `<a class="ac-reg-btn ac-talk" href="#chat"><b>${esc(TEXTS.talk)}</b><small>${esc(TEXTS.talkHint)}</small></a>`
      : wa ? `<a class="ac-reg-btn ac-talk" href="${esc(wa)}" target="_blank" rel="noopener"><b>${esc(TEXTS.call)}</b></a>` : '';
    html += `<div class="ac-g4"><a href="#search" class="ac-btn ac-order">${esc(noCredit() ? TEXTS.orderCash : TEXTS.order)}</a>${rxTile}${talk}${alTile}</div>`;
    // «المزيد»: «كرّر دواك بالباركود» (2026-11-17, store/scan.js), «اللي باخده دايمًا» + «أدويتي المزمنة» (store/regular.js, nothing when he has none),
    // «📝 شكوى أو اقتراح» (2026-11-18: the messages page as a complaint / suggestion), «👨‍👩‍👧 أهل البيت» (store/family.js, the account's owner only),
    // «🔔 تنبيه حركة الحساب» (store/acctpush.js, no amounts) and the PDF statement (not for a person of the house: it carries the balance)
    let more = `<a href="#scan" class="ac-btn ac-scan">${esc(TEXTS.scan)}</a>`;
    more += root.AskerStoreRegular ? root.AskerStoreRegular.buttonsHtml(st.moves) : '';
    more += root.AskerStoreChat ? `<div class="ac-al-wrap"><a href="#chat" class="ac-reg-btn ac-fb-tile" data-ac-feedback><b>${esc(TEXTS.feedback)}</b><small>${esc(TEXTS.feedbackHint)}</small></a></div>` : '';
    const fam = root.AskerStoreFamily ? root.AskerStoreFamily.tileHtml() : '';
    more += fam ? `<div class="ac-al-wrap">${fam}</div>` : '';
    const pushTile = root.AskerStoreAcctPush ? root.AskerStoreAcctPush.tileHtml() : '';
    more += pushTile ? `<div class="ac-al-wrap">${pushTile}</div>` : '';
    if (!hide) more += `<div class="ac-row"><button type="button" class="share" data-acct-pdf>${esc(st.pdf === 'busy' ? TEXTS.pdfBusy : TEXTS.pdf)}</button></div>`;
    html += `<details class="ac-more"${st.moreOpen ? ' open' : ''}><summary>${esc(TEXTS.more)}</summary>${more}</details>` +
      installHtml +
      (pharmacyPhone ? '' : `<p class="center"><button type="button" class="linklike ac-notmine" data-acct-forget>${esc(TEXTS.notMine)}</button></p>`);
    if (st.pdf === 'bad') html += `<p class="hint-sm bad center">${esc(TEXTS.pdfBad)}</p>`;
    // the account is an APP now (owner 2026-11-17: «تبقى صفحة قصيرة، وكل صفحة من جوه طولها على قد اللي ياخدها … زي ابلكيشن بالفعل مش رابط وخلاص»): four tabs pinned at the top, «الرئيسية»
    // (the balance and the buttons: short) and a page of its own for «الكل» / «المشتريات» / «المدفوعات» that opens from its top, however long his history is
    const tab = (f, label) => `<button type="button" role="tab" aria-selected="${st.tab === f}" class="ac-tab${st.tab === f ? ' on' : ''}" data-acct-filter="${f}">${esc(label)}</button>`;
    // with the total kept from him (a person of the house): only the purchases, never the all-movements or payments pages
    if (hide && (st.tab === 'all' || st.tab === 'payments')) st.tab = 'sales';
    const tabs = `<div class="ac-tabs" role="tablist">${tab('home', TEXTS.home)}${hide ? '' : tab('all', TEXTS.all)}${tab('sales', TEXTS.sales)}${root.AskerAcctItems ? tab('items', TEXTS.items) : ''}${hide ? '' : tab('payments', TEXTS.payments)}</div>`;
    // «أصنافي» (owner 2026-12-30): every item that passed through his account, with its picture, by section (ar/account-items.js, the same code as the pharmacy's screen)
    if (st.tab === 'items' && root.AskerAcctItems) {
      const typing = !!st.items && st.items.typing();
      box.innerHTML = tabs + '<div id="acctItems"></div>';
      myItems().place($('acctItems'), typing);
      return;
    }
    if (st.tab !== 'home') {
      let list = hide ? '' : `<div class="ac-mini ${b.cls}"><b>${esc(b.text)}</b>${upd ? `<small>${esc(upd)}</small>` : ''}</div>`;
      const shown = movesFor(st.moves, st.tab);
      let body = '', lastDay = '';
      for (const m of shown) {
        const t = parseAt(m.at), k = t ? dayKey(t) : '';
        if (k !== lastDay) { body += `<h3 class="ac-day">${esc(dayLabel(t, now))}</h3>`; lastDay = k; }
        body += moveHtml(m);
      }
      if (!shown.length && !st.busy) body = `<p class="note">${esc(st.moves.length ? TEXTS.noneKind : TEXTS.none)}</p>`;
      list += `<div class="ac-moves">${body}</div>`;
      if (st.error) list += `<p class="note bad">${esc(st.error)}</p>`;
      if (st.busy) list += `<p class="note">${esc(TEXTS.loading)}</p>`;
      else if (st.more) list += `<button type="button" class="more" data-acct-older>${esc(TEXTS.older)}</button>`;
      box.innerHTML = tabs + list;
      return;
    }
    if (st.error) html += `<p class="note bad">${esc(st.error)}</p>`;
    box.innerHTML = tabs + html;
  }
  function myItems() {
    if (!st.items) {
      const mine = token;
      st.items = root.AskerAcctItems.create({ own: false, imgBase: (root.AskerStore && root.AskerStore.EDIT_IMG) || '', call: async (args) => {
        const { data, error } = await client.rpc('ar_customer_items', { p_token: mine, ...args });
        if (error) throw error;
        if (data && data.error === 'link') load(false);   // the link was stopped while the page was open: the account says so, not «the internet»
        return data;
      } });
    }
    return st.items;
  }
  // a tab opens its page from the top (a long list is never left scrolled halfway)
  const toTop = () => { try { root.scrollTo(0, 0); } catch (e) { /* no scrolling */ } };
  // the checkout's «الدفع»: on account or cash; cash only when stopped
  // 2026-11-17: also for a visitor with no link when the pharmacy set a transfer number (cash, or Vodafone Cash / InstaPay); the card of the chosen
  // transfer (number, copy, open, the WhatsApp proof) opens under the options with the cart's total
  function drawPay() {
    const box = $('payBox');
    if (!box) return;
    const P = PAY(), xfer = P ? P.methods() : [];
    box.hidden = !token && !xfer.length;
    const cashNote = $('cashNote');
    const pay = effectivePay();
    if (cashNote && !token) cashNote.textContent = isTransfer(pay) ? P.TEXTS.orderNote.replace('{m}', P.TEXTS[pay].replace(/^\S+\s/, '')) : 'الدفع في الصيدلية لما تستلم';
    if (box.hidden) { box.innerHTML = ''; return; }
    const opt = (v, label, off) => `<label class="ac-pay${off ? ' off' : ''}"><input type="radio" name="acctPay" value="${v}"${pay === v ? ' checked' : ''}${off ? ' disabled' : ''} /> ${esc(label)}</label>`;
    let html = `<h2>${esc(token ? TEXTS.payH : P.TEXTS.h)}</h2>` +
      (token ? opt('account', TEXTS.payAccount, noCredit()) + opt('cash', TEXTS.payCash, false) : opt('cash', P.TEXTS.cash, false));
    xfer.forEach((m) => { html += opt(m, P.TEXTS[m], false); });
    if (isTransfer(pay)) html += P.detailsHtml(pay, st.cartTotal, st.c ? `${st.c.name} · كود ${st.c.id}` : '');
    if (st.stopped) html += `<p class="hint-sm">${esc(TEXTS.payStopped)}</p>`;
    else if (st.memberCash) html += `<p class="hint-sm">${esc(TEXTS.payMemberCash)}</p>`;
    box.innerHTML = html;
  }
  // the PDF: from his last payment (or this month) to now, the same statement the pharmacy sends
  async function pdf() {
    const L = root.AskerStatementLib, P = root.AskerStatement;
    if (!st.c || st.pdf === 'busy' || !L || !P) return;
    st.pdf = 'busy'; draw();
    try {
      // enough history to reach his last payment
      for (let i = 0; i < 10 && st.more && !st.busy && !st.moves.some((m) => m.kind === 'payment'); i++) await load(true);
      const start = pdfStart(st.moves, new Date());
      const stmt = start != null ? L.statementFrom(st.moves, start) : null;
      if (!stmt) throw new Error('empty');
      // the items' pictures in the file too (owner 2026-11-16); any trouble = the file as before
      let withPics = null;
      try { const PH = root.AskerItemPhotos; if (PH && client) { const m = await PH.forNames(client, PH.namesOf(stmt)); if (m.size) withPics = m; } } catch (e) { withPics = null; }
      const out = await P.makePdf(stmt, { name: st.c.name, id: st.c.id, now: new Date(), photos: withPics });
      const url = URL.createObjectURL(out.blob);
      const a = document.createElement('a');
      a.href = url; a.download = `كشف حساب صيدلية عسكر ${dateText(new Date()).replace(/\//g, '-')}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      st.pdf = '';
    } catch (e) {
      st.pdf = 'bad';
    }
    draw();
  }

  // «نزّل حسابك على موبايلك»: Chrome installs in one tap; elsewhere the steps (iPhone: Safari keeps the page's address,
  // so the address carries his link while he adds it)
  // one tap does it (owner 2026-11-13): Chrome (or any browser that offers it) installs at once; another Android browser
  // opens his account in Chrome straight away (one more tap there installs); an iPhone gets the big guide; a browser with
  // neither (no Chrome on the phone) shows its own steps
  // The hand-off to Chrome can fail without a word: the link comes from WhatsApp and opens in whatever browser the phone has (Samsung Internet, Firefox, Opera, Mi Browser, an in-app browser …) and
  // some of them ignore an intent: link (owner 2026-11-21: «مش كل الناس مثبته كروم عاملاها الاساسي»). If Chrome took the page it goes to the background at once; if the page is still on the screen
  // after a moment the tap must not stay mute: the words say what to do from this browser's own menu.
  let handoffTimer = 0;
  function watchHandoff() {
    clearTimeout(handoffTimer);
    handoffTimer = setTimeout(() => {
      if (document.visibilityState !== 'visible' || document.hidden) return;   // Chrome has it
      installNote = TEXTS.installStay; installReady = false;
      draw();
    }, 2200);
  }
  async function install() {
    if (installBusy) return;
    const ua = navigator.userAgent, ios = isIos(ua, navigator.platform, navigator.maxTouchPoints);
    if (!installEvt && !ios && !offerChrome(ua)) {
      installBusy = true; draw();
      await waitOffer(2500);
      installBusy = false;
    }
    const plan = installPlan(ua, navigator.platform, navigator.maxTouchPoints, !!installEvt, handedOff);
    if (plan === 'prompt') {
      const e = installEvt;
      installEvt = null; installReady = false;
      try { e.prompt(); const c = await e.userChoice; if (c && c.outcome === 'accepted') installNote = TEXTS.installed; } catch (err) { installNote = installSteps(ua, navigator.platform, navigator.maxTouchPoints); }
      draw();
      return;
    }
    if (plan === 'chrome') {
      const to = chromeIntent(location.href, token);
      if (root.__askerGoIntent) root.__askerGoIntent(to); else location.href = to;   // (the test hook only exists in tests, like store/alarm.js)
      watchHandoff();
      return;
    }
    if (ios) {
      // (a visitor with no link has nothing to keep in the address)
      if (token) { try { history.replaceState(null, '', location.pathname + location.search + '#me=' + token); } catch (err) { /* the manifest still has it */ } }
      guide = true;
    }
    installNote = installSteps(ua, navigator.platform, navigator.maxTouchPoints);
    draw();
  }

  // «المزيد» stays as he left it when the page redraws (a <details> «toggle» does not bubble: caught on the way down)
  document.addEventListener('toggle', (e) => { if (e.target && e.target.matches && e.target.matches('#acctBox .ac-more')) st.moreOpen = e.target.open; }, true);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-acct-install]') || e.target.closest('#installBtn')) { install(); return; }
    if (e.target.closest('[data-acct-paysheet]')) {
      const P = PAY();
      if (P && st.c) P.openSheet({ amount: st.c.balance, who: `${st.c.name} · كود ${st.c.id}` });
      return;
    }
    if (e.target.closest('[data-acct-guide-close]') || (e.target.id === 'acctGuide')) { guide = false; draw(); return; }
    if (e.target.closest('[data-ac-feedback]')) { try { root.sessionStorage.setItem('asker_chat_topic', 'feedback'); } catch (err) { /* private window: the plain messages page opens */ } return; }
    const f = e.target.closest('[data-acct-filter]');
    if (f) { st.tab = f.dataset.acctFilter; draw(); toTop(); return; }
    const it = e.target.closest('[data-acct-items]');
    if (it) {
      const mv = st.moves.find((m) => String(m.id) === it.dataset.acctItems), id = (mv || {}).id;
      if (id != null) { if (st.open.has(id)) st.open.delete(id); else { st.open.add(id); loadPhotos(itemsOf(mv)); } draw(); }
      return;
    }
    if (e.target.closest('[data-acct-older]')) { load(true); return; }
    if (e.target.closest('[data-acct-forget]')) {
      if (!root.confirm(TEXTS.forgetAsk)) return;
      forget();
      if (root.AskerStoreChat && root.AskerStoreChat.forget) root.AskerStoreChat.forget();
      location.hash = '';
      return;
    }
    if (e.target.closest('[data-acct-pdf]')) { pdf(); }
  });
  document.addEventListener('change', (e) => {
    if (e.target && e.target.name === 'acctPay') { st.pay = e.target.value; drawPay(); }
  });

  // this phone forgets the customer's link (it was someone else's): the store is a plain store again
  // (the installed app then asks for a site account like anyone: store/siteuser.js listens)
  const changed = () => { try { window.dispatchEvent(new Event('asker-customer-changed')); } catch (e) { /* old browser */ } };
  function forget() { keep.set(null); token = null; st.c = null; st.items = null; st.me = { role: 'owner' }; st.memberCash = false; st.moves = []; if (root.AskerStoreFamily) root.AskerStoreFamily.forget(); if (root.AskerStoreRegular) root.AskerStoreRegular.forget(); showLinked(false); useManifest(false); drawPay(); draw(); changed(); }
  root.AskerStoreAccount = {
    forget,
    // store/siteuser.js: where this page is running (the installed app? the pharmacy's own phone?) and whose link it has
    standalone,
    pharmacyPhone: () => pharmacyPhone,
    token: () => token,
    // store/alarm.js: whose alarms the pharmacy is setting (the owner's look)
    name: () => (st.c ? st.c.name : ''),
    // store/rx.js: his saved number (the owner of the account only; a person of the house types his own)
    phone: () => st.phone || '',
    // store.js: the client, once it is made (the first load starts here)
    attach(c) { client = c; if (token) { showLinked(true); drawPay(); load(false); } },
    // store.js view('account')
    draw() { if (token && !st.c && !st.busy) load(false); draw(); },
    linked: () => !!token,
    // the order from the checkout: null when this phone has no customer's link. pay = what the server knows (account / cash: a transfer is
    // paid before he collects, so it goes as cash with a note); method = what he picked (also for a visitor, see payChoice)
    active() {
      if (!token) return null;
      const m = effectivePay();
      return { token, name: st.c ? st.c.name : '', pay: isTransfer(m) ? 'cash' : m, method: m };
    },
    // cash / account / vodafone / instapay: the way this order will be paid (a visitor: cash or a transfer)
    payChoice: effectivePay,
    // store.js: the cart's total in pounds (null = not known yet), the transfer card shows it
    setCartTotal(v) { const t = v == null ? null : num(v); if (t !== st.cartTotal) { st.cartTotal = t; drawPay(); } },
    // the server said he is stopped (the owner stopped him meanwhile): cash from now on
    stoppedNow() { st.stopped = true; st.pay = 'cash'; drawPay(); load(false); },
    // the server said the owner of the account switched «يطلب على حسابك» off for this person of his house: cash from now on
    memberCashNow() { st.memberCash = true; st.pay = 'cash'; drawPay(); load(false); },
    // 'owner' (the owner of the account, also on an older server) or 'member' (a person of his house)
    role: () => st.me.role,
    // the server said the link is no longer valid
    linkGone() { keep.set(null); token = null; st.c = null; st.me = { role: 'owner' }; st.memberCash = false; st.error = TEXTS.link; if (root.AskerStoreFamily) root.AskerStoreFamily.forget(); if (root.AskerStoreRegular) root.AskerStoreRegular.forget(); showLinked(false); useManifest(false); drawPay(); draw(); changed(); },
    // after an order: the account may have changed
    refresh() { if (token) load(false); },
  };
  // the transfer numbers arrived (or changed): the checkout's payment box and «ادفع حسابك» follow
  if (PAY()) PAY().onChange(() => { drawPay(); draw(); });
  homeInstall();
  drawPay();
})(typeof window === 'undefined' ? globalThis : window);
