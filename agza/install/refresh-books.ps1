<#
  أجزا (2026-12-06): تحديث دفتر التجربة على اللاب من نسخة فارما فلاي اللي على اللاب (PharmaYaqez_Live، للقراية بس).
  بيبني قاعدة جديدة (asker_next) من الصفر: الجداول، اليوزرات من القاعدة الحالية، نقل كل التاريخ، المقارنة بفارما فلاي،
  وبعدين يبدّلها مكان القاعدة الحالية في عملية واحدة (يا الاتنين يتغيروا يا ولا واحد)، والقديمة بتفضل asker_prev لحد التحديث الجاي.
  لو أي خطوة فشلت: القاعدة الحالية زي ما هي، والسبب في اللوج وفي «عن البرنامج». ولو التبديل اتقطع في النص (النور قطع)، أول
  التحديث الجاي بيرجّع asker_prev مكانها.
  بيشتغل لوحده كل ليلة (PharmaYaqez_Agza_Nightly)، ومن زرار «حدّث الداتا دلوقتي» (watch-books.ps1 بيشغّله).
  مابيكتبش في فارما فلاي ولا في SQL Server خالص. وهو شغال بيمسك قفل الهَب (Hub\out\.lock) وقت النسخ بس (دقيقة أو اتنين)، فتحديث
  السيستم اللي كل 10 دقايق بيستنى دورة واحدة بالكتير ومابيتقاطعوش أبدًا.
#>
param(
  [string]$Requests = '',   # أرقام طلبات «حدّث دلوقتي» اللي التحديث ده بيخدمها: «12,13» (watch-books.ps1)
  [string]$From = ''        # للتجربة بإيدي بس: «import» = يكمّل من النقل على asker_next اللي فضلت من مرة فشلت بعد الربط
)
$ReqIds = @($Requests -split '[,\s]+' | Where-Object { $_ -match '^\d+$' })
. (Join-Path $PSScriptRoot 'books.ps1')
$t0 = Get-Date
$Next = 'asker_next'; $Cur = 'asker'; $Prev = 'asker_prev'
$HubLock = 'D:\pharmayaqez\Hub\out\.lock'

# تحديث واحد بس في نفس الوقت (watch-books.ps1 بيشوف القفل ده كمان)
$lockFile = Join-Path $Root 'agza-refresh.lock'
try { $myLock = [IO.File]::Open($lockFile, 'OpenOrCreate', 'ReadWrite', 'None') }
catch { Log 'تحديث تاني شغال دلوقتي: خرجت'; exit 3 }

try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch {}

function Get-DbExists([string]$db) { "$(Invoke-Sql 'postgres' "select count(*) from pg_database where datname = '$db'")".Trim() -eq '1' }
function Close-Db([string]$db) {
  Invoke-Sql 'postgres' "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$db' and pid <> pg_backend_pid()" | Out-Null
}
# الدفتر الحالي اتشال والقديم موجود (تبديل اتقطع قبل كده): القديم يرجع مكانه
function Repair-Books {
  if (-not (Get-DbExists $Cur) -and (Get-DbExists $Prev)) {
    Invoke-Sql 'postgres' "alter database $Prev rename to $Cur;`nalter database $Cur with allow_connections true;" | Out-Null
    Log 'الدفتر الحالي كان ناقص: رجّعت اللي قبله مكانه'
  }
  if (Get-DbExists $Cur) { Invoke-Sql 'postgres' "alter database $Cur with allow_connections true" | Out-Null }
}
function Mark-Failed([string]$why) {
  if (-not $ReqIds.Count -or -not (Get-DbExists $Cur)) { return }
  $ids = ($ReqIds | ForEach-Object { [long]$_ }) -join ','
  $msg = ('فشل: ' + $why); if ($msg.Length -gt 300) { $msg = $msg.Substring(0, 300) + '…' }
  try { Invoke-Sql $Cur ("update ph.refresh_requests set done_at = now(), result = '" + $msg.Replace("'", "''") + "' where id in ($ids) and done_at is null") | Out-Null } catch {}
}

