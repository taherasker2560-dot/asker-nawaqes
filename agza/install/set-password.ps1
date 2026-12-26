# أجزا (2026-12-07): شباك «كلمة سر جديدة» على الجهاز اللي عليه الدفتر: لو المالك أو موظف نسي كلمة السر.
# اللي بيغيّرها بيكتبها بإيده مرتين، ومابتتكتبش في أي ملف ولا لوج ولا سطر أوامر: بتروح للدفتر من stdin.
# بيشتغل بحساب postgres من $Secrets (يعني على الجهاز نفسه بس، زي «حدّث الداتا»). كل الدخول القديم بتاع اليوزر بيقف.
# التشغيل: powershell -STA -File set-password.ps1 [-User owner]
param([string]$User = '', [string]$Db = '')
. (Join-Path $PSScriptRoot 'books.ps1')
if (-not $Db) { $Db = $Book }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$env:PGPASSWORD = (Get-Content (Join-Path $Secrets 'postgres.txt') -Raw).Trim()

function Show-Msg([string]$t, [string]$icon = 'Information') {
  [void][Windows.Forms.MessageBox]::Show($t, 'أجزا', 'OK', $icon, 'Button1', 'RtlReading, RightAlign')
}
# SQL من stdin (مش ملف ولا سطر أوامر): كلمة السر ماتنزلش على الديسك
function Invoke-SqlStdin([string]$sql) {
  $psi = New-Object Diagnostics.ProcessStartInfo $Psql
  $psi.Arguments = (PsqlArgs $Db) + ' -tA -f -'
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8; $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi)
  $bytes = $utf8NoBom.GetBytes($sql)
  $p.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length); $p.StandardInput.Close()
  $err = $p.StandardError.ReadToEndAsync(); $out = $p.StandardOutput.ReadToEnd(); $p.WaitForExit()
  if ($p.ExitCode -ne 0) { throw $err.Result.Trim() }
  return $out.Trim()
}
# النص زي ما هو جوه SQL: dollar quote بعلامة عشوائية (مفيش escape يتلخبط مع ' أو \ أو $)
function Lit([string]$s) {
  do { $tag = '$q' + [Guid]::NewGuid().ToString('N').Substring(0, 12) + '$' } while ($s.Contains($tag))
  return $tag + $s + $tag
}

$roles = @{ owner = 'المالك'; manager = 'مدير'; pharmacist = 'صيدلي'; cashier = 'كاشير' }
try {
  $rows = Invoke-SqlStdin "select u.username || '|' || s.name || '|' || s.role from auth.users u join ph.staff s on s.user_id = u.id where u.kind = 'person' and u.active and s.active order by (s.role = 'owner') desc, u.username;"
} catch { Show-Msg ('الدفتر مش شغال دلوقتي، شغّل «أجزا» الأول وجرّب تاني.' + "`n" + $_.Exception.Message) 'Error'; exit 1 }
$users = @($rows -split "`r?`n" | Where-Object { $_ } | ForEach-Object {
  $x = $_.Split('|'); [pscustomobject]@{ u = $x[0]; name = $x[1]; role = $x[2] } })
if (-not $users.Count) { Show-Msg 'مفيش يوزرات في الدفتر.' 'Error'; exit 1 }

# ------------------------------------------------------------------ الشباك
$f = New-Object Windows.Forms.Form
$f.Text = 'أجزا: كلمة سر جديدة'
$f.RightToLeft = 'Yes'; $f.RightToLeftLayout = $true
$f.StartPosition = 'CenterScreen'; $f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false; $f.MinimizeBox = $false
$f.TopMost = $true; $f.BackColor = [Drawing.Color]::White
$f.Font = New-Object Drawing.Font('Segoe UI', 12)
$f.ClientSize = New-Object Drawing.Size(460, 360)
$blue = [Drawing.Color]::FromArgb(33, 123, 171)      # لون السيستم #217bab

function Add-Label([string]$t, [int]$y, [int]$size = 12, $color = $null) {
  $l = New-Object Windows.Forms.Label
  $l.Text = $t; $l.AutoSize = $false; $l.Location = New-Object Drawing.Point(24, $y); $l.Size = New-Object Drawing.Size(412, 28)
  $l.Font = New-Object Drawing.Font('Segoe UI', $size); if ($color) { $l.ForeColor = $color }
  $f.Controls.Add($l); return $l
}
function Add-Box([int]$y) {
  $b = New-Object Windows.Forms.TextBox
  $b.Location = New-Object Drawing.Point(24, $y); $b.Size = New-Object Drawing.Size(412, 32); $b.UseSystemPasswordChar = $true
  $f.Controls.Add($b); return $b
}
[void](Add-Label 'اليوزر' 16)
$cb = New-Object Windows.Forms.ComboBox
$cb.DropDownStyle = 'DropDownList'; $cb.Location = New-Object Drawing.Point(24, 46); $cb.Size = New-Object Drawing.Size(412, 32)
foreach ($x in $users) { $r = $roles[$x.role]; if (-not $r) { $r = $x.role }; [void]$cb.Items.Add($x.u + '   (' + $x.name + '، ' + $r + ')') }
$cb.SelectedIndex = 0
for ($i = 0; $i -lt $users.Count; $i++) { if ($users[$i].u -eq $User.Trim().ToLower()) { $cb.SelectedIndex = $i } }
$f.Controls.Add($cb)
[void](Add-Label 'كلمة السر الجديدة' 92)
$tb1 = Add-Box 122
[void](Add-Label 'اكتبها تاني' 164)
$tb2 = Add-Box 194
[void](Add-Label 'الأسهل: حروف إنجليزي وأرقام، 6 على الأقل' 234 10 ([Drawing.Color]::Gray))
$msg = Add-Label '' 262 11 ([Drawing.Color]::FromArgb(185, 28, 28))
$msg.Size = New-Object Drawing.Size(412, 44)

