# هارد وهمي قطاعه 4096 متركّب مكان فولدر قارئ مايكروسوفت بتاع يوزر (GitHub بس). القارئ مابيقومش على هارد قطاعه أكبر من كده، وبعض ماكينات GitHub هاردها كده
# (2026-12-31)، وماكينة الاختبار مابتتعملش ريستارت: كده النتيجة واحدة على أي ماكينة.   disk.ps1 -Folder <فولدر القارئ> -User <اليوزر> -Letter W [-Rest V]
param([Parameter(Mandatory = $true)][string]$Folder, [string]$User = $env:USERNAME, [string]$Letter = 'W', [string]$Rest = '')
$ErrorActionPreference = 'Stop'; if ($env:GITHUB_ACTIONS -ne 'true') { throw 'GitHub only' }
if (Test-Path -LiteralPath $Folder) { Remove-Item -LiteralPath $Folder -Recurse -Force }; New-Item -ItemType Directory -Force -Path $Folder | Out-Null
$f = "C:\agza-test-$Letter.vhdx"; $s = "C:\agza-disk-$Letter.txt"
$do = @("create vdisk file=$f maximum=30000 type=expandable", "select vdisk file=$f", 'attach vdisk', 'convert gpt', 'create partition primary size=6000', 'format fs=ntfs quick', "assign letter=$Letter")
# ملفات القارئ نفسه (قاعدة النظام بتاعته بتتفتح من فولدر البرنامج): لازم تبقى على الهارد الوهمي هي كمان
$prog = Join-Path $env:ProgramFiles 'Microsoft SQL Server\160\LocalDB'; $mount = -not (Test-Path -LiteralPath $prog); if ($mount) { New-Item -ItemType Directory -Force -Path $prog | Out-Null; $do += 'create partition primary size=3000', 'format fs=ntfs quick', "assign mount=`"$prog`"" }
if ($Rest) { $do += 'create partition primary', 'format fs=ntfs quick', "assign letter=$Rest" }
$do | Set-Content $s -Encoding ascii
$o = diskpart.exe /s $s; if ($LASTEXITCODE -or -not (Test-Path "${Letter}:\") -or ($Rest -and -not (Test-Path "${Rest}:\"))) { $o; throw 'الهارد الوهمي مااتعملش' }
# زي فولدر اليوزر الحقيقي: اليوزر نفسه ليه كل الصلاحيات (قارئ مايكروسوفت بيقوم من غير صلاحيات المدير، والهارد الجديد كله للمدير)
icacls.exe "${Letter}:\" /grant "${User}:(OI)(CI)F" | Out-Null; if ($LASTEXITCODE) { throw 'صلاحيات الهارد الوهمي' }
if ($mount) { icacls.exe $prog /grant 'Users:(OI)(CI)RX' | Out-Null; "القارئ على الهارد الوهمي: $((Get-Item -LiteralPath $prog).Attributes)" } else { 'القارئ متسطب قبل كده على هارد الماكينة' }
Add-PartitionAccessPath -DriveLetter $Letter -AccessPath $Folder
foreach ($d in 'C:', "${Letter}:") { "$d " + ((fsutil.exe fsinfo sectorinfo $d | Select-String 'PhysicalBytesPerSectorForPerformance|FileSystemEffective' | ForEach-Object { "$_".Trim() -replace '\s+', ' ' }) -join ' | ') }
