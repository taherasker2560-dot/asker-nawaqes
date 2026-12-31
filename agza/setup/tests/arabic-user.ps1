# قارئ نسخ مايكروسوفت من حساب ويندوز اسمه بالعربي (فولدر الحساب كله بحروف عربي). GitHub بس: بيعمل حساب على الجهاز
$ErrorActionPreference = 'Stop'; $n = 'صيدلية'; $out = 'C:\Users\Public\reader.txt'; $job = 'C:\Users\Public\reader.ps1'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'GitHub only' }
$pw = ConvertTo-SecureString ('Aa1!' + [guid]::NewGuid().ToString('N')) -AsPlainText -Force
New-LocalUser -Name $n -Password $pw | Out-Null; Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $n
# الهارد الوهمي مكان فولدر القارئ بتاع اليوزر ده (disk.ps1): فولدر الحساب بيتعمل مع أول برنامج يفتحه
$cred = New-Object Management.Automation.PSCredential $n, $pw; $p = Start-Process cmd.exe -Credential $cred -LoadUserProfile -WorkingDirectory 'C:\Users\Public' -ArgumentList '/c exit' -PassThru; [void]$p.WaitForExit(60000)
$sid = (Get-LocalUser $n).SID.Value; $home1 = (Get-CimInstance Win32_UserProfile | Where-Object { $_.SID -eq $sid }).LocalPath; if (-not $home1) { throw 'فولدر الحساب مااتعملش' }
& (Join-Path $PSScriptRoot 'disk.ps1') -Folder (Join-Path $home1 'AppData\Local\Microsoft\Microsoft SQL Server Local DB') -User $n -Letter X
[IO.File]::WriteAllText($job, @'
$e = "$env:ProgramFiles\Microsoft SQL Server\160\Tools\Binn\SqlLocalDB.exe"; "profile: $env:LOCALAPPDATA"; "info (missing): " + (& $e info NotThere) + " code $LASTEXITCODE"
& $e create ArabicUser; "create code $LASTEXITCODE"; & $e start ArabicUser; "start code $LASTEXITCODE"; & $e info
try { $c = New-Object Data.SqlClient.SqlConnection 'Server=(localdb)\ArabicUser;Database=master;Integrated Security=SSPI;Connect Timeout=60'; $c.Open(); $q = $c.CreateCommand(); $q.CommandText = 'select @@version'; "OPEN " + $q.ExecuteScalar(); $c.Close() } catch { "FAIL " + $_.Exception.Message; Get-Content "$env:LOCALAPPDATA\Microsoft\Microsoft SQL Server Local DB\Instances\ArabicUser\error.log" -Tail 25 }
'@, (New-Object Text.UTF8Encoding $true))
$p = Start-Process powershell.exe -Credential (New-Object Management.Automation.PSCredential $n, $pw) -LoadUserProfile -WorkingDirectory 'C:\Users\Public' -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -Command "& ''' + $job + ''' *> ''' + $out + '''"') -PassThru
[void]$p.WaitForExit(240000); Get-Content $out; if (-not (Select-String -LiteralPath $out -Pattern '^OPEN ' -Quiet)) { exit 1 }
