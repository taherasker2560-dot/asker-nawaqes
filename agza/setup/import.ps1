# أجزا (نسخة التسطيب): نقل الداتا في الخلفية (الشاشة بتقرا logs\job.json).
#   -Do analyse : النسخة (ملف / مكان / رابط من logs\request.json) ← نوعها، وتتفتح، ويقترح فين الأصناف (logs\found.json، guess.json)
#   -Do run     : ينقلها لدفتر جديد «_next»، يقارنه بالنسخة، ويبدّله مكان الحالي في عملية واحدة. لو وقف: الحالي زي ما هو
#   -Do empty   : دفتر فاضي بدل اللي اتنقل      -Do clean : يمسح النسخة وكل اللي اتفك منها
param([Parameter(Mandatory = $true)][ValidateSet('analyse', 'run', 'empty', 'clean')][string]$Do)
. (Join-Path $PSScriptRoot '..\install\books.ps1')
. (Join-Path $PSScriptRoot 'newbook.ps1')
. (Join-Path $PSScriptRoot 'mssql.ps1')
$Next = $Book + '_next'
$Up = Join-Path $Root 'uploads'
$script:job.kind = $Do
$lock = $null

# Agza.exe في الخلفية: سطور «@P نسبة نص» بتروح للشاشة، والباقي بيرجع. $a → $b مكانه في شريط الشغل كله
function Invoke-Agza([string]$exe, [string]$argLine, [double]$a, [double]$b) {
  $psi = New-Object Diagnostics.ProcessStartInfo (Join-Path $Root $exe)
  $psi.Arguments = $argLine; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8; $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi); $err = $p.StandardError.ReadToEndAsync(); $out = @(); $last = [datetime]::MinValue; $pct = $a
  while ($null -ne ($l = $p.StandardOutput.ReadLine())) {
    $l = $l.TrimStart([char]0xFEFF)
    if ($l.StartsWith('@P ')) {
      $x = $l.Split(' ', 3); $v = [double]::Parse($x[1], [Globalization.CultureInfo]::InvariantCulture); if ($v -ge 0) { $pct = $a + ($b - $a) * $v / 100 }
      if (((Get-Date) - $last).TotalMilliseconds -gt 400) { $last = Get-Date; Set-Job @{ step = $x[2]; pct = [math]::Round($pct, 1) } }
    } elseif ($l) { $out += $l }
  }
  $p.WaitForExit()
  if ($p.ExitCode) { throw $(if ($err.Result.Trim()) { $err.Result.Trim() } else { "$exe وقف ($($p.ExitCode))" }) }
  return ($out -join "`n")
}
function Save-Json([string]$name, $o) { [IO.File]::WriteAllText((Join-Path $Logs $name), $(if ($o -is [string]) { $o } else { $o | ConvertTo-Json -Depth 12 -Compress }), $utf8NoBom) }
function Read-Json([string]$name) { $f = Join-Path $Logs $name; if (Test-Path -LiteralPath $f) { [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8) | ConvertFrom-Json } }
function Ask([string]$sql) { "$(Invoke-Sql $Next $sql)".Trim() }

