/* أجزا (2026-12-13): «فتح درج النقدية» زي فارما فلاي (OpenCashDrawer / CashDrawerPort، ورسالته «يوجد مشكلة فى فتح درج النقدية»).
   الإعداد للجهاز ده (زي «كاشير منفصل»): الدرج متوصل بالجهاز اللي عليه، فبيتحفظ هنا في localStorage (agza.device.drawer).
   الصفحة مابتقدرش تكلّم منفذ في الجهاز، فالبرنامج الصغير agza/install/drawer.ps1 (127.0.0.1:8092، بيقوم مع أجزا) هو اللي بيبعت للدرج.
   window.AgzaDrawer.open(why): بعد البيعة اللي فيها فلوس نقدي، والمرتجع النقدي، و«جرد خزينة النقدية»، و«تحصيل» الكاشير.
   مابيرميش أبدًا: بيرجع {ok} أو {ok: false, error}، والشاشة بتقول الرسالة (البيعة نفسها اتحفظت خلاص). */
(function () {
  'use strict';
  const KEY = 'agza.device.drawer', BASE = (window.AGZA_EDITION || {}).drawer || 'http://127.0.0.1:8092/drawer/';
  const MSG = 'يوجد مشكلة فى فتح درج النقدية';
  // منافذ فارما فلاي (com1 … com4 وlpt1) + الدرج اللي متوصل بطابعة الإيصالات (الأشهر دلوقتي)
  const PORTS = [['printer', 'طابعة الإيصالات (الدرج متوصل بيها)'], ['com1', 'COM1'], ['com2', 'COM2'], ['com3', 'COM3'], ['com4', 'COM4'], ['lpt1', 'LPT1']];
  const okPort = (p) => /^(printer|lpt1|com([1-9]|[1-9]\d))$/.test(String(p || ''));
  function conf() {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c && typeof c === 'object') return { on: !!c.on, port: okPort(c.port) ? c.port : 'printer', printer: String(c.printer || '') };
    } catch (e) { /* مفيش تخزين: الدرج مقفول */ }
    return { on: false, port: 'printer', printer: '' };
  }
  function save(c) {
    try { localStorage.setItem(KEY, JSON.stringify({ on: !!c.on, port: okPort(c.port) ? c.port : 'printer', printer: String(c.printer || '') })); } catch (e) { /* مفيش تخزين */ }
  }
  function call(path, body, ms) {
    const ctl = window.AbortController ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
    const o = { cache: 'no-store' };
    if (ctl) o.signal = ctl.signal;
    if (body) { o.method = 'POST'; o.headers = { 'Content-Type': 'application/json' }; o.body = JSON.stringify(body); }
    return fetch(BASE + path, o).then((r) => r.json()).then((r) => { clearTimeout(t); return r; }, (e) => { clearTimeout(t); throw e; });
  }
  const NOAPP = 'برنامج الدرج مش شغال على الجهاز ده (بيقوم لوحده مع أجزا في خلال دقيقتين)';
  // c: إعداد غير المحفوظ (زرار «تجربة فتح الدرج» في الإعدادات)، من غيره الإعداد المحفوظ والدرج المقفول مابيتفتحش
  function open(c) {
    c = c || conf();
    if (!c.on) return Promise.resolve({ ok: true, skipped: true });
    return call('open', { port: c.port, printer: c.printer || '' }, 6000)
      .then((r) => (r && r.ok ? { ok: true } : { ok: false, error: MSG + ': ' + ((r && r.error) || 'الدرج مارّدش') }))
      .catch(() => ({ ok: false, error: MSG + ': ' + NOAPP }));
  }
  window.AgzaDrawer = { PORTS, MSG, NOAPP, conf, save, open, ping: () => call('ping', null, 2500), ports: () => call('ports', null, 5000) };
})();