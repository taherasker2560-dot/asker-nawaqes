# بيبني ملف التسطيب من الأول للآخر (على ويندوز، GitHub بيشغّله):
#   build.ps1 -Version 1.0.0 -Out C:\build     ← C:\build\Agza-Setup.exe
# محركات الدفتر من مواقعها الرسمية بنسخة ثابتة وبصمة SHA-256 متسجلة هنا: ملف اتغيّر = البناء بيقف
param([Parameter(Mandatory = $true)][string]$Version, [Parameter(Mandatory = $true)][string]$Out, [string]$Cache = '', [switch]$NoInstaller)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$src = Join-Path $Out 'agza'; if (-not $Cache) { $Cache = Join-Path $Out 'cache' }
New-Item -ItemType Directory -Force -Path $src, $Cache | Out-Null
$get = @(
  @('pg', 'https://get.enterprisedb.com/postgresql/postgresql-16.4-1-windows-x64-binaries.zip', '3508d8f085bc3980f38211a82e3f31e5fcae9952105d3dc2f8be67b64a822baa'),
  @('postgrest', 'https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-windows-x64.zip', 'a850cd1cf5b208972f4db2803656c645436ad333882480685e052d45706c1966'),
  @('caddy', 'https://github.com/caddyserver/caddy/releases/download/v2.8.4/caddy_2.8.4_windows_amd64.zip', '2631fbe1c4f6fb08783ed6dc6ac238d6655b4c923abe2bce1433dbd7fd079630'))
