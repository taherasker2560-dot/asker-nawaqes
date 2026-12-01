/* The work alerts of the system's users (owner 2026-12-01: «عاوز تنبيه صوتى على ابليكيشنات اليوزر لحظه وصول صور مطلوبه و لحظه تجهيز المنتهى الصلاحيه اول كل شهر»;
   migration 202612011400, function asker-work):
     - on the staff member's home: «🔔 شغّل تنبيهات الشغل على الموبايل ده», once per phone: the same web push as the messages one (one address for every kind of push);
     - while the system is open: a new alert for him rings and is SAID out loud (closed, the phone only rings with its own notification sound: a web page cannot speak then).
   The owner is not spoken to here: his phone's voice (Tasker) already says what concerns him. */
(function (root) {
  'use strict';
  const NEEDS = ['photos', 'expiry', 'care'];   // the sections whose news is pushed to a staff member
  const SOUND = { photos: 'ding', expiry: 'bell' };
  const FRESH_MS = 6 * 36e5;

  // ---------- pure helpers (also used by tests/work-alerts.cjs) ----------
  const wants = (can) => NEEDS.some((p) => can(p));
  // the alerts to say now: newer than the last one seen, not older than 6 hours, with a sentence; oldest first, at most 3.
  // On a phone that never looked (seen null) only the last 10 minutes are told: opened from the notification, it still speaks
  function toSay(rows, seen, now) {
    const t = now || Date.now();
    return (rows || []).filter((r) => r && r.say && (seen == null ? t - Date.parse(r.created_at) < 10 * 60e3 : Number(r.id) > seen && t - Date.parse(r.created_at) < FRESH_MS))
      .sort((a, b) => Number(a.id) - Number(b.id)).slice(-3);
  }
  // an iPhone gets web push only for a page added to the home screen
  const iosNotInstalled = (ua, standalone) => /iPhone|iPad|iPod/.test(String(ua || '')) && !standalone;
  // «📢 التنبيه الناطق» (owner 2026-12-01, «ا»): the Android app «تنبيهات الشغل» (work-android/) says the alert with the system closed. The button opens its
  // join link with a one-time code; with no app Chrome follows the fallback and downloads it. Off until Google's push is set up for it (APP_READY).
  const APP_READY = false;
  const APP_APK = 'https://github.com/taherasker2560-dot/asker-nawaqes/releases/download/work-build/asker-work.apk';
  const isAndroid = (ua) => /Android/i.test(String(ua || ''));
  const appLink = (code) => /^[0-9a-f]{32}$/.test(String(code || ''))
    ? `intent://pair?c=${code}#Intent;scheme=askerwork;package=com.askerpharmacy.work;S.browser_fallback_url=${encodeURIComponent(APP_APK)};end` : '';
  const api = { NEEDS, wants, toSay, iosNotInstalled, isAndroid, appLink, APP_READY };
  root.AskerWorkAlertsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const VAPID = 'BEz67xiIZZubLNtifD1Ryqxc6p2j509IsWF6o-YUe5M1BvyWIlUm4NwaRKUP-potwMmyN9_qxqNC2qfn1s5ozwg';
  const SEEN = 'asker-work-seen', ON = 'asker-notify-on';
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  // a staff member signed in on this phone (not the owner, not the owner's look at a staff account)
  const staffHere = () => { const s = root.AskerStaff; return !!(s && s.isStaff && s.isStaff() && !(s.preview && s.preview())); };
  const mine = () => staffHere() && wants((p) => root.AskerStaff.can(p));
  const standalone = () => (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const canPush = () => 'serviceWorker' in navigator && 'PushManager' in root && 'Notification' in root;
  const keyBytes = (b) => Uint8Array.from(atob(String(b).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(b).length + 3) % 4)), (c) => c.charCodeAt(0));
  let state = '', checking = false;   // '' not looked yet, 'off', 'busy', 'on', 'bad' (refused or failed), 'no' (this phone cannot)
  let appPhones = null, appMsg = '';  // how many of his phones have the app (null = unknown), and the last word about joining
  const appShown = () => (APP_READY || root.__askerWorkAppReady === true) && isAndroid(navigator.userAgent);

  async function reg() {
    const r = (await navigator.serviceWorker.getRegistration('ar/')) || (await navigator.serviceWorker.register('ar/sw.js', { scope: 'ar/' }));
    if (r.active) return r;
    const w = r.installing || r.waiting;
    await new Promise((ok) => { if (!w) return ok(); w.addEventListener('statechange', () => { if (w.state === 'activated') ok(); }); setTimeout(ok, 10000); });
    return r;
  }
  async function save(endpoint) {
    const { data, error } = await db().rpc('ar_chat_staff_push_save', { p_endpoint: endpoint });
    if (error || !data || !data.ok) throw new Error((error && error.message) || 'save');
  }
  async function look() {
    if (!canPush()) { state = 'no'; return draw(); }
    try {
      const sub = await (await reg()).pushManager.getSubscription();
      if (sub && Notification.permission === 'granted') { state = 'on'; save(sub.endpoint).catch(() => null); } // keeps it fresh (and under this account)
      else state = 'off';
    } catch (e) { state = 'off'; }
    if (appShown()) { try { const { data, error } = await db().rpc('ar_work_my_devices'); if (!error && Number.isFinite(Number(data))) appPhones = Number(data); } catch (e) {} }
    draw();
  }
  async function joinApp() {
    appMsg = 'بيجهّز التطبيق…'; draw();
    try {
      const { data, error } = await db().rpc('ar_work_pair_new');
      const link = !error && data && data.ok ? appLink(data.code) : '';
      if (!link) throw new Error('code');
      appMsg = 'لو التطبيق مش متسطّب هيتنزّل ملفه: سطّبه، وارجع دوس الزرار ده تاني.'; draw();
      root.location.href = link;
    } catch (e) { appMsg = 'ما قدرتش أجهّز التوصيل. جرّب تاني.'; draw(); }
  }
  async function turnOn() {
    state = 'busy'; draw();
    try {
      if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') { state = 'bad'; return draw(); }
      const r = await reg();
      const sub = (await r.pushManager.getSubscription()) || (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
      await save(sub.endpoint);
      state = 'on';
      r.showNotification('سيستم عسكر', { body: 'تنبيهات الشغل اشتغلت ✅', icon: 'icons/arabic-192.png?v=logo2', tag: 'asker-work-test', lang: 'ar', dir: 'rtl' }).catch(() => null);
    } catch (e) { state = 'bad'; }
    draw();
  }
  const BUTTON = '<button type="button" class="secondary stf-push-btn" data-work-push>🔔 شغّل تنبيهات الشغل على الموبايل ده</button>';
  function draw() {
    const box = $('workPush');
    if (!box) return;
    if (!mine()) { box.innerHTML = ''; return; }
    if (iosNotInstalled(navigator.userAgent, standalone())) { box.innerHTML = '<p class="hint">على الآيفون: ضيف السيستم للشاشة الرئيسية الأول (زرار المشاركة ← «إضافة إلى الشاشة الرئيسية»)، وافتحه من هناك، وبعدين شغّل التنبيهات.</p>'; return; }
    const app = !appShown() ? '' : '<div class="stf-app">' +
      (appPhones ? `<p class="hint">📢 التنبيه الناطق متوصل على <bdi>${appPhones}</bdi> موبايل.</p>` : '') +
      '<button type="button" class="secondary stf-push-btn" data-work-app>📢 التنبيه الناطق (تطبيق أندرويد)</button>' +
      '<p class="hint">بيقول التنبيه بصوت حتى والسيستم مقفول.</p>' + (appMsg ? `<p class="status">${appMsg}</p>` : '') + '</div>';
    box.innerHTML = (state === 'off' ? BUTTON
      : state === 'busy' ? '<p class="status">بيشغّل التنبيهات…</p>'
        : state === 'on' ? '<p class="hint">🔔 تنبيهات الشغل شغالة على الموبايل ده.</p>'
          : state === 'bad' ? '<p class="status bad">التنبيهات ما اشتغلتش. اسمح للسيستم بالإشعارات من إعدادات الموبايل وجرّب تاني.</p>' + BUTTON
            : state === 'no' ? '<p class="hint">الموبايل ده مابيدعمش إشعارات السيستم.</p>' : '') + app;
  }
  function fill() {
    // staff.js draws the home first and ar/ is read after it: wait a turn
    setTimeout(() => { if (!mine()) return draw(); if (state === '' ) look(); else draw(); }, 0);
  }

  // ---------- saying it while the page is open ----------
  let waiting = [];   // what the phone would not say before the first tap
  function speak(text) {
    try {
      const s = root.speechSynthesis, U = root.SpeechSynthesisUtterance;
      if (!s || !U) return;
      const u = new U(text), v = (s.getVoices() || []).find((x) => /^ar/i.test(x.lang));
      u.lang = v ? v.lang : 'ar-EG'; if (v) u.voice = v; u.rate = 0.9;
      u.onerror = (e) => { if (e && e.error === 'not-allowed') waiting.push(text); };
      s.speak(u);
    } catch (e) {}
  }
  document.addEventListener('pointerdown', () => { const now = waiting; waiting = []; now.forEach(speak); }, { capture: true });
  async function check() {
    if (checking || !db() || !staffHere() || read(ON) === '0' || !wants((p) => root.AskerStaff.can(p))) return;
    checking = true;
    try {
      const { data: rows, error } = await db().from('ar_work_alerts').select('id,kind,say,created_at').order('id', { ascending: false }).limit(10);
      if (error || !rows) return;   // an older server: no table yet
      const had = read(SEEN), seen = had == null ? null : Number(had) || 0;
      const say = toSay(rows, seen);
      const top = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), seen || 0);
      write(SEEN, String(top));
      say.forEach((r, i) => setTimeout(() => { root.AskerNotify?.play?.(SOUND[r.kind] || 'ding'); setTimeout(() => speak(r.say), 900); }, i * 4000));
    } catch (e) {
    } finally { checking = false; }
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest) return;
    if (e.target.closest('[data-work-push]')) turnOn();
    if (e.target.closest('[data-work-app]')) joinApp();
  });
  root.AskerWorkAlerts = { fill, check };
})(typeof window === 'undefined' ? globalThis : window);
