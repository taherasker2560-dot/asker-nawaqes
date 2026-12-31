# تكملة العينات المتألّفة (بعد samples.cjs): xlsx وmdb وxls (32 بت) وzip وgz و7z وtar، ونسخة فارما فلاي .bak.gz لو فيه SQL Server
param([Parameter(Mandatory = $true)][string]$Out, [string]$SqlServer = '', [string]$Seven = '', [string]$Work = '')
$O = (Resolve-Path $Out).Path.TrimEnd('\') + '\'
$jet = Join-Path $PSScriptRoot 'samples-jet.ps1'
$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
$D=[IO.File]::ReadAllText($O+'data.json',[Text.Encoding]::UTF8) | ConvertFrom-Json
$ss=New-Object Collections.Generic.List[string]; $ix=@{}; function Get-Ss([string]$s){ if(-not $ix.ContainsKey($s)){ $ix[$s]=$ss.Count; $ss.Add($s) }; $ix[$s] }
$sb=New-Object Text.StringBuilder; $r=1
$h='كود','اسم الصنف','الباركود','سعر البيع','سعر الشراء','الكمية','تاريخ الصلاحية'
[void]$sb.Append('<row r="1"><c r="A1" t="s"><v>'+(Get-Ss 'جرد المخزن')+'</v></c></row><row r="3">'); $r=3; for($i=0;$i -lt 7;$i++){ [void]$sb.Append('<c r="'+[char](65+$i)+'3" t="s"><v>'+(Get-Ss $h[$i])+'</v></c>') }; [void]$sb.Append('</row>')
$st=@{}; foreach($s in $D.stock){ if($s.qty -gt 0){ if(-not $st[[int]$s.item]){ $st[[int]$s.item]=@() }; $st[[int]$s.item]+=$s } }
foreach($i in $D.items){ $l=@($st[[int]$i.id]); if(-not $st[[int]$i.id]){ $l=@($null) }
 foreach($s in $l){ $r++; [void]$sb.Append("<row r=`"$r`"><c r=`"A$r`"><v>$($i.id)</v></c><c r=`"B$r`" t=`"s`"><v>$(Get-Ss $i.name)</v></c>"); if($i.bar){ [void]$sb.Append("<c r=`"C$r`"><v>$($i.bar)</v></c>") }
  [void]$sb.Append("<c r=`"D$r`"><v>$($i.price.ToString([Globalization.CultureInfo]::InvariantCulture))</v></c><c r=`"E$r`"><v>$($i.cost.ToString([Globalization.CultureInfo]::InvariantCulture))</v></c>")
  if($s){ [void]$sb.Append("<c r=`"F$r`"><v>$($s.qty)</v></c><c r=`"G$r`" s=`"1`"><v>$((Get-Date -Year $s.y -Month $s.m -Day 1).Date.ToOADate())</v></c>") } else { [void]$sb.Append("<c r=`"F$r`"><v>0</v></c>") }; [void]$sb.Append('</row>') } }
$f=$O+'jard.xlsx'; Remove-Item $f -ErrorAction SilentlyContinue; $z=[IO.Compression.ZipFile]::Open($f,'Create')
function Put([string]$n,[string]$t){ $e=$z.CreateEntry($n); $w=New-Object IO.StreamWriter($e.Open(),(New-Object Text.UTF8Encoding($false))); $w.Write($t); $w.Close() }
$ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
Put '[Content_Types].xml' '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>'
Put 'xl/workbook.xml' "<?xml version=`"1.0`"?><workbook xmlns=`"$ns`" xmlns:r=`"http://schemas.openxmlformats.org/officeDocument/2006/relationships`"><sheets><sheet name=`"المخزن`" sheetId=`"1`" r:id=`"rId1`"/></sheets></workbook>"
Put 'xl/_rels/workbook.xml.rels' '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'
Put 'xl/styles.xml' "<?xml version=`"1.0`"?><styleSheet xmlns=`"$ns`"><cellXfs count=`"2`"><xf numFmtId=`"0`"/><xf numFmtId=`"14`"/></cellXfs></styleSheet>"
Put 'xl/worksheets/sheet1.xml' "<?xml version=`"1.0`"?><worksheet xmlns=`"$ns`"><sheetData>$sb</sheetData></worksheet>"
Put 'xl/sharedStrings.xml' ("<?xml version=`"1.0`"?><sst xmlns=`"$ns`">"+(($ss|%{ '<si><t>'+[Security.SecurityElement]::Escape($_)+'</t></si>' }) -join '')+'</sst>'); $z.Dispose()
# zip فيه نسخة sql، و gz
Compress-Archive -Path ($O+'mysql.sql') -DestinationPath ($O+'backup.zip') -Force
$i=[IO.File]::OpenRead($O+'pharm.db'); $g=New-Object IO.Compression.GZipStream([IO.File]::Create($O+'pharm.db.gz'),[IO.Compression.CompressionMode]::Compress); $i.CopyTo($g); $g.Close(); $i.Close()
[IO.File]::WriteAllBytes($O+'locked.bin',[byte[]](1..5000|%{ Get-Random -Maximum 256 }))
foreach ($n in 'years', 'many', 'mixed') { Remove-Item ($O + "$n.zip") -ErrorAction SilentlyContinue; [IO.Compression.ZipFile]::CreateFromDirectory($O + $n, $O + "$n.zip") }
'xlsx zip gz ok'

& "$env:WINDIR\SysWOW64\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File $jet -Out $O
if ($LASTEXITCODE) { throw 'samples-jet' }
Push-Location $O; & "$env:WINDIR\System32\tar.exe" -czf pharm.tar.gz pharm.db; Pop-Location
if ($Seven) { Push-Location $O; & $Seven a -bso0 -y mdb.7z old.mdb; & $Seven a -bso0 -y -pmade-up -mhe=on pw.7z old.mdb; & $Seven a -bso0 -y -pmade-up pw2.7z old.mdb; Pop-Location }
if ($SqlServer) {
  $c = New-Object Data.SqlClient.SqlConnection "Server=$SqlServer;Database=master;Integrated Security=SSPI"; $c.Open(); $q = $c.CreateCommand(); $q.CommandTimeout = 300
  # $Work: مكان ملفات القاعدة والنسخة وهي بتتعمل (على GitHub: الهارد الوهمي)
  $w = $(if ($Work) { $Work.TrimEnd('\') + '\' } else { '' }); $bak = $(if ($w) { $w } else { $O }) + 'pharmafly.bak'
  $files = $(if ($w) { " on (name = pf_sample, filename = N'$($w)pf_sample.mdf') log on (name = pf_sample_log, filename = N'$($w)pf_sample.ldf')" } else { '' })
  $q.CommandText = "if db_id('pf_sample') is not null drop database pf_sample; create database pf_sample$files"; [void]$q.ExecuteNonQuery(); $c.ChangeDatabase('pf_sample')
  $q.CommandText = [IO.File]::ReadAllText($O + 'pharmafly.sql'); [void]$q.ExecuteNonQuery(); $c.ChangeDatabase('master')
  Remove-Item ($O + 'pharmafly.bak'), $bak -ErrorAction SilentlyContinue
  $q.CommandText = "backup database pf_sample to disk = N'$bak' with format, init"; [void]$q.ExecuteNonQuery(); $q.CommandText = 'drop database pf_sample'; [void]$q.ExecuteNonQuery(); $c.Close()
  if ($w) { Move-Item -LiteralPath $bak -Destination ($O + 'pharmafly.bak') }
  $i = [IO.File]::OpenRead($O + 'pharmafly.bak'); $g = New-Object IO.Compression.GZipStream([IO.File]::Create($O + 'pharmafly.bak.gz'), [IO.Compression.CompressionMode]::Compress); $i.CopyTo($g); $g.Close(); $i.Close(); 'pharmafly bak ok'
}
