# أجزا (نسخة التسطيب): فتح نسخة SQL Server (bak أو mdf) على محرك لوحده اسمه AgzaImport (SQL Server LocalDB، مجاني من مايكروسوفت).
# بيتقرا بـ «.» بعد newbook.ps1. مابيلمسش SQL Server بتاع برنامج الصيدلية القديم خالص، والقاعدة بتتمسح بعد النقل.
$LocalDbUrl = 'https://download.microsoft.com/download/3/8/d/38de7036-2433-4207-8eae-06e247e17b25/SqlLocalDB.msi'   # SQL Server 2022 Express LocalDB
$SqlDbName = $(if ($Product.sqlDb) { [string]$Product.sqlDb } else { 'agza_import' })
$SqlDir = Join-Path $Root 'uploads\sql'

function Get-LocalDbExe {
  Get-ChildItem (Join-Path $env:ProgramW6432 'Microsoft SQL Server') -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+$' -and [int]$_.Name -ge 160 } |
    Sort-Object { [int]$_.Name } -Descending | ForEach-Object { Join-Path $_.FullName 'Tools\Binn\SqlLocalDB.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
function Install-LocalDb {
  Step 'بينزّل قارئ النسخ المجاني من مايكروسوفت' 3
  $msi = Join-Path $Root 'uploads\SqlLocalDB.msi'
  if (-not (Test-Path -LiteralPath $msi)) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    try { (New-Object Net.WebClient).DownloadFile($LocalDbUrl, "$msi.part") } catch { throw 'قارئ النسخ مانزلش من موقع مايكروسوفت: اتأكد من الإنترنت ودوس «جرّب تاني»' }
    Move-Item -LiteralPath "$msi.part" -Destination $msi -Force
  }
  $sig = Get-AuthenticodeSignature -LiteralPath $msi
  if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { Remove-Item -LiteralPath $msi -Force; throw 'ملف قارئ النسخ مش ملف مايكروسوفت الأصلي: مسحته. دوس «جرّب تاني»' }
  Step 'بيسطّب قارئ النسخ: لو الويندوز سألك دوس «Yes» / «نعم»' 6
  $arg = '/i "' + $msi + '" /qn /norestart IACCEPTSQLLOCALDBLICENSETERMS=YES'
  Set-Hold      # تسطيب ويندوز مابيتقطعش في نصه
  try { $p = Start-Process msiexec.exe -ArgumentList $arg -Verb RunAs -PassThru -Wait } catch { throw 'الويندوز ماسمحش بتسطيب قارئ النسخ. دوس «جرّب تاني» ووافق لما يسألك' } finally { Clear-Hold }
  if ($p.ExitCode -notin 0, 3010) { throw "قارئ النسخ ماتسطبش (رقم $($p.ExitCode)). لو الويندوز قديم حدّثه، أو هات الداتا ملف إكسل" }
  Remove-Item -LiteralPath $msi -Force -ErrorAction SilentlyContinue
}
function Get-SqlServer {
  if ($Product.sqlServer) { return [string]$Product.sqlServer }         # للتجربة بس
  $exe = Get-LocalDbExe
  if (-not $exe) { Install-LocalDb; $exe = Get-LocalDbExe; if (-not $exe) { throw 'قارئ النسخ اتسطب ومالقيتوش: اقفل الجهاز وافتحه ودوس «جرّب تاني»' } }
  # «info» لاسم مش موجود بيرجع صفر برضه: الحكم بقايمة الأسماء نفسها
  $has = { ((Invoke-Exe $exe 'info').Out -split '\r?\n' | ForEach-Object { $_.Trim() }) -contains 'AgzaImport' }
  if (-not (& $has)) { $r = Invoke-Exe $exe 'create AgzaImport'; [void](Log ('قارئ النسخ (create): ' + ($r.Err + $r.Out).Trim())); if ($r.Code -ne 0 -or -not (& $has)) { throw ('قارئ النسخ مابدأش: ' + ($r.Err + $r.Out).Trim()) } }
  $r = Invoke-Exe $exe 'start AgzaImport'; [void](Log ('قارئ النسخ (start): ' + ($r.Err + $r.Out).Trim())); if ($r.Code -ne 0) { throw ('قارئ النسخ مابدأش: ' + ($r.Err + $r.Out).Trim()) }
  return '(localdb)\AgzaImport'
}
# هارد جديد مع ويندوز 11 بيقول إن قطاعه أكبر من 4096، وSQL Server مابيقومش عليه (مقال مايكروسوفت troubleshoot-os-4kb-disk-sector-size): الشاشة بتعرض ضبط الويندوز اللي في المقال
function Stop-Sector([string]$text) { if ($text -match 'sector size') { $script:JobCode = 'sector'; throw 'الهارد بتاع الجهاز ده نوع جديد، وقارئ النسخ بتاع مايكروسوفت محتاج ضبط صغير في الويندوز عشان يشتغل عليه. الضبط ده من مايكروسوفت، ومابيمسحش حاجة، وبيحتاج ريستارت' } }
function Get-ReaderLog { $f = Join-Path $env:LOCALAPPDATA 'Microsoft\Microsoft SQL Server Local DB\Instances\AgzaImport\error.log'; if (-not $Product.sqlServer -and (Test-Path -LiteralPath $f)) { try { (Get-Content -LiteralPath $f -ErrorAction Stop | Select-String 'Error:|sector|exception|Cannot|failed' | Select-Object -First 8 | ForEach-Object { "$_" }) -join "`n" } catch { '' } } }
# أول فتحة للمحرك ممكن تاخد وقت، والمحرك ممكن يكون لسه بيقوم: كذا محاولة
function Open-Ms([string]$srv, [string]$db) {
  for ($i = 1; ; $i++) {
    $c = New-Object Data.SqlClient.SqlConnection "Server=$srv;Database=$db;Integrated Security=SSPI;Connect Timeout=30"
    try { $c.Open(); return $c } catch { [void](Log ('قارئ النسخ: ' + $_.Exception.Message)); $l = "$(Get-ReaderLog)"; if ($l -and ($i -eq 1 -or $i -ge 6)) { [void](Log ('سجل القارئ: ' + $l)) }; Stop-Sector $l; if ($i -ge 6) { throw 'قارئ النسخ مش بيرد. اقفل الجهاز وافتحه ودوس «جرّب تاني»' }; Start-Sleep -Seconds 5 }
  }
}
function Read-Ms($cn, [string]$sql) {
  $c = $cn.CreateCommand(); $c.CommandText = $sql; $c.CommandTimeout = 0
  $t = New-Object Data.DataTable; $r = $c.ExecuteReader(); $t.Load($r); $r.Close(); return , $t
}
function Remove-MsDb([string]$srv) {
  $c = Open-Ms $srv 'master'
  try { [void](Read-Ms $c "if db_id('$SqlDbName') is not null begin begin try alter database [$SqlDbName] set single_user with rollback immediate; end try begin catch end catch; drop database [$SqlDbName]; end; select 1 as x") } finally { $c.Close() }
}
# النسخة ← قاعدة AgzaImport. بترجع اسم السيرفر
function Restore-Ms([string]$kind, [string]$file) {
  $srv = Get-SqlServer
  Step 'بيفتح النسخة' 12
  Remove-MsDb $srv
  Remove-Item -LiteralPath $SqlDir -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force -Path $SqlDir | Out-Null
  if ($Product.sqlServer) { & icacls.exe $SqlDir /grant '*S-1-5-32-545:(OI)(CI)M' /q | Out-Null }
  $q = { param($s) $s.Replace("'", "''") }
  $c = Open-Ms $srv 'master'
  try {
    if ($kind -eq 'mssql-mdf') {
      $to = Join-Path $SqlDir 'data.mdf'; Copy-Item -LiteralPath $file -Destination $to -Force
      try { [void](Read-Ms $c "create database [$SqlDbName] on (filename = '$(& $q $to)') for attach_rebuild_log; select 1 as x") }
      catch { throw 'ملف mdf مافتحش: غالبًا متاخد والبرنامج القديم شغال. هات النسخة الاحتياطية (bak) من البرنامج القديم' }
      return $srv
    }
    $src = "disk = N'$(& $q $file)'"
    try { $h = Read-Ms $c "restore headeronly from $src" }
    catch {
      $m = $_.Exception.Message
      if ($m -match 'password|encrypt|certificate|key') { throw 'النسخة مقفولة بكلمة سر أو متشفرة. اعمل نسخة من غير كلمة سر من البرنامج القديم، أو هات ملف إكسل' }
      throw ('النسخة مافتحتش: ناقصة أو تالفة. (' + ($m -split "`n")[0] + ')')
    }
    $full = @($h.Rows | Where-Object { $_.BackupType -eq 1 }) | Sort-Object BackupFinishDate | Select-Object -Last 1
    if (-not $full) { throw 'دي نسخة «الفرق» بس (differential أو log). محتاج النسخة الكاملة (full) من البرنامج القديم' }
    $moves = @(); $i = 0; $need = 0
    foreach ($f in (Read-Ms $c "restore filelistonly from $src with file = $($full.Position)").Rows) {
      $i++; if ($f.Type -notin 'D', 'L') { continue }; $need += [double]$f.Size
      $moves += "move N'$(& $q $f.LogicalName)' to N'$(& $q (Join-Path $SqlDir ('d' + $i + $(if ($f.Type -eq 'L') { '.ldf' } else { '.mdf' }))))'"
    }
    $hd = New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($SqlDir))
    if ($hd.AvailableFreeSpace -lt $need + 1GB) { throw ('المساحة الفاضية على ' + $hd.Name + ' مش كفاية لفتح النسخة: محتاجة ' + [math]::Ceiling(($need + 1GB) / 1GB) + ' جيجا. فضّي مكان ودوس «جرّب تاني»') }
    try { [void](Read-Ms $c "restore database [$SqlDbName] from $src with file = $($full.Position), replace, recovery, $($moves -join ', '); select 1 as x") }
    catch {
      $m = $_.Exception.Message; Stop-Sector $m
      if ($m -match '3169|version') { throw 'النسخة من إصدار SQL Server أحدث من اللي أجزا بيقراه. هات ملف إكسل، أو كلمنا' }
      throw ('النسخة مارجعتش: ' + ($m -split "`n")[0])
    }
    return $srv
  } finally { $c.Close() }
}
# فارما فلاي؟ من أسماء جداوله
function Get-PfInfo([string]$srv) {
  $c = Open-Ms $srv $SqlDbName
  try {
    $n = (Read-Ms $c "select count(*) as n from sys.tables where name in ('posTickets', 'posItems', 'PurchaseInvoices', 'PurchaseItems', 'posTransactions')").Rows[0].n
    if ($n -lt 4) { return $null }
    $last = (Read-Ms $c "select convert(varchar(16), max(ztime), 120) as t, count(*) as n from posTickets where ztime < dateadd(day, 1, getdate())").Rows[0]
    return [ordered]@{ last = "$($last.t)"; tickets = [long]$last.n }
  } finally { $c.Close() }
}
