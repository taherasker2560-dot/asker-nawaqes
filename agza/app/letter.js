// حرف أمر ولا أول اسم صنف؟ (طلبه 2026-12-23: الأسماء اللي أولها حرف أمر كانت بتفتح شباك بدل ما تتكتب)
// للشاشات اللي فيها خانة كود فاضية وحروف أوامر جنبها: المشتريات والمرتجعات (I السعر، U الجرد)، وتحويل المخازن (M ملاحظة، R راجع).
// البيع له نسخته (sales.js) عشان شباك النقدي فيه حروف خصم. الحرف بيستنى ربع ثانية: جه وراه حرف = اسم في خانة الكود، وأي مفتاح تاني بينفّذ الأمر في ساعته
window.AgzaLetter = function (o) {
  'use strict';
  // o.cell = خانة الكود، o.alive = الشاشة لسه زي ما هي (مفيش شباك ولا حفظ)، o.top = الشباك المفتوح
  const MS = 250;
  let h = null, was = null;
  const charKey = (e) => !e.ctrlKey && !e.altKey && !e.metaKey && (e.key.length === 1 || /^\p{L}{2}$/u.test(e.key));   // «لا» مفتاح واحد بحرفين
  const digit = (e) => /[\d\u0660-\u0669\u06F0-\u06F9]/.test(e.key);
  const drop = () => { const x = h; if (x) clearTimeout(x.t); h = null; return x; };
  const start = (s) => {
    const c = o.cell();
    if (!c) return;
    c.focus();
    c.value = s;
    c.setSelectionRange(s.length, s.length);
  };
  const fire = () => {
    const x = drop(), c = o.cell();
    if (!x || !c || c.value.trim() || !o.alive()) return;
    was = { c: x.c, s: x.ch, at: Date.now(), p: null };
    x.act();
    was.p = o.top() || null;
  };
  return {
    hold: (c, e, act) => { drop(); h = { c, ch: e.key, act, at: Date.now(), t: setTimeout(fire, MS) }; },
    // أول حاجة في معالج الكيبورد: true = المعالج يقف هنا
    key: (c, e, stop) => {
      if (!h) return false;
      if (/^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) return true;
      if (c === 'Escape') { stop(); drop(); return true; }
      if (c === h.c) { stop(); fire(); return true; }   // داس الحرف مرتين، أو سايبه مضغوط
      // رقم بعد الحرف = قيمة في شباكه، إلا من الاسكانر (كود فيه حروف: بين الحرف والتاني أقل من 50 جزء من الألف)
      if (charKey(e) && e.key !== ' ' && (!digit(e) || Date.now() - h.at < 50)) { start(drop().ch); return true; }   // الحرف ده بيتكتب وراه لوحده
      fire();
      return false;
    },
    // اللي بيكتب على مهله: الشباك فتح بأول حرف وباقي الاسم نازل فيه. Y وN بيجاوبوا السؤال زي ما هم
    inPop: (p, c, e, close) => {
      if (!was || was.p !== p || /^(Shift|CapsLock)$/.test(e.key)) return false;
      const a = document.activeElement, text = a && a.matches && a.matches('textarea, input[type="search"], [data-memo], [data-text]');
      if (text || !charKey(e) || !/\p{L}/u.test(e.key) || (p.name === 'ask' && (c === 'KeyY' || c === 'KeyN')) || Date.now() - was.at > 1500) { was = null; return false; }
      if (e.repeat || c === was.c) { e.preventDefault(); e.stopImmediatePropagation(); return true; }
      const s = was.s;
      was = null;
      close(p);
      start(s);
      e.stopImmediatePropagation();   // من غير preventDefault: الحرف ده بيتكتب في خانة الكود
      return true;
    }
  };
};
