// أيقونة أجزا: شباك صغير «بيجهّز» لو البرامج لسه بتقوم، وبعده شباك أجزا (Chrome أو Edge اللي مع الويندوز، في شباك لوحده من غير شريط عنوان)
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Windows.Forms;

public static class Launcher {
  static bool Up() { App.Reload(); return File.Exists(Path.Combine(App.Root, "product.json")) && App.Listening(App.Port("webPort")) && App.Listening(App.Port("apiPort")) && App.Listening(App.Port("helperPort")) && App.Listening(App.Port("pgPort")); }
  static bool Ready { get { return File.Exists(Path.Combine(App.Root, @"conf\ready.txt")); } }
  // نسخة اتسطبت فوق القديمة: التجهيز يعدّي تاني (تعديلات الدفتر) قبل أول فتحة
  static string Want { get { string f = Path.Combine(App.Web, "version.txt"); return File.Exists(f) ? File.ReadAllText(f).Trim() : "0"; } }
  static string Done { get { string f = Path.Combine(App.Root, @"conf\version.txt"); return File.Exists(f) ? File.ReadAllText(f).Trim() : ""; } }

  // البرنامج اتشال واتسطب تاني (stop.ps1 -RemoveTask سابت العلامة): التجهيز يعدّي حتى لو نفس الإصدار، عشان التفعيل يتشاف (Start-Lic)
  static bool Removed { get { return File.Exists(Path.Combine(App.Root, @"conf\removed.txt")); } }

  // «تحديث البرنامج» شغال (update.ps1 ماسك الملف ده): اللي داس على الأيقونة يستنى لما يخلص
  static bool Updating { get { string f = Path.Combine(App.Logs, "update.lock"); if (!File.Exists(f)) return false; try { File.Open(f, FileMode.Open, FileAccess.ReadWrite, FileShare.None).Close(); return false; } catch (IOException) { return true; } } }
  // النور قطع والتحديث بيبدّل الفولدرات: اللي ناقص منهم يرجع القديم بتاعه
  static void Mend() {
    foreach (string d in new[] { "bin", "web" }) {
      string to = Path.Combine(App.Root, d), from = Path.Combine(App.Root, "old", d); if (Directory.Exists(to) || !Directory.Exists(from)) continue;
      string a = Path.Combine(App.Root, @"new\web\store\img"), b = Path.Combine(from, @"store\img"); if (d == "web" && !Directory.Exists(b) && Directory.Exists(a)) Directory.Move(a, b);
      Directory.Move(from, to); App.Log("open: " + d + " رجع من old");
    }
  }

