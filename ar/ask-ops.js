/* The confirmation card of «اسأل السيستم» (owner 2026-12-30: «هو ينفع ندى اوامر عمليات لاسال السيستم» → «ابنيها», then «لا مش بس دفعه عميل انا عاوز كل العمليات»).
   He writes the order in his own words; the brain on the laptop only PROPOSES: a kind, ids and numbers (never a name, a balance or a price). This file
   - refuses anything it does not know (parse),
   - reads the names, balances, prices and stock from the server itself and shows them on a card he can still correct,
   - does NOTHING until he presses «نفّذ», and then goes the SAME way the operation's own screen goes (the same queue, table or server function, the same
     refusals: over the limit, stopped customer, expiry chosen by him, the same payment twice); one id per card, so a second try is never a second operation,
   - shows where the operation got to (waiting, the robot typing, entered in PharmaFly, stopped).
   Nothing is written to PharmaFly from here: its robot does that where it has learned the screen, and the card says so. Owner only, like the page. */
(function (root) {
  'use strict';
  // ---------- every fixed text (the English lines are in ar/i18n-en.js, checked in tests/ask-ops.cjs) ----------
  const T = {
    payment: '💵 دفعة من عميل', sale: '🧾 بيعة', return: '↩️ مرتجع', transfer: '🔁 تحويل بين الخزن', drawdown: '⬇ تنزيل من حساب فارما مول', pay: '💸 دفع من الخزنة', stock: '📦 ظبط رصيد',
    po: '🛒 إضافة للطلبية', creditOff: '⛔ وقف الآجل', creditOn: '✅ رجوع الآجل', limit: '✏️ حد جديد للعميل', phone: '📞 رقم للعميل', note: '📝 ملاحظة ليك', whatsapp: '💬 رسالة واتساب',
    invoice: '🧾 فاتورة شراء', short: '➕ ضيف للنواقص', unshort: '🚫 شيل من النواقص', barcode: '🏷️ طباعة باركود', fixinv: '✏️ تصليح فاتورة شراء', message: '💬 رسالة لعميل',
    bag: '👜 نقل لحقيبة تانية', waitlist: '⏳ صنف في الانتظار', cancel: '✖ إلغاء عملية',
    byRobot: 'الروبوت هيسجّلها في فارمافلاي', inSystem: 'بتتعمل في السيستم على طول',
    go: 'نفّذ', no: 'سيبها', openWa: 'افتح الواتساب', loading: 'بيجيب البيانات…', busy: 'بينفّذ…', dropped: 'اتسابت، ومفيش حاجة اتنفذت.', agree: 'موافق', agreed: 'وافقت ✓',
    amount: 'المبلغ', newLimit: 'الحد الجديد', noteF: 'ملاحظة', paidNow: 'دفع كام', number: 'الرقم', name: 'الاسم', qty: 'الكمية', item: 'الصنف', text: 'الكلام', from: 'من خزنة', to: 'إلى خزنة', box: 'الخزنة', bagTo: 'الحقيبة',
    packs: 'علب', units: 'وحدات', price: 'السعر', expiry: 'الصلاحية', rightStock: 'الرصيد الصح', cash: 'بيع نقدي', cashReturn: 'مرتجع نقدي', remove: 'شيل السطر', total: 'الإجمالي', now: 'دلوقتي', after: 'بعدها', limitNow: 'الحد دلوقتي', noLimit: 'مالوش حد',
    who: 'تقصد مين؟', whoVendor: 'تقصد أنهي مورد؟', whoCat: 'أنهي مصروف؟', owner: 'مسحوبات صاحب المنشأة', chooseBox: 'اختار الخزنة', chooseExp: 'اختار الصلاحية', chooseBag: 'اختار الحقيبة', chooseBatch: 'من أنهي صلاحية؟', newExp: 'صلاحية تانية', noExp: 'من غير صلاحية', expHint: 'شهر/سنة، زي 03/2028',
    needWho: 'اختار الاسم الأول.', needAmount: 'اكتب المبلغ.', needWhole: 'اكتب المبلغ جنيهات صحيحة من غير قروش.', needBox: 'اختار الخزنة.', sameBox: 'اختار خزنتين مختلفتين.', lowBox: 'الرصيد في الخزنة أقل من المبلغ.', needText: 'اكتب الكلام.', needPhone: 'الرقم ده مش مظبوط. اكتبه زي 01012345678.',
    needLines: 'مفيش أصناف.', needUnits: 'الصنف مش متجزأ: اكتب كام علبة.', needExp: 'اختار الصلاحية لكل صنف.', needPrice: 'اكتب سعر الصنف.', needQty: 'اكتب الكمية.', needBag: 'اختار الحقيبة.', needName: 'اكتب اسم الدوا.', sameStock: 'ده نفس الرصيد اللي في السيستم.', lowBatch: 'الصلاحية دي فيها أقل من كده.', partsMax: 'العلبة فيها {0} وحدة: اكتب وحدات أقل من كده.', expGone: 'الصلاحية دي خلصت.', onCount: 'الصنف ده بيتظبط من شاشة الجرد.',
    sameLimit: 'ده نفس الحد اللي في كارته دلوقتي.', alreadyStopped: 'الآجل بتاعه موقوف أصلًا.', notStopped: 'الآجل بتاعه شغال أصلًا.', noNumber: 'مفيش رقم متسجل له. احفظ رقمه الأول.', fiveNumbers: 'العميل ده عليه 5 أرقام، شيل واحد من حسابه الأول.',
    overLimit: 'هيعدّي الحد بـ {0} ج', isStopped: 'الآجل بتاع العميل ده موقوف', dupPay: 'اتسجّلت له دفعة بنفس المبلغ ({0} ج) من يوم أو أقل', dupOrder: 'فيه أمر دفع مفتوح بنفس المبلغ ({0} ج) لنفس الاسم', dupToday: 'اتدفع له نفس المبلغ النهارده الساعة {0}', dupExp: 'فيه مصروف زيه النهارده الساعة {0}', dupOwn: 'فيه مسحوب بنفس المبلغ النهارده الساعة {0}', dupMove: 'اتعملت بنفس المبلغ من شوية. تعمل واحدة تانية؟',
    drawer: 'ده تحويل على درج الكاشير، وهيظهر في تقفيل اليوم', overStock: 'أكتر من الرصيد ({0})', inPo: 'موجود في الطلبية بكمية {0}، وهتبقى الكمية الجديدة', have: 'الرصيد {0}', noRow: 'مش في قايمة الرصيد', fromBag: 'دلوقتي في {0}', numberOther: 'الرقم ده متسجل على عميل تاني', pendingLimit: 'فيه طلب حد {0} لسه ما اتنفذش، وهيتبدل بده', limitRuns: 'الروبوت بيكتب له حد دلوقتي. استنى دقيقة وجرّب تاني.', limitTake: '0 = من غير حد',
    invoiceStock: 'لو الغلط جاي من فاتورة شرا، بيتصلّح من الفاتورة نفسها مش من هنا.', gone: 'منتهية', sameItemBag: 'الصنف في الحقيبة دي أصلًا', noBag: 'الصنف مش في أي حقيبة دلوقتي',
    fail: 'ما اتنفذتش: {0}', failShort: 'ما اتنفذتش. جرّب تاني.', loadFail: 'مقدرتش أجيب البيانات: {0}', nothing: 'مش لاقي البيانات في السيستم.', itemsOff: 'الأصناف لسه ما اتحمّلتش. جرّب تاني لما النت يرجع.',
    qPhone: 'متسجلة على الموبايل، وهتتبعت أول ما النت يرجع.', sent: 'اتسجّلت ✓ ومستنية تدخل فارمافلاي', asked: 'طلبك وصل للروبوت: هياخدها في أقل من دقيقة', typing: 'الروبوت بيكتبها في فارمافلاي دلوقتي', entered: 'دخلت فارمافلاي ✓', stoppedTemp: 'الروبوت وقف عندها. شوف سؤاله في «البيع المؤقت».', undone: 'اتلغت.', wiped: 'اتمسحت من «البيع المؤقت».',
    lapWait: 'اتبعت للروبوت ✓ مستني اللاب وفارمافلاي مفتوح', lapRun: 'الروبوت شغال عليها دلوقتي', lapStop: 'الروبوت وقف: {0}', lapStopShort: 'الروبوت وقف عندها.', lapDone: 'خلصت في فارمافلاي ✓', lapOld: 'عدّى وقتها من غير ما تتنفذ.',
    poDone: 'اتضاف للطلبية ✓', stopDone: 'اتوقف الآجل ✓ رابطه بيقوله «حسابك موقوف»، وطلباته كاش بس.', startDone: 'رجع الآجل ✓', phoneDone: 'اتحفظ الرقم ✓', noteDone: 'اتضافت لملاحظاتك ✓',
    waDone: 'اتفتح الواتساب ومعاه الرسالة. دوس إرسال هناك.', bagDone: 'اتسجّل النقل ✓', waitDone: 'اتسجّل في الانتظار ✓', waitDup: 'كان متسجّل في الانتظار قبل كده.', cancelDone: 'اتلغت ✓', cancelLate: 'مبقاش ينفع تتلغي: {0}', isTyping: 'الروبوت بيكتبها دلوقتي', isEntered: 'دخلت فارمافلاي',
    robotNow: '🤖 ادخلها دلوقتي', undo: 'الغيها', undoSure: 'متأكد؟ الغيها', openTemp: 'افتح البيع المؤقت', openCash: 'افتح الخزن', openPay: 'افتح المدفوعات', openDrafts: 'افتح الطلبيات', openCount: 'افتح الجرد', openWait: 'افتح الانتظار', openBags: 'افتح الحقائب',
    lost: 'النت قطع وإنت بتنفّذ، ولسه معرفش وصلت ولا لأ. بتأكد من السيستم، ومش هتتكرر.', look: 'اتأكد دلوقتي', notArrived: 'اتأكدت: ما وصلتش السيستم. دوس تاني لو لسه عاوزها.', tryAgain: 'النت قطع، ومعرفش وصلت ولا لأ. دوس تاني: مش هتتكرر.',
    leftUnsure: 'اتسابت. النت كان قاطع وإنت بتنفّذ، فبُص في شاشتها هل وصلت ولا لأ.', part: 'اتنفذ جزء منها بس: {0}', leftPart: 'اتسابت بعد ما اتنفذ جزء منها. راجعها في شاشتها.', changed: 'اتغيرت من مكان تاني دلوقتي. جرّب تاني.',
    // the five of 2026-12-31 («أيوه، ابنيهم»)
    // the card of a customer, a supplier or an item (2027-01-01, ar/card-edit.js has its fields and its words)
    restStays: 'باقي الكارت زي ما هو. أول مرة الروبوت هيقف قبل «حفظ».', priceAsk: 'عندك رصيد بالسعر القديم ({0}). تعمل إيه؟', chooseWay: 'اختار', nameLater: 'الاسم الجديد بيظهر في باقي الشاشات مع التحديث الجاي.', whoItem: 'تقصد أنهي صنف؟', cardWaits: 'فيه تعديل للكارت ده مستني الروبوت، وده هيتضاف عليه.', cardThere: 'التعديل ده مستني الروبوت فعلًا.', wentToo: 'واتلغى معاه اللي كان واقف على نفس الكارت: {0}.', firstIn: 'اختيارك الأول كان وصل والروبوت بدأ فيه. لو عاوز ده كمان دوس تاني.',
    again: 'جرّب تاني', bySystem: 'السيستم بيبعتها', openReview: 'افتح مراجعة الفواتير', approve: 'وافق ودخّلها', send: 'ابعت', fixIt: 'صلّحها', takeOff: 'شيله',
    noInvoice: 'مفيش فاتورة مستنية موافقتك.', invLines: '{0} صنف', invAsk: 'فيها {0} سؤال ليك: ردّ عليها في «مراجعة الفواتير».', invSum: 'مجموع السطور مش زي إجمالي الورقة: افتحها في «مراجعة الفواتير».', invNone: 'مفيش واحدة منهم جاهزة: افتح «مراجعة الفواتير».', invWait: 'وافقت عليها ✓ الروبوت هيدخّلها في فارمافلاي', invBack: 'رجعت مستنية موافقتك.',
    inShort: 'متسجّل في: {0}', notShort: 'مش في النواقص', noShort: 'الصنف مش في النواقص أصلًا.', putOn: 'ضيفه', shortTo: 'يتضاف في', chooseShort: 'اختار القايمة', needShort: 'اختار يتضاف في أنهي قايمة.', allShort: 'الصنف في النواقص أصلًا.', shortWhen: 'فارمافلاي بيظهّره في القايمة لما رصيده يقل.', shortStays: 'السيستم مش هيرجّعه لوحده، بس فارمافلاي نفسه أحيانًا بيرجّع الصنف بعد ما يتباع.',
    labels: 'ملصق', needLabels: 'عدد الملصقات من 1 لـ 500.', labelsWay: 'الروبوت بيطلبها من كارت الصنف في فارمافلاي.',
    invNo: 'فاتورة', whichLine: 'الصنف على الفاتورة في أكتر من سطر: اختار الصلاحية', newQty: 'الكمية الصح', invQty: 'الكمية', invTotal: 'إجمالي الفاتورة', stockNow: 'الرصيد', backQty: 'هيرجع كام علبة', backUnits: 'وحدات', fixReturn: 'السطر هيتعلّم مرتجع على الفاتورة', fixUnreturn: 'علامة المرتجع هتتشال من السطر', markOff: 'اتشالت العلامة ✓ قبل ما تتدخل.', oddLine: 'السطر ده عليه بونص أو أجزاء: بيتصلّح من محادثة الفواتير.', sameQty: 'دي نفس الكمية المتسجلة على الفاتورة.', newDisc: 'الخصم الصح', discNow: 'الخصم', boxCost: 'تكلفة العلبة', newExpiry: 'الصلاحية الصح', sameTotal: 'زي ما هو', needDisc: 'اكتب الخصم من 0 لـ 100.', sameDisc: 'ده نفس الخصم المتسجل على الفاتورة.', needNewExp: 'اكتب الصلاحية شهر/سنة، زي 03/2028.', sameExp: 'دي نفس الصلاحية المتسجلة على الفاتورة.', noExpLine: 'السطر ده متسجل من غير صلاحية: بيتصلّح من محادثة الفواتير.', soldOld: 'خرج منه بالصلاحية القديمة، والباقي منها {0}: بيتصلّح من محادثة الفواتير.', markedLine: 'السطر ده عليه علامة مرتجع لسه ما دخلتش: شيلها الأول.', noLabels: 'اللواصق مش بتتبعت تاني.', tooMany: 'أكتر من اللي على الفاتورة.',
    msgPage: 'هتوصله على صفحة حسابه مع إشعار.', msgWa: 'مالوش محادثة مفتوحة عندنا، فهتتفتح في الواتساب وإنت تدوس إرسال.', msgTold: 'اتبعتت ✓ ووصله إشعار على موبايله.', msgSeen: 'اتبعتت ✓ هيشوفها أول ما يفتح صفحته.',
    // a photo he sent in the chat, and a paper he bought for a customer (2027-01-01)
    paper: '🧾 فاتورة من الصورة', paperCredit: '↩️ إشعار من الصورة', buyfor: '🧾 فاتورة لحساب عميل', paperGo: 'دخّلها الفواتير', paperWay: 'بتتجهّز صنف صنف، وكارتها يرجعلك هنا تعتمده', company: 'المورد', pages: '{0} صورة', invSum2: 'الإجمالي',
    paperOn: 'وصلت الفواتير ✓ بتتجهّز، وكارتها هيظهر هنا أول ما تخلص. لو قفلت الشاشة هتلاقيها في «مراجعة الفواتير».', paperIn: 'الورقة دي متسجلة في فارمافلاي ✓', paperKept: 'اتحفظت في أرشيف الورق.', paperNot: 'الصورة دي ما اتقرتش كفاتورة ولا إشعار.', paperReady: 'اتجهّزت ✓',
    buyStep: 'شرا «أصناف متنوعة» بالقيمة', sellStep: 'بيعها على حسابه', payStep: 'دفعة من حسابه', moveStep: 'تحويلها لخزنة {0}', buyGone: 'كارت الشرا ده اتغيّر. اطلبها تاني.', buyOn: 'الورقة دي ماشية في الفواتير خلاص. بُص عليها في «مراجعة الفواتير».',
    roundGo: 'الروبوت شغال عليها بالترتيب: كل خطوة بتستنى اللي قبلها.', roundStop: 'الروبوت وقف عند خطوة منها، واللي بعدها مستني.', roundDone: 'الدورة كلها خلصت في فارمافلاي ✓', roundBack: 'كارت الشرا رجع مستني موافقتك، فالباقي واقف.', roundPart: 'جزء منها اتلغى وما اتسجلش، والباقي في فارمافلاي.', roundFail: 'الروبوت ما دخّلش الشرا، فالباقي واقف ومش هيتسجل لوحده.', roundSaleOff: 'البيعة اتلغت، فالدفعة واقفة ومش هتدخل لوحدها.', roundAlone: 'البيعة على العميل اتلغت، والشرا لسه ماشي لوحده.', roundHeld: 'الروبوت واقف عند الشرا ومستني المراجعة، والباقي هيكمّل بعده لوحده.', buyBusy: 'الفاتورة دي اتداس عليها «نفّذ» من ثواني. استنى دقيقتين وجرّب تاني.', buyAlone: 'الشرا ده اتوافق عليه لوحده من «مراجعة الفواتير»، فالبيعة على العميل ما اتسجلتش.', noPaper: 'من غير ورقة', buyNew: 'الشرا ده رقمه أو مبلغه اتغيّر بعد ما الكارت اترسم. اطلبها تاني.', openBill: 'شوف سؤاله في «البيع المؤقت».',
    blind: 'مقدرتش أشوف دفعاته الأخيرة، فمعرفش لو الدفعة دي متسجلة قبل كده', expMiss: 'الصلاحيات مش متاحة دلوقتي: هتتسجّل من غير صلاحية', notInStock: 'الصلاحية دي مش في الرصيد', undoWait: 'اتشالت من الموبايل، وبتأكد إنها ما وصلتش السيستم.', typedStays: 'اللي اتسجّل منها في فارمافلاي بيفضل زي ما هو.',
    stockOpen: 'فيه ظبط للصنف ده لسه مفتوح عند الروبوت. خلّصه أو الغيه من الجرد الأول.', stockOld: 'الصنف ده لسه متظبط، ورصيده هنا ما اتحدثش. استنى التحديث الجاي.', stockHad: 'فيه فرق متسجّل للصنف ده في الجرد وما اتظبطش، وهيتبدل بده', moveHad: 'فيه نقل مستني لـ {0}، وهيتبدل بده', openVendors: 'افتح الموردين',
    anyPlace: 'في أي مكان', atPharmacy: 'لما أكون في الصيدلية', theirs: 'ليه عندنا {0} ج', ours: 'لينا عنده {0} ج',
    boxLeft: 'دخلت فارمافلاي ✓ والفلوس فضلت في الدرج', boxWait: 'التحويل مستني موافقتك', boxStop: 'التحويل وقف: {0}', boxStopShort: 'التحويل وقف.', boxSafe: 'الدفعة نفسها دخلت فارمافلاي، ومش هتتكرر', boxGo: 'كمّل التحويل', boxStay: 'سيب الفلوس في الدرج',
  };
  const ERR = {
    amount: 'المبلغ مش مظبوط.', account: 'الخزنة دي مش موجودة.', same_box: 'اختار خزنتين مختلفتين.', open: 'فيه طلب لسه مفتوح. خلّصه أو الغيه الأول.', closed: 'اتقفلت قبل كده.', running: 'الروبوت بيكتبها دلوقتي: مينفعش تتلغي.', no_request: 'الطلب ده مش موجود.', no_order: 'الأمر ده مش موجود.', not_open: 'اللاب بدأ فيها.', entered: 'الروبوت سجّلها في فارمافلاي خلاص.',
    party: 'المورد أو نوع المصروف مش موجود.', item: 'الصنف ده مش موجود في السيستم.', phone: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.', qty: 'الكمية من 1 لـ 999.', name: 'اكتب اسم الدوا.', big: 'البيعة فيها أسطر كتير. قسّمها على اتنين.', total: 'الإجمالي صفر.',
    to: 'اختار يتضاف في أنهي قايمة.', labels: 'عدد الملصقات من 1 لـ 500.', move: 'الفاتورة دي مش في السيستم.', line: 'الصنف ده مش على الفاتورة دي.', two_lines: 'الصنف في أكتر من سطر على الفاتورة دي.', bonus: 'السطر ده عليه بونص أو أجزاء: بيتصلّح من محادثة الفواتير.', changed: 'الفاتورة اتغيرت من ساعة ما الكارت اتفتح. اسأل تاني.', same: 'ده نفس اللي متسجل على الفاتورة.', disc: 'اكتب الخصم من 0 لـ 100.', noexp: 'السطر ده متسجل من غير صلاحية: بيتصلّح من محادثة الفواتير.', marked: 'السطر ده عليه علامة مرتجع لسه ما دخلتش: شيلها الأول.',
    customer: 'العميل ده مش في السيستم.', limit: 'اكتب الحد بالأرقام، صفر أو أكتر.', limit_changed: 'حده اتغيّر من ساعة ما الكارت اتفتح، وبقى زي المكتوب فوق. دوس تاني لو لسه عاوزها.', limit_same: T.sameLimit, limit_running: T.limitRuns,
    no_return: 'السطر ده مش مرتجع في فارمافلاي.', units: 'الكمية مش مظبوطة، أو أكتر من اللي على الفاتورة.', state: 'العلامة دي خلصت قبل كده.', chat: 'المحادثة دي مش موجودة.', bad_text: 'اكتب الكلام.',
  };
  const KINDS = ['payment', 'sale', 'return', 'transfer', 'drawdown', 'pay', 'stock', 'po', 'credit', 'limit', 'phone', 'note', 'whatsapp', 'bag', 'waitlist', 'cancel', 'invoice', 'short', 'unshort', 'barcode', 'fixinv', 'message', 'paper', 'buyfor', 'card'];
  const CANCELS = ['temp', 'transfer', 'drawdown', 'pay', 'po', 'bag', 'stock', 'op'];
  const DRAWER = 1;   // «درج خزينة النقدية» (ar/transfer.js)

  // ---------- pure helpers (tests/ask-ops.cjs) ----------
  const CE = () => root.AskerCardEditLib || null;
  const tpl = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (_, i) => (a[+i] == null ? '' : a[+i]));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const r2 = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
  const latin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  // what he typed → a number with two decimals, or null. A comma only between thousands («1,250»): «12,50» is not 1250, it is asked again
  function amountOf(s) {
    const t = latin(s).trim().replace(/٫/g, '.').replace(/[،٬]/g, ',').replace(/\s+/g, ' ');
    return /^(\d{1,9}|\d{1,3}(,\d{3}){1,2}|\d{1,3}( \d{3}){1,2})(\.\d{1,2})?$/.test(t) ? r2(t.replace(/[, ]/g, '')) : null;
  }
  // a count of boxes or units: digits only (an emptied box = 0); «1.5» and «-3» are not counts, and never 15 and 3
  function countOf(s) { const t = latin(s).trim(); return t === '' ? 0 : /^\d{1,5}$/.test(t) ? Number(t) : NaN; }
  // a discount in percent, up to four decimals as PharmaFly keeps it («21.3457»): 0 to 100, else null
  function pctOf(v) { const t = typeof v === 'number' || typeof v === 'string' ? latin(v).replace(/[٪%\s]/g, '').replace(/[٫,]/g, '.') : ''; return /^\d{1,3}(\.\d{1,4})?$/.test(t) && Number(t) <= 100 ? Number(t) : null; }
  const pctText = (n) => String(Math.round(Number(n) * 10000) / 10000) + '%';
  const whole = (n) => n != null && n >= 1 && n <= 500000 && n === Math.trunc(n);
  function money(n) {
    const v = Math.abs(Number(n) || 0) < 0.005 ? 0 : Number(n);
    const f = Math.abs(v % 1) > 0.005;
    return v.toLocaleString('en-US', { minimumFractionDigits: f ? 2 : 0, maximumFractionDigits: 2 });
  }
  const id1 = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const line1 = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const idList = (v, max) => [...new Set((Array.isArray(v) ? v : v == null ? [] : [v]).map(id1).filter(Boolean))].slice(0, max);
  const amt = (v) => { const n = r2(v); return typeof v !== 'boolean' && v != null && v !== '' && Number.isFinite(n) && n > 0 && n <= 5000000 ? n : null; };
  const ym = (v) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(v || '')) ? String(v) : null);
  const PHOTO = /^docs\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_-]{6,90}\.(jpg|jpeg|png|webp|pdf)$/;
  const photoList = (v) => [...new Set((Array.isArray(v) ? v : []).filter((p) => typeof p === 'string' && PHOTO.test(p)))].slice(0, 6);
  // what the brain sent → a proposal made only of what we know, or null. Nothing here is trusted: a missing or odd number becomes an empty box for him to fill
  function parse(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !KINDS.includes(raw.kind)) return null;
    const k = raw.kind, who = idList(raw.customers ?? raw.customer, 6), rows = (Array.isArray(raw.lines) ? raw.lines : []).filter((l) => l && typeof l === 'object' && id1(l.i)).slice(0, 25);
    const need = (o, ok) => (ok ? { kind: k, ...o } : null);
    switch (k) {
      // box: where the money ends, when he said one (ar/paybox.js); anything else = the drawer
      case 'payment': return need({ customers: who, amount: amt(raw.amount), note: line1(raw.note, 200), ...(['vodafone', 'insta'].includes(raw.box) ? { box: raw.box } : {}) }, who.length);
      case 'sale': case 'return': {
        const lines = rows.map((l) => ({ i: id1(l.i), q: Math.min(999, Math.max(1, Math.floor(Number(l.q) || 1))), u: l.u === 'unit' ? 'unit' : 'pack', p: amt(l.p), x: ym(l.x) }));
        return need({ customers: who, lines, paid: k === 'sale' ? amt(raw.paid) : null, note: line1(raw.note, 200) }, lines.length);
      }
      case 'transfer': return need({ from: id1(raw.from), to: id1(raw.to), amount: amt(raw.amount) }, true);
      case 'drawdown': return need({ box: id1(raw.box), amount: amt(raw.amount) }, true);
      case 'pay': {
        const to = ['vendor', 'expense', 'owner'].includes(raw.to) ? raw.to : null, party = to === 'owner' ? [] : idList(raw.party, 6);
        return need({ to, party, box: id1(raw.box), amount: amt(raw.amount), note: line1(raw.note, 200) }, to && (to === 'owner' || party.length));
      }
      case 'stock': {
        // to = the right total, d = the difference; in boxes, or in units (u:'unit')
        const n = (v, min) => { const x = Math.trunc(Number(v)); return v != null && v !== '' && Number.isFinite(x) && x >= min && x <= 99999 ? x : null; };
        const lines = rows.slice(0, 10).map((l) => ({ i: id1(l.i), to: n(l.to, 0), d: n(l.d, -99999), u: l.u === 'unit' ? 'unit' : 'pack', x: ym(l.x) }));
        return need({ lines }, lines.length);
      }
      case 'po': {
        const lines = rows.map((l) => ({ i: id1(l.i), q: amt(l.q) || 1 }));
        return need({ lines }, lines.length);
      }
      case 'credit': return need({ customers: who, on: raw.on === true }, who.length && typeof raw.on === 'boolean');
      case 'limit': { const v = Number(raw.amount); return need({ customers: who, amount: raw.amount === 0 ? 0 : Number.isFinite(v) && v > 0 && v <= 100000000 ? r2(v) : null }, who.length); }
      case 'phone': return need({ customers: who, phone: line1(raw.phone, 20), name: line1(raw.name, 120) }, who.length);
      case 'note': return need({ text: line1(raw.text, 500), place: raw.place === 'pharmacy' ? 'pharmacy' : 'any' }, line1(raw.text, 500));
      case 'whatsapp': {
        const vend = who.length ? [] : idList(raw.vendors ?? raw.vendor, 6);
        return need({ customers: who, vendors: vend, text: String(raw.text || '').trim().slice(0, 1500) }, who.length || vend.length);
      }
      case 'bag': { const items = idList(raw.items, 25); return need({ items, to: /^(pv|gs|[0-9]{1,12})$/.test(String(raw.to || '')) ? String(raw.to) : '' }, items.length); }
      case 'waitlist': return need({ item: id1(raw.item), name: line1(raw.name, 200), phone: line1(raw.phone, 20), person: line1(raw.person, 80), qty: Math.min(999, Math.max(1, Math.floor(Number(raw.qty) || 1))) }, id1(raw.item) || line1(raw.name, 200));
      case 'cancel': {
        // a stock card may hold several items: all its ids
        const ids = (Array.isArray(raw.ids) ? raw.ids : [raw.id]).map((v) => String(v || '').toLowerCase()).filter((v) => UUID.test(v)).slice(0, 10);
        const id = raw.what === 'temp' || raw.what === 'stock' ? ids[0] || null : id1(raw.id);
        return need({ what: raw.what, id, ...(raw.what === 'stock' ? { ids } : {}) }, CANCELS.includes(raw.what) && id);
      }
      // the waiting purchase invoices (none said = all of them), approved from the card
      case 'invoice': return need({ ids: idList(raw.ids ?? raw.id, 10) }, true);
      case 'short': { const items = idList(raw.items ?? raw.item, 10); return need({ items, to: /^(pv|gs|[1-9][0-9]{0,11})$/.test(String(raw.to || '')) ? String(raw.to) : '' }, items.length); }
      case 'unshort': { const items = idList(raw.items ?? raw.item, 10); return need({ items }, items.length); }
      case 'barcode': {
        const lines = rows.slice(0, 10).map((l) => ({ i: id1(l.i), q: Number.isInteger(Number(l.q)) && Number(l.q) >= 1 && Number(l.q) <= 500 ? Number(l.q) : null, x: ym(l.x) }));
        return need({ lines }, lines.length);
      }
      // one line of a saved purchase invoice: its quantity, its discount, its expiry, or its return mark put on / taken off
      case 'fixinv': {
        const act = ['qty', 'disc', 'exp', 'return', 'unreturn'].includes(raw.do) ? raw.do : null, q = Math.trunc(Number(raw.q));
        return need({ do: act, move: id1(raw.move), item: id1(raw.item), q: act === 'disc' ? pctOf(raw.q) : raw.q != null && raw.q !== '' && q >= 1 && q <= 9999 ? q : null, x: ym(raw.x), ...(act === 'exp' ? { to: ym(raw.to) } : {}) }, act && id1(raw.move) && id1(raw.item));
      }
      case 'message': return need({ customers: who, text: String(raw.text || '').trim().slice(0, 1500) }, who.length);
      // the photos of a supplier's invoice or notice: his press puts them on the invoices' own road
      case 'paper': { const photos = photoList(raw.photos); return need({ doc: raw.doc === 'credit' ? 'credit' : 'purchase', supplier: line1(raw.supplier, 120), no: line1(raw.no, 40), total: amt(raw.total), photos }, photos.length); }
      // a paper bought for a customer: the laptop has prepared its by-value card (review); photos = the ones taken in the chat
      case 'buyfor': return need({ review: id1(raw.review), customers: who, paid: amt(raw.paid), photos: photoList(raw.photos), ...(['vodafone', 'insta'].includes(raw.box) ? { box: raw.box } : {}) }, id1(raw.review) && who.length);
      // a card in PharmaFly: set = the new value of each field, add / del = lines of a list (phones, barcodes, ingredients, components). What a field holds is checked against the card itself
      case 'card': {
        const E = CE(), on = E && ['cust', 'vendor', 'item'].includes(raw.who) ? raw.who : null, ids = idList(raw.ids ?? raw.id, 6), obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
        if (!on) return null;
        const many = (f) => ['tel', 'refs', 'gen', 'comp'].includes(E.FIELDS[on][f][1]), one = (x) => (typeof x === 'boolean' ? (x ? '1' : '') : line1(x, 300));
        const text = (f, v) => (many(f) ? (Array.isArray(v) ? v : String(v).split('\n')).slice(0, 20).map(one).filter(Boolean).join('\n') : one(v));
        const take = (o, list) => Object.fromEntries(Object.entries(obj(o)).filter(([f, v]) => Object.hasOwn(E.FIELDS[on], f) && v != null && (!list || many(f))).slice(0, 15).map(([f, v]) => [f, text(f, v)]));
        const o = { who: on, ids, set: take(raw.set), add: take(raw.add, true), del: take(raw.del, true), way: ['card', 'copy'].includes(raw.way) ? raw.way : '' };
        return need(o, ids.length && [o.set, o.add, o.del].some((x) => Object.keys(x).length));
      }
      default: return null;
    }
  }
  // the customer's balance in words (PharmaFly: above zero = he owes)
  function balanceText(b) {
    const v = Number(b) || 0;
    return v > 0.5 ? `عليه ${money(v)} ج` : v < -0.5 ? `ليه ${money(-v)} ج` : 'خالص';
  }
  // a supplier's: above zero = we owe
  const vendorText = (b) => { const v = Number(b) || 0; return v > 0.5 ? tpl(T.theirs, money(v)) : v < -0.5 ? tpl(T.ours, money(-v)) : 'خالص'; };
  const expShow = (x) => (ym(x) ? `${x.slice(5, 7)}/${x.slice(0, 4)}` : '');
  const titleOf = (s) => (s.kind === 'card' ? CE().TITLE[s.who] : s.kind === 'credit' ? (s.on ? T.creditOn : T.creditOff) : s.kind === 'paper' && s.doc === 'credit' ? T.paperCredit : T[s.kind]);
  const wayOf = (s) => (['payment', 'sale', 'return', 'transfer', 'drawdown', 'stock', 'pay', 'invoice', 'short', 'unshort', 'barcode', 'fixinv', 'buyfor', 'limit', 'card'].includes(s.kind) ? T.byRobot : s.kind === 'paper' ? T.paperWay : s.kind === 'message' ? T.bySystem : s.kind === 'whatsapp' || s.kind === 'cancel' ? '' : T.inSystem);
  // where a payment / bill of «البيع المؤقت» got to. now = ms
  function tempState(r, queued, now) {
    if (queued) return { text: T.qPhone, acts: ['undo'] };
    if (!r) return { text: T.wiped, final: true, acts: [] };
    if (r.status === 'entered') return { text: T.entered, cls: 'ok', final: true, acts: [] };
    if (r.status === 'cancelled') return { text: T.undone, final: true, acts: [] };
    const fresh = r.robot_state_at && (now - new Date(r.robot_state_at).getTime()) < 600000;
    if (r.robot_state === 'typing' && fresh) return { text: T.typing, acts: [] };
    if (r.robot_state === 'stopped') return { text: T.stoppedTemp, cls: 'bad', acts: ['openTemp'] };
    if (r.robot_ask_at) return { text: T.asked, acts: [] };
    return { text: T.sent, cls: 'ok', acts: ['robot', 'undo'] };
  }
  // a payment that ends in Vodafone's or Insta's box, once PharmaFly has it: x = its transfer, B = the box's own sentences
  function boxState(x, B) {
    if (!x) return { text: T.entered, cls: 'ok', final: true, acts: [] };
    if (x.status === 'done') return { text: B.did + ' ✓', cls: 'ok', final: true, acts: [] };
    if (x.status === 'cancelled' || x.status === 'expired') return { text: T.boxLeft, final: true, acts: [] };
    if (x.status === 'requested' || x.status === 'running') return { text: x.status === 'running' ? B.now : B.will, note: T.entered, acts: x.status === 'running' && x.typed ? [] : ['stay'] };
    return { text: x.status === 'waiting' ? T.boxWait : x.why ? tpl(T.boxStop, x.why) : T.boxStopShort, note: T.boxSafe, cls: 'bad', acts: ['resume', 'stay'] };
  }
  // part of it is already in PharmaFly (a transfer's first half, a drawdown's steps): cancelling does not take that back
  const begun = (r) => !!r && (r.typed === true || Object.keys(r.steps || {}).length > 0);
  // where a request the laptop's robot takes (a transfer, a drawdown, stock) got to
  function lapState(list) {
    const has = (s) => list.find((r) => r.status === s), st = has('stopped');
    if (st) return { text: st.why ? tpl(T.lapStop, st.why) : T.lapStopShort, cls: 'bad', final: false, acts: ['screen'] };
    if (has('running')) return { text: T.lapRun, acts: [] };
    if (has('requested')) return { text: T.lapWait, cls: 'ok', acts: ['undo'] };
    if (list.length && list.every((r) => r.status === 'cancelled')) return { text: T.undone, ...(list.some(begun) ? { note: T.typedStays } : {}), final: true, acts: [] };
    if (has('expired')) return { text: T.lapOld, cls: 'bad', final: true, acts: [] };
    return { text: list.length ? T.lapDone : T.lapWait, cls: 'ok', final: list.length > 0, acts: [] };
  }
  // the operations of ar_item_ops (stickers, off the shortages, a line of a saved invoice): the same words; one that stopped is sent again or cancelled from the card
  function opState(list) {
    const r = lapState(list.map((x) => ({ status: { pending: 'requested', failed: 'stopped' }[x.status] || x.status, why: x.why })));
    return r.acts.includes('screen') ? { ...r, acts: ['again', 'undo'] } : r;
  }
  // the purchase invoices he approved from the card
  function revState(list) {
    if (list.length && list.every((r) => r.status === 'ready' || r.status === 'held')) return { text: T.invBack, final: true, acts: ['screen'] };
    const r = lapState(list.map((x) => ({ status: { approved: 'requested', entering: 'running', entered: 'done', failed: 'stopped' }[x.status] || x.status })));
    return r.text === T.lapWait ? { ...r, text: T.invWait } : r;
  }
  // a paper bought for a customer: the purchase, then the sale, then the payment and its transfer, each after the one before it. x = the transfer's row, box = its box
  //   → the steps with their state (ok = in PharmaFly, now = being typed, wait = its turn is coming, bad = stopped)
  const idle2 = (s, p) => ['wait', 'off', 'bad'].includes(s) && (!p || ['wait', 'off', 'bad'].includes(p));
  function roundState({ rev, sale, pay, xfer, box, name, stop }, now) {
    const typing = (r) => r && r.robot_state === 'typing' && now - new Date(r.robot_state_at).getTime() < 600000, steps = [];
    const of = (r) => (!r ? 'wait' : r.status === 'entered' ? 'ok' : r.status === 'cancelled' ? 'off' : r.robot_state === 'stopped' ? 'bad' : typing(r) ? 'now' : 'wait');
    const s = of(sale), p = pay === undefined ? null : of(pay);
    const past = (s === 'ok' || s === 'now') && (!rev || ['entering', 'entered'].includes(rev));   // the sale is typed only after the purchase was saved (one he marked entered by hand proves nothing)
    const b = past || rev === 'entered' ? 'ok' : rev === 'failed' || stop ? 'bad' : rev === 'entering' ? 'now' : ['ready', 'held', 'cancelled'].includes(rev) ? 'off' : 'wait';
    steps.push({ t: T.buyStep, s: b }, { t: T.sellStep, s });
    if (p) steps.push({ t: T.payStep, s: p });
    if (p && p !== 'off' && box && box.id) steps.push({ t: tpl(T.moveStep, name || box.name), s: !xfer ? 'wait' : xfer.status === 'done' ? 'ok' : xfer.status === 'stopped' ? 'bad' : ['cancelled', 'expired'].includes(xfer.status) ? 'off' : xfer.status === 'running' ? 'now' : 'wait' });
    const all = steps.map((x) => x.s), idle = ['wait', 'off', 'bad'].includes(b) && ['wait', 'off'].includes(s) && (!p || ['wait', 'off'].includes(p));
    if (idle && s === 'off' && (!p || p === 'off') && !['approved', 'entering'].includes(rev)) return { text: T.undone, final: true, acts: [] };
    if (b !== 'ok' && s === 'off' && (!p || p === 'off')) return { text: T.roundAlone, cls: 'bad', steps, acts: rev === 'approved' ? ['undo'] : ['screen'] };
    if (all.every((x) => x === 'ok')) return { text: T.roundDone, cls: 'ok', steps, final: true, acts: [] };
    if (b === 'ok' && all.every((x) => x === 'ok' || x === 'off')) return { text: T.roundPart, cls: 'bad', steps, final: true, acts: ['screen'] };
    if (b === 'off') return { text: T.roundBack, cls: 'bad', steps, acts: ['screen', 'undo'] };
    if (stop && b === 'bad' && rev !== 'failed') return { text: T.roundHeld, cls: 'bad', steps, acts: rev === 'approved' && idle2(s, p) ? ['screen', 'undo'] : ['screen'] };
    if (b === 'bad') return { text: T.roundFail, cls: 'bad', steps, acts: idle2(s, p) ? ['screen', 'undo'] : ['screen'] };
    // the laptop never types a payment whose sale was cancelled: it asks him about it (SALES_WATCH.ps1)
    if (s === 'off' && p && !['ok', 'off'].includes(p)) return { text: T.roundSaleOff, cls: 'bad', steps, note: T.openBill, acts: ['openTemp'] };
    if (xfer && xfer.status === 'waiting') return { text: T.boxWait, cls: 'bad', steps, acts: ['openCash'] };
    if (all.includes('bad')) return { text: T.roundStop, cls: 'bad', steps, note: T.openBill, acts: [xfer && xfer.status === 'stopped' ? 'openCash' : 'openTemp'] };
    return { text: T.roundGo, cls: 'ok', steps, acts: idle ? ['undo'] : [] };
  }
  // a return mark on an invoice's line: the robot enters it by itself once it is there
  function markState(r) {
    if (!r) return { text: ERR.no_request, final: true, acts: [] };
    if (r.status === 'cancelled') return { text: T.undone, final: true, acts: [] };
    if (r.status === 'returned' || r.robot_state === 'saved') return { text: T.lapDone, cls: 'ok', final: true, acts: [] };
    if (r.robot_state === 'typing') return { text: T.lapRun, acts: [] };
    if (r.robot_state === 'stopped') return { text: r.robot_note ? tpl(T.lapStop, r.robot_note) : T.lapStopShort, cls: 'bad', final: false, acts: ['undo'] };
    return { text: T.lapWait, cls: 'ok', acts: ['undo'] };
  }
  // a payment out of a box the robot types (ar/vendorpay.js, V = its sentences): where it got to; what needs him is on «المدفوعات» (a supplier's: in the account too)
  function payState(r, now, V) {
    if (!r) return { text: ERR.no_order, final: true, acts: [] };
    if (r.status === 'cancelled') return { text: T.undone, final: true, acts: [] };
    const v = V.view(r, now), l = v.lines[v.lines.length - 1];
    return { text: l.t, ...(l.sub ? { note: l.sub } : {}), ...(l.s === 'wait' ? {} : { cls: l.s }), final: !!v.final, acts: v.stopped || r.status === 'mismatch' ? ['screen'] : v.acts.some((a) => a.a === 'cancel') ? ['undo'] : [] };
  }
  // the lines the brain is told with his next message: what became of the last cards (never a name or an amount)
  function cardsNote(list) {
    // the newest first; one that does not fit is left out whole (half an id would be nothing)
    let s = '';
    for (const o of list.slice(-3).reverse()) {
      const e = (s ? '; ' : '') + o.spec.kind + (o.res ? '=done' + (o.ref ? ' ' + o.ref : '') : o.st === 'off' ? '=left' : o.st === 'lost' ? '=unknown' : '=waiting');
      if (s.length + e.length <= 420) s += e;
    }
    return s;
  }
  // ---------- words for «كلّمني» (read aloud, see «the card read aloud» below) ----------
  const noIcon = (s) => String(s || '').replace(/[^\p{L}\p{M}\p{N}\s«»:،.؟!%/()\-+×]/gu, ' ').replace(/\s+/g, ' ').trim();
  // a letter or its mark («،» and «؟» are no letters: «225 ج،»)
  const L = '\\u0621-\\u0652', word = (w) => '(?<![' + L + '])(?:' + w + ')(?![' + L + '])', POUND = new RegExp('جني[هة]|' + word('ج'));
  // a figure, or an amount in words
  const NUMBER = new RegExp('[0-9٠-٩]|' + word('و?(?:مي[ةهت]|مئ[ةه]|ميتين|(?:تلت|تلات|ربع|أربع|اربع|خمس|ست|سبع|تمن|تمان|تسع)و?مي[ةهت]|ألف|الف|ألفين|الفين|آلاف|الاف|تلاف|مليون|مليونين|عشرين|تلاتين|أربعين|اربعين|خمسين|ستين|سبعين|تمانين|تسعين)'));
  // the words of the card said without the money in them
  const hush = (s) => { const t = noIcon(String(s || '').replace(/\(\s*[\d.,٬\s]+ج\s*\)/g, '').replace(new RegExp('(?:بـ\\s*)?[\\d.,٬]+\\s*ج(?![' + L + '])', 'g'), '')); return /[\u0600-\u06ff]/.test(t) ? t : T.failShort; };
  const moneyIn = (s) => POUND.test(String(s)) || (/(رصيد|حساب|مديون|عليك|باقي|فاضل|متبقي|مطلوب|مبلغ|دفع|سدد|سداد)/.test(String(s)) && NUMBER.test(String(s)));
  const api = { T, ERR, KINDS, hush, moneyIn, NUMBER, parse, amountOf, countOf, money, balanceText, vendorText, tempState, boxState, lapState, opState, revState, markState, payState, roundState, cardsNote, tpl, titleOf, wayOf, expShow };
  root.AskerAskOpsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const db = () => root.AskerApp && root.AskerApp.client;
  const TS = () => root.AskerTempSale && root.AskerTempSale.order;
  const PB = () => root.AskerPayBox || null;
  const uuid = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));
  const errOf = (e) => String((e && e.message) || e || '');
  // lost = no answer came back (the net, not a refusal: the server's refusals have a code): it may have been done, so the card never says it was not
  const failed = (e) => Object.assign(new Error(errOf(e)), { lost: !(e && e.code), pg: e && e.code });
  async function answer(p) { let r; try { r = await p; } catch (e) { throw failed(e); } if (r.error) throw failed(r.error); return r.data; }
  const rows = async (p) => (await answer(p)) || [];
  const done = async (p) => { await answer(p); };
  // a server function that answers {ok, error}
  const rpc = async (name, args) => (await answer(db().rpc(name, args))) || {};
  // a look before anything is sent: if it fails, nothing was done
  const first = async (p) => { try { return await p; } catch (e) { e.lost = false; throw e; } };
  // the newest row before the press: a lost answer is looked for among the ones after it
  async function mark(o, table) { const r = (await first(rows(db().from(table).select('id').order('id', { ascending: false }).limit(1))))[0]; o.mark = r ? Number(r.id) : 0; }
  const since = async (o, table, cols) => rows(db().from(table).select(cols).gt('id', o.mark).order('id', { ascending: false }).limit(20));
  const plain = (text, code) => Object.assign(new Error(text), { plain: true, code });
  const refuse = (code) => plain(ERR[code] || T.failShort, code);
  const stamp = () => new Date().toISOString();
  const inOrder = (list, ids, key) => ids.map((i) => list.find((r) => Number(r[key]) === i)).filter(Boolean);
  const name = (o, cls) => `<b class="notr ${cls || ''}" dir="auto">${esc(o)}</b>`;
  const kv = (k, v, cls) => `<p class="ak-kv ${cls || ''}"><span>${esc(k)}</span> <b>${v}</b></p>`;
  const num = (s) => `<span dir="ltr">${esc(s)}</span>`;
  const pounds = (n) => `${num(money(n))} <span>ج</span>`;
  const field = (label, f, v, o) => { const x = o || {}; return `<label class="ak-f"><span>${esc(label)}</span><input type="text" data-op-f="${f}" value="${esc(v ?? '')}" inputmode="${x.mode || 'decimal'}"${x.rtl ? '' : ' dir="ltr"'} autocomplete="off" maxlength="${x.max || 14}"${x.ph ? ` placeholder="${esc(x.ph)}"` : ''}></label>`; };
  const area = (label, f, v, max) => `<label class="ak-f ak-wide"><span>${esc(label)}</span><textarea data-op-f="${f}" rows="3" maxlength="${max}" dir="auto">${esc(v || '')}</textarea></label>`;
  const select = (label, f, v, list, empty, wide) => `<label class="ak-f${wide ? ' ak-wide' : ''}">${label ? `<span>${esc(label)}</span>` : ''}<select data-op-f="${f}">${empty == null ? '' : `<option value="">${esc(empty)}</option>`}${list.map(([i, t, off]) => `<option value="${esc(i)}"${String(i) === String(v ?? '') ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const boxList = (o) => (o.boxes || []).map((b) => [b.id, `${b.name} · ${money(b.balance)}`]);
  const boxOf = (o, i) => (o.boxes || []).find((b) => String(b.id) === String(i || '')) || null;
  const picked = (o) => (o.who ? o.who.list.find((p) => p.id === o.who.pick) || null : null);
  const ask = (k, text) => ({ k, text });

  // the names he may mean: one is taken at once, several wait for his tap
  async function people(type, ids) {
    let list = [];
    if (type === 'customer') {
      const [cs, stops] = await Promise.all([rows(db().from('ar_customers').select('id,name,balance,credit_limit').in('id', ids)), rows(db().from('ar_customer_stops').select('customer_id').in('customer_id', ids)).catch(() => [])]);
      list = inOrder(cs, ids, 'id').map((c) => ({ id: Number(c.id), name: c.name, balance: Number(c.balance) || 0, limit: Number(c.credit_limit) || 0, stopped: stops.some((s) => Number(s.customer_id) === Number(c.id)) }));
    } else if (type === 'vendor') list = inOrder(await rows(db().from('ar_vendors').select('id,name,short,balance').in('id', ids)), ids, 'id').map((v) => ({ id: Number(v.id), name: v.name || v.short, balance: Number(v.balance) || 0 }));
    else list = inOrder(await rows(db().from('ar_cash_cats').select('id,name').in('id', ids)), ids, 'id').map((c) => ({ id: Number(c.id), name: c.name }));
    if (!list.length) throw plain(T.nothing);
    return { type, list, pick: list.length === 1 ? list[0].id : null };
  }
  const items = async (ids) => inOrder(await rows(db().from('ar_stock').select('item_id,name,arabic_name,price,packs,units,parts').in('item_id', ids)), ids, 'item_id');
  // the stock table holds only what has stock, and most of the shortages have none: such an item gets its name from the items' list, and its stock is not said (bare)
  const itemsAny = async (ids) => {
    const got = await items(ids), miss = ids.filter((i) => !got.some((r) => Number(r.item_id) === i));
    if (!miss.length) return got;
    const more = await rows(db().from('ar_store_items').select('id,name,arabic_name,price').in('id', miss));
    return inOrder([...got, ...more.map((r) => ({ item_id: r.id, name: r.name, arabic_name: r.arabic_name, price: r.price, bare: true }))], ids, 'item_id');
  };
  const haveOf = (it) => (it.bare ? T.noRow : tpl(T.have, qtyText(it.packs, it.units, it.parts)));
  // where PharmaFly has the item short: a bag, or the general shortages, whose items the bags' file gives by number only
  const shortIn = (d, id) => root.AskerSeasonLib.bagIn(d, id) || ((d.bags.gs || []).includes(String(id)) ? 'gs' : null);
  // the items of a shortages card, and where each one is short now
  async function shortLines(o) {
    const [its] = await Promise.all([itemsAny(o.spec.items), root.AskerAlerts.load(false)]), d = root.AskerAlerts.data();
    if (!its.length || !d || !d.bags) throw plain(T.nothing);
    o.lines = its.map((it) => { const b = shortIn(d, Number(it.item_id)); return { id: uuid(), it, from: b && (d.bags.all.find((x) => String(x.id) === String(b)) || { name: '#' + b }).name }; });
    const two = (b) => b.id === 'pv' || b.id === 'gs';   // the two general lists first, then the suppliers' bags (the card's third tick)
    o.lists = [...d.bags.all.filter(two), ...d.bags.all.filter((b) => !two(b))].map((b) => [String(b.id), b.name]);
  }
  const itemLines = (o, under) => '<div class="ak-items">' + o.lines.map((l, i) => `<div class="ak-item"><p>${name(itemName(l.it))} <small>${esc(haveOf(l.it))}</small>${o.lines.length > 1 ? ` <button type="button" class="ak-x" data-op-drop="${i}" aria-label="${esc(T.remove)}">✕</button>` : ''}</p>${under(l)}</div>`).join('') + '</div>';
  const boxes = () => rows(db().from('ar_cash_accounts').select('id,name,balance').order('id'));
  const qtyText = (p, u, k) => (root.AskerStockLib ? root.AskerStockLib.qtyText(p, u, k) : String(p));
  const itemName = (it) => String(it.arabic_name || '').trim() || it.name;
  function whoHtml(o) {
    if (!o.who) return '';
    const say = (p) => (o.who.type === 'customer' ? balanceText(p.balance) : o.who.type === 'vendor' ? vendorText(p.balance) : '');
    if (o.who.list.length === 1) return `<p class="ak-who">${name(o.who.list[0].name)}${say(o.who.list[0]) ? ` <small>${esc(say(o.who.list[0]))}</small>` : ''}</p>`;
    return `<p class="ak-lab">${esc(o.who.type.startsWith('vendor') ? T.whoVendor : o.who.type === 'item' ? T.whoItem : o.who.type === 'cat' ? T.whoCat : T.who)}</p><div class="ak-picks">` + o.who.list.map((p) =>
      `<button type="button" class="ak-pick${p.id === o.who.pick ? ' on' : ''}" data-op-pick="${p.id}" aria-pressed="${p.id === o.who.pick}">${name(p.name)}${say(p) ? ` <small>${esc(say(p))}</small>` : ''}</button>`).join('') + '</div>';
  }
  const change = (from, to) => kv(T.now, `<span>${esc(from)}</span>`) + kv(T.after, `<span>${esc(to)}</span>`, 'ak-after');

  // ---------- the operations. load: read what the card shows; picked: once a name is chosen; body: the boxes; info: what is worked out from them;
  // asks: what he must agree to first; check: what still stops it; run: the operation; watch: where it got to; undo: take it back ----------
  const temp = {
    async watch(o) {
      if (o.dropped) {
        // taken off the phone; it may have reached the server just before, so it is looked for there, twice, and cancelled if it is there
        try { await cancelTemp(o.id); return { text: T.undone, final: true, acts: [] }; } catch (e) {
          if (e.code === 'no_request') { o.gone = (o.gone || 0) + 1; return o.gone > 1 ? { text: T.undone, final: true, acts: [] } : { text: T.undoWait, acts: [] }; }
          if (!e.plain) return { text: T.undoWait, acts: [] };
          o.dropped = false;   // the robot has it: what it says now is below
        }
      }
      const q = !!(TS() && TS().queued(o.id)), r = q ? null : (await rows(db().from('ar_temp_sales').select('id,status,entered_ticket,robot_ask_at,robot_state,robot_state_at').eq('id', o.id).limit(1)))[0];
      if (q) root.AskerTempSale.flush();
      return tempState(r, q, Date.now());
    },
    async undo(o) {
      if (TS() && TS().drop(o.id)) { o.dropped = true; return; }
      await cancelTemp(o.id);
    },
    async robot(o) { await done(db().from('ar_temp_sales').update({ robot_ask_at: stamp(), robot_state: null, robot_state_at: null }).eq('id', o.id).eq('status', 'pending')); },
    screen: 'tempsale',
  };
  // a waiting bill is cancelled only while it waits; read back, because the robot may have just entered it
  async function cancelTemp(id) {
    const get = async () => (await rows(db().from('ar_temp_sales').select('id,status,robot_state,robot_state_at').eq('id', id).limit(1)))[0];
    const r = await get();
    if (!r) throw refuse('no_request');
    if (r.status === 'pending' && r.robot_state === 'typing' && Date.now() - new Date(r.robot_state_at).getTime() < 600000) throw plain(tpl(T.cancelLate, T.isTyping));
    let err = null;
    if (r.status === 'pending') await done(db().from('ar_temp_sales').update({ status: 'cancelled', updated_at: stamp() }).eq('id', id).eq('status', 'pending')).catch((e) => { err = e; });
    const n = await get();
    if (n && n.status === 'pending' && err) throw n.robot_state === 'typing' ? plain(tpl(T.cancelLate, T.isTyping)) : err;   // the server refuses a cancel while the robot types it
    if (n && n.status === 'entered') throw plain(tpl(T.cancelLate, T.isEntered));
  }
  const priceSaid = new WeakMap();   // the price he said for a line (only a «سعر متغيّر» item takes it)
  const bill = {
    ...temp,
    async load(o) {
      if (!TS() || !(await TS().prepare())) throw plain(T.itemsOff);
      const ids = o.spec.customers;
      if (ids.length) {
        const list = (await Promise.all(ids.map((i) => TS().customer(i)))).filter(Boolean).map((c) => ({ ...c, id: Number(c.id) }));
        if (!list.length) throw plain(T.nothing);
        o.who = { type: 'customer', list, pick: list.length === 1 ? list[0].id : null };
      }
      o.lines = (await Promise.all(o.spec.lines.map(async (s) => { const l = await TS().line(o.spec.kind, s); if (l && s.p) priceSaid.set(l, s.p); return l; }))).filter(Boolean);
      if (!o.lines.length) throw refuse('item');
      o.lost = o.spec.lines.length - o.lines.length;
      Object.assign(o.f, { paid: o.spec.paid ? String(o.spec.paid) : '', note: o.spec.note });
      // a return's date that is not in the stock is shown written in its own box, never hidden behind the list
      o.lines.forEach((l, i) => { const out = l.ask === 'list' && l.x && !l.dates.some((d) => d.x === l.x); o.f['x' + i] = out ? 'new' : l.x || ''; if (out) o.f['n' + i] = expShow(l.x); });
    },
    body(o) {
      const ret = o.spec.kind === 'return';
      return (o.who ? whoHtml(o) : `<p class="ak-who"><b>${esc(ret ? T.cashReturn : T.cash)}</b></p>`) + (o.lost ? `<p class="ak-bad">${esc(ERR.item)}</p>` : '') +
        '<div class="ak-items">' + o.lines.map((l, i) => {
          const v = TS().view(l), box = (f, label, val) => `<label class="ak-q"><input type="text" inputmode="numeric" dir="ltr" data-op-f="${f}${i}" value="${esc(val)}" maxlength="4" autocomplete="off"><span>${esc(label)}</span></label>`;
          const write = (f, val) => `<label class="ak-f"><input type="text" inputmode="numeric" dir="ltr" data-op-f="${f}${i}" value="${esc(val || '')}" placeholder="${esc(T.expHint)}" maxlength="7" autocomplete="off"></label>`;
          const date = v.ask === 'list' ? select('', 'x' + i, o.f['x' + i], [...v.dates.map((d) => [d.x, `${expShow(d.x)} · ${qtyText(d.k, d.u, v.k)}${d.gone ? ' · ' + T.gone : ''}`, d.gone && !ret]), ...(ret ? [['new', T.newExp]] : [])], T.chooseExp) + (ret && o.f['x' + i] === 'new' ? write('n', o.f['n' + i]) : '')
            : v.ask === 'type' ? write('x', expShow(v.x) || o.f['x' + i]) : '';
          return `<div class="ak-item"><p>${name(v.ar || v.name)}${o.lines.length > 1 ? ` <button type="button" class="ak-x" data-op-drop="${i}" aria-label="${esc(T.remove)}">✕</button>` : ''}</p><div class="ak-row">${box('q', T.packs, v.q)}${v.k > 1 ? box('w', T.units, v.w) : ''}` +
            (v.vp ? `<label class="ak-q ak-p"><input type="text" inputmode="decimal" dir="ltr" data-op-f="p${i}" value="${esc(v.p || '')}" maxlength="9" autocomplete="off"><span>${esc(T.price)}</span></label>` : '') + `${date}<b class="ak-lt" data-op-lt="${i}">${pounds(v.total)}</b></div><small class="ak-warn" data-op-lw="${i}">${esc(bill.warn(v, ret))}</small></div>`;
        }).join('') + '</div>' + (o.who && !ret ? field(T.paidNow, 'paid', o.f.paid) : '') + field(T.noteF, 'note', o.f.note, { mode: 'text', rtl: true, max: 200 });
    },
    warn: (v, ret) => (!ret && v.q * v.k + v.w > v.have + 1e-9 ? tpl(T.overStock, qtyText(Math.trunc(v.have / v.k), v.have % v.k, v.k)) : ret && v.ask === 'list' && v.x && !v.dates.some((d) => d.x === v.x) ? T.notInStock : ''),
    set(o, f, val) {
      const m = /^([qwpxn])(\d+)$/.exec(f), l = m && o.lines[+m[2]];
      if (!l) return false;
      if (m[1] === 'x' || m[1] === 'n') {
        const v = m[1] === 'x' && val === 'new' ? o.f['n' + m[2]] : val;   // «صلاحية تانية» = the date written in its box
        o.xbad = v ? TS().date(o.spec.kind, l, v) : (l.x = null, l.bs = null, '');
      } else if (m[1] === 'p') { const p = amountOf(val); if (p) TS().price(l, p); }
      else { const [q, w] = bill.seen(o, +m[2]); if (q >= 0 && w >= 0) { TS().qty(l, 'w', w); TS().qty(l, 'q', q); TS().qty(l, 'w', w); } }
      return true;
    },
    redraw: (f, o) => { const m = /^x(\d+)$/.exec(f); return !!m && o.spec.kind === 'return' && o.lines[+m[1]].ask === 'list'; },
    // what the boxes of a line show now (an emptied box = 0, not a whole number = NaN)
    seen(o, i) { const l = o.lines[i], g = (f, v) => (o.f[f + i] === undefined ? v : countOf(o.f[f + i])); return [g('q', l.q), g('w', l.w)]; },
    now(o) { return TS().bill(o.spec.kind, o.lines, picked(o), o.who && o.spec.kind === 'sale' ? amountOf(o.f.paid) || 0 : 0, 0); },
    info(o) { const b = bill.now(o), c = picked(o); return kv(T.total, pounds(b.total), 'ak-after') + (c ? change(balanceText(c.balance), balanceText(b.after)) : ''); },
    asks(o) { const b = bill.now(o); return [o.lines.some((l) => l.xmiss) && ask('nodate', T.expMiss), b.stopped && ask('stopped', T.isStopped), b.over && ask('over', tpl(T.overLimit, money(b.over.after - b.over.lim)))].filter(Boolean); },
    check(o) {
      if (o.who && !picked(o)) return T.needWho;
      if (o.f.paid && amountOf(o.f.paid) == null) return T.needAmount;
      for (let i = 0; i < o.lines.length; i++) {
        const l = o.lines[i], [q, w] = bill.seen(o, i);
        if (q !== l.q || w !== l.w) return T.needQty;
        if (l.k > 1 && w >= l.k) return tpl(T.partsMax, l.k);
        if (o.f['p' + i] !== undefined && amountOf(o.f['p' + i]) !== l.p) return T.needPrice;
      }
      if (o.xbad === 'gone') return T.expGone;
      return { empty: T.needLines, units: T.needUnits, date: T.needExp, price: T.needPrice }[TS().problem(o.lines)] || '';
    },
    async run(o) {
      const r = await TS().save({ id: o.id, kind: o.spec.kind, lines: o.lines, customer: picked(o), paid: o.who && o.spec.kind === 'sale' ? amountOf(o.f.paid) || 0 : 0, note: o.f.note, adj: 0, yes: { over: !!o.ok.over, stopped: !!o.ok.stopped } });
      if (!r.ok) throw refuse(r.why);
    },
  };
  // the differences these cards wrote are marked, and a cancelled one is closed: it is not a count of his that waits in the count screen
  const FROM_ASK = 'من «اسأل السيستم»';
  const dropEntries = (ids) => done(db().from('ar_count_entries').update({ status: 'cancelled', updated_at: stamp() }).in('id', ids).eq('status', 'pending').eq('note', FROM_ASK));
  // the laptop's requests share their states
  const lapUndo = (fn) => async (o) => { const r = await rpc(fn, { p_id: o.ref2, p_action: 'cancel' }); if (!r.ok) throw refuse(r.error); };
  // the operations his robot takes from ar_item_ops: one row per item, made by the server with the line's own id, so the same card twice is one operation
  const itemOp = {
    async send(o, list) {
      o.ids = o.ids || [];
      for (const x of list) {
        const r = await rpc('ar_item_op_request', { p_client: x.id, p_kind: x.kind, p_item: Number(x.item), p_name: String(x.name || '').slice(0, 200), p_qty: x.qty || 1, p_args: x.args || {} });
        if (!r.ok) throw refuse(r.error);
        if (!o.ids.includes(r.id)) o.ids.push(r.id);
        o.part = true;
      }
    },
    read: (o, cols) => rows(db().from('ar_item_ops').select(cols || 'id,status,why').in('id', o.ids)),
    watch: async (o) => opState(await itemOp.read(o)),
    async act(o, action, st) { for (const r of (await itemOp.read(o)).filter((x) => st.includes(x.status))) { const a = await rpc('ar_item_op_act', { p_id: r.id, p_action: action }); if (!a.ok) throw refuse(a.error); } },
    undo: (o) => itemOp.act(o, 'cancel', ['pending', 'failed']),
    again: (o) => itemOp.act(o, 'retry', ['failed']),
    // another choice is another order: with the id of the one whose answer was lost, the server would say «it is in» of the old one
    set(o) { if (o.unsure) o.stale = [...(o.stale || []), o.id, o.id2].filter(Boolean); Object.assign(o, { id: uuid(), id2: uuid(), ids: [], unsure: false }); },
    // the one before it, whose answer was lost, was for somebody else: if it arrived it is taken back first (the same one's is put aside by the server)
    async first(o, id) {
      if (!o.stale || !o.stale.length) return;
      const l = (await rows(db().from('ar_item_ops').select('id,item_id,status').in('client_id', o.stale))).filter((r) => Number(r.item_id) !== id);
      for (const r of l.filter((x) => ['pending', 'failed'].includes(x.status))) { const a = await rpc('ar_item_op_act', { p_id: r.id, p_action: 'cancel' }); if (!a.ok) throw refuse(a.error); }
      o.stale = [];
      if (l.some((x) => ['running', 'done'].includes(x.status))) throw plain(T.firstIn);
    },
  };
  const limitText = (v) => (Number(v) > 0 ? `${money(v)} ج` : T.noLimit);
  // what he paid in the last day: waiting on this phone, waiting on the server, and PharmaFly's own
  async function paidLately(id) {
    const since = new Date(Date.now() - 864e5), p = (n) => String(n).padStart(2, '0'), local = `${since.getFullYear()}-${p(since.getMonth() + 1)}-${p(since.getDate())}T${p(since.getHours())}:${p(since.getMinutes())}:00`;
    const [a, b] = await Promise.all([rows(db().from('ar_temp_sales').select('paid,status').eq('customer_id', id).eq('kind', 'payment').gte('sold_at', since.toISOString())),
      rows(db().from('ar_customer_moves').select('paid,total,kind').eq('customer_id', id).eq('kind', 'payment').gte('at', local))]);
    return [...(TS() ? TS().payments(id) : []), ...a.filter((r) => r.status !== 'cancelled').map((r) => Math.abs(Number(r.paid) || 0)), ...b.map((r) => Math.abs(Number(r.paid) || Number(r.total) || 0))];
  }
  const PAY_OPEN = () => rows(db().from('ar_pay_orders').select('id,kind,vendor_id,cat_id,amount,status').in('status', ['waiting', 'approved', 'mismatch']));
  const OPS = {
    payment: {
      ...temp,
      async load(o) { o.who = await people('customer', o.spec.customers); Object.assign(o.f, { amount: o.spec.amount || '', note: o.spec.note, box: o.spec.box || 'cash' }); },
      async picked(o, c) { try { o.recent = await paidLately(c.id); o.blind = false; } catch (e) { o.blind = true; } },
      body: (o) => whoHtml(o) + field(T.amount, 'amount', o.f.amount) + (PB() ? `<div class="ak-f ak-wide"><span>${esc(PB().T.where)}</span>${PB().chips(o.f.box, 'data-op-box', o.st === 'busy')}</div>` : '') + field(T.noteF, 'note', o.f.note, { mode: 'text', rtl: true, max: 200 }),
      info(o) { const c = picked(o), a = amountOf(o.f.amount), b = PB() && PB().boxOf(o.f.box); return c && a ? change(balanceText(c.balance), balanceText(c.balance - a)) + (b && b.id ? `<p class="ak-hint">${esc(b.then)}</p>` : '') : ''; },
      asks(o) { const a = amountOf(o.f.amount); return [o.blind && ask('blind', T.blind), a && (o.recent || []).some((x) => Math.abs(x - a) < 0.01) && ask('again', tpl(T.dupPay, money(a)))].filter(Boolean); },
      check: (o) => (!picked(o) ? T.needWho : !amountOf(o.f.amount) ? T.needAmount : ''),
      async run(o) {
        // the last day looked at again: another card, or another phone, may have recorded it since this one was drawn
        const c = picked(o);
        await OPS.payment.picked(o, c);
        if (OPS.payment.asks(o).some((a) => !o.ok[a.k])) return false;
        // his «نفّذ» is the robot's go-ahead too (owner 2026-12-30: «ادفعلى دفعه كذا من حساب فلان لصالح خزنه انستاباى و السيستم ينفذ»)
        const rec = await root.AskerTempSale.queuePayment({ customer: { id: c.id, name: c.name }, amount: amountOf(o.f.amount), note: o.f.note, id: o.id, box: o.f.box, ask: true });
        if (!rec) throw refuse('amount');
        return true;
      },
      // after PharmaFly has it, its transfer to the box is followed too
      async watch(o) {
        const r = await temp.watch(o), b = PB() && PB().boxOf(o.f.box);
        if (r.text === T.asked) return { ...r, acts: ['undo'] };   // his «نفّذ» sent it to the robot at once: a wrong amount can still be taken back
        if (r.text !== T.entered || !b || !b.id) return r;
        const x = (await rows(db().from('ar_transfers').select('id,status,typed,why').eq('sale_id', o.id).limit(1)))[0];
        o.xfer = x ? x.id : null;
        return boxState(x, b);
      },
      resume: (o) => PB().press('resume', o.id, o.xfer),
      stay: (o) => PB().press('leave', o.id, o.xfer),
    },
    sale: bill,
    return: bill,
    transfer: {
      async load(o) { o.boxes = await boxes(); Object.assign(o.f, { from: boxOf(o, o.spec.from) ? o.spec.from : '', to: boxOf(o, o.spec.to) ? o.spec.to : '', amount: o.spec.amount || '' }); },
      body: (o) => select(T.from, 'from', o.f.from, boxList(o), T.chooseBox) + select(T.to, 'to', o.f.to, boxList(o), T.chooseBox) + field(T.amount, 'amount', o.f.amount, { mode: 'numeric' }),
      info(o) {
        const f = boxOf(o, o.f.from), t = boxOf(o, o.f.to), a = amountOf(o.f.amount);
        return f && t && a && f !== t ? `<p class="ak-kv">${name(f.name)} <b>${pounds(Number(f.balance) - a)}</b></p><p class="ak-kv">${name(t.name)} <b>${pounds(Number(t.balance) + a)}</b></p>` : '';
      },
      asks: (o) => [[o.f.from, o.f.to].some((i) => Number(i) === DRAWER) && ask('drawer', T.drawer), o.again && ask('again', T.dupMove)].filter(Boolean),
      check(o) {
        const f = boxOf(o, o.f.from), t = boxOf(o, o.f.to), a = amountOf(o.f.amount);
        return !f || !t ? T.needBox : f === t ? T.sameBox : !whole(a) ? T.needWhole : Number(f.balance) < a ? T.lowBox : '';
      },
      async run(o) {
        await mark(o, 'ar_transfers');
        const r = await rpc('ar_transfer_request', { p_amount: amountOf(o.f.amount), p_from: Number(o.f.from), p_to: Number(o.f.to), p_again: !!o.ok.again });
        if (!r.ok && r.error === 'same_recent') { o.again = true; return false; }
        if (!r.ok) throw refuse(r.error);
        o.ref2 = r.id;
      },
      async find(o) { const r = (await since(o, 'ar_transfers', 'id,amount,from_id,to_id')).find((x) => Number(x.amount) === amountOf(o.f.amount) && Number(x.from_id) === Number(o.f.from) && Number(x.to_id) === Number(o.f.to)); if (r) o.ref2 = r.id; return !!r; },
      watch: async (o) => lapState(await rows(db().from('ar_transfers').select('id,status,typed,why').eq('id', o.ref2))),
      undo: lapUndo('ar_transfer_act'), screen: 'cash',
    },
    drawdown: {
      async load(o) { o.boxes = (await boxes()).filter((b) => Number(b.id) !== DRAWER); Object.assign(o.f, { box: boxOf(o, o.spec.box) ? o.spec.box : '', amount: o.spec.amount || '' }); },
      body: (o) => field(T.amount, 'amount', o.f.amount, { mode: 'numeric' }) + select(T.to, 'box', o.f.box, boxList(o), T.chooseBox),
      info: () => '',
      asks: (o) => (o.again ? [ask('again', T.dupMove)] : []),
      check: (o) => (!whole(amountOf(o.f.amount)) ? T.needWhole : !boxOf(o, o.f.box) ? T.needBox : ''),
      async run(o) {
        await mark(o, 'ar_drawdowns');
        const r = await rpc('ar_drawdown_request', { p_amount: amountOf(o.f.amount), p_account: Number(o.f.box), p_again: !!o.ok.again });
        if (!r.ok && r.error === 'same_today') { o.again = true; return false; }
        if (!r.ok) throw refuse(r.error);
        o.ref2 = r.id;
      },
      async find(o) { const r = (await since(o, 'ar_drawdowns', 'id,amount,account_id')).find((x) => Number(x.amount) === amountOf(o.f.amount) && Number(x.account_id) === Number(o.f.box)); if (r) o.ref2 = r.id; return !!r; },
      watch: async (o) => lapState(await rows(db().from('ar_drawdowns').select('id,status,steps,why').eq('id', o.ref2))),
      undo: lapUndo('ar_drawdown_act'), screen: 'vendors',   // its card, with «كمّل» and «الغيه», is in the Pharma Mall statement
    },
    pay: {
      async load(o) {
        const s = o.spec;
        [o.boxes, o.who] = await Promise.all([boxes(), s.to === 'owner' ? null : people(s.to === 'vendor' ? 'vendor' : 'cat', s.party)]);
        Object.assign(o.f, { box: boxOf(o, s.box) ? s.box : '', amount: s.amount || '', note: s.note });
        o.orders = await PAY_OPEN();
      },
      body: (o) => (o.who ? whoHtml(o) : `<p class="ak-who"><b>${esc(T.owner)}</b></p>`) + field(T.amount, 'amount', o.f.amount) + select(T.box, 'box', o.f.box, boxList(o), T.chooseBox) + field(T.noteF, 'note', o.f.note, { mode: 'text', rtl: true, max: 200 }),
      info(o) {
        const p = picked(o), b = boxOf(o, o.f.box), a = amountOf(o.f.amount);
        return a ? (p && o.who.type === 'vendor' ? change(vendorText(p.balance), vendorText(p.balance - a)) : '') + (b ? `<p class="ak-kv">${name(b.name)} <b>${pounds(Number(b.balance) - a)}</b></p>` + (Number(b.balance) < a ? `<p class="ak-warn">${esc(T.lowBox)}</p>` : '') : '') : '';
      },
      asks(o) {
        const p = picked(o), a = amountOf(o.f.amount), to = o.spec.to;
        return a && (to === 'owner' || p) && (o.orders || []).some((x) => x.kind === to && Math.abs(Number(x.amount) - a) < 0.01 && (to === 'owner' || Number(to === 'vendor' ? x.vendor_id : x.cat_id) === p.id)) ? [ask('again', tpl(T.dupOrder, money(a)))] : a && o.same && o.same.a === a && o.same.p === (p ? p.id : 0) ? [ask('again', tpl(to === 'vendor' ? T.dupToday : to === 'expense' ? T.dupExp : T.dupOwn, o.same.at))] : [];
      },
      check: (o) => (o.who && !picked(o) ? T.needWho : !amountOf(o.f.amount) ? T.needAmount : !boxOf(o, o.f.box) ? T.needBox : ''),
      async find(o) {
        const to = o.spec.to, p = picked(o), r = (await since(o, 'ar_pay_orders', 'id,kind,vendor_id,cat_id,account_id,amount')).find((x) => x.kind === to && Number(x.account_id) === Number(o.f.box) && Math.abs(Number(x.amount) - amountOf(o.f.amount)) < 0.01 && (to === 'owner' || Number(to === 'vendor' ? x.vendor_id : x.cat_id) === p.id));
        if (r) o.ref2 = r.id;
        return !!r;
      },
      // all three go to the robot and are followed (an expense and the owner's since 2026-12-30, migration 202612302200)
      watch: async (o) => payState((await rows(db().from('ar_pay_orders').select(root.AskerVendorPayLib.COLS).eq('id', o.ref2)))[0], Date.now(), root.AskerVendorPayLib),
      async run(o) {
        // the open orders looked at again: the server makes a new one on every press, so another card's must be seen here
        o.orders = await first(PAY_OPEN());
        if (OPS.pay.asks(o).some((a) => !o.ok[a.k])) return false;
        await mark(o, 'ar_pay_orders');
        const r = await rpc('ar_pay_order_save', { p_id: null, p_kind: o.spec.to, p_account: Number(o.f.box), p_party: o.who ? picked(o).id : null, p_amount: amountOf(o.f.amount), p_memo: String(o.f.note || '').trim() || null, p_approve: true, p_robot: true, p_again: !!o.ok.again });
        if (r.error === 'same_today') { o.same = { a: amountOf(o.f.amount), p: o.who ? picked(o).id : 0, at: root.AskerVendorPayLib.pfClock(r.at) }; return false; }   // he is asked, then presses again
        if (!r.ok) throw refuse(r.error);
        o.ref2 = r.id;
        return true;
      },
      async undo(o) { const r = await rpc('ar_pay_order_act', { p_id: o.ref2, p_action: 'cancel' }); if (!r.ok) throw refuse(r.error); },
      screen: 'pay',
    },
    stock: {
      async load(o) {
        const its = await itemsAny(o.spec.lines.map((l) => l.i));
        let file = null;
        try { const { data } = await db().storage.from('asker-private').download('count/stock.json'); file = data ? JSON.parse(await data.text()) : null; } catch (e) { file = null; }
        const by = new Map(((file && file.items) || []).map((it) => [Number(it.i), it])), zero = new Map(((file && file.z) || []).map((it) => [Number(it.i), it]));
        o.lines = [];
        for (const l of o.spec.lines) {
          const s = its.find((r) => Number(r.item_id) === l.i), z = zero.get(l.i);
          const none = !by.get(l.i) && s && (s.bare ? z : !Number(s.packs) && !Number(s.units));   // nothing in stock: it is not in the count's file
          const it = by.get(l.i) || (none ? { i: l.i, n: s.name, p: Number(s.bare ? z.p : s.parts) || 1, b: [], s: null } : null);
          if (!it) continue;   // its own screen is the place
          const t = TS() ? await TS().item(l.i).catch(() => null) : null;
          const k = it.p > 1 ? it.p : 1, C = root.AskerCountLib, b = (it.b || []).map((x) => ({ x: x.x || null, n: C.toUnits(x.k, x.u, k) })), cur = b.reduce((t, x) => t + x.n, 0);
          const step = l.u === 'unit' ? 1 : k, right = l.to != null ? l.to * step : l.d != null ? cur + l.d * step : cur, key = l.x && b.some((x) => x.x === l.x) ? l.x : b.length === 1 ? b[0].x || '-' : '', i = o.lines.length;
          o.lines.push({ id: uuid(), it, k, b, cur, dated: !!(t && t.hasExp), name: s ? itemName(s) : it.n });
          Object.assign(o.f, { ['q' + i]: String(Math.trunc(Math.max(0, right) / k)), ['w' + i]: String(Math.max(0, right) % k), ['x' + i]: key, ['n' + i]: '' });
        }
        if (!o.lines.length) throw plain(its.length ? T.onCount : ERR.item);
        o.lost = o.spec.lines.length - o.lines.length;
        o.at = file ? new Date(file.data_at).getTime() || 0 : 0;   // the pharmacy's wall time, as the phone's
        await OPS.stock.holds(o);
      },
      // the stock shown is the file's: an item whose correction is still with the robot, or was typed after the file, is not corrected twice. A difference from the
      // count screen that was never sent is replaced (the same entry), as the count screen itself does
      async holds(o) {
        const ids = o.lines.map((l) => Number(l.it.i));
        const [ap, en] = await Promise.all([rows(db().from('ar_count_apply').select('entry_id,item_id,status,done_at').in('item_id', ids).in('status', ['requested', 'running', 'stopped', 'done'])),
          rows(db().from('ar_count_entries').select('id,item_id,counted_at').in('item_id', ids).eq('status', 'pending').eq('result', 'diff'))]);
        for (const l of o.lines) {
          const of = (r) => Number(r.item_id) === Number(l.it.i), had = en.filter(of).sort((a, b) => (String(a.counted_at) < String(b.counted_at) ? 1 : -1))[0];
          l.hold = ap.some((r) => of(r) && r.status !== 'done') ? T.stockOpen : ap.some((r) => of(r) && r.status === 'done' && new Date(r.done_at).getTime() > o.at) ? T.stockOld : '';
          l.had = !!had && !(o.ids || []).includes(had.id);
          if (had) l.id = had.id;
        }
      },
      diff(o, i) { const l = o.lines[i], g = (f) => countOf(o.f[f + i]); return l.hold ? 0 : g('q') * l.k + (l.k > 1 ? g('w') : 0) - l.cur; },
      // which expiry the difference is on: null = not chosen yet, {x} otherwise (x null = the item has none)
      batch(o, i) {
        const l = o.lines[i], v = o.f['x' + i];
        if (l.b.length && v !== 'new') return v ? { x: v === '-' ? null : v } : null;
        const raw = String(o.f['n' + i] || '').trim();
        if (!raw) return l.b.length || l.dated ? null : { x: null };
        const x = root.AskerTempSaleLib.parseExp(raw);
        return x ? { x } : null;
      },
      body: (o) => (o.lost ? `<p class="ak-bad">${esc(T.onCount)}</p>` : '') + '<div class="ak-items">' + o.lines.map((l, i) => {
        const q = (f, label) => `<label class="ak-q"><input type="text" inputmode="numeric" dir="ltr" data-op-f="${f}${i}" value="${esc(o.f[f + i])}" maxlength="5" autocomplete="off"><span>${esc(label)}</span></label>`;
        const say = (n) => qtyText(Math.trunc(n / l.k), n % l.k, l.k);
        const top = `<div class="ak-item"><p>${name(l.name)} <small>${esc(tpl(T.have, say(l.cur)))}</small></p>`;
        if (l.hold) return top + `<small class="ak-warn">${esc(l.hold)}</small></div>`;
        return top + `<div class="ak-row"><span class="ak-lab">${esc(T.rightStock)}</span>${q('q', T.packs)}${l.k > 1 ? q('w', T.units) : ''}</div>` +
          (l.b.length ? select('', 'x' + i, o.f['x' + i], [...l.b.map((b) => [b.x || '-', `${b.x ? expShow(b.x) : T.noExp} · ${say(b.n)}`]), ['new', T.newExp]], T.chooseBatch, true) : '') +
          (!l.b.length || o.f['x' + i] === 'new' ? field(T.expiry, 'n' + i, o.f['n' + i], { mode: 'numeric', max: 7, ph: T.expHint }) : '') + (l.had ? `<small class="ak-warn">${esc(T.stockHad)}</small>` : '') + '</div>';
      }).join('') + `</div><p class="ak-hint">${esc(T.invoiceStock)}</p>`,
      info: (o) => o.lines.map((l, i) => { const d = OPS.stock.diff(o, i), b = OPS.stock.batch(o, i); return d ? `<p class="ak-kv">${name(l.name)} <b>${esc(root.AskerCountLib.diffLine({ d, x: b ? b.x : null }, l.k))}</b></p>` : ''; }).join(''),
      redraw: (f) => /^x\d+$/.test(f),
      check(o) {
        let any = false;
        for (let i = 0; i < o.lines.length; i++) {
          const d = OPS.stock.diff(o, i), b = OPS.stock.batch(o, i), l = o.lines[i];
          if (Number.isNaN(d)) return T.needQty;
          if (!d) continue;
          any = true;
          if (!b) return T.needExp;
          const have = l.b.find((x) => (x.x || null) === b.x);
          if (d < 0 && (have ? have.n : 0) + d < 0) return T.lowBatch;
        }
        return any ? '' : o.lines.every((l) => l.hold) ? o.lines[0].hold : T.sameStock;
      },
      async run(o) {
        const held = o.lines.map((l) => l.hold + l.had).join();
        await first(OPS.stock.holds(o));
        if (o.lines.map((l) => l.hold + l.had).join() !== held) return false;   // changed since the card was drawn: he sees it, then presses again
        const at = stamp(), recs = [];
        o.lines.forEach((l, i) => {
          const d = OPS.stock.diff(o, i);
          if (!d) return;
          const x = OPS.stock.batch(o, i).x, known = l.b.some((b) => (b.x || null) === x);
          recs.push(root.AskerCountLib.entry({ id: l.id, at, item: l.it, edits: known ? { [x || '-']: d } : {}, extra: known ? [] : [{ x, d }], sectionTo: null, note: FROM_ASK }));
        });
        o.ids = recs.map((r) => r.id);
        try {
          for (const r of recs) await done(db().from('ar_count_entries').upsert(r, { onConflict: 'id' }));
          const r = await rpc('ar_count_apply_request', { p_ids: o.ids });
          if (!r.ok) throw refuse(r.error);
        } catch (e) { if (!e.lost) await dropEntries(o.ids).catch(() => {}); throw e; }
        return true;
      },
      find: async (o) => (await rows(db().from('ar_count_apply').select('entry_id').in('entry_id', o.ids).neq('status', 'cancelled'))).length > 0,
      watch: async (o) => lapState(await rows(db().from('ar_count_apply').select('entry_id,status,why').in('entry_id', o.ids))),
      async undo(o) { for (const id of o.ids) { const r = await rpc('ar_count_apply_cancel', { p_id: id }); if (!r.ok) throw refuse(r.error); } await dropEntries(o.ids); },
      // «سيبها» after a try that did not finish: its differences do not stay behind for a later «ظبط الفروقات»
      leave: async (o) => { if (o.ids) await dropEntries(o.ids); },
      screen: 'count',
    },
    po: {
      async load(o) {
        const ids = o.spec.lines.map((l) => l.i);
        const [its, open] = await Promise.all([itemsAny(ids), rows(db().from('ar_po_items').select('id,item_id,qty').eq('status', 'open').in('item_id', ids)), Promise.resolve(root.AskerAlerts && root.AskerAlerts.load(false)).catch(() => null)]);
        if (!its.length) throw refuse('item');
        o.lines = its.map((it) => ({ it, open: open.find((p) => Number(p.item_id) === Number(it.item_id)) || null }));
        o.lost = ids.length - its.length;
        o.lines.forEach((l, i) => { o.f['q' + i] = String(o.spec.lines.find((x) => x.i === Number(l.it.item_id)).q); });
      },
      body: (o) => (o.lost ? `<p class="ak-bad">${esc(ERR.item)}</p>` : '') + '<div class="ak-items">' + o.lines.map((l, i) => `<div class="ak-item"><p>${name(itemName(l.it))} <small>${esc(haveOf(l.it))}</small>${o.lines.length > 1 ? ` <button type="button" class="ak-x" data-op-drop="${i}" aria-label="${esc(T.remove)}">✕</button>` : ''}</p>` +
        `<div class="ak-row"><label class="ak-q"><input type="text" inputmode="decimal" dir="ltr" data-op-f="q${i}" value="${esc(o.f['q' + i])}" maxlength="6" autocomplete="off"><span>${esc(T.packs)}</span></label></div>${l.open ? `<small class="ak-warn">${esc(tpl(T.inPo, money(l.open.qty)))}</small>` : ''}</div>`).join('') + '</div>',
      info: () => '',
      check: (o) => (!o.lines.length ? T.needLines : o.lines.some((l, i) => !(amountOf(o.f['q' + i]) > 0) || amountOf(o.f['q' + i]) > 9999) ? T.needQty : ''),
      async run(o) {
        const S = root.AskerSeasonLib, d = root.AskerAlerts && root.AskerAlerts.data && root.AskerAlerts.data();
        // true = an open line really took the new number (an invoice may have closed it since the card was drawn)
        const put = async (id, q) => (await rows(db().from('ar_po_items').update({ qty: q, updated_at: stamp() }).eq('item_id', id).eq('status', 'open').select('id'))).length > 0;
        o.part = false;
        for (let i = 0; i < o.lines.length; i++) {
          const { it } = o.lines[i], id = Number(it.item_id), q = amountOf(o.f['q' + i]);
          if (await put(id, q)) { o.part = true; continue; }
          let short = null;
          for (const b of (d && d.bags && d.bags.list) || []) short = short || (b.items || []).find((x) => Number(x.id) === id) || null;
          const n = (v) => Number(v) || 0;
          const r = await db().from('ar_po_items').insert({ item_id: id, item_name: String(it.name).slice(0, 200), bag: (S && S.bagIn(d, id)) || null, qty: q, status: 'open', item: { have: n(it.packs), sold30: n(short && short.sold30), min: n(short && short.min), need: q, last_buy: (short && short.last_buy) || null } }).select('id');
          // the laptop's order put it in meanwhile: that line takes the number
          if (r.error && (r.error.code === '23505' || /one_open|duplicate/i.test(errOf(r.error)))) { if (!(await put(id, q))) throw plain(T.changed); } else if (r.error) throw failed(r.error);
          o.part = true;
        }
        o.res = { text: T.poDone, cls: 'ok', final: true, acts: ['screen'] };
      },
      screen: 'drafts',
    },
    credit: {
      load: async (o) => { o.who = await people('customer', o.spec.customers); },
      body: whoHtml, info: () => '',
      check(o) { const c = picked(o); return !c ? T.needWho : c.stopped && !o.spec.on ? T.alreadyStopped : !c.stopped && o.spec.on ? T.notStopped : ''; },
      async run(o) {
        const t = db().from('ar_customer_stops'), id = picked(o).id;
        await done(o.spec.on ? t.delete().eq('customer_id', id) : t.upsert({ customer_id: id }, { onConflict: 'customer_id' }));
        o.res = { text: o.spec.on ? T.startDone : T.stopDone, cls: 'ok', final: true, acts: [] };
      },
    },
    limit: {
      async load(o) { o.who = await people('customer', o.spec.customers); o.f.amount = o.spec.amount ?? ''; },
      ...itemOp,   // his robot changes it on the customer's own card in PharmaFly (2027-01-01, «أيوه، ابدأ»; Hub\purchase_entry\CUST_LIMIT.ps1)
      async picked(o, c) { let s; try { s = await root.AskerOpsLib.readLimit(db(), c.id); } catch (e) { throw failed(e); } o.req = s.open; c.limit = s.now; },
      body: (o) => whoHtml(o) + field(T.newLimit, 'amount', o.f.amount) + `<p class="ak-hint">${esc(T.limitTake)}</p>`,
      info(o) { const c = picked(o); return c ? kv(T.limitNow, c.limit ? pounds(c.limit) : `<span>${esc(T.noLimit)}</span>`) + (o.req ? `<p class="ak-hint">${esc(o.req.status === 'running' ? T.limitRuns : tpl(T.pendingLimit, limitText(o.req.args.to)))}</p>` : '') : ''; },
      check(o) { const c = picked(o), a = amountOf(o.f.amount); return !c ? T.needWho : a == null ? T.needAmount : a === c.limit ? T.sameLimit : ''; },
      // read again on his press: the robot may have ended the one it was typing, or the limit is not the one he saw. The server looks at both too, and puts it in place of the one that waits
      async run(o) {
        const c = picked(o), saw = c.limit;
        await OPS.limit.picked(o, c);
        if (o.req && o.req.status === 'running') throw refuse('limit_running');
        if (c.limit !== saw) throw refuse('limit_changed');
        await itemOp.first(o, c.id);
        await itemOp.send(o, [{ id: o.id, kind: 'climit', item: c.id, name: c.name, args: { from: c.limit, to: amountOf(o.f.amount) } }]);
      },
    },
    // a card of PharmaFly's: what it says now is read from the server, and only what differs is shown and sent (the same order as «✏️ تعديل الكارت»)
    card: {
      async load(o) {
        const s = o.spec, got = inOrder(await rows(db().from('ar_card_fields').select('id,f').eq('who', s.who).in('id', s.ids)), s.ids, 'id').filter((r) => !r.f.off);
        if (!got.length) throw plain(CE().ERR.card);
        o.who = { type: s.who === 'vendor' ? 'vendorcard' : s.who === 'item' ? 'item' : 'cust', list: got.map((r) => ({ id: Number(r.id), name: r.f.name })), pick: got.length === 1 ? Number(got[0].id) : null };
        o.f.way = s.way;
      },
      ...itemOp,
      async picked(o, c) {
        const E = CE(), s = o.spec, r = await rpc('ar_card_get', { p_who: s.who, p_id: c.id });
        if (!r.ok) throw plain(E.errText(s.who, r));
        const now = E.withWaits(r), lines = (v) => String(v || '').split('\n').filter(Boolean), key = (f, x) => (['gen', 'comp'].includes(f) ? x.split(' ')[0] : x);
        if ('limit' in s.set) { const l = await root.AskerOpsLib.readLimit(db(), c.id); now.limit = l.now ? String(l.now) : ''; }
        let want = { ...s.set };
        for (const f of new Set([...Object.keys(s.add), ...Object.keys(s.del)])) {
          // a line that is added takes the place of the one of the same name; one that is taken off goes whatever its numbers
          const add = lines(E.norm(s.who, f, s.add[f] || '') ?? s.add[f]), del = lines(s.del[f]).map((x) => key(f, E.norm(s.who, f, x) || x)), off = new Set([...del, ...add.map((x) => key(f, x))]);
          want[f] = [...lines(want[f] ?? now[f]).filter((x) => !off.has(key(f, x))), ...add].join('\n');
        }
        if (s.who === 'item') want = E.costWay(now, want);
        const d = E.diff(s.who, now, want), pair = Object.entries(d.set);
        o.card = { ...d, pair, names: await E.names([0, 1].map((i) => Object.fromEntries(pair.map(([f, p]) => [f, p[i]])))), waits: (r.ops || []).some((x) => x.status === 'pending'), stock: '' };
        if (s.who === 'item' && r.stock && d.set.price) { const it = (await items([c.id]))[0]; o.card.stock = it ? qtyText(it.packs, it.units, it.parts) : ''; o.card.ask = true; }
      },
      rows: (o) => (o.card ? o.card.pair.map(([f, [a, b]]) => CE().chHtml(o.spec.who, f, a, b, o.card.names)).join('') : ''),
      body: (o) => whoHtml(o),
      redraw: (f) => f === 'way',
      info(o) {
        const c = o.card, W = CE().WAY;
        if (!picked(o) || !c) return '';
        return OPS.card.rows(o) + (c.ask ? select(tpl(T.priceAsk, c.stock), 'way', o.f.way, [['card', W.card], ['copy', W.copy]], T.chooseWay, true) : '') + (c.waits ? `<p class="ak-hint">${esc(T.cardWaits)}</p>` : '') + `<p class="ak-hint">${esc(T.restStays)}</p>`;
      },
      check(o) {
        const E = CE(), c = o.card, s = o.spec, p = picked(o);
        return !p || !c ? T.needWho : c.bad.length ? tpl(E.ERR.value, E.label(s.who, c.bad[0])) : !c.pair.length ? (c.waits ? T.cardThere : E.ERR.same) : c.ask && !o.f.way ? E.ERR.price_way : c.ask && o.f.way === 'copy' && c.pair.length > 1 ? E.ERR.copy_alone : '';
      },
      // the limit goes its own way; a second press after a cut in the net is the same two orders
      async run(o) {
        const E = CE(), c = picked(o), { limit, ...set } = o.card.set;
        await itemOp.first(o, c.id);
        o.ids = o.ids || []; o.id2 = o.id2 || uuid();
        const put = (r) => { if (!r.ok) throw plain(E.errText(o.spec.who, r), r.error); if (!o.ids.includes(r.id)) o.ids.push(r.id); o.part = true; };
        if (Object.keys(set).length) put(await rpc('ar_card_request', { p_client: o.id, p_who: o.spec.who, p_id: c.id, p_set: set, p_mode: o.card.ask ? o.f.way : null }));
        if (limit) put(await rpc('ar_item_op_request', { p_client: o.id2, p_kind: 'climit', p_item: c.id, p_name: String(c.name || '').slice(0, 200), p_qty: 1, p_args: { from: Number(limit[0] || 0), to: Number(limit[1] || 0) } }));
      },
      // it may have gone on with a later change of the same card, in one operation: followed there
      async where(o) {
        for (let n = 0; n < 6; n++) {
          const l = await itemOp.read(o, 'id,kind,status,why,args,result'), on = l.filter((r) => r.status === 'cancelled' && r.result && r.result.in);
          if (!on.length) return l;
          o.ids = [...new Set(o.ids.map((i) => (on.find((r) => r.id === i) || { result: { in: i } }).result.in))];
        }
        return itemOp.read(o, 'id,kind,status,why,args,result');
      },
      // taken back: only what this card changed. What another screen changed on the same card, and waits with it, goes on
      async undo(o) {
        const E = CE(), { limit, ...mine } = o.card.set, c = picked(o);
        const l = await OPS.card.where(o);
        for (const r of l.filter((x) => ['pending', 'failed'].includes(x.status))) {
          const all = r.kind === 'card' ? Object.keys(r.args.set) : [], more = all.filter((f) => !(f in mine));
          if (r.kind === 'card' && r.status === 'pending' && r.args.mode !== 'copy') {
            const a = await rpc('ar_card_request', { p_client: uuid(), p_who: o.spec.who, p_id: c.id, p_set: Object.fromEntries(Object.entries(mine).map(([f, [x, y]]) => [f, [y, x]])), p_mode: mine.price ? 'card' : null });
            if (!a.ok) throw plain(E.errText(o.spec.who, a));
          } else {
            const a = await rpc('ar_item_op_act', { p_id: r.id, p_action: 'cancel' });
            if (!a.ok) throw refuse(a.error);
            if (more.length) o.went = more.map((f) => E.label(o.spec.who, f)).join('، ');
          }
        }
        o.gone = l.length > 0 && l.every((x) => ['pending', 'failed', 'cancelled'].includes(x.status));
      },
      async watch(o) {
        if (o.gone) return { text: T.undone, ...(o.went ? { note: tpl(T.wentToo, o.went) } : {}), final: true, acts: [] };
        const w = opState(await OPS.card.where(o)), E = CE(), r = { ...w, text: w.text === T.lapRun ? E.STATE.running : w.final && w.cls === 'ok' ? E.STATE.done : w.text }; return r.final && r.cls === 'ok' && o.card && o.card.set.name ? { ...r, note: T.nameLater } : r;
      },
    },
    phone: {
      async load(o) { o.who = await people('customer', o.spec.customers); Object.assign(o.f, { phone: o.spec.phone, name: o.spec.name }); },
      async picked(o, c) { o.nums = await rows(db().from('ar_customer_phones').select('customer_id,phone,contact_name').eq('customer_id', c.id)); },
      body: (o) => whoHtml(o) + field(T.number, 'phone', o.f.phone, { mode: 'tel', max: 20 }) + field(T.name, 'name', o.f.name, { mode: 'text', rtl: true, max: 120 }),
      info: (o) => (o.nums || []).map((n) => `<p class="ak-kv">${num(root.AskerCustomersLib.showPhone(n.phone))} <small class="notr">${esc(n.contact_name || '')}</small></p>`).join(''),
      check(o) { const p = root.AskerCustomersLib.intlPhone(o.f.phone); return !picked(o) ? T.needWho : !p ? T.needPhone : (o.nums || []).length >= 5 && !o.nums.some((n) => n.phone === p) ? T.fiveNumbers : ''; },
      asks: (o) => (o.other ? [ask('again', T.numberOther)] : []),
      async run(o) {
        const c = picked(o), p = root.AskerCustomersLib.intlPhone(o.f.phone), had = (o.nums || []).find((n) => n.phone === p);
        // a number that is on another customer's card: said once before it is put on this one too
        if (!o.ok.again && (await rows(db().from('ar_customer_phones').select('customer_id').eq('phone', p))).some((r) => Number(r.customer_id) !== c.id)) { o.other = true; return false; }
        await done(db().from('ar_customer_phones').upsert({ customer_id: c.id, phone: p, contact_name: String(o.f.name || '').trim().slice(0, 120) || (had && had.contact_name) || null, updated_at: stamp() }, { onConflict: 'customer_id,phone' }));
        o.res = { text: T.phoneDone, cls: 'ok', final: true, acts: [] };
      },
    },
    note: {
      load: async (o) => { Object.assign(o.f, { text: o.spec.text, place: o.spec.place }); },
      body: (o) => area(T.text, 'text', o.f.text, 500) + select('', 'place', o.f.place, [['any', T.anyPlace], ['pharmacy', T.atPharmacy]], null, true),
      info: () => '', check: (o) => (String(o.f.text || '').trim() ? '' : T.needText),
      said: (o) => String(o.f.text).replace(/\s+/g, ' ').trim().slice(0, 500),
      saved: { text: T.noteDone, cls: 'ok', final: true, acts: [] },
      async find(o) { const ok = (await since(o, 'ar_notes', 'id,text')).some((r) => r.text === OPS.note.said(o)); if (ok) o.res = OPS.note.saved; return ok; },
      async run(o) { await mark(o, 'ar_notes'); await done(db().from('ar_notes').insert({ text: OPS.note.said(o), place: o.f.place === 'pharmacy' ? 'pharmacy' : 'any', status: 'open' })); o.res = OPS.note.saved; },
    },
    whatsapp: {
      goText: T.openWa,
      async load(o) { o.who = await people(o.spec.customers.length ? 'customer' : 'vendor', o.spec.customers.length ? o.spec.customers : o.spec.vendors); o.f.text = o.spec.text; },
      async picked(o, c) {
        const r = o.who.type === 'customer' ? await rows(db().from('ar_customer_phones').select('phone,contact_name').eq('customer_id', c.id)) : await rows(db().from('ar_vendor_contacts').select('phone,name').eq('vendor_id', c.id));
        o.nums = r.map((n) => ({ phone: n.phone, name: n.contact_name || n.name || '' }));
        o.f.phone = o.nums.length ? o.nums[0].phone : '';
      },
      body: (o) => whoHtml(o) + ((o.nums || []).length > 1 ? select(T.number, 'phone', o.f.phone, o.nums.map((n) => [n.phone, `${root.AskerCustomersLib.showPhone(n.phone)} ${n.name}`.trim()]), null, true) : (o.nums || []).length ? kv(T.number, num(root.AskerCustomersLib.showPhone(o.nums[0].phone))) : '') + area(T.text, 'text', o.f.text, 1500),
      info: () => '', check: (o) => (!picked(o) ? T.needWho : !(o.nums || []).length ? T.noNumber : !String(o.f.text || '').trim() ? T.needText : ''),
      // opened inside his tap (a window opened later is blocked); he presses send there
      run(o) { root.AskerApp.openWhatsApp(String(o.f.text).trim(), o.f.phone); o.res = { text: T.waDone, cls: 'ok', final: true, acts: [] }; },
    },
    bag: {
      async load(o) {
        const [its, open] = await Promise.all([itemsAny(o.spec.items), rows(db().from('ar_bag_moves').select('id,item_id,to_bag').eq('status', 'pending').in('item_id', o.spec.items)), root.AskerAlerts.load(false)]);
        o.data = root.AskerAlerts.data();
        if (!its.length || !o.data || !o.data.bags) throw plain(T.nothing);
        o.bags = o.data.bags.all.filter((b) => b.id !== 'gs' || o.data.bags.list.some((x) => x.id === 'gs'));
        o.lines = its.map((it) => ({ it, from: root.AskerSeasonLib.bagIn(o.data, Number(it.item_id)), move: open.find((m) => Number(m.item_id) === Number(it.item_id)) || null }));
        o.f.to = o.bags.some((b) => String(b.id) === o.spec.to) ? o.spec.to : '';
      },
      bagName: (o, i) => (o.data.bags.all.find((b) => String(b.id) === String(i)) || { name: '#' + i }).name,
      body: (o) => '<div class="ak-items">' + o.lines.map((l) => `<div class="ak-item"><p>${name(itemName(l.it))} <small>${esc(l.from ? tpl(T.fromBag, OPS.bag.bagName(o, l.from)) : T.noBag)}</small></p>${l.move ? `<small class="ak-warn">${esc(tpl(T.moveHad, OPS.bag.bagName(o, l.move.to_bag)))}</small>` : ''}</div>`).join('') + '</div>' + select(T.bagTo, 'to', o.f.to, o.bags.map((b) => [b.id, b.name]), T.chooseBag, true),
      info: () => '',
      check: (o) => (!o.f.to ? T.needBag : o.lines.some((l) => !l.from) ? T.noBag : o.lines.every((l) => String(l.from) === String(o.f.to) && !l.move) ? T.sameItemBag : ''),
      async run(o) {
        const to = String(o.f.to), n = (v) => Number(v) || 0;
        // read again: a second try after a lost answer finds its own moves and leaves them
        const open = await first(rows(db().from('ar_bag_moves').select('id,item_id,to_bag').eq('status', 'pending').in('item_id', o.lines.map((l) => Number(l.it.item_id)))));
        const close = open.filter((m) => String(m.to_bag) !== to).map((m) => m.id), there = new Set(open.filter((m) => String(m.to_bag) === to).map((m) => Number(m.item_id)));
        const list = o.lines.filter((l) => String(l.from) !== to && !there.has(Number(l.it.item_id))).map((l) => {
          const id = Number(l.it.item_id), b = o.data.bags.list.find((x) => String(x.id) === String(l.from)), i = ((b && b.items) || []).find((x) => Number(x.id) === id) || {};
          return { item_id: id, item_name: String(l.it.name).slice(0, 200), from_bag: String(l.from), to_bag: String(o.f.to), status: 'pending', item: { have: n(i.have), sold30: n(i.sold30), min: n(i.min), need: n(i.need), last_buy: i.last_buy || null, days: n(i.days) } };
        });
        o.part = false;
        if (close.length) { await done(db().from('ar_bag_moves').update({ status: 'cancelled', updated_at: stamp() }).in('id', close).eq('status', 'pending')); o.part = true; }
        if (list.length) await done(db().from('ar_bag_moves').insert(list));
        o.res = { text: T.bagDone, cls: 'ok', final: true, acts: ['screen'] };
      },
      screen: 'bags',
    },
    waitlist: {
      async load(o) {
        const s = o.spec, it = s.item ? (await itemsAny([s.item]))[0] : null;
        o.item = it || null;
        Object.assign(o.f, { name: it ? it.name : s.name, phone: s.phone, person: s.person, qty: String(s.qty) });
        if (s.item && !it && !s.name) throw refuse('item');
      },
      body: (o) => (o.item ? `<p class="ak-who">${name(itemName(o.item))} <small>${esc(haveOf(o.item))}</small></p>` : field(T.item, 'name', o.f.name, { mode: 'text', rtl: true, max: 200 })) +
        field(T.number, 'phone', o.f.phone, { mode: 'tel', max: 20 }) + field(T.name, 'person', o.f.person, { mode: 'text', rtl: true, max: 80 }) + field(T.qty, 'qty', o.f.qty, { mode: 'numeric', max: 3 }),
      info: () => '',
      check: (o) => (!o.item && String(o.f.name || '').trim().length < 2 ? T.needName : !/^(\+?2)?01\d{9}$/.test(latin(o.f.phone).replace(/[\s-]/g, '')) ? T.needPhone : !(countOf(o.f.qty) >= 1 && countOf(o.f.qty) <= 999) ? T.needQty : ''),
      async run(o) {
        const r = await rpc('ar_waitlist_add', { p_item_id: o.item ? Number(o.item.item_id) : null, p_item_name: String(o.f.name).trim(), p_phone: latin(o.f.phone).replace(/\D/g, ''), p_name: String(o.f.person || '').trim().slice(0, 80) || null, p_qty: countOf(o.f.qty), p_vendor_id: null });
        if (!r.ok) throw refuse(r.error);
        o.res = { text: r.dup ? T.waitDup : T.waitDone, cls: 'ok', final: true, acts: ['screen'] };
      },
      screen: 'wait',
    },
    // the purchase invoices the laptop prepared from their photos: approved here as on «مراجعة الفواتير»; one that asks him something is answered there
    invoice: {
      goText: T.approve, screen: 'docs',
      cols: 'id,ord,supplier,doc_no,total,lines,notes,answers,status',
      async load(o) {
        const q = db().from('ar_invoice_reviews').select(OPS.invoice.cols), all = await rows(o.spec.ids.length ? q.in('id', o.spec.ids) : q.in('status', ['ready', 'held'])).then((l) => l.filter((r) => !root.AskerInvReviewLib.forCustomer(r)));
        const L = root.AskerInvReviewLib;
        if (!all.length) throw plain(T.noInvoice);
        o.lines = all.filter((r) => r.status === 'ready' || r.status === 'held').sort((a, b) => (a.ord ?? 999) - (b.ord ?? 999) || a.id - b.id).map((r) => ({ r, needs: L.needs(r), fine: L.canApprove(r) && L.check(r).ok }));
        if (!o.lines.length) { o.lines = all.map((r) => ({ r, needs: 0, fine: true })); o.ids = all.map((r) => r.id); o.res = await OPS.invoice.watch(o); }   // approved or entered already: where it is
      },
      line: (l) => `<p class="ak-kv">${name(l.r.supplier)} <b>${pounds(l.r.total)}</b></p><small>${esc(T.invNo)} ${num(l.r.doc_no)} · ${esc(tpl(T.invLines, (l.r.lines || []).length))}</small>`,
      body: (o) => '<div class="ak-items">' + o.lines.map((l, i) => `<div class="ak-item">${OPS.invoice.line(l)}${l.fine ? '' : `<small class="ak-warn">${esc(l.needs ? tpl(T.invAsk, l.needs) : T.invSum)}</small>`}${o.lines.length > 1 ? `<button type="button" class="ak-x" data-op-drop="${i}" aria-label="${esc(T.remove)}">✕</button>` : ''}</div>`).join('') + '</div>' +
        (o.lines.some((l) => !l.fine) ? `<button type="button" class="ak-go" data-op-open="docs">${esc(T.openReview)}</button>` : ''),
      info: () => '',
      check: (o) => (o.lines.some((l) => l.fine) ? '' : T.invNone),
      async run(o) {
        const ids = await root.AskerInvReview.approveFrom(o.lines.filter((l) => l.fine).map((l) => l.r.id));
        if (!ids.length) throw plain(T.changed);
        o.ids = ids; o.lines = o.lines.filter((l) => ids.includes(l.r.id));
      },
      async find(o) { const r = (await rows(db().from('ar_invoice_reviews').select('id,status').in('id', o.lines.map((l) => l.r.id)))).filter((x) => ['approved', 'entering', 'entered'].includes(x.status)); o.ids = r.map((x) => x.id); return r.length > 0; },
      watch: async (o) => revState(await rows(db().from('ar_invoice_reviews').select('id,status').in('id', o.ids))),
      async undo(o) { if (!(await rows(db().from('ar_invoice_reviews').update({ status: 'ready' }).in('id', o.ids).eq('status', 'approved').select('id'))).length) throw refuse('not_open'); },
    },
    // his photo of an invoice or a notice: on the same road as the purchases group; once it is prepared this card turns into the invoice's own, to approve (ar/ask.js sent the file already)
    paper: {
      goText: T.paperGo, screen: 'docs',
      async load(o) { const had = await rows(db().from('ar_documents').select('file_path,status').in('file_path', o.spec.photos)); if (had.length) o.res = await OPS.paper.watch(o); },
      body: (o) => OPS.paper.facts(o),
      facts: (o) => { const s = o.spec; return (s.supplier ? kv(T.company, `<span class="notr">${esc(s.supplier)}</span>`) : '') + (s.no ? kv(s.doc === 'credit' ? T.number : T.invNo, num(s.no)) : '') + (s.total ? kv(T.invSum2, pounds(s.total)) : '') + `<p class="ak-hint">${esc(tpl(T.pages, s.photos.length))}</p>`; },
      info: () => '', check: () => '',
      async run(o) {
        const batch = uuid();
        for (const p of o.spec.photos) {
          try { await done(db().from('ar_documents').insert({ source: 'upload', file_path: p, kind: /\.pdf$/.test(p) ? 'pdf' : 'image', batch, note: null, status: 'new' })); }
          catch (e) { if (!/duplicate|unique/i.test(errOf(e))) throw e; }   // it is there already: the same photo is kept once
        }
      },
      async find(o) { return (await rows(db().from('ar_documents').select('file_path').in('file_path', o.spec.photos))).length === o.spec.photos.length; },
      async watch(o) {
        const [docs, near] = await Promise.all([rows(db().from('ar_documents').select('file_path,status').in('file_path', o.spec.photos)),
          rows(db().from('ar_invoice_reviews').select('id,status,photos,lines').gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('id', { ascending: false }).limit(60))]);
        const mine = near.filter((r) => r.status !== 'cancelled' && !root.AskerInvReviewLib.forCustomer(r) && (Array.isArray(r.photos) ? r.photos : []).some((x) => x && o.spec.photos.includes(x.p)));
        if (mine.some((r) => r.status === 'ready' || r.status === 'held')) return { text: T.paperReady, cls: 'ok', acts: ['screen'], become: { kind: 'invoice', ids: mine.filter((r) => r.status === 'ready' || r.status === 'held').map((r) => r.id) } };
        if (mine.length) return revState(mine);
        const st = (s) => docs.some((d) => d.status === s);
        if (st('new') || !docs.length) return { text: T.paperOn, cls: 'ok', acts: st('new') ? ['undo'] : [] };
        return { text: st('entered') ? T.paperIn : st('kept') ? T.paperKept : o.sure2 ? T.undone : T.paperNot, ...(st('entered') ? { cls: 'ok' } : {}), final: true, acts: [] };
      },
      async undo(o) { if (!(await rows(db().from('ar_documents').update({ status: 'skipped', handled_at: stamp() }).in('file_path', o.spec.photos).eq('status', 'new').select('id'))).length) throw refuse('not_open'); o.sure2 = true; },
    },
    // a supplier's paper he bought for a customer (owner 2027-01-01: bought by its value, sold to the customer, his payment, moved to its box): one press.
    // The sale and the payment are written FIRST and wait behind the purchase (items[0].after, read by the laptop's SALES_WATCH.ps1), then the by-value card is approved: if the
    // approval does not pass, nothing was typed and nothing will be
    buyfor: {
      screen: 'docs', cols: 'id,supplier,doc_no,paper_date,total,photos,lines,status',
      async load(o) {
        const r = (await rows(db().from('ar_invoice_reviews').select(OPS.buyfor.cols).eq('id', o.spec.review).limit(1)))[0], l = r && Array.isArray(r.lines) && r.lines.length === 1 ? r.lines[0] : null;
        if (!l || Number(l.id) !== 1 || !/بالقيمة/.test(String(l.info || ''))) throw plain(T.buyGone);
        if (!['ready', 'held'].includes(r.status)) throw plain(r.status === 'cancelled' || (await OPS.buyfor.bills(r.id)).some((s) => s.status !== 'cancelled') ? T.buyOn : T.buyAlone);
        // «أصناف متنوعة» is sold at a pound: as many as were bought (PURCHASE_ENTRY.ps1 rounds the same way); sold for more = that many were bought, at the paper's net
        o.rev = r; o.n = Math.floor((Math.abs(Number(l.qty) - Number(r.total)) >= 1 ? Number(l.qty) : Number(r.total)) + 0.5);
        if (!(o.n >= 1)) throw plain(T.buyGone);
        o.who = await people('customer', o.spec.customers);
        o.pid = uuid(); Object.assign(o.f, { paid: o.spec.paid ? String(o.spec.paid) : '', box: o.spec.box || 'cash' });
      },
      async picked(o, c) { try { o.recent = await paidLately(c.id); o.blind = false; } catch (e) { o.blind = true; } },
      paper: (o) => `<p class="ak-kv">${name(o.rev.supplier)} <b>${pounds(o.rev.total)}</b></p><small>${Array.isArray(o.rev.photos) && o.rev.photos.length ? `${esc(T.invNo)} ${num(o.rev.doc_no)}` : esc(T.noPaper)}${o.rev.paper_date ? ' · ' + num(String(o.rev.paper_date).slice(0, 10).split('-').reverse().join('/')) : ''}</small>`,
      body: (o) => `<div class="ak-item">${OPS.buyfor.paper(o)}</div>` + whoHtml(o) + field(T.paidNow, 'paid', o.f.paid) + (PB() && amountOf(o.f.paid) ? `<div class="ak-f ak-wide"><span>${esc(PB().T.where)}</span>${PB().chips(o.f.box, 'data-op-box', o.st === 'busy')}</div>` : ''),
      redraw: (f) => f === 'paid',
      box: (o) => (amountOf(o.f.paid) && PB() ? PB().boxOf(o.f.box) : null),
      steps(o) {
        const a = amountOf(o.f.paid), b = OPS.buyfor.box(o), li = (t, n) => `<li><span>${esc(t)}</span> <b>${pounds(n)}</b></li>`;
        return '<ol class="ak-steps">' + li(T.buyStep, o.rev.total) + li(T.sellStep, o.n) + (a ? li(T.payStep, a) + (b && b.id ? li(tpl(T.moveStep, b.name), a) : '') : '') + '</ol>';
      },
      info(o) { const c = picked(o); return OPS.buyfor.steps(o) + (c ? change(balanceText(c.balance), balanceText(r2(c.balance + o.n - (amountOf(o.f.paid) || 0)))) : ''); },
      // PharmaFly looks at the limit when the sale is saved, before his payment: so does this
      over: (c, o) => (c.limit > 0 && r2(c.balance + o.n) > c.limit ? r2(c.balance + o.n - c.limit) : 0),
      asks(o) {
        const c = picked(o), a = amountOf(o.f.paid); if (!c) return [];
        const v = OPS.buyfor.over(c, o);
        return [c.stopped && ask('stopped', T.isStopped), v && ask('over', tpl(T.overLimit, money(v))), a && o.blind && ask('blind', T.blind), a && (o.recent || []).some((x) => Math.abs(x - a) < 0.01) && ask('again', tpl(T.dupPay, money(a)))].filter(Boolean);
      },
      check: (o) => (!picked(o) ? T.needWho : o.f.paid && amountOf(o.f.paid) == null ? T.needAmount : ''),
      async run(o) {
        const c = picked(o), r = o.rev, a = amountOf(o.f.paid), b = OPS.buyfor.box(o), over = OPS.buyfor.over(c, o), now = stamp();
        const cur = (await first(rows(db().from('ar_invoice_reviews').select(OPS.buyfor.cols).eq('id', r.id).limit(1))))[0];
        if (!cur || !['ready', 'held'].includes(cur.status)) throw plain(T.buyOn);
        // the same number, money and line as the card he read: a card prepared again since (another total) is asked for again
        if (String(cur.doc_no) !== String(r.doc_no) || Number(cur.total) !== Number(r.total) || JSON.stringify(cur.lines) !== JSON.stringify(r.lines)) throw plain(T.buyNew);
        if (o.ids) await OPS.buyfor.leave(o);   // what an earlier press of this card wrote, then what another card left behind this purchase
        const doc = String(r.doc_no).replace(/\D/g, ''), v = Number(r.lines[0].vendor) || 0, tried = await OPS.buyfor.orphans(r.id, { customer: c.id, doc }), bid = (k) => `b1f0000${k}-0000-4000-8${tried.toString(16).padStart(3, '0')}-${Number(r.id).toString(16).padStart(12, '0')}`;
        // his account looked at again, as a payment's own card does: another card or phone may have recorded the same amount since
        if (a) { await OPS.buyfor.picked(o, c); if (OPS.buyfor.asks(o).some((x) => !o.ok[x.k])) return false; }
        const same = { sold_at: now, customer_id: c.id, customer_name: String(c.name || '').slice(0, 120), status: 'pending', robot_ask_at: now, note: `${T.invNo} ${r.supplier} ${r.doc_no}`.slice(0, 300) }, misc = { c: 1, n: 'أصناف متنوعة', u: 'pack' };
        // their numbers come from the purchase and the try: two presses at the same moment make the SAME two bills, and the server takes only the first
        o.id = bid(1); o.pid = bid(2);
        const list = [{ ...same, id: o.id, kind: 'sale', items: [{ ...misc, q: o.n, p: 1, after: r.id, doc, ...(v ? { v } : {}) }], total: o.n, paid: null, pay_box: null, limit_ok_at: over ? now : null, limit_over: over || null }];
        if (a) list.push({ ...same, id: o.pid, kind: 'payment', items: [{ ...misc, q: 1, p: 0, after: o.id }], total: 0, paid: a, pay_box: b && b.id ? b.id : null, limit_ok_at: null, limit_over: null });
        o.ids = list.map((x) => x.id);
        try { await done(db().from('ar_temp_sales').insert(list)); } catch (e) { if (!e.lost) o.ids = null; throw e.pg === '23505' ? plain(T.buyBusy) : e; }
        o.part = true;
        // its photos go to the archive as a paper that is done with: never «new», or the laptop would prepare the same paper a second time, item by item
        const kept = { status: 'kept', doc_type: 'purchase', supplier: String(r.supplier || '').slice(0, 120), doc_no: String(r.doc_no || '').slice(0, 60), handled_at: now };
        for (const p of o.spec.photos) { try { await done(db().from('ar_documents').insert({ source: 'upload', file_path: p, kind: /\.pdf$/.test(p) ? 'pdf' : 'image', batch: o.id, note: null, ...kept })); } catch (e) { /* the archive only: the round goes on */ } }
        const all = photoList((Array.isArray(r.photos) ? r.photos : []).map((x) => x && x.p));
        if (all.length) { try { await done(db().from('ar_documents').update(kept).in('file_path', all).eq('status', 'new')); } catch (e) { /* the same */ } }
        // approved only as he saw it (the same money and quantity) and only while it waits: a second press, or a card prepared again in between, changes nothing
        const l = r.lines[0];
        let went; try { went = await rows(db().from('ar_invoice_reviews').update({ status: 'approved' }).eq('id', r.id).in('status', ['ready', 'held']).eq('total', r.total).contains('lines', JSON.stringify([{ id: l.id, qty: l.qty, total: l.total }])).select('id')); } catch (e) { throw Object.assign(e, { lost: true }); }
        if (root.AskerInvReview && root.AskerInvReview.load) root.AskerInvReview.load();
        if (!went.length) { await OPS.buyfor.leave(o); throw plain(T.buyOn); }
      },
      // bills another press left behind this same purchase (the net dropped before the approval, then the page was opened again): taken back, or they would be typed beside the new ones
      // One of the last two minutes is another press going on now: left alone. → how many tries there were
      bills: (after) => first(rows(db().from('ar_temp_sales').select('id,status,sold_at').contains('items', JSON.stringify([{ after }])))),
      // «near»: the same paper bought again after its first card was taken back: the first card's bills would still be standing, waiting for a purchase that will not come
      async orphans(review, near) {
        const list = await OPS.buyfor.bills(review); let n = 0;
        if (near && near.doc) {
          const old = (await first(rows(db().from('ar_temp_sales').select('id,status,sold_at,items').eq('status', 'pending').eq('customer_id', near.customer).contains('items', JSON.stringify([{ doc: near.doc }])))))
            .filter((s) => !list.some((x) => x.id === s.id)), cards = old.map((s) => Number(s.items[0].after)).filter(Boolean);
          const on = cards.length ? (await first(rows(db().from('ar_invoice_reviews').select('id,status').in('id', cards)))).filter((x) => ['approved', 'entering', 'entered'].includes(x.status)).map((x) => Number(x.id)) : [];
          list.push(...old.filter((s) => !on.includes(Number(s.items[0].after))));
        }
        if (list.some((s) => s.status === 'entered')) throw plain(T.buyOn);
        if (list.some((s) => s.status === 'pending' && Math.abs(Date.now() - new Date(s.sold_at).getTime()) < 120000)) throw plain(T.buyBusy);
        for (const s of list) {
          const m = /^b1f00001-0000-4000-8([0-9a-f]{3})-/.exec(s.id); if (m) n = Math.max(n, parseInt(m[1], 16) + 1);
          for (const p of await OPS.buyfor.bills(s.id)) if (p.status === 'pending') await cancelTemp(p.id);
          if (s.status === 'pending') await cancelTemp(s.id);
        }
        return n;
      },
      // the answer was lost: approved = it went on; not approved = nothing will be typed, and the two bills are taken back
      async find(o) {
        const r = (await rows(db().from('ar_invoice_reviews').select('id,status').eq('id', o.rev.id).limit(1)))[0], bills = await rows(db().from('ar_temp_sales').select('id').in('id', o.ids || [o.id]));
        if (r && ['approved', 'entering', 'entered'].includes(r.status) && bills.length) return true;
        if (bills.length) await OPS.buyfor.leave(o);
        return false;
      },
      // the payment first: a line cut between the two must never leave it without its sale
      async leave(o) { for (const i of [...(o.ids || [])].reverse()) { try { await cancelTemp(i); } catch (e) { if (e.code !== 'no_request') throw e; } } o.part = false; o.id = uuid(); o.pid = uuid(); o.ids = null; },
      async watch(o) {
        const [rv, bills] = await Promise.all([rows(db().from('ar_invoice_reviews').select('id,status').eq('id', o.rev.id)), rows(db().from('ar_temp_sales').select('id,status,robot_state,robot_state_at').in('id', o.ids))]);
        const of = (i) => bills.find((x) => x.id === i) || null, paid = o.ids.length > 1 ? of(o.ids[1]) : undefined, b = OPS.buyfor.box(o);
        const x = paid && paid.status === 'entered' && b && b.id ? (await rows(db().from('ar_transfers').select('id,status').eq('sale_id', o.ids[1]).limit(1)))[0] : null;
        // the robot's open stop on the purchase (ROBOT_REPORT.ps1): said here too, not only in «مراجعة الفواتير»
        const held = rv[0] && ['approved', 'entering'].includes(rv[0].status) ? await rows(db().from('ar_robot_reports').select('id,ref_id').eq('status', 'open').in('ref_id', ['stop', 'check', 'needs_helper'].map((k) => `card:${o.rev.id}:${k}`))).catch(() => []) : [];
        return roundState({ stop: held.length > 0, rev: rv[0] && rv[0].status, sale: of(o.ids[0]), pay: paid, xfer: x || null, box: b }, Date.now());
      },
      async undo(o) {
        const back = await rows(db().from('ar_invoice_reviews').update({ status: 'ready' }).eq('id', o.rev.id).eq('status', 'approved').select('id'));
        if (!back.length && ['entering', 'entered'].includes(((await rows(db().from('ar_invoice_reviews').select('id,status').eq('id', o.rev.id)))[0] || {}).status)) throw refuse('not_open');
        for (const i of [...o.ids].reverse()) await cancelTemp(i);
      },
    },
    // on the shortages (owner 2026-12-31: «تقدر تضيفه و تشيله من النواقص عادى»): one of PharmaFly's two lists, his choice here; the robot ticks it on the item's own card.
    // An item that is short in a list already is left out: taking it from one to another is «نقل لحقيبة»
    short: {
      ...itemOp, goText: T.putOn,
      async load(o) { await shortLines(o); o.f.to = o.lists.some(([i]) => i === o.spec.to) ? o.spec.to : ''; },
      body: (o) => itemLines(o, (l) => (l.from ? `<small class="ak-warn notr">${esc(tpl(T.inShort, l.from))}</small>` : '')) + select(T.shortTo, 'to', o.f.to, o.lists, T.chooseShort, true) + `<p class="ak-hint">${esc(T.shortWhen)}</p>`,
      info: () => '', check: (o) => (o.lines.every((l) => l.from) ? T.allShort : !o.f.to ? T.needShort : ''),
      run: (o) => itemOp.send(o, o.lines.filter((l) => !l.from).map((l) => ({ id: l.id, kind: 'short', item: l.it.item_id, name: l.it.name, args: { to: o.f.to } }))),
    },
    // off the shortages: only his press here, and the robot does it on the item's own card
    unshort: {
      ...itemOp, goText: T.takeOff,
      load: shortLines,
      body: (o) => itemLines(o, (l) => `<small class="${l.from ? 'notr' : 'ak-warn'}">${esc(l.from ? tpl(T.inShort, l.from) : T.notShort)}</small>`) + `<p class="ak-hint">${esc(T.shortStays)}</p>`,
      info: () => '', check: (o) => (o.lines.some((l) => l.from) ? '' : T.noShort),
      run: (o) => itemOp.send(o, o.lines.filter((l) => l.from).map((l) => ({ id: l.id, kind: 'unshort', item: l.it.item_id, name: l.it.name }))),
    },
    // stickers of an item: how many, and the expiry written on them
    barcode: {
      ...itemOp,
      async load(o) {
        if (!TS() || !(await TS().prepare())) throw plain(T.itemsOff);
        const got = await Promise.all(o.spec.lines.map((l) => TS().line('sale', { i: l.i, q: 1 })));
        o.lines = [];
        got.forEach((l, i) => {
          if (!l) return;
          const v = TS().view(l), w = o.spec.lines[i], n = o.lines.length;
          o.lines.push({ id: uuid(), i: w.i, n: v.name, ar: v.ar, k: v.k, have: v.have, dates: v.dates });
          Object.assign(o.f, { ['q' + n]: w.q ? String(w.q) : '', ['x' + n]: v.dates.some((d) => d.x === w.x) ? w.x : v.dates.length === 1 ? v.dates[0].x : '' });
        });
        if (!o.lines.length) throw refuse('item');
      },
      body: (o) => '<div class="ak-items">' + o.lines.map((l, i) => `<div class="ak-item"><p>${name(l.ar || l.n)} <small>${esc(tpl(T.have, qtyText(Math.trunc(l.have / l.k), l.have % l.k, l.k)))}</small>${o.lines.length > 1 ? ` <button type="button" class="ak-x" data-op-drop="${i}" aria-label="${esc(T.remove)}">✕</button>` : ''}</p>` +
        `<div class="ak-row"><label class="ak-q"><input type="text" inputmode="numeric" dir="ltr" data-op-f="q${i}" value="${esc(o.f['q' + i])}" maxlength="3" autocomplete="off"><span>${esc(T.labels)}</span></label>${l.dates.length ? select('', 'x' + i, o.f['x' + i], l.dates.map((d) => [d.x, `${expShow(d.x)} · ${qtyText(d.k, d.u, l.k)}`]), T.chooseExp) : ''}</div></div>`).join('') + `</div><p class="ak-hint">${esc(T.labelsWay)}</p>`,
      info: () => '',
      check(o) {
        for (let i = 0; i < o.lines.length; i++) { const n = countOf(o.f['q' + i]); if (!(n >= 1 && n <= 500)) return T.needLabels; if (o.lines[i].dates.length && !o.f['x' + i]) return T.needExp; }
        return o.lines.length ? '' : T.needLines;
      },
      run: (o) => itemOp.send(o, o.lines.map((l, i) => ({ id: l.id, kind: 'barcode', item: l.i, name: l.n, qty: countOf(o.f['q' + i]), args: o.f['x' + i] ? { x: o.f['x' + i] } : {} }))),
    },
    // a line of a saved purchase invoice, corrected from the invoice itself: its quantity, its discount, its expiry, or its return mark
    fixinv: {
      goText: T.fixIt,
      async load(o) {
        const s = o.spec, inv = (await rows(db().from('ar_vendor_moves').select('id,vendor_id,kind,code,total,inv_date,lines').eq('id', s.move).limit(1)))[0];
        if (!inv || inv.kind !== 'purchase') throw refuse('move');
        const [v, its, marks] = await Promise.all([rows(db().from('ar_vendors').select('id,name,short').eq('id', inv.vendor_id).limit(1)), itemsAny([s.item]), rows(db().from('ar_return_marks').select('id,item_id,expiry,units,k,status,robot_state').eq('move_id', s.move).eq('item_id', s.item).in('status', ['marked', 'prepared']))]);
        const all = (Array.isArray(inv.lines) ? inv.lines : []).filter((l) => Number(l.i) === s.item), same = all.filter((l) => String(l.x || '').slice(0, 7) === s.x);
        if (!all.length) throw refuse('line');
        Object.assign(o, { id: uuid(), inv, vend: v[0] ? v[0].name || v[0].short : '', it: its[0] || null, all, marks });
        const one = same.length === 1 ? same[0] : all.length === 1 ? all[0] : null;
        Object.assign(o.f, { l: one ? String(all.indexOf(one)) : '', q: '', w: '', d: '', e: '' });
        // what is left of each expiry: an expiry that was already sold from is not the robot's. Not read = not said here, the laptop looks again in PharmaFly's own copy
        if (s.do === 'exp') { o.left = !o.it || o.it.bare ? [] : null; if (!o.left) try { const t = TS() && (await TS().prepare()) && (await TS().line('sale', { i: s.item, q: 1 })); if (t) { const v = TS().view(t); if (!v.xmiss) o.left = v.dates.map((d) => ({ x: d.x, n: (Number(d.k) || 0) * v.k + (Number(d.u) || 0) })); } } catch (e) { o.left = null; } }
        OPS.fixinv.fill(o);
      },
      at: (o) => (o.f.l === '' ? null : o.all[+o.f.l] || null),
      k: (l) => (Number(l.k) > 1 ? Number(l.k) : 1),
      mark(o) { const l = OPS.fixinv.at(o); return l ? o.marks.find((m) => String(m.expiry || '').slice(0, 7) === String(l.x || '').slice(0, 7)) || null : null; },
      units(l) { const k = OPS.fixinv.k(l); return (Math.abs(Number(l.p) || 0) + Math.abs(Number(l.b) || 0)) * k + Math.abs(Number(l.u) || 0); },
      // the boxes as his words said; a return with no number = the whole line
      fill(o) {
        const l = OPS.fixinv.at(o), s = o.spec;
        if (!l) return;
        if (s.do === 'qty') o.f.q = s.q ? String(s.q) : '';
        if (s.do === 'disc') o.f.d = s.q != null ? String(s.q) : '';
        if (s.do === 'exp') o.f.e = s.to ? expShow(s.to) : '';
        if (s.do === 'return') { const k = OPS.fixinv.k(l), n = s.q ? s.q * k : OPS.fixinv.units(l); o.f.q = String(Math.trunc(n / k)); o.f.w = String(n % k); }
      },
      set(o, f) { if (f === 'l') OPS.fixinv.fill(o); return true; },
      redraw: (f) => f === 'l',
      newExp: (o) => root.AskerTempSaleLib.parseExp(String(o.f.e || '').trim()),
      // the line's price before its discount: the item's own when it gives this cost, else worked back from the cost (the laptop types with PharmaFly's own number)
      price(o, l) { const t = Number(l.t) || 0, c = Number(l.c) || 0, p = Number(o.it && o.it.price) || 0; return p && Math.abs(p * (1 - t / 100) - c) <= 0.006 + p * 0.00006 ? p : t < 100 ? c / (1 - t / 100) : null; },
      // boxes of this line that are not in stock any more with its expiry: null = not known here
      soldOf(o, l) { if (!o.left) return null; const x = String(l.x || '').slice(0, 7), n = o.left.filter((d) => d.x === x).reduce((a, d) => a + d.n, 0); return n < OPS.fixinv.units(l) ? n : null; },
      body(o) {
        const l = OPS.fixinv.at(o), s = o.spec, box = (f, label) => `<label class="ak-q"><input type="text" inputmode="numeric" dir="ltr" data-op-f="${f}" value="${esc(o.f[f])}" maxlength="5" autocomplete="off"><span>${esc(label)}</span></label>`;
        return `<p class="ak-who">${name(o.it ? itemName(o.it) : '#' + s.item)}</p><p class="ak-kv">${name(o.vend)} <b>${num(o.inv.code)}</b></p>` +
          (o.all.length > 1 ? select(T.whichLine, 'l', o.f.l, o.all.map((x, i) => [i, `${expShow(String(x.x || '').slice(0, 7)) || T.noExp} · ${qtyText(x.p, x.u, OPS.fixinv.k(x))}`]), T.chooseExp, true) : '') +
          (!l ? '' : s.do === 'qty' ? `<div class="ak-row"><span class="ak-lab">${esc(T.newQty)}</span>${box('q', T.packs)}</div>` :
            s.do === 'disc' ? `<div class="ak-row"><span class="ak-lab">${esc(T.newDisc)}</span><label class="ak-q"><input type="text" inputmode="decimal" dir="ltr" data-op-f="d" value="${esc(o.f.d)}" maxlength="8" autocomplete="off"><span>٪</span></label></div>` :
            s.do === 'exp' ? (l.x ? field(T.newExpiry, 'e', o.f.e, { mode: 'numeric', max: 7, ph: T.expHint }) : '') : s.do === 'return' ? `<div class="ak-row"><span class="ak-lab">${esc(T.backQty)}</span>${box('q', T.packs)}${OPS.fixinv.k(l) > 1 ? box('w', T.backUnits) : ''}</div><p class="ak-hint">${esc(T.fixReturn)}</p>` : `<p class="ak-hint">${esc(T.fixUnreturn)}</p>`) + (l && (s.do === 'disc' || s.do === 'exp') ? `<p class="ak-hint">${esc(T.noLabels)}</p>` : '');
      },
      back(o) { const l = OPS.fixinv.at(o), k = OPS.fixinv.k(l); return countOf(o.f.q) * k + (k > 1 ? countOf(o.f.w) : 0); },
      info(o) {
        const l = OPS.fixinv.at(o), n = countOf(o.f.q), s = o.spec, row = (t, a, b, ltr) => kv(t, `<span${ltr ? ' dir="ltr"' : ''}>${esc(a)}</span> ← <span class="ak-after"${ltr ? ' dir="ltr"' : ''}>${esc(b)}</span>`);
        if (!l) return '';
        const was = Number(l.p) || 0, k = OPS.fixinv.k(l);
        if (s.do === 'disc') {
          const d = pctOf(o.f.d), p = OPS.fixinv.price(o, l);
          if (d == null) return kv(T.discNow, num(pctText(l.t)));
          const c = p == null ? null : p * (1 - d / 100);
          return row(T.discNow, pctText(l.t), pctText(d), true) + (c == null ? '' : row(T.boxCost, money(l.c), money(r2(c))) + row(T.invTotal, money(o.inv.total), money(r2(Number(o.inv.total) + was * (c - Number(l.c))))));
        }
        if (s.do === 'exp') {
          const x = OPS.fixinv.newExp(o);
          if (!l.x) return '';
          return (x ? row(T.expiry, expShow(String(l.x).slice(0, 7)), expShow(x), true) + (x < stamp().slice(0, 7) ? `<p class="ak-warn">${esc(T.gone)}</p>` : '') : kv(T.expiry, num(expShow(String(l.x).slice(0, 7))))) + kv(T.invQty, esc(qtyText(was, Number(l.u) || 0, k))) + kv(T.invTotal, esc(T.sameTotal));
        }
        if (s.do !== 'qty' || !(n >= 1)) return '';
        const have = o.it ? (Number(o.it.packs) || 0) * k + (Number(o.it.units) || 0) : null, say = (u) => qtyText(Math.trunc(u / k), u % k, k);
        return row(T.invQty, money(was), money(n)) + (l.c ? row(T.invTotal, money(o.inv.total), money(r2(Number(o.inv.total) + (n - was) * Number(l.c)))) : '') + (have == null ? '' : row(T.stockNow, say(have), say(have + (n - was) * k)));
      },
      check(o) {
        const l = OPS.fixinv.at(o), s = o.spec;
        if (!l) return T.needExp;
        if (s.do === 'qty') { const n = countOf(o.f.q); return Number(l.b) || Number(l.u) ? T.oddLine : !(n >= 1 && n <= 9999) ? T.needQty : n === Number(l.p) ? T.sameQty : ''; }
        if (s.do === 'disc') { const d = pctOf(o.f.d); return Number(l.b) || Number(l.u) ? T.oddLine : d == null ? T.needDisc : d === Number(l.t) ? T.sameDisc : ''; }
        if (s.do === 'exp') {
          const x = OPS.fixinv.newExp(o), k = OPS.fixinv.k(l), left = OPS.fixinv.soldOf(o, l);
          return !l.x ? T.noExpLine : Number(l.b) || Number(l.u) ? T.oddLine : OPS.fixinv.mark(o) ? T.markedLine : left != null ? tpl(T.soldOld, qtyText(Math.trunc(left / k), left % k, k)) : !x ? T.needNewExp : x === String(l.x).slice(0, 7) ? T.sameExp : '';
        }
        if (s.do === 'return') { const n = OPS.fixinv.back(o); return !(n >= 1) ? T.needQty : n > OPS.fixinv.units(l) ? T.tooMany : ''; }
        return '';
      },
      async run(o) {
        const l = OPS.fixinv.at(o), s = o.spec, x = String(l.x || '').slice(0, 7) || null, m = OPS.fixinv.mark(o);
        if (s.do === 'return') { const r = await rpc('ar_return_mark', { p_move: s.move, p_item: s.item, p_x: l.x || null, p_units: OPS.fixinv.back(o) }); if (!r.ok) throw refuse(r.error); o.ref2 = r.id; return true; }
        // a mark the robot did not enter yet is only taken back here
        if (s.do === 'unreturn' && m && !m.robot_state) { const r = await rpc('ar_return_unmark', { p_id: m.id }); if (!r.ok) throw refuse(r.error); o.res = { text: T.markOff, cls: 'ok', final: true, acts: [] }; return true; }
        await itemOp.send(o, [{ id: o.id, kind: { qty: 'invqty', disc: 'invdisc', exp: 'invexp' }[s.do] || 'unreturn', item: s.item, name: o.it ? o.it.name : '', args: { move: s.move, ...(x ? { x } : {}), ...(s.do === 'qty' ? { from: Number(l.p), to: countOf(o.f.q) } : s.do === 'disc' ? { from: Number(l.t), to: pctOf(o.f.d) } : s.do === 'exp' ? { to: OPS.fixinv.newExp(o) } : {}) } }]);
        return true;
      },
      watch: async (o) => (o.ids ? itemOp.watch(o) : markState((await rows(db().from('ar_return_marks').select('id,status,robot_state,robot_note').eq('id', o.ref2)))[0])),
      async undo(o) { if (o.ids) return itemOp.undo(o); const r = await rpc('ar_return_unmark', { p_id: o.ref2 }); if (!r.ok) throw refuse(r.error); },
      again: (o) => itemOp.again(o),
    },
    // to a customer: on his own page when he has a conversation with us there (with a notification), else his WhatsApp is opened and he presses send
    message: {
      goText: (o) => (o.chat ? T.send : T.openWa), way: (o) => (o.st === 'ready' && picked(o) && !o.chat ? '' : T.bySystem),
      async load(o) { o.who = await people('customer', o.spec.customers); o.f.text = o.spec.text; },
      async picked(o, c) {
        // his own conversation, never the one of somebody of his house
        const list = (await rows(db().from('ar_chats').select('id,customer_id,member_id,last_at').eq('customer_id', c.id))).filter((x) => x.member_id == null);
        o.chat = list.length ? list[0].id : null;
        if (!o.chat) await OPS.whatsapp.picked(o, c);
      },
      body: (o) => (o.chat || !picked(o) ? whoHtml(o) + area(T.text, 'text', o.f.text, 1500) : OPS.whatsapp.body(o)) + (picked(o) ? `<p class="ak-hint">${esc(o.chat ? T.msgPage : T.msgWa)}</p>` : ''),
      info: () => '', check: (o) => (o.chat ? (String(o.f.text || '').trim() ? '' : T.needText) : OPS.whatsapp.check(o)),
      said: (o) => String(o.f.text).trim(),
      run(o) { return o.chat ? OPS.message.post(o) : OPS.whatsapp.run(o); },   // WhatsApp opens inside his tap
      async post(o) {
        await mark(o, 'ar_chat_messages');
        const r = await rpc('ar_chat_reply', { p_chat: o.chat, p_body: OPS.message.said(o) });
        if (!r.ok) throw refuse(r.error);
        await OPS.message.told(o);
        return true;
      },
      async told(o) {
        let sent = 0;
        try { const r = await db().functions.invoke('asker-chat', { body: { action: 'push', chat_id: o.chat } }); sent = (r && r.data && r.data.sent) || 0; } catch (e) { sent = 0; }
        o.res = { text: sent > 0 ? T.msgTold : T.msgSeen, cls: 'ok', final: true, acts: [] };
      },
      async find(o) { const ok = (await since(o, 'ar_chat_messages', 'id,chat_id,sender,body')).some((m) => m.chat_id === o.chat && m.sender === 'pharmacy' && m.body === OPS.message.said(o)); if (ok) await OPS.message.told(o); return ok; },
    },
    cancel: {
      // what is being cancelled, read from its own table: he sees it before he agrees
      async load(o) {
        const { what, id } = o.spec, one = async (t, cols, key) => (await rows(db().from(t).select(cols).eq(key || 'id', id).limit(1)))[0];
        const R = {
          temp: async () => { const r = await one('ar_temp_sales', 'id,kind,customer_name,total,paid,status'); return r && { open: r.status === 'pending', kind: T[r.kind], who: r.customer_name, sum: r.kind === 'payment' ? r.paid : r.total }; },
          transfer: async () => { const r = await one('ar_transfers', 'id,amount,from_name,to_name,status,typed'); return r && { begun: begun(r), open: ['requested', 'running', 'stopped'].includes(r.status), kind: T.transfer, who: `${r.from_name} ← ${r.to_name}`, sum: r.amount }; },
          drawdown: async () => { const r = await one('ar_drawdowns', 'id,amount,account_name,status,steps'); return r && { begun: begun(r), open: ['requested', 'running', 'stopped'].includes(r.status), kind: T.drawdown, who: r.account_name, sum: r.amount }; },
          pay: async () => { const r = await one('ar_pay_orders', 'id,who,amount,status'); return r && { open: ['waiting', 'approved', 'mismatch'].includes(r.status), kind: T.pay, who: r.who, sum: r.amount }; },
          po: async () => { const r = await one('ar_po_items', 'id,item_name,qty,status'); return r && { open: r.status === 'open', kind: T.po, who: r.item_name, qty: r.qty }; },
          bag: async () => { const r = await one('ar_bag_moves', 'id,item_name,status'); return r && { open: r.status === 'pending', kind: T.bag, who: r.item_name }; },
          stock: async () => { const r = await rows(db().from('ar_count_apply').select('entry_id,item_name,status').in('entry_id', o.spec.ids)), on = r.filter((x) => ['requested', 'stopped'].includes(x.status)); return r.length ? { open: on.length > 0, kind: T.stock, who: (on.length ? on : r).map((x) => x.item_name).join('، '), ids: on.map((x) => x.entry_id) } : null; },
          op: async () => { const r = await one('ar_item_ops', 'id,kind,item_name,qty,status,args'); return r && { open: ['pending', 'failed'].includes(r.status), kind: r.kind === 'climit' ? T.limit : r.kind === 'card' ? CE().TITLE[r.args.who] : T[r.kind] || T.fixinv, who: r.item_name, qty: r.kind === 'barcode' ? r.qty : 0, limit: r.kind === 'climit' ? limitText(r.args.to) : '' }; },
        };
        o.target = await R[what]();
        if (!o.target) throw refuse('no_request');
      },
      body: (o) => kv(o.target.kind, o.target.who ? `<span class="notr">${esc(o.target.who)}</span>` : '') + (o.target.sum ? kv(T.amount, pounds(o.target.sum)) : o.target.limit ? kv(T.newLimit, num(o.target.limit)) : o.target.qty ? kv(T.qty, num(money(o.target.qty))) : '') + (o.target.begun ? `<p class="ak-warn">${esc(T.typedStays)}</p>` : ''),
      info: () => '', check: (o) => (o.target.open ? '' : ERR.closed),
      async run(o) {
        const { what, id } = o.spec, act = async (fn, a) => { const r = await rpc(fn, a); if (!r.ok) throw refuse(r.error); };
        // nothing changed = it was closed since the card was drawn (applied, received): said, never «اتلغت»
        const off = async (t, st) => { if (!(await rows(db().from(t).update({ status: 'cancelled', updated_at: stamp() }).eq('id', id).eq('status', st).select('id'))).length) throw refuse('closed'); };
        await ({ temp: () => cancelTemp(id), transfer: () => act('ar_transfer_act', { p_id: id, p_action: 'cancel' }), drawdown: () => act('ar_drawdown_act', { p_id: id, p_action: 'cancel' }), pay: () => act('ar_pay_order_act', { p_id: id, p_action: 'cancel' }),
          po: () => off('ar_po_items', 'open'), bag: () => off('ar_bag_moves', 'pending'), stock: async () => { for (const i of o.target.ids) await act('ar_count_apply_cancel', { p_id: i }); await dropEntries(o.target.ids); }, op: () => act('ar_item_op_act', { p_id: id, p_action: 'cancel' }) })[what]();
        o.res = { text: T.cancelDone, cls: 'ok', final: true, acts: [] };   // the line about what is in PharmaFly stays above it
      },
    },
  };
  const SCREEN = { tempsale: T.openTemp, cash: T.openCash, vendors: T.openVendors, pay: T.openPay, drafts: T.openDrafts, count: T.openCount, bags: T.openBags, wait: T.openWait, docs: T.openReview };

  // ---------- the card ----------
  let seq = 0, timer = null;
  const cards = new Map();
  const asksOf = (o) => (OPS[o.spec.kind].asks ? OPS[o.spec.kind].asks(o) : []);
  function infoHtml(o) {
    const K = OPS[o.spec.kind];
    return K.info(o) + asksOf(o).map((a) => `<div class="ak-ask"><span>${esc(a.text)}</span><button type="button" class="ak-yes${o.ok[a.k] ? ' on' : ''}" data-op-ok="${a.k}" aria-pressed="${!!o.ok[a.k]}">${esc(o.ok[a.k] ? T.agreed : T.agree)}</button></div>`).join('');
  }
  function actsHtml(o) {
    const K = OPS[o.spec.kind], why = K.check(o), wait = asksOf(o).some((a) => !o.ok[a.k]);
    return (o.msg ? `<p class="ak-bad">${esc(o.msg)}</p>` : why ? `<p class="ak-hint">${esc(why)}</p>` : '') +
      `<div class="ak-row ak-acts"><button type="button" class="ak-do" data-op-go${why || wait || o.st === 'busy' ? ' disabled' : ''}>${esc(o.st === 'busy' ? T.busy : (typeof K.goText === 'function' ? K.goText(o) : K.goText) || T.go)}</button><button type="button" class="ak-no" data-op-no${o.st === 'busy' ? ' disabled' : ''}>${esc(T.no)}</button></div>`;
  }
  // what stays on the card once it is done: the same facts, not the boxes
  function sumHtml(o) {
    const s = o.spec, c = picked(o), a = amountOf(o.f.amount), bits = [];
    if (o.target) return OPS.cancel.body(o);
    if (c) bits.push(kv(o.who.type === 'cat' ? T.pay : T.name, `<span class="notr">${esc(c.name)}</span>`));
    if (s.kind === 'pay' && !c) bits.push(kv(T.name, `<span>${esc(T.owner)}</span>`));
    if (s.kind === 'card') bits.push(OPS.card.rows(o));
    if (s.kind === 'paper') bits.push(OPS.paper.facts(o));
    if (s.kind === 'buyfor') bits.push(OPS.buyfor.paper(o));
    if (s.kind === 'invoice') bits.push(...o.lines.map((l) => `<div>${OPS.invoice.line(l)}</div>`));
    else if (s.kind === 'short') bits.push(...o.lines.filter((l) => !l.from).map((l) => `<p class="ak-kv">${name(itemName(l.it))}</p>`), kv(T.shortTo, `<span class="notr">${esc((o.lists.find(([i]) => i === o.f.to) || [])[1] || '')}</span>`));
    else if (s.kind === 'unshort') bits.push(...o.lines.filter((l) => l.from).map((l) => `<p class="ak-kv">${name(itemName(l.it))}</p>`));
    else if (s.kind === 'barcode') bits.push(...o.lines.map((l, i) => `<p class="ak-kv">${name(l.ar || l.n)} <b dir="ltr">${esc('× ' + o.f['q' + i])}</b> <small dir="ltr">${esc(expShow(o.f['x' + i]))}</small></p>`));
    else if (s.kind === 'fixinv') bits.push(`<p class="ak-kv">${name(o.it ? itemName(o.it) : '#' + s.item)}</p><p class="ak-kv">${name(o.vend)} <b>${num(o.inv.code)}</b></p>`, ['qty', 'disc', 'exp'].includes(s.do) ? OPS.fixinv.info(o) : kv(s.do === 'return' ? T.fixReturn : T.fixUnreturn, s.do === 'return' ? `<span>${esc(qtyText(countOf(o.f.q), countOf(o.f.w), OPS.fixinv.k(OPS.fixinv.at(o))))}</span>` : ''));
    else if (o.lines && s.kind !== 'bag') bits.push(...o.lines.map((l, i) => `<p class="ak-kv">${name(l.it ? (l.it.item_id ? itemName(l.it) : l.name) : l.ar || l.n)} <b dir="ltr">${esc(s.kind === 'po' ? '× ' + o.f['q' + i] : s.kind === 'stock' ? '' : '× ' + (l.q || '') + (l.w ? (l.q ? ' + ' : '') + l.w + '/' + l.k : ''))}</b></p>`));
    if (s.kind === 'bag') bits.push(...o.lines.map((l) => `<p class="ak-kv">${name(itemName(l.it))}</p>`), kv(T.bagTo, `<span class="notr">${esc(OPS.bag.bagName(o, o.f.to))}</span>`));
    if (s.kind === 'sale' || s.kind === 'return') bits.push(kv(T.total, pounds(bill.now(o).total)), c && amountOf(o.f.paid) ? kv(T.paidNow, pounds(amountOf(o.f.paid))) : '');
    if (s.kind === 'transfer') bits.push(kv(T.from, `<span class="notr">${esc(boxOf(o, o.f.from).name)}</span>`), kv(T.to, `<span class="notr">${esc(boxOf(o, o.f.to).name)}</span>`));
    if (s.kind === 'payment' && PB() && (PB().boxOf(o.f.box) || {}).id) bits.push(kv(T.box, `<span>${esc(PB().boxOf(o.f.box).name)}</span>`));
    if (o.f.box && boxOf(o, o.f.box)) bits.push(kv(T.box, `<span class="notr">${esc(boxOf(o, o.f.box).name)}</span>`));
    if (a != null && s.kind !== 'cancel') bits.push(kv(s.kind === 'limit' ? T.newLimit : T.amount, pounds(a)));
    if (s.kind === 'phone') bits.push(kv(T.number, num(o.f.phone)));
    if (s.kind === 'waitlist') bits.push(kv(T.item, `<span class="notr">${esc(o.item ? itemName(o.item) : o.f.name)}</span>`), kv(T.number, num(o.f.phone)));
    if (s.kind === 'note' || s.kind === 'whatsapp' || s.kind === 'message') bits.push(`<p class="ak-said notr" dir="auto">${esc(o.f.text)}</p>`);
    return bits.join('');
  }
  function resHtml(o) {
    const r = o.res, K = OPS[o.spec.kind], b = { robot: ['data-op-robot', T.robotNow, 'ak-go'], undo: ['data-op-undo', o.sure ? T.undoSure : T.undo, 'ak-no'], screen: [`data-op-open="${K.screen}"`, SCREEN[K.screen], 'ak-go'], openTemp: ['data-op-open="tempsale"', T.openTemp, 'ak-go'], resume: ['data-op-resume', T.boxGo, 'ak-go'], stay: ['data-op-stay', T.boxStay, 'ak-no'], again: ['data-op-again', T.again, 'ak-go'], openCash: ['data-op-open="cash"', T.openCash, 'ak-go'] };
    const steps = (r.steps || []).length ? '<ol class="ak-steps ak-walk">' + r.steps.map((x) => `<li class="ak-s-${x.s}"><span>${esc(x.t)}</span></li>`).join('') + '</ol>' : '';
    return `<p class="ak-res ${r.cls || ''}">${esc(r.text)}</p>${steps}${r.note ? `<p class="ak-warn">${esc(r.note)}</p>` : ''}${o.msg ? `<p class="ak-bad">${esc(o.msg)}</p>` : ''}` + ((r.acts || []).length ? `<div class="ak-row ak-acts">${r.acts.map((k) => `<button type="button" class="${b[k][2]}" ${b[k][0]}${o.st === 'busy' ? ' disabled' : ''}>${esc(b[k][1])}</button>`).join('')}</div>` : '');
  }
  function inner(o) {
    const way = OPS[o.spec.kind].way ? OPS[o.spec.kind].way(o) : wayOf(o.spec);
    const head = `<div class="ak-op-h"><b>${esc(titleOf(o.spec))}</b>${way && !o.res && o.st !== 'off' ? `<small>${esc(way)}</small>` : ''}</div>`;
    if (o.st === 'load') return head + `<p class="ak-hint">${esc(T.loading)}</p>`;
    if (o.st === 'bad') return head + `<p class="ak-bad">${esc(o.msg)}</p>`;
    if (o.st === 'off') return head + `<p class="ak-hint">${esc(o.part ? T.leftPart : o.unsure || (o.stale || []).length ? T.leftUnsure : T.dropped)}</p>`;
    if (o.res) return head + sumHtml(o) + resHtml(o);
    if (o.st === 'lost') return head + sumHtml(o) + `<p class="ak-bad">${esc(T.lost)}</p><div class="ak-row ak-acts"><button type="button" class="ak-go" data-op-look>${esc(T.look)}</button><button type="button" class="ak-no" data-op-no>${esc(T.no)}</button></div>`;
    return head + `<div class="ak-op-b">${OPS[o.spec.kind].body(o)}</div><div data-op-info>${infoHtml(o)}</div><div data-op-acts>${actsHtml(o)}</div>`;
  }
  const html = (o) => `<div class="ak-op" data-op="${o.key}">${inner(o)}</div>`;
  const nodeOf = (o) => document.querySelector(`#askPanel .ak-op[data-op="${o.key}"]`);
  function paint(o) {
    const n = nodeOf(o);
    if (!n) return;
    const a = document.activeElement, was = a && n.contains(a), f = was && a.dataset.opF;
    n.innerHTML = inner(o);
    if (!was) return;
    // the box he is in was drawn again: he stays in it; gone = the page is told he left it (the phone hides the question row while he types in a card)
    const b = f && n.querySelector(`[data-op-f="${f}"]`);
    if (b) b.focus({ preventScroll: true }); else n.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }
  // while he types: only what is worked out changes, the box he is in stays
  function live(o) {
    const n = nodeOf(o);
    if (!n) return;
    const i = n.querySelector('[data-op-info]'), a = n.querySelector('[data-op-acts]');
    if (i) i.innerHTML = infoHtml(o);
    if (a) a.innerHTML = actsHtml(o);
    if (OPS[o.spec.kind] === bill) o.lines.forEach((l, k) => {
      const v = TS().view(l), t = n.querySelector(`[data-op-lt="${k}"]`), w = n.querySelector(`[data-op-lw="${k}"]`);
      if (t) t.innerHTML = pounds(v.total);
      if (w) w.textContent = bill.warn(v, o.spec.kind === 'return');
    });
  }
  async function choose(o) {
    const K = OPS[o.spec.kind], c = picked(o), n = (o.turn = (o.turn || 0) + 1);
    Object.assign(o, { ok: {}, recent: [], blind: false, nums: null, req: null, other: false, chat: null, card: null });
    if (!c || !K.picked) return;
    o.st = 'load'; paint(o);
    try { await K.picked(o, c); } catch (e) { if (n === o.turn) { o.st = 'bad'; o.msg = tpl(T.loadFail, errOf(e)); } return; }
    if (n === o.turn) o.st = 'ready';
  }
  // a proposal from an answer → its card (null: nothing we know). A name may arrive late: the card draws itself again when its data is there
  function start(raw, drawn) {
    const spec = parse(raw);
    if (!spec || !db()) return null;
    const o = { key: ++seq, id: uuid(), spec, st: 'load', f: {}, ok: {}, msg: '', res: null };
    cards.set(o.key, o);
    (async () => {
      try { await OPS[spec.kind].load(o); o.st = 'ready'; await choose(o); } catch (e) { o.st = 'bad'; o.msg = e && e.plain ? e.message : tpl(T.loadFail, errOf(e)); }
      paint(o);
      if (drawn) drawn();
    })();
    return o;
  }
  // a photo's card once its invoice is prepared: it turns into that invoice's card, to approve
  async function become(o, raw) {
    Object.assign(o, { spec: parse(raw), st: 'load', f: {}, ok: {}, msg: '', res: null, ids: null, lines: null, ref: '' }); paint(o);
    try { await OPS[o.spec.kind].load(o); o.st = 'ready'; } catch (e) { o.st = 'bad'; o.msg = e && e.plain ? e.message : tpl(T.loadFail, errOf(e)); }
    paint(o);
  }
  // it was done: what the card says from now on
  async function settle(o) {
    const K = OPS[o.spec.kind];
    o.ref = String(o.ref2 || (o.ids ? o.ids.join(',') : K.robot ? o.id : ''));
    o.part = o.unsure = false; o.msg = '';
    if (!o.res) { o.res = { text: K.robot ? T.sent : T.lapWait, cls: 'ok', acts: [] }; o.res = await K.watch(o).catch(() => o.res); }
  }
  async function go(o) {
    const K = OPS[o.spec.kind];
    if (o.st !== 'ready' || o.res || K.check(o) || asksOf(o).some((a) => !o.ok[a.k])) return;
    o.st = 'busy'; o.msg = '';
    let st = 'ready';
    try {
      const p = K.run(o);   // before anything is waited for: WhatsApp opens inside his tap
      paint(o);
      if ((await p) !== false) await settle(o);
    } catch (e) {
      // no answer came back: it may have been done. Where a second press would do it again, the card looks for it first; elsewhere a second press changes the same row
      if (e && e.lost) { o.unsure = true; if (K.find) st = 'lost'; else o.msg = T.tryAgain; }
      else { const why = e && e.plain ? e.message : errOf(e); o.msg = o.part ? tpl(T.part, why || T.failShort) : e && e.plain ? why : why ? tpl(T.fail, why) : T.failShort; }
    }
    o.st = st;
    paint(o);
    if (st === 'lost') return look(o);
    tick();
  }
  // a press whose answer was lost: is it in the system?
  async function look(o) {
    if (o.looking || o.st !== 'lost') return;
    o.looking = true;
    try {
      const there = await OPS[o.spec.kind].find(o);
      if (o.st === 'lost') { if (there) await settle(o); else { o.unsure = false; o.msg = T.notArrived; } o.st = 'ready'; paint(o); }
    } catch (e) { /* the net is still off: the next look */ }
    o.looking = false;
    tick();
  }
  async function leave(o) {
    const K = OPS[o.spec.kind];
    if (o.st === 'lost') await look(o);   // it may be known by now: done = it stays, with its «الغيها»
    if (o.st === 'busy' || o.st === 'off' || o.res) return;
    if (K.leave && o.ids) {
      const back = o.st;
      o.st = 'busy'; paint(o);
      try { await K.leave(o); o.unsure = false; } catch (e) { o.st = back; o.msg = tpl(T.fail, errOf(e)); paint(o); return; }
    }
    o.st = 'off'; paint(o);
  }
  // the result's own buttons
  async function after(o, what) {
    const K = OPS[o.spec.kind];
    if (o.st === 'busy') return;
    o.st = 'busy'; o.msg = ''; paint(o);
    try {
      await K[what](o);
      o.res = K.watch ? await K.watch(o) : { text: T.undone, final: true, acts: [] };
    } catch (e) { o.msg = e && e.plain ? e.message : e && e.why ? e.why : tpl(T.fail, errOf(e)); if (K.watch) o.res = await K.watch(o).catch(() => o.res); }
    o.st = 'ready'; o.sure = false;
    paint(o);
    tick();
  }
  // where the operations got to, every six seconds while the page is on the screen
  function tick() {
    clearTimeout(timer); timer = null;
    const open = [...cards.values()].filter((o) => o.st === 'lost' || (o.res && !o.res.final && OPS[o.spec.kind].watch));
    if (!open.length) return;
    timer = setTimeout(async () => {
      const p = document.getElementById('askPanel');
      if (!document.hidden && p && !p.classList.contains('hidden')) {
        for (const o of open) {
          if (o.st === 'lost') { look(o); continue; }
          if (o.st === 'busy' || o.sure) continue;
          try { const n = await OPS[o.spec.kind].watch(o); if (n.become && o.st !== 'busy') { await become(o, n.become); continue; } if (JSON.stringify(n) !== JSON.stringify(o.res) && o.st !== 'busy') { o.res = n; paint(o); } } catch (e) { /* the next look */ }
        }
      }
      tick();
    }, 6000);
  }
  // ---------- the card read aloud («كلّمني», ar/ask-talk.js; owner 2027-01-02: «ينفّذ كل العمليات … بعد ما يقرا لك العملية وتقول أيوه») ----------
  // What he hears is made from the card itself, never from the brain's words: the name, the amounts, the items and the box that his «نفّذ» would send. Money aloud = only what he
  // said in the order; a total, a balance or an old cost is pointed at («على الشاشة»). A card that cannot be read out whole (many items, a photo, a list of lines, WhatsApp that
  // opens only inside a tap) is null here: it is left to his hand.
  const SAY_MAX = 4;
  const lira = (n) => `${r2(n)} جنيه`;
  const counted = (n, one, two, few) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${one}`);
  const sayQty = (q, w) => [q ? counted(q, 'علبة', 'علبتين', 'علب') : '', w ? counted(w, 'وحدة', 'وحدتين', 'وحدات') : ''].filter(Boolean).join(' و') || 'صفر';
  const sayExp = (x) => (ym(x) ? ` صلاحية شهر ${Number(x.slice(5, 7))} سنة ${x.slice(0, 4)}` : '');
  // a phone number is said digit by digit, whole: a wrong digit is heard
  const sayPhone = (p) => `رقم ${latin(p).replace(/\D/g, '').replace(/^20(?=1\d{9}$)/, '0').split('').join(' ')}`;
  const saidNote = (o) => { const t = String(o.f.note || '').replace(/\s+/g, ' ').trim(); return t ? `. الملاحظة: ${t}` : ''; };
  const few = (l) => l.length > 0 && l.length <= SAY_MAX;
  const named = (l) => l.join('، و');
  const readBill = (o) => {
    if (o.lost || !few(o.lines)) return null;
    const ret = o.spec.kind === 'return', c = picked(o), paid = c && !ret ? amountOf(o.f.paid) : null;
    const lines = o.lines.map((l) => { const v = TS().view(l), w = bill.warn(v, ret); return `${sayQty(v.q, v.w)} ${v.ar || v.name}${sayExp(v.x)}${v.vp && v.p ? ' بـ' + lira(v.p) : ''}${w ? ' (' + hush(w) + ')' : ''}`; });
    const own = o.lines.some((l) => { const p = priceSaid.get(l), v = TS().view(l); return p && !v.vp && Math.abs(p - v.p) > 0.005; });   // he said a price, and the item sells at its card's
    return `${ret ? 'مرتجع' : 'بيعة'} ${c ? (ret ? 'من ' : 'على حساب ') + c.name : 'نقدي'}: ${named(lines)}${paid ? `، ودافع ${lira(paid)}` : ''}${own ? '. السعر اللي على كارت الصنف، مش اللي إنت قلته' : ''}${saidNote(o)}. والإجمالي على الشاشة`;
  };
  const READ = {
    payment(o) { const b = PB() && PB().boxOf(o.f.box); return `دفعة ${lira(amountOf(o.f.amount))} من ${picked(o).name}، ${b && b.id ? 'على ' + b.name : 'نقدي في الدرج'}${saidNote(o)}`; },
    sale: readBill, return: readBill,
    transfer: (o) => `تحويل ${lira(amountOf(o.f.amount))} من ${boxOf(o, o.f.from).name} لـ${boxOf(o, o.f.to).name}`,
    drawdown: (o) => `تنزيل ${lira(amountOf(o.f.amount))} من حساب فارما مول لـ${boxOf(o, o.f.box).name}`,
    pay(o) {
      const a = amountOf(o.f.amount), b = boxOf(o, o.f.box), c = picked(o);
      return `${o.spec.to === 'owner' ? 'مسحوب ليك' : o.spec.to === 'vendor' ? 'دفع لـ' + c.name : 'مصروف ' + c.name} ${lira(a)} من ${b.name}${saidNote(o)}${Number(b.balance) < a ? '. خد بالك: ' + T.lowBox : ''}`;
    },
    stock(o) {
      const on = o.lines.map((l, i) => [l, i]).filter(([, i]) => OPS.stock.diff(o, i));
      if (o.lost || !few(on) || o.lines.some((l) => l.hold)) return null;
      return `ظبط رصيد: ${named(on.map(([l, i]) => `${l.name} يبقى ${sayQty(countOf(o.f['q' + i]), l.k > 1 ? countOf(o.f['w' + i]) : 0)}، والفرق على${sayExp(OPS.stock.batch(o, i).x) || ' اللي من غير صلاحية'}${l.had ? ' (' + T.stockHad + ')' : ''}`))}`;
    },
    po: (o) => (o.lost || !few(o.lines) ? null : `إضافة للطلبية: ${named(o.lines.map((l, i) => `${counted(amountOf(o.f['q' + i]), 'علبة', 'علبتين', 'علب')} ${itemName(l.it)}${l.open ? ` بدل ${money(l.open.qty)}` : ''}`))}`),
    credit: (o) => `${o.spec.on ? 'رجوع الآجل لـ' : 'وقف الآجل لـ'}${picked(o).name}`,
    limit(o) { const a = amountOf(o.f.amount); return `حد ${picked(o).name} يبقى ${a ? lira(a) : 'من غير حد'}${o.req ? '، بدل طلب حد لسه مستني' : ''}`; },
    phone(o) {
      const nm = String(o.f.name || '').trim(), p = root.AskerCustomersLib.intlPhone(o.f.phone), had = (o.nums || []).find((n) => n.phone === p);
      return `حفظ ${sayPhone(o.f.phone)} لـ${picked(o).name}${nm ? ' باسم ' + nm : ''}${had ? (nm && nm !== String(had.contact_name || '').trim() ? '. الرقم متسجل له قبل كده، واسمه هو اللي هيتغيّر' : '. الرقم متسجل له أصلًا') : ''}`;
    },
    note(o) { const t = OPS.note.said(o); return t.length > 220 ? null : `ملاحظة ليك${o.f.place === 'pharmacy' ? ' لما تكون في الصيدلية' : ''}: ${t}`; },
    whatsapp: () => null,
    message(o) { const t = OPS.message.said(o).replace(/\s+/g, ' '); return !o.chat || t.length > 220 || moneyIn(t) ? null : `رسالة لـ${picked(o).name}: ${t}`; },
    bag(o) {
      const there = (l) => String(l.from) === String(o.f.to), go = o.lines.filter((l) => !there(l)), stay = o.lines.filter(there);
      return !few(go) || stay.some((l) => l.move) ? null : `نقل ${named(go.map((l) => itemName(l.it) + (l.move ? ' (بدل نقل تاني مستني)' : '')))} لـ${OPS.bag.bagName(o, o.f.to)}${stay.length ? `. و${named(stay.map((l) => itemName(l.it)))} فيها أصلًا` : ''}`;
    },
    waitlist: (o) => `${o.item ? itemName(o.item) : String(o.f.name).trim()} في الانتظار${String(o.f.person || '').trim() ? ' لـ' + String(o.f.person).trim() : ''}، ${sayPhone(o.f.phone)}، الكمية ${countOf(o.f.qty)}`,
    cancel: (o) => `إلغاء: ${noIcon(o.target.kind)}${o.target.who ? '، ' + noIcon(o.target.who) : ''}${o.target.sum ? '. والمبلغ على الشاشة' : o.target.limit ? '. والحد على الشاشة' : o.target.qty ? `، الكمية ${money(o.target.qty)}` : ''}${o.target.begun ? '. ' + T.typedStays : ''}`,
    invoice(o) {
      const ok = o.lines.filter((l) => l.fine), no = o.lines.length - ok.length;
      return !few(ok) ? null : `موافقة على ${named(ok.map((l) => `فاتورة ${l.r.supplier} رقم ${l.r.doc_no}`))}، والروبوت يدخّلها${no ? `. وفيه ${no} محتاجة ردك ومش هتدخل` : ''}. والإجمالي على الشاشة`;
    },
    short(o) { const l = o.lines.filter((x) => !x.from); return o.lost || !few(l) ? null : `إضافة ${named(l.map((x) => itemName(x.it)))} لنواقص ${(o.lists.find(([i]) => i === o.f.to) || [])[1] || ''}${o.lines.length > l.length ? `. والباقي ناقص أصلًا` : ''}`; },
    unshort(o) { const l = o.lines.filter((x) => x.from); return o.lost || !few(l) ? null : `شيل ${named(l.map((x) => itemName(x.it)))} من النواقص${o.lines.length > l.length ? `. والباقي مش في النواقص` : ''}`; },
    barcode: (o) => (o.lines.length !== o.spec.lines.length || !few(o.lines) ? null : `طباعة ${named(o.lines.map((l, i) => `${o.f['q' + i]} ملصق ${l.ar || l.n}${sayExp(o.f['x' + i])}`))}`),
    fixinv(o) {
      const s = o.spec, l = OPS.fixinv.at(o), x7 = (r) => String(r.x || '').slice(0, 7);
      if (o.all.filter((r) => x7(r) === x7(l)).length > 1) return null;   // twice on the invoice with the same expiry: only his eye tells them apart
      const it = (o.it ? itemName(o.it) : '#' + s.item) + (o.all.length > 1 && s.do !== 'exp' ? ` اللي${sayExp(x7(l)) || ' من غير صلاحية'}` : ''), on = `على فاتورة ${o.vend} رقم ${o.inv.code}`, k = OPS.fixinv.k(l), had = s.do === 'return' && OPS.fixinv.mark(o);
      return s.do === 'qty' ? `كمية ${it} ${on} تبقى ${countOf(o.f.q)} بدل ${Number(l.p) || 0}`
        : s.do === 'disc' ? `خصم ${it} ${on} يبقى ${pctOf(o.f.d)} في المية`
        : s.do === 'exp' ? `${it} ${on} تبقى${sayExp(OPS.fixinv.newExp(o))} بدل${sayExp(x7(l))}${OPS.fixinv.newExp(o) < stamp().slice(0, 7) ? '. والجديدة منتهية' : ''}`
        : s.do === 'return' ? `${sayQty(countOf(o.f.q), k > 1 ? countOf(o.f.w) : 0)} ${it} مرتجع ${on}${had ? '، بدل المرتجع المتعلّم قبلها' : ''}` : `شيل علامة المرتجع من ${it} ${on}`;
    },
    paper: () => null, buyfor: () => null,
    card(o) {
      const E = CE(), c = o.card, s = o.spec;
      if (!few(c.pair) || c.waits || c.pair.some(([f]) => ![s.set, s.add, s.del].some((x) => f in x) || ['tel', 'refs', 'gen', 'comp'].includes(E.FIELDS[s.who][f][1]))) return null;
      return `${noIcon(E.TITLE[s.who])} ${picked(o).name}: ${named(c.pair.map(([f, [, b]]) => `${E.label(s.who, f)} ${E.FIELDS[s.who][f][1] === 'tick' ? (b ? 'تتفعّل' : 'تتلغي') : 'يبقى ' + E.show(s.who, f, b, c.names)}`))}${c.ask ? '. ' + (o.f.way === 'copy' ? 'بكارت جديد، والقديم يفضل بسعره' : 'على نفس الكارت') : ''}`;
    },
  };
  // the same operation again with something changed in it, or another one? The same people; with no people, an item in common; with neither, the same kind
  function same(a, b) {
    const p = a.spec, q = b.spec, who = (s) => [...(s.customers || []), ...(s.vendors || []), ...(s.party || []), ...(s.kind === 'card' ? s.ids : [])], its = (s) => [...(s.items || []), ...(s.item ? [s.item] : []), ...(s.lines || []).map((l) => l.i), ...(s.kind === 'cancel' ? [`${s.what}:${s.id}`] : s.kind === 'invoice' ? s.ids : [])];
    const meet = (x, y) => (x.length || y.length ? x.some((i) => y.includes(i)) : null), on = meet(who(p), who(q));
    return p.kind === q.kind && p.who === q.who && p.do === q.do && (p.kind !== 'pay' || p.to === q.to) && (on ?? meet(its(p), its(q)) ?? p.kind !== 'note');
  }
  // where the card stands, for the voice: s = wait | off | bad | done | lost | pick | miss | hand | ask | go; read = the whole operation in words ('' when it is his hand's)
  function spoken(o) {
    const K = OPS[o.spec.kind];
    if (o.st === 'load' || o.st === 'busy') return { s: 'wait' };
    if (o.st === 'off') return { s: 'off' };
    if (o.st === 'bad') return { s: 'bad', say: hush(o.msg) };
    if (o.res) return { s: 'done', say: hush(o.res.text) };
    if (o.st === 'lost') return { s: 'lost', say: T.lost };
    if (o.who && !picked(o)) return { s: 'pick', say: o.who.type.startsWith('vendor') ? T.whoVendor : o.who.type === 'item' ? T.whoItem : o.who.type === 'cat' ? T.whoCat : T.who, names: o.who.list.map((p) => ({ id: p.id, name: p.name })) };
    const why = K.check(o);
    if (why) return { s: 'miss', say: hush(why) };
    const read = READ[o.spec.kind](o);
    if (!read) return { s: 'hand' };
    const a = asksOf(o).find((x) => !o.ok[x.k]);
    return a ? { s: 'ask', k: a.k, say: hush(a.text), read } : { s: 'go', read };
  }
  // his «أيوه»: only to the very card that was read to him. What is on it now is read again and must be the same words, or nothing is done
  async function press(o, read) {
    const now = spoken(o);
    if (now.s !== 'go' || now.read !== read) return { s: 'changed' };
    await go(o);
    for (let n = 0; n < 40 && (o.st === 'busy' || o.looking); n++) await new Promise((r) => setTimeout(r, 500));
    return o.st === 'busy' ? { s: 'wait' } : o.res || o.st === 'lost' || asksOf(o).some((a) => !o.ok[a.k]) ? spoken(o) : { s: 'fail', say: hush(o.msg || T.failShort), again: [T.notArrived, T.tryAgain].includes(o.msg) };   // again = the net cut it: the same card is pressed again, and it cannot be done twice
  }
  function agree(o, k, read) { const now = spoken(o); if (now.s !== 'ask' || now.k !== k || now.read !== read) return false; o.ok[k] = true; live(o); return true; }
  async function pickOne(o, id) {
    if (o.st !== 'ready' || o.res || !o.who || !o.who.list.some((p) => p.id === id) || id === o.who.pick) return;
    o.who.pick = id; o.msg = ''; if (['card', 'limit'].includes(o.spec.kind)) OPS[o.spec.kind].set(o); await choose(o); paint(o);
  }
  const cardAt = (e) => { const n = e.target.closest && e.target.closest('.ak-op[data-op]'); return n ? cards.get(Number(n.dataset.op)) || null : null; };
  function typed(e) {
    const o = cardAt(e), t = e.target.closest('[data-op-f]');
    if (!o || !t || o.st !== 'ready' || o.res) return;
    const K = OPS[o.spec.kind], f = t.dataset.opF;
    if (o.f[f] === t.value) return;
    o.f[f] = t.value; o.ok = {}; o.msg = ''; o.again = false; o.other = false;   // a changed number is a new thing to agree to
    if (K.set) K.set(o, f, t.value);
    if (K.redraw && K.redraw(f, o)) paint(o); else live(o);
  }
  async function clicked(e) {
    const o = cardAt(e), b = e.target.closest('button');
    if (!o || !b || b.disabled) return;
    const d = b.dataset;
    if ('opGo' in d) return go(o);
    if ('opNo' in d) return leave(o);
    if ('opLook' in d) return look(o);
    if (d.opPick) return pickOne(o, Number(d.opPick));
    if ((d.opOk || d.opDrop) && (o.st !== 'ready' || o.res)) return;   // it is being done: nothing on it changes now
    if (d.opOk) { o.ok[d.opOk] = !o.ok[d.opOk]; live(o); return; }
    if (d.opDrop) {
      // the lines after it move up, and so do their boxes
      const i = Number(d.opDrop), n = o.lines.length, keep = {};
      for (const k of Object.keys(o.f)) { const m = /^([a-z])(\d+)$/.exec(k); if (!m) keep[k] = o.f[k]; else if (+m[2] < i) keep[k] = o.f[k]; else if (+m[2] > i && +m[2] < n) keep[m[1] + (m[2] - 1)] = o.f[k]; }
      o.lines.splice(i, 1); o.f = keep; o.ok = {}; paint(o); return;
    }
    if (d.opBox) { if (o.st === 'ready' && !o.res && o.f.box !== d.opBox) { o.f.box = d.opBox; o.ok = {}; o.msg = ''; paint(o); } return; }
    if ('opRobot' in d) return after(o, 'robot');
    if ('opResume' in d) return after(o, 'resume');
    if ('opStay' in d) return after(o, 'stay');
    if ('opAgain' in d) return after(o, 'again');
    if ('opUndo' in d) { if (!o.sure) { o.sure = true; paint(o); setTimeout(() => { if (o.sure && o.st !== 'busy') { o.sure = false; paint(o); } }, 5000); return; } return after(o, 'undo'); }
    if (d.opOpen) root.AskerApp?.showTab?.(d.opOpen);
  }
  function bind(panel) { panel.addEventListener('input', typed); panel.addEventListener('change', typed); panel.addEventListener('click', clicked); }
  function clear() { clearTimeout(timer); timer = null; cards.clear(); }
  root.AskerAskOps = { start, html, at: nodeOf, bind, clear, tick, spoken, press, agree, same, pick: pickOne, drop: leave, dropRound: (review) => OPS.buyfor.orphans(review), note: () => cardsNote([...cards.values()].filter((o) => o.st !== 'load' && o.st !== 'bad')) };
})(typeof window === 'undefined' ? globalThis : window);