Add-Type -AssemblyName System.IO.Compression.FileSystem
$bin = Join-Path $src 'bin'; if (Test-Path $bin) { Remove-Item $bin -Recurse -Force }
# فاتح ملفات 7z وrar (7-Zip، ترخيص LGPL ومعاه شرط unRAR): الملفين زي ما هما من ناشرهم. 7zr بيفك المسطّب بس ومابيدخلش أجزا
$z = Join-Path $Cache '7zr-26.06.exe'; $lic = Join-Path $Cache '7zip-26.06-License.txt'; $d = Join-Path $bin '7z'; New-Item -ItemType Directory -Force -Path $d | Out-Null
if (-not (Test-Path $z)) { & curl.exe -sSfL --retry 4 -o $z 'https://github.com/ip7z/7zip/releases/download/26.06/7zr.exe'; if ($LASTEXITCODE) { throw '7zr' } }
if ((Get-FileHash $z -Algorithm SHA256).Hash -ne 'e80db2dad715a6c5adabe292d31ed54e11f4e9b99ca349827b50573b175891bc') { throw "بصمة الملف مختلفة: $z" }
$zi = Join-Path $Cache '7z2606-x64.exe'; if (-not (Test-Path $zi)) { & curl.exe -sSfL --retry 4 -o $zi 'https://github.com/ip7z/7zip/releases/download/26.06/7z2606-x64.exe'; if ($LASTEXITCODE) { throw '7z' } }
if ((Get-FileHash $zi -Algorithm SHA256).Hash -ne '9b697f65ecc2d9b0152f5ee96d72dde522a7827690349d9307935dacf40f42ec') { throw "بصمة الملف مختلفة: $zi" }
& $z x -y -bso0 -bsp0 "-o$d" $zi 7z.exe 7z.dll; if ($LASTEXITCODE -or -not (Test-Path (Join-Path $d '7z.dll')) -or -not (Test-Path (Join-Path $d '7z.exe'))) { throw '7z x' }
if (-not (Test-Path $lic)) { & curl.exe -sSfL --retry 4 -o $lic 'https://raw.githubusercontent.com/ip7z/7zip/26.06/DOC/License.txt'; if ($LASTEXITCODE) { throw 'license' } }
if ((Get-Content $lic -Raw) -notmatch 'unRAR license restriction') { throw 'license' }
Copy-Item $lic (Join-Path $d 'LICENSE') -Force
foreach ($g in $get) {
  $z = Join-Path $Cache ($g[1].Split('/')[-1])
  if (-not (Test-Path $z)) { & curl.exe -sSfL --retry 4 -o $z $g[1]; if ($LASTEXITCODE) { throw "download $($g[1])" } }
  if ((Get-FileHash $z -Algorithm SHA256).Hash -ne $g[2]) { throw "بصمة الملف مختلفة: $z" }
  $to = Join-Path $bin $g[0]; New-Item -ItemType Directory -Force -Path $to | Out-Null
  $a = [IO.Compression.ZipFile]::OpenRead($z)
  try {
    foreach ($e in $a.Entries) {
      $n = $e.FullName.Replace('\', '/'); if ($n.EndsWith('/')) { continue }
      if ($g[0] -eq 'pg' -and $n -notmatch '^pgsql/((bin|lib|share)/|[^/]*licen[sc]e[^/]*$)') { continue }      # من غير pgAdmin والدليل والرموز
      if ($n -match '\.(pdb|lib|a)$' -or $n -match '(^|/)\.\.(/|$)') { continue }
      $f = Join-Path $to $n; New-Item -ItemType Directory -Force -Path (Split-Path $f) | Out-Null
      [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $f, $true)
    }
  } finally { $a.Dispose() }
}
# مكتبات ميكروسوفت اللي PostgreSQL محتاجها: جنب البرنامج نفسه، عشان ويندوز نضيف مايحتاجش تسطيب تاني
$crt = Get-ChildItem "$env:ProgramFiles\Microsoft Visual Studio\*\*\VC\Redist\MSVC\*\x64\Microsoft.VC*.CRT", "${env:ProgramFiles(x86)}\Microsoft Visual Studio\*\*\VC\Redist\MSVC\*\x64\Microsoft.VC*.CRT" -Directory -ErrorAction SilentlyContinue | Sort-Object FullName | Select-Object -Last 1
foreach ($d in 'vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll') {
  $f = $(if ($crt) { Join-Path $crt.FullName $d } else { Join-Path $env:WINDIR "System32\$d" })
  if ((Get-AuthenticodeSignature $f).SignerCertificate.Subject -notmatch 'Microsoft') { throw "توقيع $d" }
  Copy-Item $f (Join-Path $bin "pg\pgsql\bin\$d") -Force
}
# ترخيص PostgREST مش جوه ملفه المضغوط (التانيين جواهم): بييجي من نفس النسخة
$lic = Join-Path $Cache 'postgrest-12.2.3-LICENSE'
if (-not (Test-Path $lic)) { & curl.exe -sSfL --retry 4 -o $lic 'https://raw.githubusercontent.com/PostgREST/postgrest/v12.2.3/LICENSE'; if ($LASTEXITCODE) { throw 'license' } }
if ((Get-Content $lic -Raw) -notmatch 'Permission is hereby granted') { throw 'license' }
Copy-Item $lic (Join-Path $bin 'postgrest\LICENSE') -Force
$lic = Join-Path $Cache 'postgresql-16.4-COPYRIGHT'
if (-not (Test-Path $lic)) { & curl.exe -sSfL --retry 4 -o $lic 'https://raw.githubusercontent.com/postgres/postgres/REL_16_4/COPYRIGHT'; if ($LASTEXITCODE) { throw 'license' } }
if ((Get-Content $lic -Raw) -notmatch 'PostgreSQL Global Development Group') { throw 'license' }
Copy-Item $lic (Join-Path $bin 'pg\pgsql\LICENSE') -Force
& node --expose-internals (Join-Path $PSScriptRoot 'build\build.mjs') --out $src --version $Version; if ($LASTEXITCODE) { throw 'build.mjs' }
& (Join-Path $PSScriptRoot 'build-exe.ps1') -Out $src -Version $Version
if ($NoInstaller) { return }
$iscc = @("${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw 'Inno Setup 6 مش موجود' }
& $iscc /Qp "/DAppVer=$Version" "/DAppSrc=$src" "/O$Out" (Join-Path $PSScriptRoot 'build\agza.iss'); if ($LASTEXITCODE) { throw 'iscc' }
$f = Get-Item (Join-Path $Out 'Agza-Setup.exe')
'{0}  {1:n1} MB  {2}' -f $f.Name, ($f.Length / 1MB), (Get-FileHash $f -Algorithm SHA256).Hash.ToLower()
