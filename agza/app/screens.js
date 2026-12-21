/* أجزا: كل شباك بحالته لوحده (طلبه 2026-12-21: «عاوز اقدر افتح كذا شاشة … فاتورة مرتجعات وفاتورة مرتجع مشتريات وفاتورة مشتريات وفاتورة
   مبيعات وحساب عميل … زي فارما فلاي»). الملف اللي فيه أكتر من شاشة (البيع والمرتجع، المشتريات ومرتجعها، الكروت، الخزن، التقارير…)
   كانت شاشاته بتقسم نفس المتغيرات، فتفتح واحدة بس. دلوقتي الملف بيتلف في AgzaFile: كل شاشة بتاخد نسخة لوحدها منه أول ما تتفتح.
   لازم قبل ملفات الشاشات. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  var forms = 0;
  // الاختيار من كذا نقطة (radio) في شباكين بنفس الاسم بيبقى مجموعة واحدة، فاختيار في شباك كان هيشيل اللي في التاني: كل نسخة ليها
  // <form> فاضي في الصفحة، والنقط بتتربط بيه (form="…")
  function ownForm() {
    var f = document.createElement('form');
    f.id = 'agForm' + (forms += 1);
    f.hidden = true;
    f.addEventListener('submit', function (e) { e.preventDefault(); });   // Enter على نقطة مايبعتش الصفحة
    document.body.appendChild(f);
    return f.id;
  }
  window.AgzaFile = function (make) {
    var all = window.AgzaScreens, own = {};
    function copy() {
      var got = {}, was = window.AgzaScreens;
      window.AgzaScreens = got;
      try { make(ownForm()); } finally { window.AgzaScreens = was; }
      return got;
    }
    var first = copy();   // النسخة الأولى بتتعمل مع الصفحة (زي أي ملف)، وأول شاشة تتفتح بتاخدها
    Object.keys(first).forEach(function (k) {
      all[k] = function (u, arg) {
        var id = k + '|' + ((u && u.key) || '');
        if (!own[id]) { own[id] = first || copy(); first = null; }
        return own[id][k](u, arg);
      };
    });
  };
})();
