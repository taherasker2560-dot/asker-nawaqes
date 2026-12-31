# التجربة الكاملة على ويندوز نضيف (GitHub): التسطيب ← أول فتحة ← الشغل ← تسطيب تاني فوقه ← الإزالة، من ملف التسطيب نفسه
#   install.ps1 -Setup Agza-Setup.exe -Part data      كل أنواع النسخ، ونسخة فارما فلاي بقارئ مايكروسوفت اللي بينزل مع النقل
#   install.ps1 -Setup Agza-Setup.exe -Part screens   أول تشغيل بالكيبورد، كل الشاشات بالتصميمين، بيعة، تحديث فوقها، والإزالة
param([Parameter(Mandatory = $true)][string]$Setup, [ValidateSet('data', 'screens')][string]$Part = 'data', [string]$Samples = 'samples', [string]$Shots = '', [string]$Newer = '')
$ErrorActionPreference = 'Stop'; $env:AGZA_NO_WINDOW = '1'; $here = $PSScriptRoot; $script:bad = 0; $script:at = @()
function Check([bool]$ok, [string]$what) { if ($ok) { "OK   $what" } else { "FAIL $what"; $script:bad++ } }
# قارئ مايكروسوفت (نسخة فارما فلاي) مابيقومش على هارد قطاعه أكبر من 4096: أجزا بتقول كده وبتعرض ضبط الويندوز، وبعده ريستارت. بعض ماكينات GitHub هاردها كده
# (2026-12-31)، وماكينة الاختبار مابتتعملش ريستارت: جزء الداتا بيتجرّب على هارد وهمي قطاعه 4096، فالنتيجة واحدة على أي ماكينة
function New-TestDisk {
  $ld = Join-Path $env:LOCALAPPDATA 'Microsoft\Microsoft SQL Server Local DB'; if (Test-Path $ld) { Remove-Item -LiteralPath $ld -Recurse -Force }; New-Item -ItemType Directory -Force $ld | Out-Null
  $f = 'C:\agza-test.vhdx'; $s = Join-Path $env:TEMP 'agza-disk.txt'
  "create vdisk file=$f maximum=30000 type=expandable", "select vdisk file=$f", 'attach vdisk', 'convert gpt', 'create partition primary size=6000', 'format fs=ntfs quick', "assign mount=`"$ld`"", 'assign letter=W', 'create partition primary', 'format fs=ntfs quick', 'assign letter=V' | Set-Content $s -Encoding ascii
  $o = diskpart.exe /s $s; if ($LASTEXITCODE -or -not (Test-Path 'V:\')) { $o; throw 'الهارد الوهمي مااتعملش' }
  # زي فولدر اليوزر الحقيقي: اليوزر نفسه ليه كل الصلاحيات (قارئ مايكروسوفت بيقوم من غير صلاحيات المدير، والهارد الجديد كله للمدير)
  icacls.exe 'W:\' /grant "${env:USERNAME}:(OI)(CI)F" | Out-Null; if ($LASTEXITCODE) { throw 'صلاحيات الهارد الوهمي' }
  foreach ($d in 'C:', 'V:') { "$d " + ((fsutil.exe fsinfo sectorinfo $d | Select-String 'PhysicalBytesPerSectorForPerformance|FileSystemEffective' | ForEach-Object { "$_".Trim() -replace '\s+', ' ' }) -join ' | ') }
  $script:at = @('/DIR=V:\Agza')
}
function Install([string]$file) {
  $log = Join-Path $env:TEMP 'agza-setup.log'; $t = Get-Date
  $p = Start-Process $file -ArgumentList (@('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', "/LOG=$log") + $script:at) -PassThru -Wait
  if ($p.ExitCode) { Get-Content $log -Tail 40; throw "التسطيب رجّع $($p.ExitCode)" }
  # جهاز الاختبار مايتسجّلش على سيرفر الأكواد الحقيقي (كان بيزوّد جهازين مع كل تجربة)
  $root = "$((Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -eq 'أجزا' }).InstallLocation)".TrimEnd('\')
  [IO.File]::WriteAllText((Join-Path $root 'web\agza\setup\server.json'), '{"url":"http://127.0.0.1:9/hello","key":"test"}')
  "التسطيب: $([int]((Get-Date) - $t).TotalSeconds) ثانية"
}
function Open-Agza { $t = Get-Date; $p = Start-Process (Join-Path $script:dir 'Agza.exe') -PassThru; if (-not $p.WaitForExit(300000)) { throw 'أول فتحة طوّلت' }; "الفتح: $([int]((Get-Date) - $t).TotalSeconds) ثانية، خرج $($p.ExitCode)"; if ($p.ExitCode) { throw 'أجزا ماقامش' } }
# السبب لو البرنامج ماقامش: اللوجات، وصلاحيات الفولدرات اللي المحرك بيكتب فيها
function Show-Why { foreach ($d in 'logs', 'pgdata', 'pgdata.new') { $x = Join-Path $script:dir $d; if (Test-Path $x) { icacls.exe $x | Select-Object -First 8 } }; if (Test-Path (Join-Path $script:dir 'pgdata\PG_VERSION')) { & (Join-Path $script:dir 'bin\pg\pgsql\bin\pg_ctl.exe') -D (Join-Path $script:dir 'pgdata') -w -t 30 start 2>&1 | Select-Object -First 12 } }
function Cfg { Get-Content (Join-Path $script:dir 'product.json') -Raw | ConvertFrom-Json }
# كود التفعيل بمفتاح اختبار (lic.cjs): الحالة، والفتح، والرد من الباب نفسه
function Lic([string]$do = '') { $env:ROOT = $script:dir; $o = & node (Join-Path $here 'lic.cjs') $do; if ($LASTEXITCODE) { throw "lic.cjs $do" }; return ($o | Select-Object -Last 1 | ConvertFrom-Json) }
function Why($s) { return (@($s.ask.reasons | ForEach-Object { $_.kind }) | Sort-Object) -join ',' }
function Tick { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $script:dir 'web\agza\install\watch-books.ps1') | Out-Null }
function Http([string]$path, $body, [string]$token) { try { $h = @{}; if ($token) { $h.Authorization = "Bearer $token" }; return [int](Invoke-WebRequest "$base$path" -Method Post -ContentType 'application/json' -Headers $h -Body ($body | ConvertTo-Json) -UseBasicParsing).StatusCode } catch { return [int]$_.Exception.Response.StatusCode } }
function Psql([string]$q) { $c = Cfg; $env:PGPASSWORD = (Get-Content (Join-Path $script:dir 'secrets\postgres.txt') -Raw).Trim(); $env:PGCLIENTENCODING = 'UTF8'; try { (& (Join-Path $script:dir 'bin\pg\pgsql\bin\psql.exe') -h 127.0.0.1 -p $c.pgPort -U postgres -d $c.db -qXAtc $q) -join "`n" } finally { $env:PGPASSWORD = $null } }
try {
  if ($Part -eq 'data' -and $env:GITHUB_ACTIONS -eq 'true') { New-TestDisk }
  Install $Setup
  $key = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -eq 'أجزا' }
  Check ([bool]$key) 'مكتوب في «البرامج المتسطبة» باسم أجزا'; $script:dir = "$($key.InstallLocation)".TrimEnd('\'); "المكان: $script:dir"
  foreach ($d in 'vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll') { Check (Test-Path (Join-Path $script:dir "bin\pg\pgsql\bin\$d")) "$d جنب محرك الدفتر" }
  foreach ($d in '7z\LICENSE', 'caddy\LICENSE', 'postgrest\LICENSE', 'pg\pgsql\*licen*') { Check (Test-Path (Join-Path $script:dir "bin\$d")) "الترخيص: $d" }
  Check (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'أجزا.lnk')) 'أيقونة على سطح المكتب'
  $names = @(Get-ChildItem (Join-Path $script:dir 'web') -Recurse -File -Include *.js, *.css, *.html, *.sql, *.ps1, *.json, *.txt | Where-Object { $_.Name -ne 'server.json' } | Select-String -Pattern 'عسكر|طاهر|asker|taher|pharmayaqez|qwrzdjdg' -List)
  Check (-not $names.Count) ('مفيش اسم غير أجزا في الملفات ' + ($names | Select-Object -First 3 | ForEach-Object { $_.Path }))
  # اسم يوزر ويندوز بالعربي على ويندوز إنجليزي: فولدر TEMP بحروف مش في لغة الجهاز
  $env:TEMP = $env:TMP = (New-Item -ItemType Directory -Force 'C:\Users\Public\مؤقت').FullName
  Open-Agza; $c = Cfg; $base = "http://127.0.0.1:$($c.webPort)"
  Check ((Invoke-WebRequest "$base/agza/setup/setup.html" -UseBasicParsing).StatusCode -eq 200) 'الصفحة بتفتح'
  Check ([bool](Get-ScheduledTask -TaskName Agza -ErrorAction SilentlyContinue)) 'المهمة اللي بتقوّمه مع الويندوز'
  $ti = Get-ScheduledTaskInfo -TaskName Agza; $tr = (Get-ScheduledTask -TaskName Agza).Triggers[0]
  Check ($tr.StartBoundary -like '2000-01-01*' -and $tr.Repetition.Interval -eq 'PT2M' -and $ti.NextRunTime -and ($ti.NextRunTime - (Get-Date)).TotalMinutes -le 3) "المهمة بتلف كل دقيقتين حتى لو الجهاز قام بتاريخ قديم (الجاية $($ti.NextRunTime))"
  $pg = Get-Process postgres -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$script:dir*" } | Select-Object -First 1
  $dll = $pg.Modules | Where-Object { $_.ModuleName -eq 'VCRUNTIME140.dll' }; Check ("$($dll.FileName)" -like "$script:dir*") "المكتبات من فولدر أجزا نفسه ($($dll.FileName))"
  $open = @(Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in $c.webPort, $c.apiPort, $c.pgPort, $c.drawerPort, $c.helperPort -and $_.LocalAddress -notin '127.0.0.1', '::1' }); Check (-not $open.Count) 'مفيش بورت مفتوح برّه الجهاز'
  $env:BASE = $base; $env:PASS = 'made-up-' + [guid]::NewGuid().ToString('N').Substring(0, 10)
  $s = Lic; Check ($s.on -and $s.edition -eq 'trial' -and -not $s.locked -and (Why $s) -eq 'trial') "جهاز جديد: تجربة ($($s.ask.days) أيام، الجهاز $($s.device))"
  if ($Part -eq 'data') {
    $env:SAMPLES = $Samples; $env:STRICT = '1'; $env:ROOT = $script:dir; & node (Join-Path $here 'formats.cjs'); Check ($LASTEXITCODE -eq 0) 'كل أنواع النسخ'
    if ($LASTEXITCODE) { Get-ChildItem (Join-Path $script:dir 'logs') -Filter '*.log' | ForEach-Object { "--- $($_.Name)"; Get-Content $_.FullName -Tail $(if ($_.Name -like 'AgzaBooks*') { 220 } else { 25 }) -Encoding UTF8 } }
  } else {
    $d = Get-Content (Join-Path $Samples 'data.json') -Raw -Encoding UTF8 | ConvertFrom-Json; $env:CODE = "$(($d.stock | Group-Object item | Where-Object { ($_.Group | Measure-Object qty -Sum).Sum -gt 5 } | Select-Object -First 1).Name)"
    if ($Shots) { New-Item -ItemType Directory -Force $Shots | Out-Null; $env:OUT = (Resolve-Path $Shots).Path }
    $env:DATA = Join-Path (Resolve-Path $Samples).Path 'backup.zip'; & node (Join-Path $here 'ui.cjs'); Check ($LASTEXITCODE -eq 0) 'أول تشغيل وكل الشاشات وبيعة'
    $before = Psql "select count(*) || '|' || coalesce(sum(total), 0) from ph.sales"
    Install $(if ($Newer) { $Newer } else { $Setup }); Open-Agza
    $after = Psql "select count(*) || '|' || coalesce(sum(total), 0) from ph.sales"; Check ($before -eq $after -and $before -notlike '0|*') "الدفتر زي ما هو بعد تسطيب تاني فوقه ($before)"
    $env:DATA = ''; $env:AGAIN = '1'; $env:DESIGNS = ''; & node (Join-Path $here 'ui.cjs'); Check ($LASTEXITCODE -eq 0) 'دخول بنفس الحساب وبيعة بعد التحديث'
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $script:dir 'web\agza\install\watch-books.ps1') | Out-Null; for ($i = 0; $i -lt 60 -and -not (Test-Path (Join-Path $script:dir 'backups\Agza_*.dump')); $i++) { Start-Sleep 1 }
    Check (Test-Path (Join-Path $script:dir 'backups\Agza_*.dump')) 'النسخة الاحتياطية بتتعمل لوحدها'
    $before = Psql 'select count(*) from ph.sales'
    $un = "$($key.UninstallString)".Trim('"'); Start-Process $un -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait; for ($i = 0; $i -lt 60 -and (Test-Path $un); $i++) { Start-Sleep 1 }
    Check (-not (Get-Process postgres, caddy, postgrest, Agza -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$script:dir*" })) 'الإزالة: مفيش حاجة فضلت شغالة'
    Check (-not (Get-ScheduledTask -TaskName Agza -ErrorAction SilentlyContinue)) 'الإزالة: المهمة اتشالت'; Check (-not (Test-Path (Join-Path $script:dir 'Agza.exe'))) 'الإزالة: البرنامج اتشال'
    Check (Test-Path (Join-Path $script:dir 'pgdata\PG_VERSION')) 'الإزالة: الدفتر فضل'
    Install $Setup; Open-Agza; Check ((Psql 'select count(*) from ph.sales') -eq $before) 'تسطيب بعد الإزالة: نفس الشغل رجع'
    $c = Cfg; $base = "http://127.0.0.1:$($c.webPort)"; $s = Lic
    Check ($s.locked -and $s.hard -and (Why $s) -match 'reinstall') "اتمسح واتنزّل تاني: مقفول ($(Why $s))"
    Check ((Http '/rest/v1/rpc/login' @{ username = 'owner1'; password = $env:PASS }) -eq 423) 'والدفتر نفسه مابيردش (423)'
    $s = Lic 'open'; Check (-not $s.locked -and $s.edition -eq 'standalone' -and -not $s.ask) 'والكود فتحه'
    Check ((Http '/rest/v1/rpc/login' @{ username = 'owner1'; password = $env:PASS }) -eq 200) 'والمالك دخل'
    # الساعة بالإيد، بجد (ماكينة الاختبار بس): 3 ساعات لقدام، وبعدها رجعت مظبوطة
    if ($env:GITHUB_ACTIONS -eq 'true') {
      Stop-Service vmictimesync, w32time -Force -ErrorAction SilentlyContinue; Tick
      Set-Date (Get-Date).AddHours(3) | Out-Null; Tick; $s = Lic; Check ((Why $s) -eq 'clock' -and $s.ask.days -eq 5 -and -not $s.locked) "الساعة اتغيّرت بالإيد: طلب كود ومهلة 5 أيام ($(Why $s) $($s.ask.days))"
      Set-Date (Get-Date).AddHours(-3) | Out-Null; Tick; $s = Lic; Check (-not $s.ask) "ورجعت مظبوطة: الطلب راح ($(Why $s))"
    }
    # فولدر أجزا كله اتمسح (الدفتر كمان): العلامة اللي برّه بتعرف الجهاز
    & (Join-Path $script:dir 'bin\pg\pgsql\bin\pg_ctl.exe') -D (Join-Path $script:dir 'pgdata') -m fast -w stop | Out-Null; Start-Process "$($key.UninstallString)".Trim('"') -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait; Start-Sleep 5
    Remove-Item -LiteralPath $script:dir -Recurse -Force; Install $Setup; Open-Agza; $s = Lic; Check ($s.locked -and $s.hard -and -not $s.ready) 'الفولدر كله اتمسح: برضه مقفول'
  }
} catch { "FAIL $($_.Exception.Message)"; $script:bad++; if ($script:dir) { try { Show-Why } catch { $_.Exception.Message }; Get-ChildItem (Join-Path $script:dir 'logs') -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'log$|txt$' } | ForEach-Object { "--- $($_.Name)"; Get-Content $_.FullName -Tail $(if ($_.Name -like 'AgzaBooks*') { 220 } else { 25 }) -Encoding UTF8 } } }
if ($script:bad) { "$($script:bad) FAIL"; exit 1 } else { 'ALL OK'; exit 0 }
