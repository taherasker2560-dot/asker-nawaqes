# أجزا (2026-12-06): تقرير المقارنة بفارما فلاي بعد كل تحديث للدفتر، في Reports\AgzaCompare_<اليوم>.md
# (نفس الأرقام اللي في ph.compare_runs وفي «مساعدة ← عن البرنامج»). refresh-books.ps1 بيشغّله.
param([Parameter(Mandatory = $true)][string]$Json, [string]$DataAt = '', [string]$OutDir = 'D:\pharmayaqez\Reports')
$ErrorActionPreference = 'Stop'
$c = $Json | ConvertFrom-Json
function N($v) { if ($null -eq $v) { return '0' }; return ('{0:N0}' -f [double]$v) }
function M($v) { if ($null -eq $v) { return '0' }; return ('{0:N2}' -f [double]$v) }
$L = New-Object Collections.Generic.List[string]
$L.Add("# مقارنة دفتر أجزا بفارما فلاي")
$L.Add('')
$L.Add("- الداتا لحد: **$DataAt** (آخر حركة في نسخة فارما فلاي اللي على اللاب)")
$L.Add("- اتعملت: $(Get-Date -Format 'yyyy-MM-dd HH:mm')")
$L.Add('')
$L.Add('| | اتقارن | مختلف | مجموع الفرق |')
$L.Add('|---|---:|---:|---:|')
$L.Add("| رصيد الأصناف | $(N $c.stock.items) صنف | $(N $c.stock.differ) | $(N $c.stock.abs_units) وحدة |")
$L.Add("| حسابات العملاء | $(N $c.customers.customers) عميل | $(N $c.customers.differ) | $(M $c.customers.abs_diff) ج |")
$L.Add("| حسابات الموردين | $(N $c.suppliers.suppliers) مورد | $(N $c.suppliers.differ) | $(M $c.suppliers.abs_diff) ج |")
$ca = $null; if ($c.cash -and $c.cash -isnot [string]) { $ca = $c.cash }
if ($ca) { $L.Add("| الخزن | $(N $ca.boxes) خزنة | $(N $ca.differ) | $(M $ca.abs_diff) ج |") } else { $L.Add("| الخزن | $($c.cash) | | |") }
$L.Add('')
$L.Add('## التاريخ لوحده كان بيوصل لنفس الرصيد؟')
$L.Add('الرصيد وحسابات العملاء والخزن بيتسوّوا على فارما فلاي في آخر النقل، فعمود «مختلف» فوق المفروض يبقى صفر (يعني التسوية اشتغلت). الفرق الحقيقي هنا:')
$L.Add('')
$L.Add("- أصناف التاريخ ماوصلش لرصيدها في فارما فلاي والنقل سوّاها: **$(N $c.stock.fixed_from_history)** صنف، مجموع الفرق **$(N $c.stock.history_abs_units)** وحدة (ده اللي هيتقفل في المرحلة 2: الدفتر يمشي زي فارما فلاي)")
$L.Add("- عملاء التاريخ ماوصلش لحسابهم والنقل سوّاه: **$(N $c.customers.fixed_from_history)** عميل، مجموع الفرق **$(M $c.customers.history_abs_diff)** ج")
if ($ca) { $L.Add("- خزن التاريخ ماوصلش لرصيدها في فارما فلاي والنقل سوّاها: **$(N $ca.fixed_from_history)** خزنة، مجموع الفرق **$(M $ca.history_abs_diff)** ج (رصيد الخزنة المتسجل في فارما فلاي نفسها مش = مجموع حركاتها، وقروش تقريب)") }
$L.Add('- الموردين مابيتسوّوش: فرقهم ظاهر في الجدول فوق زي ما هو.')
if ([int]$c.stock.not_in_books) { $L.Add("- أصناف ليها رصيد في فارما فلاي ومش في الدفتر: **$(N $c.stock.not_in_books)**") }
if ([int]$c.suppliers.not_in_books) { $L.Add("- موردين ليهم حساب في فارما فلاي ومالهمش كارت في الدفتر: **$(N $c.suppliers.not_in_books)**") }
if (@($c.suppliers.top).Count) {
  $L.Add(''); $L.Add('## أكبر فروق الموردين (قاعدة فارما فلاي: AmountAdjustment + المدفوع)'); $L.Add('')
  $L.Add('| المورد | فارما فلاي | الدفتر | الفرق |'); $L.Add('|---|---:|---:|---:|')
  foreach ($s in $c.suppliers.top) { $L.Add("| $($s.name) | $(M $s.pharmafly) | $(M $s.books) | $(M ([double]$s.books - [double]$s.pharmafly)) |") }
}
if ($ca -and @($ca.top).Count) {
  $L.Add(''); $L.Add('## خزن رصيدها مختلف'); $L.Add('')
  $L.Add('| الخزنة | فارما فلاي | الدفتر |'); $L.Add('|---|---:|---:|')
  foreach ($s in $ca.top) { $L.Add("| $($s.name) | $(M $s.pharmafly) | $(M $s.books) |") }
}
if (@($c.stock.top).Count) {
  $L.Add(''); $L.Add('## أصناف رصيدها مختلف'); $L.Add('')
  $L.Add('| الصنف | فارما فلاي | الدفتر |'); $L.Add('|---|---:|---:|')
  foreach ($s in $c.stock.top) { $L.Add("| $($s.id) $($s.name) | $(N $s.pharmafly) | $(N $s.books) |") }
}
if ($c.counts) {
  $L.Add(''); $L.Add('## اللي اتنقل'); $L.Add('')
  $L.Add("أصناف $(N $c.counts.items) · عملاء $(N $c.counts.customers) · موردين $(N $c.counts.suppliers) · مبيعات $(N $c.counts.sales) · مرتجع بيع $(N $c.counts.sale_returns) · فواتير شرا $(N $c.counts.purchases) · مرتجع شرا $(N $c.counts.purchase_returns) · دفعات $(N $c.counts.payments)")
}
if ($c.skipped) {
  $sk = @($c.skipped.PSObject.Properties | Where-Object { [double]$_.Value -ne 0 } | ForEach-Object { "$($_.Name) $(N $_.Value)" })
  if ($sk.Count) { $L.Add(''); $L.Add('اللي مااتنقلش (سطور ناقصة بيانات): ' + ($sk -join ' · ')) }
}
$file = Join-Path $OutDir ('AgzaCompare_' + (Get-Date -Format 'yyyy-MM-dd') + '.md')
[IO.File]::WriteAllText($file, ($L -join "`r`n") + "`r`n", (New-Object Text.UTF8Encoding($true)))
Write-Output $file