try {
  try { $lock = [IO.File]::Open((Join-Path $Root 'agza-refresh.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { throw 'فيه نقل شغال دلوقتي' }
  Set-Job @{ state = 'running'; step = 'بيبدأ'; pct = 0 }
  Start-Postgres
  switch ($Do) {
    'analyse' {
      foreach ($f in 'found.json', 'guess.json', 'map.json') { Remove-Item -LiteralPath (Join-Path $Logs $f) -Force -ErrorAction SilentlyContinue }
      $req = Read-Json 'request.json'; $work = Join-Path $Up 'work'
      Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force -Path $work | Out-Null
      $path = $(if ($req.file) { $req.file } else { $req.path })
      if ($req.url) { $path = (Invoke-Agza 'Agza.exe' ('--fetch ' + (Q ([string]$req.url).Replace('"', '%22')) + ' ' + (Q (Join-Path $work 'get'))) 0 40 | ConvertFrom-Json).path }
      Step 'بيشوف نوع النسخة' 42
      $k = Invoke-Agza 'Agza.exe' ('--unpack ' + (Q ([string]$path).TrimEnd('\')) + ' ' + (Q $work)) 42 50 | ConvertFrom-Json
      if ($k.kind -eq 'bad') { Save-Json 'found.json' ([ordered]@{ kind = 'bad'; name = $k.name; why = $k.why }); break }
      $read = $k.kind; $src = $k.path; $exe = 'Agza.exe'
      if ($k.kind -like 'mssql-*') {
        $srv = Restore-Ms $k.kind $k.path
        $pf = Get-PfInfo $srv
        if ($pf) { Save-Json 'found.json' ([ordered]@{ kind = 'pharmafly'; name = $k.name; server = $srv; last = $pf.last; tickets = $pf.tickets }); break }
        $read = 'mssql'; $src = "$srv|$SqlDbName"
      }
      if ($k.kind -in 'access', 'xls') { $exe = 'Agza32.exe' }
      if ($k.kind -eq 'access-new' -and -not [Type]::GetTypeFromProgID('DAO.DBEngine.120')) { $exe = 'Agza32.exe' }
      if ($k.kind -eq 'folder' -and (Get-ChildItem -LiteralPath $src -Recurse -File -Filter '*.xls' | Where-Object { $_.Extension -eq '.xls' })) { $exe = 'Agza32.exe' }
      Step 'بيجهّز دفتر جديد' 52
      New-Book $Next $Book
      try { [void](Invoke-Agza $exe ('--read ' + $read + ' ' + (Q $src) + " $Next" + $(if ($req.password) { ' ' + (Q ([string]$req.password).Replace('"', '')) })) 55 85) }
      catch { if ($_.Exception.Message -match 'مقفولة بكلمة سر') { Save-Json 'found.json' ([ordered]@{ kind = 'locked'; name = $k.name; why = $_.Exception.Message }); break }; throw }
      [void](Invoke-Agza 'Agza.exe' ("--guess $Next " + (Q (Join-Path $Logs 'guess.json'))) 85 100)
      Save-Json 'found.json' ([ordered]@{ kind = 'other'; name = $k.name; type = $k.kind })
    }
    'run' {
      $found = Read-Json 'found.json'
      if ($found.kind -eq 'pharmafly') {
        Step 'بيجهّز دفتر جديد' 2
        New-Book $Next $Book
        Step 'بينقل جداول فارما فلاي' 6
        $r = Invoke-Exe 'powershell.exe' ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File ' + (Q (Join-Path $Agza 'import\copy-pharmafly.ps1')) + ' -PgBin ' + (Q $PgBin) +
          " -PgPort $PgPort -PgDb $Next -SqlServer " + (Q $found.server) + " -SqlDb $SqlDbName")
        $lines = @($r.Out -split "`r?`n" | Where-Object { $_ })
        if ($r.Code -ne 0) { throw ('جداول فارما فلاي مااتنقلتش: ' + ((@($lines | Select-Object -Last 2) + $r.Err.Trim()) -join ' | ')) }
        $miss = Ask ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'pf-missing.sql'), [Text.Encoding]::UTF8))
        if ($miss -match '^!') { throw ('النسخة دي من إصدار فارما فلاي ناقص منه: ' + $miss.Substring(1)) }
        if ($miss) { Log "جداول أو خانات مش في إصدار فارما فلاي ده: $miss" }
        Step 'بيربط الأصناف والفواتير والحسابات' 30
        Invoke-PsqlFile $Next (Join-Path $Agza 'import\pharmafly-to-stage.sql')
        Step 'بينقل كل الفواتير والحسابات للدفتر: دي أطول خطوة' 38
        . (Join-Path $PSScriptRoot '..\install\pf-import.ps1') | Out-Null
        Step 'بيراجع' 90
        $review = Ask ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'review-pf.sql'), [Text.Encoding]::UTF8))
        Invoke-Sql $Next 'drop schema pf_raw cascade' | Out-Null
      } elseif ($found.kind -eq 'other') {
        $sum = Invoke-Agza 'Agza.exe' ("--stage $Next " + (Q (Join-Path $Logs 'map.json'))) 2 35
        Step 'بيكتب في الدفتر' 38
        Invoke-Sql $Next "select ph.import_history('other', now())" | Out-Null
        Step 'بيراجع' 85
        Invoke-PsqlFile $Next (Join-Path $PSScriptRoot 'other-after.sql')
        Add-Basics $Next
        $sql = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'review-other.sql'), [Text.Encoding]::UTF8).Replace('__SUM__', $sum.Replace("'", "''"))
        $review = Ask $sql
        Invoke-Sql $Next 'drop schema imp_raw cascade' | Out-Null
      } else { throw 'مفيش نسخة مفتوحة: هاتها من الأول' }
      $bad = Ask "select string_agg(check_name, '، ') from ph.health_run() where not ok"
      if ($bad) { throw ('الفحص الذاتي للدفتر الجديد وقف عند: ' + $bad) }
      Step 'آخر خطوة' 94
      Invoke-Sql $Next 'vacuum analyze' | Out-Null
      Swap-Book $Next
      Save-Json 'review.json' $review
      Set-Job @{ result = ($review | ConvertFrom-Json) }
    }
    'empty' {
      Step 'بيجهّز دفتر فاضي' 10
      New-Book $Next $Book; Add-Basics $Next; Swap-Book $Next
    }
    'clean' {
      foreach ($f in 'request.json', 'found.json', 'guess.json', 'map.json') { Remove-Item -LiteralPath (Join-Path $Logs $f) -Force -ErrorAction SilentlyContinue }
      if ($Product.sqlServer -or (Get-LocalDbExe)) { try { $srv = Get-SqlServer; Remove-MsDb $srv; if (-not $Product.sqlServer) { [void](Invoke-Exe (Get-LocalDbExe) 'stop AgzaImport') } } catch { Log ('قاعدة النقل مااتمسحتش: ' + $_.Exception.Message) } }
      foreach ($d in 'in', 'work', 'sql') { Remove-Item -LiteralPath (Join-Path $Up $d) -Recurse -Force -ErrorAction SilentlyContinue }
      if (Get-DbExists $Next) { Invoke-Sql 'postgres' "drop database $Next with (force)" | Out-Null }
    }
  }
  Set-Job @{ state = 'done'; step = 'تم'; pct = 100 }
  exit 0
} catch {
  $why = $_.Exception.Message; Log "وقف: $why"
  try { Start-Api } catch {}
  Set-Job @{ state = 'failed'; error = $why }
  exit 1
} finally {
  if ($lock) { $lock.Close() }
  Remove-Item $script:sqlTmp -ErrorAction SilentlyContinue
}
