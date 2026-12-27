# أجزا (2026-12-27): نقل stage ← الدفتر بعد pharmafly-to-stage.sql، والمقارنة بفارما فلاي، والفحص الذاتي. جزء واحد بيستعمله
# refresh-books.ps1 (اللاب) وnew-book.ps1 بتاع نسخة التسطيب (agza\setup). بيتقرا بـ «.» بعد books.ps1، والقاعدة الجديدة في $Next.
# بيسيب $dataAt (آخر حركة في النسخة) و$json (المقارنة).
# 5ب) النقل. (الـ SQL في متغير بعلامة ' : علامات " جوه $(...) جوه "..." بتتقطع في PowerShell 5.1)
$q = 'select to_char(max("ztime"), ''YYYY-MM-DD HH24:MI:SS'') from pf_raw."posTickets" where "ztime" < now() + interval ''1 day'''
$dataAt = "$(Invoke-Sql $Next $q)".Trim()
if (-not $dataAt) { throw 'نسخة فارما فلاي مفيهاش تذاكر' }
Log "آخر حركة في النسخة: $dataAt"
Invoke-Sql $Next "select ph.import_history('pharmafly $dataAt', least(now(), timestamp '$dataAt' + interval '1 hour'))" | Out-Null
$cashJson = "$(Invoke-Sql $Next "select ph.import_cash_history(least(now(), timestamp '$dataAt' + interval '1 hour'))")"
$cash = $cashJson | ConvertFrom-Json
$law = "$(Invoke-Sql $Next "select ph.import_cost_points()")" | ConvertFrom-Json
$links = "$(Invoke-Sql $Next "select ph.import_return_links()")" | ConvertFrom-Json
$rules = "$(Invoke-Sql $Next "select ph.import_sale_rules()")" | ConvertFrom-Json
$cards = "$(Invoke-Sql $Next "select ph.import_card_extras()")" | ConvertFrom-Json
$cdisc = "$(Invoke-Sql $Next "select ph.import_customer_discounts()")" | ConvertFrom-Json
$ccash = "$(Invoke-Sql $Next "select ph.import_cash_customers()")" | ConvertFrom-Json
$ccov = "$(Invoke-Sql $Next "select ph.import_customer_coverage()")" | ConvertFrom-Json
$chd = "$(Invoke-Sql $Next "select ph.import_hd_customers()")" | ConvertFrom-Json
$cpat = "$(Invoke-Sql $Next "select ph.import_patient_customers()")" | ConvertFrom-Json
$cws = "$(Invoke-Sql $Next "select ph.import_wholesale_customers()")" | ConvertFrom-Json
$csubs = "$(Invoke-Sql $Next "select ph.import_customer_subs()")" | ConvertFrom-Json
Invoke-PsqlFile $Next (Join-Path $Agza 'import\landlines.sql')
$insts = "$(Invoke-Sql $Next "select ph.import_installments()")" | ConvertFrom-Json
$cashx = "$(Invoke-Sql $Next "select ph.import_cash_extras()")" | ConvertFrom-Json
$flags = "$(Invoke-Sql $Next "select ph.import_item_flags()")" | ConvertFrom-Json
$card = "$(Invoke-Sql $Next "select ph.import_item_card()")" | ConvertFrom-Json
$iws = "$(Invoke-Sql $Next "select ph.import_item_wholesale()")" | ConvertFrom-Json
$gaps = "$(Invoke-Sql $Next "select ph.import_ticket_gaps()")" | ConvertFrom-Json
$quick = "$(Invoke-Sql $Next "select ph.import_quick_items()")" | ConvertFrom-Json
$sci = "$(Invoke-Sql $Next "select ph.import_sci_names()")" | ConvertFrom-Json
$ingr = Import-IngredientLines $Next
$groups = "$(Invoke-Sql $Next "select ph.import_item_groups()")" | ConvertFrom-Json
$tools = "$(Invoke-Sql $Next "select ph.import_tools()")" | ConvertFrom-Json
$counted = "$(Invoke-Sql $Next "select ph.import_last_counted()")" | ConvertFrom-Json
$staffCards = "$(Invoke-Sql $Next "select ph.import_staff_cards()")" | ConvertFrom-Json
$pins = "$(Invoke-Sql $Next "select ph.import_sale_pins()")" | ConvertFrom-Json
$rdates = "$(Invoke-Sql $Next "select ph.import_reorder_dates()")" | ConvertFrom-Json
$exch = "$(Invoke-Sql $Next "select ph.import_exchanges()")" | ConvertFrom-Json
$manu = "$(Invoke-Sql $Next "select ph.import_manufacture()")" | ConvertFrom-Json
$pnlx = "$(Invoke-Sql $Next "select ph.import_pnl_extras()")" | ConvertFrom-Json
$prices = "$(Invoke-Sql $Next "select ph.import_price_history()")" | ConvertFrom-Json
$vat = "$(Invoke-Sql $Next "select ph.import_vat()")" | ConvertFrom-Json
$pextra = "$(Invoke-Sql $Next "select ph.import_purchase_extras()")" | ConvertFrom-Json
# «تغيير كود هذا الصنف» اتعمل في أجزا: الأصناف رجعت من النقل بأكواد فارما فلاي، فاستخدامات الأدوية ترجع لكودها والسجل يتقفل
$recode = "$(Invoke-Sql $Next "select ph.item_codes_after_rebuild()")" | ConvertFrom-Json
if ($recode -and [int]$recode.changes -gt 0) { Log ('تغيير أكواد الأصناف: {0} تغيير رجع لكود فارما فلاي ({1} استخدام دوا اتنقل معاه)' -f $recode.changes, $recode.usages) }
# «محاولة تعديل الأرصدة السالبة آليا»: فارما فلاي بيعملها وهو بيقفل (NegativeItemsAdjustmentOnExit)، والنسخة بتتاخد قبل القفل،
# فتواريخ الصلاحية اللي رصيدها سالب من بيع آخر يوم بتتظبط هنا بنفس قاعدته (بعد المطابقة، وإجمالي الصنف مابيتغيرش)
$neg = "$(Invoke-Sql $Next "select ph.fix_negative_expiry_run(null, least(now(), timestamp '$dataAt' + interval '1 hour'), 'pharmafly')")" | ConvertFrom-Json
Log ('النقل خلص (الخزن: {0} خزنة، {1} حركة، {2} مصروف؛ قانون التكلفة: {3} من {4} سطر بيع ليهم شرا قبلهم؛ قواعد البيع: {5} صنف سعره متغيّر، {6} محتوى كارت، البيع بالسالب {7})' -f $cash.accounts, $cash.moves, $cash.expenses, $law.with_law_cost, $law.lines, $rules.variable_price, $rules.contents, $rules.allow_negative_stock)
Log ('المرتجع للمورد: {0} من {1} مرتجع مربوط بفاتورة الشرا بتاعته (علامة فارما فلاي على السطر)' -f $links.linked, $links.returns)
Log ('الكروت: {0} مورد و{1} عميل متشالين، {2} صنف ليه مورد، {3} مستند مورد مسدد' -f $cards.suppliers_off, $cards.customers_off, $cards.items_with_supplier, $cards.settled_docs)
Log ('خصم العملاء: {0} عميل على كارته «نسبة الخصم الممنوحة للعميل» ({1} نسبة غلط اتسابت)' -f $cdisc.with_discount, $cdisc.skipped)
Log ('العملاء النقدي: {0} كارت ({1} شغال)، {2} عميل ليه مدينة' -f $ccash.cash, $ccash.cash_active, $ccash.with_city)
Log ('نسبة التحمل والدمغة: {0} عميل عليه نسبة تحمل، {1} نسبته متغيرة، {2} عليه قيمة ثابتة لكل مبيعة، {3} اتساب (رقم برا الحدود)' -f $ccov.coverage, $ccov.variable, $ccov.fee, $ccov.skipped)
Log ('عملاء التوصيل: {0} كارت ({1} مسموح له يشتري نقدي)، {2} عميل ليه عنوان مفصّل (مبنى / شارع / دور / شقة)' -f $chd.hd, $chd.hd_cash, $chd.with_address)
Log ('عملاء المستشفى: {0} كارت ({1} بسنة الميلاد)' -f $cpat.patients, $cpat.with_birth)
Log ('عملاء الجملة: {0} كارت ({1} بنوع تسعير غير الجمهور، {2} عليه ضريبة مبيعات)' -f $cws.wholesale, $cws.priced, $cws.taxed)
Log ('خصم الجملة / الموزع في كارت الصنف: {0} / {1} صنف' -f $iws.wholesale, $iws.dist)
Log ('العملاء التابعين: {0} كارت عليه «تطبيق أعضاء تابعون»، {1} موظف في القوايم، {2} فاتورة عليها موظف' -f $csubs.cards, $csubs.subs, $csubs.sales)
Log ('جدولة المديونية: {0} قسط ({1} لسه ماتحصّلش)، {2} اتساب (عميل مش موجود أو قيمة صفر)' -f $insts.installments, $insts.open, $insts.skipped)
Log ('النقدية: {0} خزنة بداية متخبية، {1} فاتورة عميل متحصّلة، {2} تذكرة توصيل طلبات' -f $cashx.hidden_accounts, $cashx.settled_sales, $cashx.delivery_sales)
Log ('النواقص: {0} صنف «نواقص عامة» و{1} «كل الشركات» و{2} في حقائب و{3} ليه حد طلب' -f $flags.reorder_general, $flags.reorder_visible, $flags.bags, $flags.min_stock)
Log ('كارت الصنف: {0} ليه رف/درج، {1} ليه أقصى حد، {2} ليه حجم طلب، {3} ليه تنبيه صلاحية، {4} محظور بيعه، {5} ليه اسم قديم' -f $card.rack, $card.max_stock, $card.order_size, $card.expiry_alert, $card.sale_blocked, $card.name_old)
Log ('فجوات الترقيم: {0} تذكرة فارما فلاي ضاعت قبل الحفظ ({1} فجوة)' -f $gaps.missing, $gaps.gaps)
Log ('الأصناف سريعة البيع: {0} زرار ({1} اتسابوا)' -f $quick.quick, $quick.skipped)
Log ('بدائل الأصناف: {0} اسم علمى على {1} صنف ({2} اتسابوا)' -f $sci.names, $sci.items, $sci.skipped)
if ($ingr) { Log ('بدائل من المواد الفعالة في السيستم: {0} مجموعة على {1} صنف ({2} متأكد، {3} اتأكد)؛ اتساب {4} عنده اسم علمي من فارما فلاي و{5} مش في الدفتر و{6} من غير مادة فعالة' -f $ingr.names, $ingr.items, $ingr.sure, $ingr.unsure, $ingr.has_pharmafly_names, $ingr.not_in_books, $ingr.blank) } else { Log 'بدائل من المواد الفعالة في السيستم: مفيش ملف فاتساب' }
Log ('التصنيفات: {0} أساسي و{1} فرعي' -f $groups.main, $groups.sub)
Log ('أدوات: {0} مذكرة، {1} مهمة مفتوحة، {2} اسم في دليل التليفونات' -f $tools.notes, $tools.tasks_open, $tools.phones)
Log ('الجرد: {0} صنف ليه تاريخ آخر جرد' -f $counted.last_counted)
Log ('الموظفين: {0} كارت موظف، {1} مندوب توصيل، {2} نوع وظيفة' -f $staffCards.employees, $staffCards.delivery, $staffCards.job_types)
Log ('رقم التعريف: {0} فاتورة و{1} مرتجع باسم موظف ({2} تذكرة كارتها مش موجود)' -f $pins.sales, $pins.returns, $pins.unknown)
Log ('النواقص: «ناقص من» اتظبط لـ {0} صنف، و«آخر وقت طلب» لـ {1} صنف' -f $rdates.reorder_at, $rdates.last_order)
Log ('تبادل البضائع: {0} عملية، {1} مستند ({2} سطر صنفه مش موجود)' -f $exch.operations, $exch.docs, $exch.lines_skipped)
Log ('التصنيع: {0} صنف بيتصنع ({1} سطر وصفة)، {2} مادة خام، {3} أمر تشغيل و{4} سطر ({5} سطر اتساب)' -f $manu.manufactured, $manu.recipes, $manu.raw_material, $manu.orders, $manu.lines, $manu.lines_skipped)
Log ('المكسب والخسارة: {0} بند برّه «حساب ربح وخسارة»، {1} فترة مالية، الشغالة من {2}' -f $pnlx.heads_off_pnl, $pnlx.periods, $pnlx.open_since)
Log ('سجل الأسعار: {0} تغيير سعر من كارت الصنف' -f $prices.changes)
Log ('ضريبة القيمة المضافة: {0} نوع، {1} صنف عليه ضريبة، {2} سطر شرا و{3} فاتورة عليها ضريبة، {4} عليها «1% ضريبة»' -f $vat.types, $vat.items, $vat.lines, $vat.invoices, $vat.one_pct)
Log ('فواتير الشرا: {0} سطر عليه «رقم التشغيلة»، {1} فاتورة عليها «رقم المنشأة»، {2} عليها «خصم اضافى» و{3} «تكاليف اضافية»، {4} «بحساب سعر التكلفة»' -f $pextra.patches, $pextra.ref2, $pextra.extra_discount, $pextra.extra_charge, $pextra.cost_mode)
Log ('الأرصدة السالبة: {0} تاريخ صلاحية رصيده سالب، {1} اتظبط زي فارما فلاي عند الخروج' -f $neg.negative, $neg.fixed)

# 6) المقارنة بفارما فلاي (قبل ما pf_raw تتمسح) + تقرير
$json = "$(Invoke-Sql $Next "select ph.compare_with_pharmafly(timestamp '$dataAt')")"
$cmp = $json | ConvertFrom-Json
& (Join-Path $PSScriptRoot 'compare-report.ps1') -Json $json -DataAt $dataAt -OutDir $Reports | Out-Null
Log ('المقارنة: التاريخ لوحده ماوصلش في {0} صنف و{1} عميل و{2} خزنة (النقل سوّاهم)، الموردين مختلفين {3}، الخزن مختلفة {4}' -f $cmp.stock.fixed_from_history, $cmp.customers.fixed_from_history, $cmp.cash.fixed_from_history, $cmp.suppliers.differ, $cmp.cash.differ)

# 7) الفحص الذاتي، وشيل النسخة الخام
$bad = "$(Invoke-Sql $Next "select check_name from ph.health_run() where not ok")".Trim()
if ($bad) { Log ('الفحص الذاتي: ' + ($bad -replace "`r?`n", '، ')) } else { Log 'الفحص الذاتي سليم' }