  // تحديث اتقطع والجديد مابيقومش، واللي قبله لسه في old: update.ps1 -Undo بيرجّعه ويفتحه (بيقفل الشباك ده كمان)
  static bool Undo() {
    string f = Path.Combine(App.Root, @"old\web\version.txt"); if (Done == "" || Done == Want || !File.Exists(f) || File.ReadAllText(f).Trim() != Done) return false;
    App.Log("open: " + Want + " ماقامش، بيرجع " + Done);
    Process.Start(new ProcessStartInfo("powershell.exe", "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + App.Q(Path.Combine(App.Web, @"agza\setup\update.ps1")) + " -Undo") { UseShellExecute = true, WindowStyle = ProcessWindowStyle.Hidden, WorkingDirectory = App.Root }).Dispose(); return true;
  }
  static void Clean() { if (Updating) return; foreach (string d in new[] { "new", "old" }) try { string p = Path.Combine(App.Root, d); if (Directory.Exists(p)) Directory.Delete(p, true); } catch (Exception e) { App.Log("open: " + e.Message); } }

  static int Script(string name, string args) {
    var psi = new ProcessStartInfo("powershell.exe", "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + App.Q(Path.Combine(App.Web, @"agza\setup\" + name)) + args) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = App.Root };
    using (var p = Process.Start(psi)) { p.WaitForExit(); return p.ExitCode; }
  }
  public static int Run() {
    bool first; using (var m = new Mutex(true, @"Local\AgzaLauncher-" + App.Root.ToLowerInvariant().Replace('\\', '/'), out first)) {
      if (!first) return 0;
      if (!Updating && Up() && Done == Want && !Removed) { Open(); return 0; }
      Application.EnableVisualStyles(); var f = new Splash(); bool undo = false; int code = 0; string why = "";
      var t = new Thread(() => {
        try {
          for (int i = 0; i < 900 && (wait = Updating); i++) Thread.Sleep(1000);
          wait = false; Mend();
          for (int k = 0; ; k++) {
            code = Done != Want || Removed || !File.Exists(Path.Combine(App.Root, "product.json")) ? Script("init.ps1", " -Root " + App.Q(App.Root)) : Script("start.ps1", "");
            if (code != 3 || k > 200) break; Thread.Sleep(1500);                // تجهيز تاني شغال (التسطيب نفسه): يستنى
          }
          if (code == 0 && Done != Want) { Directory.CreateDirectory(Path.Combine(App.Root, "conf")); File.WriteAllText(Path.Combine(App.Root, @"conf\version.txt"), Want); }
          if (code != 0 && code != 3 && (undo = Undo())) { f.Finish(); return; }
          for (int i = 0; i < 60 && !Up(); i++) Thread.Sleep(500);
          if (code == 0 && Up()) Clean();
          if (!Up()) { code = code == 0 ? 1 : code; string s = Path.Combine(App.Root, @"logs\init.txt"); why = File.Exists(s) ? File.ReadAllText(s) : ""; }
        } catch (Exception e) { code = 1; why = e.Message; App.Log("open: " + e); }
        f.Finish();
      }); t.IsBackground = true; f.Shown += (s, e) => t.Start(); Application.Run(f);
      if (undo) return 0;
      if (!Up() && Environment.GetEnvironmentVariable("AGZA_NO_WINDOW") != null) { App.Log("open: " + why); return 1; }
      if (!Up()) { MessageBox.Show("أجزا ماقامش.\n\n" + why + "\n\nالتفاصيل في الفولدر:\n" + App.Logs, "أجزا", MessageBoxButtons.OK, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button1, MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign); return 1; }
      Open(); return 0;
    }
  }
  static volatile bool wait;
  static void Open() {
    string url = "http://127.0.0.1:" + App.Port("webPort") + (Ready ? "/agza.html" : "/agza/setup/setup.html");
    string pf = Environment.GetEnvironmentVariable("ProgramW6432") ?? Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), px = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? pf, la = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    string exe = new[] { pf + @"\Google\Chrome\Application\chrome.exe", px + @"\Google\Chrome\Application\chrome.exe", la + @"\Google\Chrome\Application\chrome.exe", px + @"\Microsoft\Edge\Application\msedge.exe", pf + @"\Microsoft\Edge\Application\msedge.exe" }.FirstOrDefault(File.Exists);
    if (Environment.GetEnvironmentVariable("AGZA_NO_WINDOW") != null) return;                                       // اختبار التسطيب
    if (exe == null) { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); return; }
    Process.Start(new ProcessStartInfo(exe, "--app=" + url + " --user-data-dir=" + App.Q(Path.Combine(App.Root, "browser")) + " --lang=en-GB --disable-features=CalculateNativeWinOcclusion --disable-direct-composition --no-first-run --no-default-browser-check --start-maximized") { UseShellExecute = false });
  }

  class Splash : Form {
    readonly Label text; readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer(); int dots; bool done; readonly DateTime from = DateTime.UtcNow;
    public Splash() {
      FormBorderStyle = FormBorderStyle.None; StartPosition = FormStartPosition.CenterScreen; Size = new Size(380, 170); BackColor = Color.White; ShowInTaskbar = true; Text = "أجزا"; RightToLeft = RightToLeft.Yes; AutoScaleMode = AutoScaleMode.Dpi;
      try { Icon = Icon.ExtractAssociatedIcon(App.Exe); } catch { }
      var blue = Color.FromArgb(0x21, 0x7b, 0xab);
      Controls.Add(new Label { Text = "أجزا", Font = new Font("Segoe UI", 26, FontStyle.Bold), ForeColor = blue, Dock = DockStyle.Top, Height = 84, TextAlign = ContentAlignment.BottomCenter });
      text = new Label { Text = "بيفتح", Font = new Font("Segoe UI", 11), ForeColor = Color.FromArgb(70, 84, 94), Dock = DockStyle.Bottom, Height = 70, TextAlign = ContentAlignment.TopCenter }; Controls.Add(text);
      Paint += (s, e) => { using (var p = new Pen(Color.FromArgb(0xd3, 0xe1, 0xea))) e.Graphics.DrawRectangle(p, 0, 0, Width - 1, Height - 1); };
      timer.Interval = 450; timer.Tick += (s, e) => {
        if (done) { timer.Stop(); Close(); return; }
        string t = wait ? "أجزا بيتحدّث" : "بيفتح"; try { string f = Path.Combine(App.Root, @"logs\init.txt"); if (File.Exists(f) && File.GetLastWriteTimeUtc(f) >= from) { string x = File.ReadAllText(f); if (!x.StartsWith("وقف") && x != "تم") t = x; } } catch { }
        dots = (dots + 1) % 4; text.Text = t + new string('.', dots);
      }; timer.Start();
    }
    public void Finish() { done = true; }
  }
}
