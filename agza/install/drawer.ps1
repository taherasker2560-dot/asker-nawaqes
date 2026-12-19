# أجزا (2026-12-13): «فتح درج النقدية» زي فارما فلاي (OpenCashDrawer / CashDrawerPort = com1 … com4 / lpt1، ورسالته «يوجد مشكلة فى فتح درج النقدية»).
# البرنامج صفحة في المتصفح ومايقدرش يكلّم منفذ في الجهاز، فده برنامج صغير على الجهاز نفسه: بيسمع على 127.0.0.1:8092 بس (الجهاز ده،
# مش الشبكة)، وبيقبل الطلب من صفحة أجزا بس (Origin = 127.0.0.1 أو localhost)، وبيبعت للدرج إشارة الفتح (ESC p 0 25 250):
#   COM1 … COM4  : الدرج متوصل بمنفذ سيريال (9600)، وأي منفذ USB-سيريال تاني (COM5 …)
#   LPT1         : منفذ الطابعة القديم
#   printer      : الدرج متوصل بطابعة الإيصالات (الطريقة الأشهر دلوقتي): الإشارة بتروح للطابعة RAW (فاضي = الطابعة الافتراضية)
# GET  /drawer/ping  → {ok, version}            (الشاشة بتعرف إنه شغال)
# GET  /drawer/ports → {com: [...], printers: [...], default}   (الإعدادات بتعرض الموجود فعلًا على الجهاز)
# POST /drawer/open  {port, printer} → {ok} أو {ok: false, error}
# POST /drawer/window {opacity: 0.6 … 1} → {ok, windows}   «شفافية النوافذ» (اعدادات فلاى ← خيارات التشغيل، فارما فلاي txtTransparency):
#      صفحة المتصفح ماتقدرش تخلي شباكها شفاف، فهنا بيتعمل لشباك أجزا (Chrome --app، عنوانه «أجزا») على الجهاز ده بس
# watch-books.ps1 بيقومه لو مش شغال (كل دقيقتين)، وهو بيقفل نفسه لو ملفه اتغيّر (بعد «تحديث البرنامج») عشان يقوم بالجديد.
param([int]$Port = 8092, [string]$TestFile = '', [string]$WinClass = 'Chrome_WidgetWin_1', [int]$WebPort = 8090)
# TestFile: بدل المنفذ، الإشارة بتتكتب في ملف (للتجربة من غير درج). WinClass: نوع شباك أجزا (التجربة بتدّي شباك تجربة بنفس العنوان)
$AgzaTitle = 'أجزا'
$ErrorActionPreference = 'Stop'
$Kick = [byte[]](27, 112, 0, 25, 250)
$Me = $MyInvocation.MyCommand.Path
$Stamp = (Get-Item $Me).LastWriteTimeUtc
$utf8 = New-Object Text.UTF8Encoding($false)

Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class AgzaDrawerIo {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte alpha, uint flags);
  // «شفافية النوافذ»: كل شباك ظاهر عنوانه «أجزا» بالظبط ونوعه شباك Chrome بيبقى layered بالشفافية دي (255 = من غير شفافية)
  public static int Opacity(string title, string cls, byte alpha) {
    int n = 0;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var t = new System.Text.StringBuilder(256); GetWindowText(h, t, 256);
      var c = new System.Text.StringBuilder(256); GetClassName(h, c, 256);
      if (t.ToString() != title || !c.ToString().StartsWith(cls)) return true;
      int ex = GetWindowLong(h, -20);
      // من غير شفافية: الشباك يرجع شباك عادي (مش layered بـ 255). Chrome وهو layered ممكن يرجع من الخلفية شفاف ومابيرسمش
      // (طلبه 2026-12-14: «لما بسيب البرنامج مفتوح فى الخلفيه و اجه ادخله الاقيه شفاف»)
      if (alpha >= 255) { if ((ex & 0x80000) != 0) SetWindowLong(h, -20, ex & ~0x80000); n++; return true; }
      if ((ex & 0x80000) == 0) SetWindowLong(h, -20, ex | 0x80000);
      SetLayeredWindowAttributes(h, 0, alpha, 2);
      n++;
      return true;
    }, IntPtr.Zero);
    return n;
  }
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr sec, uint mode, uint flags, IntPtr tmpl);
  public static void WriteDevice(string dev, byte[] data) {
    using (var h = CreateFile(@"\\.\" + dev, 0x40000000, 0, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
      if (h.IsInvalid) throw new IOException(dev + ": " + new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()).Message);
      using (var fs = new FileStream(h, FileAccess.Write)) { fs.Write(data, 0, data.Length); fs.Flush(); }
    }
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool OpenPrinter(string name, out IntPtr h, IntPtr def);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern int StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr h, byte[] buf, int n, out int written);
  public static void Raw(string printer, byte[] data) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw new IOException(printer + ": " + new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()).Message);
    try {
      var di = new DOCINFO { pDocName = "Agza drawer", pDataType = "RAW" };
      if (StartDocPrinter(h, 1, di) == 0) throw new IOException(printer + ": " + new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()).Message);
      try { StartPagePrinter(h); int n; if (!WritePrinter(h, data, data.Length, out n) || n != data.Length) throw new IOException(printer + ": الطابعة ماخدتش الإشارة"); EndPagePrinter(h); }
      finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