$ok = New-Object Windows.Forms.Button
$ok.Text = 'حفظ'; $ok.Location = New-Object Drawing.Point(24, 312); $ok.Size = New-Object Drawing.Size(130, 38)
$ok.FlatStyle = 'Flat'; $ok.BackColor = $blue; $ok.ForeColor = [Drawing.Color]::White
$cancel = New-Object Windows.Forms.Button
$cancel.Text = 'إلغاء'; $cancel.Location = New-Object Drawing.Point(166, 312); $cancel.Size = New-Object Drawing.Size(110, 38)
$cancel.FlatStyle = 'Flat'; $cancel.DialogResult = 'Cancel'
$f.Controls.AddRange(@($ok, $cancel)); $f.AcceptButton = $ok; $f.CancelButton = $cancel

$ok.Add_Click({
  $msg.Text = ''
  $u = $users[$cb.SelectedIndex].u; $p1 = $tb1.Text; $p2 = $tb2.Text
  if ($p1.Length -lt 6) { $msg.Text = 'كلمة السر لازم 6 حروف أو أرقام على الأقل'; $tb1.Focus(); return }
  if ($p1 -cne $p2) { $msg.Text = 'الكلمتين مش زي بعض: اكتب التانية تاني'; $tb2.Clear(); $tb2.Focus(); return }
  if ($p1 -match '[\x00-\x1f]') { $msg.Text = 'فيها حرف مش مسموح: اكتبها تاني'; $tb1.Clear(); $tb2.Clear(); $tb1.Focus(); return }
  # تحديث الدفتر من فارما فلاي بينسخ اليوزرات في أوله، فلو شغال دلوقتي التغيير هيضيع: استنى
  try { $lock = [IO.File]::Open((Join-Path $Root 'agza-refresh.lock'), 'OpenOrCreate', 'ReadWrite', 'None') }
  catch { $msg.Text = 'الدفتر بيتحدّث دلوقتي من فارما فلاي: جرّب تاني بعد ربع ساعة'; return }
  try {
    $r = Invoke-SqlStdin ("update auth.users set password_hash = auth.hash_password(" + (Lit $p1) + "), token_version = token_version + 1, failed_logins = 0, locked_until = null where username = " + (Lit $u) + " and kind = 'person';`n" +
      "select coalesce((auth.login(" + (Lit $u) + ", " + (Lit $p1) + ") ? 'token')::text, 'false');")
  } catch { $msg.Text = 'ماتغيّرتش: ' + $_.Exception.Message; return }
  finally { $lock.Close() }
  if ($r -match '(^|\n)true\s*$') {
    Log ('كلمة سر جديدة لـ ' + $u + ' (من شباك «كلمة سر جديدة»)')
    $tb1.Clear(); $tb2.Clear()
    Show-Msg ('تمام. ادخل «أجزا» باليوزر ' + $u + ' وكلمة السر الجديدة.')
    $f.Close()
  } else { $msg.Text = 'حصلت حاجة غلط: ماقدرتش أتأكد إن الكلمة الجديدة شغالة' }
})
$f.Add_Shown({ $f.Activate(); $tb1.Focus() })

# فحص الشكل من غير ما الشباك يظهر (AGZA_SETPW_SHOT=<png>): صورة وخروج، من غير أي كلمة سر
if ($env:AGZA_SETPW_SHOT) {
  $f.RightToLeftLayout = $false      # DrawToBitmap مابيرسمش الخانات في الشباك المعكوس؛ الفرق بس إن الزرارين بيتبدّلوا
  $f.Opacity = 0; $f.ShowInTaskbar = $false; $f.Show(); [Windows.Forms.Application]::DoEvents()   # مخفي تمامًا
  $bmp = New-Object Drawing.Bitmap($f.Width, $f.Height)
  $f.DrawToBitmap($bmp, (New-Object Drawing.Rectangle(0, 0, $f.Width, $f.Height))); $bmp.Save($env:AGZA_SETPW_SHOT); exit 0
}
[void]$f.ShowDialog()
