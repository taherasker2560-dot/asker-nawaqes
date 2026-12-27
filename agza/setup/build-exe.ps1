# يبني Agza.exe (64 بت) وAgza32.exe (32 بت: ملفات Access وExcel القديمة) بالمترجم اللي مع الويندوز
param([Parameter(Mandatory = $true)][string]$Out, [string]$Version = '1.0.0')
$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$tmp = Join-Path $env:TEMP ('agza-build-' + $PID); New-Item -ItemType Directory -Force -Path $tmp, $Out | Out-Null
try {
  $info = Join-Path $tmp 'Info.cs'; $v = ($Version + '.0.0.0').Split('.')[0..3] -join '.'
  [IO.File]::WriteAllText($info, "using System.Reflection;`n[assembly: AssemblyTitle(`"Agza`")] [assembly: AssemblyProduct(`"Agza`")] [assembly: AssemblyVersion(`"$v`")] [assembly: AssemblyFileVersion(`"$v`")]`n[assembly: System.Runtime.Versioning.TargetFramework(`".NETFramework,Version=v4.7.2`")]", (New-Object Text.UTF8Encoding($false)))
  $src = @(Get-ChildItem (Join-Path $PSScriptRoot 'src') -Filter '*.cs' | ForEach-Object { $_.FullName }) + $info
  $ref = 'System.dll', 'System.Core.dll', 'System.Data.dll', 'System.Xml.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll', 'System.Web.Extensions.dll', 'System.IO.Compression.dll', 'System.IO.Compression.FileSystem.dll' | ForEach-Object { "/r:$_" }
  $ico = Join-Path $PSScriptRoot 'agza.ico'; $man = Join-Path $PSScriptRoot 'app.manifest'
  foreach ($b in @('x64', 'Agza.exe'), @('x86', 'Agza32.exe')) {
    $a = @('/nologo', '/codepage:65001', '/target:winexe', '/optimize+', '/warn:3', "/platform:$($b[0])", "/out:$(Join-Path $Out $b[1])", "/win32manifest:$man") + $(if (Test-Path $ico) { "/win32icon:$ico" }) + $ref + $src
    & $csc $a; if ($LASTEXITCODE) { throw "csc $($b[1]): $LASTEXITCODE" }
  }
} finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