"@

function Get-Printers {
  $list = @(); $def = ''
  try {
    foreach ($p in @(Get-CimInstance Win32_Printer -ErrorAction Stop)) { $list += [string]$p.Name; if ($p.Default) { $def = [string]$p.Name } }
  } catch {}
  return @{ printers = $list; default = $def }
}

function Open-Drawer([string]$port, [string]$printer) {
  $p = "$port".Trim().ToLower()
  if ($TestFile) { [IO.File]::AppendAllText($TestFile, ($p + '|' + $printer + '|' + (($Kick | ForEach-Object { $_ }) -join ',') + "`n"), $utf8); return }
  if ($p -match '^com([1-9]|[1-9]\d)$') {   # فارما فلاي com1 … com4، وأجزا كمان أي منفذ USB-سيريال (COM5 وأكتر)
    $name = $p.ToUpper()
    if (@([IO.Ports.SerialPort]::GetPortNames()) -notcontains $name) {
      $have = (@([IO.Ports.SerialPort]::GetPortNames()) -join '، '); if (-not $have) { $have = 'مفيش' }
      throw "المنفذ $name مش موجود على الجهاز ده (الموجود: $have)"
    }
    $sp = New-Object IO.Ports.SerialPort($name, 9600, 'None', 8, 'One')
    $sp.WriteTimeout = 1500
    try { $sp.Open(); $sp.DtrEnable = $true; $sp.Write($Kick, 0, $Kick.Length); Start-Sleep -Milliseconds 150 } finally { $sp.Close() }
    return
  }
  if ($p -eq 'lpt1') { [AgzaDrawerIo]::WriteDevice('LPT1', $Kick); return }
  if ($p -eq 'printer') {
    $name = "$printer".Trim()
    if (-not $name) { $name = (Get-Printers).default }
    if (-not $name) { throw 'مفيش طابعة افتراضية على الجهاز: اختار طابعة الإيصالات في «اعدادات فلاى ← خيارات الطباعة»' }
    [AgzaDrawerIo]::Raw($name, $Kick); return
  }
  throw 'the CDPort in the settings is not set correctly'   # نص فارما فلاي لما المنفذ مش واحد من اللي يعرفهم
}