$swapped = $false
try {
  Log '— تحديث الدفتر من نسخة فارما فلاي اللي على اللاب —'
  Start-Postgres
  Repair-Books
  $src = $(if (Get-DbExists $Cur) { $Cur } elseif (Get-DbExists $Prev) { $Prev } else { '' })   # اليوزرات واسم الصيدلية من هنا

  if ($From -eq 'import') {
    if (-not (Get-DbExists $Next)) { throw "مفيش $Next أكمّل منها" }
    Log "بكمّل من النقل على $Next"
  } else {
    # 1) قاعدة جديدة فاضية + الجداول + التعديلات
    if (Get-DbExists $Next) { Invoke-Sql 'postgres' "drop database $Next with (force)" | Out-Null }
    Invoke-Sql 'postgres' "create database $Next" | Out-Null
    foreach ($f in (Get-ChildItem (Join-Path $Agza 'db') -Filter '*.sql' | Where-Object { $_.Name -match '^\d\d-' } | Sort-Object Name)) { Invoke-PsqlFile $Next $f.FullName }
    Invoke-Migrations $Next
    Log 'الجداول جاهزة'

    # 2) إعدادات الصيدلية. سر التوكن من ملفات الأسرار في ملف مؤقت بيتمسح على طول، والغلط هنا رسالته ثابتة (psql بيطبع السطر الغلط)
    $name = 'صيدلية عسكر'
    if ($src) { try { $n = "$(Invoke-Sql $src 'select pharmacy_name from ph.settings limit 1')".Trim(); if ($n) { $name = $n } } catch {} }
    $jwt = (Get-Content (Join-Path $Secrets 'jwt_secret.txt') -Raw).Trim()
    $tmp = Join-Path $Secrets ('init-' + $PID + '.tmp.sql')
    try {
      [IO.File]::WriteAllText($tmp, @"
insert into auth.config values ('jwt_secret', '$($jwt.Replace("'", "''"))');
insert into ph.settings (pharmacy_name) values ('$($name.Replace("'", "''"))');
insert into ph.branches (name) values ('الفرع الرئيسي');
insert into ph.cash_accounts (branch_id, name, kind) values (1, 'درج 1', 'drawer'), (1, 'الخزنة', 'safe'), (1, 'فيزا', 'bank'), (1, 'محفظة', 'wallet');
insert into ph.payment_methods values ('cash', 'كاش', 1), ('card', 'فيزا', 3), ('wallet', 'محفظة', 4), ('instapay', 'InstaPay', 4), ('credit', 'آجل', null);
"@, $utf8NoBom)
      try { Invoke-PsqlFile $Next $tmp } catch { throw 'إعدادات الصيدلية مااتكتبتش في الدفتر الجديد' }
    } finally { Remove-Item $tmp -ErrorAction SilentlyContinue; $jwt = $null }
    # «اعدادات فلاى» (أماكن النسخ الاحتياطي ومعادها، الإيصال، حدود الخصم …) مالهاش أصل في فارما فلاي: بتتنقل من الدفتر الحالي زي ما هي.
    # كانت بترجع للقيم الأولى مع كل «حدّث الداتا»، والنسخ اللي كل كام ساعة يقف من غير كلمة. (اللي ليه أصل بيتكتب بعد كده من النقل،
    # وhandover_account رقم خزنة: النقل بيحطه)
    if ($src) {
      $cfg = "$(Invoke-Sql $src "select to_jsonb(s) - 'id' - 'import_mode' - 'handover_account' - 'updated_at' from ph.settings s where s.id = 1")".Trim()
      if ($cfg) {
        $sql = @'
do $do$
declare j jsonb := $cfg$__CFG__$cfg$::jsonb;
begin
  execute (select format('update ph.settings t set (%s) = (select %s from jsonb_populate_record(t, $1) r) where t.id = 1',
                         string_agg(quote_ident(c.column_name), ', '), string_agg('r.' || quote_ident(c.column_name), ', '))
           from information_schema.columns c where c.table_schema = 'ph' and c.table_name = 'settings' and j ? c.column_name) using j;
end $do$;
'@
        try { Invoke-Sql $Next $sql.Replace('__CFG__', $cfg) | Out-Null; Log 'إعدادات البرنامج اتنقلت من الدفتر الحالي' }
        catch { throw ('إعدادات البرنامج مااتنقلتش من الدفتر الحالي: ' + $_.Exception.Message) }
      }
    }

    # 3) اليوزرات زي ما هي (كلمات السر متشفرة). الغلط هنا رسالته ثابتة: psql ممكن يطبع الصف (فيه الكلمة المتشفرة)
    if ($src) {
      $dump = Join-Path $Secrets ('users-' + $PID + '.tmp.sql')
      try {
        # سجل الدخول والخروج (ph.login_log، «تقرير الدخول والخروج») بيتنقل معاهم، واستخدامات الأدوية اللي اتكتبت من فاتورة البيع (ph.item_usages،
        # مالهاش أصل في فارما فلاي)، وسجل «تغيير كود هذا الصنف» (ph.item_code_changes: مين غيّر إيه، والاستخدامات بترجع بيه لكود فارما فلاي
        # بعد النقل تحت). «تسجيلات الشاشة» وإعدادها (ph.screen_recs، ph.screen_rec_config) كمان. لو الدفتر الحالي لسه مالوش جدول منهم،
        # pg_dump بيكمّل باللي موجود
        $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $src --data-only --table=auth.users --table=ph.staff --table=ph.login_log --table=ph.item_usages --table=ph.item_code_changes --table=ph.screen_recs --table=ph.screen_rec_config -f " + (Q $dump))
        if ($r.Code -ne 0) { throw 'اليوزرات مااتنسختش من الدفتر الحالي' }
        try { Invoke-PsqlFile $Next $dump } catch { throw 'اليوزرات مادخلتش الدفتر الجديد' }
      } finally { Remove-Item $dump -ErrorAction SilentlyContinue }
      if ("$(Invoke-Sql $Next "select to_regclass('ph.login_log') is not null")".Trim() -eq 't') {
        Invoke-Sql $Next "select setval(pg_get_serial_sequence('ph.login_log', 'id'), coalesce((select max(id) from ph.login_log), 0) + 1, false)" | Out-Null
      }
    }
    Invoke-Sql $Next "update ph.staff set name = replace(name, 'د. ', 'م. ') where name like 'د. طاهر%'" | Out-Null
    $users = "$(Invoke-Sql $Next 'select count(*) from auth.users')".Trim()
    Log "اليوزرات: $users"
    if ($users -eq '0') { Log 'تنبيه: مفيش يوزر: الدخول هيحتاج أول يوزر (auth.bootstrap_owner)' }

    # 4) نسخ جداول فارما فلاي (وقفل الهَب ماسكه عشان الاستعادة اللي كل 10 دقايق ماتبدأش في النص)
    $hub = $null
    $until = (Get-Date).AddMinutes(25)
    while (-not $hub) {
      try { $hub = [IO.File]::Open($HubLock, 'OpenOrCreate', 'ReadWrite', 'None') }
      catch {
        if ((Get-Date) -gt $until) { throw 'تحديث السيستم (الهَب) فضل شغال 25 دقيقة: هحاول المرة الجاية' }
        Start-Sleep -Seconds 15
      }
    }
    try {
      Log 'بنسخ جداول فارما فلاي…'
      $r = Invoke-Exe 'powershell.exe' ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File ' + (Q (Join-Path $Agza 'import\copy-pharmafly.ps1')) +
        ' -PgBin ' + (Q $PgBin) + " -PgPort $PgPort -PgDb $Next")
      $lines = @($r.Out -split "`r?`n" | Where-Object { $_ })
      foreach ($l in ($lines | Where-Object { $_ -match '^(FAIL|copied)' })) { Log $l }
      if ($r.Code -ne 0) { throw ('النسخ من فارما فلاي فشل: ' + ((@($lines | Select-Object -Last 2) + $r.Err.Trim()) -join ' | ')) }
    } finally { $hub.Close() }

    # 5) الربط (pf_raw → stage)
    Invoke-PsqlFile $Next (Join-Path $Agza 'import\pharmafly-to-stage.sql')
  }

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
  & (Join-Path $PSScriptRoot 'compare-report.ps1') -Json $json -DataAt $dataAt | Out-Null
  Log ('المقارنة: التاريخ لوحده ماوصلش في {0} صنف و{1} عميل و{2} خزنة (النقل سوّاهم)، الموردين مختلفين {3}، الخزن مختلفة {4}' -f $cmp.stock.fixed_from_history, $cmp.customers.fixed_from_history, $cmp.cash.fixed_from_history, $cmp.suppliers.differ, $cmp.cash.differ)

  # 7) الفحص الذاتي، وشيل النسخة الخام
  $bad = "$(Invoke-Sql $Next "select check_name from ph.health_run() where not ok")".Trim()
  if ($bad) { Log ('الفحص الذاتي: ' + ($bad -replace "`r?`n", '، ')) } else { Log 'الفحص الذاتي سليم' }
  Invoke-Sql $Next 'drop schema pf_raw cascade' | Out-Null
  Invoke-Sql $Next 'vacuum analyze' | Out-Null

  # 8) التبديل
  # (أ) قبل ما الـ API يقف: مسح الليلة اللي قبلها (بياخد وقت)، ولو الحالي موجود بس (asker_prev عمرها ماتتمسح والحالي ناقص)
  if ((Get-DbExists $Prev) -and (Get-DbExists $Cur)) { Invoke-Sql 'postgres' "drop database $Prev with (force)" | Out-Null }
  # (ب) الـ API يقف (watch-books.ps1 مابيقومهوش وقفل التحديث ممسوك)، فمفيش طلبات جديدة تتسجل في الحالي
  Stop-Ours 'postgrest'
  # (ج) طلبات التحديث بتتنقل للجديد، وطلبات الداتا اللي مستنية (بتاعة الزرار أو اللي اتطلبت وأنا شغال) تتعلّم «تم» هناك بس
  $hasCur = Get-DbExists $Cur
  if ($hasCur -and "$(Invoke-Sql $Cur "select to_regclass('ph.refresh_requests') is not null")".Trim() -eq 't') {
    $dump = Join-Path $env:TEMP ('agza-req-' + $PID + '.sql')
    try {
      $r = Invoke-Exe (Join-Path $PgBin 'pg_dump.exe') ("-h 127.0.0.1 -p $PgPort -U postgres -d $Cur --data-only --table=ph.refresh_requests -f " + (Q $dump))
      if ($r.Code -ne 0) { throw 'سجل طلبات التحديث والنسخ مااتنقلش من الدفتر الحالي' }   # من غيره «استرجاع» مايعرفش النسخ القديمة. الدفتر الحالي بيفضل زي ما هو
      Invoke-PsqlFile $Next $dump
    } finally { Remove-Item $dump -ErrorAction SilentlyContinue }
  }
  Invoke-Sql $Next ("update ph.refresh_requests set done_at = now(), result = 'تم: الداتا لحد " + $dataAt + "' where kind = 'data' and done_at is null") | Out-Null
  # (د) التبديل نفسه: محدش يقدر يدخل الحالي، اللي جوه يخرج، والاسمين يتغيروا في عملية واحدة (يا الاتنين يا ولا واحد)
  $wait = "do `$`$ begin for i in 1..100 loop exit when not exists (select 1 from pg_stat_activity where datname in ('$Cur', '$Next') and pid <> pg_backend_pid()); perform pg_sleep(0.1); end loop; end `$`$;"
  if ($hasCur) {
    Invoke-Sql 'postgres' (@(
      "alter database $Cur with allow_connections false;",
      "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in ('$Cur', '$Next') and pid <> pg_backend_pid();",
      $wait, 'begin;', "alter database $Cur rename to $Prev;", "alter database $Next rename to $Cur;", 'commit;',
      "alter database $Prev with allow_connections true;") -join "`n") | Out-Null
  } else {
    Invoke-Sql 'postgres' (@("select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$Next' and pid <> pg_backend_pid();",
      $wait, "alter database $Next rename to $Cur;") -join "`n") | Out-Null
  }
  $swapped = $true
  Start-Api
  Log ('خلص في {0:N0} دقيقة: الداتا لحد {1}' -f ((Get-Date) - $t0).TotalMinutes, $dataAt)
  exit 0
} catch {
  $why = $_.Exception.Message
  Log "فشل: $why"
  # asker_next بتفضل للكشف (وبتتمسح أول التحديث الجاي). الحالي يرجع يقبل اتصالات، ولو ناقص يرجع اللي قبله
  try { Repair-Books; Mark-Failed $why } catch { Log ('وأنا بنضّف: ' + $_.Exception.Message) }
  try { Start-Api } catch {}
  exit 1
} finally {
  $myLock.Close()
  Remove-Item $script:sqlTmp -ErrorAction SilentlyContinue
}
