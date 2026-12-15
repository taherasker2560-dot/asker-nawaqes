# أجزا (2026-12-06): تسطيب تجربة الدفتر على اللاب (مرة واحدة، وإعادته مابتغيرش حاجة):
#   PharmaYaqez_Agza_Watch   : كل دقيقتين + أول ما الويندوز يفتح → watch-books.ps1 (يقوّم السيرفرات، وينفّذ زراير التحديث)
#   PharmaYaqez_Agza_Nightly : كل يوم الساعة 5 الفجر (بعد قفلة الصيدلية) → refresh-books.ps1 (داتا فارما فلاي من جديد)
#   أيقونة «أجزا تجربة» على سطح المكتب: شباك Chrome لوحده على http://127.0.0.1:8090/ (أيقونة «Agza» بتاعة السيستم زي ما هي)
# السكريبتات بتشتغل من فولدر النسخة دي (D:\AskerTrial\agza-web\agza\install)، مش من نسخة شغل.
param([string]$Icon = '', [string]$At = '05:00')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'books.ps1')

function New-Task([string]$name, [string]$script, $triggers, [string]$limit) {
  $act = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ('--headless powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + (Join-Path $PSScriptRoot $script) + '"')
  $set = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Parse($limit)) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
  $pri = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskPath '\PharmaYaqez\' -TaskName $name -Action $act -Trigger $triggers -Settings $set -Principal $pri -Force | Out-Null
  Log "المهمة $name اتسجلت"
}

$every2 = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 2) -RepetitionDuration (New-TimeSpan -Days 3650)
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
New-Task 'PharmaYaqez_Agza_Watch' 'watch-books.ps1' @($every2, $logon) '00:30:00'
New-Task 'PharmaYaqez_Agza_Nightly' 'refresh-books.ps1' @(New-ScheduledTaskTrigger -Daily -At $At) '02:00:00'

# الأيقونة: نفس صورة «Agza» (لوجو الصيدلية) لو موجودة
if (-not $Icon) {
  $f = Get-ChildItem 'D:\pharmayaqez\Side\agza-desktop\icon' -Filter 'agza*.ico' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($f) { $Icon = $f.FullName }
}
$browser = @('C:\Program Files\Google\Chrome\Application\chrome.exe', 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'مفيش Chrome ولا Edge' }
$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'أجزا تجربة.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = $browser
# --lang=en-GB (2026-12-14): خانات التاريخ بتبان يوم/شهر/سنة (14/12/2026) زي باقي البرنامج، مش شهر/يوم/سنة (12/14/2026)
# --disable-features=CalculateNativeWinOcclusion (2026-12-14، «لما بسيب البرنامج مفتوح فى الخلفيه … الاقيه شفاف»): Chrome مايبطّلش يرسم
#   الشباك لما يبقى ورا شبابيك تانية، فمايرجعش فاضي/شفاف
# --disable-direct-composition (2026-12-15، صورة منه: الشباك قدام ومبيّن البرامج اللي وراه، والمفتاح اللي فوق ماصلّحهاش): شباك مش layered
#   مايقدرش يبيّن اللي وراه غير لو صورته جاية من Direct Composition (Chrome بيستعملها على كارت Intel HD 520 ده، اتشافت في chrome://gpu).
#   من غيرها الويندوز بيمسك صورة الشباك نفسه، فمستحيل يبان اللي وراه، وكارت الشاشة فاضل شغال (Compositing: Hardware accelerated)
$s.Arguments = "--app=http://127.0.0.1:$WebPort/ --user-data-dir=`"$(Join-Path $env:LOCALAPPDATA 'Agza\chrome')`" --lang=en-GB --disable-features=CalculateNativeWinOcclusion --disable-direct-composition --no-first-run --no-default-browser-check --start-maximized"
$s.WorkingDirectory = Split-Path $browser
if ($Icon) { $s.IconLocation = "$Icon,0" }
$s.Description = 'أجزا: البرنامج بقوايم فارما فلاي على دفتره (تجربة على اللاب)'
$s.WindowStyle = 3
$s.Save()
Log "الأيقونة: $lnk"