function Send-Json($stream, [int]$code, $obj, [string]$origin) {
  $body = $utf8.GetBytes(($obj | ConvertTo-Json -Compress -Depth 4))
  $head = "HTTP/1.1 $code " + $(if ($code -eq 200) { 'OK' } else { 'Error' }) + "`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($body.Length)`r`n" +
    "Cache-Control: no-store`r`nConnection: close`r`n" + $(if ($origin) { "Access-Control-Allow-Origin: $origin`r`nAccess-Control-Allow-Methods: GET, POST`r`nAccess-Control-Allow-Headers: Content-Type`r`nAccess-Control-Max-Age: 600`r`nVary: Origin`r`n" } else { '' }) + "`r`n"
  $h = [Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($h, 0, $h.Length); $stream.Write($body, 0, $body.Length); $stream.Flush()
}

function Invoke-Request($client) {
  $client.ReceiveTimeout = 3000; $client.SendTimeout = 3000
  $s = $client.GetStream()
  $buf = New-Object byte[] 16384; $got = 0; $headEnd = -1
  while ($headEnd -lt 0 -and $got -lt $buf.Length) {
    $n = $s.Read($buf, $got, $buf.Length - $got); if ($n -le 0) { break }; $got += $n
    $headEnd = ([Text.Encoding]::ASCII.GetString($buf, 0, $got)).IndexOf("`r`n`r`n")
  }
  if ($headEnd -lt 0) { return }
  $lines = ([Text.Encoding]::ASCII.GetString($buf, 0, $headEnd)) -split "`r`n"
  $first = $lines[0].Split(' ')
  $method = $first[0]; $path = ($first[1] -split '\?')[0]
  $hdr = @{}; foreach ($l in $lines[1..($lines.Count - 1)]) { $i = $l.IndexOf(':'); if ($i -gt 0) { $hdr[$l.Substring(0, $i).Trim().ToLower()] = $l.Substring($i + 1).Trim() } }
  $origin = [string]$hdr['origin']
  # صفحة أجزا بس (نفس الجهاز): أي موقع تاني مفتوح في المتصفح مايقدرش يفتح الدرج
  # صفحة أجزا بس (على بورتها): صفحة على بورت تاني (تجربة أو اختبار) كانت تقدر تشف شباك أجزا أو تفتح الدرج
  $okOrigin = (-not $origin) -or ($origin -match ('^http://(127\.0\.0\.1|localhost):' + $WebPort + '$'))
  if (-not $okOrigin) { Send-Json $s 403 @{ ok = $false; error = 'مش مسموح' } ''; return }
  $len = 0; if ($hdr['content-length']) { $len = [int]$hdr['content-length'] }
  $bodyStart = $headEnd + 4
  while ($got - $bodyStart -lt $len -and $got -lt $buf.Length) { $n = $s.Read($buf, $got, $buf.Length - $got); if ($n -le 0) { break }; $got += $n }
  $text = if ($len -gt 0) { $utf8.GetString($buf, $bodyStart, [Math]::Min($len, $got - $bodyStart)) } else { '' }
  if ($method -eq 'OPTIONS') { Send-Json $s 200 @{ ok = $true } $origin; return }
  if ($method -eq 'GET' -and $path -eq '/drawer/ping') { Send-Json $s 200 @{ ok = $true; version = $Stamp.ToLocalTime().ToString('yyyy-MM-dd HH:mm') } $origin; return }
  if ($method -eq 'GET' -and $path -eq '/drawer/ports') {
    $pr = Get-Printers
    Send-Json $s 200 @{ ok = $true; com = @([IO.Ports.SerialPort]::GetPortNames() | Sort-Object); printers = @($pr.printers); default = $pr.default } $origin; return
  }
  if ($method -eq 'POST' -and $path -eq '/drawer/open') {
    try {
      $q = $null; if ($text) { $q = $text | ConvertFrom-Json }
      Open-Drawer ([string]$q.port) ([string]$q.printer)
      Send-Json $s 200 @{ ok = $true } $origin
    } catch { $x = $_.Exception; if ($x.InnerException) { $x = $x.InnerException }; Send-Json $s 200 @{ ok = $false; error = $x.Message } $origin }
    return
  }
  if ($method -eq 'POST' -and $path -eq '/drawer/window') {
    try {
      $q = $null; if ($text) { $q = $text | ConvertFrom-Json }
      $op = [double]$q.opacity
      if (-not ($op -ge 0.5 -and $op -le 1)) { throw 'الشفافية من صفر لـ 50% بس' }
      $n = [AgzaDrawerIo]::Opacity($AgzaTitle, $WinClass, [byte][Math]::Round($op * 255))
      Send-Json $s 200 @{ ok = $true; windows = $n } $origin
    } catch { $x = $_.Exception; if ($x.InnerException) { $x = $x.InnerException }; Send-Json $s 200 @{ ok = $false; error = $x.Message } $origin }
    return
  }
  Send-Json $s 404 @{ ok = $false; error = 'مش موجود' } $origin
}

$listener = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $Port)
try { $listener.Start() } catch { exit 0 }   # شغال قبل كده
try {
  while ($true) {
    $task = $listener.AcceptTcpClientAsync()
    while (-not $task.Wait(30000)) {
      if ((Get-Item $Me).LastWriteTimeUtc -ne $Stamp) { exit 0 }   # «تحديث البرنامج» غيّر الملف: watch-books بيقوم الجديد
    }
    $c = $task.Result
    try { Invoke-Request $c } catch {} finally { $c.Close() }
  }
} finally { $listener.Stop() }